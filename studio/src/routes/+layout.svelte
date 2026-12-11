<script>
  import '../app.css';
  import SiteFooter from '#lib/components/SiteFooter.svelte';
  import SiteNavigation from '#lib/components/SiteNavigation.svelte';
  import RouteSplash from '#lib/components/RouteSplash.svelte';
  // `page` is SvelteKit state, not a subscribable store. The legacy `$page`
  // auto-subscription crashes SSR; `$app/stores` was removed in SvelteKit 3.
  import { page } from '$app/state';
  export let data;
  $: ({ session, user, profile, unreadNotifications } = data);
  $: embeddedExperience = page.url.pathname.startsWith('/experience/') && page.url.searchParams.get('embed') === '1';
  $: compactNavigation = page.url.pathname.startsWith('/drop/');
</script>

{#if !embeddedExperience}
  <SiteNavigation compact={compactNavigation} {user} {profile} {unreadNotifications} />
{/if}
<RouteSplash />
<slot />
{#if !page.url.pathname.startsWith('/studio') && !embeddedExperience}
  <SiteFooter />
{/if}
