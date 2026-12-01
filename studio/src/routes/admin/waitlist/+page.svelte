<script>
  export let data;

  $: entries = data.entries ?? [];
  $: creators = entries.filter((entry) => entry.role === 'creator').length;
  $: collectors = entries.filter((entry) => entry.role === 'collector').length;
  let search = '';
  $: filtered = entries.filter((entry) => entry.email.toLowerCase().includes(search.toLowerCase()));

  function timeAgo(ts) {
    const diff = Date.now() - new Date(ts);
    const m = Math.floor(diff / 60000);
    if (m < 60) return `${m}m ago`;
    const h = Math.floor(m / 60);
    if (h < 24) return `${h}h ago`;
    return `${Math.floor(h / 24)}d ago`;
  }
</script>

<svelte:head><title>Waitlist archive — Noizes Admin</title></svelte:head>

<div class="max-w-5xl mx-auto px-6 py-8">
  <div class="mb-8 flex items-end justify-between flex-wrap gap-4">
    <div>
      <p class="t-caption mb-2">Admin · Read only</p>
      <h1 class="text-3xl font-black text-white">Waitlist archive</h1>
      <p class="text-sm mt-1" style="color: var(--ink-muted);">{entries.length} archived records · {creators} creator requests · {collectors} collector requests</p>
    </div>
    <input type="text" bind:value={search} placeholder="Search archived emails…"
      class="input-dark w-64 rounded-full" style="padding-left: 16px; padding-right: 16px;" />
  </div>

  {#if data.archiveError}
    <p class="rounded-xl px-5 py-3 mb-5 text-sm" style="background: rgba(248,113,113,0.1); color: #f87171;">{data.archiveError}</p>
  {/if}

  <div class="glass rounded-2xl overflow-hidden">
    <table class="w-full">
      <thead>
        <tr class="border-b text-left" style="border-color: var(--border-dim);">
          <th class="px-5 py-3 t-caption">Email</th>
          <th class="px-5 py-3 t-caption">Requested account</th>
          <th class="px-5 py-3 t-caption">Source</th>
          <th class="px-5 py-3 t-caption">Added</th>
        </tr>
      </thead>
      <tbody>
        {#each filtered as entry (entry.id)}
          <tr class="border-b last:border-0" style="border-color: var(--border-dim);">
            <td class="px-5 py-3.5 text-sm font-medium text-white">{entry.email}</td>
            <td class="px-5 py-3.5 text-sm" style="color: var(--ink-secondary);">{entry.role ?? 'collector'}</td>
            <td class="px-5 py-3.5 text-sm" style="color: var(--ink-muted);">{entry.source ?? '—'}</td>
            <td class="px-5 py-3.5 text-xs font-mono" style="color: var(--ink-muted);">{timeAgo(entry.created_at)}</td>
          </tr>
        {:else}
          <tr><td colspan="4" class="px-5 py-12 text-center text-sm" style="color: var(--ink-muted);">No archived records match this search.</td></tr>
        {/each}
      </tbody>
    </table>
  </div>
</div>
