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
  const CONTENT_ICONS = {
    audio: '♫', versions: '⟐', stems: '◫', artwork: '▣', video: '▶',
    notes: '✎', lyrics: '¶', metadata: '◈', authenticity: '⊕',
  };

  let currentSlide = 0;
  let visibleCards = 4;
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
  let countdown = null;
  let countdownTimer;
  let autoplayTimer;

  $: previewUrl = embeddedExperiencePath(release);
  $: audioItems = contents.filter((item) => ['audio', 'versions', 'stems'].includes(item.key));
  $: extraItems = contents.filter((item) => !['audio', 'versions', 'stems'].includes(item.key));
  $: slideOffset = Math.min(currentSlide, Math.max(0, 6 - visibleCards));
  $: priceLabel = formatPrice(release?.price, release?.currency);
  $: availabilityLabel = release?.edition_size == null
    ? 'Open edition'
    : Number(release.copies_available) === 0
      ? 'Sold out'
      : `${release.copies_available ?? '—'} of ${release.edition_size} copies remain`;
  $: slides = [
    {
      key: 'package', kicker: 'What you get', title: available ? 'One .nz package' : 'Package not available',
      body: !available
        ? 'There is no published .nz file attached to this release yet.'
        : packageSize > 0
          ? `${formatBytes(packageSize)} with the release materials kept together.`
          : 'One portable package keeps the release materials together.',
      items: [],
    },
    {
      key: 'music', kicker: 'Inside the package', title: 'Music & versions',
      body: 'The audio and alternate takes declared for this release.',
      items: audioItems, empty: 'No separate audio files are listed in this package.',
    },
    {
      key: 'extras', kicker: 'Inside the package', title: 'Artwork & extras',
      body: 'The other release materials included with this edition.',
      items: extraItems, empty: 'This package has no additional artwork or documents listed.',
    },
    {
      key: 'explore', kicker: 'How to explore', title: 'Move through the release',
      body: sections.length ? 'The experience includes these chapters.' : 'No separate chapters are declared for this release.',
      items: sections.map((section) => ({ label: section.label, detail: section.blurb })),
    },
    {
      key: 'acquire', kicker: 'How to acquire', title: priceLabel,
      body: `${availabilityLabel}. Check the current offer or purchase action above.`,
      action: 'See drop details',
    },
    {
      key: 'open', kicker: 'How to open', title: 'Continue in full screen',
      body: available
        ? 'The preview is a short visit. Open the full experience to keep exploring the release.'
        : 'The full experience is not available yet.',
      action: available ? 'Open full experience' : '',
    },
  ];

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

  function selectSlide(index) {
    currentSlide = (index + slides.length) % slides.length;
  }

  function stepSlide(direction) {
    selectSlide(currentSlide + direction);
  }

  function handlePreviewMessage(event) {
    if (event.source !== experienceFrame?.contentWindow) return;
    if (event.origin !== window.location.origin) return;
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

  function updateVisibleCards() {
    visibleCards = window.matchMedia('(max-width: 480px)').matches
      ? 1
      : window.matchMedia('(max-width: 900px)').matches ? 2 : 4;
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
    experienceFrame?.contentWindow?.postMessage({ type: 'noizes:preview:visibility', visible }, window.location.origin);
  }

  onMount(() => {
    const motionPreference = window.matchMedia('(prefers-reduced-motion: reduce)');
    reducedMotion = motionPreference.matches;
    updateVisibleCards();

    const observer = typeof IntersectionObserver === 'undefined'
      ? null
      : new IntersectionObserver(([entry]) => { inViewport = entry.isIntersecting; }, { threshold: 0.15 });
    if (observer && carouselElement) observer.observe(carouselElement);

    const previewObserver = typeof IntersectionObserver === 'undefined'
      ? null
      : new IntersectionObserver(([entry]) => updatePreviewVisibility(entry.isIntersecting), { threshold: 0.25 });
    if (previewObserver && available && previewStage) previewObserver.observe(previewStage);
    if (!previewObserver && available) updatePreviewVisibility(true);

    const onResize = () => updateVisibleCards();
    const onMotionChange = (event) => { reducedMotion = event.matches; };
    window.addEventListener('resize', onResize);
    window.addEventListener('message', handlePreviewMessage);
    motionPreference.addEventListener?.('change', onMotionChange);

    autoplayTimer = setInterval(() => {
      if (!paused && !focusPaused && !hoverPaused && !reducedMotion && inViewport) {
        currentSlide = (currentSlide + 1) % slides.length;
      }
    }, 5200);

    return () => {
      observer?.disconnect();
      previewObserver?.disconnect();
      window.removeEventListener('resize', onResize);
      window.removeEventListener('message', handlePreviewMessage);
      motionPreference.removeEventListener?.('change', onMotionChange);
      clearInterval(autoplayTimer);
      clearInterval(countdownTimer);
    };
  });
</script>

<section
  {id}
  aria-labelledby="drop-experience-heading"
  class="showcase"
  style="scroll-margin-top: 5.5rem;"
>
  <header class="showcase-heading">
    <div>
      <p class="t-caption mb-1.5">The release in motion</p>
      <h2 id="drop-experience-heading">Experience preview</h2>
      <p class="heading-note">A short look inside, followed by six ways to explore the release.</p>
    </div>
  </header>

  <div bind:this={previewStage} class="preview-stage">
    {#if available && previewUrl}
      {#if previewLoaded}
        <iframe
          bind:this={experienceFrame}
          src={previewUrl}
          title={`Preview ${release.title} by ${release.artist_name}`}
          allow="autoplay"
          class="experience-preview"
        ></iframe>
      {:else}
        <div class="preview-loading"><span aria-hidden="true">◐</span><p>Preview starts on entry</p></div>
      {/if}
    {:else}
      <div class="unavailable-preview">
        <span aria-hidden="true">◐</span>
        <p>Live preview unavailable</p>
      </div>
    {/if}
    <div class="preview-timer" role="timer" aria-label={countdown === null ? 'Preview' : `Preview restarts in ${countdown} seconds`} aria-live="off">
      {countdown === null ? 'Preview' : String(countdown).padStart(2, '0')}
    </div>
  </div>

  <div
    bind:this={carouselElement}
    class="carousel"
    role="region"
    aria-roledescription="carousel"
    aria-label="What you get and how to open this release"
    on:mouseenter={() => { hoverPaused = true; }}
    on:mouseleave={() => { hoverPaused = false; }}
    on:focusin={() => { focusPaused = true; }}
    on:focusout={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) focusPaused = false; }}
  >
    <div class="carousel-heading">
      <div>
        <p class="t-caption mb-1">Inside this drop</p>
        <h3>What you get · How to open</h3>
      </div>
      <div class="carousel-tools">
        <span class="slide-count">{String(currentSlide + 1).padStart(2, '0')} <span>/</span> 06</span>
        <button type="button" class="carousel-control" aria-label="Previous slide" on:click={() => stepSlide(-1)}>←</button>
        <button type="button" class="carousel-control" aria-label="Next slide" on:click={() => stepSlide(1)}>→</button>
        <button
          type="button"
          class="carousel-pause"
          aria-pressed={paused}
          on:click={() => { paused = !paused; }}
        >{paused ? 'Play' : 'Pause'}</button>
      </div>
    </div>

    <div class="carousel-viewport" aria-live="off">
      <div class="carousel-track" style="--offset: {slideOffset};">
        {#each slides as slide, index (slide.key)}
          <article
            class:active={currentSlide === index}
            class="carousel-card"
            role="group"
            aria-roledescription="slide"
            aria-label={`${slide.title}, slide ${index + 1} of 6`}
          >
            <button
              type="button"
              class="card-select"
              aria-pressed={currentSlide === index}
              on:click={() => selectSlide(index)}
            >
              <span class="card-topline">
                <span class="card-icon" aria-hidden="true">{CONTENT_ICONS[slide.items?.[0]?.key] ?? ['◈', '♫', '▣', '↗', '⬡', '◐'][index]}</span>
                <span class="card-number">0{index + 1}</span>
              </span>
              <span class="card-kicker">{slide.kicker}</span>
              <span class="card-title">{slide.title}</span>
              <span class="card-body">{slide.body}</span>
              {#if slide.items?.length}
                <span class="card-items">
                  {#each slide.items as item (item.key || item.label)}
                    <span class="card-item"><strong>{item.label}</strong><small>{item.detail}</small></span>
                  {/each}
                </span>
              {:else if slide.empty}
                <span class="card-empty">{slide.empty}</span>
              {/if}
            </button>
            {#if slide.action}
              <button
                type="button"
                class="card-action"
                on:click={() => slide.key === 'acquire' ? dispatch('details') : dispatch('open')}
              >{slide.action}<span aria-hidden="true">↗</span></button>
            {/if}
          </article>
        {/each}
      </div>
    </div>

    <div class="carousel-dots" aria-label="Choose a slide">
      {#each slides as slide, index (slide.key)}
        <button
          type="button"
          class:active={currentSlide === index}
          aria-label={`Go to slide ${index + 1}: ${slide.title}`}
          aria-current={currentSlide === index ? 'step' : undefined}
          on:click={() => selectSlide(index)}
        ></button>
      {/each}
    </div>
  </div>
</section>

<style>
  .showcase { position: relative; overflow: hidden; border: 1px solid var(--border-dim); border-radius: 1.25rem; background: var(--bg-deep, #030303); }
  .showcase-heading { display: flex; align-items: end; justify-content: space-between; gap: 1rem; padding: 1.6rem 1.75rem 1.25rem; }
  .showcase-heading h2, .carousel-heading h3 { margin: 0; color: #fff; font-size: clamp(1.35rem, 2.5vw, 1.8rem); font-weight: 850; letter-spacing: -.04em; }
  .heading-note { margin: .4rem 0 0; color: var(--ink-muted); font-size: .8rem; }
  .preview-stage { position: relative; isolation: isolate; width: 100%; aspect-ratio: 16 / 9; min-height: 20rem; overflow: hidden; background: #030303; }
  .experience-preview { display: block; width: 100%; height: 100%; min-height: 20rem; border: 0; background: #030303; }
  .unavailable-preview { position: absolute; inset: 0; display: grid; place-content: center; gap: .75rem; text-align: center; color: var(--ink-muted); font-size: .875rem; }
  .unavailable-preview span { color: var(--spectral-violet); font-size: 2rem; }
  .unavailable-preview p { margin: 0; }
  .preview-loading { position: absolute; inset: 0; display: grid; align-content: center; justify-items: center; gap: .65rem; color: var(--ink-muted); font-size: .78rem; }
  .preview-loading span { color: var(--spectral-violet); font-size: 1.6rem; }
  .preview-loading p { margin: 0; }
  .preview-timer { position: absolute; z-index: 2; top: 50%; left: 50%; min-width: 8.5rem; padding: .65rem 1rem; transform: translate(-50%, -50%); border: 1px solid rgba(222,225,230,.36); border-radius: .25rem; background: rgba(8,9,12,.82); color: #f7f6f1; text-align: center; font-size: 1rem; font-variant-numeric: tabular-nums; letter-spacing: .08em; backdrop-filter: blur(12px); pointer-events: none; }
  .carousel { padding: 1.2rem 1.25rem 1rem; border-top: 1px solid var(--border-dim); background: rgba(255,255,255,.018); }
  .carousel-heading { display: flex; align-items: center; justify-content: space-between; gap: 1rem; margin: 0 .25rem 1rem; }
  .carousel-heading h3 { font-size: 1.05rem; }
  .carousel-tools { display: flex; align-items: center; gap: .4rem; }
  .slide-count { min-width: 4rem; margin-right: .35rem; color: #fff; font: 700 .7rem ui-monospace, SFMono-Regular, Menlo, monospace; text-align: right; }
  .slide-count span { color: var(--ink-muted); }
  .carousel-control, .carousel-pause { height: 2rem; border: 1px solid var(--border-dim); border-radius: 999px; background: transparent; color: var(--ink-secondary); font: inherit; cursor: pointer; transition: border-color .18s ease, color .18s ease, background .18s ease; }
  .carousel-control { width: 2rem; font-size: .95rem; }
  .carousel-pause { padding: 0 .75rem; font-size: .68rem; font-weight: 700; }
  .carousel-control:hover, .carousel-pause:hover { border-color: rgba(123,92,240,.7); background: rgba(123,92,240,.1); color: #fff; }
  .carousel-viewport { overflow: hidden; }
  .carousel-track { display: flex; width: 150%; transform: translateX(calc(var(--offset) * -16.6666667%)); transition: transform .6s cubic-bezier(.16,1,.3,1); }
  .carousel-card { display: flex; flex-direction: column; width: 16.6666667%; min-width: 0; min-height: 12.7rem; padding: .9rem .85rem .75rem; border: 1px solid var(--border-dim); border-right: 0; background: linear-gradient(145deg, rgba(123,92,240,.8), rgba(91,72,207,.78)); color: #fff; transition: background .2s ease, box-shadow .2s ease; }
  .carousel-card:first-child { border-radius: .8rem 0 0 .8rem; }
  .carousel-card:last-child { border-right: 1px solid var(--border-dim); border-radius: 0 .8rem .8rem 0; }
  .carousel-card.active { background: linear-gradient(145deg, #755de6, #594bd0); box-shadow: inset 0 0 0 1px rgba(255,255,255,.32), 0 12px 32px rgba(74,60,190,.2); }
  .card-select { display: flex; flex: 1 1 auto; flex-direction: column; align-items: stretch; padding: 0; border: 0; background: transparent; color: inherit; text-align: left; cursor: pointer; }
  .card-select:focus-visible, .carousel-control:focus-visible, .carousel-pause:focus-visible, .carousel-dots button:focus-visible, .card-action:focus-visible { outline: 2px solid #fff; outline-offset: 2px; }
  .card-topline { display: flex; align-items: center; justify-content: space-between; margin-bottom: .45rem; }
  .card-icon { color: #fff; font-size: 1rem; }
  .card-number { color: rgba(255,255,255,.65); font: 700 .62rem ui-monospace, SFMono-Regular, Menlo, monospace; }
  .card-kicker { color: rgba(255,255,255,.7); font-size: .56rem; font-weight: 800; letter-spacing: .12em; text-transform: uppercase; }
  .card-title { display: block; margin-top: .25rem; color: #fff; font-size: .9rem; font-weight: 800; line-height: 1.18; }
  .card-body { display: block; margin-top: .4rem; color: rgba(255,255,255,.79); font-size: .68rem; line-height: 1.35; }
  .card-items { display: grid; gap: .38rem; margin-top: .55rem; }
  .card-item { display: block; min-width: 0; padding-top: .35rem; border-top: 1px solid rgba(255,255,255,.18); }
  .card-item strong, .card-item small { display: block; overflow: hidden; text-overflow: ellipsis; }
  .card-item strong { color: #fff; font-size: .67rem; }
  .card-item small { margin-top: .1rem; color: rgba(255,255,255,.7); font-size: .62rem; }
  .card-empty { display: block; margin-top: .55rem; padding-top: .4rem; border-top: 1px solid rgba(255,255,255,.18); color: rgba(255,255,255,.75); font-size: .66rem; line-height: 1.35; }
  .card-action { display: inline-flex; align-items: center; justify-content: space-between; gap: .5rem; width: 100%; margin-top: .75rem; padding: .45rem .55rem; border: 1px solid rgba(255,255,255,.28); border-radius: .5rem; background: rgba(13,11,30,.18); color: #fff; font: inherit; font-size: .66rem; font-weight: 700; text-align: left; cursor: pointer; }
  .carousel-dots { display: flex; justify-content: center; align-items: center; gap: .35rem; padding-top: .9rem; }
  .carousel-dots button { width: .38rem; height: .38rem; padding: 0; border: 0; border-radius: 999px; background: rgba(255,255,255,.26); cursor: pointer; transition: width .2s ease, background .2s ease; }
  .carousel-dots button.active { width: 1.15rem; background: #a99aff; }

  @media (max-width: 900px) {
    .carousel-track { width: 300%; }
    .carousel-card { min-height: 12rem; }
  }
  @media (max-width: 600px) {
    .showcase-heading { padding: 1.25rem 1rem 1rem; }
    .heading-note { max-width: 25rem; }
    .carousel { padding: 1rem .75rem .85rem; }
    .carousel-heading { align-items: flex-start; flex-direction: column; }
    .carousel-tools { align-self: stretch; justify-content: flex-end; }
    .carousel-track { width: 600%; }
    .carousel-card { min-height: 12.5rem; padding: 1rem; }
    .card-title { font-size: 1rem; }
    .card-body { font-size: .78rem; }
  }
  @media (prefers-reduced-motion: reduce) {
    .carousel-track, .carousel-card, .carousel-control, .carousel-pause, .carousel-dots button { transition: none; }
  }
</style>
