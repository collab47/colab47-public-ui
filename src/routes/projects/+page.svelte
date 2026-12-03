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
          Projects you created or joined as an accepted contributor
        </p>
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
          <article class="group flex flex-col overflow-hidden rounded-2xl border border-[#E8EAF6] bg-white shadow-[0_2px_10px_rgba(30,27,75,0.04)] transition duration-200 hover:-translate-y-0.5 hover:border-[#C4B5FD] hover:shadow-[0_12px_28px_rgba(109,74,255,0.12)]">
            <!-- YouTube 16:9 Thumbnail Frame -->
            <a href={`/projects/${project.id}`} class="relative block aspect-video overflow-hidden bg-[#0E0720] no-underline">
              {#if coverMedia}
                {#if coverMedia.kind === 'video'}
                  <!-- svelte-ignore a11y_media_has_caption -->
                  <video src={coverMedia.url} muted playsinline preload="metadata" class="h-full w-full object-cover transition duration-500 group-hover:scale-105"></video>
                {:else}
                  <img src={coverMedia.url} alt={coverMedia.title} class="h-full w-full object-cover transition duration-500 group-hover:scale-105" />
                {/if}
              {:else}
                <div class="flex h-full w-full flex-col items-center justify-center gap-1.5 bg-gradient-to-br from-[#1E1B4B] via-[#4C1D95] to-[#7C3AED] text-white/85">
                  <Icon name="rocket" size={32} />
                  <span class="text-[10px] font-bold tracking-wider uppercase text-purple-100/90">{project.sector}</span>
                </div>
              {/if}

              <div class="pointer-events-none absolute inset-x-0 bottom-0 h-14 bg-gradient-to-t from-black/75 via-black/25 to-transparent"></div>

              <!-- Top-Left Status / Draft Pill -->
              <div class="pointer-events-none absolute top-2.5 left-2.5 flex items-center gap-1.5">
                {#if project.isDraft}
                  <span class="rounded-full bg-amber-500/95 px-2.5 py-0.5 text-[10px] font-extrabold tracking-wide text-white uppercase shadow-xs">
                    Draft
                  </span>
                {:else}
                  <span class="inline-flex items-center gap-1 rounded-full bg-black/75 px-2.5 py-0.5 text-[10px] font-extrabold tracking-wide text-white uppercase backdrop-blur-md">
                    <span class="h-1.5 w-1.5 rounded-full {project.status === 'completed' ? 'bg-emerald-400' : 'bg-fuchsia-400'}"></span>
                    <span>{project.status.replace('_', ' ')}</span>
                  </span>
                {/if}
              </div>

              <!-- Top-Right Media Count Badge -->
              {#if project.media.length > 0}
                <span class="pointer-events-none absolute top-2.5 right-2.5 inline-flex items-center gap-1 rounded-md bg-black/75 px-2 py-0.5 text-[10px] font-bold text-white backdrop-blur-md">
                  <Icon name={coverMedia?.kind === 'video' ? 'play' : 'image'} size={10} />
                  <span>{project.media.length}</span>
                </span>
              {/if}

              <!-- Bottom-Right Sector Tag -->
              <span class="pointer-events-none absolute right-2.5 bottom-2 rounded-md bg-black/80 px-2 py-0.5 text-[10px] font-bold text-white backdrop-blur-xs">
                {project.sector}
              </span>
            </a>

            <!-- YouTube Channel Avatar + Title + Subtitle -->
            <div class="flex flex-1 flex-col gap-3 p-4">
              <div class="flex items-start gap-2.5">
                <div class="shrink-0 rounded-full bg-gradient-to-tr from-[#7C3AED] via-[#A855F7] to-[#EC4899] p-[2px]">
                  <div class="rounded-full bg-white p-[1px]">
                    <Avatar name={project.authorName} size="sm" />
                  </div>
                </div>
                <div class="min-w-0 flex-1">
                  <a
                    href={`/projects/${project.id}`}
                    class="line-clamp-2 text-base leading-snug font-bold text-[#1E1B4B] no-underline transition hover:text-[#6D4AFF] hover:no-underline"
                  >
                    {project.title}
                  </a>
                  <p class="mt-0.5 truncate text-[11px] font-medium text-slate-500">
                    {project.authorName} · {project.contributorsCount} {project.contributorsCount === 1 ? 'member' : 'members'} · {project.updatedLabel}
                  </p>
                </div>
              </div>

              {#if project.brief}
                <p class="line-clamp-2 text-xs leading-relaxed text-slate-600">{project.brief}</p>
              {/if}

              {#if project.tags.length > 0}
                <div class="flex flex-wrap gap-1.5">
                  {#each project.tags.slice(0, 4) as tag (tag)}
                    <span class="rounded-full bg-[#F5F3FF] px-2 py-0.5 text-[10px] font-semibold text-[#6D28D9]">
                      #{tag}
                    </span>
                  {/each}
                </div>
              {/if}

              <!-- Instagram-Style Bottom Engagement Bar -->
              <div class="mt-auto flex items-center justify-between gap-2 border-t border-slate-100 pt-2.5 text-xs">
                <div class="flex items-center gap-3.5 text-slate-600">
                  <span class="inline-flex items-center gap-1 font-bold">
                    <Icon name="heart" size={14} class="text-rose-500" />
                    <span class="tabular-nums">{project.likesCount ?? 0}</span>
                  </span>
                  <span class="inline-flex items-center gap-1 font-bold">
                    <Icon name="message-square" size={14} class="text-slate-500" />
                    <span class="tabular-nums">{project.commentsCount ?? 0}</span>
                  </span>
                </div>

                <div class="flex items-center gap-2">
                  <a
                    href={`/projects/${project.id}`}
                    class="inline-flex items-center gap-1 text-[11px] font-bold text-slate-600 no-underline hover:text-[#6D4AFF] hover:underline"
                  >
                    <Icon name="eye" size={13} />
                    <span>View</span>
                  </a>
                  {#if isAuthor}
                    <a
                      href={`/projects/${project.id}/edit`}
                      class="inline-flex items-center gap-1 rounded-full border border-[#DDD6FE] bg-[#F5F3FF] px-2.5 py-1 text-[11px] font-bold text-[#5B3DF5] no-underline hover:bg-[#EDE9FE] hover:no-underline"
                    >
                      <Icon name="file-text" size={12} />
                      <span>{project.isDraft ? 'Resume Draft' : $t.forms.editProject}</span>
                    </a>
                  {/if}
                </div>
              </div>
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
