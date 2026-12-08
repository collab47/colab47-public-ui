<script lang="ts">
  import { goto } from '$app/navigation';
  import { onMount } from 'svelte';
  import { ensureFreshSession } from '$lib/api/client';
  import {
    authState,
    dashboardState,
    getProjectCoverMedia,
    loadMyProjects,
    profileState,
    t,
    type ProjectStatus,
  } from '$lib/stores';
  import { Avatar, Icon, Spinner } from '$ui';

  const activeUser = $derived($profileState.profile ?? $authState.user);

  let ready = $state(false);
  let searchQuery = $state('');
  let statusFilter = $state<'all' | ProjectStatus>('all');

  const filteredProjects = $derived(
    $dashboardState.projects.filter((project) => {
      if (statusFilter !== 'all' && project.status !== statusFilter) return false;
      const q = searchQuery.trim().toLowerCase();
      if (!q) return true;
      return (
        project.title.toLowerCase().includes(q) ||
        project.brief.toLowerCase().includes(q) ||
        project.sector.toLowerCase().includes(q) ||
        project.tags.some((tg) => tg.toLowerCase().includes(q))
      );
    }),
  );

  onMount(async () => {
    const ok = await ensureFreshSession();
    if (!ok || !authState.get().accessToken) {
      await goto('/login');
      return;
    }
    ready = true;
    await loadMyProjects();
  });
</script>

<svelte:head>
  <title>{$t.ui.myProjects} · Collab47</title>
</svelte:head>

{#if !ready}
  <div class="flex min-h-[60vh] flex-col items-center justify-center gap-3">
    <Spinner size="lg" />
    <p class="text-sm font-medium text-slate-600">{$t.ui.loadingDashboard}</p>
  </div>
{:else}
  <div class="mx-auto flex w-full max-w-6xl flex-col gap-5 px-4 py-6 sm:px-6 lg:px-8">
    <!-- Header -->
    <div class="flex flex-wrap items-center justify-between gap-3">
      <div>
        <h1 class="text-2xl font-extrabold tracking-tight text-[#1E1B4B]">
          {$t.ui.myProjects} ({$dashboardState.projects.length})
        </h1>
        <p class="mt-0.5 text-xs font-medium text-slate-500">
          Each project stays as its own separate portfolio so reviewers see your full volume of work.
        </p>
      </div>
      <div class="flex flex-wrap items-center gap-2">
        <a
          href="/projects/new?type=quick"
          class="inline-flex items-center gap-1.5 rounded-xl border border-[#DDD6FE] bg-[#F5F3FF] px-3.5 py-2 text-xs font-bold text-[#5B3DF5] no-underline transition hover:bg-[#EDE9FE] hover:no-underline"
        >
          <Icon name="zap" size={14} />
          <span>Quick Project</span>
        </a>
        <a
          href="/projects/new?type=advanced"
          class="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#6366F1] via-[#7C3AED] to-[#8B5CF6] px-4 py-2 text-xs font-bold text-white no-underline shadow-sm transition hover:brightness-105 hover:no-underline"
        >
          <Icon name="rocket" size={14} />
          <span>Advanced Project</span>
        </a>
      </div>
    </div>

    <!-- Search & Status Filters -->
    <div class="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#E8EAF6] bg-white p-3.5 shadow-xs">
      <div class="relative min-w-[220px] flex-1">
        <span class="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-slate-400">
          <Icon name="search" size={15} />
        </span>
        <input
          type="search"
          bind:value={searchQuery}
          placeholder="Search your projects by title, sector, or tag..."
          class="w-full rounded-xl border border-[#E8EAF6] bg-[#F8F9FE] py-2 pr-3 pl-9 text-xs text-slate-800 placeholder:text-slate-400 focus:border-[#6D4AFF] focus:bg-white focus:outline-none"
        />
      </div>

      <div class="flex flex-wrap items-center gap-1.5">
        {#each ['all', 'idea', 'ongoing', 'in_progress', 'completed'] as st (st)}
          <button
            type="button"
            onclick={() => (statusFilter = st as 'all' | ProjectStatus)}
            class="cursor-pointer rounded-full px-3 py-1.5 text-xs font-bold capitalize transition {statusFilter === st
              ? 'bg-[#6D4AFF] text-white'
              : 'bg-[#F3F1FF] text-slate-600 hover:text-[#5B3DF5]'}"
          >
            {st.replace('_', ' ')}
          </button>
        {/each}
      </div>
    </div>

    {#if $dashboardState.projectsLoading && !$dashboardState.projectsLoaded}
      <div class="flex justify-center rounded-2xl border border-[#E8EAF6] bg-white py-14">
        <Spinner label="Loading your projects..." size="md" />
      </div>
    {:else if filteredProjects.length === 0}
      <div class="flex flex-col items-center gap-3 rounded-2xl border border-[#E8EAF6] bg-white px-6 py-14 text-center">
        <span class="inline-flex h-14 w-14 items-center justify-center rounded-2xl bg-[#F3F1FF] text-[#6D4AFF]">
          <Icon name="folder-open" size={26} />
        </span>
        <div>
          <h2 class="text-base font-extrabold text-[#1E1B4B]">
            {$dashboardState.projects.length === 0
              ? "You haven't created or joined any projects yet"
              : 'No projects match your current filter'}
          </h2>
          <p class="mt-1 max-w-md text-xs text-slate-500">
            Start a new project with full STEM details, cover media, and contributor invitations.
          </p>
        </div>
        <a
          href="/projects/new"
          class="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#6366F1] via-[#7C3AED] to-[#8B5CF6] px-4 py-2.5 text-xs font-bold text-white no-underline shadow-sm hover:brightness-105 hover:no-underline"
        >
          <Icon name="plus" size={14} />
          <span>{$t.dashboard.addProject}</span>
        </a>
      </div>
    {:else}
      <!-- 2-Column Project Grid (50% width each per row) -->
      <div class="grid grid-cols-1 gap-5 md:grid-cols-2">
        {#each filteredProjects as project (project.id)}
          {@const coverMedia = getProjectCoverMedia(project)}
          {@const isAuthor =
            project.canEdit ??
            (project.authorId && activeUser
              ? project.authorId === activeUser.id
              : project.membershipRole === 'owner')}
          {@const captionText = project.brief || project.title}
          {@const latestComment =
            project.comments && project.comments.length > 0
              ? project.comments[project.comments.length - 1]
              : null}
          <!-- Instagram-Style Project Card (Without Title) -->
          <article class="group flex flex-col overflow-hidden rounded-2xl border border-[#E8EAF6] bg-white shadow-[0_2px_10px_rgba(30,27,75,0.04)] transition duration-200 hover:border-[#C4B5FD] hover:shadow-[0_10px_24px_rgba(109,74,255,0.08)]">
            <!-- 1. Compact Creator Header Row -->
            <div class="flex items-center justify-between gap-2.5 px-3.5 py-2.5">
              <a
                href={`/u/${project.authorHandle}`}
                class="flex min-w-0 items-center gap-2.5 no-underline hover:no-underline"
              >
                <Avatar
                  name={project.authorName}
                  src={activeUser && project.authorId === activeUser.id ? activeUser.avatarUrl : project.authorAvatarUrl}
                  size="sm"
                  ring
                />
                <div class="min-w-0">
                  <div class="flex flex-wrap items-center gap-1.5">
                    <strong class="truncate text-[13px] font-bold text-slate-900">
                      {project.authorName}
                    </strong>
                    <span class="shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold {project.projectFormat === 'quick'
                      ? 'bg-[#F5F3FF] text-[#6D28D9] ring-1 ring-[#DDD6FE]'
                      : 'bg-[#EDE9FE] text-[#4C1D95]'}">
                      {project.projectFormat === 'quick' ? 'Quick' : 'Advanced'}
                    </span>
                    {#if project.verificationStatus === 'verified'}
                      <span class="inline-flex shrink-0 items-center gap-0.5 rounded-full bg-[#5B3DF5] px-2 py-0.5 text-[10px] font-bold text-white">
                        <Icon name="shield-check" size={10} />
                        <span>Verified</span>
                      </span>
                    {/if}
                    {#if project.visibility === 'private'}
                      <span class="shrink-0 rounded-full bg-slate-200 px-2 py-0.5 text-[10px] font-bold text-slate-700">
                        Private
                      </span>
                    {/if}
                    {#if project.isDraft}
                      <span class="shrink-0 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800">
                        Draft
                      </span>
                    {/if}
                  </div>
                  <span class="block truncate text-[11px] text-slate-500">
                    {project.sector} · {project.updatedLabel}
                  </span>
                </div>
              </a>

              <div class="flex shrink-0 items-center gap-1.5">
                {#if isAuthor}
                  <a
                    href={`/projects/${project.id}/edit`}
                    class="inline-flex items-center gap-1 rounded-full bg-[#F5F3FF] px-2.5 py-1 text-[11px] font-bold text-[#6D28D9] no-underline transition hover:bg-[#EDE9FE] hover:no-underline"
                  >
                    <span>{project.isDraft ? 'Resume' : 'Edit'}</span>
                  </a>
                {/if}
                <a
                  href={`/projects/${project.id}`}
                  aria-label="Open project"
                  title="View project"
                  class="inline-flex h-8 w-8 items-center justify-center rounded-full text-slate-600 no-underline transition hover:bg-slate-100 hover:text-slate-900 hover:no-underline"
                >
                  <Icon name="more-horizontal" size={18} />
                </a>
              </div>
            </div>

            <!-- 2. Full-Bleed Edge-to-Edge Media Stage -->
            <a
              href={`/projects/${project.id}`}
              class="relative block aspect-[4/3] w-full overflow-hidden border-y border-slate-100 bg-[#0E0720] no-underline"
            >
              {#if coverMedia}
                {#if coverMedia.kind === 'video'}
                  <!-- svelte-ignore a11y_media_has_caption -->
                  <video src={coverMedia.url} muted playsinline preload="metadata" class="h-full w-full object-cover transition duration-500 group-hover:scale-[1.02]"></video>
                {:else}
                  <img src={coverMedia.url} alt={coverMedia.title} class="h-full w-full object-cover transition duration-500 group-hover:scale-[1.02]" />
                {/if}
              {:else}
                <div class="flex h-full w-full flex-col items-center justify-center gap-1.5 bg-gradient-to-br from-[#1E1B4B] via-[#4C1D95] to-[#7C3AED] text-white/85">
                  <Icon name="rocket" size={32} />
                  <span class="text-[11px] font-bold tracking-wider uppercase text-purple-100/90">{project.sector}</span>
                </div>
              {/if}

              {#if project.media.length > 1}
                <span class="pointer-events-none absolute top-2.5 right-2.5 rounded-full bg-black/70 px-2 py-0.5 text-[10px] font-bold tabular-nums text-white backdrop-blur-md">
                  1 / {project.media.length}
                </span>
              {/if}
            </a>

            <!-- 3. Instagram Action Row + Inline Author & Caption (No Title) -->
            <div class="flex flex-1 flex-col gap-2 px-3.5 pt-2.5 pb-3.5">
              <div class="flex items-center justify-between gap-2 text-slate-900">
                <div class="flex items-center gap-4">
                  <a
                    href={`/projects/${project.id}`}
                    class="inline-flex items-center gap-1.5 text-[13px] font-semibold text-slate-900 no-underline transition hover:text-rose-500 hover:no-underline"
                  >
                    <Icon name="heart" size={19} class={project.isLiked ? 'text-rose-500' : ''} />
                    <span class="tabular-nums">{project.likesCount ?? 0}</span>
                  </a>
                  <a
                    href={`/projects/${project.id}`}
                    class="inline-flex items-center gap-1.5 text-[13px] font-semibold text-slate-900 no-underline transition hover:text-[#6D28D9] hover:no-underline"
                  >
                    <Icon name="message-square" size={18} />
                    <span class="tabular-nums">{project.commentsCount ?? 0}</span>
                  </a>
                  <a
                    href={`/projects/${project.id}`}
                    aria-label="View project details"
                    class="inline-flex items-center text-slate-900 no-underline transition hover:text-[#6D28D9] hover:no-underline"
                  >
                    <Icon name="send" size={18} />
                  </a>
                </div>

                <a
                  href={`/projects/${project.id}`}
                  aria-label="Open project"
                  class="inline-flex items-center text-slate-900 no-underline transition hover:text-[#6D28D9] hover:no-underline"
                >
                  <Icon name="bookmark" size={19} />
                </a>
              </div>

              <!-- Inline Bold Author + Caption (Without Title) -->
              <p class="line-clamp-3 text-[13px] leading-relaxed text-slate-800">
                <a
                  href={`/u/${project.authorHandle}`}
                  class="mr-1.5 font-bold text-slate-900 no-underline hover:text-[#6D28D9] hover:no-underline"
                >
                  {project.authorName}
                </a>
                <a
                  href={`/projects/${project.id}`}
                  class="text-slate-700 no-underline hover:text-slate-900 hover:no-underline"
                >
                  {captionText}
                </a>
              </p>

              <!-- Keywords & domains stay in the background (no hashtags on cards) -->

              {#if latestComment}
                <p class="mt-auto truncate text-xs text-slate-600">
                  <strong class="mr-1.5 font-bold text-slate-900">{latestComment.authorName}</strong>
                  <span>{latestComment.body}</span>
                </p>
              {/if}
            </div>
          </article>
        {/each}

        <!-- Add Project Box (Occupies Remaining 50% Slot in 2-Column Grid) -->
        <a
          href="/projects/new"
          class="group flex h-full min-h-[280px] flex-col items-center justify-center gap-3 rounded-2xl border-2 border-dashed border-[#C4B5FD] bg-white/85 p-8 text-center no-underline shadow-[0_2px_10px_rgba(30,27,75,0.03)] transition duration-200 hover:-translate-y-0.5 hover:border-[#6D4AFF] hover:bg-[#FAF9FF] hover:no-underline hover:shadow-[0_12px_28px_rgba(109,74,255,0.10)]"
        >
          <span class="inline-flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-r from-[#6366F1] via-[#7C3AED] to-[#8B5CF6] text-white shadow-[0_6px_16px_rgba(109,74,255,0.28)] transition-transform duration-200 group-hover:scale-105">
            <Icon name="plus" size={24} />
          </span>
          <div>
            <span class="block text-base font-bold text-[#1E1B4B] transition group-hover:text-[#6D4AFF]">
              + {$t.dashboard.addProject}
            </span>
            <span class="mt-1 block max-w-xs text-xs font-medium text-slate-500">
              Start a new project with STEM details, cover media, and contributor invitations
            </span>
          </div>
        </a>
      </div>
    {/if}
  </div>
{/if}
