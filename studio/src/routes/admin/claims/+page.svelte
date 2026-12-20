<script>
  export let data;
  export let form;
</script>
<svelte:head><title>Creator claims · Noizes Admin</title></svelte:head>
<div class="max-w-4xl mx-auto px-5 py-10 text-white">
  <p class="t-caption mb-2">Private roster</p>
  <h1 class="text-3xl font-black mb-3">Creator claims</h1>
  <p class="text-sm mb-6 text-zinc-300">Share each link privately. Leave email blank if you don’t know it. The first verified account to accept will claim the name. Adding an email restricts the link to that address. Links expire in seven days. Reissuing cancels the previous link.</p>
  <a class="underline text-sm block mb-5" href="/admin/kyc">Review applications and activate Creators →</a>
  {#if form?.error}<p role="alert">{form.error}</p>
  {:else if form?.name}
    <div role="status" class="glass rounded-xl p-5 mb-5">
      <strong>{form.name} · {form.link ? 'Link created' : 'Link revoked'}</strong>
      {#if form.link}
        <p class="text-sm my-2">Copy now and share privately. Expires {form.expires.slice(0,16).replace('T',' ')} UTC.</p>
        <input aria-label="Private claim link" readonly class="input-dark w-full" value={form.link} on:focus={e => e.currentTarget.select()} />
      {/if}
    </div>
  {/if}
  {#each data.rows as row}
    <div class="glass rounded-xl mb-3 p-5 flex flex-wrap gap-3 items-center justify-between">
      <div><h2 class="font-bold">{row.artist_name}</h2><p class="text-sm text-violet-300">{row.status}</p></div>
      {#if !row.claimed_at}
        <form method="POST" action="?/issue" class="flex flex-wrap gap-2 items-center">
          <input type="hidden" name="id" value={row.id} />
          <input type="email" class="input-dark rounded-xl" name="email" aria-label={'Email for ' + row.artist_name} placeholder="Email (optional)" autocomplete="off" />
          <button class="btn-spectral rounded-full px-4 py-2 text-sm">{row.expires_at ? 'Replace link' : 'Create link'}</button>
          {#if row.expires_at}<button formaction="?/revoke" formnovalidate class="btn-ghost rounded-full px-3 py-2 text-sm">Revoke</button>{/if}
        </form>
      {/if}
    </div>
  {/each}
</div>
