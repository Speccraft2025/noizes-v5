import { error, fail } from '@sveltejs/kit';
import { getSupabaseServiceRoleClient } from '#lib/server/supabase.js';
import { issueLink } from '#lib/server/creator-claims.js';

function admin(locals) {
  if (!locals.user || locals.user.id !== locals.profile?.id || !locals.profile.is_admin) error(403, 'Admin only.');
  return getSupabaseServiceRoleClient();
}

export async function load({ locals }) {
  const { data, error: err } = await admin(locals).from('creator_reservations')
    .select('id,artist_name,expires_at,claimed_at,profiles!claimed_by(role,kyc_status)').order('artist_name');
  if (err) error(503, 'Unable to load reservations.');
  return { rows: data.map(({ profiles, ...row }) => ({
    ...row, status: row.claimed_at
      ? !profiles ? 'Closed' : profiles.role === 'creator' && profiles.kyc_status === 'approved'
        ? 'Active' : 'Claimed · ' + profiles.kyc_status
      : row.expires_at ? Date.parse(row.expires_at) > Date.now() ? 'Link issued' : 'Expired' : 'Reserved'
  })) };
}

async function change({ request, locals }, revoke) {
  const db = admin(locals);
  const form = await request.formData();
  const result = await issueLink(db, form.get('id'), form.get('email'), revoke);
  return result ?? fail(409, { error: 'Check the address and reservation status, then retry.' });
}

export const actions = { issue: event => change(event, false), revoke: event => change(event, true) };
