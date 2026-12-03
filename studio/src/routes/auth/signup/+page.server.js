import { fail, redirect } from '@sveltejs/kit';
import { PUBLIC_SUPABASE_URL } from '$app/env/public';

function safeNext(value) {
  const path = String(value || '');
  return path.startsWith('/') && !path.startsWith('//') && !path.includes('\\') ? path : '';
}

export async function load({ locals, url }) {
  if (locals.session) {
    throw redirect(303, locals.profile?.role === 'creator' ? '/studio' : '/exchange');
  }
  return { next: safeNext(url.searchParams.get('next')) };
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
    if (error || !data?.url) return fail(400, { error: 'Google sign-up is unavailable right now. Please try again.' });
    const supabaseOrigin = new URL(PUBLIC_SUPABASE_URL).origin;
    throw redirect(303, data.url, { external: [supabaseOrigin] });
  },

  email: async ({ request, url, locals }) => {
    const form = await request.formData();
    const displayName = form.get('display_name')?.toString().trim();
    const email = form.get('email')?.toString().trim().toLowerCase();
    const password = form.get('password')?.toString() ?? '';
    const next = safeNext(form.get('next'));

    if (!displayName || displayName.length > 80) return fail(400, { error: 'Enter a name (80 characters max).' });
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return fail(400, { error: 'Enter a valid email address.' });
    if (password.length < 10) return fail(400, { error: 'Use a password with at least 10 characters.' });

    const callback = new URL('/auth/callback', url.origin);
    if (next) callback.searchParams.set('next', next);
    const { data, error } = await locals.supabase.auth.signUp({
      email,
      password,
      options: {
        data: { display_name: displayName },
        emailRedirectTo: callback.toString(),
      }
    });
    if (error) {
      return fail(400, { error: 'We could not create that account. Check the details or try signing in.' });
    }
    if (data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
      return fail(400, { error: 'An account may already exist for that email. Try signing in or resetting your password.' });
    }

    if (data.session && data.user) {
      const { data: profile } = await locals.supabase.from('profiles').select('role').eq('id', data.user.id).maybeSingle();
      throw redirect(303, next || (profile?.role === 'creator' ? '/studio' : '/exchange'));
    }
    return { success: true, email };
  }
};
