<script>
  // Only fields that actually hold a value are rendered. A specification sheet
  // full of em dashes reads as an incomplete record; an absent row reads as a
  // field that does not apply.
  export let release;
  export let packageRecord = null;

  function bytes(value) {
    const size = Number(value) || 0;
    if (size <= 0) return '';
    const units = ['B', 'KB', 'MB', 'GB'];
    let index = 0;
    let out = size;
    while (out >= 1024 && index < units.length - 1) { out /= 1024; index += 1; }
    return `${out >= 10 || index === 0 ? Math.round(out) : out.toFixed(1)} ${units[index]}`;
  }

  function minutes(ms) {
    const total = Math.round((Number(ms) || 0) / 60000);
    return total ? `${total} min` : '';
  }

  $: rows = [
    ['Release', release.title],
    ['Artist', release.artist_name],
    ['Type', String(release.release_type || '').replaceAll('_', ' ')],
    ['Released', release.release_date || release.year],
    ['Label', release.label],
    ['Catalogue number', release.catalogue_number],
    ['UPC / EAN', release.upc],
    ['Edition', release.edition_name || release.edition_type],
    ['Edition size', release.edition_size ? `${release.edition_size} copies` : 'Open edition'],
    ['Claimed', release.acquired_count ? `${release.acquired_count}` : null],
    ['Available', release.copies_available == null ? 'Unlimited' : `${release.copies_available}`],
    ['Tracks', release.track_count || null],
    ['Discs', release.disc_count > 1 ? release.disc_count : null],
    ['Duration', minutes(release.total_duration_ms)],
    ['Package size', bytes(packageRecord?.file_size || release.package_size)],
    ['Package version', packageRecord?.version ? `v${packageRecord.version}` : null],
    ['Format', '.nz'],
    ['Transferable', release.transferable ? 'Yes' : 'No'],
    ['Resale', release.resale_enabled ? 'Permitted' : 'Not permitted'],
    ['Territory', release.territory],
    ['Rights', release.rights_summary],
    ['Noizes release ID', release.id],
  ].filter(([, value]) => value !== null && value !== undefined && value !== '');
</script>

<section aria-labelledby="drop-record-heading">
  <details class="glass rounded-2xl overflow-hidden">
    <summary class="record-summary">
      <span>
        <span class="t-caption block mb-1.5">The record</span>
        <span id="drop-record-heading" class="text-2xl font-black text-white tracking-tight">Release information</span>
      </span>
      <span class="record-toggle" aria-hidden="true"></span>
    </summary>

    <dl class="record-list divide-y" style="border-color: var(--border-dim);">
      {#each rows as [label, value] (label)}
        <div class="flex items-start gap-4 px-5 py-3" style="border-color: var(--border-dim);">
          <dt class="text-xs font-semibold uppercase tracking-wider w-44 shrink-0" style="color: var(--ink-muted);">{label}</dt>
          <dd class="text-sm text-white min-w-0 break-words">{value}</dd>
        </div>
      {/each}
    </dl>
  </details>
</section>

<style>
  /* Tailwind's divide-y needs a border colour that matches the glass edge. */
  .record-summary { display: flex; align-items: center; justify-content: space-between; gap: 1rem; padding: 1.25rem 1.5rem; cursor: pointer; list-style: none; }
  .record-summary::-webkit-details-marker { display: none; }
  .record-summary:focus-visible { outline: 2px solid var(--spectral-violet); outline-offset: -3px; border-radius: 1rem; }
  .record-toggle { position: relative; width: 2rem; height: 2rem; flex: 0 0 auto; border: 1px solid var(--border-dim); border-radius: 999px; }
  .record-toggle::before, .record-toggle::after { content: ''; position: absolute; top: 50%; left: 50%; width: .7rem; height: 1px; background: #fff; transform: translate(-50%, -50%); transition: transform .2s ease; }
  .record-toggle::after { transform: translate(-50%, -50%) rotate(90deg); }
  details[open] .record-toggle::after { transform: translate(-50%, -50%) rotate(0); }
  .record-list { margin: 0 1.5rem 1.5rem; border: 1px solid var(--border-dim); border-radius: .875rem; overflow: hidden; }
  .record-list > div + div { border-top-width: 1px; }
  @media (max-width: 480px) {
    .record-summary { padding: 1rem; }
    .record-list { margin: 0 .75rem .75rem; }
    .record-list > div { flex-direction: column; gap: .35rem; padding: .75rem .875rem; }
    .record-list dt { width: auto; }
  }
</style>
