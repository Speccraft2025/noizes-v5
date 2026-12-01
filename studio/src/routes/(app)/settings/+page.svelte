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
          <label for="profile_music_links" class="label-dark">Music platform links</label>
          <textarea id="profile_music_links" name="music_links" rows="4" class="input-dark w-full rounded-xl text-sm" placeholder="Spotify, Apple Music, YouTube — one per line">{profile.music_links?.join('\n') ?? ''}</textarea>
        </div>
        <div>
          <label for="profile_social_links" class="label-dark">Social links</label>
          <textarea id="profile_social_links" name="social_links" rows="4" class="input-dark w-full rounded-xl text-sm" placeholder="Instagram, TikTok, X — one per line">{profile.social_links?.join('\n') ?? ''}</textarea>
        </div>
      </div>
      <button type="submit" class="btn-spectral rounded-full py-2.5 px-6 text-sm font-bold" disabled={savingProfile}>
        {savingProfile ? 'Saving…' : 'Save profile'}
      </button>
    </form>
  </section>

  <section class="glass rounded-2xl p-6">
    <div class="mb-5">
      <p class="t-caption mb-2" style="color: #b6a6ff;">Creator account</p>
      <h2 class="text-xl font-bold text-white mb-2">Request Creator access</h2>
      <p class="text-sm" style="color: var(--ink-muted);">Tell us about your artist identity and submit KYC details. A Noizes reviewer must approve the request before your account can publish.</p>
    </div>

    {#if profile.role === 'creator'}
      <div class="rounded-xl p-5" style="background: rgba(74,222,128,0.08); border: 1px solid rgba(74,222,128,0.2);">
        <p class="font-bold text-white mb-1">Creator access is active.</p>
        <p class="text-sm mb-4" style="color: var(--ink-muted);">Your account type and existing Creator tools remain enabled.</p>
        <a href="/studio" class="btn-spectral rounded-full py-2 px-5 text-sm inline-flex">Open Studio →</a>
      </div>
    {:else if creatorRequest?.status === 'pending' || form?.creatorSubmitted}
      <div class="rounded-xl p-5" style="background: rgba(123,92,240,0.08); border: 1px solid rgba(123,92,240,0.25);">
        <p class="font-bold text-white mb-1">Your Creator request is under review.</p>
        <p class="text-sm" style="color: var(--ink-muted);">We’ll update your account type when the review is complete.</p>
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
              <input id="artist_name" name="artist_name" type="text" required maxlength="100" class="input-dark w-full rounded-xl" placeholder="Name on your releases" value={profile.display_name ?? ''} />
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
          Use JPG, PNG or WebP and keep both files under 5MB combined. Your documents are stored privately and only visible to the Noizes review team.
        </p>
        <button type="submit" class="btn-spectral w-full py-3 rounded-xl font-bold text-sm" disabled={submittingCreator}>
          {submittingCreator ? 'Uploading application…' : 'Submit Creator request for review'}
        </button>
      </form>
    {/if}
  </section>
</div>
