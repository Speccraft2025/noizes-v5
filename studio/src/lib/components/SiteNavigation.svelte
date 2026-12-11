<script>
  import { onMount } from 'svelte';
  import { afterNavigate } from '$app/navigation';
  import { page } from '$app/state';

  export let user = null;
  export let profile = null;
  export let unreadNotifications = 0;
  export let compact = false;

  let menuOpen = false;
  let menuToggle;
  let notificationCount = unreadNotifications;
  let lastServerCount = unreadNotifications;
  $: if (unreadNotifications !== lastServerCount) {
    lastServerCount = unreadNotifications;
    notificationCount = unreadNotifications;
  }
  $: isCreator = profile?.role === 'creator';
  $: isAdmin = profile?.is_admin === true;
  $: visibleItems = navItems.filter((item) => (!item.creatorOnly || isCreator) && (!item.signedInOnly || Boolean(user)));

  const navItems = [
    { label: 'Studio', href: '/studio', icon: '◈', creatorOnly: true },
    { label: 'Exchange', href: '/exchange', icon: '⬡' },
    { label: 'Collection', href: '/collection', icon: '◉', signedInOnly: true },
    { label: 'Open .nz', href: '/open', icon: '⬟' },
    { label: 'Account', href: '/settings', icon: '⚙', signedInOnly: true },
    { label: 'Notifications', href: '/notifications', icon: '◉', signedInOnly: true, notifications: true },
  ];

  afterNavigate(() => {
    menuOpen = false;
  });

  onMount(() => {
    if (!user) return;
    let active = true;

    async function refreshNotificationCount() {
      try {
        const response = await fetch('/notifications/unread-count');
        if (!response.ok) return;
        const result = await response.json();
        if (active && Number.isFinite(result.count)) notificationCount = result.count;
      } catch {
        // Keep the last known badge count when a background refresh fails.
      }
    }

    refreshNotificationCount();
    const timer = setInterval(refreshNotificationCount, 30000);
    const onFocus = () => refreshNotificationCount();
    window.addEventListener('focus', onFocus);
    return () => {
      active = false;
      clearInterval(timer);
      window.removeEventListener('focus', onFocus);
    };
  });

  function isActive(href) {
    return page.url.pathname === href || page.url.pathname.startsWith(`${href}/`);
  }

  function handleKeydown(event) {
    if (event.key !== 'Escape' || !menuOpen) return;
    menuOpen = false;
    menuToggle?.focus();
  }
</script>

<svelte:window on:keydown={handleKeydown} />

<header class="site-nav" class:site-nav-compact={compact}>
  <div class="site-nav-inner">
    {#if !compact}
      <a href="/" class="site-brand" aria-label="Noizes home">
        <img src="/logo-wordmark.png" alt="NOIZES" />
      </a>
    {/if}

    <nav class="site-nav-links" aria-label="Main navigation">
      {#each visibleItems as item}
        <a href={item.href} class:active={isActive(item.href)} aria-current={isActive(item.href) ? 'page' : undefined}>
          <span aria-hidden="true">{item.icon}</span>{item.label}
          {#if item.notifications && notificationCount > 0}
            <span class="notification-count" aria-label={`${notificationCount} unread`}>{notificationCount > 99 ? '99+' : notificationCount}</span>
          {/if}
        </a>
      {/each}
    </nav>

    <div class="site-nav-account">
      {#if user}
        {#if isAdmin}<a href="/admin" class="admin-link">⬟ Admin</a>{/if}
        <span class="account-role">{isCreator ? '◈ Creator' : '◉ Collector'}</span>
        <span class="account-name">{profile?.display_name || user.email?.split('@')[0]}</span>
        <a href="/auth/logout" class="account-action">Sign out</a>
      {:else}
        <a href="/auth/login" class="account-action">Sign in</a>
        <a href="/auth/signup" class="account-primary">Sign up</a>
      {/if}
    </div>

    <button
      bind:this={menuToggle}
      class="site-nav-toggle"
      type="button"
      aria-label={menuOpen ? 'Close navigation menu' : 'Open navigation menu'}
      aria-expanded={menuOpen}
      aria-controls="site-mobile-menu"
      on:click={() => menuOpen = !menuOpen}
    >
      <span></span><span></span><span></span>
    </button>
  </div>

  <nav class="site-mobile-menu" id="site-mobile-menu" aria-label="Main navigation" hidden={!menuOpen}>
    {#each visibleItems as item}
      <a href={item.href} class:active={isActive(item.href)} aria-current={isActive(item.href) ? 'page' : undefined}>
        <span aria-hidden="true">{item.icon}</span>{item.label}
        {#if item.notifications && notificationCount > 0}
          <span class="notification-count" aria-label={`${notificationCount} unread`}>{notificationCount > 99 ? '99+' : notificationCount}</span>
        {/if}
      </a>
    {/each}
    <div class="site-mobile-account">
      {#if user}
        {#if isAdmin}<a href="/admin">⬟ Admin</a>{/if}
        <span>{profile?.display_name || user.email?.split('@')[0]} · {isCreator ? 'Creator' : 'Collector'}</span>
        <a href="/auth/logout">Sign out</a>
      {:else}
        <a href="/auth/login">Sign in</a>
        <a href="/auth/signup">Sign up</a>
      {/if}
    </div>
  </nav>
</header>

<style>
  .site-nav {
    position: sticky;
    top: 0;
    z-index: 100;
    border-bottom: 1px solid var(--border-dim);
    background: rgba(3, 3, 3, 0.94);
    backdrop-filter: blur(20px);
    -webkit-backdrop-filter: blur(20px);
  }

  .site-nav-inner {
    box-sizing: border-box;
    width: min(100%, 1440px);
    min-height: 56px;
    margin: 0 auto;
    padding: 0 24px;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 18px;
  }

  .site-brand { display: inline-flex; align-items: center; flex: 0 0 auto; }
  .site-brand img { display: block; width: auto; height: 28px; }
  .site-nav-links, .site-nav-account { display: flex; align-items: center; }
  .site-nav-links { gap: 2px; }
  .site-nav-links a, .site-mobile-menu > a {
    display: inline-flex;
    align-items: center;
    gap: 7px;
    border: 1px solid transparent;
    border-radius: 999px;
    color: var(--ink-tertiary);
    font-size: 0.78rem;
    font-weight: 650;
    text-decoration: none;
    white-space: nowrap;
    transition: color .18s ease, background .18s ease, border-color .18s ease;
  }
  .site-nav-links a { padding: 7px 10px; }
  .site-nav-links a span, .site-mobile-menu > a span { opacity: .68; font-size: .75rem; }
  .site-nav-links a .notification-count, .site-mobile-menu > a .notification-count {
    min-width: 18px;
    height: 18px;
    margin-left: 1px;
    padding: 0 5px;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    border-radius: 999px;
    background: #7B5CF0;
    color: #fff;
    opacity: 1;
    font-size: .62rem;
    font-weight: 800;
    line-height: 1;
  }
  .site-nav-links a:hover, .site-mobile-menu > a:hover { color: #fff; }
  .site-nav-links a.active, .site-mobile-menu > a.active {
    color: #fff;
    background: rgba(123, 92, 240, .15);
    border-color: rgba(123, 92, 240, .28);
  }

  .site-nav-account { gap: 10px; flex: 0 0 auto; }
  .account-role, .admin-link {
    padding: 5px 8px;
    border-radius: 999px;
    font: 600 .65rem ui-monospace, SFMono-Regular, Menlo, monospace;
    white-space: nowrap;
  }
  .account-role { color: var(--ink-muted); background: rgba(255,255,255,.05); }
  .admin-link { color: #F04BD8; background: rgba(240,75,216,.1); border: 1px solid rgba(240,75,216,.25); text-decoration: none; }
  .account-name { max-width: 140px; overflow: hidden; color: var(--ink-secondary); font-size: .76rem; font-weight: 650; text-overflow: ellipsis; white-space: nowrap; }
  .account-action, .account-primary {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    padding: 7px 12px;
    border-radius: 999px;
    color: var(--ink-secondary);
    font-size: .76rem;
    font-weight: 650;
    text-decoration: none;
    white-space: nowrap;
  }
  .account-action:hover { color: #fff; background: rgba(255,255,255,.06); }
  .account-primary { color: #fff; background: linear-gradient(135deg, #7B5CF0, #4B6BF0); }
  .site-nav-toggle, .site-mobile-menu { display: none; }
  .site-nav-compact .site-nav-inner { justify-content: flex-end; }
  .site-nav-compact .site-nav-links, .site-nav-compact .site-nav-account { display: none; }
  .site-nav-compact .site-nav-toggle {
    display: flex; width: 44px; height: 44px; flex-direction: column; align-items: center;
    justify-content: center; gap: 5px; flex: 0 0 auto; border: 1px solid var(--border-dim);
    border-radius: 12px; background: rgba(255,255,255,.04); cursor: pointer;
  }
  .site-nav-compact .site-nav-toggle span { width: 15px; height: 1px; background: #aaa; }
  .site-nav-compact .site-mobile-menu:not([hidden]) {
    display: flex; flex-direction: column; gap: 4px; padding: 10px 18px 14px;
    border-top: 1px solid var(--border-dim); background: rgba(3,3,3,.98);
  }
  .site-mobile-menu[hidden] { display: none !important; }
  .site-mobile-menu > a { padding: 10px 12px; border-radius: 12px; color: var(--ink-secondary); }
  .site-mobile-account { display: flex; flex-direction: column; gap: 3px; margin-top: 6px; padding-top: 8px; border-top: 1px solid var(--border-dim); }
  .site-mobile-account > * { padding: 8px 12px; color: var(--ink-muted); font-size: .8rem; text-decoration: none; }
  .site-mobile-account a { color: #b6a6ff; }

  @media (max-width: 1050px) {
    .site-nav-inner { padding: 0 18px; gap: 12px; }
    .site-nav-links { display: none; }
    .site-nav-account { display: none; }
    .site-nav-toggle {
      width: 44px;
      height: 44px;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      gap: 5px;
      flex: 0 0 auto;
      border: 1px solid var(--border-dim);
      border-radius: 12px;
      background: rgba(255,255,255,.04);
      cursor: pointer;
    }
    .site-nav-toggle span { width: 15px; height: 1px; background: #aaa; }
    .site-mobile-menu {
      display: flex;
      flex-direction: column;
      gap: 4px;
      padding: 10px 18px 14px;
      border-top: 1px solid var(--border-dim);
      background: rgba(3,3,3,.98);
    }
    .site-mobile-menu[hidden] { display: none; }
    .site-mobile-menu > a { padding: 10px 12px; border-radius: 12px; color: var(--ink-secondary); }
    .site-mobile-account { display: flex; flex-direction: column; gap: 3px; margin-top: 6px; padding-top: 8px; border-top: 1px solid var(--border-dim); }
    .site-mobile-account > * { padding: 8px 12px; color: var(--ink-muted); font-size: .8rem; text-decoration: none; }
    .site-mobile-account a { color: #b6a6ff; }
  }

  @media (max-width: 520px) {
    .site-nav-inner { min-height: 52px; padding: 0 14px; }
    .site-brand img { height: 24px; }
    .account-role, .account-name, .admin-link { display: none; }
    .account-action, .account-primary { padding: 7px 9px; font-size: .72rem; }
  }
</style>
