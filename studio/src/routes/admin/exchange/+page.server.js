import { fail } from '@sveltejs/kit';
import { createClient } from '@supabase/supabase-js';
import { PUBLIC_SUPABASE_URL } from '$app/env/public';
import { SUPABASE_SERVICE_ROLE_KEY } from '$app/env/private';
import { validateAdminExchangePatch } from '#lib/server/admin-exchange.js';

const PAGE_SIZE = 40;
const MANAGEABLE_STATUSES = ['published', 'withdrawn', 'archived'];
const RELEASE_FIELDS = [
  'id', 'artist_name', 'title', 'description', 'drop_description', 'genre', 'year', 'location',
  'edition_type', 'edition_name', 'edition_size', 'price', 'currency', 'acquired_count',
  'cover_path', 'slug', 'artist_slug', 'status', 'visibility', 'withdrawn_at', 'published_at', 'updated_at',
].join(', ');

function adminClient() {
  return createClient(PUBLIC_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

export async function load({ url }) {
  const sb = adminClient();
  const query = String(url.searchParams.get('q') ?? '').replace(/[^\p{L}\p{N}\s]/gu, '').trim().slice(0, 80);
  const view = url.searchParams.get('view') === 'exchange' ? 'exchange' : 'all';
  const requestedPage = Number.parseInt(url.searchParams.get('page') ?? '1', 10) || 1;

  let request = sb.from('releases')
    .select(RELEASE_FIELDS, { count: 'exact' })
    .in('status', MANAGEABLE_STATUSES)
    .order('updated_at', { ascending: false, nullsFirst: false })
    .order('id', { ascending: false });

  if (view === 'exchange') {
    request = request.eq('status', 'published').eq('visibility', 'public').is('withdrawn_at', null);
  }
  if (query) request = request.or(`title.ilike.%${query}%,artist_name.ilike.%${query}%`);

  const { count, data, error } = await request.range((requestedPage - 1) * PAGE_SIZE, requestedPage * PAGE_SIZE - 1);
  if (error) console.error('[admin/exchange] releases failed to load:', error);

  const releases = (data ?? []).map((release) => ({
    ...release,
    cover_url: release.cover_path
      ? sb.storage.from('releases').getPublicUrl(release.cover_path).data?.publicUrl ?? null
      : null,
  }));
  const total = count ?? 0;
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  return {
    releases,
    query,
    view,
    page: Math.min(requestedPage, pages),
    pages,
    total,
    loadError: error ? 'Exchange packages could not be loaded right now.' : null,
  };
}

export const actions = {
  save: async ({ request, locals }) => {
    if (!locals.profile?.is_admin) return fail(403, { error: 'Admin access required.' });
    const form = await request.formData();
    const id = String(form.get('id') ?? '').trim();
    if (!id) return fail(400, { error: 'Release ID required.' });

    const sb = adminClient();
    const { data: current, error: readError } = await sb.from('releases')
      .select('id, acquired_count, status')
      .eq('id', id)
      .in('status', MANAGEABLE_STATUSES)
      .maybeSingle();
    if (readError) return fail(500, { error: `Could not read this package: ${readError.message}` });
    if (!current) return fail(404, { error: 'This package is no longer available to edit.' });
    const { patch, error: validationError } = validateAdminExchangePatch(Object.fromEntries(form), {
      acquiredCount: current.acquired_count ?? 0,
    });
    if (validationError) return fail(400, { error: validationError });

    let updateRequest = sb.from('releases')
      .update(patch)
      .eq('id', id)
      .in('status', MANAGEABLE_STATUSES);
    // If the edition cap is changing, compare the acquired count as part of
    // the write too: a purchase between the read and update must not make a
    // newly lowered cap invalid.
    if (patch.edition_size !== current.edition_size) {
      updateRequest = updateRequest.eq('acquired_count', current.acquired_count ?? 0);
    }
    const { data: updated, error } = await updateRequest.select('id').maybeSingle();
    if (error) return fail(500, { error: `Could not save these changes: ${error.message}` });
    if (!updated) return fail(409, { error: 'This package changed while you were editing it. Refresh and try again.' });
    return { saved: true };
  },

  remove: async ({ request, locals }) => {
    if (!locals.profile?.is_admin) return fail(403, { error: 'Admin access required.' });
    const form = await request.formData();
    const id = String(form.get('id') ?? '').trim();
    if (!id) return fail(400, { error: 'Release ID required.' });

    const sb = adminClient();
    const { data, error } = await sb.from('releases')
      .update({ status: 'withdrawn', withdrawn_at: new Date().toISOString() })
      .eq('id', id)
      .eq('status', 'published')
      .select('id')
      .maybeSingle();
    if (error) return fail(500, { error: `Could not remove this package from Exchange: ${error.message}` });
    if (!data) return fail(404, { error: 'This package is no longer listed on Exchange.' });
    return { removed: true };
  },

  restore: async ({ request, locals }) => {
    if (!locals.profile?.is_admin) return fail(403, { error: 'Admin access required.' });
    const form = await request.formData();
    const id = String(form.get('id') ?? '').trim();
    if (!id) return fail(400, { error: 'Release ID required.' });

    const sb = adminClient();
    const { data, error } = await sb.from('releases')
      .update({ status: 'published', visibility: 'public', withdrawn_at: null })
      .eq('id', id)
      .in('status', ['withdrawn', 'archived'])
      .select('id')
      .maybeSingle();
    if (error) return fail(500, { error: `Could not restore this package: ${error.message}` });
    if (!data) return fail(404, { error: 'This package is no longer available to restore.' });
    return { restored: true };
  },
};
