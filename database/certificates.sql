-- Certificate Generator Schema for IT Department Website (APSIT)
-- Run this script in your Supabase Dashboard -> SQL Editor

-- 1. Reusable Template Presets (for recurring events like HackScript / Workshops)
CREATE TABLE IF NOT EXISTS public.certificate_presets (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    positions JSONB NOT NULL DEFAULT '[]'::jsonb,
    created_by UUID,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. Certificate Batches (independent of website events table; optional event_id link)
CREATE TABLE IF NOT EXISTS public.certificate_batches (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    event_id UUID REFERENCES public.events(id) ON DELETE SET NULL,
    event_title TEXT NOT NULL,
    event_date DATE,
    issuer_name TEXT NOT NULL DEFAULT 'Department of Information Technology, APSIT',
    code_prefix TEXT NOT NULL DEFAULT 'APSIT-IT',
    default_position TEXT NOT NULL DEFAULT 'Participation',
    output_format TEXT NOT NULL DEFAULT 'both' CHECK (output_format IN ('png', 'pdf', 'both')),
    email_subject TEXT NOT NULL DEFAULT '',
    email_body TEXT NOT NULL DEFAULT '',
    created_by UUID,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. Position Designs & Visual Layout Coordinates (1 template per position in a batch)
CREATE TABLE IF NOT EXISTS public.certificate_templates (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    batch_id UUID NOT NULL REFERENCES public.certificate_batches(id) ON DELETE CASCADE,
    position_name TEXT NOT NULL,
    image_url TEXT NOT NULL,
    image_width INTEGER NOT NULL,
    image_height INTEGER NOT NULL,
    custom_font_url TEXT,
    custom_font_name TEXT,
    layout_config JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (batch_id, position_name)
);

-- 4. Issued Certificates
CREATE TABLE IF NOT EXISTS public.certificates (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    batch_id UUID NOT NULL REFERENCES public.certificate_batches(id) ON DELETE CASCADE,
    cert_code TEXT NOT NULL UNIQUE,
    recipient_name TEXT NOT NULL,
    recipient_email TEXT,
    position TEXT NOT NULL DEFAULT 'Participation',
    extra_data JSONB NOT NULL DEFAULT '{}'::jsonb,
    status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'revoked')),
    revoked_reason TEXT,
    revoked_at TIMESTAMPTZ,
    version INTEGER NOT NULL DEFAULT 1,
    needs_reissue BOOLEAN NOT NULL DEFAULT FALSE,
    last_reissued_at TIMESTAMPTZ,
    email_status TEXT NOT NULL DEFAULT 'pending' CHECK (email_status IN ('pending', 'sent', 'failed')),
    email_error TEXT,
    emailed_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Indexes for fast lookups
CREATE INDEX IF NOT EXISTS idx_certificates_cert_code ON public.certificates (cert_code);
CREATE INDEX IF NOT EXISTS idx_certificates_batch_id ON public.certificates (batch_id);
CREATE INDEX IF NOT EXISTS idx_certificates_email ON public.certificates (batch_id, recipient_email);
CREATE INDEX IF NOT EXISTS idx_certificate_templates_batch_id ON public.certificate_templates (batch_id);

-- Enable Row Level Security (strict: public verification uses server route stripping emails)
ALTER TABLE public.certificate_presets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.certificate_batches ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.certificate_templates ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.certificates ENABLE ROW LEVEL SECURITY;

-- Admin-only authenticated policies
DROP POLICY IF EXISTS "Admins manage certificate_presets" ON public.certificate_presets;
CREATE POLICY "Admins manage certificate_presets"
    ON public.certificate_presets FOR ALL
    TO authenticated
    USING (true)
    WITH CHECK (true);

DROP POLICY IF EXISTS "Admins manage certificate_batches" ON public.certificate_batches;
CREATE POLICY "Admins manage certificate_batches"
    ON public.certificate_batches FOR ALL
    TO authenticated
    USING (true)
    WITH CHECK (true);

DROP POLICY IF EXISTS "Admins manage certificate_templates" ON public.certificate_templates;
CREATE POLICY "Admins manage certificate_templates"
    ON public.certificate_templates FOR ALL
    TO authenticated
    USING (true)
    WITH CHECK (true);

DROP POLICY IF EXISTS "Admins manage certificates" ON public.certificates;
CREATE POLICY "Admins manage certificates"
    ON public.certificates FOR ALL
    TO authenticated
    USING (true)
    WITH CHECK (true);

-- Storage bucket for blank Canva certificate templates & optional custom fonts
INSERT INTO storage.buckets (id, name, public)
VALUES ('certificate-templates', 'certificate-templates', true)
ON CONFLICT (id) DO UPDATE SET public = true;

DROP POLICY IF EXISTS "Public read certificate-templates" ON storage.objects;
CREATE POLICY "Public read certificate-templates"
    ON storage.objects FOR SELECT
    USING (bucket_id = 'certificate-templates');

DROP POLICY IF EXISTS "Authenticated upload certificate-templates" ON storage.objects;
CREATE POLICY "Authenticated upload certificate-templates"
    ON storage.objects FOR INSERT
    TO authenticated
    WITH CHECK (bucket_id = 'certificate-templates');

DROP POLICY IF EXISTS "Authenticated update certificate-templates" ON storage.objects;
CREATE POLICY "Authenticated update certificate-templates"
    ON storage.objects FOR UPDATE
    TO authenticated
    USING (bucket_id = 'certificate-templates');

DROP POLICY IF EXISTS "Authenticated delete certificate-templates" ON storage.objects;
CREATE POLICY "Authenticated delete certificate-templates"
    ON storage.objects FOR DELETE
    TO authenticated
    USING (bucket_id = 'certificate-templates');
