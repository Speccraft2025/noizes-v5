import { fail, redirect } from '@sveltejs/kit';
import { createSupabaseServerClient } from '#lib/server/supabase.js';

export async function load({ locals, url }) {
  if (locals.session) throw redirect(303, url.searchParams.get('next') || '/exchange');
  // ?error= is what the callback redirects with when an auth link fails; surface it
  // as a notice so the page always explains itself rather than rendering a bare
  // form that invites the user to just try again.
  return {
    notice: url.searchParams.get('notice') ?? (url.searchParams.get('error') ? 'auth_failed' : null)
  };
}

function nextParam(request) {
  return new URL(request.url).searchParams.get('next') || '/exchange';
}

export const actions = {
  // Email/password sign-in. Invite membership is
  // re-checked on every request in hooks.server.js, so a valid password for a
  // de-invited account still can't get in.
  email: async (event) => {
    const form = await event.request.formData();
    const email = form.get('email')?.toString().trim().toLowerCase();
    const password = form.get('password')?.toString();

    if (!email || !password) return fail(400, { error: 'Email and password are required.' });

    const supabase = createSupabaseServerClient(event);
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    // Uniform message — never reveal whether an email exists.
    if (error) return fail(401, { error: 'Invalid email or password.' });

    throw redirect(303, nextParam(event.request));
  }
};
