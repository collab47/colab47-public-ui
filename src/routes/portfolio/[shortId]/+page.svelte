<script lang="ts">
  import { page } from '$app/stores';
  import { onMount } from 'svelte';
  import { ApiError, ensureFreshSession } from '$lib/api/client';
  import { dashboardApi } from '$lib/api/dashboard.api';
  import {
    projectsApi,
    type ApiProject,
    type ProjectSectionData,
    type ProjectSectionMediaItem,
  } from '$lib/api/projects.api';
  import SupervisorVerificationCard from '$lib/components/projects/SupervisorVerificationCard.svelte';
  import { authState, pushToast } from '$lib/stores';
  import { Avatar, Badge, Icon, SeoHead, Spinner, Wordmark } from '$ui';
  import ProjectStepperIllustration from '$lib/components/projects/ProjectStepperIllustration.svelte';

  const shortId = $derived($page.params.shortId ?? '');

  let isLoading = $state(true);
  let loadError = $state('');
  let project = $state<ApiProject | null>(null);
  let lightboxItem = $state<{ kind: 'image' | 'video'; url: string; caption?: string } | null>(null);
  let updatingVisibility = $state(false);
  let sharingMediaId = $state<string | null>(null);
  let verifyScope = $state('');
  let verifyRemarks = $state('');
  let respondingVerification = $state(false);

  const sd = $derived<ProjectSectionData>((project?.sectionData ?? {}) as ProjectSectionData);
  const isQuickProject = $derived(project?.projectFormat === 'quick');
  const pendingVerificationForViewer = $derived.by(() => {
    const uid = $authState.user?.id;
    if (!uid || !project?.verifications) return null;
    return project.verifications.find((v) => v.supervisorId === uid && v.status === 'pending') ?? null;
  });

  const TRL_DESCRIPTIONS: Record<number, string> = {
    1: 'TRL 1 — Basic principles observed',
    2: 'TRL 2 — Technology concept formulated',
    3: 'TRL 3 — Experimental proof of concept',
    4: 'TRL 4 — Technology validated in lab',
    5: 'TRL 5 — Technology validated in relevant environment',
    6: 'TRL 6 — Technology demonstrated in relevant environment',
    7: 'TRL 7 — System prototype demonstration in operational environment',
    8: 'TRL 8 — System complete and qualified',
    9: 'TRL 9 — Actual system proven in operational environment',
  };

  const resolvedTrl = $derived<number | null>(project?.trl ?? sd.additionalInfo?.trl ?? null);
  const testingAssemblyData = $derived(sd.testingAssembly ?? sd.prototypeTesting);
  const prototypeShowcaseData = $derived(sd.prototypeShowcasing);

  const coverImage = $derived(
    project?.media.find((m) => m.kind === 'image' && m.isCover) ??
      project?.media.find((m) => m.kind === 'image') ??
      null,
  );

  const portfolioUrl = $derived(
    typeof window !== 'undefined' ? window.location.href : `/portfolio/${shortId}`,
  );

  onMount(async () => {
    isLoading = true;
    loadError = '';
    try {
      await ensureFreshSession().catch(() => false);
      const hasToken = Boolean(authState.get().accessToken);
      project = await projectsApi.getPortfolioByShortId(shortId, { auth: hasToken });
    } catch (err) {
      loadError =
        err instanceof ApiError
          ? err.message
          : 'This project portfolio is unavailable or has not been published yet.';
    } finally {
      isLoading = false;
    }
  });

  async function copyLink(): Promise<void> {
    try {
      await navigator.clipboard.writeText(portfolioUrl);
      pushToast({ tone: 'success', title: 'Portfolio link copied', message: portfolioUrl });
    } catch {
      pushToast({ tone: 'info', title: 'Portfolio link', message: portfolioUrl });
    }
  }

  function hasMedia(list: ProjectSectionMediaItem[] | undefined): boolean {
    return Boolean(list && list.length > 0);
  }

  async function togglePortfolioVisibility(): Promise<void> {
    if (!project || !project.canEdit || updatingVisibility) return;
    const nextVisibility = project.visibility === 'private' ? 'public' : 'private';
    updatingVisibility = true;
    try {
      const updated = await projectsApi.update(project.id, { visibility: nextVisibility });
      project = updated;
      pushToast({
        tone: 'success',
        title: nextVisibility === 'public' ? 'Portfolio is now Public' : 'Portfolio is now Private',
        message:
          nextVisibility === 'public'
            ? 'Anyone with this link and investors on Collab47 can view this portfolio.'
            : 'Only you, your collaborators, and your assigned supervisor can view this portfolio.',
      });
    } catch (err) {
      pushToast({
        tone: 'error',
        title: 'Could not update visibility',
        message: err instanceof ApiError ? err.message : 'Please try again.',
      });
    } finally {
      updatingVisibility = false;
    }
  }

  async function sharePortfolioMediaToFeed(item: ProjectSectionMediaItem, sectionLabel: string): Promise<void> {
    if (!project || sharingMediaId) return;
    sharingMediaId = item.id;
    try {
      const caption = item.caption?.trim();
      const body = caption
        ? `${caption}\n\nFrom "${project.title}" (${sectionLabel}) — view full portfolio on Collab47.`
        : `Sharing ${item.kind === 'video' ? 'a video' : 'a visual'} from "${project.title}" (${sectionLabel}) on Collab47.`;
      await dashboardApi.createPost({
        postType: 'project_showcase',
        body,
        attachedProjectId: project.id,
        tags: [],
        media: [
          {
            kind: item.kind,
            url: item.url,
            title: caption || `${project.title} — ${sectionLabel}`,
            isCover: item.kind === 'image',
          },
        ],
      });
      pushToast({
        tone: 'success',
        title: 'Shared to your feed!',
        message: `This ${item.kind} is now live on your Collab47 feed (without hashtags).`,
      });
    } catch (err) {
      pushToast({
        tone: 'error',
        title: 'Could not share to feed',
        message: err instanceof ApiError ? err.message : 'Please try again.',
      });
    } finally {
      sharingMediaId = null;
    }
  }

  async function handleSupervisorDecision(action: 'verify' | 'reject'): Promise<void> {
    if (!project || !pendingVerificationForViewer || respondingVerification) return;
    respondingVerification = true;
    try {
      const updatedRecord = await projectsApi.respondToVerification(pendingVerificationForViewer.id, {
        action,
        verificationScope: verifyScope.trim() || undefined,
        reviewerRemarks: verifyRemarks.trim() || undefined,
      });
      project = await projectsApi.getPortfolioByShortId(shortId, { auth: true });
      verifyScope = '';
      verifyRemarks = '';
      pushToast({
        tone: action === 'verify' ? 'success' : 'info',
        title: action === 'verify' ? 'Portfolio Verified!' : 'Verification Declined',
        message:
          action === 'verify'
            ? `Your ${updatedRecord.supervisorType === 'industry' ? 'Industry' : 'Academic'} Supervisor Verified badge is now displayed on this portfolio.`
            : 'The project owner has been notified of your decision.',
      });
    } catch (err) {
      pushToast({
        tone: 'error',
        title: 'Verification action failed',
        message: err instanceof ApiError ? err.message : 'Please try again.',
      });
    } finally {
      respondingVerification = false;
    }
  }
  const portfolioSeoDescription = $derived(
    (project?.problemStatement || project?.brief || 'Verified STEM project portfolio on Collab47.').slice(0, 160),
  );

  const portfolioJsonLd = $derived(
    project
      ? {
          '@context': 'https://schema.org',
          '@type': 'CreativeWork',
          name: project.title,
          description: portfolioSeoDescription,
          author: {
            '@type': 'Person',
            name: project.authorName,
          },
          keywords: project.keywords.join(', '),
          image: coverImage?.url ?? 'https://collab47.com/images/carasoul-bg.png',
          url: `https://collab47.com/portfolio/${shortId}`,
        }
      : undefined,
  );
</script>

<SeoHead
  title={project?.title ? `${project.title} · Project Portfolio` : 'Project Portfolio'}
  description={portfolioSeoDescription}
  keywords={project?.keywords?.length ? `${project.keywords.join(', ')}, Collab47 portfolio` : undefined}
  canonicalPath={`/portfolio/${shortId}`}
  image={coverImage?.url ?? '/images/carasoul-bg.png'}
  imageAlt={project?.title ?? 'Collab47 Project Portfolio'}
  type="article"
  jsonLd={portfolioJsonLd}
/>

<div class="mx-auto flex w-full max-w-5xl flex-col gap-5 px-4 py-6 sm:px-6 lg:px-8">
  <!-- Top Action Bar -->
  <div class="flex flex-wrap items-center justify-between gap-3 print:hidden">
    <div class="flex items-center gap-2">
      <a
        href={$authState.user ? '/projects' : '/'}
        class="inline-flex items-center gap-1.5 rounded-xl border border-[#E2E5F5] bg-white px-3 py-2 text-xs font-bold text-[#1E1B4B] no-underline shadow-2xs transition hover:border-[#6D4AFF] hover:text-[#6D4AFF] hover:no-underline"
      >
        <Icon name="arrow-left" size={14} />
        <span>{$authState.user ? 'My Projects' : 'Collab47 Home'}</span>
      </a>
    </div>

    {#if project}
      <div class="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onclick={copyLink}
          class="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[#DDD6FE] bg-[#F5F3FF] px-3.5 py-2 text-xs font-bold text-[#5B3DF5] transition hover:bg-[#EDE9FE]"
        >
          <Icon name="share-2" size={14} />
          <span>Copy Portfolio Link</span>
        </button>
        <button
          type="button"
          onclick={() => window.print()}
          class="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[#E2E5F5] bg-white px-3.5 py-2 text-xs font-bold text-[#1E1B4B] transition hover:border-[#6D4AFF] hover:text-[#6D4AFF]"
        >
          <Icon name="file-down" size={14} />
          <span>Print / Save PDF</span>
        </button>
        {#if project.canEdit}
          <button
            type="button"
            disabled={updatingVisibility}
            onclick={() => void togglePortfolioVisibility()}
            class="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-bold transition disabled:opacity-60 {project.visibility === 'private'
              ? 'border-slate-300 bg-slate-100 text-slate-800 hover:bg-slate-200'
              : 'border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'}"
          >
            <Icon name={project.visibility === 'private' ? 'lock' : 'globe'} size={14} />
            <span>{project.visibility === 'private' ? 'Private (Switch to Public)' : 'Public (Switch to Private)'}</span>
          </button>
          <a
            href={`/projects/${project.id}/edit`}
            class="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#5B3DF5] via-[#6D4AFF] to-[#7C3AED] px-4 py-2 text-xs font-bold text-white no-underline shadow-sm transition hover:brightness-105 hover:no-underline"
          >
            <Icon name="file-pen" size={14} />
            <span>Edit Project</span>
          </a>
        {/if}
      </div>
    {/if}
  </div>

  {#if isLoading}
    <div class="flex min-h-[45vh] flex-col items-center justify-center gap-3 rounded-3xl border border-[#E8EAF6] bg-white p-10">
      <Spinner size="lg" />
      <p class="text-sm font-semibold text-slate-600">Loading project portfolio...</p>
    </div>
  {:else if loadError || !project}
    <div class="flex flex-col items-start gap-3 rounded-3xl border border-rose-200 bg-rose-50 p-6 text-rose-800">
      <div class="flex items-center gap-2 font-extrabold">
        <Icon name="alert-circle" size={18} />
        <span>Portfolio not found</span>
      </div>
      <p class="text-xs">{loadError}</p>
    </div>
  {:else}
    <!-- Supervisor Verification Review Panel (visible only to the assigned pending supervisor) -->
    {#if pendingVerificationForViewer}
      <section class="rounded-3xl border-2 border-emerald-300 bg-emerald-50/80 p-5 shadow-xs print:hidden">
        <div class="flex items-start gap-3">
          <span class="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-600 text-white">
            <Icon name="shield-check" size={20} />
          </span>
          <div class="min-w-0 flex-1">
            <h2 class="text-base font-extrabold text-emerald-950">
              Supervisor Verification Requested ({pendingVerificationForViewer.supervisorType === 'industry' ? 'Industry' : 'Academic'} Supervisor)
            </h2>
            <p class="mt-0.5 text-xs text-emerald-900">
              {project.authorName} sent this portfolio to you for verification. Review the project details below and confirm if it authentically represents their work.
            </p>
            {#if pendingVerificationForViewer.requestNote}
              <p class="mt-2 rounded-xl border border-emerald-200 bg-white/80 px-3 py-2 text-xs italic text-emerald-900">
                Note from submitter: "{pendingVerificationForViewer.requestNote}"
              </p>
            {/if}
            <div class="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <input
                type="text"
                bind:value={verifyScope}
                placeholder="Scope reviewed (e.g., Prototype demo & lab log)"
                class="rounded-xl border border-emerald-200 bg-white px-3 py-2 text-xs text-slate-900 outline-none focus:border-emerald-600"
              />
              <input
                type="text"
                bind:value={verifyRemarks}
                placeholder="Optional supervisor remarks..."
                class="rounded-xl border border-emerald-200 bg-white px-3 py-2 text-xs text-slate-900 outline-none focus:border-emerald-600"
              />
            </div>
            <div class="mt-3 flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={respondingVerification}
                onclick={() => void handleSupervisorDecision('verify')}
                class="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-extrabold text-white shadow-xs transition hover:bg-emerald-700 disabled:opacity-60"
              >
                <Icon name="check-circle" size={14} />
                <span>{respondingVerification ? 'Submitting...' : 'Verify Portfolio'}</span>
              </button>
              <button
                type="button"
                disabled={respondingVerification}
                onclick={() => void handleSupervisorDecision('reject')}
                class="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-rose-200 bg-white px-4 py-2 text-xs font-bold text-rose-700 transition hover:bg-rose-50 disabled:opacity-60"
              >
                <Icon name="x" size={14} />
                <span>Decline</span>
              </button>
            </div>
          </div>
        </div>
      </section>
    {/if}

    <article class="overflow-hidden rounded-3xl border border-[#DDD6FE] bg-white shadow-[0_14px_40px_rgba(91,61,245,0.08)]">
      <!-- Branded Portfolio Header -->
      <div class="bg-gradient-to-b from-[#FAF9FF] via-[#F5F3FF]/80 to-white px-6 pt-5 pb-6 sm:px-8">
        <div class="flex flex-wrap items-center justify-between gap-3">
          <div class="flex flex-wrap items-center gap-3">
            <Wordmark size="sm" />
            <span class="hidden h-5 w-px bg-[#C4B5FD] sm:inline-block"></span>
            <span class="text-xs font-extrabold text-[#1E1B4B]">
              {isQuickProject ? 'Quick Project Portfolio' : 'Advanced Project Portfolio'}
            </span>
            <span class="rounded-full bg-[#EDE9FE] px-2.5 py-0.5 font-mono text-[11px] font-bold text-[#4C1D95]">
              {project.shortId}
            </span>
          </div>
          {#if !isQuickProject}
            <ProjectStepperIllustration />
          {/if}
        </div>

        <div class="mt-4 flex flex-wrap items-center gap-2">
          {#if project.verificationStatus === 'verified'}
            <span class="inline-flex items-center gap-1.5 rounded-full bg-emerald-600 px-3 py-1 text-xs font-extrabold text-white shadow-xs">
              <Icon name="shield-check" size={13} />
              <span>
                Verified by {project.verifiedByName ?? 'Supervisor'} ·
                {project.verifiedSupervisorType === 'industry' ? 'Industry' : 'Academic'} Supervisor
              </span>
            </span>
          {:else if project.verificationStatus === 'pending'}
            <span class="inline-flex items-center gap-1 rounded-full border border-amber-300 bg-amber-50 px-3 py-0.5 text-xs font-bold text-amber-800">
              <Icon name="clock" size={12} />
              <span>Verification Pending</span>
            </span>
          {/if}
          {#if project.visibility === 'private'}
            <span class="inline-flex items-center gap-1 rounded-full border border-slate-300 bg-slate-100 px-3 py-0.5 text-xs font-bold text-slate-700">
              <Icon name="lock" size={12} />
              <span>Private Portfolio</span>
            </span>
          {/if}
          <Badge tone={project.workbenchStatus === 'completed' ? 'moss' : 'saffron'}>
            {project.workbenchStatus === 'idea'
              ? 'Idea Stage'
              : project.workbenchStatus === 'completed'
                ? 'Completed'
                : 'Ongoing'}
          </Badge>
          {#if resolvedTrl}
            <span class="rounded-full border border-emerald-200 bg-emerald-50 px-3 py-0.5 text-xs font-extrabold text-emerald-700">
              TRL {resolvedTrl}
            </span>
          {/if}
          {#each project.broadDomains.length > 0 ? project.broadDomains : [project.sector] as domain (domain)}
            <span class="rounded-full bg-[#EDE9FE] px-3 py-0.5 text-xs font-bold text-[#5B3DF5]">
              {domain}
            </span>
          {/each}
        </div>

        <h1 class="mt-3 text-2xl font-extrabold tracking-tight text-[#1E1B4B] sm:text-3xl">
          {project.title}
        </h1>

        <div class="mt-2.5 flex flex-wrap items-center gap-2 text-xs font-semibold text-slate-600">
          <a
            href={`/u/${project.authorHandle}`}
            class="inline-flex items-center gap-2 font-extrabold text-[#5B3DF5] no-underline hover:underline"
          >
            <Avatar name={project.authorName} src={project.authorAvatarUrl} size="xs" />
            <span>{project.authorName}</span>
          </a>
          {#if project.keywords.length > 0}
            <span>· Keywords: {project.keywords.join(', ')}</span>
          {/if}
        </div>

        {#if coverImage}
          <div class="mt-5 overflow-hidden rounded-2xl border border-[#DDD6FE] bg-[#FAF9FF]">
            <img
              src={coverImage.url}
              alt={project.title}
              class="max-h-[420px] w-full object-cover"
            />
          </div>
        {/if}
      </div>

      <div class="flex flex-col gap-6 px-6 pb-8 sm:px-8">
        <!-- Step 1: Problem, Solution & Sponsors -->
        <section class="rounded-2xl border border-[#DDD6FE] bg-[#FAF9FF]/50 p-5">
          <h2 class="mb-4 flex items-center gap-2 text-base font-extrabold text-[#1E1B4B]">
            <span class="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-[#EDE9FE] text-[#5B3DF5]">
              <Icon name="clipboard-list" size={18} />
            </span>
            <span>Step 1: Project Identity</span>
          </h2>
          <div class="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div class="rounded-xl border border-[#ECEAF9] bg-white p-4">
              <h3 class="flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wide text-[#5B3DF5]">
                <Icon name="target" size={14} />
                <span>Problem</span>
              </h3>
              <p class="mt-1.5 text-sm leading-relaxed text-[#1E1B4B]">
                {project.problemStatement || project.brief || '—'}
              </p>
            </div>
            <div class="rounded-xl border border-[#ECEAF9] bg-white p-4">
              <h3 class="flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wide text-[#5B3DF5]">
                <Icon name="lightbulb" size={14} />
                <span>Proposed Solution</span>
              </h3>
              <p class="mt-1.5 text-sm leading-relaxed text-[#1E1B4B]">
                {sd.solution || project.expectedDeliverables || 'Not specified yet.'}
              </p>
            </div>
          </div>

          {#if sd.sponsors && sd.sponsors.length > 0}
            <div class="mt-4 rounded-xl border border-[#ECEAF9] bg-white p-4">
              <h3 class="flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wide text-[#5B3DF5]">
                <Icon name="handshake" size={14} />
                <span>Project Sponsors</span>
              </h3>
              <div class="mt-2 flex flex-wrap gap-2">
                {#each sd.sponsors as sp (sp.id)}
                  <span class="inline-flex items-center gap-1.5 rounded-full bg-[#EDE9FE] px-3 py-1 text-xs font-bold text-[#1E1B4B]">
                    <span>{sp.name}</span>
                    <span class="rounded-full bg-white px-2 py-0.5 text-[10px] font-extrabold text-[#5B3DF5]">
                      {sp.supportType === 'in_kind' ? 'In-kind' : 'Cash'}
                    </span>
                  </span>
                {/each}
              </div>
            </div>
          {/if}
        </section>

        <!-- Step 2: Project Team & Collaborator Search -->
        {#if (sd.teamMembers && sd.teamMembers.length > 0) || (sd.lookingForCollaborator && sd.collaboratorRequirements && sd.collaboratorRequirements.length > 0)}
          <section class="rounded-2xl border border-[#DDD6FE] bg-white p-5">
            <h2 class="mb-4 flex items-center gap-2 text-base font-extrabold text-[#1E1B4B]">
              <span class="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-[#EDE9FE] text-[#5B3DF5]">
                <Icon name="users" size={18} />
              </span>
              <span>Step 2: Project Team</span>
            </h2>

            <div class="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <div class="flex items-center gap-2.5 rounded-xl border border-[#ECEAF9] bg-[#FAF9FF] px-3.5 py-2.5 text-xs">
                <Avatar name={project.authorName} src={project.authorAvatarUrl} size="sm" />
                <div>
                  <strong class="block font-extrabold text-[#1E1B4B]">{project.authorName}</strong>
                  <span class="text-slate-500">Project Lead</span>
                </div>
              </div>
              {#each sd.teamMembers ?? [] as member (member.id)}
                {@const matchedContributor = project.contributors.find(
                  (c) =>
                    (member.email && c.email && c.email.toLowerCase() === member.email.toLowerCase()) ||
                    (member.name && c.name.toLowerCase() === member.name.toLowerCase()),
                )}
                <div class="flex items-center gap-2.5 rounded-xl border border-[#ECEAF9] bg-[#FAF9FF] px-3.5 py-2.5 text-xs">
                  <Avatar
                    name={member.name || 'Team Member'}
                    src={matchedContributor?.avatarUrl ?? null}
                    size="sm"
                  />
                  <div>
                    <strong class="block font-extrabold text-[#1E1B4B]">{member.name || 'Team Member'}</strong>
                    <span class="text-slate-500">{member.affiliation || 'Collaborator'}</span>
                  </div>
                </div>
              {/each}
            </div>

            {#if sd.lookingForCollaborator && sd.collaboratorRequirements && sd.collaboratorRequirements.length > 0}
              <div class="mt-4 rounded-xl border border-[#DDD6FE] bg-[#F5F3FF]/70 p-4">
                <h3 class="flex items-center gap-1.5 text-xs font-extrabold text-[#4C1D95]">
                  <Icon name="sparkles" size={14} />
                  <span>Open Collaborator Requirements</span>
                </h3>
                <div class="mt-2 flex flex-col gap-2">
                  {#each sd.collaboratorRequirements as req (req.id)}
                    <div class="flex flex-wrap items-center gap-1.5 text-xs">
                      {#each req.domains as d (d)}
                        <span class="rounded-full bg-white px-2.5 py-0.5 font-bold text-[#1E1B4B] ring-1 ring-[#DDD6FE]">{d}</span>
                      {/each}
                      {#each req.skills as sk (sk)}
                        <span class="rounded-full bg-[#EDE9FE] px-2.5 py-0.5 font-bold text-[#5B3DF5]">{sk}</span>
                      {/each}
                    </div>
                  {/each}
                </div>
              </div>
            {/if}
          </section>
        {/if}

        <!-- Quick Project Evidence Section (2 pictures + 1 video) -->
        {#if isQuickProject && hasMedia(sd.quickEvidence?.media)}
          <section class="flex flex-col gap-3 rounded-2xl border border-[#DDD6FE] bg-white p-5">
            <h2 class="flex items-center gap-2 text-base font-extrabold text-[#1E1B4B]">
              <span class="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-[#EDE9FE] text-[#5B3DF5]">
                <Icon name="image" size={18} />
              </span>
              <span>Project Evidence</span>
            </h2>
            <div class="flex flex-col gap-4">
              {#each sd.quickEvidence?.media ?? [] as item (item.id)}
                <div class="overflow-hidden rounded-xl border border-[#DDD6FE] bg-[#FAF9FF]">
                  {#if item.kind === 'video'}
                    <video src={item.url} controls class="aspect-video w-full object-cover">
                      <track kind="captions" />
                    </video>
                  {:else}
                    <button type="button" onclick={() => (lightboxItem = item)} class="block w-full cursor-pointer">
                      <img src={item.url} alt={item.caption || 'Project evidence'} class="max-h-[420px] w-full object-cover" />
                    </button>
                  {/if}
                  <div class="flex flex-wrap items-center justify-between gap-2 px-3 py-2">
                    <span class="text-xs font-semibold text-slate-600">{item.caption || (item.kind === 'video' ? 'Evidence video' : 'Evidence photo')}</span>
                    {#if project.canEdit}
                      <button
                        type="button"
                        disabled={sharingMediaId === item.id}
                        onclick={() => void sharePortfolioMediaToFeed(item, 'Project Evidence')}
                        class="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-[#DDD6FE] bg-white px-2.5 py-1 text-[11px] font-bold text-[#5B3DF5] transition hover:bg-[#EDE9FE] disabled:opacity-60 print:hidden"
                      >
                        <Icon name="share-2" size={12} />
                        <span>{sharingMediaId === item.id ? 'Sharing...' : 'Share to my feed'}</span>
                      </button>
                    {/if}
                  </div>
                </div>
              {/each}
            </div>
          </section>
        {/if}

        <!-- Step 3: Design -->
        {#if !isQuickProject && (sd.projectNeed?.description || hasMedia(sd.projectNeed?.media) || sd.preliminaryDesign?.description || hasMedia(sd.preliminaryDesign?.media) || sd.detailedDesign?.description || hasMedia(sd.detailedDesign?.media) || (sd.detailedDesign?.standards?.length ?? 0) > 0 || (sd.detailedDesign?.bom?.length ?? 0) > 0)}
          <section class="flex flex-col gap-5 rounded-2xl border border-[#DDD6FE] bg-white p-5">
            <h2 class="flex items-center gap-2 text-base font-extrabold text-[#1E1B4B]">
              <span class="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-[#EDE9FE] text-[#5B3DF5]">
                <Icon name="cog" size={18} />
              </span>
              <span>Step 3: Design</span>
            </h2>

            {#each [
              { title: '1. Project Need', icon: 'target' as const, data: sd.projectNeed },
              { title: '2. Preliminary Design', icon: 'monitor-box' as const, data: sd.preliminaryDesign },
              { title: '3. Detail Design', icon: 'cog' as const, data: sd.detailedDesign },
            ] as sub (sub.title)}
              {#if sub.data?.description || hasMedia(sub.data?.media)}
                <div class="flex flex-col gap-3 rounded-xl border border-[#ECEAF9] bg-[#FAF9FF]/50 p-4">
                  <h3 class="flex items-center gap-2 text-sm font-extrabold text-[#1E1B4B]">
                    <Icon name={sub.icon} size={16} class="text-[#5B3DF5]" />
                    <span>{sub.title}</span>
                  </h3>
                  {#if hasMedia(sub.data?.media)}
                    <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      {#each sub.data?.media ?? [] as item (item.id)}
                        <div class="overflow-hidden rounded-xl border border-[#DDD6FE] bg-white">
                          {#if item.kind === 'video'}
                            <video src={item.url} controls class="aspect-video w-full object-cover">
                              <track kind="captions" />
                            </video>
                          {:else}
                            <button
                              type="button"
                              onclick={() => (lightboxItem = item)}
                              class="block w-full cursor-pointer"
                            >
                              <img src={item.url} alt={item.caption || sub.title} class="aspect-video w-full object-cover" />
                            </button>
                          {/if}
                          <div class="flex flex-wrap items-center justify-between gap-2 px-3 py-1.5">
                            <span class="text-xs font-semibold text-slate-600">{item.caption || (item.kind === 'video' ? 'Video' : 'Photo')}</span>
                            {#if project.canEdit}
                              <button
                                type="button"
                                disabled={sharingMediaId === item.id}
                                onclick={() => void sharePortfolioMediaToFeed(item, sub.title)}
                                class="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-[#DDD6FE] bg-[#FAF9FF] px-2 py-0.5 text-[11px] font-bold text-[#5B3DF5] hover:bg-[#EDE9FE] disabled:opacity-60 print:hidden"
                              >
                                <Icon name="share-2" size={11} />
                                <span>{sharingMediaId === item.id ? 'Sharing...' : 'Share to my feed'}</span>
                              </button>
                            {/if}
                          </div>
                        </div>
                      {/each}
                    </div>
                  {/if}
                  {#if sub.data?.description}
                    <p class="whitespace-pre-line text-sm leading-relaxed text-[#1E1B4B]">
                      {sub.data.description}
                    </p>
                  {/if}
                </div>
              {/if}
            {/each}

            {#if sd.detailedDesign?.standards && sd.detailedDesign.standards.length > 0}
              <div>
                <h3 class="mb-2 flex items-center gap-2 text-sm font-extrabold text-[#1E1B4B]">
                  <Icon name="file-badge" size={16} class="text-[#5B3DF5]" />
                  <span>Design Standards / Codes</span>
                </h3>
                <div class="flex flex-wrap gap-2">
                  {#each sd.detailedDesign.standards as std (std.id)}
                    <span class="rounded-xl border border-[#DDD6FE] bg-[#F5F3FF] px-3 py-1.5 text-xs font-bold text-[#1E1B4B]">
                      <strong class="text-[#5B3DF5]">{std.codeNumber}</strong>
                      {std.codeName ? ` — ${std.codeName}` : ''}
                    </span>
                  {/each}
                </div>
              </div>
            {/if}

            {#if sd.detailedDesign?.bom && sd.detailedDesign.bom.length > 0}
              <div>
                <h3 class="mb-2 flex items-center gap-2 text-sm font-extrabold text-[#1E1B4B]">
                  <Icon name="boxes" size={16} class="text-[#5B3DF5]" />
                  <span>Bill of Materials (BOM)</span>
                </h3>
                <div class="overflow-x-auto rounded-xl border border-[#DDD6FE]">
                  <table class="w-full text-left text-xs">
                    <thead class="bg-[#EDE9FE] text-[#1E1B4B]">
                      <tr>
                        <th class="px-3 py-2 font-extrabold">S. No.</th>
                        <th class="px-3 py-2 font-extrabold">Item / Component</th>
                        <th class="px-3 py-2 font-extrabold">Specification / Description</th>
                        <th class="px-3 py-2 font-extrabold">Quantity</th>
                      </tr>
                    </thead>
                    <tbody class="divide-y divide-[#F1F2FA] bg-white">
                      {#each sd.detailedDesign.bom as row, idx (row.id)}
                        <tr>
                          <td class="px-3 py-2 font-bold text-[#5B3DF5]">{idx + 1}</td>
                          <td class="px-3 py-2 font-semibold text-[#1E1B4B]">{row.item}</td>
                          <td class="px-3 py-2 text-slate-600">{row.specification}</td>
                          <td class="px-3 py-2 font-bold text-[#1E1B4B]">{row.quantity}</td>
                        </tr>
                      {/each}
                    </tbody>
                  </table>
                </div>
              </div>
            {/if}
          </section>
        {/if}

        <!-- Step 4: Manufacturing -->
        {#if sd.manufacturing?.description || hasMedia(sd.manufacturing?.media)}
          <section class="flex flex-col gap-3 rounded-2xl border border-[#DDD6FE] bg-white p-5">
            <h2 class="flex items-center gap-2 text-base font-extrabold text-[#1E1B4B]">
              <span class="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-[#EDE9FE] text-[#5B3DF5]">
                <Icon name="factory" size={18} />
              </span>
              <span>Step 4: Manufacturing</span>
            </h2>
            {#if hasMedia(sd.manufacturing?.media)}
              <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {#each sd.manufacturing?.media ?? [] as item (item.id)}
                  <div class="overflow-hidden rounded-xl border border-[#DDD6FE] bg-[#FAF9FF]">
                    {#if item.kind === 'video'}
                      <video src={item.url} controls class="aspect-video w-full object-cover">
                        <track kind="captions" />
                      </video>
                    {:else}
                      <button type="button" onclick={() => (lightboxItem = item)} class="block w-full cursor-pointer">
                        <img src={item.url} alt={item.caption || 'Manufacturing'} class="aspect-video w-full object-cover" />
                      </button>
                    {/if}
                    <div class="flex flex-wrap items-center justify-between gap-2 px-3 py-1.5">
                      <span class="text-xs font-semibold text-slate-600">{item.caption || (item.kind === 'video' ? 'Video' : 'Photo')}</span>
                      {#if project.canEdit}
                        <button
                          type="button"
                          disabled={sharingMediaId === item.id}
                          onclick={() => void sharePortfolioMediaToFeed(item, 'Manufacturing')}
                          class="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-[#DDD6FE] bg-white px-2 py-0.5 text-[11px] font-bold text-[#5B3DF5] hover:bg-[#EDE9FE] disabled:opacity-60 print:hidden"
                        >
                          <Icon name="share-2" size={11} />
                          <span>{sharingMediaId === item.id ? 'Sharing...' : 'Share to my feed'}</span>
                        </button>
                      {/if}
                    </div>
                  </div>
                {/each}
              </div>
            {/if}
            {#if sd.manufacturing?.description}
              <p class="whitespace-pre-line text-sm leading-relaxed text-[#1E1B4B]">
                {sd.manufacturing.description}
              </p>
            {/if}
          </section>
        {/if}

        <!-- Step 5: Assembly and Testing -->
        {#if testingAssemblyData?.description || hasMedia(testingAssemblyData?.media)}
          <section class="flex flex-col gap-3 rounded-2xl border border-[#DDD6FE] bg-white p-5">
            <h2 class="flex items-center gap-2 text-base font-extrabold text-[#1E1B4B]">
              <span class="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-[#EDE9FE] text-[#5B3DF5]">
                <Icon name="wrench-screwdriver" size={18} />
              </span>
              <span>Step 5: Assembly and Testing</span>
            </h2>
            {#if hasMedia(testingAssemblyData?.media)}
              <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {#each testingAssemblyData?.media ?? [] as item (item.id)}
                  <div class="overflow-hidden rounded-xl border border-[#DDD6FE] bg-[#FAF9FF]">
                    {#if item.kind === 'video'}
                      <video src={item.url} controls class="aspect-video w-full object-cover">
                        <track kind="captions" />
                      </video>
                    {:else}
                      <button type="button" onclick={() => (lightboxItem = item)} class="block w-full cursor-pointer">
                        <img src={item.url} alt={item.caption || 'Assembly and testing'} class="aspect-video w-full object-cover" />
                      </button>
                    {/if}
                    <div class="flex flex-wrap items-center justify-between gap-2 px-3 py-1.5">
                      <span class="text-xs font-semibold text-slate-600">{item.caption || (item.kind === 'video' ? 'Video' : 'Photo')}</span>
                      {#if project.canEdit}
                        <button
                          type="button"
                          disabled={sharingMediaId === item.id}
                          onclick={() => void sharePortfolioMediaToFeed(item, 'Assembly & Testing')}
                          class="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-[#DDD6FE] bg-white px-2 py-0.5 text-[11px] font-bold text-[#5B3DF5] hover:bg-[#EDE9FE] disabled:opacity-60 print:hidden"
                        >
                          <Icon name="share-2" size={11} />
                          <span>{sharingMediaId === item.id ? 'Sharing...' : 'Share to my feed'}</span>
                        </button>
                      {/if}
                    </div>
                  </div>
                {/each}
              </div>
            {/if}
            {#if testingAssemblyData?.description}
              <p class="whitespace-pre-line text-sm leading-relaxed text-[#1E1B4B]">
                {testingAssemblyData.description}
              </p>
            {/if}
          </section>
        {/if}

        <!-- Step 6: Prototype Showcase -->
        {#if prototypeShowcaseData?.description || hasMedia(prototypeShowcaseData?.media)}
          <section class="flex flex-col gap-3 rounded-2xl border border-[#DDD6FE] bg-white p-5">
            <h2 class="flex items-center gap-2 text-base font-extrabold text-[#1E1B4B]">
              <span class="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-[#EDE9FE] text-[#5B3DF5]">
                <Icon name="rocket" size={18} />
              </span>
              <span>Step 6: Prototype Showcase</span>
            </h2>
            {#if hasMedia(prototypeShowcaseData?.media)}
              <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {#each prototypeShowcaseData?.media ?? [] as item (item.id)}
                  <div class="overflow-hidden rounded-xl border border-[#DDD6FE] bg-[#FAF9FF]">
                    {#if item.kind === 'video'}
                      <video src={item.url} controls class="aspect-video w-full object-cover">
                        <track kind="captions" />
                      </video>
                    {:else}
                      <button type="button" onclick={() => (lightboxItem = item)} class="block w-full cursor-pointer">
                        <img src={item.url} alt={item.caption || 'Prototype showcase'} class="aspect-video w-full object-cover" />
                      </button>
                    {/if}
                    <div class="flex flex-wrap items-center justify-between gap-2 px-3 py-1.5">
                      <span class="text-xs font-semibold text-slate-600">{item.caption || (item.kind === 'video' ? 'Video' : 'Photo')}</span>
                      {#if project.canEdit}
                        <button
                          type="button"
                          disabled={sharingMediaId === item.id}
                          onclick={() => void sharePortfolioMediaToFeed(item, 'Prototype Showcase')}
                          class="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-[#DDD6FE] bg-white px-2 py-0.5 text-[11px] font-bold text-[#5B3DF5] hover:bg-[#EDE9FE] disabled:opacity-60 print:hidden"
                        >
                          <Icon name="share-2" size={11} />
                          <span>{sharingMediaId === item.id ? 'Sharing...' : 'Share to my feed'}</span>
                        </button>
                      {/if}
                    </div>
                  </div>
                {/each}
              </div>
            {/if}
            {#if prototypeShowcaseData?.description}
              <p class="whitespace-pre-line text-sm leading-relaxed text-[#1E1B4B]">
                {prototypeShowcaseData.description}
              </p>
            {/if}
          </section>
        {/if}

        <!-- Step 7: IP and Technology Readiness Level -->
        {#if resolvedTrl !== null || (sd.additionalInfo?.publications?.length ?? 0) > 0 || (sd.additionalInfo?.patents?.length ?? 0) > 0 || (sd.additionalInfo?.awards?.length ?? 0) > 0 || sd.additionalInfo?.remarks}
          <section class="flex flex-col gap-4 rounded-2xl border border-[#DDD6FE] bg-white p-5">
            <h2 class="flex items-center gap-2 text-base font-extrabold text-[#1E1B4B]">
              <span class="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-[#EDE9FE] text-[#5B3DF5]">
                <Icon name="trophy" size={18} />
              </span>
              <span>Step 7: IP and Technology Readiness Level</span>
            </h2>

            {#if resolvedTrl !== null}
              <div class="rounded-xl border border-emerald-200 bg-emerald-50/70 px-4 py-3">
                <h3 class="flex items-center gap-1.5 text-xs font-extrabold uppercase text-emerald-700">
                  <Icon name="bar-chart-up" size={14} />
                  <span>Technology Readiness Level (TRL)</span>
                </h3>
                <p class="mt-1 text-sm font-bold text-emerald-950">
                  {TRL_DESCRIPTIONS[resolvedTrl] ?? `TRL ${resolvedTrl}`}
                </p>
              </div>
            {/if}

            {#if sd.additionalInfo?.publications && sd.additionalInfo.publications.length > 0}
              <div>
                <h3 class="flex items-center gap-1.5 text-xs font-extrabold uppercase text-[#5B3DF5]">
                  <Icon name="file-graduation" size={14} />
                  <span>Publications</span>
                </h3>
                <ul class="mt-1.5 list-disc space-y-1 pl-5 text-sm text-[#1E1B4B]">
                  {#each sd.additionalInfo.publications as pub (pub)}
                    <li>{pub}</li>
                  {/each}
                </ul>
              </div>
            {/if}

            {#if sd.additionalInfo?.patents && sd.additionalInfo.patents.length > 0}
              <div>
                <h3 class="flex items-center gap-1.5 text-xs font-extrabold uppercase text-[#5B3DF5]">
                  <Icon name="file-award" size={14} />
                  <span>Patents</span>
                </h3>
                <ul class="mt-1.5 list-disc space-y-1 pl-5 text-sm text-[#1E1B4B]">
                  {#each sd.additionalInfo.patents as pat (pat)}
                    <li>{pat}</li>
                  {/each}
                </ul>
              </div>
            {/if}

            {#if sd.additionalInfo?.awards && sd.additionalInfo.awards.length > 0}
              <div>
                <h3 class="flex items-center gap-1.5 text-xs font-extrabold uppercase text-[#5B3DF5]">
                  <Icon name="trophy" size={14} />
                  <span>Awards</span>
                </h3>
                <ul class="mt-1.5 list-disc space-y-1 pl-5 text-sm text-[#1E1B4B]">
                  {#each sd.additionalInfo.awards as aw (aw)}
                    <li>{aw}</li>
                  {/each}
                </ul>
              </div>
            {/if}

            {#if sd.additionalInfo?.remarks}
              <div>
                <h3 class="flex items-center gap-1.5 text-xs font-extrabold uppercase text-[#5B3DF5]">
                  <Icon name="file-pen" size={14} />
                  <span>Additional Remarks</span>
                </h3>
                <p class="mt-1 whitespace-pre-line text-sm leading-relaxed text-[#1E1B4B]">
                  {sd.additionalInfo.remarks}
                </p>
              </div>
            {/if}
          </section>
        {/if}
      </div>

      <div class="h-3 w-full bg-gradient-to-r from-[#4338CA] via-[#6D4AFF] to-[#A855F7]" aria-hidden="true"></div>
    </article>

    <!-- Owner Supervisor Verification Section -->
    {#if project.canEdit}
      <div class="print:hidden">
        <SupervisorVerificationCard
          projectId={project.id}
          verificationStatus={project.verificationStatus ?? 'unverified'}
          verifiedByName={project.verifiedByName ?? null}
          verifiedSupervisorType={project.verifiedSupervisorType ?? null}
          verifications={project.verifications ?? []}
          onRequested={async () => {
            project = await projectsApi.getPortfolioByShortId(shortId, { auth: true });
          }}
        />
      </div>
    {/if}
  {/if}
</div>

{#if lightboxItem && lightboxItem.kind === 'image'}
  <div
    class="fixed inset-0 z-50 flex items-center justify-center bg-[#1E1B4B]/80 p-4 backdrop-blur-xs"
    role="dialog"
    aria-modal="true"
  >
    <div class="relative max-h-[90vh] max-w-4xl overflow-hidden rounded-2xl bg-white p-2 shadow-2xl">
      <button
        type="button"
        onclick={() => (lightboxItem = null)}
        aria-label="Close preview"
        class="absolute top-3 right-3 inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-full bg-[#1E1B4B]/80 text-white hover:bg-rose-600"
      >
        <Icon name="x" size={16} />
      </button>
      <img src={lightboxItem.url} alt={lightboxItem.caption || 'Preview'} class="max-h-[82vh] w-auto rounded-xl object-contain" />
      {#if lightboxItem.caption}
        <p class="px-3 py-2 text-center text-xs font-bold text-[#1E1B4B]">{lightboxItem.caption}</p>
      {/if}
    </div>
  </div>
{/if}
