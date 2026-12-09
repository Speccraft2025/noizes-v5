<script>
  import { enhance } from '$app/forms';
  export let data;
  export let form;

  $: ({ releases = [], query = '', view = 'all', page = 1, pages = 1, total = 0, loadError = null } = data);
  let confirmRemove = null;

  function pageHref(nextPage) {
    const params = new URLSearchParams();
    if (query) params.set('q', query);
    if (view !== 'all') params.set('view', view);
    params.set('page', String(nextPage));
    return `/admin/exchange?${params}`;
  }

  function statusLabel(release) {
    if (release.status === 'withdrawn') return 'Removed';
    if (release.status === 'archived') return 'Archived';
    if (release.visibility === 'unlisted') return 'Unlisted';
    return 'On Exchange';
  }
</script>

<div class="max-w-6xl mx-auto px-6 py-8">
  <div class="mb-7 flex items-end justify-between flex-wrap gap-4">
    <div>
      <p class="t-caption mb-2">Admin</p>
      <h1 class="text-3xl font-black text-white">Exchange packages</h1>
      <p class="text-sm mt-1" style="color: var(--ink-muted);">Edit listing details or remove an item from the Exchange shelf.</p>
    </div>
    <a href="/exchange" class="btn-ghost py-2 px-4 text-xs rounded-full">View Exchange ↗</a>
  </div>

  {#if form?.error}
    <div class="rounded-xl px-5 py-3 mb-5 text-sm" role="alert" style="background: rgba(248,113,113,0.1); color: #f87171; border: 1px solid rgba(248,113,113,0.2);">
      {form.error}
    </div>
  {:else if form?.saved}
    <div class="rounded-xl px-5 py-3 mb-5 text-sm" role="status" style="background: rgba(74,222,128,0.08); color: #86efac; border: 1px solid rgba(74,222,128,0.18);">
      Package details saved.
    </div>
  {:else if form?.removed}
    <div class="rounded-xl px-5 py-3 mb-5 text-sm" role="status" style="background: rgba(74,222,128,0.08); color: #86efac; border: 1px solid rgba(74,222,128,0.18);">
      Package removed from Exchange. Existing collector copies and history are preserved.
    </div>
  {:else if form?.restored}
    <div class="rounded-xl px-5 py-3 mb-5 text-sm" role="status" style="background: rgba(74,222,128,0.08); color: #86efac; border: 1px solid rgba(74,222,128,0.18);">
      Package restored to the public Exchange shelf.
    </div>
  {/if}

  {#if loadError}
    <div class="glass rounded-2xl p-6 text-sm" role="alert" style="color: #f87171;">{loadError}</div>
  {:else}
    <form method="GET" class="glass rounded-2xl p-4 mb-5 flex flex-wrap items-center gap-3">
      <input name="q" value={query} type="search" placeholder="Search title or artist…" aria-label="Search title or artist"
        class="input-dark rounded-full flex-1 min-w-48" style="padding-left: 16px; padding-right: 16px;" />
      <select name="view" class="input-dark rounded-full" aria-label="Filter packages">
        <option value="all" selected={view === 'all'}>All packages</option>
        <option value="exchange" selected={view === 'exchange'}>On Exchange</option>
      </select>
      <button type="submit" class="btn-ghost rounded-full px-4 py-2 text-xs">Search</button>
      {#if query || view !== 'all'}<a href="/admin/exchange" class="text-xs px-2" style="color: var(--ink-muted);">Clear</a>{/if}
      <span class="text-xs ml-auto" style="color: var(--ink-muted);">{total} package{total === 1 ? '' : 's'}</span>
    </form>

    <div class="space-y-3">
      {#each releases as release (release.id)}
        <article class="glass rounded-2xl overflow-hidden">
          <div class="p-4 md:p-5 flex flex-col md:flex-row md:items-center gap-4">
            {#if release.cover_url}
              <img src={release.cover_url} alt="" class="w-16 h-16 rounded-xl object-cover shrink-0" />
            {:else}
              <div class="w-16 h-16 rounded-xl grid place-items-center shrink-0" style="background: rgba(255,255,255,0.04); color: var(--ink-muted);">⬡</div>
            {/if}
            <div class="min-w-0 flex-1">
              <div class="flex flex-wrap items-center gap-2 mb-1">
                <h2 class="text-base font-bold text-white truncate">{release.title}</h2>
                <span class="text-[10px] uppercase tracking-wider px-2 py-0.5 rounded-full"
                  style={release.status === 'published' && release.visibility === 'public'
                    ? 'background: rgba(74,222,128,0.1); color: #86efac;'
                    : 'background: rgba(255,255,255,0.07); color: var(--ink-muted);'}>{statusLabel(release)}</span>
              </div>
              <p class="text-sm" style="color: var(--ink-muted);">{release.artist_name} · {release.edition_name || release.edition_type || 'Edition'}</p>
              <p class="text-xs mt-1" style="color: var(--ink-tertiary);">
                {release.currency} {Number(release.price ?? 0).toLocaleString()} · {release.acquired_count ?? 0} acquired
                {release.edition_size ? ` of ${release.edition_size}` : ''}
              </p>
            </div>
            {#if release.artist_slug && release.slug}
              <a href={`/drop/${release.artist_slug}/${release.slug}`} target="_blank" rel="noreferrer" class="text-xs px-2" style="color: var(--ink-muted);">Open ↗</a>
            {/if}
            <details class="w-full md:w-auto">
              <summary class="cursor-pointer text-xs font-semibold rounded-full px-4 py-2 text-center list-none" style="color: white; background: rgba(255,255,255,0.08);">Edit details</summary>
              <form method="POST" action="?/save" use:enhance class="mt-4 md:w-[min(760px,calc(100vw-3rem))] md:ml-auto grid sm:grid-cols-2 gap-3 border-t pt-4" style="border-color: var(--border-dim);">
                <input type="hidden" name="id" value={release.id} />
                <label class="field-label">Title<input name="title" required maxlength="120" value={release.title} class="input-dark w-full mt-1" /></label>
                <label class="field-label">Artist<input name="artist_name" required maxlength="120" value={release.artist_name} class="input-dark w-full mt-1" /></label>
                <label class="field-label">Edition type<input name="edition_type" required maxlength="80" value={release.edition_type} class="input-dark w-full mt-1" /></label>
                <label class="field-label">Edition name<input name="edition_name" maxlength="100" value={release.edition_name ?? ''} class="input-dark w-full mt-1" /></label>
                <label class="field-label">Price<input name="price" required type="number" min="0" step="0.01" value={release.price ?? 0} class="input-dark w-full mt-1" /></label>
                <label class="field-label">Currency<input name="currency" required maxlength="3" minlength="3" value={release.currency ?? 'KES'} class="input-dark w-full mt-1" /></label>
                <label class="field-label">Edition size <span style="color: var(--ink-muted);">(blank = open)</span><input name="edition_size" type="number" min="1" step="1" value={release.edition_size ?? ''} class="input-dark w-full mt-1" /></label>
                <label class="field-label">Visibility<select name="visibility" class="input-dark w-full mt-1"><option value="public" selected={release.visibility === 'public'}>Public</option><option value="unlisted" selected={release.visibility === 'unlisted'}>Unlisted</option></select></label>
                <label class="field-label">Genre<input name="genre" maxlength="80" value={release.genre ?? ''} class="input-dark w-full mt-1" /></label>
                <label class="field-label">Year<input name="year" maxlength="10" value={release.year ?? ''} class="input-dark w-full mt-1" /></label>
                <label class="field-label sm:col-span-2">Location<input name="location" maxlength="120" value={release.location ?? ''} class="input-dark w-full mt-1" /></label>
                <label class="field-label sm:col-span-2">Short Exchange description<textarea name="drop_description" maxlength="400" rows="2" class="input-dark w-full mt-1">{release.drop_description ?? ''}</textarea></label>
                <label class="field-label sm:col-span-2">Full description<textarea name="description" maxlength="1000" rows="3" class="input-dark w-full mt-1">{release.description ?? ''}</textarea></label>
                <div class="sm:col-span-2 flex items-center justify-between gap-3 pt-1">
                  <p class="text-xs" style="color: var(--ink-muted);">Package bytes, hashes, slug, and ownership records stay unchanged.</p>
                  <button type="submit" class="rounded-full px-5 py-2 text-xs font-bold" style="background: #7B5CF0; color: white;">Save changes</button>
                </div>
              </form>
            </details>
            {#if release.status === 'published'}
              {#if confirmRemove === release.id}
                <div class="flex items-center gap-2">
                  <span class="text-xs" style="color: #f87171;">Remove?</span>
                  <form method="POST" action="?/remove" use:enhance={() => {
                    confirmRemove = null;
                    return ({ update }) => update();
                  }}>
                    <input type="hidden" name="id" value={release.id} />
                    <button type="submit" class="text-xs px-3 py-1.5 rounded-full" style="background: rgba(248,113,113,0.15); color: #f87171;">Delete from Exchange</button>
                  </form>
                  <button type="button" onclick={() => confirmRemove = null} class="text-xs" style="color: var(--ink-muted);">Cancel</button>
                </div>
              {:else}
                <button type="button" onclick={() => confirmRemove = release.id} class="text-xs px-3 py-2 rounded-full" style="color: #f87171; border: 1px solid rgba(248,113,113,0.2);">Delete</button>
              {/if}
            {:else if release.status === 'withdrawn' || release.status === 'archived'}
              <form method="POST" action="?/restore" use:enhance>
                <input type="hidden" name="id" value={release.id} />
                <button type="submit" class="text-xs px-3 py-2 rounded-full" style="color: #86efac; border: 1px solid rgba(134,239,172,0.2);">Restore</button>
              </form>
            {/if}
          </div>
        </article>
      {:else}
        <div class="glass rounded-2xl p-10 text-center text-sm" style="color: var(--ink-muted);">No exchange packages match this search.</div>
      {/each}
    </div>

    {#if pages > 1}
      <nav aria-label="Package pages" class="mt-6 flex justify-center items-center gap-4 text-sm">
        {#if page > 1}<a href={pageHref(page - 1)} class="btn-ghost rounded-full px-4 py-2">← Previous</a>{/if}
        <span style="color: var(--ink-muted);">Page {page} of {pages}</span>
        {#if page < pages}<a href={pageHref(page + 1)} class="btn-ghost rounded-full px-4 py-2">Next →</a>{/if}
      </nav>
    {/if}
  {/if}
</div>

<style>
  .field-label { display: block; font-size: 0.7rem; font-weight: 600; color: var(--ink-muted); }
  .field-label :global(input), .field-label :global(select), .field-label :global(textarea) { font-size: 0.8rem; }
</style>
