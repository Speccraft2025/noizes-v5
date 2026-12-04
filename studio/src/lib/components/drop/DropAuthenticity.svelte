<script>
  import { describeVerificationStatus } from '#lib/domain/drop-contents.js';
  import TactileButton from '#lib/components/ui/TactileButton.svelte';

  export let authenticity = null;
  export let packageRecord = null;
  export let certificateHref = '';

  $: ({ signature, validation } = describeVerificationStatus({ authenticity, packageRecord }));
  $: verified = signature.tone === 'good' && validation.tone === 'good';
  $: statusCopy = verified
    ? 'Noizes checked the published .nz package against its component inventory and creator signature.'
    : 'Review the recorded verification details before relying on this package.';
</script>

<section aria-labelledby="drop-authenticity-heading" class="authenticity-card">
  <div class="authenticity-copy">
    <p class="t-caption mb-1.5">Verification</p>
    <h2 id="drop-authenticity-heading" class="text-2xl font-black text-white tracking-tight">Release authenticity</h2>
    <p>{statusCopy}</p>
  </div>

  <div class="authenticity-status">
    <span class="status-icon" aria-hidden="true">{verified ? '◈' : '○'}</span>
    <span>
      <strong>{signature.label}</strong>
      <small>{validation.label}</small>
    </span>
    {#if certificateHref && authenticity && packageRecord}
      <TactileButton variant="ghost" size="sm" href={certificateHref}>View certificate</TactileButton>
    {/if}
  </div>
</section>

<style>
  .authenticity-card { display: grid; grid-template-columns: minmax(0, 1fr) auto; align-items: center; gap: 1.5rem; padding: 1.35rem 1.5rem; border: 1px solid var(--border-dim); border-radius: 1rem; background: linear-gradient(120deg, rgba(123,92,240,.045), rgba(255,255,255,.018)); }
  .authenticity-copy h2 { margin: 0; }
  .authenticity-copy > p:last-child { max-width: 34rem; margin: .45rem 0 0; color: var(--ink-muted); font-size: .78rem; line-height: 1.5; }
  .authenticity-status { display: flex; align-items: center; gap: .8rem; }
  .status-icon { display: grid; width: 2.4rem; height: 2.4rem; place-items: center; border: 1px solid rgba(123,92,240,.3); border-radius: 999px; color: #a895ff; font-size: 1.15rem; }
  .authenticity-status strong, .authenticity-status small { display: block; white-space: nowrap; }
  .authenticity-status strong { color: #fff; font-size: .76rem; }
  .authenticity-status small { margin-top: .2rem; color: var(--ink-muted); font-size: .67rem; }
  @media (max-width: 760px) { .authenticity-card { grid-template-columns: 1fr; gap: 1rem; padding: 1.1rem; }.authenticity-status { flex-wrap: wrap; }.authenticity-status small { white-space: normal; } }
</style>
