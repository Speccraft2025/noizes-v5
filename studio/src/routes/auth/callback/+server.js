import { redirect } from '@sveltejs/kit';
import { createClient } from '@supabase/supabase-js';
import { PUBLIC_SUPABASE_URL } from '$app/env/public';
import { SUPABASE_SERVICE_ROLE_KEY } from '$app/env/private';
import { createSupabaseServerClient } from '#lib/server/supabase.js';

function safeNext(value) {
  const path = String(value || '');
  return path.startsWith('/') && !path.startsWith('//') && !path.includes('\\') ? path : '';
}

export async function GET(event) {
  const { url } = event;
  const code = url.searchParams.get('code');
  const requestedNext = safeNext(url.searchParams.get('next'));

  if (url.searchParams.has('error')) throw redirect(303, '/auth/login?notice=auth_failed');

  if (code) {
    const supabase = createSupabaseServerClient(event);
    const { data, error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error && data.user) {
      // Invites remain a trusted path for collaborator setup. Public sign-ups
      // are not checked against this table and always receive the default role.
      const admin = createClient(PUBLIC_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
        auth: { persistSession: false, autoRefreshToken: false },
      });
      const { data: invite } = await admin
        .from('invites')
        .select('role')
        .eq('email', data.user.email?.toLowerCase())
        .maybeSingle();

      const { data: existing, error: lookupError } = await supabase
        .from('profiles')
        .select('role, password_set')
        .eq('id', data.user.id)
        .maybeSingle();

      if (lookupError) throw redirect(303, '/auth/login?notice=auth_failed');
      if (!existing) {
        const { error: createError } = await admin.from('profiles').insert({
          id: data.user.id,
          email: data.user.email,
          display_name: data.user.user_metadata?.full_name || data.user.user_metadata?.display_name || data.user.email?.split('@')[0],
          avatar_url: data.user.user_metadata?.avatar_url || null,
          role: invite?.role === 'creator' ? 'creator' : 'collector',
          password_set: !invite,
        });
        if (createError && createError.code !== '23505') throw redirect(303, '/auth/login?notice=auth_failed');
      }

      const role = existing?.role ?? (invite?.role === 'creator' ? 'creator' : 'collector');
      const resumeClaim = event.cookies.get('nz_claim_return') === '1';
      if (resumeClaim) event.cookies.delete('nz_claim_return', { path: '/auth/callback' });
      const destination = requestedNext || (resumeClaim ? '/claim' : '') || (role === 'creator' ? '/studio' : '/exchange');
      const isPasswordReset = destination.startsWith('/auth/reset');

      // Email invitations create accounts without a password. Keep that
      // collaborator setup step, while normal email and Google sign-ups use
      // the credential or provider they just selected.
      if (invite && existing?.password_set === false && !isPasswordReset) {
        throw redirect(303, `/auth/reset?setup=1&next=${encodeURIComponent(destination)}`);
      }

      throw redirect(303, destination);
    }
  }

  throw redirect(303, '/auth/login?notice=auth_failed');
}
