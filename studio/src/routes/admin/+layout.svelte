<script>
  import { page } from '$app/state';
  import WaveCanvas from '#lib/components/WaveCanvas.svelte';
  let menuOpen = false;
  let menuToggle;

  const nav = [
    { href: '/admin',          label: 'Overview',  icon: '◎' },
    { href: '/admin/exchange',  label: 'Exchange',  icon: '⬡' },
    { href: '/admin/waitlist', label: 'Waitlist archive',  icon: '◉' },
    { href: '/admin/users',    label: 'Users',     icon: '◈' },
    { href: "/admin/claims", label: "Creator claims", icon: "◇" },
    { href: '/admin/kyc',      label: 'KYC',       icon: '⬡' },
    { href: '/admin/notes',    label: 'Notes',     icon: '✎' },
    { href: '/admin/payments', label: 'Payments',  icon: '¤' },
  ];

  function handleKeydown(event) {
    if (event.key !== 'Escape' || !menuOpen) return;
    menuOpen = false;
    menuToggle?.focus();
  }
</script>

<svelte:window on:keydown={handleKeydown} />

<div class="min-h-screen flex flex-col" style="background: var(--bg-deep);">
  <WaveCanvas />

  <!-- Top bar -->
  <header class="admin-header">
    <div class="admin-header-inner">
      <div class="admin-brand">
        <a href="/" class="font-black text-lg tracking-tight text-white">NOIZES</a>
        <span class="text-xs font-bold px-2 py-0.5 rounded-full"
          style="background: rgba(240,75,216,0.12); color: #F04BD8; border: 1px solid rgba(240,75,216,0.25);">
          ⬟ Admin
        </span>
      </div>
      <nav class="admin-desktop-nav" aria-label="Admin navigation">
        {#each nav as item}
          <a href={item.href}
            aria-current={page.url.pathname === item.href ? 'page' : undefined}
            class="flex items-center gap-1.5 px-3 py-1.5 rounded-full text-sm font-semibold transition-all duration-200"
            style={page.url.pathname === item.href
              ? 'background: rgba(240,75,216,0.12); color: #fff; border: 1px solid rgba(240,75,216,0.25);'
              : 'color: var(--ink-tertiary); border: 1px solid transparent;'}>
            <span class="text-xs">{item.icon}</span>{item.label}
          </a>
        {/each}
      </nav>
      <div class="admin-desktop-actions">
        <a href="/exchange" class="btn-ghost py-1.5 px-4 text-xs rounded-full">← App</a>
        <a href="/auth/logout" class="text-xs font-semibold" style="color: var(--ink-muted);">Sign out</a>
      </div>
      <button
        bind:this={menuToggle}
        class="admin-menu-toggle"
        type="button"
        aria-label={menuOpen ? 'Close admin navigation' : 'Open admin navigation'}
        aria-expanded={menuOpen}
        aria-controls="admin-mobile-menu"
        on:click={() => menuOpen = !menuOpen}
      >
        <span></span><span></span><span></span>
      </button>
    </div>

    <nav class="admin-mobile-menu" id="admin-mobile-menu" aria-label="Admin navigation" hidden={!menuOpen}>
      {#each nav as item}
        <a href={item.href} aria-current={page.url.pathname === item.href ? 'page' : undefined}>
          <span aria-hidden="true">{item.icon}</span>{item.label}
        </a>
      {/each}
      <div class="admin-mobile-actions">
        <a href="/exchange">← Back to app</a>
        <a href="/auth/logout">Sign out</a>
      </div>
    </nav>
  </header>

  <main class="flex-1 relative z-10"><slot></slot></main>
</div>

<style>
  .admin-header {
    position: sticky;
    top: 56px;
    z-index: 50;
    border-bottom: 1px solid rgba(240,75,216,.2);
    background: rgba(3,3,3,.94);
    backdrop-filter: blur(20px);
    -webkit-backdrop-filter: blur(20px);
  }

  .admin-header-inner {
    width: min(100%, 1280px);
    min-height: 56px;
    margin: 0 auto;
    padding: 0 24px;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 16px;
  }

  .admin-brand, .admin-desktop-nav, .admin-desktop-actions {
    display: flex;
    align-items: center;
  }
  .admin-brand { gap: 12px; flex: 0 0 auto; }
  .admin-brand > a { text-decoration: none; }
  .admin-desktop-nav { gap: 2px; min-width: 0; }
  .admin-desktop-nav a { white-space: nowrap; text-decoration: none; }
  .admin-desktop-actions { gap: 12px; flex: 0 0 auto; }
  .admin-desktop-actions a { white-space: nowrap; text-decoration: none; }
  .admin-menu-toggle, .admin-mobile-menu { display: none; }

  @media (max-width: 1050px) {
    .admin-header { top: 52px; }
    .admin-header-inner { padding: 0 16px; }
    .admin-desktop-nav, .admin-desktop-actions { display: none; }
    .admin-menu-toggle {
      width: 44px;
      height: 44px;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      gap: 5px;
      flex: 0 0 auto;
      border: 1px solid rgba(255,255,255,.12);
      border-radius: 12px;
      background: rgba(255,255,255,.04);
      cursor: pointer;
    }
    .admin-menu-toggle span { width: 15px; height: 1px; background: #aaa; }
    .admin-mobile-menu {
      display: flex;
      flex-direction: column;
      gap: 4px;
      padding: 10px 16px 14px;
      border-top: 1px solid rgba(240,75,216,.16);
      background: rgba(3,3,3,.98);
    }
    .admin-mobile-menu[hidden] { display: none; }
    .admin-mobile-menu > a {
      display: flex;
      align-items: center;
      gap: 8px;
      min-height: 44px;
      padding: 0 12px;
      border: 1px solid transparent;
      border-radius: 12px;
      color: var(--ink-secondary);
      font-size: .88rem;
      font-weight: 650;
      text-decoration: none;
    }
    .admin-mobile-menu > a[aria-current="page"] {
      color: #fff;
      background: rgba(240,75,216,.12);
      border-color: rgba(240,75,216,.25);
    }
    .admin-mobile-actions {
      display: flex;
      flex-direction: column;
      gap: 2px;
      margin-top: 6px;
      padding-top: 8px;
      border-top: 1px solid rgba(255,255,255,.08);
    }
    .admin-mobile-actions a {
      min-height: 42px;
      padding: 11px 12px;
      color: #b6a6ff;
      font-size: .84rem;
      text-decoration: none;
    }
  }
</style>
