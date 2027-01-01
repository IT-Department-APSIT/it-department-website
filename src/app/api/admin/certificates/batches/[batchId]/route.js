import { NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/supabase/admin';
import { generateCertificateCode } from '@/lib/certificates/idGenerator';
import { getGmailConfigSummary } from '@/lib/certificates/gmail';
import { normalizeWhitespace } from '@/lib/certificates/validation';

export async function GET(_request, { params }) {
    try {
        const auth = await requireAdmin();
        if (auth.error) {
            return NextResponse.json({ error: auth.error }, { status: auth.status });
        }

        const resolved = await params;
        const batchId = resolved?.batchId;

        const [{ data: batch, error: bErr }, { data: templates, error: tErr }, { data: certs, error: cErr }] =
            await Promise.all([
                auth.supabaseAdmin.from('certificate_batches').select('*').eq('id', batchId).maybeSingle(),
                auth.supabaseAdmin
                    .from('certificate_templates')
                    .select('*')
                    .eq('batch_id', batchId)
                    .order('position_name', { ascending: true }),
                auth.supabaseAdmin
                    .from('certificates')
                    .select('*')
                    .eq('batch_id', batchId)
                    .order('created_at', { ascending: true }),
            ]);

        if (bErr) return NextResponse.json({ error: bErr.message }, { status: 500 });
        if (!batch) return NextResponse.json({ error: 'Batch not found' }, { status: 404 });
        if (tErr) return NextResponse.json({ error: tErr.message }, { status: 500 });
        if (cErr) return NextResponse.json({ error: cErr.message }, { status: 500 });

        return NextResponse.json({
            batch,
            templates: templates || [],
            certificates: certs || [],
            gmail: getGmailConfigSummary(),
        });
    } catch (err) {
        console.error('GET batch detail error:', err);
        return NextResponse.json({ error: 'Failed to load batch details' }, { status: 500 });
    }
}

export async function PATCH(request, { params }) {
    try {
        const auth = await requireAdmin();
        if (auth.error) {
            return NextResponse.json({ error: auth.error }, { status: auth.status });
        }

        const resolved = await params;
        const batchId = resolved?.batchId;
        const body = await request.json();
        const action = body?.action;

        const { data: batch, error: batchFetchErr } = await auth.supabaseAdmin
            .from('certificate_batches')
            .select('*')
            .eq('id', batchId)
            .maybeSingle();

        if (batchFetchErr) return NextResponse.json({ error: batchFetchErr.message }, { status: 500 });
        if (!batch) return NextResponse.json({ error: 'Batch not found' }, { status: 404 });

        if (action === 'update_batch') {
            const updates = {
                updated_at: new Date().toISOString(),
            };
            if (body.event_title !== undefined) updates.event_title = normalizeWhitespace(body.event_title);
            if (body.event_date !== undefined) updates.event_date = body.event_date || null;
            if (body.issuer_name !== undefined) updates.issuer_name = normalizeWhitespace(body.issuer_name);
            if (body.output_format !== undefined) updates.output_format = body.output_format;
            if (body.email_subject !== undefined) updates.email_subject = String(body.email_subject);
            if (body.email_body !== undefined) updates.email_body = String(body.email_body);

            const { data, error } = await auth.supabaseAdmin
                .from('certificate_batches')
                .update(updates)
                .eq('id', batchId)
                .select()
                .single();

            if (error) return NextResponse.json({ error: error.message }, { status: 500 });
            return NextResponse.json({ batch: data });
        }

        if (action === 'update_templates') {
            const templates = Array.isArray(body.templates) ? body.templates : [];
            const now = new Date().toISOString();

            for (const t of templates) {
                const payload = {
                    batch_id: batchId,
                    position_name: normalizeWhitespace(t.position_name) || batch.default_position,
                    image_url: t.image_url,
                    image_width: Number(t.image_width) || 1920,
                    image_height: Number(t.image_height) || 1080,
                    custom_font_url: t.custom_font_url || null,
                    custom_font_name: t.custom_font_name || null,
                    layout_config: t.layout_config || {},
                    updated_at: now,
                };

                const { error } = await auth.supabaseAdmin
                    .from('certificate_templates')
                    .upsert(payload, { onConflict: 'batch_id,position_name' });

                if (error) return NextResponse.json({ error: error.message }, { status: 500 });
            }

            // Optionally flag affected positions for partial reissue when template changes
            if (Array.isArray(body.flagPositionsForReissue) && body.flagPositionsForReissue.length > 0) {
                await auth.supabaseAdmin
                    .from('certificates')
                    .update({ needs_reissue: true, updated_at: now })
                    .eq('batch_id', batchId)
                    .in('position', body.flagPositionsForReissue);
            }

            const { data: updatedTemplates } = await auth.supabaseAdmin
                .from('certificate_templates')
                .select('*')
                .eq('batch_id', batchId);

            return NextResponse.json({ templates: updatedTemplates || [] });
        }

        if (action === 'bulk_update_rows') {
            const updates = Array.isArray(body.updates) ? body.updates : [];
            if (updates.length === 0) {
                return NextResponse.json({ error: 'No row updates provided' }, { status: 400 });
            }

            const now = new Date().toISOString();
            const updatedIds = [];

            // Fetch existing rows for version increment
            const ids = updates.map((u) => u.id).filter(Boolean);
            const { data: existingRows, error: exErr } = await auth.supabaseAdmin
                .from('certificates')
                .select('id, version')
                .eq('batch_id', batchId)
                .in('id', ids);

            if (exErr) return NextResponse.json({ error: exErr.message }, { status: 500 });
            const versionMap = new Map((existingRows || []).map((r) => [r.id, r.version || 1]));

            for (const item of updates) {
                if (!item.id || !versionMap.has(item.id)) continue;
                const nextVersion = versionMap.get(item.id) + 1;
                const rowPatch = {
                    recipient_name: normalizeWhitespace(item.recipient_name),
                    recipient_email: normalizeWhitespace(item.recipient_email).toLowerCase() || null,
                    position: normalizeWhitespace(item.position) || batch.default_position,
                    version: nextVersion,
                    needs_reissue: item.needs_reissue !== undefined ? Boolean(item.needs_reissue) : true,
                    last_reissued_at: now,
                    updated_at: now,
                };

                const { error: uErr } = await auth.supabaseAdmin
                    .from('certificates')
                    .update(rowPatch)
                    .eq('id', item.id)
                    .eq('batch_id', batchId);

                if (uErr) return NextResponse.json({ error: uErr.message }, { status: 500 });
                updatedIds.push(item.id);
            }

            const { data: allCerts } = await auth.supabaseAdmin
                .from('certificates')
                .select('*')
                .eq('batch_id', batchId)
                .order('created_at', { ascending: true });

            return NextResponse.json({
                updatedCount: updatedIds.length,
                certificates: allCerts || [],
            });
        }

        if (action === 'add_rows') {
            const rows = Array.isArray(body.rows) ? body.rows : [];
            if (rows.length === 0) {
                return NextResponse.json({ error: 'No rows provided' }, { status: 400 });
            }

            const newRows = rows.map((r) => ({
                batch_id: batchId,
                cert_code: generateCertificateCode(batch.code_prefix, 6),
                recipient_name: normalizeWhitespace(r.recipient_name),
                recipient_email: normalizeWhitespace(r.recipient_email).toLowerCase() || null,
                position: normalizeWhitespace(r.position) || batch.default_position,
                extra_data: r.extra_data || {},
                status: 'active',
                version: 1,
                needs_reissue: true,
                email_status: 'pending',
            }));

            const { error: insErr } = await auth.supabaseAdmin.from('certificates').insert(newRows);
            if (insErr) return NextResponse.json({ error: insErr.message }, { status: 500 });

            const { data: allCerts } = await auth.supabaseAdmin
                .from('certificates')
                .select('*')
                .eq('batch_id', batchId)
                .order('created_at', { ascending: true });

            return NextResponse.json({ certificates: allCerts || [] });
        }

        if (action === 'revoke' || action === 'restore') {
            const ids = Array.isArray(body.ids) ? body.ids : [];
            if (ids.length === 0) {
                return NextResponse.json({ error: 'Select at least one certificate' }, { status: 400 });
            }

            const now = new Date().toISOString();
            const patch =
                action === 'revoke'
                    ? {
                          status: 'revoked',
                          revoked_reason: normalizeWhitespace(body.reason) || 'Revoked by department admin',
                          revoked_at: now,
                          updated_at: now,
                      }
                    : {
                          status: 'active',
                          revoked_reason: null,
                          revoked_at: null,
                          updated_at: now,
                      };

            const { error: revErr } = await auth.supabaseAdmin
                .from('certificates')
                .update(patch)
                .eq('batch_id', batchId)
                .in('id', ids);

            if (revErr) return NextResponse.json({ error: revErr.message }, { status: 500 });

            const { data: allCerts } = await auth.supabaseAdmin
                .from('certificates')
                .select('*')
                .eq('batch_id', batchId)
                .order('created_at', { ascending: true });

            return NextResponse.json({ certificates: allCerts || [] });
        }

        if (action === 'mark_reissued') {
            const ids = Array.isArray(body.ids) ? body.ids : [];
            if (ids.length === 0) {
                return NextResponse.json({ error: 'No certificate IDs provided' }, { status: 400 });
            }

            const now = new Date().toISOString();
            const { error } = await auth.supabaseAdmin
                .from('certificates')
                .update({ needs_reissue: false, last_reissued_at: now, updated_at: now })
                .eq('batch_id', batchId)
                .in('id', ids);

            if (error) return NextResponse.json({ error: error.message }, { status: 500 });

            const { data: allCerts } = await auth.supabaseAdmin
                .from('certificates')
                .select('*')
                .eq('batch_id', batchId)
                .order('created_at', { ascending: true });

            return NextResponse.json({ certificates: allCerts || [] });
        }

        return NextResponse.json({ error: 'Unknown action' }, { status: 400 });
    } catch (err) {
        console.error('PATCH batch error:', err);
        return NextResponse.json({ error: 'Failed to update batch' }, { status: 500 });
    }
}

export async function DELETE(_request, { params }) {
    try {
        const auth = await requireAdmin();
        if (auth.error) {
            return NextResponse.json({ error: auth.error }, { status: auth.status });
        }

        const resolved = await params;
        const batchId = resolved?.batchId;

        const { error } = await auth.supabaseAdmin
            .from('certificate_batches')
            .delete()
            .eq('id', batchId);

        if (error) {
            return NextResponse.json({ error: error.message }, { status: 500 });
        }

        return NextResponse.json({ success: true });
    } catch (err) {
        console.error('DELETE batch error:', err);
        return NextResponse.json({ error: 'Failed to delete batch' }, { status: 500 });
    }
}
