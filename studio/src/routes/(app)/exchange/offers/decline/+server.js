import { error } from '@sveltejs/kit';
import { createClient } from '@supabase/supabase-js';
import { PUBLIC_SUPABASE_URL } from '$app/env/public';
import { SUPABASE_SERVICE_ROLE_KEY } from '$app/env/private';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// The current custodian can decline a pending offer for their copy.
export async function POST({ request, locals }) {
  if (!locals.user) throw error(401, 'Log in');

  let body;
  try {
    body = await request.json();
  } catch {
    throw error(400, 'Request body must be JSON');
  }

  const offerId = body?.offer_id;
  if (!UUID_RE.test(offerId || '')) throw error(400, 'offer_id must be a uuid');

  const admin = createClient(PUBLIC_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);
  const { data: offer, error: lookupError } = await admin
    .from('offers')
    .select('id, status, acquisitions ( owner_id )')
    .eq('id', offerId)
    .maybeSingle();
  if (lookupError) throw error(500, 'Could not load offer');
  if (!offer) throw error(404, 'Offer not found');
  if (offer.acquisitions?.owner_id !== locals.user.id) throw error(403, 'You do not own this edition');
  if (offer.status !== 'active') throw error(409, 'Offer is no longer active');

  const { data: declined, error: declineError } = await admin
    .from('offers')
    .update({ status: 'declined' })
    .eq('id', offerId)
    .eq('status', 'active')
    .select('id')
    .maybeSingle();
  if (declineError) throw error(500, 'Could not decline offer');
  if (!declined) throw error(409, 'Offer is no longer active');

  return Response.json({ ok: true });
}
