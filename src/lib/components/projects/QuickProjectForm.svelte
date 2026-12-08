<script lang="ts">
  import { goto } from '$app/navigation';
  import { onMount } from 'svelte';
  import { ApiError } from '$lib/api/client';
  import { dashboardApi } from '$lib/api/dashboard.api';
  import {
    projectsApi,
    type ApiProject,
    type CreateProjectMediaPayload,
    type ProjectDeclaration,
    type ProjectEditorOptions,
    type ProjectSectionMediaItem,
    type ProjectTeamMemberEntry,
  } from '$lib/api/projects.api';
  import { FULL_PROJECT_DECLARATION } from '$lib/data/project-declaration';
  import { FALLBACK_INDIAN_INSTITUTIONS } from '$lib/data/indian-institutions';
  import { getDashboardPath } from '$lib/dashboards/role-dashboards';
  import { authState, inviteContributorToProject, profileState, pushToast } from '$lib/stores';
  import { Icon, Spinner, Wordmark } from '$ui';
  import FixedSectionMediaSlots from './FixedSectionMediaSlots.svelte';
  import ProjectDeclarationBox from './ProjectDeclarationBox.svelte';
  import SupervisorVerificationCard from './SupervisorVerificationCard.svelte';

  interface Props {
    mode: 'create' | 'edit';
    projectId?: string;
    initialProject?: ApiProject | null;
  }

  let { mode, projectId, initialProject = null }: Props = $props();

  const DEFAULT_DOMAINS: ReadonlyArray<string> = [
    'Mechanical',
    'Thermal & Fluid',
    'Materials',
    'Mechatronics & Robotics',
    'Manufacturing & Industrial',
    'Electrical & Electronics',
    'Aerospace & Automotive',
    'Civil & Structural',
    'Energy & CleanTech',
    'Biomedical & Healthcare',
    'Chemical & Process Engineering',
    'AgriTech & Rural Engineering',
    'IoT & Embedded Systems',
    'AI & Data Analytics',
  ];

  const activeUser = $derived($profileState.profile ?? $authState.user);
  const dashboardHref = $derived(getDashboardPath(activeUser?.accountType ?? 'student'));

  function uid(prefix: string): string {
    return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  }

  let isBootstrapping = $state(true);
  let options = $state<ProjectEditorOptions | null>(null);
  let currentDeclaration = $state<ProjectDeclaration>(FULL_PROJECT_DECLARATION);

  // Saved project state
  let loadedProject = $state<ApiProject | null>(null);
  let savedProjectId = $state<string | null>(null);
  let savedShortId = $state<string | null>(null);
  let portfolioCreated = $state(false);
  let isSaving = $state(false);
  let isPublishingToFeed = $state(false);
  let publishedToFeed = $state(false);
  let formError = $state('');

  // Quick Project One-Page Fields (already completed work; no collaborator search)
  let title = $state('');
  let teamMembers = $state<ProjectTeamMemberEntry[]>([]);
  let memberNameDraft = $state('');
  let memberAffiliationDraft = $state('');
  let memberEmailDraft = $state('');
  let selectedDomain = $state('');
  let problemStatement = $state('');
  let solution = $state('');
  let evidenceMedia = $state<ProjectSectionMediaItem[]>([]);
  let declarationAccepted = $state(false);
  let declarationVersion = $state<string>(FULL_PROJECT_DECLARATION.version);
  let previouslyAcceptedDeclarationVersion = $state<string | null>(null);
  let visibility = $state<'public' | 'private'>('public');

  const availableDomains = $derived.by(() => {
    const merged = new Set<string>(DEFAULT_DOMAINS);
    for (const d of options?.broadDomains ?? []) {
      if (d.label?.trim()) merged.add(d.label.trim());
    }
    for (const s of options?.sectors ?? []) {
      if (s.label?.trim()) merged.add(s.label.trim());
    }
    return Array.from(merged);
  });

  const availableAffiliations = $derived.by(() => {
    const merged = new Set<string>(FALLBACK_INDIAN_INSTITUTIONS.map((i) => i.name));
    for (const inst of options?.institutions ?? []) {
      if (inst.label?.trim()) merged.add(inst.label.trim());
    }
    return Array.from(merged);
  });

  const generatedPortfolioUrl = $derived.by(() => {
    if (!savedShortId) return '';
    const origin =
      typeof window !== 'undefined' && window.location?.origin
        ? window.location.origin
        : 'https://www.collab47.in';
    return `${origin}/portfolio/${savedShortId}`;
  });

  function hydrateFromProject(p: ApiProject, decl: ProjectDeclaration): void {
    loadedProject = p;
    savedProjectId = p.id;
    savedShortId = p.shortId;
    portfolioCreated = Boolean(p.portfolioGeneratedAt || !p.isDraft);
    title = p.title ?? '';
    selectedDomain = p.broadDomains?.[0] ?? (p.sector !== 'Other' ? p.sector : '');
    problemStatement = p.problemStatement ?? p.brief ?? '';
    solution = p.sectionData?.solution ?? p.expectedDeliverables ?? '';
    visibility = p.visibility === 'private' ? 'private' : 'public';
    teamMembers = [...(p.sectionData?.teamMembers ?? [])];

    const quickMedia = p.sectionData?.quickEvidence?.media ?? [];
    if (quickMedia.length > 0) {
      evidenceMedia = [...quickMedia];
    } else if (p.media.length > 0) {
      evidenceMedia = p.media.map((m) => ({
        id: m.id,
        kind: m.kind,
        url: m.url,
        caption: m.title,
        mimeType: m.mimeType ?? undefined,
        fileSizeBytes: m.fileSizeBytes ?? undefined,
      }));
    }

    const savedVer = p.declarationVersion ?? null;
    previouslyAcceptedDeclarationVersion = savedVer;
    const matchesCurrent = !savedVer || savedVer === decl.version;
    declarationAccepted = Boolean(
      (p.confidentialityWarningAcknowledged || p.declarationAcceptedAt) && matchesCurrent,
    );
    declarationVersion = matchesCurrent ? decl.version : savedVer ?? '';
  }

  onMount(async () => {
    isBootstrapping = true;
    try {
      const [opts, existing] = await Promise.all([
        projectsApi.getOptions().catch(() => null),
        initialProject
          ? Promise.resolve(initialProject)
          : mode === 'edit' && projectId
            ? projectsApi.getById(projectId)
            : Promise.resolve(null),
      ]);
      options = opts;
      const decl = opts?.currentDeclaration ?? (await projectsApi.getCurrentDeclaration().catch(() => null));
      currentDeclaration = decl ?? FULL_PROJECT_DECLARATION;
      declarationVersion = currentDeclaration.version;

      if (existing) {
        hydrateFromProject(existing, currentDeclaration);
      }
    } finally {
      isBootstrapping = false;
    }
  });

  function addTeamMember(): void {
    const cleanName = memberNameDraft.trim();
    if (!cleanName) return;
    teamMembers = [
      ...teamMembers,
      {
        id: uid('tm'),
        name: cleanName,
        affiliation: memberAffiliationDraft.trim(),
        email: memberEmailDraft.trim() || undefined,
      },
    ];
    memberNameDraft = '';
    memberAffiliationDraft = '';
    memberEmailDraft = '';
  }

  function removeTeamMember(id: string): void {
    teamMembers = teamMembers.filter((m) => m.id !== id);
  }

  async function shareEvidenceItemToFeed(
    item: ProjectSectionMediaItem,
    sectionLabel: string,
  ): Promise<boolean> {
    if (!title.trim()) {
      pushToast({
        tone: 'info',
        title: 'Enter a Project Title first',
        message: 'Add a project title before sharing media to your feed.',
      });
      return false;
    }

    let targetId = savedProjectId;
    if (!targetId) {
      const draft = await saveQuickProject({ asDraft: true, silentToast: true });
      targetId = draft?.id ?? null;
    }

    const captionPart = item.caption?.trim() ? `${item.caption.trim()} — ` : '';
    try {
      await dashboardApi.createPost({
        postType: 'project_showcase',
        attachedProjectId: targetId ?? undefined,
        body: `${captionPart}Shared from Quick Project "${title.trim()}".`,
        tags: [],
        media: [
          {
            kind: item.kind,
            url: item.url,
            title: item.caption?.trim() || `${title.trim()} · ${sectionLabel}`,
            isCover: item.kind === 'image',
          },
        ],
      });
      pushToast({
        tone: 'success',
        title: 'Shared to your feed!',
        message: `Your ${item.kind === 'image' ? 'picture' : 'video'} is now live on your Collab47 feed.`,
      });
      return true;
    } catch (err) {
      pushToast({
        tone: 'error',
        title: 'Could not share to feed',
        message: err instanceof ApiError ? err.message : 'Please try again.',
      });
      return false;
    }
  }

  async function saveQuickProject(opts: {
    asDraft: boolean;
    overrideVisibility?: 'public' | 'private';
    silentToast?: boolean;
  }): Promise<ApiProject | null> {
    formError = '';
    const effectiveVisibility = opts.overrideVisibility ?? visibility;

    if (!title.trim()) {
      formError = 'Project Title is required (field 1).';
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return null;
    }

    if (!opts.asDraft) {
      if (!selectedDomain.trim()) {
        formError = 'Please select a Domain (field 3).';
        window.scrollTo({ top: 0, behavior: 'smooth' });
        return null;
      }
      if (!problemStatement.trim()) {
        formError = 'Please describe what problem the project solves (field 4).';
        window.scrollTo({ top: 0, behavior: 'smooth' });
        return null;
      }
      if (!solution.trim()) {
        formError = 'Please describe the solution (field 5).';
        window.scrollTo({ top: 0, behavior: 'smooth' });
        return null;
      }
      const images = evidenceMedia.filter((m) => m.kind === 'image');
      if (images.length === 0) {
        formError = 'At least Picture 1 is required under Upload Evidence (field 6).';
        window.scrollTo({ top: 0, behavior: 'smooth' });
        return null;
      }
      if (!declarationAccepted || declarationVersion !== currentDeclaration.version) {
        formError = `Scroll to the end of the Declaration and agree to version ${currentDeclaration.version} (field 7).`;
        window.scrollTo({ top: 0, behavior: 'smooth' });
        return null;
      }
    }

    const sectorValue = (selectedDomain.trim() || 'Mechanical').slice(0, 50);
    const matchingSector = options?.sectors.find(
      (s) => s.label.toLowerCase() === sectorValue.toLowerCase(),
    );
    const mediaPayload: CreateProjectMediaPayload[] = evidenceMedia.map((m, idx) => ({
      kind: m.kind,
      url: m.url,
      title: m.caption?.trim() || `${title.trim()} Evidence ${idx + 1}`,
      mimeType: m.mimeType,
      fileSizeBytes: m.fileSizeBytes,
      isCover: m.kind === 'image' && idx === evidenceMedia.findIndex((x) => x.kind === 'image'),
    }));

    const sectionData = {
      solution: solution.trim(),
      teamMembers,
      lookingForCollaborator: false,
      collaboratorRequirements: [],
      quickEvidence: {
        media: evidenceMedia,
      },
    };

    isSaving = true;
    try {
      let saved: ApiProject;
      if (!savedProjectId) {
        saved = await projectsApi.create({
          title: title.trim(),
          brief: (problemStatement.trim() || title.trim()).slice(0, 500),
          projectOverview: (solution.trim() || problemStatement.trim() || title.trim()).slice(0, 500),
          problemStatement: problemStatement.trim() || undefined,
          expectedDeliverables: solution.trim() || undefined,
          sector: sectorValue,
          sectorId: matchingSector?.id || undefined,
          broadDomains: selectedDomain.trim() ? [selectedDomain.trim()] : [],
          workbenchStatus: 'completed',
          status: 'completed',
          visibility: effectiveVisibility,
          projectFormat: 'quick',
          isDraft: opts.asDraft,
          confidentialityWarningAcknowledged: declarationAccepted,
          declarationAccepted,
          declarationVersion: declarationAccepted
            ? declarationVersion || currentDeclaration.version
            : undefined,
          media: mediaPayload.length > 0 ? mediaPayload : undefined,
          sectionData,
          markPortfolioGenerated: !opts.asDraft,
        });
      } else {
        saved = await projectsApi.update(savedProjectId, {
          title: title.trim(),
          brief: (problemStatement.trim() || title.trim()).slice(0, 500),
          projectOverview: (solution.trim() || problemStatement.trim() || title.trim()).slice(0, 500),
          problemStatement: problemStatement.trim() || null,
          expectedDeliverables: solution.trim() || null,
          sector: sectorValue,
          sectorId: matchingSector?.id || null,
          broadDomains: selectedDomain.trim() ? [selectedDomain.trim()] : [],
          workbenchStatus: 'completed',
          status: 'completed',
          visibility: effectiveVisibility,
          projectFormat: 'quick',
          isDraft: opts.asDraft,
          confidentialityWarningAcknowledged: declarationAccepted,
          declarationAccepted,
          declarationVersion: declarationAccepted
            ? declarationVersion || currentDeclaration.version
            : null,
          sectionData,
          markPortfolioGenerated: !opts.asDraft,
        });
      }

      loadedProject = saved;
      savedProjectId = saved.id;
      savedShortId = saved.shortId;
      visibility = saved.visibility === 'private' ? 'private' : 'public';
      if (!opts.asDraft) {
        portfolioCreated = true;
      }

      for (const m of teamMembers) {
        if (m.email?.trim() && m.email.includes('@')) {
          await inviteContributorToProject(saved.id, {
            email: m.email.trim(),
            roleTitle: m.affiliation || 'Team Member',
            teamRole: 'team_member',
            message: `You were added to Quick Project "${title.trim()}" on Collab47.`,
          }).catch(() => undefined);
        }
      }

      if (!opts.silentToast) {
        pushToast({
          tone: 'success',
          title: opts.asDraft ? 'Quick Project draft saved' : 'Quick Project Portfolio created!',
          message: opts.asDraft
            ? 'Saved privately as a draft.'
            : 'Your standalone Quick Project portfolio is live and ready to share.',
        });
      }
      return saved;
    } catch (err) {
      formError = err instanceof ApiError ? err.message : 'Unable to save Quick Project right now.';
      pushToast({ tone: 'error', title: 'Save failed', message: formError });
      return null;
    } finally {
      isSaving = false;
    }
  }

  async function handlePublishWholeProjectToFeed(): Promise<void> {
    if (isPublishingToFeed) return;
    let projectToShare = loadedProject;
    if (!projectToShare || !savedProjectId) {
      projectToShare = await saveQuickProject({ asDraft: false });
    }
    if (!projectToShare) return;

    const firstPic = evidenceMedia.find((m) => m.kind === 'image');
    const mediaList = evidenceMedia.map((m) => ({
      kind: m.kind,
      url: m.url,
      title: m.caption?.trim() || projectToShare!.title,
      isCover: firstPic ? m.id === firstPic.id : false,
    }));

    isPublishingToFeed = true;
    try {
      await dashboardApi.createPost({
        postType: 'project_showcase',
        attachedProjectId: projectToShare.id,
        body: `${projectToShare.title}\n\nProblem: ${problemStatement.trim()}\nSolution: ${solution.trim()}`,
        // No hashtags on feed; keywords and domains stay in the background
        tags: [],
        media: mediaList,
      });
      publishedToFeed = true;
      pushToast({
        tone: 'success',
        title: 'Published to Feed!',
        message: 'Your Quick Project post is now live on the Collab47 feed linked to your portfolio.',
      });
    } catch (err) {
      pushToast({
        tone: 'error',
        title: 'Could not publish to feed',
        message: err instanceof ApiError ? err.message : 'Please try again.',
      });
    } finally {
      isPublishingToFeed = false;
    }
  }
</script>

{#if isBootstrapping}
  <div class="mx-auto flex min-h-[45vh] max-w-4xl flex-col items-center justify-center gap-3 px-4 py-10">
    <Spinner size="lg" />
    <p class="text-sm font-semibold text-slate-600">Loading Quick Project form...</p>
  </div>
{:else}
  <div class="mx-auto flex w-full max-w-4xl flex-col gap-5 px-4 py-6 sm:px-6 lg:px-8">
    <!-- Top Header Bar in Collab47 Violet -->
    <div class="overflow-hidden rounded-3xl border border-[#DDD6FE] bg-white shadow-[0_12px_36px_rgba(91,61,245,0.08)]">
      <div class="flex flex-wrap items-center justify-between gap-3 bg-gradient-to-r from-[#1E1B4B] via-[#4C1D95] to-[#6D28D9] px-5 py-3.5 text-white sm:px-7">
        <Wordmark size="sm" tone="light" href={dashboardHref} />
        <span class="text-[11px] font-extrabold tracking-wider text-[#DDD6FE] uppercase">
          Student Portfolio · Quick Project
        </span>
      </div>

      <div class="flex flex-col gap-5 p-5 sm:p-7">
        <div class="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 class="text-2xl font-extrabold tracking-tight text-[#1E1B4B] sm:text-3xl">
              {mode === 'create' ? 'Create a Quick Project' : 'Edit Quick Project'}
            </h1>
            <p class="mt-1 text-xs font-medium text-slate-600 sm:text-sm">
              Document your completed work on one page and generate a standalone portfolio entry on Collab47.
            </p>
          </div>
          <a
            href="/projects"
            class="inline-flex items-center gap-1.5 rounded-xl border border-[#DDD6FE] bg-white px-3 py-2 text-xs font-bold text-[#1E1B4B] no-underline hover:border-[#6D4AFF] hover:text-[#6D4AFF]"
          >
            <Icon name="arrow-left" size={14} />
            <span>My Projects</span>
          </a>
        </div>

        <div class="rounded-2xl border border-[#DDD6FE] bg-[#F5F3FF] px-4 py-3">
          <span class="block text-[11px] font-extrabold tracking-wider text-[#5B3DF5] uppercase">
            Quick Project
          </span>
          <p class="mt-0.5 text-xs font-medium text-slate-700">
            A concise project record for already completed work with its existing team, domain, problem, solution, and evidence (2 pictures + 1 video). Each project stays as its own separate portfolio.
          </p>
        </div>

        {#if formError}
          <div class="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-bold text-rose-700" role="alert">
            <Icon name="alert-circle" size={16} class="mt-0.5 shrink-0" />
            <span>{formError}</span>
          </div>
        {/if}

        <!-- Stacked One-Page Form matching Quick-project.jpeg + meeting rules -->
        <div class="flex flex-col divide-y divide-slate-200/80 rounded-2xl border border-slate-200 bg-white">
          <!-- 1. Project Title -->
          <div class="flex flex-col gap-2.5 p-4 sm:p-6">
            <div class="flex flex-col gap-1">
              <div class="flex flex-wrap items-center justify-between gap-2">
                <div class="flex items-center gap-2.5">
                  <span class="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#5B3DF5] text-xs font-extrabold text-white">
                    1
                  </span>
                  <span class="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#EDE9FE] text-[#5B3DF5]">
                    <Icon name="file-text" size={15} />
                  </span>
                  <label for="qp-title" class="text-sm font-extrabold text-[#1E1B4B] uppercase">
                    Project Title
                  </label>
                </div>
                <span class="rounded-full border border-rose-300 bg-rose-50 px-2.5 py-0.5 text-[10px] font-extrabold text-rose-600 uppercase">
                  Required
                </span>
              </div>
              <p class="text-xs text-slate-600">
                Enter a clear, meaningful title for your project.
              </p>
            </div>
            <div class="relative w-full">
              <input
                id="qp-title"
                type="text"
                maxlength={100}
                bind:value={title}
                placeholder="Enter project title"
                class="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 pr-16 text-sm font-medium text-slate-900 placeholder:text-slate-400 focus:border-[#5B3DF5] focus:ring-2 focus:ring-[#5B3DF5]/15 focus:outline-none"
              />
              <span class="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 rounded-md bg-[#EDE9FE] px-2 py-0.5 text-[11px] font-bold tabular-nums text-[#4C1D95]">
                {title.length}/100
              </span>
            </div>
          </div>

          <!-- 2. Team (Existing team only — NO collaborator search) -->
          <div class="flex flex-col gap-2.5 p-4 sm:p-6">
            <div class="flex flex-col gap-1">
              <div class="flex flex-wrap items-center justify-between gap-2">
                <div class="flex items-center gap-2.5">
                  <span class="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#5B3DF5] text-xs font-extrabold text-white">
                    2
                  </span>
                  <span class="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#EDE9FE] text-[#5B3DF5]">
                    <Icon name="users" size={15} />
                  </span>
                  <span class="text-sm font-extrabold text-[#1E1B4B] uppercase">Team</span>
                </div>
                <span class="rounded-full bg-slate-100 px-2.5 py-0.5 text-[10px] font-extrabold text-slate-600 uppercase">
                  Optional
                </span>
              </div>
              <p class="text-xs text-slate-600">
                Add existing team members who contributed to this completed project (no collaborator search).
              </p>
            </div>

            <datalist id="qp-affiliations">
              {#each availableAffiliations as aff (aff)}
                <option value={aff}></option>
              {/each}
            </datalist>

            <div class="grid grid-cols-1 gap-2 sm:grid-cols-3">
              <input
                type="text"
                bind:value={memberNameDraft}
                placeholder="Member name"
                class="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-900 placeholder:text-slate-400 focus:border-[#5B3DF5] focus:outline-none"
              />
              <input
                type="text"
                list="qp-affiliations"
                bind:value={memberAffiliationDraft}
                placeholder="Institution / Organization"
                class="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-900 placeholder:text-slate-400 focus:border-[#5B3DF5] focus:outline-none"
              />
              <div class="flex gap-2">
                <input
                  type="email"
                  bind:value={memberEmailDraft}
                  placeholder="Email (optional)"
                  class="min-w-0 flex-1 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-900 placeholder:text-slate-400 focus:border-[#5B3DF5] focus:outline-none"
                />
                <button
                  type="button"
                  disabled={!memberNameDraft.trim()}
                  onclick={addTeamMember}
                  class="shrink-0 cursor-pointer rounded-xl border border-[#5B3DF5] bg-white px-3.5 py-2 text-xs font-extrabold text-[#5B3DF5] transition hover:bg-[#5B3DF5] hover:text-white disabled:opacity-45"
                >
                  + Add member
                </button>
              </div>
            </div>

            {#if teamMembers.length > 0}
              <div class="flex flex-wrap gap-2 pt-1">
                {#each teamMembers as m (m.id)}
                  <span class="inline-flex items-center gap-2 rounded-full border border-[#DDD6FE] bg-[#F5F3FF] px-3 py-1 text-xs font-bold text-[#1E1B4B]">
                    <span>{m.name}{m.affiliation ? ` · ${m.affiliation}` : ''}</span>
                    <button
                      type="button"
                      onclick={() => removeTeamMember(m.id)}
                      aria-label={`Remove ${m.name}`}
                      class="cursor-pointer text-[#5B3DF5] hover:text-rose-600"
                    >
                      <Icon name="x" size={12} />
                    </button>
                  </span>
                {/each}
              </div>
            {/if}
          </div>

          <!-- 3. Domain -->
          <div class="flex flex-col gap-2.5 p-4 sm:p-6">
            <div class="flex flex-col gap-1">
              <div class="flex flex-wrap items-center justify-between gap-2">
                <div class="flex items-center gap-2.5">
                  <span class="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#5B3DF5] text-xs font-extrabold text-white">
                    3
                  </span>
                  <span class="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#EDE9FE] text-[#5B3DF5]">
                    <Icon name="layers" size={15} />
                  </span>
                  <label for="qp-domain" class="text-sm font-extrabold text-[#1E1B4B] uppercase">
                    Domain
                  </label>
                </div>
                <span class="rounded-full border border-rose-300 bg-rose-50 px-2.5 py-0.5 text-[10px] font-extrabold text-rose-600 uppercase">
                  Required
                </span>
              </div>
              <p class="text-xs text-slate-600">
                Select the domain most relevant to your project (kept in background for discovery; no hashtags appear on feeds).
              </p>
            </div>
            <select
              id="qp-domain"
              bind:value={selectedDomain}
              class="w-full cursor-pointer rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-semibold text-slate-900 focus:border-[#5B3DF5] focus:ring-2 focus:ring-[#5B3DF5]/15 focus:outline-none"
            >
              <option value="">Select domain</option>
              {#each availableDomains as dom (dom)}
                <option value={dom}>{dom}</option>
              {/each}
            </select>
          </div>

          <!-- 4. What Problem Does It Solve? -->
          <div class="flex flex-col gap-2.5 p-4 sm:p-6">
            <div class="flex flex-col gap-1">
              <div class="flex flex-wrap items-center justify-between gap-2">
                <div class="flex items-center gap-2.5">
                  <span class="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#5B3DF5] text-xs font-extrabold text-white">
                    4
                  </span>
                  <span class="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#EDE9FE] text-[#5B3DF5]">
                    <Icon name="target" size={15} />
                  </span>
                  <label for="qp-problem" class="text-sm font-extrabold text-[#1E1B4B] uppercase">
                    What Problem Does It Solve?
                  </label>
                </div>
                <span class="rounded-full border border-rose-300 bg-rose-50 px-2.5 py-0.5 text-[10px] font-extrabold text-rose-600 uppercase">
                  Required
                </span>
              </div>
              <p class="text-xs text-slate-600">
                Briefly describe the problem your project addresses.
              </p>
            </div>
            <div class="relative w-full">
              <textarea
                id="qp-problem"
                rows={3}
                maxlength={200}
                bind:value={problemStatement}
                placeholder="Describe the problem your project addresses..."
                class="w-full resize-none rounded-xl border border-slate-300 bg-white px-3.5 pt-2.5 pb-7 text-sm font-medium text-slate-900 placeholder:text-slate-400 focus:border-[#5B3DF5] focus:ring-2 focus:ring-[#5B3DF5]/15 focus:outline-none"
              ></textarea>
              <span class="pointer-events-none absolute right-2.5 bottom-2 rounded-md bg-[#EDE9FE] px-2 py-0.5 text-[11px] font-bold tabular-nums text-[#4C1D95]">
                {problemStatement.length}/200
              </span>
            </div>
          </div>

          <!-- 5. What Is the Solution? -->
          <div class="flex flex-col gap-2.5 p-4 sm:p-6">
            <div class="flex flex-col gap-1">
              <div class="flex flex-wrap items-center justify-between gap-2">
                <div class="flex items-center gap-2.5">
                  <span class="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#5B3DF5] text-xs font-extrabold text-white">
                    5
                  </span>
                  <span class="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#EDE9FE] text-[#5B3DF5]">
                    <Icon name="lightbulb" size={15} />
                  </span>
                  <label for="qp-solution" class="text-sm font-extrabold text-[#1E1B4B] uppercase">
                    What Is the Solution?
                  </label>
                </div>
                <span class="rounded-full border border-rose-300 bg-rose-50 px-2.5 py-0.5 text-[10px] font-extrabold text-rose-600 uppercase">
                  Required
                </span>
              </div>
              <p class="text-xs text-slate-600">
                Briefly describe the solution you have developed.
              </p>
            </div>
            <div class="relative w-full">
              <textarea
                id="qp-solution"
                rows={3}
                maxlength={200}
                bind:value={solution}
                placeholder="Describe the solution you have created..."
                class="w-full resize-none rounded-xl border border-slate-300 bg-white px-3.5 pt-2.5 pb-7 text-sm font-medium text-slate-900 placeholder:text-slate-400 focus:border-[#5B3DF5] focus:ring-2 focus:ring-[#5B3DF5]/15 focus:outline-none"
              ></textarea>
              <span class="pointer-events-none absolute right-2.5 bottom-2 rounded-md bg-[#EDE9FE] px-2 py-0.5 text-[11px] font-bold tabular-nums text-[#4C1D95]">
                {solution.length}/200
              </span>
            </div>
          </div>

          <!-- 6. Upload Evidence (2 Pictures + 1 Video, Stacked Vertically) -->
          <div class="flex flex-col gap-3 p-4 sm:p-6">
            <div class="flex flex-col gap-1">
              <div class="flex flex-wrap items-center justify-between gap-2">
                <div class="flex items-center gap-2.5">
                  <span class="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#5B3DF5] text-xs font-extrabold text-white">
                    6
                  </span>
                  <span class="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#EDE9FE] text-[#5B3DF5]">
                    <Icon name="image" size={15} />
                  </span>
                  <span class="text-sm font-extrabold text-[#1E1B4B] uppercase">Upload Evidence</span>
                </div>
                <span class="rounded-full border border-rose-300 bg-rose-50 px-2.5 py-0.5 text-[10px] font-extrabold text-rose-600 uppercase">
                  Required
                </span>
              </div>
              <p class="text-xs text-slate-600">
                At least one photograph (Picture 1) is required. Picture 2 and Video are optional.
              </p>
            </div>

            <FixedSectionMediaSlots
              sectionLabel="Evidence"
              imageSlots={2}
              videoSlots={1}
              requiredFirstImage={true}
              items={evidenceMedia}
              onChange={(next) => (evidenceMedia = next)}
              onShareToFeed={shareEvidenceItemToFeed}
            />
          </div>

          <!-- 7. Declaration (Scroll-to-End Binding Declaration) -->
          <div class="flex flex-col gap-3 p-4 sm:p-6">
            <div class="flex flex-col gap-1">
              <div class="flex flex-wrap items-center justify-between gap-2">
                <div class="flex items-center gap-2.5">
                  <span class="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#5B3DF5] text-xs font-extrabold text-white">
                    7
                  </span>
                  <span class="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#EDE9FE] text-[#5B3DF5]">
                    <Icon name="shield-check" size={15} />
                  </span>
                  <span class="text-sm font-extrabold text-[#1E1B4B] uppercase">Declaration</span>
                </div>
                <span class="rounded-full border border-rose-300 bg-rose-50 px-2.5 py-0.5 text-[10px] font-extrabold text-rose-600 uppercase">
                  Required
                </span>
              </div>
              <p class="text-xs text-slate-600">
                Please read to the end of the declaration and confirm the accuracy and ownership of your submitted content.
              </p>
            </div>

            <ProjectDeclarationBox
              declaration={currentDeclaration}
              accepted={declarationAccepted}
              previouslyAcceptedVersion={previouslyAcceptedDeclarationVersion}
              onAcceptedChange={(acc, ver) => {
                declarationAccepted = acc;
                declarationVersion = ver;
              }}
            />
          </div>

          <!-- Portfolio Visibility & Submit Bar -->
          <div class="flex flex-col gap-4 bg-[#FAF9FF]/50 p-4 sm:p-6">
            <div class="flex flex-wrap items-center justify-between gap-3">
              <div class="flex items-center gap-2">
                <span class="text-xs font-extrabold text-[#1E1B4B]">Portfolio Visibility:</span>
                <button
                  type="button"
                  onclick={() => (visibility = 'public')}
                  class="cursor-pointer rounded-full border px-3.5 py-1 text-xs font-bold transition {visibility === 'public'
                    ? 'border-[#5B3DF5] bg-[#EDE9FE] text-[#4C1D95]'
                    : 'border-slate-200 bg-white text-slate-600'}"
                >
                  Public (Visible to All Investors)
                </button>
                <button
                  type="button"
                  onclick={() => (visibility = 'private')}
                  class="cursor-pointer rounded-full border px-3.5 py-1 text-xs font-bold transition {visibility === 'private'
                    ? 'border-[#5B3DF5] bg-[#EDE9FE] text-[#4C1D95]'
                    : 'border-slate-200 bg-white text-slate-600'}"
                >
                  Private
                </button>
              </div>
              <button
                type="button"
                disabled={isSaving}
                onclick={() => void saveQuickProject({ asDraft: true, overrideVisibility: 'private' })}
                class="cursor-pointer rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-bold text-slate-700 hover:border-[#5B3DF5] hover:text-[#5B3DF5] disabled:opacity-60"
              >
                Save Draft
              </button>
            </div>

            <button
              type="button"
              disabled={isSaving}
              onclick={() => void saveQuickProject({ asDraft: false })}
              class="flex w-full cursor-pointer items-center justify-between rounded-2xl bg-gradient-to-r from-[#4F46E5] via-[#6D4AFF] to-[#7C3AED] px-6 py-4 text-sm font-extrabold tracking-wide text-white uppercase shadow-md transition hover:brightness-105 disabled:opacity-60"
            >
              <span>{isSaving ? 'Creating Portfolio...' : 'Create Portfolio'}</span>
              <span class="inline-flex items-center gap-1.5">
                <span>{portfolioCreated ? 'Update Portfolio' : 'Create Portfolio'}</span>
                <Icon name="arrow-right" size={16} />
              </span>
            </button>
          </div>
        </div>

        <!-- 8. After Portfolio Creation Actions matching Quick-project.jpeg -->
        <div class="flex flex-col gap-3 pt-2">
          <div>
            <h2 class="text-sm font-extrabold tracking-wide text-[#1E1B4B] uppercase">
              8. After Portfolio Creation
            </h2>
            <p class="mt-0.5 text-xs text-slate-600">
              Once your Quick Project portfolio is created, choose how you want to save, verify, or share it.
            </p>
          </div>

          {#if portfolioCreated && savedShortId}
            <div class="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#C4B5FD] bg-[#F5F3FF] px-4 py-3 text-xs">
              <div class="min-w-0">
                <strong class="block font-extrabold text-[#1E1B4B]">Standalone Portfolio Ready</strong>
                <a
                  href={`/portfolio/${savedShortId}`}
                  class="truncate font-bold text-[#5B3DF5] hover:underline"
                >
                  {generatedPortfolioUrl}
                </a>
              </div>
              <a
                href={`/portfolio/${savedShortId}`}
                class="inline-flex items-center gap-1.5 rounded-xl bg-[#5B3DF5] px-4 py-2 text-xs font-bold text-white no-underline hover:brightness-105"
              >
                <Icon name="external-link" size={13} />
                <span>Open Portfolio</span>
              </a>
            </div>
          {/if}

          <div class="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <button
              type="button"
              disabled={isSaving}
              onclick={() => void saveQuickProject({ asDraft: true, overrideVisibility: 'private' })}
              class="flex cursor-pointer flex-col gap-1 rounded-2xl border border-slate-200 bg-white p-4 text-left transition hover:border-[#5B3DF5]"
            >
              <strong class="text-xs font-extrabold text-[#1E1B4B]">Save Draft</strong>
              <span class="text-[11px] text-slate-500">Keep private in your profile</span>
            </button>

            <button
              type="button"
              onclick={() => {
                if (savedShortId) {
                  void navigator.clipboard?.writeText(generatedPortfolioUrl);
                  pushToast({ tone: 'success', title: 'Portfolio link copied', message: generatedPortfolioUrl });
                } else {
                  pushToast({ tone: 'info', title: 'Create portfolio first', message: 'Click Create Portfolio above to generate a link for your team.' });
                }
              }}
              class="flex cursor-pointer flex-col gap-1 rounded-2xl border border-slate-200 bg-white p-4 text-left transition hover:border-[#5B3DF5]"
            >
              <strong class="text-xs font-extrabold text-[#1E1B4B]">Share with Team</strong>
              <span class="text-[11px] text-slate-500">Copy standalone portfolio link for team members</span>
            </button>

            <button
              type="button"
              disabled={isPublishingToFeed || publishedToFeed}
              onclick={() => void handlePublishWholeProjectToFeed()}
              class="flex cursor-pointer flex-col gap-1 rounded-2xl border border-slate-200 bg-white p-4 text-left transition hover:border-[#5B3DF5] disabled:opacity-65"
            >
              <strong class="text-xs font-extrabold text-[#1E1B4B]">
                {publishedToFeed ? 'Published to Feed' : isPublishingToFeed ? 'Publishing...' : 'Publish to Feed'}
              </strong>
              <span class="text-[11px] text-slate-500">Share with the Collab47 community (no hashtags)</span>
            </button>
          </div>

          {#if savedProjectId}
            <SupervisorVerificationCard
              projectId={savedProjectId}
              verificationStatus={loadedProject?.verificationStatus ?? 'unverified'}
              verifiedByName={loadedProject?.verifiedByName ?? null}
              verifiedByHandle={loadedProject?.verifiedByHandle ?? null}
              verifiedSupervisorType={loadedProject?.verifiedSupervisorType ?? null}
              verifiedAt={loadedProject?.verifiedAt ?? null}
              verifications={loadedProject?.verifications ?? []}
              onRequested={(v) => {
                if (loadedProject) {
                  loadedProject = {
                    ...loadedProject,
                    verificationStatus:
                      loadedProject.verificationStatus === 'verified' ? 'verified' : 'pending',
                    verifications: [v, ...(loadedProject.verifications ?? [])],
                  };
                }
              }}
            />
          {/if}

          <div class="rounded-xl border border-[#DDD6FE] bg-[#F5F3FF] px-4 py-2.5 text-xs text-slate-700">
            <strong class="text-[#5B3DF5]">Publishing to Feed:</strong> Creates one clean Feed post with the project details and uploaded media, linked to the complete portfolio entry.
          </div>
          <p class="text-[11px] text-slate-500">
            <strong>Required fields:</strong> Project Title, Domain, Problem, Solution, Picture 1 and Declaration. Team, Picture 2 and Video are optional.
          </p>
        </div>
      </div>
    </div>
  </div>
{/if}
