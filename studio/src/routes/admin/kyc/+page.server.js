import { error, fail } from '@sveltejs/kit';
import { createClient } from '@supabase/supabase-js';
import { PUBLIC_SUPABASE_URL } from '$app/env/public';
import { SUPABASE_SERVICE_ROLE_KEY } from '$app/env/private';
import { REJECT_REASONS } from '#lib/server/kyc.js';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Route access is admin-gated in hooks. All reads/writes use the service role:
// kyc-documents is a private bucket (signed URLs only), and submissions span
// all users.
const adminClient = () => createClient(PUBLIC_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);

export async function load() {
  const sb = adminClient();

  // Never hydrate reviewed history with photos, identifiers or document paths.
  const [pending, history] = await Promise.all([
    sb.from('kyc_submissions')
      .select('id,user_id,request_type,full_name,country,id_type,id_number,artist_name,years_active,music_links,social_links,id_document_path,selfie_path,status,submitted_at')
      .eq('status', 'pending').order('submitted_at').limit(50),
    sb.from('kyc_submissions').select('id,artist_name,request_type,status,reviewed_at')
      .in('status', ['approved','rejected']).order('reviewed_at', { ascending: false }).limit(50)
  ]);
  if (pending.error || history.error) error(503, 'Review queue temporarily unavailable.');
  const userIds = [...new Set(pending.data.map(s => s.user_id))];
  const profiles = userIds.length ? await sb.from('profiles').select('id,email').in('id', userIds) : { data: [] };
  if (profiles.error) error(503, 'Unable to check applicant accounts.');
  const claims = userIds.length ? await sb.from('creator_reservations')
    .select('artist_name,claimed_by').in('claimed_by', userIds) : { data: [] };
  if (claims.error) error(503, 'Could not check the invited artist names.');
  const reserved = new Map(claims.data.map(r => [r.claimed_by, r.artist_name]));
  const byId = new Map(profiles.data.map(p => [p.id, p.email]));
  const rows = await Promise.all(pending.data.map(async ({ user_id, id_document_path, selfie_path, ...row }) => {
    async function sign(path) {
      if (!path?.startsWith(user_id + '/') || path.includes('..')) return null;
      const { data } = await sb.storage.from('kyc-documents').createSignedUrl(path, 300);
      return data?.signedUrl ?? null;
    }
    return { ...row, reservation: reserved.get(user_id) ?? null, email: byId.get(user_id) ?? 'Unavailable',
      id_document_url: await sign(id_document_path), selfie_url: await sign(selfie_path) };
  }));
  return { submissions: [...rows, ...history.data], pendingCount: rows.length, rejectReasons: REJECT_REASONS };
}

async function review({ request, locals }, decision) {
  const form = await request.formData();
  const id = form.get('id')?.toString();
  // Dropdown reason, or free text when "other" is picked.
  const picked = form.get('reject_reason')?.toString().trim();
  const custom = form.get('reject_reason_custom')?.toString().trim();
  const reject_reason = (picked === '__other__' ? custom : picked) || null;

  if (!UUID_RE.test(id || '')) return fail(400, { error: 'Submission id required.' });
  if (decision === 'rejected' && !reject_reason) {
    return fail(400, { error: 'A reject reason is required — the artist sees it in Account Settings.' });
  }
  if (reject_reason && reject_reason.length > 300) {
    return fail(400, { error: 'Reject reason is too long (300 chars max).' });
  }

  if (!locals.profile?.is_admin || locals.user?.id !== locals.profile.id) return fail(403, { error: 'Admin only.' });
  if (decision === 'approved' && form.get('verified') !== 'yes') {
    return fail(400, { error: 'Confirm identity and artist authority first.' });
  }
  const sb = adminClient();
  const now = new Date().toISOString();

  // Only review pending submissions — a second click or a stale tab must not
  // overwrite a decision that already happened.
  const { data: sub, error: subErr } = await sb
    .from('kyc_submissions')
    .update({ status: decision, reviewer_id: locals.user.id, reject_reason, reviewed_at: now })
    .eq('id', id)
    .eq('status', 'pending')
    .select('user_id, request_type')
    .maybeSingle();
  if (subErr) return fail(409, { error: 'Could not record this decision. Refresh the queue or ask another admin to review.' });
  if (!sub) return fail(409, { error: 'Submission already reviewed (or not found).' });

  // The database commits the review and the profile transition together.
  return { reviewed: decision };
}

export const actions = {
  approve: (event) => review(event, 'approved'),
  reject:  (event) => review(event, 'rejected'),
};
