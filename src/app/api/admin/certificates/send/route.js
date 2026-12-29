import { NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/supabase/admin';
import { sendGmailMessage, isGmailConfigured } from '@/lib/certificates/gmail';
import { buildVerifyUrl, DEFAULT_EMAIL_BODY, DEFAULT_EMAIL_SUBJECT } from '@/lib/certificates/constants';

function escapeHtml(str) {
    return String(str ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
}

function interpolateTemplate(template, vars) {
    return String(template || '')
        .replace(/\{\{\s*name\s*\}\}/gi, vars.name)
        .replace(/\{\{\s*event\s*\}\}/gi, vars.event)
        .replace(/\{\{\s*position\s*\}\}/gi, vars.position)
        .replace(/\{\{\s*cert_id\s*\}\}/gi, vars.certId)
        .replace(/\{\{\s*verify_url\s*\}\}/gi, vars.verifyUrl)
        .replace(/\{\{\s*date\s*\}\}/gi, vars.date);
}

function buildBrandedHtmlEmail({ plainMessage, verifyUrl, cert, batch }) {
    const paragraphs = escapeHtml(plainMessage)
        .split(/\n{2,}/)
        .map((p) => `<p style="margin:0 0 14px;line-height:1.6;color:#334155;">${p.replace(/\n/g, '<br/>')}</p>`)
        .join('');

    return `<!DOCTYPE html>
<html>
<body style="margin:0;padding:24px;background:#f1f5f9;font-family:Arial,Helvetica,sans-serif;">
  <div style="max-width:600px;margin:0 auto;background:#ffffff;border-radius:14px;overflow:hidden;border:1px solid #e2e8f0;">
    <div style="background:#1a365d;padding:20px 24px;color:#ffffff;">
      <div style="font-size:12px;letter-spacing:1px;text-transform:uppercase;color:#fbd38d;font-weight:700;">
        A.P. Shah Institute of Technology
      </div>
      <div style="font-size:18px;font-weight:700;margin-top:4px;">
        ${escapeHtml(batch.issuer_name || 'Department of Information Technology')}
      </div>
    </div>
    <div style="padding:24px;">
      ${paragraphs}
      <div style="margin:22px 0;padding:16px;background:#f8fafc;border:1px solid #e2e8f0;border-radius:10px;">
        <div style="font-size:13px;color:#64748b;margin-bottom:4px;">Certificate ID</div>
        <div style="font-family:monospace;font-size:16px;font-weight:700;color:#0f172a;">${escapeHtml(cert.cert_code)}</div>
        <div style="font-size:13px;color:#475569;margin-top:6px;">
          <strong>Award / Position:</strong> ${escapeHtml(cert.position)}
        </div>
      </div>
      <div style="text-align:center;margin:24px 0 8px;">
        <a href="${escapeHtml(verifyUrl)}"
           style="display:inline-block;background:#1a365d;color:#ffffff;text-decoration:none;font-weight:700;font-size:15px;padding:13px 26px;border-radius:10px;">
          View &amp; Download Certificate
        </a>
      </div>
    </div>
    <div style="padding:14px 24px;background:#f8fafc;border-top:1px solid #e2e8f0;font-size:12px;color:#64748b;text-align:center;">
      Official digital certificate verification powered by IT Department, APSIT.
    </div>
  </div>
</body>
</html>`;
}

export async function POST(request) {
    try {
        const auth = await requireAdmin();
        if (auth.error) {
            return NextResponse.json({ error: auth.error }, { status: auth.status });
        }

        if (!isGmailConfigured()) {
            return NextResponse.json(
                {
                    error:
                        'Gmail OAuth2 is not configured yet. Add GMAIL_CLIENT_ID, GMAIL_CLIENT_SECRET, GMAIL_REFRESH_TOKEN, and GMAIL_SENDER_EMAIL to your environment variables.',
                },
                { status: 400 }
            );
        }

        const body = await request.json();
        const batchId = body?.batchId;
        const items = Array.isArray(body?.items) ? body.items : [];
        const subjectTemplate = String(body?.subject || DEFAULT_EMAIL_SUBJECT);
        const bodyTemplate = String(body?.bodyTemplate || DEFAULT_EMAIL_BODY);
        const siteUrl = body?.siteUrl || '';
        const testMode = Boolean(body?.testMode);
        const testRecipientEmail = String(body?.testRecipientEmail || '').trim();
        const clearReissue = Boolean(body?.clearReissue);

        if (!batchId || items.length === 0) {
            return NextResponse.json({ error: 'batchId and items are required' }, { status: 400 });
        }
        if (testMode && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(testRecipientEmail)) {
            return NextResponse.json({ error: 'Please enter a valid test email address.' }, { status: 400 });
        }

        const { data: batch, error: bErr } = await auth.supabaseAdmin
            .from('certificate_batches')
            .select('*')
            .eq('id', batchId)
            .maybeSingle();

        if (bErr || !batch) {
            return NextResponse.json({ error: 'Batch not found' }, { status: 404 });
        }

        const certIds = items.map((i) => i.certId).filter(Boolean);
        const { data: certs, error: cErr } = await auth.supabaseAdmin
            .from('certificates')
            .select('*')
            .eq('batch_id', batchId)
            .in('id', certIds);

        if (cErr) {
            return NextResponse.json({ error: cErr.message }, { status: 500 });
        }

        const certMap = new Map((certs || []).map((c) => [c.id, c]));
        const formattedDate = batch.event_date
            ? new Date(batch.event_date).toLocaleDateString('en-IN', {
                  day: 'numeric',
                  month: 'long',
                  year: 'numeric',
              })
            : '';

        const results = [];

        for (const item of items) {
            const cert = certMap.get(item.certId);
            if (!cert) {
                results.push({ certId: item.certId, success: false, error: 'Certificate not found' });
                continue;
            }

            const targetEmail = testMode ? testRecipientEmail : cert.recipient_email;
            if (!targetEmail) {
                if (!testMode) {
                    await auth.supabaseAdmin
                        .from('certificates')
                        .update({
                            email_status: 'failed',
                            email_error: 'Missing recipient email address',
                            updated_at: new Date().toISOString(),
                        })
                        .eq('id', cert.id);
                }
                results.push({ certId: cert.id, success: false, error: 'Missing recipient email' });
                continue;
            }

            const verifyUrl = buildVerifyUrl(cert.cert_code, siteUrl);
            const vars = {
                name: cert.recipient_name,
                event: batch.event_title,
                position: cert.position,
                certId: cert.cert_code,
                verifyUrl,
                date: formattedDate,
            };

            const subject = `${testMode ? '[TEST] ' : ''}${interpolateTemplate(subjectTemplate, vars)}`;
            const plainText = interpolateTemplate(bodyTemplate, vars);
            const html = buildBrandedHtmlEmail({ plainMessage: plainText, verifyUrl, cert, batch });

            const attachments = [];
            if (Array.isArray(item.attachments)) {
                for (const att of item.attachments) {
                    if (att?.contentBase64) {
                        attachments.push({
                            filename: att.filename || `${cert.cert_code}.pdf`,
                            mimeType: att.mimeType || 'application/pdf',
                            contentBase64: att.contentBase64,
                        });
                    }
                }
            }

            try {
                await sendGmailMessage({
                    to: targetEmail,
                    subject,
                    html,
                    text: plainText,
                    attachments,
                });

                if (!testMode) {
                    const now = new Date().toISOString();
                    const patch = {
                        email_status: 'sent',
                        email_error: null,
                        emailed_at: now,
                        updated_at: now,
                    };
                    if (clearReissue) {
                        patch.needs_reissue = false;
                    }
                    await auth.supabaseAdmin.from('certificates').update(patch).eq('id', cert.id);
                }

                results.push({ certId: cert.id, success: true });
            } catch (sendErr) {
                const msg = sendErr?.message || 'Send failed';
                if (!testMode) {
                    await auth.supabaseAdmin
                        .from('certificates')
                        .update({
                            email_status: 'failed',
                            email_error: msg,
                            updated_at: new Date().toISOString(),
                        })
                        .eq('id', cert.id);
                }
                results.push({ certId: cert.id, success: false, error: msg });
            }
        }

        return NextResponse.json({ results });
    } catch (err) {
        console.error('Send certificates API error:', err);
        return NextResponse.json({ error: 'Failed to dispatch certificate emails' }, { status: 500 });
    }
}
