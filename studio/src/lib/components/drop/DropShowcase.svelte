<script>
  import { createEventDispatcher, onMount } from 'svelte';
  import { embeddedExperiencePath } from '#lib/domain/experience-preview.js';

  export let id = 'drop-experience-preview';
  export let release;
  export let contents = [];
  export let sections = [];
  export let packageSize = 0;
  export let available = true;

  const dispatch = createEventDispatcher();
  const SLIDES = [
    { key: 'preview', label: 'Object preview' },
    { key: 'contents', label: 'Inside the package' },
    { key: 'explore', label: 'Included chapters' },
    { key: 'access', label: 'Price and access' },
  ];
  const CONTENT_ICONS = {
    audio: '♫', versions: '⟐', stems: '◫', artwork: '▣', video: '▶',
    notes: '✎', lyrics: '¶', metadata: '◈', authenticity: '⊕',
  };
  const SECTION_GLYPHS = {
    opening: '◐', tracklist: '≡', lyrics: '¶', story: '❞', gallery: '▦',
    notes: '✎', video: '▶', play: '◇', guide: '➔', credits: '★',
  };

  let currentSlide = 0;
  let paused = false;
  let focusPaused = false;
  let hoverPaused = false;
  let inViewport = false;
  let reducedMotion = false;
  let carouselElement;
  let previewStage;
  let experienceFrame;
  let previewLoaded = false;
  let previewVisible = false;
  let preloadObserver;
  let countdown = null;
  let countdownTimer;
  let autoplayTimer;

  $: previewUrl = embeddedExperiencePath(release);
  $: isLimited = release?.edition_size != null;
  $: isSoldOut = isLimited && Number(release.copies_available) === 0;
  $: availabilityLabel = release?.status === 'withdrawn'
    ? 'Withdrawn — archive record'
    : !isLimited
      ? 'Open edition'
      : isSoldOut
        ? 'Sold out'
        : `${release.copies_available ?? '—'} of ${release.edition_size} remain`;
  $: priceLabel = formatPrice(release?.price, release?.currency);
  $: releaseFacts = [
    ['Type', String(release?.release_type || '').replaceAll('_', ' ')],
    ['Released', release?.release_date || release?.year],
    ['Tracks', release?.track_count ? `${release.track_count} track${release.track_count === 1 ? '' : 's'}` : ''],
    ['Duration', formatDuration(release?.total_duration_ms)],
    ['Edition', release?.edition_name || release?.edition_type || (isLimited ? `${release?.edition_size} copies` : 'Open edition')],
  ].filter(([, value]) => value);

  function formatBytes(bytes) {
    const value = Number(bytes) || 0;
    if (value <= 0) return '';
    const units = ['B', 'KB', 'MB', 'GB'];
    let index = 0;
    let size = value;
    while (size >= 1024 && index < units.length - 1) { size /= 1024; index += 1; }
    return `${size >= 10 || index === 0 ? Math.round(size) : size.toFixed(1)} ${units[index]}`;
  }

  function formatPrice(price, currency = 'KES') {
    const value = Number(price) || 0;
    if (value === 0) return 'Free to claim';
    if (currency === 'KES') return `KES ${value.toLocaleString('en-KE')}`;
    if (currency === 'USD') return `$${value.toLocaleString('en-US')}`;
    if (currency === 'EUR') return `€${value.toLocaleString('en-IE')}`;
    return `${currency || 'KES'} ${value.toLocaleString('en-KE')}`;
  }

  function formatDuration(ms) {
    const total = Math.round((Number(ms) || 0) / 60000);
    if (!total) return '';
    const hours = Math.floor(total / 60);
    const minutes = total % 60;
    return hours ? `${hours} hr${hours === 1 ? '' : 's'}${minutes ? ` ${minutes} min` : ''}` : `${minutes} min`;
  }

  function updatePreviewVisibility(visible) {
    if (!previewLoaded && visible) {
      previewLoaded = true;
      previewVisible = true;
      return;
    }
    if (!previewLoaded || previewVisible === visible) return;

    previewVisible = visible;
    if (!visible) {
      clearInterval(countdownTimer);
      countdownTimer = undefined;
      countdown = null;
    }
    experienceFrame?.contentWindow?.postMessage(
      { type: 'noizes:preview:visibility', visible },
      window.location.origin,
    );
  }

  function restartPreview() {
    if (!available || !previewUrl) return;

    clearInterval(countdownTimer);
    countdownTimer = undefined;
    countdown = null;
    previewLoaded = true;
    previewVisible = true;
    experienceFrame?.contentWindow?.postMessage(
      { type: 'noizes:preview:restart' },
      window.location.origin,
    );
  }

  function selectSlide(index) {
    currentSlide = (index + SLIDES.length) % SLIDES.length;
    updatePreviewVisibility(currentSlide === 0 && inViewport);
  }

  function previous() { selectSlide(currentSlide - 1); }
  function next() { selectSlide(currentSlide + 1); }

  function handlePreviewMessage(event) {
    if (event.source !== experienceFrame?.contentWindow) return;
    if (event.origin !== window.location.origin) return;
    if (event.data?.type === 'noizes:preview:ready') {
      experienceFrame.contentWindow.postMessage(
        { type: 'noizes:preview:visibility', visible: previewVisible },
        window.location.origin,
      );
      return;
    }
    if (event.data?.type !== 'noizes:preview:started' || !previewVisible) return;

    clearInterval(countdownTimer);
    countdown = 9;
    countdownTimer = setInterval(() => {
      if (countdown <= 0) {
        clearInterval(countdownTimer);
        countdownTimer = undefined;
        return;
      }
      countdown -= 1;
    }, 1000);
  }

  function handleKeydown(event) {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    if (event.key === 'ArrowLeft') { event.preventDefault(); previous(); }
    if (event.key === 'ArrowRight') { event.preventDefault(); next(); }
  }

  onMount(() => {
    const motionPreference = window.matchMedia('(prefers-reduced-motion: reduce)');
    reducedMotion = motionPreference.matches;
    const handleMouseEnter = () => { hoverPaused = true; };
    const handleMouseLeave = () => { hoverPaused = false; };
    const handleFocusIn = () => { focusPaused = true; };
    const handleFocusOut = (event) => {
      if (!carouselElement?.contains(event.relatedTarget)) focusPaused = false;
    };
    carouselElement.addEventListener('mouseenter', handleMouseEnter);
    carouselElement.addEventListener('mouseleave', handleMouseLeave);
    carouselElement.addEventListener('focusin', handleFocusIn);
    carouselElement.addEventListener('focusout', handleFocusOut);
    carouselElement.addEventListener('keydown', handleKeydown);

    const carouselObserver = typeof IntersectionObserver === 'undefined'
      ? null
      : new IntersectionObserver(([entry]) => {
          inViewport = entry.isIntersecting;
          if (!inViewport) updatePreviewVisibility(false);
          else if (currentSlide === 0) updatePreviewVisibility(true);
        }, { threshold: 0.15 });
    if (carouselObserver && carouselElement) carouselObserver.observe(carouselElement);
    if (!carouselObserver) {
      inViewport = true;
      updatePreviewVisibility(currentSlide === 0);
    }

    const previewObserver = typeof IntersectionObserver === 'undefined'
      ? null
      : new IntersectionObserver(([entry]) => {
          updatePreviewVisibility(entry.isIntersecting && currentSlide === 0 && inViewport);
        }, { threshold: 0.25 });
    if (previewObserver && available && previewStage) previewObserver.observe(previewStage);

    preloadObserver = typeof IntersectionObserver === 'undefined'
      ? null
      : new IntersectionObserver(([entry]) => {
          if (entry.isIntersecting && available && previewUrl) previewLoaded = true;
        }, { rootMargin: '900px 0px', threshold: 0 });
    if (preloadObserver && available && previewStage) preloadObserver.observe(previewStage);

    const onMotionChange = (event) => { reducedMotion = event.matches; };
    window.addEventListener('message', handlePreviewMessage);
    motionPreference.addEventListener?.('change', onMotionChange);

    autoplayTimer = setInterval(() => {
      if (!paused && !focusPaused && !hoverPaused && !reducedMotion && inViewport) next();
    }, 9000);

    return () => {
      carouselObserver?.disconnect();
      previewObserver?.disconnect();
      preloadObserver?.disconnect();
      window.removeEventListener('message', handlePreviewMessage);
      motionPreference.removeEventListener?.('change', onMotionChange);
      carouselElement.removeEventListener('mouseenter', handleMouseEnter);
      carouselElement.removeEventListener('mouseleave', handleMouseLeave);
      carouselElement.removeEventListener('focusin', handleFocusIn);
      carouselElement.removeEventListener('focusout', handleFocusOut);
      carouselElement.removeEventListener('keydown', handleKeydown);
      clearInterval(autoplayTimer);
      clearInterval(countdownTimer);
    };
  });
</script>

<section
  bind:this={carouselElement}
  {id}
  aria-label="Release preview and details"
  aria-roledescription="carousel"
  class="showcase"
  style="scroll-margin-top: 5.5rem;"
>
  <header class="showcase-heading">
    <div>
      <p class="t-caption mb-1.5">The release in motion</p>
      <h2 id="drop-experience-heading">Experience preview</h2>
      <p class="heading-note">A nine-second look inside, followed by three slides about the release.</p>
    </div>
  </header>

  <div class="carousel-viewport" aria-live="off">
    <div class="carousel-track" style="--slide: {currentSlide};">
      <article
        class="showcase-slide preview-slide"
        role="group"
        aria-roledescription="slide"
        aria-label="1 of 4: Object preview"
        aria-hidden={currentSlide !== 0}
        inert={currentSlide !== 0}
      >
        <div bind:this={previewStage} class="preview-stage">
          {#if available && previewUrl}
            {#if previewLoaded}
              <iframe
                bind:this={experienceFrame}
                src={previewUrl}
                title={`Preview ${release.title} by ${release.artist_name}`}
                loading="eager"
                fetchpriority="high"
                allow="autoplay"
                class="experience-preview"
              ></iframe>
            {:else}
              <div class="preview-loading"><span aria-hidden="true">◐</span><p>Loading preview…</p></div>
            {/if}
          {:else}
            <div class="unavailable-preview"><span aria-hidden="true">◐</span><p>Live preview unavailable</p></div>
          {/if}
          <button
            type="button"
            class="preview-replay"
            aria-label={countdown === null ? 'Restart the preview' : `Restart the preview; ${countdown} seconds remaining`}
            title="Restart preview"
            on:click={restartPreview}
          >
            <span>Preview</span>
            {#if countdown !== null}<span class="preview-countdown" aria-hidden="true">{String(countdown).padStart(2, '0')}</span>{/if}
          </button>
        </div>
      </article>

      <article
        class="showcase-slide info-slide"
        role="group"
        aria-roledescription="slide"
        aria-label="2 of 4: Inside the package"
        aria-hidden={currentSlide !== 1}
        inert={currentSlide !== 1}
      >
        <div class="slide-copy">
          <span class="slide-kicker">Inside the package</span>
          <h3>What you get</h3>
          <p>{available ? (packageSize > 0 ? `${formatBytes(packageSize)} · one portable .nz file` : 'One portable .nz package keeps the release materials together.') : 'There is no published .nz file attached to this release yet.'}</p>
        </div>
        {#if contents.length}
          <dl class="contents-grid">
            {#each contents as item (item.key)}
              <div class="contents-item">
                <dt><span aria-hidden="true">{CONTENT_ICONS[item.key] ?? '·'}</span>{item.label}</dt>
                <dd>{item.detail}</dd>
              </div>
            {/each}
          </dl>
        {:else}
          <p class="empty-slide">No package contents are listed for this release.</p>
        {/if}
      </article>

      <article
        class="showcase-slide info-slide"
        role="group"
        aria-roledescription="slide"
        aria-label="3 of 4: Included chapters"
        aria-hidden={currentSlide !== 2}
        inert={currentSlide !== 2}
      >
        <div class="slide-copy">
          <span class="slide-kicker">After download</span>
          <h3>Explore the full release</h3>
          <p>{sections.length ? 'These chapters are included in the .nz package and open offline.' : 'The downloaded .nz package opens offline.'}</p>
        </div>
        <div class="explore-grid">
          <dl class="release-facts">
            {#each releaseFacts as [label, value] (label)}
              <div><dt>{label}</dt><dd>{value}</dd></div>
            {/each}
          </dl>
          <div class="section-list">
            {#if sections.length}
              {#each sections as section (section.key)}
                <div class="section-row">
                  <span class="section-glyph" aria-hidden="true">{SECTION_GLYPHS[section.key] ?? '·'}</span>
                  <span class="section-text"><span class="section-label">{section.label}</span><span class="section-blurb">{section.blurb}</span></span>
                  {#if section.count}<span class="section-count">{section.count}</span>{/if}
                </div>
              {/each}
            {:else}
              <p class="empty-slide">This release does not include additional experience chapters.</p>
            {/if}
          </div>
        </div>
      </article>

      <article
        class="showcase-slide info-slide"
        role="group"
        aria-roledescription="slide"
        aria-label="4 of 4: Price and access"
        aria-hidden={currentSlide !== 3}
        inert={currentSlide !== 3}
      >
        <div class="slide-copy">
          <span class="slide-kicker">Price and access</span>
          <h3>Make the release yours</h3>
          <p>{availabilityLabel}. Download the .nz package to unlock the full experience offline.</p>
        </div>
        <div class="access-grid">
          <div class="acquire-card">
            <span class="access-label">Price</span>
            <strong class="price">{priceLabel}</strong>
            <span class:unavailable={isSoldOut || release?.status === 'withdrawn'} class="availability">{availabilityLabel}</span>
            {#if isLimited && Number(release?.acquired_count)}<span class="claimed">{release.acquired_count} claimed</span>{/if}
            <button type="button" class="slide-link" on:click={() => dispatch('details')}>See purchase options <span aria-hidden="true">↗</span></button>
          </div>
          <div class="open-guide">
            <span class="access-label">After download</span>
            <ol class="open-steps">
              <li><span>01</span><p>Download the .nz package.</p></li>
              <li><span>02</span><p>Open it in the Noizes Viewer.</p></li>
              <li><span>03</span><p>Play it offline without an account.</p></li>
            </ol>
          </div>
        </div>
      </article>
    </div>
  </div>

  <div class="carousel-footer">
    <span class="slide-count" aria-live="polite">{String(currentSlide + 1).padStart(2, '0')} <span>/</span> 04</span>
    <div class="carousel-pagination">
      <button class="carousel-control" type="button" aria-label="Previous slide" on:click={previous}>←</button>
      <div class="carousel-dots" aria-label="Choose a slide">
        {#each SLIDES as slide, index (slide.key)}
          <button
            type="button"
            class:active={currentSlide === index}
            aria-label={`Go to ${slide.label}`}
            aria-current={currentSlide === index ? 'step' : undefined}
            on:click={() => selectSlide(index)}
          ></button>
        {/each}
      </div>
      <button class="carousel-control" type="button" aria-label="Next slide" on:click={next}>→</button>
    </div>
    {#if !reducedMotion}
      <button type="button" class="carousel-pause" aria-pressed={paused} on:click={() => { paused = !paused; }}>{paused ? 'Play' : 'Pause'}</button>
    {/if}
  </div>
</section>

<style>
  .showcase { position: relative; overflow: hidden; border: 1px solid var(--border-dim); border-radius: 1.25rem; background: var(--bg-deep, #030303); }
  .showcase-heading { display: flex; align-items: end; justify-content: space-between; gap: 1rem; padding: 1.6rem 1.75rem 1.25rem; }
  .showcase-heading h2 { margin: 0; color: #fff; font-size: clamp(1.35rem, 2.5vw, 1.8rem); font-weight: 850; letter-spacing: -.04em; }
  .heading-note { margin: .4rem 0 0; color: var(--ink-muted); font-size: .8rem; }
  .carousel-viewport { position: relative; overflow: hidden; border-top: 1px solid var(--border-dim); border-bottom: 1px solid var(--border-dim); }
  .carousel-track { display: flex; width: 400%; min-height: clamp(28rem, 32vw, 34rem); transform: translateX(calc(var(--slide) * -25%)); transition: transform .6s cubic-bezier(.16,1,.3,1); }
  .showcase-slide { box-sizing: border-box; position: relative; display: flex; flex: 0 0 25%; flex-direction: column; min-width: 0; min-height: clamp(28rem, 32vw, 34rem); height: auto; overflow: hidden; padding: clamp(1.4rem, 4vw, 2.5rem); }
  .preview-slide { overflow: hidden; padding: 0; background: #030303; }
  .preview-stage { position: absolute; inset: 0; isolation: isolate; overflow: hidden; background: #030303; }
  .experience-preview { display: block; width: 100%; height: 100%; border: 0; background: #030303; }
  .unavailable-preview, .preview-loading { position: absolute; inset: 0; display: grid; align-content: center; justify-items: center; gap: .65rem; color: var(--ink-muted); text-align: center; font-size: .82rem; }
  .unavailable-preview span { color: var(--spectral-violet); font-size: 2rem; }
  .unavailable-preview p, .preview-loading p { margin: 0; }
  .preview-loading span { color: var(--spectral-violet); font-size: 1.6rem; }
  .preview-replay { position: absolute; z-index: 2; top: 50%; left: 50%; display: inline-flex; min-width: 8rem; align-items: center; justify-content: center; gap: .7rem; padding: .6rem 1rem; transform: translate(-50%, -50%); border: 1px solid rgba(222,225,230,.36); border-radius: .25rem; background: rgba(8,9,12,.82); color: #f7f6f1; text-align: center; font: inherit; font-size: 1rem; letter-spacing: .08em; backdrop-filter: blur(12px); cursor: pointer; transition: background .18s ease, border-color .18s ease; }
  .preview-replay:hover { border-color: rgba(255,255,255,.68); background: rgba(24,25,30,.92); }
  .preview-replay:focus-visible { outline: 2px solid #fff; outline-offset: 3px; }
  .preview-countdown { color: rgba(255,255,255,.62); font-size: .7rem; font-variant-numeric: tabular-nums; letter-spacing: .03em; }
  .info-slide { background: linear-gradient(135deg, #684fe1, #4b36ad 70%, #382779); color: #fff; }
  .slide-copy { margin: 0 2rem clamp(1rem, 2.5vw, 1.6rem) 0; }
  .slide-kicker { display: block; margin-bottom: .45rem; color: rgba(255,255,255,.72); font-size: .68rem; font-weight: 800; letter-spacing: .12em; text-transform: uppercase; }
  .slide-copy h3 { margin: 0; color: #fff; font-size: clamp(1.55rem, 3.4vw, 2.4rem); font-weight: 850; letter-spacing: -.05em; line-height: 1.08; }
  .slide-copy p { margin: .45rem 0 0; color: rgba(255,255,255,.8); font-size: .86rem; }
  .contents-grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: .6rem; margin: 0; }
  .contents-item { min-width: 0; padding: .7rem .8rem; border: 1px solid rgba(255,255,255,.2); background: rgba(30,19,86,.2); }
  .contents-item dt { color: #fff; font-size: .83rem; font-weight: 750; }
  .contents-item dt span { display: inline-block; width: 1.4rem; color: rgba(255,255,255,.82); }
  .contents-item dd { margin: .25rem 0 0 1.4rem; color: rgba(255,255,255,.76); font-size: .75rem; line-height: 1.35; }
  .empty-slide { display: grid; flex: 1; place-items: center; margin: 0; color: rgba(255,255,255,.8); text-align: center; }
  .explore-grid { display: grid; grid-template-columns: minmax(0, .85fr) minmax(0, 1.15fr); gap: clamp(1rem, 3vw, 2rem); min-height: 0; }
  .release-facts { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); align-content: start; gap: .55rem; margin: 0; }
  .release-facts > div { min-width: 0; padding: .65rem .75rem; border: 1px solid rgba(255,255,255,.2); background: rgba(30,19,86,.2); }
  .release-facts dt, .access-label { color: rgba(255,255,255,.68); font-size: .66rem; font-weight: 750; letter-spacing: .09em; text-transform: uppercase; }
  .release-facts dd { margin: .22rem 0 0; color: #fff; font-size: .84rem; font-weight: 700; overflow-wrap: anywhere; }
  .section-list { max-height: 15.5rem; overflow: auto; border-top: 1px solid rgba(255,255,255,.28); }
  .section-row { display: flex; width: 100%; align-items: center; gap: .75rem; padding: .55rem .3rem; border-bottom: 1px solid rgba(255,255,255,.2); color: #fff; text-align: left; }
  .section-glyph { width: 1.4rem; flex: 0 0 1.4rem; color: rgba(255,255,255,.8); }
  .section-text { display: block; flex: 1; min-width: 0; }
  .section-label { display: block; font-size: .82rem; font-weight: 750; }
  .section-blurb { display: block; margin-top: .1rem; color: rgba(255,255,255,.72); font-size: .7rem; }
  .section-count { color: rgba(255,255,255,.72); font-size: .7rem; }
  .access-grid { display: grid; grid-template-columns: minmax(0, .85fr) minmax(0, 1.15fr); align-items: stretch; gap: clamp(1rem, 3vw, 2rem); }
  .acquire-card, .open-guide { min-width: 0; padding: clamp(1rem, 2.5vw, 1.6rem); border: 1px solid rgba(255,255,255,.24); background: rgba(30,19,86,.2); }
  .acquire-card { display: grid; align-content: start; gap: .5rem; }
  .price { color: #fff; font-size: clamp(2.2rem, 6vw, 3.7rem); font-weight: 850; letter-spacing: -.06em; line-height: 1; }
  .availability { color: #fff; font-size: .9rem; font-weight: 700; }
  .availability.unavailable { color: #ffd2dd; }
  .claimed { color: rgba(255,255,255,.72); font-size: .75rem; }
  .open-steps { display: grid; gap: 0; margin: .6rem 0 0; padding: 0; list-style: none; border-top: 1px solid rgba(255,255,255,.25); }
  .open-steps li { display: flex; gap: .85rem; padding: .5rem .2rem; border-bottom: 1px solid rgba(255,255,255,.18); }
  .open-steps li > span { color: rgba(255,255,255,.7); font-size: .68rem; font-variant-numeric: tabular-nums; }
  .open-steps p { margin: 0; color: #fff; font-size: .82rem; }
  .slide-link { display: inline-flex; align-items: center; justify-content: space-between; gap: 1.2rem; width: fit-content; padding: .58rem .72rem; border: 1px solid rgba(255,255,255,.38); border-radius: .3rem; background: rgba(10,8,28,.16); color: #fff; font: inherit; font-size: .72rem; font-weight: 750; text-decoration: none; cursor: pointer; }
  .slide-link:hover, .slide-link:focus-visible { background: rgba(255,255,255,.12); }
  .carousel-control { display: grid; width: 2.25rem; height: 2.25rem; flex: 0 0 auto; place-items: center; padding: 0; border: 1px solid var(--border-dim); border-radius: 50%; background: transparent; color: var(--ink-secondary); font-size: 1.15rem; line-height: 1; cursor: pointer; transition: background .18s ease, border-color .18s ease, color .18s ease; }
  .carousel-control:hover { border-color: rgba(123,92,240,.7); background: rgba(123,92,240,.1); color: #fff; }
  .carousel-footer { display: grid; grid-template-columns: 1fr auto 1fr; align-items: center; gap: 1rem; padding: .7rem 1rem; background: rgba(255,255,255,.018); }
  .carousel-pagination { display: flex; align-items: center; justify-content: center; gap: .8rem; }
  .slide-count { min-width: 3rem; color: #fff; font: 700 .7rem ui-monospace, SFMono-Regular, Menlo, monospace; }
  .slide-count span { color: var(--ink-muted); }
  .carousel-dots { display: flex; justify-content: center; align-items: center; gap: .35rem; }
  .carousel-dots button { width: .42rem; height: .42rem; padding: 0; border: 0; border-radius: 999px; background: rgba(255,255,255,.28); cursor: pointer; transition: width .2s ease, background .2s ease; }
  .carousel-dots button.active { width: 1.05rem; background: #c3b5ff; }
  .carousel-pause { justify-self: end; min-height: 2rem; padding: 0 .75rem; border: 1px solid var(--border-dim); border-radius: 999px; background: transparent; color: var(--ink-secondary); font: inherit; font-size: .7rem; font-weight: 700; cursor: pointer; }
  .carousel-pause:hover { border-color: rgba(123,92,240,.7); background: rgba(123,92,240,.1); color: #fff; }
  button:focus-visible { outline: 2px solid #fff; outline-offset: 3px; }

  @media (max-width: 760px) {
    .showcase-heading { padding: 1.25rem 1rem 1rem; }
    .showcase-slide { padding: 1.25rem; }
    .contents-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
    .explore-grid, .access-grid { grid-template-columns: 1fr; gap: .75rem; }
    .section-list { max-height: 10rem; }
    .release-facts { grid-template-columns: repeat(2, minmax(0, 1fr)); }
    .carousel-control { width: 2rem; height: 2rem; font-size: 1rem; }
    .carousel-pagination { gap: .5rem; }
    .carousel-footer { gap: .5rem; padding: .65rem .65rem; }
  }
  @media (max-width: 420px) {
    .contents-grid { grid-template-columns: 1fr; }
  }
  @media (prefers-reduced-motion: reduce) {
    .carousel-track, .carousel-dots button { transition: none; }
  }
</style>
