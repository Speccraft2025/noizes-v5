<script>
  export let title = '';
  export let artist = '';
  export let edition = '';
  export let price = '';
  export let date = '';
  export let receiptId = '';
  export let paymentMethod = 'Paystack';
  export let format = 'Digital package · .nz';

  $: dateLabel = formatDate(date);

  function formatDate(value) {
    if (!value) return 'Date not available';
    const parsed = new Date(value);
    if (Number.isNaN(parsed.valueOf())) return 'Date not available';
    return parsed.toLocaleDateString('en-GB', {
      day: '2-digit', month: 'short', year: 'numeric', timeZone: 'Africa/Nairobi',
    });
  }
</script>

<article class="receipt-paper" aria-label="Purchase receipt for {title}">
  <header class="receipt-header">
    <p class="receipt-logo">NOIZES</p>
    <div class="receipt-heading-row">
      <h2>Purchase receipt</h2>
      <span class="paid-stamp">Paid</span>
    </div>
  </header>

  <section class="receipt-release" aria-label="Purchased release">
    <h3>{title}</h3>
    {#if artist}<p class="receipt-artist">{artist}</p>{/if}
    <p class="receipt-edition">{edition}</p>
    <p class="receipt-format">{format}</p>
  </section>

  <dl class="receipt-details">
    <div class="receipt-row">
      <dt>Receipt ID</dt>
      <dd>{receiptId || '—'}</dd>
    </div>
    <div class="receipt-row">
      <dt>Purchase date</dt>
      <dd>{dateLabel}</dd>
    </div>
    <div class="receipt-row">
      <dt>Payment method</dt>
      <dd>{paymentMethod}</dd>
    </div>
    <div class="receipt-row total-row">
      <dt>Total paid</dt>
      <dd>{price || '—'}</dd>
    </div>
  </dl>

  <footer class="receipt-footer">
    <div class="receipt-barcode" aria-hidden="true">
      {#each Array(42) as _, i}
        <span class="bar" style="--bar-width: {[1, 2, 3][(i * 7 + 2) % 3]}px; --bar-height: {[76, 92, 100, 84][(i * 5 + 1) % 4]}%;"></span>
      {/each}
    </div>
    <p class="receipt-thanks">Thank you for your support</p>
</footer>
</article>

<style>
  .receipt-paper {
    position: relative;
    width: 100%;
    max-width: 490px;
    margin: 0 auto;
    padding: 1.8rem clamp(1.1rem, 5vw, 2.65rem) 1.55rem;
    border: 1px solid #d9d4ce;
    background: #fbfaf8;
    color: #1a1918;
    font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
    overflow: hidden;
    box-shadow: 0 24px 60px rgba(0,0,0,.22);
  }
  .receipt-logo { margin: 0; color: #171615; font-size: .95rem; font-weight: 900; letter-spacing: .52em; text-align: center; }
  .receipt-heading-row { display: flex; align-items: center; justify-content: space-between; gap: 1rem; margin: 1.2rem 0 1rem; padding-bottom: .7rem; border-bottom: 1px solid #cfcac4; }
  .receipt-heading-row h2 { margin: 0; color: #27231f; font-size: .7rem; font-weight: 800; letter-spacing: .21em; text-transform: uppercase; }
  .paid-stamp { color: #743ee0; font-size: .73rem; font-weight: 900; letter-spacing: .22em; text-transform: uppercase; }
  .receipt-release { padding: .25rem 0 .9rem; }
  .receipt-release h3 { margin: 0; color: #171615; font: 700 clamp(1.6rem, 5vw, 2.3rem)/1.08 Georgia, 'Times New Roman', serif; overflow-wrap: anywhere; }
  .receipt-artist { margin: .35rem 0 0; color: #292522; font: 600 1rem Georgia, 'Times New Roman', serif; }
  .receipt-edition, .receipt-format { margin: .45rem 0 0; color: #393532; font-size: .75rem; }
  .receipt-details { margin: .3rem 0 0; border-top: 1px solid #cfcac4; }
  .receipt-row { display: flex; justify-content: space-between; align-items: baseline; gap: 1rem; padding: .7rem 0 .62rem; border-bottom: 1px solid #d7d2cc; }
  .receipt-row dt { color: #6e6963; font-size: .59rem; font-weight: 800; letter-spacing: .16em; text-transform: uppercase; }
  .receipt-row dd { margin: 0; color: #282522; font-size: .75rem; font-weight: 700; text-align: right; overflow-wrap: anywhere; }
  .receipt-row.total-row dt, .receipt-row.total-row dd { color: #171615; font-weight: 900; }
  .receipt-row.total-row dd { font-size: .9rem; }
  .receipt-footer { padding-top: 1rem; text-align: center; }
  .receipt-barcode { display: flex; align-items: flex-end; justify-content: center; gap: 2px; height: 2.3rem; margin: 0 auto .75rem; }
  .bar { display: block; width: var(--bar-width); height: var(--bar-height); background: #171615; }
  .receipt-thanks { margin: 0; color: #aaa39a; font-size: .56rem; font-weight: 700; letter-spacing: .2em; text-transform: uppercase; }
  @media print {
    .receipt-paper { max-width: 100%; border: 1px solid #bbb; box-shadow: none; break-inside: avoid; }
  }
</style>
