<script>
  import ReceiptPrinter from '#lib/components/ui/ReceiptPrinter.svelte';
  import TactileButton from '#lib/components/ui/TactileButton.svelte';

  export let data;
  $: ({ state, release, edition_number } = data);

  $: editionLabel = edition_number != null && release?.edition_size
    ? `#${edition_number} of ${release.edition_size}`
    : edition_number != null
      ? `#${edition_number}`
      : 'Open edition';

  function downloadReceipt() {
    window.print();
  }
</script>

<div class="receipt-page max-w-2xl mx-auto px-5 py-14 md:py-20">
  {#if state === 'success'}
    <section class="space-y-7">
      <header class="receipt-heading">
        <p class="receipt-wordmark">NOIZES</p>
        <h1>Purchase complete</h1>
      </header>

      <ReceiptPrinter
        title={release?.title || 'Untitled'}
        artist={release?.artist_name || ''}
        edition={editionLabel}
        price={data.total_paid || ''}
        date={data.purchased_at || ''}
        receiptId={data.receipt_id || ''}
        paymentMethod={data.payment_method || 'Paystack'}
      />

      <div class="receipt-actions">
        <TactileButton variant="spectral" size="md" href="/collection">
          View in your collection →
        </TactileButton>
        <TactileButton variant="ghost" size="md" on:click={downloadReceipt}>
          Download receipt
        </TactileButton>
        <a class="purchase-help" href="mailto:support@noizes.xyz?subject=Help%20with%20a%20Noizes%20purchase">Get purchase help</a>
      </div>
    </section>
  {:else if state === 'failed'}
    <div class="glass rounded-2xl p-10 text-center">
      <p class="t-caption mb-3">Payment failed</p>
      <p class="text-base mb-8" style="color: var(--ink-muted);">
        Your payment didn't go through{release ? ` for ${release.title}` : ''}. You have not been charged.
      </p>
      <TactileButton variant="ghost" size="md" href="/exchange">
        Back to the exchange
      </TactileButton>
    </div>
  {:else if state === 'sold_out'}
    <div class="glass rounded-2xl p-10 text-center">
      <p class="t-caption mb-3">Edition sold out</p>
      <p class="text-base mb-8" style="color: var(--ink-muted);">
        The last edition was claimed while your payment processed. We've flagged your payment for a refund — you'll hear from us shortly.
      </p>
      <TactileButton variant="ghost" size="md" href="/exchange">
        Back to the exchange
      </TactileButton>
    </div>
  {:else}
    <div class="glass rounded-2xl p-10 text-center">
      <p class="t-caption mb-3">Payment processing</p>
      <p class="text-base mb-8" style="color: var(--ink-muted);">
        We're confirming your payment{release ? ` for ${release.title}` : ''}. Your acquisition will appear in your collection shortly.
      </p>
      <TactileButton variant="spectral" size="md" href="/collection">
        Go to your collection
      </TactileButton>
    </div>
  {/if}
</div>

<style>
  .receipt-heading { text-align: center; }
  .receipt-wordmark { margin: 0 0 .5rem; color: #fff; font-size: .75rem; font-weight: 900; letter-spacing: .55em; }
  .receipt-heading h1 { margin: 0; color: #fff; font-size: clamp(1.5rem, 4vw, 2rem); font-weight: 850; letter-spacing: -.04em; }
  .receipt-actions { display: grid; justify-items: center; gap: .8rem; padding-top: .2rem; }
  .purchase-help { color: #b7a2ff; font-size: .75rem; text-decoration: underline; text-underline-offset: .2rem; }
  @media print {
    @page { size: A4 portrait; margin: 15mm; }
    :global(body) { background: #fff !important; }
    :global(.site-nav), :global(body > div > footer), .receipt-heading, .receipt-actions { display: none !important; }
    .receipt-page { max-width: 100%; padding: 0; }
    .receipt-page section { display: block; }
  }
</style>
