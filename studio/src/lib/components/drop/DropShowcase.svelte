<script>
  import { createEventDispatcher, onMount } from 'svelte';
  import { embeddedExperiencePath } from '#lib/domain/experience-preview.js';

  export let release;
  export let contents = [];
  export let sections = [];
  export let packageSize = 0;
  export let available = true;

  const dispatch = createEventDispatcher();
  const GLYPHS = {
    opening: '◐', tracklist: '≡', lyrics: '¶', story: '❞', gallery: '▦',
    notes: '✎', video: '▶', play: '◇', guide: '➔', credits: '★',
  };
  const CONTENT_ICONS = {
    audio: '♫', versions: '⟐', stems: '◫', artwork: '▣',
    video: '▶', notes: '✎', lyrics: '¶', metadata: '◈', authenticity: '⊕',
  };
  const SLIDES = [
    { key: 'preview', label: 'Experience preview' },
    { key: 'music', label: 'Music & versions' },
    { key: 'artwork', label: 'Artwork & extras' },
    { key: 'sections', label: 'Explore the release' },
    { key: 'acquire', label: 'How to acquire' },
    { key: 'open', label: 'How to open' },
  ];

  let current = 0;
  let paused = false;
  let hovered = false;
  let focused = false;
  let reducedMotion = false;
  let showcaseEl;

  $: previewUrl = embeddedExperiencePath(release);
  $: musicContents = contents.filter((item) => ['audio', 'versions', 'stems'].includes(item.key));
  $: extraContents = contents.filter((item) => !['audio', 'versions', 'stems'].includes(item.key));
  $: isLimited = release.edition_size != null;
  $: isSoldOut = isLimited && Number(release.copies_available) === 0;
  $: availabilityLabel = release.status === 'withdrawn'
    ? 'Withdrawn — archive record'
    : !isLimited
      ? 'Open edition'
      : isSoldOut
        ? 'Sold out'
        : `${release.copies_available ?? release.edition_size} of ${release.edition_size} remain`;
  $: priceLabel = formatPrice(release.price, release.currency);
  $: isPlaying = !paused && !hovered && !focused && !reducedMotion;

  function formatBytes(bytes) {
    const value = Number(bytes) || 0;
    if (value <= 0) return '';
    const units = ['B', 'KB', 'MB', 'GB'];
    let index = 0;
    let size = value;
    while (size >= 1024 && index < units.length - 1) { size /= 1024; index += 1; }
    return `${size >= 10 || index === 0 ? Math.round(size) : size.toFixed(1)} ${units[index]}`;
  }

  function formatPrice(price, currency) {
    const value = Number(price) || 0;
    if (value === 0) return 'Free';
    if (currency === 'KES') return `KES ${value.toLocaleString()}`;
    if (currency === 'USD') return `$${value.toLocaleString()}`;
    if (currency === 'EUR') return `€${value.toLocaleString()}`;
    return `${currency || ''} ${value.toLocaleString()}`.trim();
  }

  function goTo(index) {
    current = (index + SLIDES.length) % SLIDES.length;
  }

  function previous() { goTo(current - 1); }
  function next() { goTo(current + 1); }
  function handleFocusOut(event) {
    if (!showcaseEl?.contains(event.relatedTarget)) focused = false;
  }
  function handleKeydown(event) {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    if (event.key === 'ArrowLeft') { event.preventDefault(); previous(); }
    if (event.key === 'ArrowRight') { event.preventDefault(); next(); }
  }

  onMount(() => {
    const handleMouseEnter = () => { hovered = true; };
    const handleMouseLeave = () => { hovered = false; };
    const handleFocusIn = () => { focused = true; };
    const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    reducedMotion = motionQuery.matches;
    const updateMotionPreference = (event) => { reducedMotion = event.matches; };
    showcaseEl.addEventListener('mouseenter', handleMouseEnter);
    showcaseEl.addEventListener('mouseleave', handleMouseLeave);
    showcaseEl.addEventListener('focusin', handleFocusIn);
    showcaseEl.addEventListener('focusout', handleFocusOut);
    showcaseEl.addEventListener('keydown', handleKeydown);
    motionQuery.addEventListener?.('change', updateMotionPreference);
    const timer = window.setInterval(() => {
      if (isPlaying) next();
    }, 8000);

    return () => {
      window.clearInterval(timer);
      showcaseEl.removeEventListener('mouseenter', handleMouseEnter);
      showcaseEl.removeEventListener('mouseleave', handleMouseLeave);
      showcaseEl.removeEventListener('focusin', handleFocusIn);
      showcaseEl.removeEventListener('focusout', handleFocusOut);
      showcaseEl.removeEventListener('keydown', handleKeydown);
      motionQuery.removeEventListener?.('change', updateMotionPreference);
    };
  });
</script>

<section
  bind:this={showcaseEl}
  aria-label="Release showcase"
  aria-roledescription="carousel"
  class="showcase"
>
  <header class="showcase-heading">
    <div>
      <p class="eyebrow">The release in motion</p>
      <h2>Experience preview</h2>
      <p class="intro">A short look inside, followed by five quick guides to the release.</p>
    </div>
  </header>

  <div class="viewport">
    <div class="track" style="--slide: {current};">
      <article class="slide preview-slide" role="group" aria-roledescription="slide" aria-label="1 of 6: Experience preview" aria-hidden={current !== 0} inert={current !== 0}>
        {#if available && previewUrl}
          <iframe
            src={current === 0 ? previewUrl : 'about:blank'}
            title={`Preview ${release.title} by ${release.artist_name}`}
            allow="autoplay"
            loading="lazy"
            class="experience-preview"
          ></iframe>
        {:else}
          <div class="unavailable-preview">
            <span aria-hidden="true">◐</span>
            <p>Live preview unavailable</p>
          </div>
        {/if}
      </article>

      <article class="slide info-slide" role="group" aria-roledescription="slide" aria-label="2 of 6: Music and versions" aria-hidden={current !== 1} inert={current !== 1}>
        <div class="slide-copy">
          <span class="eyebrow">Inside the package</span>
          <h3>Music &amp; versions</h3>
          <p>Audio included with this release.</p>
        </div>
        {#if musicContents.length}
          <dl class="detail-list">
            {#each musicContents as item (item.key)}
              <div class="detail-row">
                <dt><span aria-hidden="true">{CONTENT_ICONS[item.key] ?? '·'}</span>{item.label}</dt>
                <dd>{item.detail}</dd>
              </div>
            {/each}
          </dl>
        {:else}
          <p class="empty-slide">No audio files or alternate versions are listed in this package.</p>
        {/if}
        {#if packageSize}<p class="package-size">Package size: {formatBytes(packageSize)} · one .nz file</p>{/if}
      </article>

      <article class="slide info-slide" role="group" aria-roledescription="slide" aria-label="3 of 6: Artwork and extras" aria-hidden={current !== 2} inert={current !== 2}>
        <div class="slide-copy">
          <span class="eyebrow">Inside the package</span>
          <h3>Artwork &amp; extras</h3>
          <p>Visuals, documents, and release records included in the .nz.</p>
        </div>
        {#if extraContents.length}
          <dl class="detail-list">
            {#each extraContents as item (item.key)}
              <div class="detail-row">
                <dt><span aria-hidden="true">{CONTENT_ICONS[item.key] ?? '·'}</span>{item.label}</dt>
                <dd>{item.detail}</dd>
              </div>
            {/each}
          </dl>
        {:else}
          <p class="empty-slide">No artwork or additional materials are listed in this package.</p>
        {/if}
      </article>

      <article class="slide info-slide" role="group" aria-roledescription="slide" aria-label="4 of 6: Explore the release" aria-hidden={current !== 3} inert={current !== 3}>
        <div class="slide-copy">
          <span class="eyebrow">How to explore</span>
          <h3>Move through the release</h3>
          <p>Open a chapter from the experience preview.</p>
        </div>
        {#if sections.length}
          <div class="section-list">
            {#each sections as section (section.key)}
              <button
                type="button"
                class="section-row"
                disabled={!available}
                on:click={() => dispatch('open', section.anchor)}
              >
                <span class="section-glyph" aria-hidden="true">{GLYPHS[section.key] ?? '·'}</span>
                <span class="section-text">
                  <span class="section-label">{section.label}</span>
                  <span class="section-blurb">{section.blurb}</span>
                </span>
                {#if section.count}<span class="section-count">{section.count}</span>{/if}
              </button>
            {/each}
          </div>
        {:else}
          <p class="empty-slide">This release does not include additional experience chapters.</p>
        {/if}
      </article>

      <article class="slide info-slide acquire-slide" role="group" aria-roledescription="slide" aria-label="5 of 6: How to acquire" aria-hidden={current !== 4} inert={current !== 4}>
        <div class="slide-copy">
          <span class="eyebrow">How to acquire</span>
          <h3>Make this release yours</h3>
          <p>The current price and edition status.</p>
        </div>
        <div class="acquire-card">
          <span class="price-label">Price</span>
          <strong class="price">{priceLabel}</strong>
          <span class:unavailable={isSoldOut || release.status === 'withdrawn'} class="availability">{availabilityLabel}</span>
          {#if isLimited && Number(release.acquired_count)}
            <span class="claimed">{release.acquired_count} claimed</span>
          {/if}
          <a class="slide-link" href="#drop-purchase-options">See purchase options <span aria-hidden="true">↗</span></a>
        </div>
      </article>

      <article class="slide info-slide open-slide" role="group" aria-roledescription="slide" aria-label="6 of 6: How to open" aria-hidden={current !== 5} inert={current !== 5}>
        <div class="slide-copy">
          <span class="eyebrow">After you download</span>
          <h3>Keep the release with you</h3>
          <p>The .nz package is made to stay yours.</p>
        </div>
        <ol class="open-steps">
          <li><span>01</span><p>Download the .nz package after you acquire it.</p></li>
          <li><span>02</span><p>Open it in the Noizes Viewer.</p></li>
          <li><span>03</span><p>Play it offline without an account.</p></li>
        </ol>
        <a class="slide-link viewer-link" href="/open">Open Noizes Viewer <span aria-hidden="true">↗</span></a>
      </article>
    </div>
  </div>

  <div class="showcase-controls">
    <div class="current-slide" aria-live={isPlaying ? 'off' : 'polite'} aria-atomic="true">
      <span>{String(current + 1).padStart(2, '0')}</span>
      <span class="counter-divider">/</span>
      <span>{String(SLIDES.length).padStart(2, '0')}</span>
    </div>
    <div class="control-buttons">
      <button class="icon-button" type="button" aria-label="Previous slide" on:click={previous}>←</button>
      <button class="icon-button" type="button" aria-label="Next slide" on:click={next}>→</button>
      {#if !reducedMotion}
        <button class="pause-button" type="button" on:click={() => paused = !paused} aria-pressed={paused}>
          {paused ? 'Play' : 'Pause'}
        </button>
      {/if}
    </div>
    <div class="pagination" aria-label="Choose a slide">
      {#each SLIDES as slide, i (slide.key)}
        <button
          type="button"
          class:active={current === i}
          aria-label={`Go to ${slide.label}`}
          aria-current={current === i ? 'true' : undefined}
          on:click={() => goTo(i)}
        ></button>
      {/each}
    </div>
  </div>
</section>

<style>
  .showcase { overflow: hidden; border: 1px solid var(--border-dim); border-radius: 1.25rem; background: #050505; }
  .showcase-heading { display: flex; justify-content: space-between; align-items: flex-end; padding: clamp(1.25rem, 3vw, 2rem); }
  .eyebrow { display: block; margin: 0 0 .55rem; color: #a994ff; font-size: .6875rem; font-weight: 700; letter-spacing: .14em; text-transform: uppercase; }
  .showcase-heading h2 { margin: 0; color: #fff; font-size: clamp(1.5rem, 3vw, 2rem); font-weight: 850; letter-spacing: -.045em; }
  .intro { margin: .5rem 0 0; color: var(--ink-muted); font-size: .875rem; }
  .viewport { overflow: hidden; border-top: 1px solid var(--border-dim); border-bottom: 1px solid var(--border-dim); }
  .track { display: flex; width: 600%; min-height: 34rem; align-items: stretch; transform: translateX(calc(var(--slide) * -16.666667%)); transition: transform .6s cubic-bezier(.2,.75,.25,1); }
  .slide { box-sizing: border-box; position: relative; display: flex; flex: 0 0 16.666667%; flex-direction: column; min-width: 0; min-height: 34rem; padding: clamp(1.25rem, 4vw, 3rem); }
  .preview-slide { padding: 0; background: #030303; }
  .experience-preview { position: absolute; inset: 0; display: block; width: 100%; height: 100%; border: 0; background: #030303; }
  .unavailable-preview { display: grid; flex: 1; align-content: center; justify-items: center; gap: .75rem; color: var(--ink-muted); text-align: center; }
  .unavailable-preview span { color: #a994ff; font-size: 2.5rem; }
  .unavailable-preview p { margin: 0; font-size: .875rem; }
  .info-slide { background: linear-gradient(130deg, #654ee2, #4933a5 68%, #382779); color: #fff; }
  .slide-copy { margin-bottom: clamp(1.25rem, 3vw, 2rem); }
  .slide-copy .eyebrow { color: rgba(255,255,255,.72); }
  .slide-copy h3 { margin: 0; color: #fff; font-size: clamp(1.75rem, 4vw, 2.75rem); font-weight: 850; letter-spacing: -.05em; line-height: 1.08; }
  .slide-copy p { margin: .55rem 0 0; color: rgba(255,255,255,.78); font-size: .9375rem; }
  .detail-list { width: min(100%, 55rem); margin: 0; padding: 0; border-top: 1px solid rgba(255,255,255,.28); }
  .detail-row { display: grid; grid-template-columns: minmax(9rem, .65fr) minmax(0, 1fr); gap: 1rem; padding: .85rem .25rem; border-bottom: 1px solid rgba(255,255,255,.22); }
  .detail-row dt { color: #fff; font-size: .9375rem; font-weight: 750; }
  .detail-row dt span { display: inline-block; width: 1.65rem; color: rgba(255,255,255,.82); }
  .detail-row dd { margin: 0; color: rgba(255,255,255,.78); font-size: .875rem; line-height: 1.45; }
  .package-size { margin: auto 0 0; padding-top: 1.5rem; color: rgba(255,255,255,.7); font-size: .75rem; }
  .empty-slide { display: grid; flex: 1; place-items: center; margin: 0; color: rgba(255,255,255,.8); font-size: 1rem; text-align: center; }
  .section-list { width: min(100%, 58rem); border-top: 1px solid rgba(255,255,255,.28); }
  .section-row { display: flex; width: 100%; align-items: center; gap: .9rem; padding: .7rem .35rem; border: 0; border-bottom: 1px solid rgba(255,255,255,.22); background: transparent; color: #fff; text-align: left; cursor: pointer; }
  .section-row:hover:not(:disabled), .section-row:focus-visible { background: rgba(255,255,255,.09); }
  .section-row:disabled { opacity: .55; cursor: not-allowed; }
  .section-glyph { width: 1.7rem; flex: 0 0 1.7rem; color: rgba(255,255,255,.8); font-size: 1.05rem; }
  .section-text { display: block; flex: 1; min-width: 0; }
  .section-label { display: block; font-size: .875rem; font-weight: 750; }
  .section-blurb { display: block; margin-top: .15rem; color: rgba(255,255,255,.72); font-size: .75rem; }
  .section-count { color: rgba(255,255,255,.72); font-size: .75rem; }
  .acquire-slide, .open-slide { justify-content: center; }
  .acquire-card { display: grid; width: min(100%, 40rem); gap: .6rem; padding: clamp(1.25rem, 3vw, 2rem); border: 1px solid rgba(255,255,255,.3); background: rgba(20,12,62,.24); }
  .price-label { color: rgba(255,255,255,.72); font-size: .75rem; font-weight: 700; letter-spacing: .12em; text-transform: uppercase; }
  .price { color: white; font-size: clamp(2.5rem, 7vw, 4.5rem); font-weight: 850; letter-spacing: -.06em; line-height: 1; }
  .availability { color: #fff; font-size: 1rem; font-weight: 700; }
  .availability.unavailable { color: #ffd2dd; }
  .claimed { color: rgba(255,255,255,.72); font-size: .8125rem; }
  .slide-link { display: inline-flex; width: fit-content; align-items: center; justify-content: space-between; gap: 2rem; margin-top: .65rem; padding: .7rem .9rem; border: 1px solid rgba(255,255,255,.42); color: #fff; font-size: .8125rem; font-weight: 750; text-decoration: none; }
  .slide-link:hover, .slide-link:focus-visible { background: rgba(255,255,255,.12); }
  .open-steps { display: grid; width: min(100%, 50rem); gap: 0; margin: 0; padding: 0; list-style: none; border-top: 1px solid rgba(255,255,255,.28); }
  .open-steps li { display: flex; align-items: flex-start; gap: 1.1rem; padding: 1rem .25rem; border-bottom: 1px solid rgba(255,255,255,.22); }
  .open-steps li > span { color: rgba(255,255,255,.7); font-size: .75rem; font-variant-numeric: tabular-nums; }
  .open-steps p { margin: 0; color: #fff; font-size: .95rem; }
  .viewer-link { margin-top: 1.25rem; }
  .showcase-controls { display: grid; grid-template-columns: 1fr auto 1fr; align-items: center; gap: 1rem; padding: .85rem clamp(1rem, 2.5vw, 1.5rem); background: rgba(255,255,255,.025); }
  .current-slide { display: flex; align-items: baseline; gap: .35rem; color: #fff; font-size: .75rem; font-variant-numeric: tabular-nums; font-weight: 750; }
  .counter-divider { color: var(--ink-muted); }
  .control-buttons { display: flex; align-items: center; gap: .5rem; }
  .icon-button, .pause-button { min-height: 2.25rem; border: 1px solid var(--border-dim); border-radius: 999px; background: transparent; color: #fff; cursor: pointer; }
  .icon-button { width: 2.25rem; font-size: 1rem; }
  .pause-button { min-width: 4rem; padding: 0 .8rem; color: var(--ink-secondary); font: inherit; font-size: .75rem; font-weight: 700; }
  .icon-button:hover, .pause-button:hover { border-color: rgba(169,148,255,.7); background: rgba(123,92,240,.12); }
  .pagination { display: flex; justify-content: flex-end; gap: .35rem; }
  .pagination button { width: .45rem; height: .45rem; padding: 0; border: 0; border-radius: 99px; background: rgba(255,255,255,.3); cursor: pointer; transition: width .2s ease, background .2s ease; }
  .pagination button.active { width: 1.1rem; background: #a994ff; }
  button:focus-visible, a:focus-visible { outline: 2px solid #c0b1ff; outline-offset: 3px; }
  @media (max-width: 640px) {
    .track, .slide { min-height: 36rem; }
    .detail-row { grid-template-columns: 1fr; gap: .25rem; }
    .showcase-controls { grid-template-columns: auto 1fr auto; gap: .55rem; }
    .control-buttons { justify-content: center; gap: .3rem; }
    .pagination { gap: .25rem; }
    .pagination button { width: .35rem; height: .35rem; }
    .pagination button.active { width: .85rem; }
  }
  @media (prefers-reduced-motion: reduce) {
    .track, .pagination button { transition: none; }
  }
</style>
