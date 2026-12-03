import { fail, redirect } from '@sveltejs/kit';
import { PUBLIC_SUPABASE_URL } from '$app/env/public';

function safeNext(value) {
  const path = String(value || '');
  return path.startsWith('/') && !path.startsWith('//') && !path.includes('\\') ? path : '';
}

function homeFor(role) {
  return role === 'creator' ? '/studio' : '/exchange';
}

export async function load({ locals, url }) {
  if (locals.session) {
    throw redirect(303, safeNext(url.searchParams.get('next')) || homeFor(locals.profile?.role));
  }
  return {
    next: safeNext(url.searchParams.get('next')),
    notice: url.searchParams.get('notice') ?? (url.searchParams.get('error') ? 'auth_failed' : null)
  };
}

export const actions = {
  google: async ({ request, url, locals }) => {
    const form = await request.formData();
    const next = safeNext(form.get('next'));
    const callback = new URL('/auth/callback', url.origin);
    if (next) callback.searchParams.set('next', next);
    const { data, error } = await locals.supabase.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: callback.toString() }
    });
    if (error || !data?.url) return fail(400, { error: 'Google sign-in is unavailable right now. Please try again.' });
    const supabaseOrigin = new URL(PUBLIC_SUPABASE_URL).origin;
    throw redirect(303, data.url, { external: [supabaseOrigin] });
  },

  email: async (event) => {
    const form = await event.request.formData();
    const email = form.get('email')?.toString().trim().toLowerCase();
    const password = form.get('password')?.toString();
    const next = safeNext(form.get('next'));
    if (!email || !password) return fail(400, { error: 'Email and password are required.' });

    const supabase = event.locals.supabase;
    const { data, error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) return fail(401, { error: 'Invalid email or password.' });

    const { data: profile } = await supabase.from('profiles').select('role').eq('id', data.user.id).maybeSingle();
    throw redirect(303, next || homeFor(profile?.role));
  }
};
