import { fail, redirect } from '@sveltejs/kit';
import { getSupabaseServiceRoleClient } from '#lib/server/supabase.js';
import { useLink, validCode } from '#lib/server/creator-claims.js';

const KEY = 'nz_creator_claim';
const invalid = 'This link is expired, already used or for a different verified email. Ask the sender to reissue it.';
export async function load({ locals, cookies }) {
  const code = cookies.get(KEY);
  const signedIn = !!locals.user;
  const name = signedIn && code ? await useLink(getSupabaseServiceRoleClient(), locals, code) : null;
  return { signedIn, name, hasCode: validCode(code) };
}

export const actions = {
  prepare: async ({ request, cookies }) => {
    const code = (await request.formData()).get('code');
    if (!validCode(code)) return fail(400, { error: invalid });
    cookies.set(KEY, code, { path: '/claim', httpOnly: true, sameSite: 'lax', secure: true, maxAge: 1800 });
    cookies.set('nz_claim_return', '1', { path: '/auth/callback', httpOnly: true, sameSite: 'lax', secure: true, maxAge: 1800 });
    redirect(303, '/claim');
  },
  accept: async ({ request, locals, cookies }) => {
    const form = await request.formData();
    if (!locals.user || form.get('authority') !== 'yes') return fail(403, { error: 'Confirm your authority to claim this name.' });
    const db = getSupabaseServiceRoleClient();
    const code = cookies.get(KEY);
    const shown = await useLink(db, locals, code);
    if (!shown || form.get('reservation') !== shown) return fail(409, { error: 'Reopen the invitation and confirm the displayed artist.' });
    const name = await useLink(db, locals, code, true);
    if (!name) return fail(409, { error: invalid });
    cookies.delete('nz_claim_return', { path: '/auth/callback' });
    cookies.delete(KEY, { path: '/claim' });
    redirect(303, '/settings?claimed=1#creator');
  }
};
