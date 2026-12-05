import { error } from '@sveltejs/kit';
import { createClient } from '@supabase/supabase-js';
import { PUBLIC_SUPABASE_URL } from '$app/env/public';
import { SUPABASE_SERVICE_ROLE_KEY } from '$app/env/private';
import { loadChain, verifyChain } from '#lib/server/provenance.js';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function load({ params, locals }) {
  if (!UUID_RE.test(params.copyId || '')) throw error(400, 'Invalid copy identifier');
  const admin = createClient(PUBLIC_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data: copy, error: copyError } = await admin
    .from('acquisitions')
    .select('id, release_id, owner_id, edition_number, price_paid, asking_price, currency, acquired_at, accepting_offers, listing_state, status, releases(id, artist_name, title, description, edition_type, edition_name, edition_size, cover_path, artist_slug, slug, status, visibility, withdrawn_at, resale_enabled)')
    .eq('id', params.copyId).maybeSingle();
  if (copyError) throw error(500, 'Could not load this authenticated copy');
  if (!copy) throw error(404, 'Authenticated copy not found');

  // Provenance is one chain per release and edition. Querying by acquisition_id
  // can omit valid history when an older writer failed to attach that pointer.
  const chain = await loadChain(admin, copy.release_id, copy.edition_number);
  const verification = verifyChain(chain);
  const events = chain.map(({ seq, kind, occurred_at, price, currency }) => ({
    seq,
    kind,
    occurred_at,
    price,
    currency,
  }));
  const { owner_id, ...publicCopy } = copy;

  return {
    copy: {
      ...publicCopy,
      cover_url: copy.releases?.cover_path
        ? admin.storage.from('releases').getPublicUrl(copy.releases.cover_path).data?.publicUrl ?? null
        : null,
    },
    events,
    chainVerified: verification.valid,
    canMakeOffer: Boolean(locals.user)
      && copy.status === 'active'
      && copy.accepting_offers
      && ['offers_open', 'buy_now'].includes(copy.listing_state)
      && copy.releases?.status === 'published'
      && copy.releases?.visibility === 'public'
      && !copy.releases?.withdrawn_at
      && copy.releases?.resale_enabled !== false
      && owner_id !== locals.user?.id,
  };
}
