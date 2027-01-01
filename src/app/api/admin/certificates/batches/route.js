import { NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/supabase/admin';
import { generateCertificateCode } from '@/lib/certificates/idGenerator';
import { getGmailConfigSummary } from '@/lib/certificates/gmail';
import { normalizeWhitespace } from '@/lib/certificates/validation';

export async function GET() {
    try {
        const auth = await requireAdmin();
        if (auth.error) {
            return NextResponse.json({ error: auth.error }, { status: auth.status });
        }

        const [{ data: batches, error: batchError }, { data: certs, error: certError }, { data: events }] =
            await Promise.all([
                auth.supabaseAdmin
                    .from('certificate_batches')
                    .select('*')
                    .order('created_at', { ascending: false }),
                auth.supabaseAdmin
                    .from('certificates')
                    .select('batch_id, status, email_status, needs_reissue'),
                auth.supabaseAdmin
                    .from('events')
                    .select('id, event_name, event_date')
                    .order('event_date', { ascending: false }),
            ]);

        if (batchError) {
            return NextResponse.json({ error: batchError.message }, { status: 500 });
        }
        if (certError) {
            return NextResponse.json({ error: certError.message }, { status: 500 });
        }

        const statsByBatch = {};
        for (const c of certs || []) {
            if (!statsByBatch[c.batch_id]) {
                statsByBatch[c.batch_id] = {
                    total: 0,
                    active: 0,
                    revoked: 0,
                    needs_reissue: 0,
                    email_sent: 0,
                    email_failed: 0,
                    email_pending: 0,
                };
            }
            const s = statsByBatch[c.batch_id];
            s.total += 1;
            if (c.status === 'revoked') s.revoked += 1;
            else s.active += 1;
            if (c.needs_reissue) s.needs_reissue += 1;
            if (c.email_status === 'sent') s.email_sent += 1;
            else if (c.email_status === 'failed') s.email_failed += 1;
            else s.email_pending += 1;
        }

        const enriched = (batches || []).map((b) => ({
            ...b,
            stats: statsByBatch[b.id] || {
                total: 0,
                active: 0,
                revoked: 0,
                needs_reissue: 0,
                email_sent: 0,
                email_failed: 0,
                email_pending: 0,
            },
        }));

        return NextResponse.json({
            batches: enriched,
            events: events || [],
            gmail: getGmailConfigSummary(),
        });
    } catch (err) {
        console.error('GET batches error:', err);
        return NextResponse.json({ error: 'Failed to load certificate batches' }, { status: 500 });
    }
}

export async function POST(request) {
    try {
        const auth = await requireAdmin();
        if (auth.error) {
            return NextResponse.json({ error: auth.error }, { status: auth.status });
        }

        const body = await request.json();
        const eventTitle = normalizeWhitespace(body?.event_title);
        const eventDate = body?.event_date || null;
        const eventId = body?.event_id || null;
        const issuerName = normalizeWhitespace(body?.issuer_name) || 'Department of Information Technology, APSIT';
        const codePrefix = normalizeWhitespace(body?.code_prefix) || 'APSIT-IT';
        const defaultPosition = normalizeWhitespace(body?.default_position) || 'Participation';
        const outputFormat = ['png', 'pdf', 'both'].includes(body?.output_format) ? body.output_format : 'both';
        const emailSubject = String(body?.email_subject || '');
        const emailBody = String(body?.email_body || '');
        const templates = Array.isArray(body?.templates) ? body.templates : [];
        const recipients = Array.isArray(body?.recipients) ? body.recipients : [];

        if (!eventTitle) {
            return NextResponse.json({ error: 'Event / occasion title is required' }, { status: 400 });
        }
        if (templates.length === 0) {
            return NextResponse.json({ error: 'At least one certificate design template is required' }, { status: 400 });
        }
        if (recipients.length === 0) {
            return NextResponse.json({ error: 'At least one recipient is required' }, { status: 400 });
        }

        // 1. Insert Batch
        const { data: batch, error: batchError } = await auth.supabaseAdmin
            .from('certificate_batches')
            .insert({
                event_id: eventId,
                event_title: eventTitle,
                event_date: eventDate || null,
                issuer_name: issuerName,
                code_prefix: codePrefix,
                default_position: defaultPosition,
                output_format: outputFormat,
                email_subject: emailSubject,
                email_body: emailBody,
                created_by: auth.user.id,
            })
            .select()
            .single();

        if (batchError) {
            return NextResponse.json({ error: batchError.message }, { status: 500 });
        }

        // 2. Insert Position Templates
        const templateRows = templates.map((t) => ({
            batch_id: batch.id,
            position_name: normalizeWhitespace(t.position_name) || defaultPosition,
            image_url: t.image_url,
            image_width: Number(t.image_width) || 1920,
            image_height: Number(t.image_height) || 1080,
            custom_font_url: t.custom_font_url || null,
            custom_font_name: t.custom_font_name || null,
            layout_config: t.layout_config || {},
        }));

        const { data: insertedTemplates, error: tmplError } = await auth.supabaseAdmin
            .from('certificate_templates')
            .insert(templateRows)
            .select();

        if (tmplError) {
            await auth.supabaseAdmin.from('certificate_batches').delete().eq('id', batch.id);
            return NextResponse.json({ error: tmplError.message }, { status: 500 });
        }

        // 3. Generate unique non-guessable Certificate IDs
        const usedCodes = new Set();
        const certRows = recipients.map((r) => {
            let code = generateCertificateCode(codePrefix, 6);
            while (usedCodes.has(code)) {
                code = generateCertificateCode(codePrefix, 6);
            }
            usedCodes.add(code);

            return {
                batch_id: batch.id,
                cert_code: code,
                recipient_name: normalizeWhitespace(r.recipient_name),
                recipient_email: normalizeWhitespace(r.recipient_email).toLowerCase() || null,
                position: normalizeWhitespace(r.position) || defaultPosition,
                extra_data: r.extra_data && typeof r.extra_data === 'object' ? r.extra_data : {},
                status: 'active',
                version: 1,
                needs_reissue: false,
                email_status: 'pending',
            };
        });

        // Insert in chunks of 500 to keep payload well within Postgres limits
        const insertedCerts = [];
        for (let i = 0; i < certRows.length; i += 500) {
            const slice = certRows.slice(i, i + 500);
            const { data: chunkData, error: certErr } = await auth.supabaseAdmin
                .from('certificates')
                .insert(slice)
                .select();

            if (certErr) {
                await auth.supabaseAdmin.from('certificate_batches').delete().eq('id', batch.id);
                return NextResponse.json({ error: certErr.message }, { status: 500 });
            }
            insertedCerts.push(...(chunkData || []));
        }

        return NextResponse.json(
            {
                batch,
                templates: insertedTemplates || [],
                certificates: insertedCerts,
            },
            { status: 201 }
        );
    } catch (err) {
        console.error('POST batch error:', err);
        return NextResponse.json({ error: 'Failed to create certificate batch' }, { status: 500 });
    }
}
