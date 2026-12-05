<script>
  import { tick } from 'svelte';

  export let data;
  const { copy, events, chainVerified, canMakeOffer, canAcquireAcceptedOffer, isCurrentOwner } = data;
  let myOffer = data.myOffer;
  const release = copy.releases;
  const serial = release?.edition_size
    ? `${String(copy.edition_number ?? 1).padStart(2, '0')}/${release.edition_size}`
    : 'Open Edition';
  const referencePrice = Number(copy.asking_price ?? copy.price_paid) || 0;
  const referencePriceLabel = copy.asking_price != null ? 'Asking price' : 'Last paid price';

  const money = (amount, currency) => new Intl.NumberFormat('en-KE', {
    style: 'currency',
    currency: currency || 'KES',
    maximumFractionDigits: 0,
  }).format(Number(amount || 0));

  function eventTitle(entry) {
    if (entry.kind === 'transferred') {
      return entry.price != null ? 'Resold to a new custodian' : 'Transferred to a new custodian';
    }
    return ({
      created: 'Created by issuer',
      acquired: 'First acquired',
      issued: 'Copy issued',
      verified: 'Authenticity verified',
      listing_opened: 'Offered for resale',
      offer_accepted: 'Offer accepted',
      gifted: 'Gifted to a new custodian',
      inherited: 'Passed to a new custodian',
      donated: 'Donated to a new custodian',
    })[entry.kind] || String(entry.kind).replaceAll('_', ' ');
  }

  function eventDescription(entry) {
    if (entry.price != null) return `Recorded value: ${money(entry.price, entry.currency)}`;
    if (entry.kind === 'transferred') return 'Custody changed hands; no sale price was recorded.';
    if (entry.kind === 'acquired') return 'Primary acquisition recorded in the registry.';
    return `Registry event ${entry.seq + 1}`;
  }

  let offerOpen = false;
  let offerAmount = Math.max(1, Math.round(referencePrice));
  let offerBusy = false;
  let offerSubmitted = false;
  let offerMessage = '';
  let offerError = false;
  let acquireBusy = false;
  let acquireMessage = '';
  let closeOfferButton;
  let openOfferButton;
  let offerDialog;

  async function openOffer() {
    offerAmount = Math.max(1, Math.round(referencePrice));
    offerSubmitted = false;
    offerMessage = '';
    offerError = false;
    offerOpen = true;
    await tick();
    closeOfferButton?.focus();
  }

  function closeOffer() {
    if (!offerBusy) {
      offerOpen = false;
      tick().then(() => openOfferButton?.focus());
    }
  }

  function adjustOffer(delta) {
    const current = Number(offerAmount) || Math.max(1, Math.round(referencePrice));
    offerAmount = Math.max(1, Math.round(current + delta));
  }

  function handleKeydown(event) {
    if (!offerOpen) return;
    if (event.key === 'Escape') {
      event.preventDefault();
      closeOffer();
      return;
    }
    if (event.key !== 'Tab' || !offerDialog) return;
    const focusable = [...offerDialog.querySelectorAll('button:not([disabled]), input:not([disabled])')];
    if (!focusable.length) return;
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  }

  async function submitOffer() {
    const amount = Number(offerAmount);
    if (!Number.isFinite(amount) || amount <= 0) {
      offerError = true;
      offerMessage = 'Enter an offer greater than zero.';
      return;
    }

    offerBusy = true;
    offerError = false;
    offerMessage = '';
    try {
      const response = await fetch('/exchange/offers', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ acquisition_id: copy.id, amount }),
      });
      const body = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(body.message || 'Your offer could not be sent. Try again.');
      myOffer = body.offer ?? { id: null, amount, currency: copy.currency, status: 'active' };
      offerSubmitted = true;
      offerMessage = 'Offer submitted. We’ll notify your account when the custodian responds.';
    } catch (error) {
      offerError = true;
      offerMessage = error.message || 'Your offer could not be sent. Try again.';
    } finally {
      offerBusy = false;
    }
  }

  async function acquireAcceptedOffer() {
    if (!myOffer?.id) return;
    acquireBusy = true;
    acquireMessage = '';
    try {
      const response = await fetch('/exchange/offers/pay', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ offer_id: myOffer.id }),
      });
      const body = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(body.message || 'Checkout could not be started. Try again.');
      window.location.href = body.authorization_url;
    } catch (error) {
      acquireMessage = error.message || 'Checkout could not be started. Try again.';
      acquireBusy = false;
    }
  }
</script>

<svelte:head><title>{release?.title || 'Authenticated copy'} — Noizes</title></svelte:head>
<svelte:window on:keydown={handleKeydown} />

<main>
  <a class="back" href="/exchange?market=open">← Collector Market</a>

  <div class="heading">
    <div>
      <p class="eyebrow">Authenticated copy</p>
      <p class="artist">{release?.artist_name}</p>
      <h1>{release?.title} <span>— {serial}</span></h1>
    </div>
    <p class:verified={chainVerified} class:unverified={!chainVerified} class="status" role="status">
      {chainVerified ? '◈ Recorded history verified' : '⚠ Provenance needs review'}
    </p>
  </div>

  <section class="hero">
    {#if copy.cover_url}
      <img src={copy.cover_url} alt={`${release?.title} artwork`} />
    {:else}
      <div class="art">NZ</div>
    {/if}
    <div class="summary">
      <p class="chip">▣ {release?.edition_name || release?.edition_type} · Copy {serial}</p>
      <h2>Authenticated edition identity</h2>
      <p>Files can be copied. This transaction transfers the authenticated edition identity and its recorded provenance.</p>
      <dl>
        <div><dt>Issuer</dt><dd>{release?.artist_name}</dd></div>
        <div><dt>Issued</dt><dd>{new Date(copy.acquired_at).toLocaleDateString('en-KE', { dateStyle: 'long' })}</dd></div>
        <div><dt>Registry status</dt><dd>{chainVerified ? 'All recorded events verified' : 'History could not be fully verified'}</dd></div>
        <div><dt>Current custodian</dt><dd>Verified collector</dd></div>
      </dl>
    </div>
  </section>

  <div class="columns">
    <section class="timeline" aria-labelledby="provenance-title">
      <p class="eyebrow">Provenance history</p>
      <h2 id="provenance-title">Public record</h2>
      <p class:verified={chainVerified} class:unverified={!chainVerified} class="chain-note" role="status">
        {chainVerified
          ? 'Recorded events are signed and sequence-checked. Only handoffs recorded with Noizes appear here.'
          : 'The recorded history has a gap or invalid signature. This item is not marked verified.'}
      </p>
      {#each events as entry (entry.seq)}
        <div class="event">
          <span aria-hidden="true">↗</span>
          <div>
            <h3>{eventTitle(entry)}</h3>
            <p>{eventDescription(entry)}</p>
          </div>
          <time datetime={entry.occurred_at}>{new Date(entry.occurred_at).toLocaleDateString('en-KE', { month: 'short', day: 'numeric', year: 'numeric' })}</time>
        </div>
      {:else}
        <p class="muted">No provenance events are recorded for this edition.</p>
      {/each}
    </section>

    <aside>
      <p class="eyebrow">Collector Market</p>
      <h2>{copy.accepting_offers ? 'Offers open' : 'Not listed'}</h2>
      <p class="price">{money(referencePrice, copy.currency)}</p>
      <p class="price-label">{referencePriceLabel}</p>
      <p class="split">Seller 85% · Artist 10% · Noizes 5%</p>
      {#if myOffer?.status === 'active'}
        <div class="offer-state" role="status">
          <strong>Offer submitted</strong>
          <p>Your {myOffer.currency} {Number(myOffer.amount).toLocaleString()} offer is with the custodian. We’ll notify your account when they respond.</p>
          <a href="/collection">Manage offer in Collection →</a>
        </div>
      {:else if myOffer?.status === 'accepted' && canAcquireAcceptedOffer}
        <div class="offer-state accepted" role="status">
          <strong>Offer accepted</strong>
          <p>Complete payment to acquire this copy for {money(myOffer.amount, myOffer.currency)}.</p>
          <button class="buy" type="button" disabled={acquireBusy} on:click={acquireAcceptedOffer}>
            {acquireBusy ? 'Opening checkout…' : 'Acquire now'} <span aria-hidden="true">→</span>
          </button>
          {#if acquireMessage}<p class="offer-message error-message" role="status">{acquireMessage}</p>{/if}
        </div>
      {:else if myOffer?.status === 'accepted'}
        <p class="fine" role="status">Your offer was accepted, but this copy is no longer available to acquire. Contact support if you have already paid.</p>
      {:else if ['declined', 'superseded', 'expired'].includes(myOffer?.status)}
        <div class="offer-state" role="status">
          <strong>{myOffer.status === 'declined' ? 'Offer declined' : myOffer.status === 'superseded' ? 'Another offer was accepted' : 'Offer expired'}</strong>
          <p>{myOffer.status === 'declined' ? 'The custodian declined this offer.' : myOffer.status === 'superseded' ? 'This offer is no longer active.' : 'The copy changed custodians before this offer was accepted.'}</p>
          {#if canMakeOffer}<button class="buy" type="button" on:click={openOffer}>Make another offer <span aria-hidden="true">→</span></button>{/if}
        </div>
      {:else if canMakeOffer}
        <button bind:this={openOfferButton} class="buy" type="button" on:click={openOffer}>Make offer <span aria-hidden="true">→</span></button>
      {:else if isCurrentOwner}
        <p class="fine">You currently hold this copy.</p>
      {:else if copy.accepting_offers}
        <a class="buy" href="/auth/login">Sign in to make an offer <span aria-hidden="true">→</span></a>
      {/if}
      {#if myOffer?.status === 'accepted'}
        <p class="fine">Custody changes only after payment is confirmed.</p>
      {:else}
        <p class="fine">Offers are non-binding. The custodian can accept or decline; payment starts only after acceptance.</p>
      {/if}
    </aside>
  </div>
</main>

{#if offerOpen}
  <button class="modal-backdrop" type="button" aria-label="Close offer dialog" disabled={offerBusy} on:click={closeOffer}></button>
  <dialog open bind:this={offerDialog} class="offer-dialog" aria-modal="true" aria-labelledby="offer-title" aria-describedby={offerSubmitted ? undefined : 'offer-help'} tabindex="-1">
    <header class="dialog-header">
      <div>
        <p class="eyebrow">Collector Market · Copy {serial}</p>
        <h2 id="offer-title">Make an offer</h2>
      </div>
      <button bind:this={closeOfferButton} class="dialog-close" type="button" aria-label="Close offer dialog" disabled={offerBusy} on:click={closeOffer}>×</button>
    </header>

    {#if offerSubmitted}
      <div class="offer-success" role="status">
        <p class="success-mark" aria-hidden="true">✓</p>
        <p>{offerMessage}</p>
      </div>
      <button class="submit-offer" type="button" on:click={closeOffer}>Done</button>
    {:else}
      <p class="work-name">{release?.title} <span>·</span> {release?.artist_name}</p>
      <p class="reference">{referencePriceLabel}: <strong>{money(referencePrice, copy.currency)}</strong></p>
      <label class="amount-label" for="offer-amount">Your offer ({copy.currency || 'KES'})</label>
      <div class="amount-control">
        <button type="button" aria-label="Decrease offer by one" disabled={offerBusy} on:click={() => adjustOffer(-1)}>−</button>
        <input id="offer-amount" type="number" min="1" step="1" bind:value={offerAmount} disabled={offerBusy} />
        <button type="button" aria-label="Increase offer by one" disabled={offerBusy} on:click={() => adjustOffer(1)}>+</button>
      </div>
      <p id="offer-help" class="dialog-help">The offer goes to the current custodian. They can accept or decline it. You will only be asked to pay if they accept.</p>
      {#if offerMessage}
        <p class:error-message={offerError} class:success-message={!offerError} class="offer-message" role="status">{offerMessage}</p>
      {/if}
      <div class="dialog-actions">
        <button class="cancel-offer" type="button" disabled={offerBusy} on:click={closeOffer}>Cancel</button>
        <button class="submit-offer" type="button" disabled={offerBusy} on:click={submitOffer}>
          {offerBusy ? 'Sending…' : 'Submit offer'}
        </button>
      </div>
    {/if}
  </dialog>
{/if}

<style>
  main { max-width: 1120px; margin: auto; padding: 34px clamp(18px, 4vw, 56px) 80px; }
  .back { color: #c29bff; text-decoration: none; font-weight: 700; }
  .heading { display: flex; justify-content: space-between; gap: 20px; align-items: end; margin: 36px 0 23px; }
  .eyebrow, .artist { color: #aa81fb; text-transform: uppercase; letter-spacing: .14em; font-size: .7rem; font-weight: 800; margin: 0 0 8px; }
  .heading h1 { font-size: clamp(2.8rem, 5vw, 5rem); line-height: .93; letter-spacing: -.06em; margin: 0; color: white; }
  .heading h1 span { color: #c9c1d7; }
  .status { font-weight: 700; font-size: .82rem; }
  .verified { color: #6de8ce; }
  .unverified { color: #ffcb73; }
  .hero { display: grid; grid-template-columns: minmax(290px, 1fr) 1.2fr; border: 1px solid #302b3e; background: #101016; border-radius: 14px; overflow: hidden; }
  .hero > img, .art { width: 100%; height: 100%; min-height: 390px; object-fit: cover; }
  .art { display: grid; place-items: center; background: #271e45; color: #9a70ff; font-size: 4rem; font-weight: 900; }
  .summary { padding: 36px; }
  .chip { background: #211a34; color: #ded5eb; border: 1px solid #493579; border-radius: 7px; padding: 8px 10px; width: fit-content; font-size: .83rem; }
  .summary h2, .timeline h2, aside h2 { font-size: 1.65rem; margin: 26px 0 10px; color: white; }
  .summary > p:not(.chip) { line-height: 1.55; color: #c8c1d4; max-width: 530px; }
  dl { border-top: 1px solid #373241; margin: 27px 0 0; }
  dl div { display: grid; grid-template-columns: 135px 1fr; padding: 11px 0; border-bottom: 1px solid #302c3a; }
  dt { color: #aca4bb; }
  dd { margin: 0; color: #f2eef7; }
  .columns { display: grid; grid-template-columns: 1.4fr .8fr; gap: 16px; margin-top: 16px; }
  .timeline, aside { border: 1px solid #302b3e; background: #101016; border-radius: 13px; padding: 25px; }
  .chain-note { margin: 0 0 8px; font-size: .82rem; line-height: 1.45; }
  .event { display: grid; grid-template-columns: 36px 1fr auto; gap: 10px; padding: 14px 0; border-bottom: 1px solid #302c3a; }
  .event > span { height: 28px; width: 28px; border-radius: 50%; display: grid; place-items: center; border: 1px solid #dcaa4e; color: #ffcf78; }
  .event h3 { margin: 0; color: #fff; font-size: 1rem; }
  .event p, .muted { margin: 5px 0 0; color: #afa7bd; font-size: .84rem; }
  .event time { color: #c9c1d6; font-size: .8rem; white-space: nowrap; }
  .price { font-size: 2rem; font-weight: 900; margin: 24px 0 0; color: white; }
  .price-label { color: #aaa2b9; font-size: .76rem; margin: 0 0 6px; }
  .split { color: #bdb5c9; font-size: .82rem; }
  .buy, .submit-offer { display: block; border: 0; cursor: pointer; background: #6d3df2; color: #fff; padding: 13px; text-align: center; border-radius: 9px; text-decoration: none; font-weight: 800; margin: 20px 0; width: 100%; font: inherit; }
  .buy:hover, .submit-offer:hover { background: #8058f8; }
  .offer-state { margin: 18px 0; padding: 15px; border: 1px solid #423568; border-radius: 11px; background: rgba(123, 92, 240, .08); }
  .offer-state.accepted { border-color: rgba(109, 232, 206, .38); background: rgba(61, 168, 143, .08); }
  .offer-state > strong { display: block; color: #fff; font-size: .95rem; }
  .offer-state > p { margin: 7px 0 0; color: #c4bdcf; font-size: .84rem; line-height: 1.5; }
  .offer-state > a { display: inline-block; margin-top: 12px; color: #c4b2ff; font-size: .82rem; font-weight: 700; text-decoration: none; }
  .offer-state > a:hover { color: #fff; }
  .offer-state .buy { margin: 14px 0 0; }
  .fine { border-top: 1px solid #342f41; padding-top: 15px; color: #aaa2b9; font-size: .8rem; line-height: 1.45; }
  .modal-backdrop { position: fixed; z-index: 40; inset: 0; background: rgba(0, 0, 0, .76); border: 0; width: 100%; height: 100%; cursor: default; }
  .offer-dialog { position: fixed; z-index: 41; inset: 50% auto auto 50%; transform: translate(-50%, -50%); width: min(480px, calc(100vw - 30px)); max-height: min(90vh, 720px); overflow: auto; padding: 26px; border: 1px solid #493579; border-radius: 16px; background: #111018; box-shadow: 0 24px 90px rgba(0, 0, 0, .6); color: #fff; }
  .dialog-header { display: flex; align-items: start; justify-content: space-between; gap: 16px; }
  .dialog-header h2 { margin: 0; font-size: 1.8rem; letter-spacing: -.03em; }
  .dialog-close { width: 38px; height: 38px; border-radius: 50%; border: 1px solid #393447; color: #e8e1f1; background: transparent; font-size: 1.5rem; cursor: pointer; }
  .work-name { margin: 18px 0 4px; color: #eee8f5; font-weight: 700; }
  .work-name span { color: #8d65f8; }
  .reference { color: #aaa2b9; font-size: .85rem; margin: 0 0 22px; }
  .reference strong { color: #fff; }
  .amount-label { display: block; color: #d8d1e3; font-size: .82rem; font-weight: 700; margin-bottom: 8px; }
  .amount-control { display: grid; grid-template-columns: 54px 1fr 54px; gap: 8px; }
  .amount-control button { border: 1px solid #493579; border-radius: 10px; color: #fff; background: #211a34; font-size: 1.6rem; cursor: pointer; }
  .amount-control input { width: 100%; min-width: 0; border: 1px solid #393447; border-radius: 10px; background: #09090e; color: #fff; text-align: center; font-size: 1.4rem; font-weight: 800; padding: 12px; }
  .dialog-help { color: #aaa2b9; font-size: .82rem; line-height: 1.5; margin: 13px 0 0; }
  .offer-message { padding: 10px 12px; border-radius: 9px; font-size: .85rem; line-height: 1.45; }
  .error-message { color: #ffd1c8; background: rgba(194, 69, 57, .16); }
  .success-message, .offer-success { color: #8ff0d8; background: rgba(61, 168, 143, .12); }
  .dialog-actions { display: grid; grid-template-columns: 1fr 1.4fr; gap: 10px; margin-top: 22px; }
  .dialog-actions button, .offer-dialog > .submit-offer { margin: 0; }
  .cancel-offer { border: 1px solid #393447; border-radius: 9px; padding: 12px; background: transparent; color: #e3ddec; font: inherit; cursor: pointer; }
  .offer-success { border-radius: 12px; padding: 18px; margin: 20px 0; line-height: 1.5; }
  .success-mark { display: grid; place-items: center; width: 34px; height: 34px; border: 1px solid #6de8ce; border-radius: 50%; margin: 0 0 12px; font-size: 1.2rem; }
  button:disabled { opacity: .6; cursor: wait; }
  button:focus-visible, input:focus-visible { outline: 2px solid #c29bff; outline-offset: 3px; }
  @media (max-width: 720px) {
    .heading, .hero, .columns { grid-template-columns: 1fr; display: grid; }
    .heading { align-items: start; }
    .hero > img, .art { min-height: 260px; height: 260px; }
    .summary { padding: 23px; }
    .columns { gap: 12px; }
    .event { grid-template-columns: 30px 1fr; }
    .event time { grid-column: 2; }
    .timeline, aside { padding: 19px; }
  }
</style>
