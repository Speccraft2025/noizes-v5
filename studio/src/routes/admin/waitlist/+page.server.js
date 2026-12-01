import { createClient } from '@supabase/supabase-js';
import { PUBLIC_SUPABASE_URL } from '$app/env/public';
import { SUPABASE_SERVICE_ROLE_KEY } from '$app/env/private';

export async function load() {
  const sb = createClient(PUBLIC_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: entries, error } = await sb
    .from('waitlist_archive')
    .select('id, email, role, source, created_at')
    .order('created_at', { ascending: false })
    .limit(1000);

  return { entries: entries ?? [], archiveError: error ? 'Archived entries are temporarily unavailable.' : null };
}
