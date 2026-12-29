import { createAdminClient } from '@/lib/supabase/admin';

/**
 * Fetch public-safe certificate verification details.
 * Explicitly strips recipient_email and spreadsheet extra_data so PII is never exposed.
 */
export async function getPublicVerificationData(certCode) {
    const cleanCode = decodeURIComponent(String(certCode || '')).trim();
    if (!cleanCode) return null;

    const supabaseAdmin = createAdminClient();

    const { data: cert, error } = await supabaseAdmin
        .from('certificates')
        .select(`
            cert_code,
            recipient_name,
            position,
            status,
            revoked_reason,
            revoked_at,
            version,
            last_reissued_at,
            created_at,
            batch_id
        `)
        .eq('cert_code', cleanCode)
        .maybeSingle();

    if (error || !cert) {
        return null;
    }

    const [{ data: batch }, { data: templates }] = await Promise.all([
        supabaseAdmin
            .from('certificate_batches')
            .select('id, event_title, event_date, issuer_name, output_format')
            .eq('id', cert.batch_id)
            .maybeSingle(),
        supabaseAdmin
            .from('certificate_templates')
            .select('position_name, image_url, image_width, image_height, custom_font_url, custom_font_name, layout_config')
            .eq('batch_id', cert.batch_id),
    ]);

    const template =
        templates?.find((t) => t.position_name === cert.position) ||
        templates?.[0] ||
        null;

    return {
        certificate: {
            cert_code: cert.cert_code,
            recipient_name: cert.recipient_name,
            position: cert.position,
            status: cert.status,
            revoked_reason: cert.revoked_reason,
            revoked_at: cert.revoked_at,
            version: cert.version,
            last_reissued_at: cert.last_reissued_at,
            issued_at: cert.created_at,
        },
        batch: batch || null,
        template,
    };
}
