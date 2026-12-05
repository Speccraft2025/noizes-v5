<script>
  export let data;
  $: notifications = data.notifications ?? [];
  $: loadError = data.loadError ?? null;
  $: unreadCount = notifications.filter((notification) => !notification.read_at).length;

  const labels = {
    offer_submitted: 'Collector Market',
    offer_updated: 'Collector Market',
    offer_accepted: 'Collector Market',
    offer_declined: 'Collector Market',
    offer_superseded: 'Collector Market',
    offer_expired: 'Collector Market',
    offer_withdrawn: 'Collector Market',
    resale_completed: 'Ownership update',
  };

  function dateLabel(value) {
    return new Date(value).toLocaleString('en-KE', { dateStyle: 'medium', timeStyle: 'short' });
  }
</script>

<svelte:head><title>Notifications — Noizes</title></svelte:head>

<main class="inbox">
  <header class="inbox-header">
    <div>
      <p class="eyebrow">Your account</p>
      <h1>Notifications</h1>
      <p class="lede">Offer and ownership updates for your collection.</p>
    </div>
    {#if unreadCount}
      <form method="POST" action="?/markAllRead">
        <button class="mark-all" type="submit">Mark all read</button>
      </form>
    {/if}
  </header>

  {#if loadError}
    <p class="notice" role="alert">{loadError}</p>
  {:else if notifications.length}
    <div class="notification-list">
      {#each notifications as notification (notification.id)}
        <article class:unread={!notification.read_at}>
          <div class="copy">
            <p class="category">{labels[notification.type] ?? 'Noizes update'}</p>
            <h2>{notification.title}</h2>
            <p class="body">{notification.body}</p>
            <time datetime={notification.created_at}>{dateLabel(notification.created_at)}</time>
          </div>
          <form method="POST" action="?/open">
            <input type="hidden" name="notification_id" value={notification.id} />
            <button class="open" type="submit">Open update <span aria-hidden="true">→</span></button>
          </form>
        </article>
      {/each}
    </div>
  {:else}
    <section class="empty">
      <span aria-hidden="true">◉</span>
      <h2>You’re up to date</h2>
      <p>Offers, replies, and ownership changes will appear here.</p>
    </section>
  {/if}
</main>

<style>
  .inbox { width: min(100% - 36px, 1040px); margin: 0 auto; padding: clamp(38px, 7vw, 82px) 0 96px; color: #f7f5fb; }
  .inbox-header { display: flex; align-items: end; justify-content: space-between; gap: 24px; margin-bottom: 34px; }
  .eyebrow, .category { margin: 0 0 9px; color: #aa91ed; font-size: .7rem; font-weight: 800; letter-spacing: .16em; text-transform: uppercase; }
  h1 { margin: 0; font-size: clamp(2.7rem, 7vw, 5rem); line-height: .98; letter-spacing: -.055em; }
  .lede { margin: 13px 0 0; color: #a9a3b5; font-size: 1rem; }
  .notification-list { display: grid; gap: 12px; }
  article { display: flex; align-items: center; justify-content: space-between; gap: 24px; padding: 22px 24px; border: 1px solid rgba(255,255,255,.1); border-radius: 18px; background: rgba(17,16,24,.72); }
  article.unread { border-color: rgba(123,92,240,.42); background: linear-gradient(115deg, rgba(123,92,240,.1), rgba(17,16,24,.85) 46%); }
  .copy { min-width: 0; }
  .category { margin-bottom: 7px; font-size: .62rem; }
  h2 { margin: 0; font-size: 1.12rem; font-weight: 750; letter-spacing: -.02em; }
  .body { margin: 8px 0 11px; color: #c3bdce; line-height: 1.55; }
  time { color: #807a8b; font-size: .76rem; }
  .open, .mark-all { display: inline-flex; align-items: center; justify-content: center; gap: 8px; min-height: 40px; padding: 0 16px; border: 1px solid rgba(123,92,240,.42); border-radius: 999px; background: rgba(123,92,240,.14); color: #d4c8ff; font: inherit; font-size: .8rem; font-weight: 700; white-space: nowrap; cursor: pointer; }
  .open:hover, .mark-all:hover { background: rgba(123,92,240,.24); color: #fff; }
  .notice { padding: 15px 18px; border: 1px solid rgba(248,113,113,.32); border-radius: 14px; color: #fecaca; }
  .empty { display: grid; justify-items: center; padding: 72px 24px; border: 1px dashed rgba(255,255,255,.15); border-radius: 20px; text-align: center; }
  .empty > span { color: #9b7cf7; font-size: 1.5rem; }
  .empty h2 { margin-top: 15px; font-size: 1.35rem; }
  .empty p { margin: 8px 0 0; color: #9d97a9; }
  @media (max-width: 620px) {
    .inbox { width: min(100% - 28px, 1040px); }
    .inbox-header { align-items: start; flex-direction: column; margin-bottom: 25px; }
    article { align-items: start; flex-direction: column; gap: 16px; padding: 19px; }
  }
</style>
