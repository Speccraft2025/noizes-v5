<script>
  import { enhance } from '$app/forms';
  import { refreshAll } from '$app/navigation';
  export let data;
  export let form;

  $: profile = data.profile ?? {};
  $: creatorRequest = data.creatorRequest;
  $: idTypes = data.idTypes ?? [];
  $: yearsActive = data.yearsActive ?? [];

  const ID_TYPE_LABELS = {
    national_id: 'National ID',
    passport: 'Passport',
    drivers_license: "Driver's license",
  };

  const MUSIC_PLATFORMS = [
    { value: 'spotify', label: 'Spotify', hosts: ['spotify.com'] },
    { value: 'youtube', label: 'YouTube', hosts: ['youtube.com', 'youtu.be'] },
    { value: 'apple-music', label: 'Apple Music', hosts: ['music.apple.com', 'itunes.apple.com'] },
    { value: 'soundcloud', label: 'SoundCloud', hosts: ['soundcloud.com'] },
    { value: 'audiomack', label: 'Audiomack', hosts: ['audiomack.com'] },
    { value: 'bandcamp', label: 'Bandcamp', hosts: ['bandcamp.com'] },
    { value: 'other', label: 'Other music link', hosts: [] },
  ];

  const SOCIAL_PLATFORMS = [
    { value: 'instagram', label: 'Instagram', hosts: ['instagram.com'] },
    { value: 'tiktok', label: 'TikTok', hosts: ['tiktok.com'] },
    { value: 'x', label: 'X', hosts: ['x.com', 'twitter.com'] },
    { value: 'facebook', label: 'Facebook', hosts: ['facebook.com', 'fb.com'] },
    { value: 'website', label: 'Website', hosts: [] },
    { value: 'other', label: 'Other social link', hosts: [] },
  ];

  let nextLinkId = 0;

  function makeLinkRow(platform, url = '') {
    return { id: `profile-link-${nextLinkId++}`, platform, url };
  }

  function platformForUrl(value, options) {
    try {
      const hostname = new URL(/^https?:\/\//i.test(value) ? value : `https://${value}`).hostname.toLowerCase();
      return options.find((option) => option.hosts.some((host) => hostname === host || hostname.endsWith(`.${host}`)))?.value ?? options[options.length - 1].value;
    } catch {
      return options[options.length - 1].value;
    }
  }

  function initialLinkRows(values, options) {
    const rows = (Array.isArray(values) ? values : [])
      .filter((value) => typeof value === 'string' && value.trim())
      .map((url) => makeLinkRow(platformForUrl(url, options), url));
    return rows.length ? rows : [makeLinkRow(options[0].value)];
  }

  let musicLinks = initialLinkRows(data.profile?.music_links, MUSIC_PLATFORMS);
  let socialLinks = initialLinkRows(data.profile?.social_links, SOCIAL_PLATFORMS);

  function serializeLinks(rows) {
    return rows.map((row) => row.url.trim()).filter(Boolean).join('\n');
  }

  function updateLink(group, id, key, value) {
    const rows = group === 'music' ? musicLinks : socialLinks;
    const updated = rows.map((row) => row.id === id ? { ...row, [key]: value } : row);
    if (group === 'music') musicLinks = updated;
    else socialLinks = updated;
  }

  function addLink(group) {
    if (group === 'music') {
      if (musicLinks.length >= 5) return;
      musicLinks = [...musicLinks, makeLinkRow(MUSIC_PLATFORMS[0].value)];
    } else {
      if (socialLinks.length >= 5) return;
      socialLinks = [...socialLinks, makeLinkRow(SOCIAL_PLATFORMS[0].value)];
    }
  }

  function removeLink(group, id) {
    if (group === 'music') musicLinks = musicLinks.filter((row) => row.id !== id);
    else socialLinks = socialLinks.filter((row) => row.id !== id);
  }

  let savingProfile = false;
  let submittingCreator = false;
</script>

<svelte:head><title>Account Settings — Noizes</title></svelte:head>

<div class="max-w-3xl mx-auto px-6 py-12">
  <div class="mb-8">
    <p class="t-caption mb-2">Your account</p>
    <h1 class="text-3xl font-black text-white mb-2">Account Settings</h1>
    <p class="text-sm" style="color: var(--ink-muted);">Manage your profile, links, and account type.</p>
  </div>

  {#if profile.role === 'creator' && profile.kyc_status === 'approved'}
    <a class="btn-spectral rounded-full px-5 py-3 inline-flex mb-6" href="/studio">Bake a new .nz →</a>
  {:else if data.reservation}
    <a class="btn-ghost rounded-full px-4 py-2 inline-flex mb-6" href="#creator">Creator verification · {data.reservation} ↓</a>
  {/if}
  <section class="glass rounded-2xl p-6 mb-8">
    <div class="flex items-center justify-between gap-4 mb-5">
      <div>
        <h2 class="text-lg font-bold text-white">Profile</h2>
        <p class="text-xs mt-1" style="color: var(--ink-muted);">Your account starts as a Collector. Creator applications are reviewed before access is granted.</p>
      </div>
      <span class="text-xs font-mono px-3 py-1.5 rounded-full shrink-0"
        style="background: rgba(123,92,240,0.12); color: #b6a6ff; border: 1px solid rgba(123,92,240,0.24);">
        {profile.role === 'creator' ? '◈ Creator' : '◉ Collector'}
      </span>
    </div>

    {#if form?.profileSaved}
      <p class="rounded-xl px-4 py-3 mb-4 text-sm" style="background: rgba(74,222,128,0.08); color: #86efac;">Profile saved.</p>
    {/if}
    {#if form?.profileError}
      <p class="rounded-xl px-4 py-3 mb-4 text-sm" style="background: rgba(248,113,113,0.1); color: #f87171;">{form.profileError}</p>
    {/if}

    <form method="POST" action="?/saveProfile"
      use:enhance={() => { savingProfile = true; return async ({ update }) => { savingProfile = false; await update(); await refreshAll(); }; }}
      class="space-y-4">
      <div>
        <label for="display_name" class="label-dark">Display name</label>
        <input id="display_name" name="display_name" type="text" required maxlength="80" class="input-dark w-full rounded-xl" value={profile.display_name ?? ''} />
      </div>
      <div class="grid md:grid-cols-2 gap-4">
        <div>
          <label for="account_email" class="label-dark">Email</label>
          <input id="account_email" type="email" readonly class="input-dark w-full rounded-xl opacity-70" value={data.user?.email ?? ''} />
        </div>
        <div>
          <label for="location" class="label-dark">Location</label>
          <input id="location" name="location" type="text" maxlength="100" class="input-dark w-full rounded-xl" placeholder="City or country" value={profile.location ?? ''} />
        </div>
      </div>
      <div>
        <label for="bio" class="label-dark">Bio</label>
        <textarea id="bio" name="bio" rows="3" maxlength="600" class="input-dark w-full rounded-xl" placeholder="A short introduction">{profile.bio ?? ''}</textarea>
      </div>
      <div class="grid md:grid-cols-2 gap-4">
        <div>
          <span class="label-dark block">Music platform links</span>
          <div class="profile-link-list">
            {#each musicLinks as link (link.id)}
              <div class="profile-link-row">
                <select aria-label="Music platform" class="input-dark rounded-xl" value={link.platform} on:change={(event) => updateLink('music', link.id, 'platform', event.currentTarget.value)}>
                  {#each MUSIC_PLATFORMS as platform}<option value={platform.value}>{platform.label}</option>{/each}
                </select>
                <input aria-label={`Paste your ${MUSIC_PLATFORMS.find((platform) => platform.value === link.platform)?.label ?? 'music'} link`} type="text" inputmode="url" maxlength="300" class="input-dark rounded-xl" placeholder={`Paste your ${MUSIC_PLATFORMS.find((platform) => platform.value === link.platform)?.label ?? 'music'} link`} value={link.url} on:input={(event) => updateLink('music', link.id, 'url', event.currentTarget.value)} />
                <button type="button" class="remove-profile-link" aria-label="Remove music link" on:click={() => removeLink('music', link.id)}>×</button>
              </div>
            {/each}
            <button type="button" class="add-profile-link" on:click={() => addLink('music')} disabled={musicLinks.length >= 5}>+ Add music link</button>
            <p class="profile-link-hint">Choose a service, then paste your artist or profile URL. Up to five.</p>
          </div>
          <input id="profile_music_links" type="hidden" name="music_links" value={serializeLinks(musicLinks)} />
        </div>
        <div>
          <span class="label-dark block">Social links</span>
          <div class="profile-link-list">
            {#each socialLinks as link (link.id)}
              <div class="profile-link-row">
                <select aria-label="Social platform" class="input-dark rounded-xl" value={link.platform} on:change={(event) => updateLink('social', link.id, 'platform', event.currentTarget.value)}>
                  {#each SOCIAL_PLATFORMS as platform}<option value={platform.value}>{platform.label}</option>{/each}
                </select>
                <input aria-label={`Paste your ${SOCIAL_PLATFORMS.find((platform) => platform.value === link.platform)?.label ?? 'social'} link`} type="text" inputmode="url" maxlength="300" class="input-dark rounded-xl" placeholder={`Paste your ${SOCIAL_PLATFORMS.find((platform) => platform.value === link.platform)?.label ?? 'social'} link`} value={link.url} on:input={(event) => updateLink('social', link.id, 'url', event.currentTarget.value)} />
                <button type="button" class="remove-profile-link" aria-label="Remove social link" on:click={() => removeLink('social', link.id)}>×</button>
              </div>
            {/each}
            <button type="button" class="add-profile-link" on:click={() => addLink('social')} disabled={socialLinks.length >= 5}>+ Add social link</button>
            <p class="profile-link-hint">Instagram and TikTok appear first. Up to five.</p>
          </div>
          <input id="profile_social_links" type="hidden" name="social_links" value={serializeLinks(socialLinks)} />
        </div>
      </div>
      <button type="submit" class="btn-spectral rounded-full py-2.5 px-6 text-sm font-bold" disabled={savingProfile}>
        {savingProfile ? 'Saving…' : 'Save profile'}
      </button>
    </form>
  </section>

  <section id="creator" class="glass rounded-2xl p-6 scroll-mt-24">
    <div class="mb-5">
      <p class="t-caption mb-2" style="color: #b6a6ff;">Creator account</p>
      {#if data.reservation}
        <h2 class="text-xl font-bold text-white mb-2">{data.reservation} · Profile claimed</h2>
        <p class="text-sm">Your reservation is linked. Edit your public profile above. Only enter private identity details in the verification form.</p>
      {:else}
      <h2 class="text-xl font-bold text-white mb-2">Request Creator access</h2>
      <p class="text-sm" style="color: var(--ink-muted);">Tell us about your artist identity and submit KYC details. A Noizes reviewer must approve the request before your account can publish.</p>
      {/if}
    </div>

    {#if profile.role === 'creator' && profile.kyc_status === 'approved'}
      <div class="rounded-xl p-5" style="background: rgba(74,222,128,0.08); border: 1px solid rgba(74,222,128,0.2);">
        <p class="font-bold text-white mb-1">Creator access is active.</p>
        <p class="text-sm mb-4" style="color: var(--ink-muted);">You can now bake a new .nz in Studio and publish it on the Exchange.</p>
        <a href="/studio" class="btn-spectral rounded-full py-2 px-5 text-sm inline-flex">Open Studio →</a>
      </div>
    {:else if creatorRequest?.status === 'pending' || profile.kyc_status === 'pending' || form?.creatorSubmitted}
      <div class="rounded-xl p-5" style="background: rgba(123,92,240,0.08); border: 1px solid rgba(123,92,240,0.25);">
        <p class="font-bold text-white mb-1">Your Creator request is under review.</p>
        <p class="text-sm" style="color: var(--ink-muted);">Refresh to check the decision. Once approved, you can open Studio and publish.</p>
        <button type="button" on:click={() => window.location.reload()} class="underline text-white text-sm">Check status</button>
      </div>
    {:else if creatorRequest?.status === 'approved'}
      <div class="rounded-xl p-5" style="background: rgba(123,92,240,0.08); border: 1px solid rgba(123,92,240,0.25);">
        <p class="font-bold text-white mb-1">Your request was approved.</p>
        <p class="text-sm" style="color: var(--ink-muted);">Your account is being updated. Refresh this page in a moment or contact support if Creator access does not appear.</p>
      </div>

    {:else}
      {#if creatorRequest?.status === 'rejected'}
        <div class="rounded-xl px-5 py-4 mb-5 text-sm" style="background: rgba(248,113,113,0.08); border: 1px solid rgba(248,113,113,0.25);">
          <strong class="text-white block mb-1">Your previous request was not approved.</strong>
          <span style="color: var(--ink-muted);">{creatorRequest.reject_reason || 'Update your details and submit again for review.'}</span>
        </div>
      {/if}
      {#if form?.creatorError}
        <p class="rounded-xl px-4 py-3 mb-4 text-sm" style="background: rgba(248,113,113,0.1); color: #f87171;">{form.creatorError}</p>
      {/if}

      <form method="POST" action="?/submitCreator" enctype="multipart/form-data"
        use:enhance={() => { submittingCreator = true; return async ({ update }) => { submittingCreator = false; await update(); await refreshAll(); }; }}
        class="space-y-5">
        <div>
          <label for="full_name" class="label-dark">Full legal name</label>
          <input id="full_name" name="full_name" type="text" required maxlength="200" class="input-dark w-full rounded-xl" placeholder="As it appears on your ID" />
        </div>
        <div class="grid md:grid-cols-2 gap-4">
          <div>
            <label for="country" class="label-dark">Country</label>
            <input id="country" name="country" type="text" required maxlength="100" class="input-dark w-full rounded-xl" placeholder="e.g. Kenya" />
          </div>
          <div>
            <label for="id_type" class="label-dark">ID type</label>
            <select id="id_type" name="id_type" required class="input-dark w-full rounded-xl">
              {#each idTypes as type}<option value={type}>{ID_TYPE_LABELS[type] ?? type}</option>{/each}
            </select>
          </div>
        </div>
        <div>
          <label for="id_number" class="label-dark">ID number</label>
          <input id="id_number" name="id_number" type="text" required maxlength="50" class="input-dark w-full rounded-xl" placeholder="Document number" />
        </div>

        <div class="pt-4 border-t" style="border-color: var(--border-dim);">
          <p class="t-caption mb-1" style="color: #b6a6ff;">Artist profile</p>
          <p class="text-xs mb-4" style="color: var(--ink-muted);">We review your legal identity and public music presence together.</p>
          <div class="grid md:grid-cols-2 gap-4 mb-4">
            <div>
              <label for="artist_name" class="label-dark">Artist / stage name</label>
              <input id="artist_name" name="artist_name" type="text" required maxlength="100" class="input-dark w-full rounded-xl" placeholder="Name on your releases" value={data.reservation ?? profile.display_name ?? ''} />
            </div>
            <div>
              <label for="years_active" class="label-dark">Years active</label>
              <select id="years_active" name="years_active" required class="input-dark w-full rounded-xl">
                {#each yearsActive as years}<option value={years}>{years} {years === '<1' ? 'year' : 'years'}</option>{/each}
              </select>
            </div>
          </div>
          <div class="mb-4">
            <label for="creator_music_links" class="label-dark">Music platform links <span style="color:#b6a6ff">*</span></label>
            <textarea id="creator_music_links" name="music_links" rows="3" required class="input-dark w-full rounded-xl text-sm" placeholder="Spotify, Apple Music, YouTube, Audiomack, SoundCloud — one per line">{profile.music_links?.join('\n') ?? ''}</textarea>
          </div>
          <div>
            <label for="creator_social_links" class="label-dark">Social links <span class="text-xs font-normal" style="color:var(--ink-muted)">(optional)</span></label>
            <textarea id="creator_social_links" name="social_links" rows="2" class="input-dark w-full rounded-xl text-sm" placeholder="Instagram, TikTok, X — one per line">{profile.social_links?.join('\n') ?? ''}</textarea>
          </div>
        </div>

        <div class="grid md:grid-cols-2 gap-4">
          <div>
            <label for="id_document" class="label-dark">Photo of your ID</label>
            <input id="id_document" name="id_document" type="file" accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp" required class="input-dark w-full rounded-xl text-xs" />
          </div>
          <div>
            <label for="selfie" class="label-dark">Selfie holding your ID</label>
            <input id="selfie" name="selfie" type="file" accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp" required class="input-dark w-full rounded-xl text-xs" />
          </div>
        </div>
        <p class="text-xs" style="color: var(--ink-muted);">
          Use JPG, PNG or WebP and keep both files under 4 MB combined. Your documents are stored privately and only visible to the Noizes review team.
        </p>
        <div class="space-y-3 text-sm leading-relaxed text-zinc-300">
          <p>Speccraft Media Ltd. uses these details to check identity, authority and fraud risk. Your ID, selfie and application links go to authorised reviewers. They are separate from your public profile. Verification is required to publish. You can keep using a Collector account without it.</p>
          <p>Netlify and Supabase process this information outside Kenya, including in the US and Sweden. Read the <a class="underline" href="/legal/privacy" target="_blank" rel="noreferrer">Privacy Policy</a> for retention, safeguards and your rights. For questions or withdrawal, contact privacy@noizes.xyz.</p>
          <label class="block"><input type="checkbox" name="authority" required value="yes" /> I am at least 18, authorised to represent this artist and agree to the <a class="underline" href="/legal/creator" target="_blank" rel="noreferrer">Creator Agreement</a>.</label>
          <label class="block"><input type="checkbox" name="identity_consent" required value="yes" /> I consent to Noizes processing my ID and selfie for this review, including processing outside Kenya.</label>
        </div>
        <button type="submit" class="btn-spectral w-full py-3 rounded-xl font-bold text-sm" disabled={submittingCreator}>
          {submittingCreator ? 'Uploading application…' : 'Submit Creator request for review'}
        </button>
      </form>
    {/if}
  </section>
</div>

<style>
  .profile-link-list { display: flex; flex-direction: column; gap: 8px; }
  .profile-link-row { display: grid; grid-template-columns: minmax(112px, .82fr) minmax(0, 1.7fr) 34px; gap: 7px; }
  .profile-link-row select, .profile-link-row input { width: 100%; min-width: 0; min-height: 42px; padding: 0 11px; font-size: .78rem; }
  .remove-profile-link { border: 1px solid var(--border-dim); border-radius: 10px; color: var(--ink-muted); background: rgba(255,255,255,.025); font-size: 1.2rem; line-height: 1; cursor: pointer; }
  .remove-profile-link:hover { color: #fff; border-color: rgba(248,113,113,.4); }
  .add-profile-link { align-self: flex-start; padding: 5px 2px; border: 0; background: none; color: #b6a6ff; font: inherit; font-size: .75rem; font-weight: 600; cursor: pointer; }
  .add-profile-link:disabled { color: var(--ink-muted); cursor: default; }
  .profile-link-hint { margin: -2px 0 0; color: var(--ink-muted); font-size: .68rem; line-height: 1.4; }
  @media (max-width: 520px) {
    .profile-link-row { grid-template-columns: minmax(0, 1fr) 34px; }
    .profile-link-row select { grid-column: 1; }
    .profile-link-row input { grid-column: 1; grid-row: 2; }
    .profile-link-row .remove-profile-link { grid-column: 2; grid-row: 1 / span 2; }
  }
</style>
