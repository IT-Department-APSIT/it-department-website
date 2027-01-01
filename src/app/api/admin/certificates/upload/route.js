import { NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/supabase/admin';

export async function POST(request) {
    try {
        const auth = await requireAdmin();
        if (auth.error) {
            return NextResponse.json({ error: auth.error }, { status: auth.status });
        }

        const formData = await request.formData();
        const file = formData.get('file');
        const folder = String(formData.get('folder') || 'designs').replace(/[^a-zA-Z0-9_-]/g, '');

        if (!file || typeof file === 'string') {
            return NextResponse.json({ error: 'No file provided' }, { status: 400 });
        }

        const originalName = file.name || 'upload.webp';
        const ext = originalName.split('.').pop()?.toLowerCase() || 'webp';
        const allowedImageExts = ['png', 'jpg', 'jpeg', 'webp'];
        const allowedFontExts = ['ttf', 'otf', 'woff', 'woff2'];

        if (!allowedImageExts.includes(ext) && !allowedFontExts.includes(ext)) {
            return NextResponse.json(
                { error: 'Unsupported file type. Allowed: PNG, JPG, WebP, TTF, OTF, WOFF, WOFF2' },
                { status: 400 }
            );
        }

        const arrayBuffer = await file.arrayBuffer();
        const buffer = Buffer.from(arrayBuffer);
        const filePath = `${folder}/${Date.now()}_${Math.random().toString(36).slice(2, 8)}.${ext}`;

        const { error: uploadError } = await auth.supabaseAdmin.storage
            .from('certificate-templates')
            .upload(filePath, buffer, {
                contentType: file.type || (allowedFontExts.includes(ext) ? 'font/ttf' : 'image/webp'),
                upsert: false,
            });

        if (uploadError) {
            console.error('Storage upload error:', uploadError);
            return NextResponse.json({ error: uploadError.message }, { status: 500 });
        }

        const { data: urlData } = auth.supabaseAdmin.storage
            .from('certificate-templates')
            .getPublicUrl(filePath);

        return NextResponse.json({
            url: urlData.publicUrl,
            path: filePath,
        });
    } catch (err) {
        console.error('Upload API error:', err);
        return NextResponse.json({ error: 'Failed to upload file' }, { status: 500 });
    }
}
