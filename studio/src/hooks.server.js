import { createSupabaseServerClient } from '#lib/server/supabase.js';
import { authenticatedUserFromClaims } from '#lib/server/auth-claims.js';
import { redirect } from '@sveltejs/kit';

export function handleError({ error, event, status, message }) {
  if (status >= 500) {
    console.error('[handleError]', event.url.pathname, error?.message ?? error);
  }
  return { message: status >= 500 ? 'An error occurred.' : message ?? 'An error occurred.' };
}

const CREATOR_ROUTES = ['/studio'];
const AUTH_ROUTES = ['/collection', '/settings'];
const ADMIN_ROUTES = ['/admin'];

export async function handle({ event, resolve }) {
  const supabase = createSupabaseServerClient(event);
  event.locals.supabase = supabase;

  // `getUser()` makes a network round-trip to Auth for every request. Claims
  // validation verifies the signed access token locally (using the cached JWKS
  // when available), so public pages do not wait on Auth before they can load.
  // The claims are still cryptographically verified and are safe for the same
  // authorization decisions previously made with `getUser()`.
  const { data: claimsData } = await supabase.auth.getClaims();
  const user = authenticatedUserFromClaims(claimsData?.claims);
  event.locals.user = user;
  event.locals.session = user ? { user } : null;

  // Load profile if authenticated
  if (user) {
    const { data: profile } = await supabase
      .from('profiles')
      .select('id, email, display_name, avatar_url, role, is_admin, bio, location, social_links, music_links, kyc_status, signing_public_key')
      .eq('id', user.id)
      .single();
    event.locals.profile = profile;
  } else {
    event.locals.profile = null;
  }

  const path = event.url.pathname;

  // Preserve query params through login — a deep link that carries state in
  // its query string must survive the auth round trip, not arrive stripped.
  const nextTarget = encodeURIComponent(path + event.url.search);

  // Guard creator-only routes
  if (CREATOR_ROUTES.some(r => path.startsWith(r))) {
    if (!user) throw redirect(303, `/auth/login?next=${nextTarget}`);
    if (event.locals.profile?.role !== 'creator') throw redirect(303, '/exchange');
  }

  // Guard auth-required routes
  if (AUTH_ROUTES.some(r => path.startsWith(r))) {
    if (!user) throw redirect(303, `/auth/login?next=${nextTarget}`);
  }

  // Guard admin routes. This must live here (not just in admin/+layout.server.js's
  // load()) because SvelteKit does not run parent load() functions before executing
  // a POST form action — without this, any authenticated user could POST directly to
  // an admin action (e.g. /admin/users?/deleteUser) and bypass the page-level redirect.
  if (ADMIN_ROUTES.some(r => path.startsWith(r))) {
    if (!user) throw redirect(303, `/auth/login?next=${nextTarget}`);
    if (!event.locals.profile?.is_admin) throw redirect(303, '/exchange');
  }

  const response = await resolve(event, {
    filterSerializedResponseHeaders(name) {
      return name === 'content-range' || name === 'x-supabase-api-version';
    }
  });
  if (/^\/(admin|claim|settings)(\/|$)/.test(path)) {
    response.headers.set('cache-control', 'private, no-store');
    response.headers.set('referrer-policy', 'no-referrer');
  }
  return response;
}
