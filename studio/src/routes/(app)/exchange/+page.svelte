<script>
  import { goto } from '$app/navigation';
  import { page } from '$app/state';
  import { onDestroy, onMount, tick } from 'svelte';
  import { appreciationPressedState, setAppreciationOptimistically } from '#lib/domain/appreciation.js';
  import { embeddedExperiencePath } from '#lib/domain/experience-preview.js';

  export let data;

  let searchValue = data.query ?? '';
  let appreciated = {};
  let feedback = {};
  let pending = {};
  let artworkFailed = {};
  let appreciationCounts = {};
  let drawerOpen = false;
  let marketLoading = false;
  let marketLoaded = false;
  let marketError = '';
  let listings = [];
  let marketPanel;
  let marketCloseButton;
  let handleButton;
  let searchTimer;
  let feedbackTimers = {};
  let analyticsTimer;
  let impressionTimer;
  let analyticsQueue = [];
  let impressionQueue = new Set();
  let viewedListings = new Set();
  let recordedImpressions = new Set();
  let returnFocusElement = null;
  let priorBodyOverflow = '';
  let priorHeaderInert = false;
  let isNavigatingExchange = false;
  let navigationRequest = 0;
  let coverAccents = {};
  let activePreviewId = null;
  let activePreviewFrame;
  let previewCountdown = null;
  let previewCountdownTimer;
  let activeHoldItemId = null;
  let holdSeconds = 0;
  let holdProgress = 0;
  let holdTimer;
  let holdStartedAt = 0;
  let holdPointerId = null;
  let holdTriggered = false;
  let suppressExploreClick = false;
  const accentRequests = new Set();
  $: items = data.items ?? [];
  $: if (data.query !== undefined && data.query !== searchValue) searchValue = data.query ?? '';

  $: if (data.items) {
    const next = { ...appreciated };
    for (const item of data.items) {
      if (!(item.id in next)) next[item.id] = data.appreciatedReleaseIds?.includes(item.id) ?? false;
    }
    appreciated = next;
  }

  $: if (data.items) {
    const next = { ...appreciationCounts };
    for (const item of data.items) {
      if (!(item.id in next)) next[item.id] = item.appreciation_count;
    }
    appreciationCounts = next;
  }

  // Keep reactive updates explicit for Svelte's legacy component mode.
  function setAppreciated(id, value) {
    appreciated = { ...appreciated, [id]: value };
  }

  function setFeedback(id, value) {
    feedback = { ...feedback, [id]: value };
  }

  function setPending(id, value) {
    pending = { ...pending, [id]: value };
  }

  function setCount(id, value) {
    appreciationCounts = { ...appreciationCounts, [id]: value };
  }

  function releaseGenres(item) {
    const values = [item?.genres, item?.genre].flatMap((value) => {
      if (Array.isArray(value)) return value;
      return String(value ?? '').split(/[,;/|]/);
    });
    return [...new Set(values.map((value) => String(value).trim()).filter(Boolean))].slice(0, 3);
  }

  function sampleCoverAccent(item) {
    if (!item?.cover_url || accentRequests.has(item.id)) return;
    accentRequests.add(item.id);

    // Sample a tiny copy of the uploaded cover. A missing storage CORS header
    // only skips the accent; it never affects the artwork itself.
    const image = new Image();
    image.crossOrigin = 'anonymous';
    image.onload = () => {
      try {
        const canvas = document.createElement('canvas');
        canvas.width = 32;
        canvas.height = 32;
        const context = canvas.getContext('2d', { willReadFrequently: true });
        if (!context) return;
        context.drawImage(image, 0, 0, canvas.width, canvas.height);
        const pixels = context.getImageData(0, 0, canvas.width, canvas.height).data;
        let bestColor = null;
        let bestScore = -Infinity;
        for (let index = 0; index < pixels.length; index += 16) {
          const red = pixels[index];
          const green = pixels[index + 1];
          const blue = pixels[index + 2];
          const maximum = Math.max(red, green, blue);
          const minimum = Math.min(red, green, blue);
          const lightness = (maximum + minimum) / 510;
          const saturation = maximum === 0 ? 0 : (maximum - minimum) / maximum;
          if (lightness < 0.12 || lightness > 0.84 || saturation < 0.24) continue;
          const score = saturation - Math.abs(lightness - 0.48) * 0.38;
          if (score > bestScore) {
            bestScore = score;
            bestColor = `rgb(${red} ${green} ${blue})`;
          }
        }
        if (bestColor) coverAccents = { ...coverAccents, [item.id]: bestColor };
      } catch {
        // Some public storage hosts do not permit canvas sampling.
      }
    };
    image.src = item.cover_url;
  }

  function togglePreview(item) {
    if (activePreviewId === item.id) {
      activePreviewId = null;
      activePreviewFrame = null;
      previewCountdown = null;
      clearInterval(previewCountdownTimer);
      previewCountdownTimer = undefined;
      return;
    }
    if (!item.preview_available) {
      flashFeedback(item.id, 'Experience preview is not available for this release yet.');
      return;
    }
    activePreviewId = item.id;
    activePreviewFrame = null;
    previewCountdown = null;
    clearInterval(previewCountdownTimer);
    previewCountdownTimer = undefined;
  }

  function handleExperienceMessage(event) {
    if (event.origin !== window.location.origin || event.source !== activePreviewFrame?.contentWindow) return;
    if (event.data?.type !== 'noizes:preview:started') return;
    clearInterval(previewCountdownTimer);
    previewCountdown = 9;
    previewCountdownTimer = setInterval(() => {
      if (previewCountdown <= 0) {
        clearInterval(previewCountdownTimer);
        previewCountdownTimer = undefined;
        return;
      }
      previewCountdown -= 1;
    }, 1000);
  }

  function goToRelease(item) {
    if (data.query) trackAnalytics('search_result_opened', item.id);
    trackAnalytics('release_explored', item.id);
    void goto(`/drop/${item.artist_slug}/${item.slug}`);
  }

  function beginExploreHold(event, item) {
    if (event.button !== undefined && event.button !== 0) return;
    clearInterval(holdTimer);
    activeHoldItemId = item.id;
    holdStartedAt = performance.now();
    holdPointerId = event.pointerId;
    holdProgress = 0;
    holdSeconds = 0;
    holdTriggered = false;
    holdTimer = setInterval(() => {
      const elapsed = performance.now() - holdStartedAt;
      holdProgress = Math.min(1, elapsed / 2000);
      holdSeconds = Math.min(2, Math.floor(elapsed / 1000));
      if (elapsed >= 2000 && !holdTriggered) {
        holdTriggered = true;
        suppressExploreClick = true;
        goToRelease(item);
      }
    }, 40);
  }

  function finishExploreHold(event) {
    if (holdPointerId !== null && event?.pointerId !== undefined && event.pointerId !== holdPointerId) return;
    clearInterval(holdTimer);
    holdTimer = undefined;
    activeHoldItemId = null;
    holdPointerId = null;
    holdSeconds = 0;
    holdProgress = 0;
    if (holdTriggered) {
      setTimeout(() => { suppressExploreClick = false; }, 350);
    }
    holdTriggered = false;
  }

  function handleExploreClick(item) {
    if (suppressExploreClick) {
      suppressExploreClick = false;
      return;
    }
    togglePreview(item);
  }

  function flashFeedback(id, message, kind = 'success') {
    setFeedback(id, { message, kind });
    clearTimeout(feedbackTimers[id]);
    feedbackTimers[id] = setTimeout(() => setFeedback(id, null), kind === 'error' ? 6000 : 2800);
  }

  async function appreciate(item) {
    const previous = Boolean(appreciated[item.id]);
    if (!data.signedIn) {
      flashFeedback(item.id, 'Sign in to appreciate this release.', 'signin');
      return;
    }
    if (pending[item.id]) return;

    setPending(item.id, true);
    const result = await setAppreciationOptimistically({
      current: previous,
      onState: (value) => setAppreciated(item.id, value),
      send: async (desired) => {
        const response = await fetch('/exchange/appreciations', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ release_id: item.id, appreciated: desired }),
        });
        const body = await response.json().catch(() => ({}));
        if (response.status === 401) throw new Error('Sign in to appreciate this release.');
        if (!response.ok) throw new Error(body.message || 'Appreciation could not be saved. Please try again.');
        if (Number.isFinite(body.appreciation_count)) setCount(item.id, body.appreciation_count);
        trackAnalytics(desired ? 'appreciation_added' : 'appreciation_removed', item.id);
        flashFeedback(item.id, body.message || (desired ? 'Appreciation recorded' : 'Appreciation removed'));
        return body.appreciated;
      },
    });

    if (!result.ok) {
      const message = result.error?.message || 'Appreciation could not be saved. Please try again.';
      flashFeedback(item.id, message, message.toLowerCase().includes('sign in') ? 'signin' : 'error');
    }
    setPending(item.id, false);
  }

  function searchUrl(value, page = 1) {
    const next = currentPageUrl();
    const normalized = String(value ?? '').trim();
    if (normalized) next.searchParams.set('q', normalized);
    else next.searchParams.delete('q');
    if (page > 1) next.searchParams.set('page', String(page));
    else next.searchParams.delete('page');
    return `${next.pathname}${next.search}`;
  }

  async function navigateExchange(url, options) {
    const request = ++navigationRequest;
    isNavigatingExchange = true;

    try {
      await goto(url, options);
    } finally {
      if (request === navigationRequest) isNavigatingExchange = false;
    }
  }

  function scheduleSearch() {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => {
      const normalized = searchValue.trim();
      if (normalized !== (data.query ?? '')) {
        trackAnalytics('search_performed');
        void navigateExchange(searchUrl(normalized), { replace: true, reset: false });
      }
    }, 320);
  }

  function submitSearch(event) {
    event.preventDefault();
    clearTimeout(searchTimer);
    trackAnalytics('search_performed');
    void navigateExchange(searchUrl(searchValue), { reset: false });
  }

  function clearSearch() {
    searchValue = '';
    clearTimeout(searchTimer);
    void navigateExchange(searchUrl(''), { reset: false });
  }

  function currentPageUrl() {
    return new URL(window.location.href);
  }

  function getLoginUrl() {
    const url = currentPageUrl();
    return `/auth/login?next=${encodeURIComponent(url.pathname + url.search)}`;
  }

  function syncDrawerFromLocation() {
    const wantsOpen = new URL(window.location.href).searchParams.get('market') === 'open';
    if (wantsOpen !== drawerOpen) void setDrawer(wantsOpen, { updateUrl: false });
  }

  function trackAnalytics(event, releaseId = null) {
    analyticsQueue.push({ event, ...releaseId ? { release_id: releaseId } : {} });

    if (analyticsQueue.length >= 8) void flushAnalytics(); else {
      clearTimeout(analyticsTimer);
      analyticsTimer = setTimeout(() => void flushAnalytics(), 1200);
    }
  }

  async function flushAnalytics() {
    if (!analyticsQueue.length) return;
    const batch = analyticsQueue.splice(0, 40);
    try {
      await fetch('/exchange/analytics', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ events: batch }),
        keepalive: true,
      });
    } catch {
      // Analytics never blocks Exchange interactions.
    }
  }

  function persistImpression(id) {
    if (recordedImpressions.has(id)) return;
    recordedImpressions.add(id);
    impressionQueue.add(id);
    try {
      sessionStorage.setItem(`noizes.exchange.impressions.${data.rotationWindowId}`, JSON.stringify([...recordedImpressions]));
    } catch { /* Storage can be unavailable in private browsing. */ }
    if (impressionQueue.size >= 5) void flushImpressions();
    else {
      clearTimeout(impressionTimer);
      impressionTimer = setTimeout(() => void flushImpressions(), 1600);
    }
  }

  async function flushImpressions() {
    if (!impressionQueue.size) return;
    const ids = [...impressionQueue].slice(0, 20);
    ids.forEach((id) => impressionQueue.delete(id));
    try {
      await fetch('/exchange/impressions', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ window_id: data.rotationWindowId, release_ids: ids }),
        keepalive: true,
      });
    } catch {
      // A missed impression is preferable to blocking or delaying discovery.
    }
  }

  function observeRelease(node, releaseId) {
    const key = `noizes.exchange.impressions.${data.rotationWindowId}`;
    try {
      const saved = JSON.parse(sessionStorage.getItem(key) || '[]');
      if (Array.isArray(saved)) saved.forEach((id) => recordedImpressions.add(id));
    } catch { /* Storage can be unavailable in private browsing. */ }

    let timer;
    const observer = new IntersectionObserver(([entry]) => {
      clearTimeout(timer);
      if (entry.isIntersecting && entry.intersectionRatio >= 0.5) {
        timer = setTimeout(() => {
          if (entry.isIntersecting && entry.intersectionRatio >= 0.5) persistImpression(releaseId);
        }, 1000);
      }
    }, { threshold: [0, 0.5, 1] });
    observer.observe(node);
    return { destroy() { clearTimeout(timer); observer.disconnect(); } };
  }

  function observeMarketListing(node, releaseId) {
    let timer;
    const observer = new IntersectionObserver(([entry]) => {
      clearTimeout(timer);
      if (entry.isIntersecting && entry.intersectionRatio >= 0.5 && !viewedListings.has(releaseId)) {
        timer = setTimeout(() => {
          if (entry.isIntersecting && entry.intersectionRatio >= 0.5 && !viewedListings.has(releaseId)) {
            viewedListings.add(releaseId);
            trackAnalytics('collector_listing_viewed', releaseId);
          }
        }, 1000);
      }
    }, { threshold: [0, 0.5, 1] });
    observer.observe(node);
    return { destroy() { clearTimeout(timer); observer.disconnect(); } };
  }

  async function loadMarket() {
    if (marketLoading) return;
    marketLoading = true;
    marketError = '';
    try {
      const response = await fetch('/exchange/collector-market/listings', { headers: { accept: 'application/json' } });
      const body = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(body.message || 'Collector Market could not be loaded just now.');
      listings = body.listings ?? [];
      marketLoaded = true;
      viewedListings = new Set();
    } catch (error) {
      marketError = error.message || 'Collector Market could not be loaded just now.';
    } finally {
      marketLoading = false;
    }
  }

  async function setDrawer(open, { updateUrl = true } = {}) {
    if (open === drawerOpen) {
      if (open && !marketLoaded && !marketLoading) void loadMarket();
      return;
    }

    if (open) {
      returnFocusElement = document.activeElement;
      priorBodyOverflow = document.body.style.overflow;
      document.body.style.overflow = 'hidden';
      const globalHeader = document.querySelector('header.sticky');
      priorHeaderInert = Boolean(globalHeader?.inert);
      if (globalHeader) globalHeader.inert = true;
      drawerOpen = true;
      trackAnalytics('collector_market_opened');
      await tick();
      marketCloseButton?.focus();
      void loadMarket();
    } else {
      drawerOpen = false;
      document.body.style.overflow = priorBodyOverflow;
      const globalHeader = document.querySelector('header.sticky');
      if (globalHeader) globalHeader.inert = priorHeaderInert;
      trackAnalytics('collector_market_closed');
      setTimeout(() => {
        if (returnFocusElement?.isConnected) returnFocusElement.focus();
        else handleButton?.focus();
      }, window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 30 : 370);
    }

    if (updateUrl) {
      const next = currentPageUrl();

      if (open) next.searchParams.set('market', 'open'); else next.searchParams.delete('market');

      goto(`${next.pathname}${next.search}`, { shallow: true, replace: true, state: page.state });
    }
  }

  function handleWindowKeydown(event) {
    if (!drawerOpen) return;
    if (event.key === 'Escape') {
      event.preventDefault();
      void setDrawer(false);
      return;
    }
    if (event.key !== 'Tab' || !marketPanel) return;
    const focusable = [...marketPanel.querySelectorAll('a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])')]
      .filter((element) => !element.hasAttribute('inert') && element.offsetParent !== null);
    if (!focusable.length) {
      event.preventDefault();
      marketPanel.focus();
      return;
    }
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  }

  function marketPrice(item) {
    if (item.asking_price == null) return 'Offers open';
    return new Intl.NumberFormat('en-KE', {
      style: 'currency', currency: item.currency || 'KES', maximumFractionDigits: 0,
    }).format(Number(item.asking_price));
  }

  function copyLabel(item) {
    if (item.edition_number == null) return 'Copy number unavailable';
    const serial = String(item.edition_number).padStart(2, '0');
    return item.edition_size ? `Copy ${serial}/${item.edition_size}` : `Copy ${serial}`;
  }

  function pageHref(nextPage) {
    const next = currentPageUrl();
    if (nextPage > 1) next.searchParams.set('page', String(nextPage));
    else next.searchParams.delete('page');
    return `${next.pathname}${next.search}`;
  }

  onMount(() => {
    try {
      const saved = JSON.parse(sessionStorage.getItem(`noizes.exchange.impressions.${data.rotationWindowId}`) || '[]');
      if (Array.isArray(saved)) saved.forEach((id) => recordedImpressions.add(id));
    } catch { /* Storage can be unavailable in private browsing. */ }
    trackAnalytics('exchange_viewed');
    const rotationKey = `noizes.exchange.rotation.${data.rotationWindowId}`;
    try {
      if (!sessionStorage.getItem(rotationKey)) {
        sessionStorage.setItem(rotationKey, '1');
        trackAnalytics('rotation_window_viewed');
      }
    } catch { trackAnalytics('rotation_window_viewed'); }
    if (data.openMarket) void setDrawer(true, { updateUrl: false });
    return () => {};
  });

  onDestroy(() => {
    clearTimeout(searchTimer);
    clearTimeout(analyticsTimer);
    clearTimeout(impressionTimer);
    clearInterval(previewCountdownTimer);
    clearInterval(holdTimer);
    Object.values(feedbackTimers).forEach(clearTimeout);
    void flushAnalytics();
    void flushImpressions();
    if (typeof document !== 'undefined' && drawerOpen) {
      document.body.style.overflow = priorBodyOverflow;
      const globalHeader = document.querySelector('header.sticky');
      if (globalHeader) globalHeader.inert = priorHeaderInert;
    }
  });
</script>

<svelte:head>
  <title>Noizes Exchange — Discover cultural objects</title>
  <meta name="description" content="Collect music as complete cultural objects on the Noizes Exchange." />
</svelte:head>

<svelte:window
  on:keydown={handleWindowKeydown}
  on:popstate={syncDrawerFromLocation}
  on:pointerup={finishExploreHold}
  on:pointercancel={finishExploreHold}
  on:message={handleExperienceMessage}
></svelte:window>

<main class="exchange-page" aria-hidden={drawerOpen ? 'true' : undefined} inert={drawerOpen}>
  <header class="exchange-heading">
    <div class="heading-copy">
      <h1>Exchange</h1>
      <p>Collect music as complete cultural objects.</p>
    </div>
    <form class="search" role="search" action="/exchange" on:submit={submitSearch}>
      <label class="sr-only" for="exchange-search">Search releases, artists and editions</label>

      <svg aria-hidden="true" viewBox="0 0 24 24">
        <circle cx="10.8" cy="10.8" r="6.6"></circle>
        <path d="m16 16 4.2 4.2"></path>
      </svg>

      <input
        id="exchange-search"
        name="q"
        bind:value={searchValue}
        on:input={scheduleSearch}
        placeholder="Search releases, artists and editions"
        autocomplete="off"
      />
      {#if searchValue}
        <button class="clear-search" type="button" aria-label="Clear search" on:click={clearSearch}>×</button>
      {/if}
    </form>
    <button
      bind:this={handleButton}
      class="market-handle"
      type="button"
      aria-label="Open Collector Market"
      aria-haspopup="dialog"
      aria-expanded={drawerOpen}
      on:click={() => setDrawer(true)}
    >
      <span>Collector Market</span>
      <svg aria-hidden="true" viewBox="0 0 24 24"><path d="m15 5-7 7 7 7"></path></svg>
    </button>
  </header>

  {#if data.loadError}
    <div class="notice" role="alert">
      <span>{data.loadError.message}</span>
      <a href="/exchange">Try again</a>
    </div>
  {:else}
    {#if data.rotationStale}
      <p class="stale-note" role="status">Showing the saved Exchange Rotation. Some new activity may take a moment to appear.</p>
    {/if}

    <section class="release-list" aria-label={data.query ? 'Search results' : 'Exchange releases'} aria-busy={isNavigatingExchange}>
      {#if isNavigatingExchange}
        {#each [1, 2, 3] as skeleton}
          <div class="release-row skeleton-row" aria-hidden="true">
            <div class="skeleton-vote"><i></i><b></b></div><div class="skeleton-art"></div>
            <div class="skeleton-copy"><i></i><i></i><i></i><b></b></div><div class="skeleton-action"></div>
          </div>
        {/each}
      {:else if items.length}
        {#each items as item (item.id)}
          <article
            class:preview-active={activePreviewId === item.id}
            class="release-row"
            style={`--card-accent: ${coverAccents[item.id] ?? '#8a5cff'};`}
            use:observeRelease={item.id}
          >
            {#if item.cover_url && !artworkFailed[item.id]}
              <img class="object-backdrop" src={item.cover_url} alt="" aria-hidden="true" loading="lazy" decoding="async" />
            {/if}
            <div class="object-shade" aria-hidden="true"></div>

            {#if activePreviewId === item.id}
              <iframe
                bind:this={activePreviewFrame}
                class="experience-preview-frame"
                src={embeddedExperiencePath(item)}
                title={`Nine second preview of ${item.title} by ${item.artist_name}`}
                allow="autoplay"
              ></iframe>
            {/if}

            <div class="release-copy release-overlay" aria-hidden={activePreviewId === item.id} inert={activePreviewId === item.id}>
              <h2><a href={`/drop/${item.artist_slug}/${item.slug}`} on:click={() => { if (data.query) trackAnalytics('search_result_opened', item.id); trackAnalytics('release_explored', item.id); }}>{item.title}</a></h2>
              <p class="artist-name">{item.artist_name}</p>
              <p class="edition-summary">{item.edition_summary}</p>
              <p class="description">{item.short_description}</p>
            </div>

            {#if releaseGenres(item).length}
              <div class="genre-list release-overlay" aria-label="Genres" aria-hidden={activePreviewId === item.id} inert={activePreviewId === item.id}>
                {#each releaseGenres(item) as genre (genre)}<span>{genre}</span>{/each}
              </div>
            {/if}

            <div class="appreciation-column release-overlay" aria-hidden={activePreviewId === item.id} inert={activePreviewId === item.id}>
              <button
                class:appreciated={appreciated[item.id]}
                class:pending={pending[item.id]}
                class="appreciation-button"
                type="button"
                title="Appreciate this release"
                aria-label={appreciated[item.id] ? 'Remove appreciation' : 'Appreciate this release'}
                aria-describedby="appreciation-help"
                aria-pressed={appreciationPressedState(appreciated[item.id])}
                aria-busy={Boolean(pending[item.id])}
                disabled={Boolean(pending[item.id])}
                on:click={() => appreciate(item)}
              >
                <svg aria-hidden="true" viewBox="0 0 32 32">
                  <path d="M16 3.5 18.9 13l9.6 3-9.6 2.9-2.9 9.6-3-9.6-9.5-2.9 9.5-3L16 3.5Z"></path>
                  <path d="m25.2 3 .9 3.2 3.2.9-3.2.9-.9 3.2-.9-3.2-3.2-.9 3.2-.9.9-3.2Z"></path>
                </svg>
              </button>
              {#if item.appreciation_count !== null}
                <span class="appreciation-count" aria-hidden="true">{appreciationCounts[item.id] ?? item.appreciation_count}</span>
                <span class="sr-only">{appreciationCounts[item.id] ?? item.appreciation_count} appreciations</span>
                <span class="appreciation-label" aria-hidden="true">appreciations</span>
              {:else}
                <span class="count-unavailable">Count unavailable</span>
              {/if}
              {#if feedback[item.id]}
                <p class:feedback-error={feedback[item.id].kind === 'error'} class="row-feedback" role="status">
                  {#if feedback[item.id].kind === 'signin'}<a href={getLoginUrl()}>Sign in to appreciate</a>{:else}{feedback[item.id].message}{/if}
                </p>
              {/if}
            </div>

            <button
              type="button"
              class="preview-control"
              class:holding={activeHoldItemId === item.id}
              aria-label={activePreviewId === item.id ? `Stop the preview of ${item.title} and restore details` : `Preview ${item.title}; hold for two seconds to open the release`}
              title={activePreviewId === item.id && previewCountdown !== null
                ? `Restore details · preview loops in ${previewCountdown} seconds`
                : item.preview_available ? 'Tap to preview · Hold for two seconds to open' : 'Preview unavailable · Hold for two seconds to open'}
              aria-describedby={`explore-help-${item.id}`}
              style={`--preview-progress: ${activePreviewId === item.id && previewCountdown !== null ? ((9 - previewCountdown) / 9) * 100 : 0}%; --hold-progress: ${activeHoldItemId === item.id ? holdProgress * 100 : 0}%;`}
              on:pointerdown={(event) => beginExploreHold(event, item)}
              on:click={() => handleExploreClick(item)}
            >
              <span class="preview-control-label">
                {#if activeHoldItemId === item.id && holdSeconds > 0}{holdSeconds}{:else if activePreviewId === item.id}{previewCountdown ?? '…'}{:else}Explore{/if}
              </span>
            </button>
            <span id={`explore-help-${item.id}`} class="sr-only">
              {#if activePreviewId === item.id}Tap again to restore release details.{:else if item.preview_available}Tap Explore to preview for nine seconds. Press and hold for two seconds to open the full release.{:else}An experience preview is unavailable. Press and hold for two seconds to open the full release.{/if}
            </span>

            <a class="cover-link" href={`/drop/${item.artist_slug}/${item.slug}`} on:click={() => { if (data.query) trackAnalytics('search_result_opened', item.id); trackAnalytics('release_explored', item.id); }} aria-label={`Open ${item.title} by ${item.artist_name}`}>
              {#if item.cover_url && !artworkFailed[item.id]}
                <img
                  src={item.cover_url}
                  alt={`${item.title} cover art`}
                  width="300"
                  height="300"
                  loading="lazy"
                  decoding="async"
                  on:load={() => sampleCoverAccent(item)}
                  on:error={() => { artworkFailed = { ...artworkFailed, [item.id]: true }; }}
                />
              {:else}
                <span class="art-placeholder" aria-hidden="true">NOIZES</span>
              {/if}
            </a>
          </article>
        {/each}
      {:else if data.query}
        <div class="empty-state">
          <h2>No releases found</h2>
          <p>Try another release, artist or edition name.</p>
          <button type="button" on:click={clearSearch}>Clear search</button>
        </div>
      {:else}
        <div class="empty-state">
          <h2>No releases are available yet</h2>
          <p>Published public releases will appear here as complete cultural objects.</p>
        </div>
      {/if}
    </section>

    {#if !isNavigatingExchange && data.pages > 1}
      <nav class="pagination" aria-label="Exchange pages">
        {#if data.page > 1}<a href={pageHref(data.page - 1)} aria-label="Previous page">← Previous</a>{:else}<span></span>{/if}
        <span>Page {data.page} of {data.pages}</span>
        {#if data.page < data.pages}<a href={pageHref(data.page + 1)} aria-label="Next page">Next →</a>{:else}<span></span>{/if}
      </nav>
    {/if}
  {/if}

</main>

<button
  class:visible={drawerOpen}
  class="drawer-backdrop"
  type="button"
  aria-label="Close Collector Market"
  aria-hidden={!drawerOpen}
  disabled={!drawerOpen}
  tabindex={drawerOpen ? 0 : -1}
  on:click={() => setDrawer(false)}
></button>

<div
  bind:this={marketPanel}
  class:open={drawerOpen}
  class="market-drawer"
  role="dialog"
  aria-modal="true"
  aria-labelledby="collector-market-title"
  aria-hidden={!drawerOpen}
  inert={!drawerOpen}
  tabindex="-1"
>
  <div class="drawer-content">
    <header class="drawer-header">
      <div>
        <p class="drawer-kicker">Noizes Exchange</p>
        <h2 id="collector-market-title" tabindex="-1">Collector Market</h2>
        <p>Authenticated copies offered by their current custodians.</p>
      </div>

      <button
        bind:this={marketCloseButton}
        class="drawer-close"
        type="button"
        aria-label="Close Collector Market"
        on:click={() => setDrawer(false)}
      ><svg aria-hidden="true" viewBox="0 0 24 24"><path d="m6 6 12 12M18 6 6 18"></path></svg></button>
    </header>

    <div class="drawer-listings" aria-live="polite" aria-busy={marketLoading}>
      {#if marketLoading}
        <div class="market-skeleton-grid" aria-label="Loading Collector Market">
          {#each [1, 2, 3, 4] as skeleton}
            <div class="market-skeleton"><i></i><b></b><i></i><i></i></div>
          {/each}
        </div>
      {:else if marketError}
        <div class="drawer-empty drawer-error" role="alert">
          <p>{marketError}</p>
          <button type="button" on:click={loadMarket}>Try again</button>
        </div>
      {:else if listings.length}
        <div class="market-grid">
          {#each listings as item (item.id)}
            <article class="market-listing" use:observeMarketListing={item.release_id}>
              {#if item.cover_url}
                <img src={item.cover_url} alt={`${item.title} artwork`} width="280" height="280" loading="lazy" decoding="async" />
              {:else}
                <div class="market-art-placeholder" aria-hidden="true">NOIZES</div>
              {/if}
              <div class="listing-copy">
                <h3>{item.title}</h3>
                <p class="listing-artist">{item.artist_name}</p>
                <p class="copy-identity">{item.edition_name} <span>·</span> {copyLabel(item)}</p>
                <p class="listing-price">{marketPrice(item)}</p>

                <a
                  href={item.href}
                  on:click={() => trackAnalytics('collector_listing_viewed', item.release_id)}
                >
                  <span>View copy</span>
                  <svg aria-hidden="true" viewBox="0 0 24 24"><path d="M4 12h15m-6-6 6 6-6 6"></path></svg>
                </a>
              </div>
            </article>
          {/each}
        </div>
      {:else}
        <div class="drawer-empty">
          <span class="empty-mark" aria-hidden="true">✧</span>
          <h3>No copies are listed right now</h3>
          <p>Check back as collectors offer authenticated copies from their editions.</p>
        </div>
      {/if}
    </div>
  </div>
</div>

<span id="appreciation-help" class="sr-only">Appreciate this release. Activate again to remove your appreciation.</span>

<style>
  .exchange-page {
    position: relative;
    width: min(100%, 1640px);
    margin: 0 auto;
    padding: 26px clamp(50px, 6.1vw, 94px) 68px clamp(24px, 3.2vw, 54px);
    color: #f6f7fb;
  }

  .exchange-heading {
    display: grid;
    grid-template-columns: minmax(240px, .6fr) minmax(320px, 1fr) auto;
    align-items: center;
    gap: clamp(20px, 3vw, 48px);
    margin-bottom: 24px;
  }

  .heading-copy h1 {
    margin: 0;
    color: #f7f7fa;
    font-size: clamp(2.7rem, 3.8vw, 3.25rem);
    font-weight: 850;
    line-height: 0.98;
    letter-spacing: -0.055em;
  }

  .heading-copy p {
    margin: 7px 0 0;
    color: #c9d8ee;
    font-size: clamp(0.98rem, 1.05vw, 1.05rem);
    letter-spacing: -0.01em;
  }

  .search {
    display: flex;
    align-items: center;
    min-width: 0;
    height: 58px;
    margin-top: 5px;
    padding: 0 16px;
    border: 1px solid #202839;
    border-radius: 10px;
    background: rgba(6, 10, 18, 0.84);
    color: #d8e4f4;
    transition: border-color 150ms ease, background-color 150ms ease;
  }

  .search:focus-within {
    border-color: rgba(123, 92, 240, 0.76);
    background: #070b14;
  }

  .search > svg {
    width: 22px;
    height: 22px;
    flex: 0 0 auto;
    fill: none;
    stroke: #e1e8f3;
    stroke-width: 1.7;
    margin-right: 14px;
  }

  .search input {
    flex: 1;
    width: 100%;
    min-width: 0;
    border: 0;
    outline: 0;
    background: transparent;
    color: #f4f6fb;
    font: inherit;
    font-size: 0.96rem;
  }

  .search input::placeholder {
    color: #c2d1e9;
    opacity: 1;
  }

  .search input:focus-visible {
    outline: 0;
  }

  .clear-search {
    display: grid;
    place-items: center;
    width: 34px;
    height: 34px;
    margin-left: 8px;
    border: 1px solid transparent;
    border-radius: 50%;
    background: transparent;
    color: #c9d5e7;
    font-size: 1.45rem;
    line-height: 1;
    cursor: pointer;
  }

  .clear-search:hover { border-color: var(--border-hover); color: white; }

  .release-list { display: grid; gap: 15px; }

  .release-row {
    position: relative;
    isolation: isolate;
    display: grid;
    grid-template-columns: minmax(0, 1fr) clamp(146px, 17vw, 220px) clamp(210px, 24vw, 310px);
    align-items: center;
    gap: clamp(16px, 2.4vw, 34px);
    min-height: clamp(298px, 27vw, 370px);
    overflow: hidden;
    padding: clamp(20px, 3vw, 40px);
    border: 1px solid rgba(92, 113, 142, 0.24);
    border-radius: 4px;
    background: #080a08;
    color: #f6f7fb;
    --ring-color: var(--card-accent, #8a5cff);
  }

  .object-backdrop,
  .object-shade,
  .experience-preview-frame {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
  }

  .object-backdrop {
    z-index: -2;
    object-fit: cover;
    opacity: 0.46;
    filter: blur(24px) saturate(1.25);
    transform: scale(1.13);
  }

  .object-shade {
    z-index: -1;
    background:
      linear-gradient(90deg, rgba(3, 5, 4, 0.52) 0%, rgba(3, 5, 4, 0.7) 44%, rgba(3, 5, 4, 0.18) 100%),
      linear-gradient(0deg, rgba(0, 0, 0, 0.4), transparent 42%);
    pointer-events: none;
  }

  .experience-preview-frame {
    z-index: 2;
    border: 0;
    background: #030303;
  }

  .appreciation-column {
    position: absolute;
    z-index: 4;
    top: 18px;
    right: calc(clamp(210px, 24vw, 310px) + 27px);
    display: flex;
    min-width: 0;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 3px;
    text-align: center;
    transition: opacity 180ms ease, visibility 180ms ease;
  }

  .appreciation-button {
    display: grid;
    place-items: center;
    width: 46px;
    height: 42px;
    border: 1px solid #6f2cff;
    border-radius: 9px;
    background: rgba(45, 13, 112, 0.28);
    color: #b7caff;
    cursor: pointer;
    transition: background 160ms ease, border-color 160ms ease, color 160ms ease, transform 160ms ease;
  }

  .appreciation-button svg {
    width: 24px;
    height: 24px;
    fill: none;
    stroke: currentColor;
    stroke-linecap: round;
    stroke-linejoin: round;
    stroke-width: 1.8;
  }

  .appreciation-button:hover:not(:disabled),
  .appreciation-button:focus-visible {
    background: rgba(78, 29, 172, 0.52);
    border-color: #9a6aff;
    color: #edf1ff;
    transform: translateY(-1px);
  }

  .appreciation-button.appreciated {
    background: rgba(91, 32, 226, 0.35);
    border-color: #843cff;
    color: #a475ff;
  }

  .appreciation-button.appreciated svg path:first-child {
    fill: currentColor;
  }

  .appreciation-button.pending {
    animation: appreciation-pulse 680ms ease-in-out infinite alternate;
  }

  .appreciation-button:disabled {
    cursor: not-allowed;
    opacity: 0.68;
  }

  .appreciation-count {
    display: block;
    margin-top: 5px;
    color: #f4f5f9;
    font-size: 1rem;
    font-weight: 800;
    line-height: 1;
    font-variant-numeric: tabular-nums;
  }

  .appreciation-label {
    color: #cbd9ee;
    font-size: 0.65rem;
    line-height: 1.15;
  }

  .count-unavailable {
    max-width: 64px;
    margin-top: 5px;
    color: #aab4c6;
    font-size: 0.66rem;
    line-height: 1.2;
  }

  .row-feedback {
    position: absolute;
    z-index: 1;
    width: max-content;
    max-width: 220px;
    margin: 0;
    padding: 6px 9px;
    border: 1px solid rgba(129, 101, 218, 0.38);
    border-radius: 7px;
    background: #11101a;
    color: #e3d9ff;
    font-size: 0.7rem;
    line-height: 1.35;
    transform: translateY(49px);
    text-align: left;
  }

  .row-feedback a {
    color: #c7aaff;
    text-decoration: underline;
    text-underline-offset: 2px;
  }

  .row-feedback.feedback-error {
    color: #ffd5d5;
    border-color: rgba(239, 95, 122, 0.5);
  }

  .cover-link {
    position: relative;
    z-index: 5;
    grid-column: 3;
    grid-row: 1;
    display: block;
    width: 100%;
    aspect-ratio: 1;
    align-self: center;
    overflow: hidden;
    border: 1px solid rgba(230, 233, 236, 0.22);
    border-radius: 4px;
    background: #090a08;
    box-shadow: 0 18px 50px rgba(0, 0, 0, 0.32);
  }

  .cover-link img {
    display: block;
    width: 100%;
    height: 100%;
    object-fit: cover;
    transition: transform 260ms ease;
  }

  .cover-link:hover img { transform: scale(1.025); }

  .release-overlay {
    position: relative;
    z-index: 3;
    transition: opacity 180ms ease, visibility 180ms ease;
  }

  .preview-active .release-overlay {
    opacity: 0;
    pointer-events: none;
    visibility: hidden;
  }

  .art-placeholder, .market-art-placeholder {
    display: grid;
    width: 100%;
    height: 100%;
    place-items: center;
    background: radial-gradient(circle at 55% 42%, rgba(104, 63, 201, 0.26), transparent 42%), #0b101a;
    color: rgba(177, 144, 255, 0.76);
    font-size: clamp(0.85rem, 1.1vw, 1.05rem);
    font-weight: 900;
    letter-spacing: 0.09em;
  }

  .release-copy {
    display: flex;
    grid-column: 1;
    grid-row: 1;
    min-width: 0;
    height: 100%;
    flex-direction: column;
    align-self: stretch;
    justify-content: flex-start;
    padding: 4px 0;
  }

  .release-copy h2 {
    margin: 0;
    max-width: 18ch;
    color: #fff;
    font-size: clamp(2rem, 3.15vw, 3.55rem);
    font-weight: 820;
    line-height: 0.98;
    letter-spacing: -0.05em;
    text-shadow: 0 2px 24px rgba(0, 0, 0, 0.58);
  }

  .release-copy h2 a {
    color: inherit;
    text-decoration: none;
  }

  .release-copy h2 a:hover {
    color: #cbb8ff;
  }

  .artist-name {
    width: fit-content;
    margin: 9px 0 0;
    padding: 2px 7px;
    background: rgba(0, 0, 0, 0.38);
    color: rgba(243, 243, 236, 0.72);
    font-size: clamp(0.9rem, 1.2vw, 1.06rem);
    line-height: 1.2;
  }

  .description {
    max-width: min(760px, 100%);
    margin: auto 0 6px;
    padding-top: 38px;
    overflow: hidden;
    color: rgba(232, 230, 222, 0.76);
    font-family: Georgia, 'Times New Roman', serif;
    font-size: clamp(1.15rem, 2vw, 1.8rem);
    line-height: 1.2;
    text-overflow: ellipsis;
    display: -webkit-box;
    -webkit-box-orient: vertical;
    -webkit-line-clamp: 2;
  }

  .edition-summary {
    display: inline-flex;
    align-items: center;
    width: fit-content;
    max-width: 100%;
    min-height: 27px;
    margin: 12px 0 0;
    padding: 0 9px;
    border: 1px solid rgba(255, 255, 255, 0.12);
    border-radius: 2px;
    background: rgba(0, 0, 0, 0.45);
    color: rgba(243, 243, 236, 0.72);
    font-size: 0.67rem;
    line-height: 1.1;
  }

  .genre-list {
    z-index: 4;
    grid-column: 2;
    grid-row: 1;
    display: flex;
    align-self: start;
    justify-self: center;
    gap: 5px;
    max-width: 100%;
    margin-top: 3px;
    flex-wrap: wrap;
    justify-content: center;
  }

  .genre-list span {
    padding: 5px 7px;
    background: rgba(0, 0, 0, 0.42);
    color: rgba(243, 243, 236, 0.68);
    font-size: 0.72rem;
    line-height: 1;
    white-space: nowrap;
  }

  .preview-control {
    position: relative;
    z-index: 6;
    grid-column: 2;
    grid-row: 1;
    display: grid;
    width: clamp(108px, 10vw, 142px);
    aspect-ratio: 1;
    place-items: center;
    justify-self: center;
    border: 0;
    border-radius: 50%;
    padding: 7px;
    background: conic-gradient(var(--ring-color) var(--preview-progress, 0%), rgba(244, 242, 235, 0.92) 0);
    color: #fff;
    cursor: pointer;
    touch-action: none;
    user-select: none;
    transition: transform 160ms ease, filter 160ms ease;
  }

  .preview-control::before {
    position: absolute;
    inset: 7px;
    border: 1px solid rgba(255, 255, 255, 0.35);
    border-radius: 50%;
    background: #4c0cf5;
    content: '';
    transition: background 160ms ease;
  }

  .preview-control::after {
    position: absolute;
    z-index: 1;
    inset: 0;
    border-radius: inherit;
    background: conic-gradient(var(--card-accent) var(--hold-progress, 0%), transparent 0);
    content: '';
    opacity: 0.9;
    pointer-events: none;
  }

  .preview-control-label {
    position: relative;
    z-index: 2;
    display: grid;
    place-items: center;
    width: 100%;
    height: 100%;
    border-radius: 50%;
    font-size: clamp(0.85rem, 1.25vw, 1rem);
    font-weight: 550;
    letter-spacing: 0.01em;
    font-variant-numeric: tabular-nums;
  }

  .preview-control:hover { transform: scale(1.045); filter: brightness(1.1); }
  .preview-control:active, .preview-control.holding { transform: scale(0.97); }
  .preview-control.holding::before { background: color-mix(in srgb, var(--card-accent) 72%, #4c0cf5); }
  .preview-control:focus-visible { outline: 2px solid #fff; outline-offset: 5px; }

  .preview-active .preview-control::before {
    background: rgba(9, 8, 15, 0.72);
    backdrop-filter: blur(9px);
  }

  .preview-active .preview-control-label {
    font-size: clamp(1.2rem, 2vw, 1.75rem);
    font-weight: 700;
  }

  .market-listing a svg {
    width: 20px;
    height: 20px;
    flex: 0 0 auto;
    fill: none;
    stroke: currentColor;
    stroke-width: 1.8;
    stroke-linecap: round;
    stroke-linejoin: round;
  }

  .stale-note {
    margin: -5px 0 14px;
    color: #b9c5d7;
    font-size: 0.78rem;
  }

  .notice {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 20px;
    margin: 26px 0;
    padding: 16px 18px;
    border: 1px solid rgba(200, 156, 73, 0.45);
    border-radius: 9px;
    background: rgba(36, 27, 13, 0.32);
    color: #f1dfba;
  }

  .notice a {
    flex: 0 0 auto;
    color: #d4bcff;
    text-decoration: underline;
    text-underline-offset: 3px;
  }

  .empty-state {
    display: grid;
    min-height: 230px;
    align-content: center;
    justify-items: center;
    padding: 36px 20px;
    border-bottom: 1px solid rgba(92, 113, 142, 0.25);
    text-align: center;
  }

  .empty-state h2 {
    margin: 0;
    color: #eff3fb;
    font-size: 1.35rem;
    letter-spacing: -0.025em;
  }

  .empty-state p {
    max-width: 440px;
    margin: 8px 0 0;
    color: #b3c0d3;
    font-size: 0.92rem;
  }

  .empty-state button {
    margin-top: 17px;
    padding: 8px 13px;
    border: 1px solid #51437c;
    border-radius: 7px;
    background: #151124;
    color: #e3d8ff;
    cursor: pointer;
  }

  .pagination {
    display: grid;
    grid-template-columns: 1fr auto 1fr;
    align-items: center;
    gap: 12px;
    padding-top: 19px;
    color: #b9c7dd;
    font-size: 0.78rem;
  }

  .pagination a {
    width: fit-content;
    padding: 8px 11px;
    border: 1px solid var(--border-dim);
    border-radius: 7px;
    color: #e7eaf2;
    text-decoration: none;
  }

  .pagination a:last-child {
    justify-self: end;
  }

  .pagination > span:nth-child(2) {
    text-align: center;
  }

  .market-handle {
    position: relative;
    z-index: auto;
    top: auto;
    right: auto;
    display: flex;
    width: max-content;
    min-height: 42px;
    align-items: center;
    justify-content: center;
    gap: 8px;
    padding: 0 13px;
    border: 1px solid rgba(112, 126, 156, 0.42);
    border-radius: 99px;
    background: rgba(6, 10, 18, 0.84);
    box-shadow: none;
    color: #eef1f7;
    cursor: pointer;
    transform: none;
    transition: background 170ms ease, border-color 170ms ease;
  }

  .market-handle::after {
    display: none;
  }

  .market-handle > span {
    writing-mode: horizontal-tb;
    transform: none;
    font-size: 0.75rem;
    font-weight: 650;
    letter-spacing: 0.02em;
  }

  .market-handle svg {
    width: 18px;
    height: 18px;
    flex: 0 0 auto;
    fill: none;
    stroke: #e4e9f3;
    stroke-width: 2.2;
    stroke-linecap: round;
    stroke-linejoin: round;
    order: -1;
  }

  .market-handle:hover,
  .market-handle:focus-visible {
    border-color: rgba(139, 108, 249, 0.8);
    background: #10172a;
  }

  .drawer-backdrop {
    position: fixed;
    z-index: 60;
    inset: 56px 0 0;
    border: 0;
    background: rgba(1, 3, 9, 0.68);
    opacity: 0;
    pointer-events: none;
    transition: opacity 260ms ease, visibility 0s linear 360ms;
    visibility: hidden;
    cursor: default;
  }

  .drawer-backdrop.visible { opacity: 1; pointer-events: auto; transition-delay: 0s; visibility: visible; }

  .market-drawer {
    position: fixed;
    z-index: 61;
    top: 56px;
    right: 0;
    display: flex;
    width: clamp(380px, 42vw, 680px);
    height: calc(100vh - 56px);
    height: calc(100dvh - 56px);
    flex-direction: column;
    overflow: hidden;
    border-left: 1px solid rgba(126, 141, 171, 0.22);
    background: #070a11;
    box-shadow: -20px 0 60px rgba(0, 0, 0, 0.4);
    color: #f3f5fa;
    transform: translate3d(100%, 0, 0);
    transition: transform 460ms cubic-bezier(0.22, 1, 0.36, 1), visibility 0s linear 460ms;
    visibility: hidden;
    outline: none;
  }

  .market-drawer.open {
    transform: translate3d(0, 0, 0);
    transition-delay: 0s;
    visibility: visible;
  }

  .market-drawer:not(.open) {
    transition-duration: 360ms, 0s;
  }

  .drawer-content {
    display: flex;
    min-height: 0;
    height: 100%;
    flex-direction: column;
    opacity: 0;
    transform: translate3d(10px, 0, 0);
    transition: opacity 280ms ease, transform 280ms cubic-bezier(0.22, 1, 0.36, 1);
  }

  .market-drawer.open .drawer-content {
    opacity: 1;
    transform: translate3d(0, 0, 0);
    transition-delay: 95ms;
  }

  .drawer-header {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: 18px;
    padding: calc(27px + env(safe-area-inset-top)) 27px 22px;
    border-bottom: 1px solid rgba(91, 111, 143, 0.23);
  }

  .drawer-kicker {
    margin: 0 0 7px;
    color: #a887ff;
    font-size: 0.66rem;
    font-weight: 800;
    letter-spacing: 0.15em;
    text-transform: uppercase;
  }

  .drawer-header h2 {
    margin: 0;
    color: #f7f8fa;
    font-size: clamp(1.7rem, 2.7vw, 2.2rem);
    font-weight: 830;
    letter-spacing: -0.045em;
    line-height: 1;
  }

  .drawer-header p:last-child {
    margin: 8px 0 0;
    color: #b4c1d5;
    font-size: 0.84rem;
    line-height: 1.45;
  }

  .drawer-close {
    display: grid;
    width: 42px;
    height: 42px;
    flex: 0 0 auto;
    place-items: center;
    border: 1px solid rgba(137, 151, 177, 0.28);
    border-radius: 50%;
    background: rgba(255, 255, 255, 0.035);
    color: #e8edf6;
    cursor: pointer;
  }

  .drawer-close svg {
    width: 18px;
    height: 18px;
    fill: none;
    stroke: currentColor;
    stroke-width: 1.8;
    stroke-linecap: round;
  }

  .drawer-close:hover {
    border-color: #8d6bff;
    background: rgba(109, 62, 228, 0.2);
  }

  .drawer-listings {
    min-height: 0;
    flex: 1;
    overflow-y: auto;
    overscroll-behavior: contain;
    padding: 21px 24px calc(24px + env(safe-area-inset-bottom));
  }

  .market-grid {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 17px;
  }

  .market-listing {
    min-width: 0;
    overflow: hidden;
    border: 1px solid rgba(109, 126, 155, 0.2);
    border-radius: 11px;
    background: #0d121c;
  }

  .market-listing > img,
  .market-art-placeholder {
    display: block;
    width: 100%;
    aspect-ratio: 1;
    object-fit: cover;
  }

  .market-art-placeholder {
    font-size: 1.2rem;
  }

  .listing-copy {
    padding: 13px 13px 14px;
  }

  .listing-copy h3 {
    overflow: hidden;
    margin: 0;
    color: #f5f6f9;
    font-size: 1.02rem;
    font-weight: 760;
    line-height: 1.15;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .listing-artist {
    overflow: hidden;
    margin: 4px 0 0;
    color: #bfd5ed;
    font-size: 0.78rem;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .copy-identity {
    display: flex;
    gap: 5px;
    overflow: hidden;
    margin: 10px 0 0;
    color: #b6c3d6;
    font-size: 0.68rem;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .copy-identity span {
    color: #8e9cb1;
  }

  .listing-price {
    min-height: 1.2em;
    margin: 7px 0 12px;
    color: #f0eaff;
    font-size: 0.9rem;
    font-weight: 700;
    font-variant-numeric: tabular-nums;
  }

  .market-listing a {
    display: flex;
    min-height: 38px;
    align-items: center;
    justify-content: center;
    gap: 8px;
    border-radius: 7px;
    background: #4c0cf5;
    color: white;
    font-size: 0.78rem;
    font-weight: 650;
    text-decoration: none;
  }

  .market-listing a svg {
    width: 17px;
    height: 17px;
  }

  .market-listing a:hover {
    background: #672cff;
  }

  .drawer-empty {
    display: grid;
    min-height: 260px;
    align-content: center;
    justify-items: center;
    padding: 30px;
    color: #c0cad9;
    text-align: center;
  }

  .drawer-empty .empty-mark {
    color: #a981ff;
    font-size: 2.2rem;
    line-height: 1;
  }

  .drawer-empty h3 {
    margin: 13px 0 0;
    color: #f1f4f8;
    font-size: 1.14rem;
  }

  .drawer-empty p {
    max-width: 350px;
    margin: 7px 0 0;
    color: #abb8cb;
    font-size: 0.84rem;
    line-height: 1.5;
  }

  .drawer-empty button {
    margin-top: 15px;
    padding: 9px 14px;
    border: 1px solid #55428b;
    border-radius: 7px;
    background: #171125;
    color: #eee6ff;
    cursor: pointer;
  }

  .drawer-error {
    color: #f0cccc;
  }

  .market-skeleton-grid {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 17px;
  }

  .market-skeleton {
    overflow: hidden;
    padding: 12px;
    border: 1px solid rgba(109, 126, 155, 0.18);
    border-radius: 11px;
    background: #0d121c;
  }

  .market-skeleton i,
  .market-skeleton b {
    display: block;
    border-radius: 5px;
    background: linear-gradient(90deg, #151c29 25%, #202a3d 50%, #151c29 75%);
    background-size: 200% 100%;
    animation: shimmer 1.4s ease infinite;
  }

  .market-skeleton i:first-child {
    aspect-ratio: 1;
    margin-bottom: 13px;
  }

  .market-skeleton b {
    width: 76%;
    height: 13px;
    margin: 7px 0;
  }

  .market-skeleton i:not(:first-child) {
    width: 62%;
    height: 9px;
    margin: 7px 0;
  }

  .skeleton-row {
    pointer-events: none;
    grid-template-columns: minmax(0, 1fr) clamp(146px, 17vw, 220px) clamp(210px, 24vw, 310px);
    align-items: center;
    min-height: clamp(298px, 27vw, 370px);
    padding: 22px clamp(20px, 3vw, 40px);
  }

  .skeleton-vote,
  .skeleton-copy {
    display: grid;
    gap: 8px;
  }

  .skeleton-vote { position: absolute; z-index: 1; top: 16px; left: 18px; justify-items: center; }

  .skeleton-vote i,
  .skeleton-art,
  .skeleton-copy i,
  .skeleton-copy b,
  .skeleton-action {
    display: block;
    border-radius: 7px;
    background: linear-gradient(90deg, #121a28 25%, #202b40 50%, #121a28 75%);
    background-size: 200% 100%;
    animation: shimmer 1.4s ease infinite;
  }

  .skeleton-vote i {
    width: 54px;
    height: 46px;
  }

  .skeleton-vote b {
    width: 42px;
    height: 13px;
  }

  .skeleton-art {
    grid-column: 3;
    grid-row: 1;
    width: 100%;
    aspect-ratio: 1;
    align-self: center;
    justify-self: end;
  }

  .skeleton-copy {
    grid-column: 1;
    grid-row: 1;
    justify-items: start;
    width: 100%;
    align-content: start;
  }

  .skeleton-copy i:nth-child(1) {
    width: 45%;
    height: 18px;
  }

  .skeleton-copy i:nth-child(2) {
    width: 32%;
    height: 12px;
  }

  .skeleton-copy i:nth-child(3) {
    width: 68%;
    height: 11px;
  }

  .skeleton-copy b {
    width: 190px;
    max-width: 75%;
    height: 28px;
  }

  .skeleton-action {
    grid-column: 2;
    grid-row: 1;
    width: clamp(108px, 10vw, 142px);
    aspect-ratio: 1;
    justify-self: center;
    border-radius: 50%;
  }

  .sr-only {
    position: absolute;
    width: 1px;
    height: 1px;
    padding: 0;
    margin: -1px;
    overflow: hidden;
    clip: rect(0, 0, 0, 0);
    white-space: nowrap;
    border: 0;
  }

  button:focus-visible,
  a:focus-visible,
  input:focus-visible {
    outline: 2px solid #b494ff;
    outline-offset: 3px;
  }

  @keyframes shimmer {
    to {
      background-position: -200% 0;
    }
  }

  @keyframes appreciation-pulse {
    to {
      color: #f0e7ff;
      box-shadow: 0 0 18px rgba(123, 92, 240, 0.3);
    }
  }

  @media (max-width: 900px) {
    .exchange-heading { grid-template-columns: minmax(230px, .7fr) minmax(280px, 1fr) auto; gap: 22px; }
    .release-row { grid-template-columns: minmax(0, 1fr) clamp(126px, 17vw, 170px) clamp(190px, 25vw, 240px); gap: 15px; min-height: 300px; }
    .description { max-width: 500px; }
    .preview-control { width: clamp(98px, 12vw, 120px); }
    .appreciation-column { right: calc(clamp(190px, 25vw, 240px) + 20px); }
    .skeleton-row { grid-template-columns: minmax(0, 1fr) clamp(126px, 17vw, 170px) clamp(190px, 25vw, 240px); min-height: 300px; }
    .skeleton-action { width: clamp(98px, 12vw, 120px); }
  }

  @media (max-width: 700px) {
    .exchange-page { padding: 23px 15px 54px; }
    .exchange-heading { grid-template-columns: 1fr; gap: 18px; margin-bottom: 20px; }
    .search { margin-top: 0; }
    .heading-copy h1 { font-size: clamp(2.55rem, 10vw, 3.2rem); }
    .heading-copy p { margin-top: 6px; font-size: 0.96rem; }
    .search { height: 52px; }
    .search input { font-size: 0.87rem; }
    .release-list { padding-bottom: 68px; }
    .release-row { grid-template-columns: minmax(0, 1fr) minmax(108px, 38vw); gap: 8px; min-height: 270px; padding: 17px; }
    .appreciation-column { top: auto; right: auto; bottom: 14px; left: 16px; gap: 1px; }
    .appreciation-button { width: 41px; height: 39px; border-radius: 8px; }
    .appreciation-button svg { width: 21px; height: 21px; }
    .appreciation-count { margin-top: 3px; font-size: 1.1rem; }
    .appreciation-label { font-size: 0.59rem; }
    .cover-link { grid-column: 2; grid-row: 1; width: 100%; max-width: 190px; border-radius: 4px; }
    .release-copy { grid-column: 1; grid-row: 1; }
    .release-copy h2 { overflow: hidden; font-size: clamp(1.4rem, 6.2vw, 2rem); text-overflow: ellipsis; }
    .artist-name { overflow: hidden; margin-top: 4px; font-size: 0.82rem; text-overflow: ellipsis; white-space: nowrap; }
    .description { display: none; }
    .edition-summary { min-height: 25px; margin-top: 8px; padding: 0 8px; border-radius: 2px; font-size: 0.61rem; }
    .genre-list { position: absolute; top: 13px; right: 13px; z-index: 6; grid-column: auto; grid-row: auto; max-width: 38%; justify-content: flex-end; margin: 0; }
    .genre-list span { padding: 4px 5px; font-size: 0.57rem; }
    .preview-control { position: absolute; top: 50%; left: 50%; grid-column: auto; grid-row: auto; width: 88px; padding: 6px; transform: translate(-50%, -50%); }
    .preview-control:hover { transform: translate(-50%, -50%) scale(1.04); }
    .preview-control:active, .preview-control.holding { transform: translate(-50%, -50%) scale(0.97); }
    .skeleton-row { grid-template-columns: minmax(0, 1fr) minmax(108px, 38vw); min-height: 270px; padding: 17px; }
    .skeleton-art { grid-column: 2; max-width: 190px; }
    .skeleton-copy { grid-column: 1; }
    .skeleton-action { position: absolute; top: 50%; left: 50%; grid-column: auto; grid-row: auto; width: 88px; transform: translate(-50%, -50%); }
    .row-feedback { max-width: 180px; font-size: 0.63rem; transform: translateY(43px); }
    .market-handle { justify-self: start; margin-top: -5px; }
    .market-drawer { width: min(94vw, 460px); }
    .drawer-header { padding: calc(20px + env(safe-area-inset-top)) 18px 17px; }
    .drawer-header h2 { font-size: 1.65rem; }
    .drawer-header p:last-child { max-width: 290px; font-size: 0.78rem; }
    .drawer-close { width: 44px; height: 44px; }
    .drawer-listings { padding: 15px 14px calc(18px + env(safe-area-inset-bottom)); }
    .market-grid, .market-skeleton-grid { grid-template-columns: 1fr; gap: 12px; }
    .market-listing { display: grid; grid-template-columns: 106px minmax(0, 1fr); align-items: stretch; }
    .market-listing > img, .market-listing > .market-art-placeholder { height: 100%; min-height: 100%; aspect-ratio: auto; }
    .listing-copy { display: flex; min-width: 0; flex-direction: column; justify-content: center; padding: 10px 11px; }
    .listing-copy h3 { font-size: 0.93rem; }
    .listing-artist { font-size: 0.72rem; }
    .copy-identity { margin-top: 7px; font-size: 0.62rem; }
    .listing-price { margin: 5px 0 8px; font-size: 0.8rem; }
    .market-listing a { min-height: 34px; font-size: 0.72rem; }
    .market-skeleton { display: grid; grid-template-columns: 106px 1fr; gap: 0 12px; }
    .market-skeleton i:first-child { grid-row: 1 / span 4; margin-bottom: 0; }
    .market-skeleton b, .market-skeleton i:not(:first-child) { grid-column: 2; }
    .market-skeleton b { align-self: end; }
    .market-skeleton i:not(:first-child) { width: 80%; }
    .notice { align-items: flex-start; flex-direction: column; padding: 13px; font-size: 0.84rem; }
  }

  @media (max-width: 390px) {
    .exchange-page { padding-inline: 11px; }
    .release-row { grid-template-columns: minmax(0, 1fr) minmax(104px, 38vw); gap: 7px; padding: 14px; }
    .appreciation-button { width: 38px; height: 37px; }
    .appreciation-label { font-size: 0.54rem; }
    .edition-summary { max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .skeleton-row { grid-template-columns: minmax(0, 1fr) minmax(104px, 38vw); padding: 14px; }
  }

  @media (prefers-reduced-motion: reduce) {
    *, *::before, *::after { scroll-behavior: auto !important; animation-duration: 0.01ms !important; animation-iteration-count: 1 !important; transition-duration: 120ms !important; transition-delay: 0ms !important; }
    .market-drawer, .market-drawer:not(.open) { transform: none; }
    .drawer-content { transform: none; }
  }
</style>
