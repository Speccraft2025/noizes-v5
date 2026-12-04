<script>
  import { afterNavigate, beforeNavigate } from '$app/navigation';
  import { page } from '$app/state';
  import { onDestroy, onMount } from 'svelte';

  const minimumDuration = 620;
  const usesSplash = (pathname) => pathname === '/studio' || pathname.startsWith('/exchange');

  let visible = usesSplash(page.url.pathname);
  let shownAt = 0;
  let hideTimer;

  function show() {
    clearTimeout(hideTimer);
    shownAt = Date.now();
    visible = true;
  }

  function hideAfterMinimum() {
    const remaining = Math.max(0, minimumDuration - (Date.now() - shownAt));
    clearTimeout(hideTimer);
    hideTimer = setTimeout(() => {
      visible = false;
      shownAt = 0;
    }, remaining);
  }

  beforeNavigate(({ to }) => {
    if (to?.url && usesSplash(to.url.pathname) && !usesSplash(page.url.pathname)) show();
  });

  afterNavigate(({ to }) => {
    if (to?.url && usesSplash(to.url.pathname)) {
      if (!shownAt) shownAt = Date.now();
      hideAfterMinimum();
    } else {
      clearTimeout(hideTimer);
      visible = false;
      shownAt = 0;
    }
  });

  onMount(() => {
    if (visible) {
      shownAt = Date.now();
      hideAfterMinimum();
    }
  });

  onDestroy(() => clearTimeout(hideTimer));
</script>

<div class="route-splash" class:is-hidden={!visible} aria-hidden={!visible}>
  <div class="route-splash-mark"><img src="/logo-icon.png" alt="" /></div>
  <span class="sr-only">Loading Noizes</span>
</div>

<style>
  .route-splash {
    position: fixed;
    inset: 0;
    z-index: 1000;
    display: grid;
    place-items: center;
    overflow: hidden;
    background: radial-gradient(ellipse at 50% 24%, rgba(85,67,153,.24), transparent 48%), #030303;
    opacity: 1;
    visibility: visible;
    pointer-events: auto;
    transition: opacity .32s ease, visibility .32s ease;
  }
  .route-splash.is-hidden { opacity: 0; visibility: hidden; pointer-events: none; }
  .route-splash-mark { width: clamp(112px, 18vw, 176px); aspect-ratio: 1; animation: route-mark-breathe 2.2s ease-in-out infinite; }
  .route-splash-mark img { display: block; width: 100%; height: 100%; object-fit: contain; }
  @keyframes route-mark-breathe {
    0%, 100% { transform: scale(.96); filter: drop-shadow(0 0 14px rgba(123,92,240,.28)); }
    50% { transform: scale(1.035); filter: drop-shadow(0 0 26px rgba(123,92,240,.6)); }
  }
  @media (prefers-reduced-motion: reduce) {
    .route-splash-mark { animation: none; }
  }
</style>
