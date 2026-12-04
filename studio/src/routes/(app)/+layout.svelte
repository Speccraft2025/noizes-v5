<script>
  import { page } from '$app/state';
  import WaveCanvas from '#lib/components/WaveCanvas.svelte';
</script>

<div
  class="min-h-screen flex flex-col relative"
  style="background: var(--bg-deep);"
>
  {#if page.url.pathname !== '/exchange'}
    <WaveCanvas />
  {/if}

  <main class="flex-1 relative z-10"><slot></slot></main>
</div>
