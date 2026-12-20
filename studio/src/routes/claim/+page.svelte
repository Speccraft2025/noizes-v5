<script>
  import { onMount } from 'svelte';
  import { replaceState } from '$app/navigation';
  export let data;
  export let form;
  let code = '';
  onMount(() => {
    if (location.hash) {
      code = location.hash.slice(1);
      replaceState('/claim', {});
    }
  });
</script>
<svelte:head>
  <title>Claim your creator profile · Noizes</title>
  <meta name="robots" content="noindex,nofollow" />
  <meta name="referrer" content="no-referrer" />
</svelte:head>
<main class="max-w-lg mx-auto px-5 py-16 text-white">
  <section class="glass rounded-2xl p-7 space-y-5">
    <p class="t-caption">Noizes · Creator invitation</p>
    <h1 class="text-3xl font-black">{code ? 'Open your invitation' : data.name || 'Claim your profile'}</h1>
    {#if form?.error}<p role="alert">{form.error}</p>{/if}
    {#if code}
      <p>Use your own email and keep this invitation private. We’ll keep the code in a private cookie for 30 minutes while you sign in.</p>
      <form method="POST" action="?/prepare">
        <input type="hidden" name="code" value={code} />
        <button class="btn-spectral rounded-full px-6 py-3">Continue</button>
      </form>
    {:else if !data.hasCode}
      <p>Open the full private link from your sender in this browser. If you just confirmed your email on another device, reopen the invitation here.</p>
    {:else if !data.signedIn}
      <p>Sign in or create an account and verify your email. If your invitation specifies an address, use that one. Come back here to confirm the artist name.</p>
      <a class="btn-spectral rounded-full px-5 py-3 inline-flex" href="/auth/signup?next=%2Fclaim">Create account</a>
      <a class="btn-ghost rounded-full px-5 py-3 inline-flex" href="/auth/login?next=%2Fclaim">Sign in</a>
    {:else if data.name}
      <p>Claiming sets your display name to {data.name}. Next, personalise your profile and submit verification. Once approved, open Studio to bake and publish on Exchange.</p>
      <form method="POST" action="?/accept" class="space-y-5">
        <input type="hidden" name="reservation" value={data.name} />
        <label class="block"><input type="checkbox" name="authority" value="yes" required /> I’m at least 18 and I am this artist or their authorised representative.</label>
        <button class="btn-spectral rounded-full px-6 py-3">Claim profile</button>
      </form>
    {:else}
      <p>Check that you verified your email, used the correct account and have no pending or approved verification. Used or expired links cannot be claimed.</p>
      <a class="underline" href="/auth/logout">Sign out to switch accounts</a>
    {/if}
    <p class="text-sm text-zinc-300">Never send ID by email or chat. For a mistaken invitation, contact <a class="underline" href="mailto:privacy@noizes.xyz">privacy@noizes.xyz</a>.</p>
    <p class="text-sm"><a class="underline" href="/legal/privacy">Privacy</a> · <a class="underline" href="/legal/creator">Creator Agreement</a> · <a class="underline" href="/legal/terms">Terms</a></p>
  </section>
</main>
