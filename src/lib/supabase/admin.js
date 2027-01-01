import { createClient as createServiceClient } from '@supabase/supabase-js';
import { createClient as createServerSupabase } from '@/lib/supabase/server';

/**
 * Create a Supabase client with Service Role privileges for server-only operations.
 */
export function createAdminClient() {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

    if (!url || !serviceKey) {
        throw new Error('Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY');
    }

    return createServiceClient(url, serviceKey, {
        auth: {
            autoRefreshToken: false,
            persistSession: false,
        },
    });
}

/**
 * Verify that the incoming request belongs to an authenticated admin user.
 * Returns { user, supabaseAdmin } or { error, status }.
 */
export async function requireAdmin() {
    const supabase = await createServerSupabase();
    const {
        data: { user },
        error,
    } = await supabase.auth.getUser();

    if (error || !user) {
        return { error: 'Unauthorized', status: 401 };
    }

    return { user, supabaseAdmin: createAdminClient() };
}
