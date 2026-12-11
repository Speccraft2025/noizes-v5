import { error, redirect } from '@sveltejs/kit';
import { createClient } from '@supabase/supabase-js';
import { PUBLIC_SUPABASE_URL } from '$app/env/public';
import { SUPABASE_SERVICE_ROLE_KEY } from '$app/env/private';

import { resolveDropAddress, bumpDropAnalytics } from '#lib/server/drop-page.js';
import { dropPath } from '#lib/domain/drop-slug.js';
import { isEmbeddedExperience, shouldRedirectToDropPreview } from '#lib/domain/experience-preview.js';
import { signedPackageUrl } from '#lib/server/storage.js';

// The viewer fetches the whole package before it can start, so this window has
// to cover a large download beginning on a slow connection — longer than the
// download endpoint's, which hands off to the browser immediately.
const EXPERIENCE_URL_TTL_SECONDS = 300;

// The web viewer for a published release.
//
// This is an ecosystem convenience and nothing more. The package it plays is
// byte-identical to the one a collector downloads, it is fetched whole and
// opened in the browser, and nothing about running it here changes what the
// .nz is or requires. The downloaded package still opens offline with no
// server involved — that property is the product, and this route must not
// quietly become a dependency of it.
export async function load({ params, locals, url }) {
  const embedded = isEmbeddedExperience(url);
  const sb = createClient(PUBLIC_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
  const { release, redirectTo } = await resolveDropAddress(sb, { artistSlug: params.artistSlug, slug: params.releaseSlug });

  if (redirectTo) throw redirect(301, `/experience/${release.artist_slug}/${release.slug}${url.hash ?? ''}`);
  if (!release) throw error(404, 'No release lives at this address.');

  const isCreator = Boolean(locals.user) && release.artist_id === locals.user.id;
  if (release.status === 'draft' && !isCreator) throw error(404, 'No release lives at this address.');

  const isCreatorDraft = release.status === 'draft' && isCreator;
  if (shouldRedirectToDropPreview(url, isCreatorDraft)) {
    throw redirect(303, `${dropPath(release.artist_slug, release.slug)}#drop-experience-preview`);
  }

  if (!release.nz_path) {
    throw error(409, 'This release has no package to open yet.');
  }

  // Public releases play online only through the brief embedded preview.
  // Full-page playback remains available for private creator drafts; published
  // experiences are delivered as downloadable .nz packages for offline use.
  let packageUrl;
  try {
    packageUrl = await signedPackageUrl(sb, release.nz_path, { expiresIn: EXPERIENCE_URL_TTL_SECONDS });
  } catch (cause) {
    console.error(`[experience] could not sign package for ${release.id}: ${cause.message}`);
    throw error(500, 'The package location could not be resolved.');
  }

  // A showcase preview is an automatic part of the Drop Page. Counting that
  // as an intentional open would inflate the experience metric every time the
  // carousel starts or loops.
  if (!embedded) await bumpDropAnalytics(sb, release.id, 'experience_open');

  return {
    release: {
      id: release.id,
      title: release.title,
      artist_name: release.artist_name,
      artist_slug: release.artist_slug,
      slug: release.slug,
      experience_entry: release.experience_entry || 'experience.html',
    },
    packageUrl,
    dropPath: dropPath(release.artist_slug, release.slug),
    embedded,
  };
}
