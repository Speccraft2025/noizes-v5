<script>
  import { afterUpdate } from 'svelte';

  export let value = '';
  export let suggestions = [];

  let draft = '';

  function parseGenres(input) {
    const seen = new Set();
    return String(input || '')
      .split(',')
      .map((genre) => genre.trim())
      .filter((genre) => {
        const key = genre.toLocaleLowerCase();
        if (!genre || seen.has(key)) return false;
        seen.add(key);
        return true;
      })
      .slice(0, 2);
  }

  $: selected = parseGenres(value);

  afterUpdate(() => {
    const normalizedValue = selected.join(', ');
    if (value !== normalizedValue) value = normalizedValue;
  });

  function addGenre() {
    const genre = draft.trim().replace(/,+$/, '').trim();
    if (!genre || selected.length >= 2) return;
    if (!selected.some((entry) => entry.toLocaleLowerCase() === genre.toLocaleLowerCase())) {
      value = [...selected, genre].join(', ');
    }
    draft = '';
  }

  function removeGenre(genre) {
    value = selected.filter((entry) => entry !== genre).join(', ');
  }

  function handleKeydown(event) {
    if (event.key === 'Enter' || event.key === ',') {
      event.preventDefault();
      addGenre();
    }
  }
</script>

<div class="genre-picker">
  {#if selected.length}
    <div class="genre-tags" aria-label="Selected genres">
      {#each selected as genre (genre)}
        <span class="genre-tag">
          {genre}
          <button type="button" aria-label={`Remove ${genre}`} on:click={() => removeGenre(genre)}>×</button>
        </span>
      {/each}
    </div>
  {/if}

  {#if selected.length < 2}
    <div class="genre-entry">
      <input
        type="text"
        bind:value={draft}
        list="studio-genre-suggestions"
        placeholder={selected.length ? 'Add one more genre' : 'Choose or type a genre'}
        autocomplete="off"
        aria-describedby="studio-genre-hint"
        on:keydown={handleKeydown}
      />
      <button type="button" class="genre-add" disabled={!draft.trim()} on:click={addGenre}>Add</button>
    </div>
  {:else}
    <p class="genre-limit" role="status">Two genres selected. Remove one to change them.</p>
  {/if}

  <datalist id="studio-genre-suggestions">
    {#each suggestions as genre}<option value={genre}></option>{/each}
  </datalist>
  {#if selected.length < 2}
    <p class="genre-hint" id="studio-genre-hint">Choose from the suggestions or type your own. {selected.length}/2 selected.</p>
  {/if}
</div>

<style>
  .genre-picker { display: flex; flex-direction: column; gap: 8px; }
  .genre-tags { display: flex; flex-wrap: wrap; gap: 6px; }
  .genre-tag { display: inline-flex; align-items: center; gap: 7px; padding: 5px 9px 5px 11px; border: 1px solid rgba(123,92,240,.38); border-radius: 999px; color: #f5f1ff; background: rgba(123,92,240,.12); font-size: .78rem; font-weight: 650; }
  .genre-tag button { display: grid; place-items: center; width: 17px; height: 17px; padding: 0; border: 0; border-radius: 50%; color: #e0d7ff; background: transparent; font: inherit; font-size: 1rem; cursor: pointer; }
  .genre-tag button:hover, .genre-tag button:focus-visible { color: #fff; background: rgba(255,255,255,.12); }
  .genre-entry { display: flex; gap: 8px; }
  .genre-entry input { min-width: 0; flex: 1; padding: 12px 14px; border: 1px solid var(--border-dim); border-radius: 10px; outline: none; color: #fff; background: rgba(255,255,255,.04); font: inherit; font-size: .95rem; }
  .genre-entry input:focus { border-color: var(--spectral-violet); box-shadow: 0 0 0 3px rgba(123,92,240,.12); }
  .genre-entry input::placeholder { color: var(--ink-muted); opacity: .85; }
  .genre-add { padding: 0 15px; border: 1px solid rgba(123,92,240,.45); border-radius: 10px; color: #fff; background: rgba(123,92,240,.2); font: inherit; font-size: .82rem; font-weight: 700; cursor: pointer; }
  .genre-add:hover:not(:disabled) { background: rgba(123,92,240,.32); }
  .genre-add:disabled { opacity: .45; cursor: not-allowed; }
  .genre-hint, .genre-limit { margin: 0; color: var(--ink-secondary); font-size: .73rem; line-height: 1.4; }
  .genre-limit { color: #d9cfff; }
</style>
