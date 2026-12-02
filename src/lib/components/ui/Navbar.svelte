<script lang="ts">
  import { signOut } from '@auth/sveltekit/client';
  import { goto } from '$app/navigation';
  import { page } from '$app/stores';
  import { getDashboardPath } from '$lib/dashboards/role-dashboards';
  import {
    clearAuthSession,
    clearNotifications,
    clearProfileState,
    currentUser,
    isAuthenticated,
    isPrivateSidebarRoute,
    pushToast,
    setDashboardSearchQuery,
    setMobileSidebarOpen,
    sidebarState,
    t,
    toggleSidebarCollapsed,
    triggerNewPostComposer,
  } from '$lib/stores';
  import Avatar from './Avatar.svelte';
  import Button from './Button.svelte';
  import Icon from './Icon.svelte';
  import LanguageSwitcher from './LanguageSwitcher.svelte';
  import NotificationBell from './NotificationBell.svelte';
  import Wordmark from './Wordmark.svelte';

  let mobileOpen = $state(false);
  let createMenuOpen = $state(false);
  let userMenuOpen = $state(false);
  let headerSearchInputEl = $state<HTMLInputElement | null>(null);

  const isLandingPage = $derived(
    $page.url.pathname === '/' ||
      $page.url.pathname === '/careers' ||
      $page.url.pathname === '/events',
  );
  const isPrivatePage = $derived(isPrivateSidebarRoute($page.url.pathname));
  const isPrivateWorkspaceBar = $derived(isPrivatePage && $isAuthenticated && Boolean($currentUser));
  const showSidebarToggle = $derived($isAuthenticated && isPrivatePage);
  const userDashboardHref = $derived(
    $currentUser ? getDashboardPath($currentUser.accountType) : '/dashboard',
  );

  function handleHamburgerClick(): void {
    if (typeof window !== 'undefined' && window.innerWidth >= 1024) {
      toggleSidebarCollapsed();
    } else {
      setMobileSidebarOpen(true);
    }
  }

  function handleGlobalKeydown(event: KeyboardEvent): void {
    if (isPrivateWorkspaceBar && (event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
      event.preventDefault();
      headerSearchInputEl?.focus();
    }
    if (event.key === 'Escape') {
      createMenuOpen = false;
      userMenuOpen = false;
    }
  }

  function handleWorkspaceSearchSubmit(event: SubmitEvent): void {
    event.preventDefault();
    if ($page.url.pathname !== '/feeds' && !$page.url.pathname.startsWith('/dashboard')) {
      void goto('/feeds');
    }
  }

  async function handleOpenNewPost(): Promise<void> {
    createMenuOpen = false;
    if ($page.url.pathname !== '/feeds') {
      await goto('/feeds');
    }
    triggerNewPostComposer();
  }

  function handleVoiceSearch(): void {
    if (typeof window === 'undefined') return;
    const SpeechRec =
      (window as unknown as { SpeechRecognition?: new () => unknown; webkitSpeechRecognition?: new () => unknown })
        .SpeechRecognition ??
      (window as unknown as { webkitSpeechRecognition?: new () => unknown }).webkitSpeechRecognition;

    if (!SpeechRec) {
      headerSearchInputEl?.focus();
      pushToast({
        tone: 'info',
        title: 'Voice search',
        message: 'Type your query in the search bar (⌘K) — browser voice input is not available here.',
      });
      return;
    }

    try {
      const rec = new SpeechRec() as {
        lang: string;
        onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
        start: () => void;
      };
      rec.lang = 'en-IN';
      rec.onresult = (e) => {
        const transcript = e.results?.[0]?.[0]?.transcript ?? '';
        if (transcript) {
          setDashboardSearchQuery(transcript);
          if ($page.url.pathname !== '/feeds' && !$page.url.pathname.startsWith('/dashboard')) {
            void goto('/feeds');
          }
        }
      };
      rec.start();
    } catch {
      headerSearchInputEl?.focus();
    }
  }

  async function handleLogout(): Promise<void> {
    clearAuthSession();
    clearProfileState();
    clearNotifications();
    mobileOpen = false;
    userMenuOpen = false;
    try {
      await signOut({ redirect: false });
    } catch {
      // Ignore if user signed in via email/password without an Auth.js cookie
    }
    pushToast({ tone: 'info', title: 'Signed out', message: 'You have been signed out safely.' });
    await goto('/login');
  }
</script>

<svelte:window onkeydown={handleGlobalKeydown} />

<header
  class="sticky top-0 z-50 backdrop-blur-xl transition-colors {isLandingPage
    ? 'border-b border-white/10 bg-[#080416]/90 text-white'
    : 'border-b border-slate-200/80 bg-white/95'}"
>
  {#if isPrivateWorkspaceBar && $currentUser}
    <!-- Redesigned Modern YouTube × LinkedIn Private Workspace Header -->
    <div class="flex h-16 w-full items-center justify-between gap-3 px-3 sm:px-5">
      <!-- Left: Hamburger + Wordmark -->
      <div class="flex shrink-0 items-center gap-3">
        <button
          type="button"
          onclick={handleHamburgerClick}
          aria-label="Toggle workspace sidebar"
          class="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-full text-slate-700 transition hover:bg-slate-100"
        >
          <Icon name="menu" size={20} />
        </button>
        <Wordmark size="md" tone="dark" href={userDashboardHref} />
      </div>

      <!-- Center: Rounded Pill Search + ⌘K Badge + Voice Mic -->
      <form
        onsubmit={handleWorkspaceSearchSubmit}
        class="mx-auto hidden max-w-xl flex-1 items-center gap-2 md:flex"
      >
        <div class="relative flex-1">
          <span class="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-slate-400">
            <Icon name="search" size={16} />
          </span>
          <input
            bind:this={headerSearchInputEl}
            type="search"
            value={$sidebarState.searchQuery}
            oninput={(e) => setDashboardSearchQuery(e.currentTarget.value)}
            placeholder="Search for projects, people, tags, or videos..."
            class="w-full rounded-full border border-slate-200 bg-[#F8F9FC] py-2 pr-14 pl-10 text-[13px] font-medium text-slate-800 placeholder:text-slate-400 transition focus:border-[#7C3AED] focus:bg-white focus:ring-2 focus:ring-[#7C3AED]/15 focus:outline-none"
          />
          <kbd
            class="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 rounded-md border border-slate-200 bg-white px-1.5 py-0.5 font-sans text-[10px] font-bold text-slate-400"
          >
            ⌘ K
          </kbd>
        </div>
        <button
          type="button"
          onclick={handleVoiceSearch}
          title="Voice search"
          aria-label="Voice search"
          class="inline-flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-full bg-slate-100 text-slate-700 transition hover:bg-slate-200"
        >
          <Icon name="mic" size={16} />
        </button>
      </form>

      <!-- Right: + Create Pill, Notification Bell, @handle Dropdown -->
      <div class="flex shrink-0 items-center gap-2 sm:gap-2.5">
        <!-- + Create Dropdown -->
        <div class="relative">
          <button
            type="button"
            onclick={() => {
              createMenuOpen = !createMenuOpen;
              userMenuOpen = false;
            }}
            aria-expanded={createMenuOpen}
            class="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3.5 py-1.5 text-xs font-bold text-slate-800 shadow-2xs transition hover:border-[#C4B5FD] hover:bg-[#FAF9FF] hover:text-[#6D28D9]"
          >
            <Icon name="plus" size={15} />
            <span>Create</span>
          </button>

          {#if createMenuOpen}
            <div
              class="absolute right-0 z-50 mt-2 w-48 overflow-hidden rounded-2xl border border-slate-200 bg-white p-1.5 shadow-xl"
            >
              <button
                type="button"
                onclick={() => void handleOpenNewPost()}
                class="flex w-full cursor-pointer items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-bold text-slate-700 transition hover:bg-[#F5F3FF] hover:text-[#6D28D9]"
              >
                <Icon name="film" size={15} class="text-[#7C3AED]" />
                <span>New Feed Post</span>
              </button>
              <a
                href="/projects/new"
                onclick={() => (createMenuOpen = false)}
                class="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-bold text-slate-700 no-underline transition hover:bg-[#F5F3FF] hover:text-[#6D28D9] hover:no-underline"
              >
                <Icon name="rocket" size={15} class="text-[#7C3AED]" />
                <span>Add Project</span>
              </a>
            </div>
          {/if}
        </div>

        <NotificationBell />

        <!-- @handle Profile Menu -->
        <div class="relative">
          <button
            type="button"
            onclick={() => {
              userMenuOpen = !userMenuOpen;
              createMenuOpen = false;
            }}
            aria-expanded={userMenuOpen}
            class="inline-flex cursor-pointer items-center gap-2 rounded-full py-1 pr-2 pl-1 text-xs font-bold text-slate-800 transition hover:bg-slate-100"
          >
            <Avatar name={$currentUser.name} src={$currentUser.avatarUrl} size="sm" />
            <span class="hidden max-w-[140px] truncate sm:inline">@{$currentUser.handle}</span>
            <Icon name="chevron-down" size={14} class="text-slate-500" />
          </button>

          {#if userMenuOpen}
            <div
              class="absolute right-0 z-50 mt-2 w-52 overflow-hidden rounded-2xl border border-slate-200 bg-white p-1.5 shadow-xl"
            >
              <div class="border-b border-slate-100 px-3 py-2">
                <strong class="block truncate text-xs font-extrabold text-slate-900">
                  {$currentUser.name}
                </strong>
                <span class="block truncate text-[11px] text-slate-500">@{$currentUser.handle}</span>
              </div>
              <a
                href="/profile"
                onclick={() => (userMenuOpen = false)}
                class="mt-1 flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-semibold text-slate-700 no-underline transition hover:bg-[#F5F3FF] hover:text-[#6D28D9] hover:no-underline"
              >
                <Icon name="user" size={14} />
                <span>{$t.nav.myProfile}</span>
              </a>
              <a
                href={`/u/${$currentUser.handle}`}
                onclick={() => (userMenuOpen = false)}
                class="flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-semibold text-slate-700 no-underline transition hover:bg-[#F5F3FF] hover:text-[#6D28D9] hover:no-underline"
              >
                <Icon name="external-link" size={14} />
                <span>Public Portfolio</span>
              </a>
              <button
                type="button"
                onclick={handleLogout}
                class="mt-1 flex w-full cursor-pointer items-center gap-2.5 rounded-xl border-t border-slate-100 px-3 py-2 text-left text-xs font-bold text-rose-600 transition hover:bg-rose-50"
              >
                <Icon name="log-out" size={14} />
                <span>{$t.nav.signOut}</span>
              </button>
            </div>
          {/if}
        </div>
      </div>
    </div>
  {:else}
    <!-- Public / Landing Page Header -->
    <div
      class="flex h-17 w-full items-center justify-between gap-6 {isLandingPage
        ? 'c47-container'
        : 'px-3 sm:px-4'}"
    >
      <div class="flex items-center gap-2.5">
        {#if showSidebarToggle}
          <button
            type="button"
            onclick={() => setMobileSidebarOpen(true)}
            aria-label="Open workspace sidebar"
            class="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-slate-700 transition hover:border-logo-saffron-border hover:bg-logo-saffron-soft hover:text-logo-saffron lg:hidden"
          >
            <Icon name="panel-left" size={18} />
          </button>
        {/if}
        <Wordmark size="md" tone={isLandingPage ? 'light' : 'dark'} href="/" />
      </div>

      <nav class="hidden items-center gap-7 md:flex" aria-label="Primary Navigation">
        {#if !isPrivatePage}
          <a
            href="/#highlights"
            class="text-sm font-medium no-underline transition hover:no-underline {isLandingPage
              ? 'text-purple-100/80 hover:text-white'
              : 'font-semibold text-logo-saffron hover:text-logo-green'}"
          >
            {$t.nav.about}
          </a>
          <a
            href="/careers"
            class="text-sm font-medium no-underline transition hover:no-underline {isLandingPage
              ? $page.url.pathname === '/careers'
                ? 'font-semibold text-white'
                : 'text-purple-100/80 hover:text-white'
              : 'font-semibold text-logo-saffron hover:text-logo-green'}"
          >
            {$t.nav.career}
          </a>
          <a
            href="/events"
            class="text-sm font-medium no-underline transition hover:no-underline {isLandingPage
              ? $page.url.pathname === '/events'
                ? 'font-semibold text-white'
                : 'text-purple-100/80 hover:text-white'
              : 'font-semibold text-logo-saffron hover:text-logo-green'}"
          >
            {$t.nav.events}
          </a>
        {/if}
      </nav>

      <div class="hidden items-center gap-3 md:flex">
        <LanguageSwitcher align="right" tone={isLandingPage ? 'dark' : 'light'} />
        {#if !isLandingPage}
          <NotificationBell />
        {/if}

        {#if $isAuthenticated && $currentUser}
          {#if isLandingPage}
            <a
              href={userDashboardHref}
              class="inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-[#7C3AED] via-[#8B5CF6] to-[#A855F7] py-1.5 pr-4 pl-2 text-sm font-semibold text-white no-underline shadow-[0_0_24px_rgba(139,92,246,0.5)] transition hover:brightness-110 hover:no-underline"
            >
              <Avatar name={$currentUser.name} src={$currentUser.avatarUrl} size="sm" />
              <span>{$currentUser.name} · Continue</span>
              <Icon name="arrow-right" size={15} />
            </a>
            <button
              type="button"
              onclick={handleLogout}
              class="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-white/15 bg-white/5 px-3.5 py-1.5 text-sm font-medium text-purple-100 transition hover:border-white/35 hover:bg-white/10 hover:text-white"
            >
              <Icon name="log-out" size={15} />
              <span>{$t.nav.signOut}</span>
            </button>
          {:else}
            <a
              href="/profile"
              class="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-white py-1 pr-3 pl-1 text-sm font-semibold text-slate-900 no-underline transition hover:border-brand hover:no-underline"
            >
              <Avatar name={$currentUser.name} src={$currentUser.avatarUrl} size="sm" />
              <span>@{$currentUser.handle}</span>
            </a>
            <Button variant="outline" size="sm" onclick={handleLogout}>
              <Icon name="log-out" size={15} />
              <span>{$t.nav.signOut}</span>
            </Button>
          {/if}
        {:else if isLandingPage}
          <a
            href="/login"
            class="px-3 py-1.5 text-sm font-medium text-purple-100/90 no-underline transition hover:text-white hover:no-underline"
          >
            {$t.nav.signIn}
          </a>
          <a
            href="/signup"
            class="inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-[#7C3AED] via-[#8B5CF6] to-[#A855F7] px-5 py-2 text-sm font-semibold text-white no-underline shadow-[0_0_24px_rgba(139,92,246,0.55)] transition hover:brightness-110 hover:no-underline"
          >
            <span>{$t.nav.signUp}</span>
          </a>
        {:else}
          <Button variant="outline" size="sm" href="/login">
            <Icon name="log-in" size={15} />
            <span>{$t.nav.signIn}</span>
          </Button>
          <Button variant="primary" size="sm" href="/signup">
            <Icon name="user-plus" size={15} />
            <span>{$t.nav.signUp}</span>
          </Button>
        {/if}
      </div>

      <div class="flex items-center gap-2 md:hidden">
        <LanguageSwitcher align="right" tone={isLandingPage ? 'dark' : 'light'} />
        {#if !isLandingPage}
          <NotificationBell />
        {/if}
        <button
          type="button"
          class="inline-flex h-10 w-10 cursor-pointer items-center justify-center rounded-xl border {isLandingPage
            ? 'border-white/15 bg-white/5 text-white'
            : 'border-slate-300 bg-white text-slate-900'}"
          aria-label={mobileOpen ? 'Close menu' : 'Open menu'}
          aria-expanded={mobileOpen}
          onclick={() => (mobileOpen = !mobileOpen)}
        >
          <Icon name={mobileOpen ? 'x' : 'menu'} size={20} />
        </button>
      </div>
    </div>

    {#if mobileOpen}
      <div
        class="flex flex-col gap-3 border-t px-5 py-4 md:hidden {isLandingPage
          ? 'border-white/10 bg-[#0A051A] text-white'
          : 'border-slate-200 bg-white'}"
      >
        {#if !isPrivatePage}
          <a
            href="/#highlights"
            class="font-semibold {isLandingPage ? 'text-purple-100' : 'text-logo-saffron'}"
            onclick={() => (mobileOpen = false)}
          >
            {$t.nav.about}
          </a>
          <a
            href="/careers"
            class="font-semibold {isLandingPage ? 'text-purple-100' : 'text-logo-saffron'}"
            onclick={() => (mobileOpen = false)}
          >
            {$t.nav.career}
          </a>
          <a
            href="/events"
            class="font-semibold {isLandingPage ? 'text-purple-100' : 'text-logo-saffron'}"
            onclick={() => (mobileOpen = false)}
          >
            {$t.nav.events}
          </a>
        {/if}
        {#if $isAuthenticated && $currentUser}
          {#if isLandingPage}
            <Button
              variant="primary"
              fullWidth
              href={userDashboardHref}
              onclick={() => (mobileOpen = false)}
            >
              <span>{$currentUser.name} · Continue</span>
              <Icon name="arrow-right" size={15} />
            </Button>
          {/if}
          <Button variant="outline" fullWidth onclick={handleLogout}>{$t.nav.signOut}</Button>
        {:else}
          <div class="mt-1 grid grid-cols-2 gap-2.5">
            <Button variant="outline" fullWidth href="/login" onclick={() => (mobileOpen = false)}>
              {$t.nav.signIn}
            </Button>
            <Button variant="primary" fullWidth href="/signup" onclick={() => (mobileOpen = false)}>
              {$t.nav.signUp}
            </Button>
          </div>
        {/if}
      </div>
    {/if}
  {/if}
</header>
