<script lang="ts">
  import { goto } from '$app/navigation';
  import { page } from '$app/stores';
  import type { AccountType } from '$lib/api/types';
  import {
    getHomePath,
    getInsightsPath,
    resolveDashboardTranslationKey,
  } from '$lib/dashboards/role-dashboards';
  import {
    authState,
    profileState,
    setDashboardActiveTab,
    setMobileSidebarOpen,
    sidebarState,
    t,
  } from '$lib/stores';
  import { Avatar, Icon, type IconName } from '$ui';

  const activeUser = $derived($profileState.profile ?? $authState.user);
  const userAccountRole = $derived<AccountType>(activeUser?.accountType ?? 'student');
  const userRoleCopy = $derived(
    $t.dashboard.roles[resolveDashboardTranslationKey(userAccountRole)],
  );
  const homeHref = getHomePath();
  const insightsHref = getInsightsPath();
  const completeness = $derived($profileState.profile?.completenessPercent ?? 40);
  const pathname = $derived($page.url.pathname);
  const isOnInsightsPage = $derived(
    pathname === insightsHref || pathname === '/dashboard',
  );
  const isOnHomePage = $derived(pathname === homeHref || pathname === '/feeds');
  const isOnSavedFeeds = $derived(
    isOnHomePage && $page.url.searchParams.get('tab') === 'saved',
  );
  const collapsed = $derived($sidebarState.collapsed);
  const mobileOpen = $derived($sidebarState.mobileOpen);

  let projectsMenuOpen = $state(true);
  let workspaceMenuOpen = $state(true);

  const isMyProjectsPage = $derived(pathname === '/projects');
  const isQuickProjectPage = $derived(
    pathname === '/projects/new' && $page.url.searchParams.get('type') === 'quick',
  );
  const isAdvancedProjectPage = $derived(
    pathname === '/projects/new' && $page.url.searchParams.get('type') !== 'quick',
  );
  const isSuperAdmin = $derived(
    ['super_admin', 'admin'].includes(activeUser?.primaryRole ?? '') ||
      (activeUser?.roles ?? []).some((r) => ['super_admin', 'admin'].includes(r.roleCode)),
  );

  const roleFeedNavItems = $derived<Array<{ id: string; label: string; icon: IconName }>>([
    {
      id: 'posts',
      label: 'Home',
      icon: 'home',
    },
    {
      id: 'all',
      label: 'Insights',
      icon: 'bar-chart-up',
    },
    {
      id: 'saved',
      label: 'Bookmarks & Saved',
      icon: 'bookmark',
    },
  ]);

  function isPrimaryNavActive(tabId: string): boolean {
    if (tabId === 'posts') return isOnHomePage && !isOnSavedFeeds;
    if (tabId === 'all') return isOnInsightsPage;
    if (tabId === 'saved') return isOnSavedFeeds;
    return false;
  }

  const workspaceLinks = $derived<Array<{ href: string; label: string; icon: IconName }>>([
    { href: '/profile', label: $t.nav.myProfile, icon: 'user' },
    ...(activeUser
      ? [
          {
            href: `/u/${activeUser.handle}`,
            label: $t.sidebar.publicPortfolio,
            icon: 'external-link' as IconName,
          },
        ]
      : []),
    { href: '/onboarding', label: $t.sidebar.onboardingSkills, icon: 'sparkles' },
    { href: '/profile?tab=badges', label: 'Badges & Achievements', icon: 'award' },
    {
      href: '/membership',
      label: 'Billing & Receipts',
      icon: 'shield-check',
    },
    ...(isSuperAdmin
      ? [
          {
            href: '/admin/pricing',
            label: 'Country Pricing Admin',
            icon: 'globe' as IconName,
          },
        ]
      : []),
  ]);

  async function handleFeedNavClick(tabId: string): Promise<void> {
    setDashboardActiveTab(tabId);
    setMobileSidebarOpen(false);
    if (tabId === 'all') {
      if (!isOnInsightsPage) {
        await goto(insightsHref);
        return;
      }
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    const targetUrl = tabId === 'saved' ? `${homeHref}?tab=saved` : homeHref;
    if ($page.url.pathname + $page.url.search !== targetUrl) {
      await goto(targetUrl);
      return;
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }
</script>

{#if activeUser}
  <!-- Modern Left Sidebar Matching Mockup -->
  <aside
    aria-label={$t.sidebar.navigation}
    class="sticky top-16 z-30 hidden h-[calc(100vh-64px)] shrink-0 flex-col border-r border-slate-200/80 bg-white transition-[width] duration-200 ease-out lg:flex {collapsed
      ? 'w-[72px]'
      : 'w-[232px]'}"
  >
    <!-- Top User Profile Row -->
    <a
      href="/profile"
      title={collapsed ? `${activeUser.name} · ${userRoleCopy.shortLabel}` : undefined}
      class="flex shrink-0 items-center px-3.5 pt-4 pb-3 no-underline transition hover:bg-slate-50 hover:no-underline {collapsed
        ? 'justify-center'
        : 'gap-2.5'}"
    >
      <Avatar name={activeUser.name} src={activeUser.avatarUrl} size="md" />
      {#if !collapsed}
        <div class="min-w-0 flex-1">
          <strong class="block truncate text-[13px] font-extrabold text-slate-900">
            {activeUser.name}
          </strong>
          <span class="block truncate text-[11px] font-medium text-slate-500">
            {userRoleCopy.shortLabel}
          </span>
        </div>
        <Icon name="chevron-down" size={15} class="shrink-0 text-slate-400" />
      {/if}
    </a>

    <!-- Vibrant Gradient Pill CTA (+ Add Project) -->
    <div class="shrink-0 px-3 pb-3">
      <a
        href="/projects/new"
        onclick={() => setMobileSidebarOpen(false)}
        title={$t.dashboard.addProject}
        class="flex w-full cursor-pointer items-center justify-center gap-2 rounded-full bg-gradient-to-r from-[#4F46E5] via-[#7C3AED] to-[#EC4899] px-3 py-2.5 text-xs font-extrabold text-white no-underline shadow-[0_6px_18px_rgba(124,58,237,0.3)] transition hover:brightness-105 hover:no-underline"
      >
        <Icon name="plus" size={16} />
        {#if !collapsed}
          <span class="truncate">{$t.dashboard.addProject}</span>
        {/if}
      </a>
    </div>

    <!-- Scrollable Navigation Links -->
    <nav class="flex flex-1 flex-col gap-3.5 overflow-x-hidden overflow-y-auto px-2.5 py-1">
      <!-- Primary Feed Nav (Home, Feed, Bookmarks & Saved) -->
      <div class="flex flex-col gap-0.5">
        {#each roleFeedNavItems as item (item.id)}
          {@const active = isPrimaryNavActive(item.id)}
          <button
            type="button"
            onclick={() => handleFeedNavClick(item.id)}
            title={collapsed ? item.label : undefined}
            class="flex w-full cursor-pointer items-center rounded-xl px-3 py-2 text-[13px] font-semibold transition {collapsed
              ? 'justify-center'
              : 'gap-3'} {active
              ? 'bg-[#EDE9FE] font-bold text-[#6D28D9]'
              : 'text-slate-700 hover:bg-slate-100/80 hover:text-slate-950'}"
          >
            <Icon
              name={item.icon}
              size={17}
              class={active ? 'text-[#6D28D9]' : 'text-slate-500'}
            />
            {#if !collapsed}
              <span class="truncate">{item.label}</span>
            {/if}
          </button>
        {/each}
      </div>

      <!-- Projects Collapsible Section -->
      <div class="flex flex-col gap-0.5 border-t border-slate-100 pt-3">
        {#if !collapsed}
          <button
            type="button"
            onclick={() => (projectsMenuOpen = !projectsMenuOpen)}
            aria-expanded={projectsMenuOpen}
            class="flex w-full cursor-pointer items-center justify-between px-3 py-1 text-[11px] font-bold text-slate-900 transition hover:text-[#6D28D9]"
          >
            <span>{$t.dashboard.projects}</span>
            <Icon
              name="chevron-down"
              size={13}
              class="text-slate-400 transition-transform duration-150 {projectsMenuOpen ? 'rotate-180' : ''}"
            />
          </button>

          {#if projectsMenuOpen}
            <div class="mt-0.5 flex flex-col gap-0.5">
              <a
                href="/projects"
                class="flex items-center gap-3 rounded-xl px-3 py-2 text-[13px] font-semibold no-underline transition hover:no-underline {isMyProjectsPage
                  ? 'bg-[#EDE9FE] font-bold text-[#6D28D9]'
                  : 'text-slate-700 hover:bg-slate-100/80 hover:text-slate-950'}"
              >
                <Icon
                  name="boxes"
                  size={17}
                  class={isMyProjectsPage ? 'text-[#6D28D9]' : 'text-slate-500'}
                />
                <span class="truncate">{$t.ui.myProjects}</span>
              </a>

              <a
                href="/projects/new?type=quick"
                class="flex items-center gap-3 rounded-xl px-3 py-2 text-[13px] font-semibold no-underline transition hover:no-underline {isQuickProjectPage
                  ? 'bg-[#EDE9FE] font-bold text-[#6D28D9]'
                  : 'text-slate-700 hover:bg-slate-100/80 hover:text-slate-950'}"
              >
                <Icon
                  name="zap"
                  size={17}
                  class={isQuickProjectPage ? 'text-[#6D28D9]' : 'text-slate-500'}
                />
                <span class="truncate">Quick Project</span>
              </a>

              <a
                href="/projects/new?type=advanced"
                class="flex items-center gap-3 rounded-xl px-3 py-2 text-[13px] font-semibold no-underline transition hover:no-underline {isAdvancedProjectPage
                  ? 'bg-[#EDE9FE] font-bold text-[#6D28D9]'
                  : 'text-slate-700 hover:bg-slate-100/80 hover:text-slate-950'}"
              >
                <Icon
                  name="rocket"
                  size={17}
                  class={isAdvancedProjectPage ? 'text-[#6D28D9]' : 'text-slate-500'}
                />
                <span class="truncate">Advanced Project</span>
              </a>
            </div>
          {/if}
        {:else}
          <a
            href="/projects"
            title={$t.ui.myProjects}
            class="flex items-center justify-center rounded-xl px-3 py-2 no-underline transition hover:no-underline {isMyProjectsPage
              ? 'bg-[#EDE9FE] text-[#6D28D9]'
              : 'text-slate-600 hover:bg-slate-100'}"
          >
            <Icon name="boxes" size={17} />
          </a>
        {/if}
      </div>

      <!-- My Workspace Collapsible Section -->
      <div class="flex flex-col gap-0.5 border-t border-slate-100 pt-3">
        {#if !collapsed}
          <button
            type="button"
            onclick={() => (workspaceMenuOpen = !workspaceMenuOpen)}
            aria-expanded={workspaceMenuOpen}
            class="flex w-full cursor-pointer items-center justify-between px-3 py-1 text-[11px] font-bold text-slate-900 transition hover:text-[#6D28D9]"
          >
            <span>My Workspace</span>
            <Icon
              name="chevron-down"
              size={13}
              class="text-slate-400 transition-transform duration-150 {workspaceMenuOpen ? 'rotate-180' : ''}"
            />
          </button>
        {/if}
        {#if collapsed || workspaceMenuOpen}
          {#each workspaceLinks as link (link.href)}
            {@const baseHref = link.href.split('?')[0]}
            {@const isCurrentPage =
              link.href.includes('?')
                ? $page.url.pathname + $page.url.search === link.href
                : pathname === baseHref && !$page.url.search}
            <a
              href={link.href}
              title={collapsed ? link.label : undefined}
              class="flex items-center rounded-xl px-3 py-2 text-[13px] font-semibold no-underline transition hover:no-underline {collapsed
                ? 'justify-center'
                : 'gap-3'} {isCurrentPage
                ? 'bg-[#EDE9FE] font-bold text-[#6D28D9]'
                : 'text-slate-700 hover:bg-slate-100/80 hover:text-slate-950'}"
            >
              <Icon
                name={link.icon}
                size={17}
                class={isCurrentPage ? 'text-[#6D28D9]' : 'text-slate-500'}
              />
              {#if !collapsed}
                <span class="truncate">{link.label}</span>
              {/if}
            </a>
          {/each}
        {/if}
      </div>
    </nav>

    <!-- Bottom Profile Strength Card -->
    {#if !collapsed}
      <div class="shrink-0 p-3">
        <div class="rounded-2xl border border-[#EAE4FF] bg-[#F5F2FF] p-3.5">
          <div class="flex items-center justify-between gap-2">
            <span class="text-xs font-extrabold text-slate-900">Profile Strength</span>
            <strong class="text-xs font-extrabold text-[#7C3AED]">{completeness}%</strong>
          </div>
          <div class="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[#E3DAFF]">
            <div
              class="h-full rounded-full bg-gradient-to-r from-[#5B3DF5] via-[#7C3AED] to-[#A855F7] transition-all duration-500"
              style="width: {Math.min(100, Math.max(8, completeness))}%;"
            ></div>
          </div>
          <p class="mt-2 text-[11px] leading-relaxed text-slate-600">
            Complete your profile to get more opportunities and visibility.
          </p>
          <a
            href="/profile"
            class="mt-3 flex w-full items-center justify-center gap-1.5 rounded-full bg-[#EAE2FF] px-3 py-1.5 text-xs font-extrabold text-[#6D28D9] no-underline transition hover:bg-[#DDD0FF] hover:no-underline"
          >
            <span>Improve Profile</span>
            <Icon name="arrow-right" size={13} />
          </a>
        </div>
      </div>
    {:else}
      <div class="shrink-0 border-t border-slate-100 p-2.5">
        <a
          href="/profile"
          title="Profile Strength: {completeness}%"
          class="flex h-10 w-full items-center justify-center rounded-xl bg-[#EDE9FE] text-[11px] font-extrabold text-[#6D28D9] no-underline"
        >
          {completeness}%
        </a>
      </div>
    {/if}
  </aside>

  <!-- Mobile Slide-Over Sidebar Drawer -->
  {#if mobileOpen}
    <div
      class="fixed inset-0 z-50 flex lg:hidden"
      role="dialog"
      aria-modal="true"
      aria-label={$t.sidebar.workspaceMenu}
    >
      <button
        type="button"
        aria-label={$t.sidebar.collapse}
        class="fixed inset-0 border-0 bg-slate-950/50 backdrop-blur-xs"
        onclick={() => setMobileSidebarOpen(false)}
      ></button>

      <div class="relative z-10 flex h-full w-[272px] max-w-[85vw] flex-col border-r border-slate-200 bg-white shadow-2xl">
        <div class="flex items-center justify-between border-b border-slate-100 px-4 py-3.5">
          <div class="flex items-center gap-2.5">
            <Avatar name={activeUser.name} src={activeUser.avatarUrl} size="sm" />
            <div class="min-w-0">
              <strong class="block truncate text-sm font-extrabold text-slate-900">{activeUser.name}</strong>
              <span class="block truncate text-[11px] text-slate-500">{userRoleCopy.shortLabel}</span>
            </div>
          </div>
          <button
            type="button"
            onclick={() => setMobileSidebarOpen(false)}
            aria-label="Close"
            class="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:text-[#6D28D9]"
          >
            <Icon name="x" size={16} />
          </button>
        </div>

        <div class="flex flex-1 flex-col gap-4 overflow-y-auto p-3">
          <a
            href="/projects/new"
            onclick={() => setMobileSidebarOpen(false)}
            class="flex w-full cursor-pointer items-center justify-center gap-2 rounded-full bg-gradient-to-r from-[#4F46E5] via-[#7C3AED] to-[#EC4899] px-3 py-2.5 text-xs font-extrabold text-white no-underline shadow-sm hover:no-underline"
          >
            <Icon name="plus" size={15} />
            <span>{$t.dashboard.addProject}</span>
          </a>

          <div class="flex flex-col gap-1">
            {#each roleFeedNavItems as item (item.id)}
              {@const active = isPrimaryNavActive(item.id)}
              <button
                type="button"
                onclick={() => handleFeedNavClick(item.id)}
                class="flex w-full cursor-pointer items-center gap-3 rounded-xl px-3 py-2.5 text-xs font-semibold {active
                  ? 'bg-[#EDE9FE] font-bold text-[#6D28D9]'
                  : 'text-slate-700 hover:bg-slate-100'}"
              >
                <Icon name={item.icon} size={16} />
                <span>{item.label}</span>
              </button>
            {/each}
          </div>

          <div class="flex flex-col gap-1 border-t border-slate-100 pt-3">
            <span class="px-2 pb-1 text-[11px] font-bold text-slate-900">{$t.dashboard.projects}</span>
            <a
              href="/projects"
              onclick={() => setMobileSidebarOpen(false)}
              class="flex items-center gap-3 rounded-xl px-3 py-2 text-xs font-semibold no-underline {isMyProjectsPage
                ? 'bg-[#EDE9FE] font-bold text-[#6D28D9]'
                : 'text-slate-700 hover:bg-slate-100'}"
            >
              <Icon name="boxes" size={15} />
              <span>{$t.ui.myProjects}</span>
            </a>
            <a
              href="/projects/new?type=quick"
              onclick={() => setMobileSidebarOpen(false)}
              class="flex items-center gap-3 rounded-xl px-3 py-2 text-xs font-semibold no-underline {isQuickProjectPage
                ? 'bg-[#EDE9FE] font-bold text-[#6D28D9]'
                : 'text-slate-700 hover:bg-slate-100'}"
            >
              <Icon name="zap" size={15} />
              <span>Quick Project</span>
            </a>
            <a
              href="/projects/new?type=advanced"
              onclick={() => setMobileSidebarOpen(false)}
              class="flex items-center gap-3 rounded-xl px-3 py-2 text-xs font-semibold no-underline {isAdvancedProjectPage
                ? 'bg-[#EDE9FE] font-bold text-[#6D28D9]'
                : 'text-slate-700 hover:bg-slate-100'}"
            >
              <Icon name="rocket" size={15} />
              <span>Advanced Project</span>
            </a>
          </div>

          <div class="flex flex-col gap-1 border-t border-slate-100 pt-3">
            <span class="px-2 pb-1 text-[11px] font-bold text-slate-900">My Workspace</span>
            {#each workspaceLinks as link (link.href)}
              {@const isCurrentPage = pathname === link.href}
              <a
                href={link.href}
                onclick={() => setMobileSidebarOpen(false)}
                class="flex items-center gap-3 rounded-xl px-3 py-2 text-xs font-semibold no-underline {isCurrentPage
                  ? 'bg-[#EDE9FE] font-bold text-[#6D28D9]'
                  : 'text-slate-700 hover:bg-slate-100'}"
              >
                <Icon name={link.icon} size={16} />
                <span>{link.label}</span>
              </a>
            {/each}
          </div>
        </div>
      </div>
    </div>
  {/if}
{/if}
