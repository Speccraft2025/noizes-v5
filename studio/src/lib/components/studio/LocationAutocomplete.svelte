<script>
  import { createEventDispatcher, onDestroy } from 'svelte';

  export let value = '';
  export let id = '';

  const dispatch = createEventDispatcher();

  let query = value;
  let results = [];
  let open = false;
  let loading = false;
  let activeIndex = -1;
  let focused = false;
  let status = '';
  let requestTimer;
  let controller;

  $: if (!focused && query !== value) query = value;

  function placeLabel(properties = {}) {
    const parts = [properties.name, properties.city, properties.state, properties.country]
      .filter(Boolean)
      .filter((part, index, list) => list.findIndex((candidate) => candidate.toLocaleLowerCase() === part.toLocaleLowerCase()) === index);
    return parts.join(', ');
  }

  async function searchPlaces(text) {
    controller?.abort();
    controller = new AbortController();
    loading = true;
    status = 'Searching real places…';
    const params = new URLSearchParams({ q: text, limit: '6' });
    if (typeof navigator !== 'undefined' && navigator.language) params.set('lang', navigator.language.split('-')[0]);
    try {
      const response = await fetch(`https://photon.komoot.io/api/?${params}`, { signal: controller.signal });
      if (!response.ok) throw new Error(`Location search failed (${response.status}).`);
      const data = await response.json();
      if (query.trim() !== text) return;
      results = (data.features || [])
        .map((feature) => ({
          label: placeLabel(feature.properties),
          type: feature.properties?.osm_value || feature.properties?.type || 'Place',
          id: feature.properties?.osm_id,
        }))
        .filter((place) => place.label)
        .slice(0, 6);
      activeIndex = -1;
      status = results.length ? `${results.length} places found.` : 'No matching places found. You can keep the location you typed.';
    } catch (error) {
      if (error?.name === 'AbortError') return;
      results = [];
      status = 'Place search is unavailable. You can keep the location you typed.';
    } finally {
      if (query.trim() === text) loading = false;
    }
  }

  function handleInput(event) {
    query = event.currentTarget.value;
    value = query;
    dispatch('input', query);
    open = true;
    status = '';
    results = [];
    clearTimeout(requestTimer);
    controller?.abort();
    if (query.trim().length < 3) {
      loading = false;
      status = 'Enter at least 3 characters to search places.';
      return;
    }
    requestTimer = setTimeout(() => searchPlaces(query.trim()), 450);
  }

  function selectPlace(place) {
    query = place.label;
    value = place.label;
    dispatch('input', value);
    dispatch('change', value);
    open = false;
    results = [];
    status = `${place.label} selected.`;
  }

  function handleKeydown(event) {
    if (!open) return;
    if (event.key === 'ArrowDown' && results.length) {
      event.preventDefault();
      activeIndex = (activeIndex + 1) % results.length;
    } else if (event.key === 'ArrowUp' && results.length) {
      event.preventDefault();
      activeIndex = activeIndex <= 0 ? results.length - 1 : activeIndex - 1;
    } else if (event.key === 'Enter' && activeIndex >= 0) {
      event.preventDefault();
      selectPlace(results[activeIndex]);
    } else if (event.key === 'Escape') {
      open = false;
      activeIndex = -1;
    }
  }

  function closeList() {
    window.setTimeout(() => {
      focused = false;
      open = false;
      activeIndex = -1;
    }, 120);
  }

  onDestroy(() => {
    clearTimeout(requestTimer);
    controller?.abort();
  });
</script>

<div class="location-picker">
  <div class="location-input-wrap">
    <input
      type="text"
      id={id || undefined}
      role="combobox"
      value={query}
      placeholder="Search a city, region, or country"
      autocomplete="off"
      aria-autocomplete="list"
      aria-controls="studio-location-results"
      aria-expanded={open && results.length > 0}
      aria-activedescendant={activeIndex >= 0 ? 'location-option-' + activeIndex : undefined}
      aria-describedby="studio-location-attribution studio-location-status"
      on:focus={() => { focused = true; if (results.length) open = true; }}
      on:input={handleInput}
      on:keydown={handleKeydown}
      on:blur={closeList}
    />
    {#if loading}<span class="location-spinner" aria-hidden="true"></span>{/if}
    {#if open && results.length}
      <div class="location-results" id="studio-location-results" role="listbox" aria-label="Matching places">
        {#each results as place, index (`${place.label}-${place.id || index}`)}
          <button
            type="button"
            class="location-result"
            class:location-result-active={index === activeIndex}
            id={'location-option-' + index}
            role="option"
            aria-selected={index === activeIndex}
            on:mousedown|preventDefault
            on:click={() => selectPlace(place)}
          >
            <span class="location-result-name">{place.label}</span>
            <span class="location-result-type">{place.type}</span>
          </button>
        {/each}
      </div>
    {/if}
  </div>
  <p class="location-attribution" id="studio-location-attribution">Searches go to <a href="https://github.com/komoot/photon" target="_blank" rel="noreferrer">Photon</a>. Place data © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap contributors</a>.</p>
  <p class="location-status" id="studio-location-status" role="status" aria-live="polite">{status}</p>
</div>

<style>
  .location-picker { display: flex; flex-direction: column; gap: 5px; }
  .location-input-wrap { position: relative; }
  .location-input-wrap input { width: 100%; min-width: 0; padding: 12px 40px 12px 14px; border: 1px solid var(--border-dim); border-radius: 10px; outline: none; color: #fff; background: rgba(255,255,255,.04); font: inherit; font-size: .95rem; }
  .location-input-wrap input:focus { border-color: var(--spectral-violet); box-shadow: 0 0 0 3px rgba(123,92,240,.12); }
  .location-input-wrap input::placeholder { color: var(--ink-muted); opacity: .85; }
  .location-spinner { position: absolute; top: 50%; right: 14px; width: 14px; height: 14px; margin-top: -7px; border: 2px solid rgba(255,255,255,.2); border-top-color: #c8b9ff; border-radius: 50%; animation: spin .7s linear infinite; }
  .location-results { position: absolute; z-index: 30; top: calc(100% + 6px); left: 0; right: 0; overflow: hidden; padding: 5px; border: 1px solid var(--border-hover); border-radius: 12px; background: #17151f; box-shadow: 0 16px 36px rgba(0,0,0,.45); }
  .location-result { display: flex; justify-content: space-between; align-items: center; gap: 12px; width: 100%; padding: 10px; border: 0; border-radius: 8px; color: #fff; background: transparent; text-align: left; cursor: pointer; }
  .location-result:hover, .location-result-active { background: rgba(123,92,240,.16); }
  .location-result-name { overflow: hidden; color: #f5f1ff; font-size: .82rem; text-overflow: ellipsis; white-space: nowrap; }
  .location-result-type { flex: 0 0 auto; color: #c8b9ff; font-size: .66rem; text-transform: capitalize; }
  .location-attribution, .location-status { margin: 0; color: var(--ink-secondary); font-size: .68rem; line-height: 1.4; }
  .location-attribution a { color: #d6caff; text-underline-offset: 2px; }
  .location-status:empty { display: none; }
  @keyframes spin { to { transform: rotate(360deg); } }
  @media (prefers-reduced-motion: reduce) { .location-spinner { animation-duration: 2s; } }
</style>
