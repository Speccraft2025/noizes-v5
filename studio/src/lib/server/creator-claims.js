import { createHash, randomBytes } from 'node:crypto';

export const validCode = (code) => typeof code === 'string' && /^(?:p_)?[\w-]{43}$/.test(code);
export const emailKey = (value) => String(value ?? '').trim().toLowerCase();
export const claimDigest = (code, email) =>
  createHash('sha256').update('noizes-claim-v1\0' + code + '\0' + emailKey(email)).digest('hex');

export async function issueLink(db, id, recipient, revoke = false, now = Date.now()) {
  const email = emailKey(recipient);
  if (!revoke && email && (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))) return null;
  const code = revoke ? null : (email ? '' : 'p_') + randomBytes(32).toString('base64url');
  const expires = revoke ? null : new Date(now + 7 * 86400000).toISOString();
  const { data, error } = await db.from('creator_reservations').update({
    claim_digest: revoke ? null : claimDigest(code, email), expires_at: expires
  }).eq('id', id).is('claimed_at', null).select('artist_name').maybeSingle();
  if (error || !data) return null;
  return { name: data.artist_name, expires, link: code ? 'https://noizes.xyz/claim#' + code : null };
}

// Private hand-delivery codes use a distinct prefix. All links require verified Auth sign-in.
// A single conditional update spends the link. Concurrent requests cannot both succeed.
export async function useLink(db, locals, code, consume = false, now = new Date()) {
  if (!validCode(code) || !locals.user?.id || !['collector', 'creator'].includes(locals.profile?.role) ||
      ['pending', 'approved'].includes(locals.profile.kyc_status)) return null;
  const { data, error } = await locals.supabase.auth.getUser();
  const user = data?.user;
  if (error || !user?.email_confirmed_at || !user.email || user.id !== locals.user.id) return null;
  const table = db.from('creator_reservations');
  const query = consume ? table.update({
    claimed_by: user.id, claimed_at: now.toISOString(), claim_digest: null, expires_at: null
  }).select('artist_name') : table.select('artist_name');
  const result = await query.eq('claim_digest', claimDigest(code, code.startsWith('p_') ? '' : user.email))
    .is('claimed_at', null).gt('expires_at', now.toISOString()).maybeSingle();
  return result.error ? null : result.data?.artist_name ?? null;
}
