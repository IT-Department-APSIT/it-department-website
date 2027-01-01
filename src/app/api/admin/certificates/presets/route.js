import { NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/supabase/admin';

export async function GET() {
    try {
        const auth = await requireAdmin();
        if (auth.error) {
            return NextResponse.json({ error: auth.error }, { status: auth.status });
        }

        const { data, error } = await auth.supabaseAdmin
            .from('certificate_presets')
            .select('*')
            .order('created_at', { ascending: false });

        if (error) {
            return NextResponse.json({ error: error.message }, { status: 500 });
        }

        return NextResponse.json({ presets: data || [] });
    } catch (err) {
        console.error('GET presets error:', err);
        return NextResponse.json({ error: 'Failed to load presets' }, { status: 500 });
    }
}

export async function POST(request) {
    try {
        const auth = await requireAdmin();
        if (auth.error) {
            return NextResponse.json({ error: auth.error }, { status: auth.status });
        }

        const body = await request.json();
        const name = String(body?.name || '').trim();
        const description = String(body?.description || '').trim();
        const positions = Array.isArray(body?.positions) ? body.positions : [];

        if (!name) {
            return NextResponse.json({ error: 'Preset name is required' }, { status: 400 });
        }
        if (positions.length === 0) {
            return NextResponse.json({ error: 'At least one position design is required' }, { status: 400 });
        }

        const { data, error } = await auth.supabaseAdmin
            .from('certificate_presets')
            .insert({
                name,
                description,
                positions,
                created_by: auth.user.id,
                updated_at: new Date().toISOString(),
            })
            .select()
            .single();

        if (error) {
            return NextResponse.json({ error: error.message }, { status: 500 });
        }

        return NextResponse.json({ preset: data }, { status: 201 });
    } catch (err) {
        console.error('POST preset error:', err);
        return NextResponse.json({ error: 'Failed to save preset' }, { status: 500 });
    }
}

export async function DELETE(request) {
    try {
        const auth = await requireAdmin();
        if (auth.error) {
            return NextResponse.json({ error: auth.error }, { status: auth.status });
        }

        const { searchParams } = new URL(request.url);
        const id = searchParams.get('id');
        if (!id) {
            return NextResponse.json({ error: 'Preset id is required' }, { status: 400 });
        }

        const { error } = await auth.supabaseAdmin
            .from('certificate_presets')
            .delete()
            .eq('id', id);

        if (error) {
            return NextResponse.json({ error: error.message }, { status: 500 });
        }

        return NextResponse.json({ success: true });
    } catch (err) {
        console.error('DELETE preset error:', err);
        return NextResponse.json({ error: 'Failed to delete preset' }, { status: 500 });
    }
}
