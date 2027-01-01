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
        .replace(/\{\{\s*date\s*\}\}/gi, vars.date)
        .replace(/\{\{\s*team\s*\}\}/gi, vars.team || '');
}

function buildTeamBundleHtmlEmail({ batch, teamName, leaderName, memberEntries }) {
    const recipientHeading = leaderName
        ? `Dear ${escapeHtml(leaderName)},`
        : teamName
        ? `Dear Team ${escapeHtml(teamName)} Leader,`
        : 'Dear Team Leader,';

    const rowsHtml = memberEntries
        .map(({ cert, verifyUrl }) => {
            const roleLabel = cert.extra_data?.role ? ` (${escapeHtml(cert.extra_data.role)})` : '';
            const missingOwnNote = !cert.recipient_email
                ? '<span style="font-size:11px;color:#b45309;margin-left:6px;">(No member email provided)</span>'
                : '';
            return `<div style="padding:14px 16px;background:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;margin-bottom:10px;">
        <div style="font-size:15px;font-weight:700;color:#0f172a;">${escapeHtml(cert.recipient_name)}${roleLabel}${missingOwnNote}</div>
        <div style="font-size:13px;color:#475569;margin-top:4px;">
          <strong>Position:</strong> ${escapeHtml(cert.position)} &nbsp;·&nbsp; <strong>ID:</strong> <code style="font-family:monospace;color:#1a365d;">${escapeHtml(cert.cert_code)}</code>
        </div>
        <div style="margin-top:10px;">
          <a href="${escapeHtml(verifyUrl)}" style="display:inline-block;background:#2c5282;color:#ffffff;text-decoration:none;font-weight:600;font-size:13px;padding:8px 14px;border-radius:6px;">
            View &amp; Download Certificate
          </a>
        </div>
      </div>`;
        })
        .join('');

    return `<!DOCTYPE html>
<html>
<body style="margin:0;padding:24px;background:#f1f5f9;font-family:Arial,Helvetica,sans-serif;">
  <div style="max-width:640px;margin:0 auto;background:#ffffff;border-radius:12px;overflow:hidden;border:1px solid #e2e8f0;">
    <div style="background:#1a365d;padding:20px 24px;color:#ffffff;">
      <div style="font-size:12px;letter-spacing:1px;text-transform:uppercase;color:#fbd38d;font-weight:700;">
        A.P. Shah Institute of Technology
      </div>
      <div style="font-size:18px;font-weight:700;margin-top:4px;">
        ${escapeHtml(batch.issuer_name || 'Department of Information Technology')}
      </div>
    </div>
    <div style="padding:24px;">
      <p style="margin:0 0 12px;line-height:1.6;color:#0f172a;">${recipientHeading}</p>
      <p style="margin:0 0 12px;line-height:1.6;color:#1a365d;font-weight:600;">
        Congratulations to you and your team on participating in ${escapeHtml(batch.event_title)} organized by ${escapeHtml(batch.issuer_name || 'Department of Information Technology, APSIT')}!
      </p>
      <p style="margin:0 0 16px;line-height:1.6;color:#334155;">
        Individual certificates for ${teamName ? `<strong>Team ${escapeHtml(teamName)}</strong>` : 'your team'} are included below. Because one or more teammates did not have an individual email address on file, all team member certificates have been sent to you to share with your team.
      </p>
      ${rowsHtml}
      <p style="margin:16px 0 0;line-height:1.6;color:#475569;font-size:13px;">
        Warm regards,<br/>${escapeHtml(batch.issuer_name || 'Department of Information Technology, APSIT')}
      </p>
    </div>
    <div style="padding:14px 24px;background:#f8fafc;border-top:1px solid #e2e8f0;font-size:12px;color:#64748b;text-align:center;">
      Official digital certificate verification powered by IT Department, APSIT.
    </div>
  </div>
</body>
</html>`;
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

        const certIds = Array.from(
            new Set(
                items.flatMap((i) => [
                    ...(Array.isArray(i.certIds) ? i.certIds : []),
                    ...(i.certId ? [i.certId] : []),
                ])
            )
        ).filter(Boolean);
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
            const itemCertIds = Array.isArray(item.certIds) && item.certIds.length > 0
                ? item.certIds
                : item.certId
                ? [item.certId]
                : [];
            const bundleCerts = itemCertIds.map((id) => certMap.get(id)).filter(Boolean);

            if (bundleCerts.length === 0) {
                for (const id of itemCertIds) {
                    results.push({ certId: id, success: false, error: 'Certificate not found' });
                }
                continue;
            }

            const primaryCert = bundleCerts[0];
            const isLeaderBundle = Boolean(item.isLeaderBundle || bundleCerts.length > 1);
            const resolvedEmail =
                item.targetEmail ||
                primaryCert.recipient_email ||
                primaryCert.extra_data?.leader_email ||
                '';
            const targetEmail = testMode ? testRecipientEmail : resolvedEmail;

            if (!targetEmail) {
                if (!testMode) {
                    await auth.supabaseAdmin
                        .from('certificates')
                        .update({
                            email_status: 'failed',
                            email_error: 'Missing recipient and leader email address',
                            updated_at: new Date().toISOString(),
                        })
                        .in('id', bundleCerts.map((c) => c.id));
                }
                for (const c of bundleCerts) {
                    results.push({ certId: c.id, success: false, error: 'Missing recipient email' });
                }
                continue;
            }

            let subject = '';
            let plainText = '';
            let html = '';

            if (isLeaderBundle) {
                const teamName = item.teamName || primaryCert.extra_data?.team_name || '';
                const leaderName = item.leaderName || primaryCert.extra_data?.leader_name || '';
                const memberEntries = bundleCerts.map((cert) => ({
                    cert,
                    verifyUrl: buildVerifyUrl(cert.cert_code, siteUrl),
                }));

                subject = `${testMode ? '[TEST] ' : ''}Congratulations! Team Certificates for ${batch.event_title}${teamName ? ` — ${teamName}` : ''}`;
                plainText = [
                    leaderName ? `Dear ${leaderName},` : 'Dear Team Leader,',
                    '',
                    `Congratulations to you and your team on participating in ${batch.event_title} organized by ${batch.issuer_name || 'Department of Information Technology, APSIT'}!`,
                    '',
                    `Individual certificates for ${teamName ? `Team ${teamName}` : 'your team'} are listed below (sent to you because one or more teammates did not have an email address on file):`,
                    '',
                    ...memberEntries.map(
                        ({ cert, verifyUrl }) =>
                            `- ${cert.recipient_name} (${cert.position}) | ID: ${cert.cert_code}\n  ${verifyUrl}`
                    ),
                    '',
                    'Warm regards,',
                    batch.issuer_name || 'Department of Information Technology, APSIT',
                ].join('\n');
                html = buildTeamBundleHtmlEmail({ batch, teamName, leaderName, memberEntries });
            } else {
                const verifyUrl = buildVerifyUrl(primaryCert.cert_code, siteUrl);
                const vars = {
                    name: primaryCert.recipient_name,
                    event: batch.event_title,
                    position: primaryCert.position,
                    certId: primaryCert.cert_code,
                    verifyUrl,
                    date: formattedDate,
                    team: primaryCert.extra_data?.team_name || '',
                };

                subject = `${testMode ? '[TEST] ' : ''}${interpolateTemplate(subjectTemplate, vars)}`;
                let resolvedPlain = interpolateTemplate(bodyTemplate, vars);
                if (!/\bcongrat/i.test(resolvedPlain)) {
                    resolvedPlain = `Congratulations on ${batch.event_title}!\n\n${resolvedPlain}`;
                }
                plainText = resolvedPlain;
                html = buildBrandedHtmlEmail({ plainMessage: plainText, verifyUrl, cert: primaryCert, batch });
            }

            const attachments = [];
            if (Array.isArray(item.attachments)) {
                for (const att of item.attachments) {
                    if (att?.contentBase64) {
                        attachments.push({
                            filename: att.filename || `${primaryCert.cert_code}.pdf`,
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
                    await auth.supabaseAdmin
                        .from('certificates')
                        .update(patch)
                        .in('id', bundleCerts.map((c) => c.id));
                }

                for (const c of bundleCerts) {
                    results.push({ certId: c.id, success: true });
                }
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
                        .in('id', bundleCerts.map((c) => c.id));
                }
                for (const c of bundleCerts) {
                    results.push({ certId: c.id, success: false, error: msg });
                }
            }
        }

        return NextResponse.json({ results });
    } catch (err) {
        console.error('Send certificates API error:', err);
        return NextResponse.json({ error: 'Failed to dispatch certificate emails' }, { status: 500 });
    }
}
