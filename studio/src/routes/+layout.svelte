<script>
  import '../app.css';
  import SiteFooter from '#lib/components/SiteFooter.svelte';
  import SiteNavigation from '#lib/components/SiteNavigation.svelte';
  import RouteSplash from '#lib/components/RouteSplash.svelte';
  // `page` is SvelteKit state, not a subscribable store. The legacy `$page`
  // auto-subscription crashes SSR; `$app/stores` was removed in SvelteKit 3.
  import { page } from '$app/state';
  export let data;
  $: ({ session, user, profile } = data);
</script>

<SiteNavigation {user} {profile} />
<RouteSplash />
<slot />
{#if !page.url.pathname.startsWith('/studio')}
  <SiteFooter />
{/if}
