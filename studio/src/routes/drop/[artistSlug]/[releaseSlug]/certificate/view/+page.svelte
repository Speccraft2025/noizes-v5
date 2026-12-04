<script>
  import { describeVerificationStatus } from '#lib/domain/drop-contents.js';

  export let data;
  $: ({ release, packageRecord, authenticity } = data);
  $: ({ signature, validation } = describeVerificationStatus({ authenticity, packageRecord }));
  $: verified = signature.state === 'verified' && validation.state === 'valid';
  $: verifiedAt = authenticity.verified_at || packageRecord.validated_at;
  $: verifiedLabel = formatDate(verifiedAt);
  $: certificateRef = `NZ-CERT-${String(release.id).slice(0, 8).toUpperCase()}`;

  function formatDate(value) {
    if (!value) return 'Date not recorded';
    const date = new Date(value);
    if (Number.isNaN(date.valueOf())) return 'Date not recorded';
    return date.toLocaleDateString('en-GB', {
      day: '2-digit', month: 'short', year: 'numeric', timeZone: 'Africa/Nairobi',
    });
  }

  function printCertificate() {
    window.print();
  }
</script>

<svelte:head>
  <title>Certificate of Release Authenticity · {release.title} · Noizes</title>
  <meta name="description" content={`Authenticity certificate for ${release.title} by ${release.artist_name}.`} />
</svelte:head>

<main class="certificate-page">
  <div class="certificate-toolbar">
    <a href={data.dropPath} class="back-link">← Back to this drop</a>
    <div class="toolbar-actions">
      <a href={data.dataPath} class="download-link">Download certificate data</a>
      <button type="button" on:click={printCertificate}>Print / save PDF</button>
    </div>
  </div>

  <article class="certificate" aria-labelledby="certificate-title">
    <div class="certificate-frame">
      <header class="certificate-header">
        <p class="wordmark">NOIZES</p>
        <p class="document-label">Authentic music exchange</p>
        <p class="certificate-kicker">Certificate</p>
        <h1 id="certificate-title">of Release Authenticity</h1>
        <p class="certificate-intro">
          {#if verified}
            Noizes verified the published .nz package against its recorded component inventory and creator signature.
          {:else}
            This certificate records the current signature and package checks for this release. Verification needs review.
          {/if}
        </p>
      </header>

      <div class="certificate-body" class:no-cover={!release.cover_url}>
        {#if release.cover_url}
          <img class="release-cover" src={release.cover_url} alt={`Cover artwork for ${release.title}`} />
        {/if}

        <dl class="certificate-fields">
          <div class="field field-wide">
            <dt>Release</dt>
            <dd>{release.title}</dd>
          </div>
          <div class="field">
            <dt>Artist</dt>
            <dd>{release.artist_name}</dd>
          </div>
          <div class="field">
            <dt>Edition</dt>
            <dd>{release.edition_name || release.edition_type || 'Open edition'}</dd>
          </div>
          <div class="field">
            <dt>Certificate reference</dt>
            <dd>{certificateRef}</dd>
          </div>
          <div class="field">
            <dt>Package format</dt>
            <dd>.nz · v{packageRecord.version || '1'}</dd>
          </div>
          <div class="field field-wide">
            <dt>Noizes release ID</dt>
            <dd class="mono">{release.id}</dd>
          </div>
        </dl>
      </div>

      <footer class="certificate-footer">
        <div class="verified-date">
          <span>Verified on</span>
          <strong>{verifiedLabel}</strong>
        </div>
        <div class="verification-seal" class:verified aria-label={verified ? 'Verified by Noizes' : 'Verification needs review'}>
          <span aria-hidden="true">{verified ? '✓' : '!'}</span>
        </div>
        <div class="verified-date verified-by">
          <span>{verified ? 'Verified by' : 'Verification status'}</span>
          <strong>{verified ? 'NOIZES' : `${signature.label} · ${validation.label}`}</strong>
        </div>
      </footer>

      <p class="certificate-notice">
        This certificate confirms the recorded package signature and component checksums. It is not a copyright registration
        and does not establish ownership of the underlying work. The package itself contains the records needed for independent verification.
      </p>
      <p class="certificate-ref">{certificateRef} <span>·</span> {authenticity.signature_type || 'Digital signature'}</p>
    </div>
  </article>
</main>

<style>
  :global(body) { background: #070708; }
  .certificate-page { min-height: calc(100vh - 56px); padding: 2rem 1.25rem 4rem; background: radial-gradient(ellipse at 50% 18%, rgba(123,92,240,.11), transparent 48%); }
  .certificate-toolbar { display: flex; align-items: center; justify-content: space-between; gap: 1rem; width: min(100%, 960px); margin: 0 auto 1.5rem; }
  .certificate-toolbar a, .certificate-toolbar button { color: var(--ink-secondary); font: inherit; font-size: .75rem; text-decoration: none; }
  .back-link:hover, .download-link:hover { color: #fff; }
  .toolbar-actions { display: flex; align-items: center; gap: .6rem; }
  .toolbar-actions a, .toolbar-actions button { padding: .6rem .85rem; border: 1px solid var(--border-dim); border-radius: 999px; background: rgba(255,255,255,.025); }
  .toolbar-actions button { cursor: pointer; }
  .certificate { width: min(100%, 920px); margin: 0 auto; padding: .85rem; background: linear-gradient(145deg, #7c5de7, #d8bd83 35%, #e4cfac 68%, #7c5de7); box-shadow: 0 26px 90px rgba(0,0,0,.38); }
  .certificate-frame { position: relative; padding: clamp(1.2rem, 4vw, 3rem); overflow: hidden; border: 1px solid rgba(87,54,118,.42); background: radial-gradient(ellipse at 50% 0%, #fffaf1, #f7ecdd 58%, #f4e9d9); color: #17121a; }
  .certificate-frame::before { position: absolute; inset: .42rem; border: 1px solid rgba(123,92,240,.45); content: ''; pointer-events: none; }
  .certificate-header { position: relative; z-index: 1; text-align: center; }
  .wordmark { margin: 0; color: #16131c; font: 800 .78rem ui-sans-serif, system-ui, sans-serif; letter-spacing: .55em; }
  .document-label { margin: .35rem 0 1.65rem; color: #9a8e84; font: 500 .54rem ui-sans-serif, system-ui, sans-serif; letter-spacing: .18em; text-transform: uppercase; }
  .certificate-kicker { margin: 0; color: #8570ab; font: 800 .64rem ui-sans-serif, system-ui, sans-serif; letter-spacing: .24em; text-transform: uppercase; }
  .certificate-header h1 { margin: .22rem 0 0; color: #17121a; font: italic 500 clamp(1.8rem, 4.6vw, 3.2rem)/1.05 Georgia, 'Times New Roman', serif; }
  .certificate-intro { max-width: 36rem; margin: .85rem auto 0; color: #716969; font: 400 .74rem/1.55 ui-sans-serif, system-ui, sans-serif; }
  .certificate-body { position: relative; z-index: 1; display: grid; grid-template-columns: minmax(120px, 190px) 1fr; align-items: center; gap: clamp(1rem, 3vw, 2rem); max-width: 700px; margin: 1.8rem auto 1.4rem; }
  .certificate-body.no-cover { grid-template-columns: minmax(0, 1fr); max-width: 620px; }
  .release-cover { display: block; width: 100%; aspect-ratio: 1; object-fit: cover; border: 1px solid rgba(40,32,39,.15); box-shadow: 0 9px 22px rgba(31,20,28,.12); }
  .certificate-fields { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 0 .9rem; margin: 0; }
  .field { min-width: 0; padding: .62rem 0 .5rem; border-bottom: 1px solid rgba(70,57,63,.2); }
  .field-wide { grid-column: 1 / -1; }
  .field dt { color: #877c79; font: 800 .5rem ui-sans-serif, system-ui, sans-serif; letter-spacing: .18em; text-transform: uppercase; }
  .field dd { overflow: hidden; margin: .28rem 0 0; color: #29232a; font: 600 .78rem/1.3 Georgia, 'Times New Roman', serif; text-overflow: ellipsis; }
  .field dd.mono { font: 500 .58rem/1.3 ui-monospace, SFMono-Regular, Menlo, monospace; }
  .certificate-footer { position: relative; z-index: 1; display: grid; grid-template-columns: 1fr auto 1fr; align-items: center; gap: 1rem; max-width: 700px; margin: 1rem auto 0; }
  .verified-date { display: grid; gap: .35rem; justify-items: center; color: #8d817c; font: 800 .45rem ui-sans-serif, system-ui, sans-serif; letter-spacing: .18em; text-align: center; text-transform: uppercase; }
  .verified-date strong { min-width: 9rem; padding-top: .35rem; border-top: 1px solid rgba(70,57,63,.35); color: #4a4145; font: 600 .62rem Georgia, 'Times New Roman', serif; letter-spacing: .08em; }
  .verification-seal { display: grid; width: 3.4rem; height: 3.4rem; place-items: center; border: 2px solid #9a4ed0; border-radius: 50%; color: #8a41bf; box-shadow: inset 0 0 0 4px rgba(154,78,208,.12); font-size: 1.4rem; transform: rotate(-8deg); }
  .verification-seal.verified::after { position: absolute; width: 4rem; height: 4rem; border: 1px dashed rgba(154,78,208,.65); border-radius: 50%; content: ''; }
  .certificate-notice { position: relative; z-index: 1; max-width: 700px; margin: 1.35rem auto 0; color: #827773; font: 400 .6rem/1.5 ui-sans-serif, system-ui, sans-serif; text-align: center; }
  .certificate-ref { position: relative; z-index: 1; margin: .8rem 0 0; color: #91867f; font: 800 .48rem ui-sans-serif, system-ui, sans-serif; letter-spacing: .3em; text-align: center; text-transform: uppercase; }
  .certificate-ref span { color: #a07bb9; }
  @media (max-width: 600px) {
    .certificate-page { padding: 1rem .7rem 2.5rem; }
    .certificate-toolbar { align-items: flex-start; flex-direction: column; }
    .toolbar-actions { width: 100%; flex-wrap: wrap; }
    .toolbar-actions a, .toolbar-actions button { flex: 1 1 auto; text-align: center; }
    .certificate { padding: .45rem; }
    .certificate-body { grid-template-columns: 1fr; justify-items: center; margin: 1.25rem auto; }
    .release-cover { width: min(45vw, 150px); }
    .certificate-fields { width: 100%; }
    .certificate-footer { gap: .45rem; }
    .verified-date strong { min-width: 0; }
    .verification-seal { width: 2.7rem; height: 2.7rem; }
    .verification-seal.verified::after { width: 3.2rem; height: 3.2rem; }
  }
  @media print {
    @page { size: A4 landscape; margin: 12mm; }
    :global(body) { background: #fff !important; }
    :global(.site-nav), :global(body > div > footer), .certificate-toolbar { display: none !important; }
    .certificate-page { min-height: auto; padding: 0; background: none; }
    .certificate { width: 100%; padding: .5rem; box-shadow: none; break-inside: avoid; }
    .certificate-frame { padding: 1.2rem 2rem; }
  }
</style>
