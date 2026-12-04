import { error, redirect } from '@sveltejs/kit';
import { createClient } from '@supabase/supabase-js';
import { PUBLIC_SUPABASE_URL } from '$app/env/public';
import { SUPABASE_SERVICE_ROLE_KEY } from '$app/env/private';
import { getDropPage } from '#lib/server/drop-page.js';
import { dropPath } from '#lib/domain/drop-slug.js';

export async function load({ params, url }) {
  const sb = createClient(PUBLIC_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  let page;
  try {
    page = await getDropPage(sb, {
      artistSlug: params.artistSlug,
      slug: params.releaseSlug,
      origin: url.origin,
    });
  } catch (cause) {
    console.error('[certificate] load failed:', cause.message);
    throw error(503, 'This certificate could not be loaded just now.');
  }

  if (page.redirectTo) throw redirect(301, `${page.redirectTo}/certificate/view`);
  if (!page.found || !page.release) throw error(404, 'No release lives at this address.');
  if (!page.authenticity || !page.package) throw error(404, 'No authenticity certificate has been written for this release.');

  return {
    release: page.release,
    packageRecord: page.package,
    authenticity: page.authenticity,
    dropPath: dropPath(page.release.artist_slug, page.release.slug),
    dataPath: `${dropPath(page.release.artist_slug, page.release.slug)}/certificate`,
  };
}
