<script lang="ts">
  import { goto } from '$app/navigation';
  import { onMount } from 'svelte';
  import { ApiError } from '$lib/api/client';
  import {
    projectsApi,
    type ApiProject,
    type CreateProjectMediaPayload,
    type CreateProjectPayload,
    type ProjectBomRowItem,
    type ProjectCollaboratorRequirement,
    type ProjectDesignStandardItem,
    type ProjectEditorOptions,
    type ProjectSectionData,
    type ProjectSectionMediaItem,
    type ProjectSponsorItem,
    type ProjectTeamMemberEntry,
    type ProjectWorkbenchStatus,
    type UpdateProjectPayload,
  } from '$lib/api/projects.api';
  import { uploadsApi } from '$lib/api/uploads.api';
  import { FALLBACK_INDIAN_INSTITUTIONS } from '$lib/data/indian-institutions';
  import { SKILL_CATEGORIES_CATALOG } from '$lib/data/skills-catalog';
  import { getDashboardPath } from '$lib/dashboards/role-dashboards';
  import {
    authState,
    inviteContributorToProject,
    profileState,
    pushToast,
    t,
  } from '$lib/stores';
  import { Icon, Spinner, Wordmark, type IconName } from '$ui';
  import ProjectStepperIllustration from './ProjectStepperIllustration.svelte';
  import SectionMediaUploader from './SectionMediaUploader.svelte';

  interface Props {
    mode: 'create' | 'edit';
    projectId?: string;
  }

  let { mode, projectId }: Props = $props();

  type StepNumber = 1 | 2 | 3 | 4 | 5 | 6 | 7;

  interface StepDefinition {
    step: StepNumber;
    index: number;
    title: string;
    navTitle: string;
    shortLabel: string;
    ribbonTitle: string;
    subtitle: string;
    icon: IconName;
  }

  const STEPS: ReadonlyArray<StepDefinition> = [
    {
      step: 1,
      index: 1,
      title: 'Project Identity',
      navTitle: 'Identity',
      shortLabel: 'Step 1: Identity',
      ribbonTitle: 'Step 1: Project Identity',
      subtitle: 'Basic information to identify and discover your project on Collab47.',
      icon: 'clipboard-list',
    },
    {
      step: 2,
      index: 2,
      title: 'Project Team',
      navTitle: 'Team',
      shortLabel: 'Step 2: Team',
      ribbonTitle: 'Step 2: Project Team',
      subtitle: 'Add your project team, invite members and search for collaborators.',
      icon: 'users',
    },
    {
      step: 3,
      index: 3,
      title: 'Project Details',
      navTitle: 'Details',
      shortLabel: 'Step 3: Details',
      ribbonTitle: 'Step 3: Project Details',
      subtitle: 'Provide key details of your project with supporting visuals, design information and component list.',
      icon: 'cog',
    },
    {
      step: 4,
      index: 4,
      title: 'Manufacturing',
      navTitle: 'Manufacturing',
      shortLabel: 'Step 4: Manufacturing',
      ribbonTitle: 'Step 4: Manufacturing',
      subtitle: 'Provide details of the manufacturing, fabrication or production of the project.',
      icon: 'factory',
    },
    {
      step: 5,
      index: 5,
      title: 'Prototype Assembly & Testing',
      navTitle: 'Prototype',
      shortLabel: 'Step 5: Prototype',
      ribbonTitle: 'Step 5: Prototype Assembly & Testing',
      subtitle: 'Provide details of the assembly and testing of the prototype.',
      icon: 'wrench-screwdriver',
    },
    {
      step: 6,
      index: 6,
      title: 'Additional Information',
      navTitle: 'Additional',
      shortLabel: 'Step 6: Additional',
      ribbonTitle: 'Step 6: Additional Information',
      subtitle: 'Provide additional information related to the project, such as publications, patents, awards, etc.',
      icon: 'trophy',
    },
    {
      step: 7,
      index: 7,
      title: 'Portfolio',
      navTitle: 'Portfolio',
      shortLabel: 'Step 7: Portfolio',
      ribbonTitle: 'Step 7: Portfolio',
      subtitle: 'Generate a consolidated project portfolio from the information provided in Steps 1–6.',
      icon: 'file-down',
    },
  ];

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

  const ALL_CATALOG_SKILLS: ReadonlyArray<string> = Array.from(
    new Set(SKILL_CATEGORIES_CATALOG.flatMap((cat) => [...cat.skills])),
  );

  const activeUser = $derived($profileState.profile ?? $authState.user);
  const dashboardHref = $derived(getDashboardPath(activeUser?.accountType ?? 'student'));

  const userProfileAffiliation = $derived.by(() => {
    const p = $profileState.profile;
    const latestEdu = p?.education?.[0]?.institution?.trim();
    const latestExp = p?.experiences?.[0]?.organization?.trim();
    return latestExp || latestEdu || 'Independent Innovator';
  });

  function uid(prefix: string): string {
    return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  }

  let isBootstrapping = $state(true);
  let loadError = $state('');
  let options = $state<ProjectEditorOptions | null>(null);
  let loadedProject = $state<ApiProject | null>(null);

  // Active Step (1..7)
  let activeStep = $state<StepNumber>(1);
  const activeStepMeta = $derived(STEPS.find((s) => s.step === activeStep) ?? STEPS[0]!);
  const progressPercent = $derived(Math.round((activeStepMeta.index / STEPS.length) * 100));

  // Persisted project ID & shortId
  let savedProjectId = $state<string | null>(null);
  let savedShortId = $state<string | null>(null);
  let portfolioGeneratedAt = $state<string | null>(null);
  let isDraft = $state(true);
  let lastSavedAt = $state<string | null>(null);
  let sentInviteEmails = $state<string[]>([]);

  // Saving / submitting state
  let isSaving = $state(false);
  let isGeneratingPortfolio = $state(false);
  let formError = $state('');
  let hasAttemptedFinalSubmit = $state(false);

  // Unsaved-changes tracking & confirmation dialog state
  let savedStepSnapshots = $state<Record<StepNumber, string>>({
    1: '',
    2: '',
    3: '',
    4: '',
    5: '',
    6: '',
    7: '',
  });
  let snapshotsInitialized = $state(false);
  let unsavedDialogTargetStep = $state<StepNumber | null>(null);
  let highlightSaveInstruction = $state(false);
  let saveButtonEl = $state<HTMLButtonElement | null>(null);

  interface StepValidationFailure {
    step: StepNumber;
    title: string;
    messages: string[];
  }

  // ==================== STEP 1: PROJECT IDENTITY ====================
  let title = $state('');
  let problemStatement = $state('');
  let solution = $state('');
  let keywords = $state<string[]>([]);
  let keywordDraft = $state('');
  let selectedDomains = $state<string[]>([]);
  let domainDropdownOpen = $state(false);
  let sponsors = $state<ProjectSponsorItem[]>([
    { id: uid('sp'), name: '', supportType: 'cash' },
  ]);
  let projectStatus = $state<'idea' | 'ongoing' | 'completed'>('ongoing');
  let coverPhotoUrl = $state('');
  let coverPhotoName = $state('');
  let coverPhotoMime = $state('');
  let coverPhotoSize = $state<number | undefined>(undefined);
  let coverPhotoSavedId = $state<string | undefined>(undefined);
  let isUploadingCover = $state(false);
  let coverInputEl = $state<HTMLInputElement | null>(null);
  let declarationAccepted = $state(false);

  // ==================== STEP 2: PROJECT TEAM ====================
  let teamMembers = $state<ProjectTeamMemberEntry[]>([
    { id: uid('tm'), name: '', affiliation: '', email: '' },
  ]);
  let lookingForCollaborator = $state(true);
  let collaboratorRequirements = $state<ProjectCollaboratorRequirement[]>([
    { id: uid('cr'), domains: [], skills: [] },
  ]);
  let openCollabDomainId = $state<string | null>(null);
  let openCollabSkillId = $state<string | null>(null);

  // ==================== STEP 3: PROJECT DETAILS ====================
  let projectNeedMedia = $state<ProjectSectionMediaItem[]>([]);
  let projectNeedDescription = $state('');

  let preliminaryDesignMedia = $state<ProjectSectionMediaItem[]>([]);
  let preliminaryDesignDescription = $state('');

  let detailedDesignMedia = $state<ProjectSectionMediaItem[]>([]);
  let designStandards = $state<ProjectDesignStandardItem[]>([
    { id: uid('ds'), codeNumber: '', codeName: '' },
  ]);
  let bomRows = $state<ProjectBomRowItem[]>([
    { id: uid('bom'), item: '', specification: '', quantity: '' },
  ]);
  let detailedDesignDescription = $state('');

  // ==================== STEP 4: MANUFACTURING ====================
  let manufacturingMedia = $state<ProjectSectionMediaItem[]>([]);
  let manufacturingDescription = $state('');

  // ==================== STEP 5: PROTOTYPE ASSEMBLY & TESTING ====================
  let prototypeMedia = $state<ProjectSectionMediaItem[]>([]);
  let prototypeDescription = $state('');

  // ==================== STEP 6: ADDITIONAL INFORMATION ====================
  let publications = $state<string[]>(['']);
  let patents = $state<string[]>(['']);
  let awards = $state<string[]>(['']);
  let additionalRemarks = $state('');

  // ==================== DERIVED OPTIONS & HELPERS ====================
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

  const availableSkills = $derived.by(() => {
    const merged = new Set<string>(ALL_CATALOG_SKILLS);
    for (const sk of options?.skills ?? []) {
      if (sk.label?.trim()) merged.add(sk.label.trim());
    }
    return Array.from(merged).sort((a, b) =>
      a.localeCompare(b, undefined, { sensitivity: 'base' }),
    );
  });

  const availableAffiliations = $derived.by(() => {
    const merged = new Set<string>(FALLBACK_INDIAN_INSTITUTIONS.map((i) => i.name));
    for (const inst of options?.institutions ?? []) {
      if (inst.label?.trim()) merged.add(inst.label.trim());
    }
    for (const org of options?.organizations ?? []) {
      if (org.label?.trim()) merged.add(org.label.trim());
    }
    return Array.from(merged);
  });

  function getStepErrors(step: StepNumber): string[] {
    if (step === 1) {
      const errs: string[] = [];
      if (!title.trim()) errs.push('Project Title is mandatory (item 1).');
      if (!problemStatement.trim()) errs.push('Problem description is mandatory (item 2).');
      if (selectedDomains.length === 0) errs.push('Select at least one Domain (item 5).');
      if (!declarationAccepted) errs.push('Accept the Declaration (item 9).');
      return errs;
    }

    if (step === 2) {
      const errs: string[] = [];
      const hasIncompleteMember = teamMembers.some(
        (m) => (m.affiliation.trim() || m.email?.trim()) && !m.name.trim(),
      );
      if (hasIncompleteMember) {
        errs.push('Enter Team Member Name for every added team member row.');
      }
      if (lookingForCollaborator) {
        const hasValidCollabReq = collaboratorRequirements.some(
          (r) => r.domains.length > 0 && r.skills.length > 0,
        );
        if (!hasValidCollabReq) {
          errs.push(
            'Select at least one Collaborator Domain and Skill, or switch Collaborator Search to No.',
          );
        }
      }
      return errs;
    }

    if (step === 3) {
      const errs: string[] = [];
      if (!projectNeedDescription.trim() && projectNeedMedia.length === 0) {
        errs.push('Provide Project Need description or upload media (item 1).');
      }
      if (!preliminaryDesignDescription.trim() && preliminaryDesignMedia.length === 0) {
        errs.push('Provide Preliminary Design description or upload media (item 2).');
      }
      if (!detailedDesignDescription.trim() && detailedDesignMedia.length === 0) {
        errs.push('Provide Detailed Design description or upload media (item 3).');
      }
      return errs;
    }

    if (step === 4) {
      if (!manufacturingDescription.trim() && manufacturingMedia.length === 0) {
        return ['Provide Manufacturing details description or upload media.'];
      }
      return [];
    }

    if (step === 5) {
      if (!prototypeDescription.trim() && prototypeMedia.length === 0) {
        return ['Provide Prototype Assembly & Testing description or upload media.'];
      }
      return [];
    }

    if (step === 6) {
      const hasAnyAdditional =
        publications.some((v) => v.trim().length > 0) ||
        patents.some((v) => v.trim().length > 0) ||
        awards.some((v) => v.trim().length > 0) ||
        additionalRemarks.trim().length > 0;
      if (!hasAnyAdditional) {
        return [
          'Provide at least one entry in Publications, Patents, Awards, or Additional Remarks.',
        ];
      }
      return [];
    }

    return [];
  }

  const allStepValidationFailures = $derived.by<StepValidationFailure[]>(() => {
    const mandatorySteps: StepNumber[] = [1, 2, 3, 4, 5, 6];
    const failures: StepValidationFailure[] = [];
    for (const stepNum of mandatorySteps) {
      const messages = getStepErrors(stepNum);
      if (messages.length > 0) {
        const meta = STEPS.find((s) => s.step === stepNum)!;
        failures.push({ step: stepNum, title: meta.title, messages });
      }
    }
    return failures;
  });

  const isStepComplete = (step: StepNumber): boolean => {
    if (step === 7) return Boolean(savedShortId && (portfolioGeneratedAt || !isDraft));
    return getStepErrors(step).length === 0;
  };

  const detailedDesignWordCount = $derived.by(() => {
    const trimmed = detailedDesignDescription.trim();
    if (!trimmed) return 0;
    return trimmed.split(/\s+/).filter(Boolean).length;
  });

  const generatedPortfolioUrl = $derived.by(() => {
    if (!savedShortId) return '';
    const origin =
      typeof window !== 'undefined' && window.location?.origin
        ? window.location.origin
        : 'https://www.collab47.in';
    return `${origin}/portfolio/${savedShortId}`;
  });

  function formatApiError(err: unknown, fallback: string): string {
    if (err instanceof ApiError) {
      const fieldMsgs = Object.entries(err.fieldErrors)
        .map(([k, v]) => `${k}: ${v}`)
        .filter(Boolean);
      return fieldMsgs.length > 0 ? `${err.message} (${fieldMsgs.join('; ')})` : err.message || fallback;
    }
    if (err instanceof Error && err.message) return err.message;
    return fallback;
  }

  function populateFromProject(project: ApiProject): void {
    loadedProject = project;
    savedProjectId = project.id;
    savedShortId = project.shortId;
    portfolioGeneratedAt = project.portfolioGeneratedAt ?? null;
    isDraft = project.isDraft;

    title = project.title ?? '';
    problemStatement = project.problemStatement ?? project.brief ?? '';
    keywords = [...(project.keywords ?? [])].slice(0, 5);
    selectedDomains =
      project.broadDomains && project.broadDomains.length > 0
        ? [...project.broadDomains]
        : project.sector && project.sector !== 'Other'
          ? [project.sector]
          : [];

    if (
      project.workbenchStatus === 'idea' ||
      project.workbenchStatus === 'ongoing' ||
      project.workbenchStatus === 'completed'
    ) {
      projectStatus = project.workbenchStatus;
    } else {
      projectStatus = 'ongoing';
    }

    const cover = project.media.find((m) => m.kind === 'image' && m.isCover) ??
      project.media.find((m) => m.kind === 'image');
    if (cover) {
      coverPhotoUrl = cover.url;
      coverPhotoName = cover.title;
      coverPhotoMime = cover.mimeType ?? '';
      coverPhotoSize = cover.fileSizeBytes ?? undefined;
      coverPhotoSavedId = cover.id;
    }

    declarationAccepted = Boolean(project.confidentialityWarningAcknowledged);

    const sd = (project.sectionData ?? {}) as ProjectSectionData;
    solution = sd.solution ?? project.expectedDeliverables ?? '';
    sponsors =
      sd.sponsors && sd.sponsors.length > 0
        ? sd.sponsors.map((s) => ({
            id: s.id || uid('sp'),
            name: s.name ?? '',
            supportType: s.supportType === 'in_kind' ? 'in_kind' : 'cash',
          }))
        : [{ id: uid('sp'), name: '', supportType: 'cash' }];

    teamMembers =
      sd.teamMembers && sd.teamMembers.length > 0
        ? sd.teamMembers.map((tm) => ({
            id: tm.id || uid('tm'),
            name: tm.name ?? '',
            affiliation: tm.affiliation ?? '',
            email: tm.email ?? '',
          }))
        : [{ id: uid('tm'), name: '', affiliation: '', email: '' }];

    lookingForCollaborator = sd.lookingForCollaborator ?? true;
    collaboratorRequirements =
      sd.collaboratorRequirements && sd.collaboratorRequirements.length > 0
        ? sd.collaboratorRequirements.map((req) => ({
            id: req.id || uid('cr'),
            domains: [...(req.domains ?? [])],
            skills: [...(req.skills ?? [])],
          }))
        : [{ id: uid('cr'), domains: [], skills: [] }];

    projectNeedMedia = [...(sd.projectNeed?.media ?? [])];
    projectNeedDescription = sd.projectNeed?.description ?? '';

    preliminaryDesignMedia = [...(sd.preliminaryDesign?.media ?? [])];
    preliminaryDesignDescription = sd.preliminaryDesign?.description ?? '';

    detailedDesignMedia = [...(sd.detailedDesign?.media ?? [])];
    designStandards =
      sd.detailedDesign?.standards && sd.detailedDesign.standards.length > 0
        ? sd.detailedDesign.standards.map((d) => ({
            id: d.id || uid('ds'),
            codeNumber: d.codeNumber ?? '',
            codeName: d.codeName ?? '',
          }))
        : [{ id: uid('ds'), codeNumber: '', codeName: '' }];
    bomRows =
      sd.detailedDesign?.bom && sd.detailedDesign.bom.length > 0
        ? sd.detailedDesign.bom.map((b) => ({
            id: b.id || uid('bom'),
            item: b.item ?? '',
            specification: b.specification ?? '',
            quantity: b.quantity ?? '',
          }))
        : [{ id: uid('bom'), item: '', specification: '', quantity: '' }];
    detailedDesignDescription = sd.detailedDesign?.description ?? project.description ?? '';

    manufacturingMedia = [...(sd.manufacturing?.media ?? [])];
    manufacturingDescription = sd.manufacturing?.description ?? '';

    prototypeMedia = [...(sd.prototypeTesting?.media ?? [])];
    prototypeDescription = sd.prototypeTesting?.description ?? '';

    publications =
      sd.additionalInfo?.publications && sd.additionalInfo.publications.length > 0
        ? [...sd.additionalInfo.publications]
        : [''];
    patents =
      sd.additionalInfo?.patents && sd.additionalInfo.patents.length > 0
        ? [...sd.additionalInfo.patents]
        : [''];
    awards =
      sd.additionalInfo?.awards && sd.additionalInfo.awards.length > 0
        ? [...sd.additionalInfo.awards]
        : [''];
    additionalRemarks = sd.additionalInfo?.remarks ?? '';
  }

  function getStepSnapshot(step: StepNumber): string {
    switch (step) {
      case 1:
        return JSON.stringify({
          title,
          problemStatement,
          solution,
          keywords,
          selectedDomains,
          sponsors: sponsors.map((s) => ({ name: s.name, supportType: s.supportType })),
          projectStatus,
          coverPhotoUrl,
          declarationAccepted,
        });
      case 2:
        return JSON.stringify({
          teamMembers: teamMembers.map((m) => ({
            name: m.name,
            affiliation: m.affiliation,
            email: m.email ?? '',
          })),
          lookingForCollaborator,
          collaboratorRequirements: collaboratorRequirements.map((r) => ({
            domains: r.domains,
            skills: r.skills,
          })),
        });
      case 3:
        return JSON.stringify({
          projectNeedMedia,
          projectNeedDescription,
          preliminaryDesignMedia,
          preliminaryDesignDescription,
          detailedDesignMedia,
          designStandards: designStandards.map((d) => ({
            codeNumber: d.codeNumber,
            codeName: d.codeName,
          })),
          bomRows: bomRows.map((b) => ({
            item: b.item,
            specification: b.specification,
            quantity: b.quantity,
          })),
          detailedDesignDescription,
        });
      case 4:
        return JSON.stringify({
          manufacturingMedia,
          manufacturingDescription,
        });
      case 5:
        return JSON.stringify({
          prototypeMedia,
          prototypeDescription,
        });
      case 6:
        return JSON.stringify({
          publications,
          patents,
          awards,
          additionalRemarks,
        });
      case 7:
        return '';
    }
  }

  function syncSavedSnapshots(): void {
    savedStepSnapshots = {
      1: getStepSnapshot(1),
      2: getStepSnapshot(2),
      3: getStepSnapshot(3),
      4: getStepSnapshot(4),
      5: getStepSnapshot(5),
      6: getStepSnapshot(6),
      7: '',
    };
    snapshotsInitialized = true;
  }

  const currentStepHasUnsavedChanges = $derived(
    snapshotsInitialized &&
      activeStep !== 7 &&
      getStepSnapshot(activeStep) !== savedStepSnapshots[activeStep],
  );

  const unsavedDialogTargetMeta = $derived(
    unsavedDialogTargetStep
      ? (STEPS.find((s) => s.step === unsavedDialogTargetStep) ?? null)
      : null,
  );

  onMount(async () => {
    isBootstrapping = true;
    loadError = '';
    try {
      const [opts, existing] = await Promise.all([
        projectsApi.getOptions().catch(() => null),
        mode === 'edit' && projectId ? projectsApi.getById(projectId) : Promise.resolve(null),
      ]);
      options = opts;
      if (existing) {
        if (!existing.canEdit) {
          loadError = 'Only the project creator can edit this project.';
          return;
        }
        populateFromProject(existing);
      }
      syncSavedSnapshots();
    } catch (err) {
      loadError = formatApiError(err, 'Unable to load project editor.');
    } finally {
      isBootstrapping = false;
    }
  });

  // ==================== FIELD HANDLERS ====================
  function addKeyword(): void {
    const raw = keywordDraft.trim();
    if (!raw) return;
    if (keywords.length >= 5) {
      pushToast({ tone: 'info', title: 'Maximum 5 keywords', message: 'Remove a keyword to add another.' });
      return;
    }
    const pieces = raw
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    const next = [...keywords];
    for (const p of pieces) {
      if (next.length >= 5) break;
      if (!next.some((k) => k.toLowerCase() === p.toLowerCase())) {
        next.push(p);
      }
    }
    keywords = next;
    keywordDraft = '';
  }

  function removeKeyword(kw: string): void {
    keywords = keywords.filter((k) => k !== kw);
  }

  function toggleDomain(domain: string): void {
    selectedDomains = selectedDomains.includes(domain)
      ? selectedDomains.filter((d) => d !== domain)
      : [...selectedDomains, domain];
  }

  function addSponsorRow(): void {
    sponsors = [...sponsors, { id: uid('sp'), name: '', supportType: 'cash' }];
  }

  function removeSponsorRow(id: string): void {
    if (sponsors.length <= 1) {
      sponsors = [{ id: uid('sp'), name: '', supportType: 'cash' }];
      return;
    }
    sponsors = sponsors.filter((s) => s.id !== id);
  }

  async function handleCoverUpload(event: Event): Promise<void> {
    const input = event.currentTarget as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;

    if (!file.type.startsWith('image/') && !/\.(jpe?g|png|webp)$/i.test(file.name)) {
      formError = 'Cover photo must be a JPG or PNG image.';
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      formError = 'Cover photo must be 5 MB or less.';
      return;
    }

    formError = '';
    isUploadingCover = true;
    try {
      const uploaded = (await uploadsApi.uploadFiles([file], 'projects'))[0];
      if (!uploaded) throw new Error('Upload failed.');
      coverPhotoUrl = uploaded.url;
      coverPhotoName = uploaded.originalName || 'Cover Photo';
      coverPhotoMime = uploaded.contentType;
      coverPhotoSize = uploaded.sizeBytes;
      coverPhotoSavedId = undefined;

      // If project already exists in DB, attach cover immediately
      if (savedProjectId) {
        const added = await projectsApi.addMedia(savedProjectId, [
          {
            kind: 'image',
            url: uploaded.url,
            title: coverPhotoName,
            mimeType: uploaded.contentType,
            fileSizeBytes: uploaded.sizeBytes,
            isCover: true,
          },
        ]);
        const newMedia = added[0];
        if (newMedia) {
          coverPhotoSavedId = newMedia.id;
          await projectsApi.setCoverMedia(savedProjectId, newMedia.id).catch(() => undefined);
        }
      }
      pushToast({ tone: 'success', title: 'Cover photo uploaded', message: 'Your project cover image is ready.' });
    } catch (err) {
      formError = formatApiError(err, 'Unable to upload cover photo.');
    } finally {
      isUploadingCover = false;
    }
  }

  async function removeCoverPhoto(): Promise<void> {
    if (savedProjectId && coverPhotoSavedId) {
      await projectsApi.removeMedia(savedProjectId, coverPhotoSavedId).catch(() => undefined);
    }
    coverPhotoUrl = '';
    coverPhotoName = '';
    coverPhotoMime = '';
    coverPhotoSize = undefined;
    coverPhotoSavedId = undefined;
  }

  function addTeamMemberRow(): void {
    teamMembers = [...teamMembers, { id: uid('tm'), name: '', affiliation: '', email: '' }];
  }

  function removeTeamMemberRow(id: string): void {
    if (teamMembers.length <= 1) {
      teamMembers = [{ id: uid('tm'), name: '', affiliation: '', email: '' }];
      return;
    }
    teamMembers = teamMembers.filter((m) => m.id !== id);
  }

  function addCollaboratorRequirement(): void {
    collaboratorRequirements = [
      ...collaboratorRequirements,
      { id: uid('cr'), domains: [], skills: [] },
    ];
  }

  function removeCollaboratorRequirement(id: string): void {
    if (collaboratorRequirements.length <= 1) {
      collaboratorRequirements = [{ id: uid('cr'), domains: [], skills: [] }];
      return;
    }
    collaboratorRequirements = collaboratorRequirements.filter((r) => r.id !== id);
  }

  function toggleCollabDomain(reqId: string, domain: string): void {
    collaboratorRequirements = collaboratorRequirements.map((r) =>
      r.id === reqId
        ? {
            ...r,
            domains: r.domains.includes(domain)
              ? r.domains.filter((d) => d !== domain)
              : [...r.domains, domain],
          }
        : r,
    );
  }

  function toggleCollabSkill(reqId: string, skill: string): void {
    collaboratorRequirements = collaboratorRequirements.map((r) =>
      r.id === reqId
        ? {
            ...r,
            skills: r.skills.includes(skill)
              ? r.skills.filter((s) => s !== skill)
              : [...r.skills, skill],
          }
        : r,
    );
  }

  function addDesignStandardRow(): void {
    designStandards = [...designStandards, { id: uid('ds'), codeNumber: '', codeName: '' }];
  }

  function removeDesignStandardRow(id: string): void {
    if (designStandards.length <= 1) {
      designStandards = [{ id: uid('ds'), codeNumber: '', codeName: '' }];
      return;
    }
    designStandards = designStandards.filter((s) => s.id !== id);
  }

  function addBomRow(): void {
    bomRows = [...bomRows, { id: uid('bom'), item: '', specification: '', quantity: '' }];
  }

  function removeBomRow(id: string): void {
    if (bomRows.length <= 1) {
      bomRows = [{ id: uid('bom'), item: '', specification: '', quantity: '' }];
      return;
    }
    bomRows = bomRows.filter((b) => b.id !== id);
  }

  function handleDetailedDescriptionInput(event: Event): void {
    const val = (event.currentTarget as HTMLTextAreaElement).value;
    const words = val.trim().split(/\s+/).filter(Boolean);
    if (words.length <= 1000) {
      detailedDesignDescription = val;
    } else {
      detailedDesignDescription = words.slice(0, 1000).join(' ');
    }
  }

  function updateStringList(list: string[], idx: number, value: string): string[] {
    return list.map((item, i) => (i === idx ? value : item));
  }

  function removeStringListItem(list: string[], idx: number): string[] {
    if (list.length <= 1) return [''];
    return list.filter((_, i) => i !== idx);
  }

  // ==================== BUILD PAYLOADS & PERSISTENCE ====================
  function buildSectionData(): ProjectSectionData {
    return {
      solution: solution.trim(),
      sponsors: sponsors
        .filter((s) => s.name.trim())
        .map((s) => ({
          id: s.id,
          name: s.name.trim(),
          supportType: s.supportType,
        })),
      teamMembers: teamMembers
        .filter((m) => m.name.trim() || m.affiliation.trim() || m.email?.trim())
        .map((m) => ({
          id: m.id,
          name: m.name.trim(),
          affiliation: m.affiliation.trim(),
          email: m.email?.trim() || undefined,
        })),
      lookingForCollaborator,
      collaboratorRequirements: lookingForCollaborator
        ? collaboratorRequirements.filter((r) => r.domains.length > 0 || r.skills.length > 0)
        : [],
      projectNeed: {
        media: projectNeedMedia,
        description: projectNeedDescription.trim(),
      },
      preliminaryDesign: {
        media: preliminaryDesignMedia,
        description: preliminaryDesignDescription.trim(),
      },
      detailedDesign: {
        media: detailedDesignMedia,
        standards: designStandards.filter((d) => d.codeNumber.trim() || d.codeName.trim()),
        bom: bomRows.filter((b) => b.item.trim() || b.specification.trim() || b.quantity.trim()),
        description: detailedDesignDescription.trim(),
      },
      manufacturing: {
        media: manufacturingMedia,
        description: manufacturingDescription.trim(),
      },
      prototypeTesting: {
        media: prototypeMedia,
        description: prototypeDescription.trim(),
      },
      additionalInfo: {
        publications: publications.map((v) => v.trim()).filter(Boolean),
        patents: patents.map((v) => v.trim()).filter(Boolean),
        awards: awards.map((v) => v.trim()).filter(Boolean),
        remarks: additionalRemarks.trim(),
      },
    };
  }

  function validateAllSteps(): StepValidationFailure[] {
    return allStepValidationFailures;
  }

  function buildCreatePayload(targetIsDraft: boolean, markPortfolio = false): CreateProjectPayload {
    const primarySector = (selectedDomains[0] || 'Mechanical').slice(0, 50);
    const matchingSector = options?.sectors.find(
      (s) => s.label.toLowerCase() === primarySector.toLowerCase(),
    );
    const briefText = (problemStatement.trim() || solution.trim() || title.trim()).slice(0, 500);

    const media: CreateProjectMediaPayload[] = coverPhotoUrl
      ? [
          {
            kind: 'image',
            url: coverPhotoUrl,
            title: coverPhotoName || `${title.trim()} Cover`,
            mimeType: coverPhotoMime || undefined,
            fileSizeBytes: coverPhotoSize,
            isCover: true,
          },
        ]
      : [];

    const allRequestedSkills = Array.from(
      new Set(collaboratorRequirements.flatMap((r) => r.skills)),
    );

    return {
      title: title.trim(),
      brief: briefText,
      projectOverview: (solution.trim() || briefText).slice(0, 500),
      description: detailedDesignDescription.trim() || projectNeedDescription.trim() || undefined,
      problemStatement: problemStatement.trim() || undefined,
      expectedDeliverables: solution.trim() || undefined,
      sector: primarySector,
      sectorId: matchingSector?.id || undefined,
      broadDomains: selectedDomains,
      keywords: keywords.slice(0, 5),
      tags: keywords.slice(0, 5),
      skills: allRequestedSkills,
      workbenchStatus: projectStatus as ProjectWorkbenchStatus,
      status: projectStatus,
      visibility: 'public',
      isDraft: targetIsDraft,
      confidentialityWarningAcknowledged: declarationAccepted,
      media: media.length > 0 ? media : undefined,
      sectionData: buildSectionData(),
      markPortfolioGenerated: markPortfolio,
    };
  }

  function buildUpdatePayload(targetIsDraft: boolean, markPortfolio = false): UpdateProjectPayload {
    const primarySector = (selectedDomains[0] || 'Mechanical').slice(0, 50);
    const matchingSector = options?.sectors.find(
      (s) => s.label.toLowerCase() === primarySector.toLowerCase(),
    );
    const briefText = (problemStatement.trim() || solution.trim() || title.trim()).slice(0, 500);
    const allRequestedSkills = Array.from(
      new Set(collaboratorRequirements.flatMap((r) => r.skills)),
    );

    return {
      title: title.trim(),
      brief: briefText,
      projectOverview: (solution.trim() || briefText).slice(0, 500),
      description: detailedDesignDescription.trim() || projectNeedDescription.trim() || null,
      problemStatement: problemStatement.trim() || null,
      expectedDeliverables: solution.trim() || null,
      sector: primarySector,
      sectorId: matchingSector?.id || null,
      broadDomains: selectedDomains,
      keywords: keywords.slice(0, 5),
      tags: keywords.slice(0, 5),
      skills: allRequestedSkills,
      workbenchStatus: projectStatus as ProjectWorkbenchStatus,
      status: projectStatus,
      visibility: 'public',
      isDraft: targetIsDraft,
      confidentialityWarningAcknowledged: declarationAccepted,
      sectionData: buildSectionData(),
      markPortfolioGenerated: markPortfolio,
    };
  }

  async function dispatchTeamEmailInvites(targetProjectId: string): Promise<number> {
    let sent = 0;
    for (const member of teamMembers) {
      const email = member.email?.trim().toLowerCase() ?? '';
      if (!email || !email.includes('@') || sentInviteEmails.includes(email)) continue;
      try {
        await inviteContributorToProject(targetProjectId, {
          email,
          roleTitle: member.affiliation.trim() || 'Team Member',
          teamRole: 'team_member',
          message: `You were added to "${title.trim()}" on Collab47.`,
        });
        sentInviteEmails = [...sentInviteEmails, email];
        sent += 1;
      } catch {
        // Ignore duplicate or already-sent invite errors
      }
    }
    return sent;
  }

  async function persistProject(opts: {
    publish: boolean;
    markPortfolio?: boolean;
    navigateToDisplay?: boolean;
    advanceAfterSave?: boolean;
  }): Promise<ApiProject | null> {
    formError = '';

    if (opts.publish || opts.markPortfolio) {
      hasAttemptedFinalSubmit = true;
      const failures = validateAllSteps();
      if (failures.length > 0) {
        const missingSteps = failures.map((f) => `Step ${f.step}`).join(', ');
        formError = `All steps (Steps 1–6) are mandatory. Please complete: ${missingSteps}.`;
        pushToast({
          tone: 'error',
          title: 'Incomplete mandatory steps',
          message: `Please complete ${missingSteps} before generating or displaying your portfolio.`,
        });
        window.scrollTo({ top: 0, behavior: 'smooth' });
        return null;
      }
    } else if (!title.trim()) {
      // Saving a draft requires at least a Project Title in Step 1; users can still freely browse steps using tabs or Next/Previous.
      if (opts.advanceAfterSave) {
        const currentIdx = STEPS.findIndex((s) => s.step === activeStep);
        const nextStep = STEPS[currentIdx + 1];
        if (nextStep) {
          activeStep = nextStep.step;
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }
        pushToast({
          tone: 'info',
          title: 'Moved to next step',
          message: 'Enter a Project Title in Step 1 whenever you are ready to save a draft. All steps are validated on Step 7.',
        });
        return null;
      }
      formError = 'Enter a Project Title in Step 1 to save a draft, or navigate freely across Steps 1–7.';
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return null;
    }

    const targetIsDraft = opts.publish ? false : isDraft;
    isSaving = true;
    try {
      let saved: ApiProject;
      if (!savedProjectId) {
        saved = await projectsApi.create(
          buildCreatePayload(targetIsDraft, Boolean(opts.markPortfolio)),
        );
      } else {
        // Attach cover photo if uploaded after creation and not yet saved to project_media
        if (coverPhotoUrl && !coverPhotoSavedId) {
          const added = await projectsApi
            .addMedia(savedProjectId, [
              {
                kind: 'image',
                url: coverPhotoUrl,
                title: coverPhotoName || `${title.trim()} Cover`,
                mimeType: coverPhotoMime || undefined,
                fileSizeBytes: coverPhotoSize,
                isCover: true,
              },
            ])
            .catch(() => []);
          if (added[0]) {
            coverPhotoSavedId = added[0].id;
            await projectsApi.setCoverMedia(savedProjectId, added[0].id).catch(() => undefined);
          }
        }
        saved = await projectsApi.update(
          savedProjectId,
          buildUpdatePayload(targetIsDraft, Boolean(opts.markPortfolio)),
        );
      }

      savedProjectId = saved.id;
      savedShortId = saved.shortId;
      isDraft = saved.isDraft;
      if (saved.portfolioGeneratedAt) {
        portfolioGeneratedAt = saved.portfolioGeneratedAt;
      } else if (opts.markPortfolio) {
        portfolioGeneratedAt = new Date().toISOString();
      }
      lastSavedAt = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      syncSavedSnapshots();
      highlightSaveInstruction = false;

      const invitesSent = await dispatchTeamEmailInvites(saved.id);

      pushToast({
        tone: 'success',
        title: opts.markPortfolio
          ? 'Portfolio generated!'
          : opts.publish
            ? 'Project saved & displayed!'
            : `Step ${activeStep} saved`,
        message:
          invitesSent > 0
            ? `Saved successfully and sent ${invitesSent} team invitation notification${invitesSent > 1 ? 's' : ''}.`
            : opts.markPortfolio
              ? 'Your shareable portfolio link is ready below.'
              : 'All changes have been saved to your project.',
      });

      if (opts.navigateToDisplay) {
        await goto(`/portfolio/${saved.shortId}`);
      } else if (opts.advanceAfterSave) {
        const currentIdx = STEPS.findIndex((s) => s.step === activeStep);
        const nextStep = STEPS[currentIdx + 1];
        if (nextStep) {
          activeStep = nextStep.step;
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }
      }

      return saved;
    } catch (apiErr) {
      formError = formatApiError(apiErr, 'Unable to save project right now. Please try again.');
      pushToast({ tone: 'error', title: 'Save failed', message: formError });
      return null;
    } finally {
      isSaving = false;
    }
  }

  async function handleGeneratePortfolio(): Promise<void> {
    isGeneratingPortfolio = true;
    try {
      await persistProject({
        publish: true,
        markPortfolio: true,
        navigateToDisplay: false,
      });
    } finally {
      isGeneratingPortfolio = false;
    }
  }

  function performStepNavigation(step: StepNumber): void {
    formError = '';
    activeStep = step;
    unsavedDialogTargetStep = null;
    highlightSaveInstruction = false;
    domainDropdownOpen = false;
    openCollabDomainId = null;
    openCollabSkillId = null;
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function selectStep(step: StepNumber): void {
    if (step === activeStep) return;
    if (currentStepHasUnsavedChanges) {
      unsavedDialogTargetStep = step;
      return;
    }
    performStepNavigation(step);
  }

  function handleUnsavedStayToSave(): void {
    unsavedDialogTargetStep = null;
    highlightSaveInstruction = true;
    queueMicrotask(() => {
      saveButtonEl?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      saveButtonEl?.focus();
    });
  }

  function handleUnsavedCancelAndProceed(): void {
    const target = unsavedDialogTargetStep;
    unsavedDialogTargetStep = null;
    if (target) {
      performStepNavigation(target);
    }
  }

  function handleUnsavedDismissOnly(): void {
    unsavedDialogTargetStep = null;
  }

  async function copyPortfolioUrl(): Promise<void> {
    if (!generatedPortfolioUrl) return;
    try {
      await navigator.clipboard.writeText(generatedPortfolioUrl);
      pushToast({
        tone: 'success',
        title: 'Portfolio link copied',
        message: generatedPortfolioUrl,
      });
    } catch {
      pushToast({
        tone: 'info',
        title: 'Portfolio link ready',
        message: generatedPortfolioUrl,
      });
    }
  }

  async function sharePortfolioUrl(): Promise<void> {
    if (!generatedPortfolioUrl) return;
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: title.trim() || 'Collab47 Project Portfolio',
          text: `Check out my project portfolio on Collab47: ${title.trim()}`,
          url: generatedPortfolioUrl,
        });
        return;
      } catch {
        // User cancelled or share unavailable — fall back to clipboard copy
      }
    }
    await copyPortfolioUrl();
  }
</script>

<svelte:window
  onkeydown={(event) => {
    if (event.key === 'Escape' && unsavedDialogTargetStep !== null) {
      handleUnsavedDismissOnly();
    }
  }}
/>

<div class="mx-auto flex w-full max-w-5xl flex-col gap-4 px-3 py-5 sm:px-6 lg:px-8">
  <!-- Top Bar -->
  <div class="flex flex-wrap items-center justify-between gap-3">
    <div class="flex items-center gap-3">
      <a
        href={dashboardHref}
        class="inline-flex items-center gap-1.5 rounded-xl border border-[#E2E5F5] bg-white px-3 py-2 text-xs font-bold text-[#1E1B4B] no-underline shadow-2xs transition hover:border-[#6D4AFF] hover:text-[#6D4AFF] hover:no-underline"
      >
        <Icon name="arrow-left" size={14} />
        <span>{$t.forms.backToDashboard}</span>
      </a>
      <div>
        <h1 class="text-lg font-extrabold tracking-tight text-[#1E1B4B] sm:text-xl">
          {mode === 'create' ? $t.forms.createNewProject : $t.forms.editProject}
        </h1>
        <div class="flex flex-wrap items-center gap-2 text-xs text-slate-500">
          <span>Step {activeStepMeta.index} of {STEPS.length} · {activeStepMeta.title}</span>
          {#if savedShortId}
            <span class="font-mono text-[11px] font-bold text-[#5B3DF5]">{savedShortId}</span>
          {/if}
          {#if lastSavedAt}
            <span class="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-bold text-emerald-700">
              <Icon name="check-circle" size={11} />
              <span>Saved · {lastSavedAt}</span>
            </span>
          {/if}
        </div>
      </div>
    </div>

    {#if savedProjectId && savedShortId}
      <a
        href={`/portfolio/${savedShortId}`}
        class="inline-flex items-center gap-1.5 rounded-xl border border-[#DDD6FE] bg-[#F5F3FF] px-3 py-2 text-xs font-bold text-[#5B3DF5] no-underline transition hover:bg-[#EDE9FE] hover:no-underline"
      >
        <Icon name="external-link" size={14} />
        <span>View Portfolio</span>
      </a>
    {/if}
  </div>

  {#if isBootstrapping}
    <div class="flex min-h-[45vh] flex-col items-center justify-center gap-3 rounded-2xl border border-[#E8EAF6] bg-white p-10">
      <Spinner size="lg" />
      <p class="text-sm font-semibold text-slate-600">Loading project creation stepper...</p>
    </div>
  {:else if loadError}
    <div class="flex flex-col items-start gap-2 rounded-2xl border border-rose-200 bg-rose-50 p-6 text-rose-800">
      <div class="flex items-center gap-2 font-bold">
        <Icon name="alert-circle" size={18} />
        <span>Unable to open project</span>
      </div>
      <p class="text-xs">{loadError}</p>
    </div>
  {:else}
    <!-- 7-Step Stepper Navigation Bar (Dashboard Violet Palette) -->
    <nav
      aria-label="Project creation steps 1 to 7"
      class="flex flex-col gap-3 rounded-2xl border border-[#E8EAF6] bg-white p-4 shadow-2xs"
    >
      <div class="flex flex-wrap items-center justify-between gap-2 text-xs">
        <div class="flex flex-wrap items-center gap-2">
          <span class="font-extrabold text-[#1E1B4B]">
            Step {activeStepMeta.index} of {STEPS.length} — {activeStepMeta.title}
          </span>
          {#if currentStepHasUnsavedChanges}
            <span
              class="inline-flex items-center gap-1 rounded-full border border-amber-300 bg-amber-50 px-2.5 py-0.5 text-[11px] font-bold text-amber-800"
            >
              <span class="h-1.5 w-1.5 rounded-full bg-amber-500"></span>
              <span>Unsaved changes</span>
            </span>
          {/if}
        </div>
        <span class="font-extrabold text-[#6D4AFF]">{progressPercent}%</span>
      </div>

      <div class="h-2 w-full overflow-hidden rounded-full bg-[#ECEAF9]">
        <div
          class="h-full rounded-full bg-gradient-to-r from-[#6366F1] via-[#7C3AED] to-[#A855F7] transition-all duration-300"
          style="width: {progressPercent}%;"
        ></div>
      </div>

      <div class="grid grid-cols-2 gap-1.5 sm:grid-cols-4 lg:grid-cols-7">
        {#each STEPS as st (st.step)}
          {@const isActive = activeStep === st.step}
          {@const isCompleted = isStepComplete(st.step)}
          {@const hasStepError =
            hasAttemptedFinalSubmit && st.step !== 7 && !isCompleted}
          <button
            type="button"
            onclick={() => selectStep(st.step)}
            class="flex cursor-pointer items-center gap-2 rounded-xl border px-2.5 py-2 text-left text-[11px] font-bold transition {isActive
              ? 'border-[#6D4AFF] bg-gradient-to-r from-[#6366F1] via-[#6D4AFF] to-[#7C3AED] text-white shadow-xs'
              : hasStepError
                ? 'border-rose-300 bg-rose-50 text-rose-700 hover:border-rose-400'
                : isCompleted
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-700 hover:border-emerald-300'
                  : 'border-[#E8EAF6] bg-[#FAF9FF] text-[#1E1B4B] hover:border-[#C4B5FD] hover:bg-[#F5F3FF]'}"
          >
            <Icon
              name={hasStepError ? 'alert-circle' : isCompleted ? 'check-circle' : st.icon}
              size={14}
              class="shrink-0"
            />
            <span class="min-w-0 leading-tight">
              <span class="block text-[10px] font-extrabold opacity-80">Step {st.index}</span>
              <span class="block truncate">{st.navTitle}</span>
            </span>
          </button>
        {/each}
      </div>
    </nav>

    {#if formError}
      <div
        role="alert"
        class="flex flex-col gap-2.5 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3.5 text-xs font-semibold text-rose-800"
      >
        <div class="flex items-start gap-2.5">
          <Icon name="alert-circle" size={16} class="mt-0.5 shrink-0 text-rose-600" />
          <span class="font-bold">{formError}</span>
        </div>
        {#if hasAttemptedFinalSubmit && allStepValidationFailures.length > 0}
          <ul class="flex flex-col gap-2 pl-6">
            {#each allStepValidationFailures as fail (fail.step)}
              <li class="flex flex-wrap items-start justify-between gap-2 rounded-xl border border-rose-200/80 bg-white/80 px-3 py-2">
                <div class="flex flex-col gap-0.5">
                  <strong class="text-rose-900">Step {fail.step}: {fail.title}</strong>
                  {#each fail.messages as msg (msg)}
                    <span class="font-medium text-rose-700">• {msg}</span>
                  {/each}
                </div>
                <button
                  type="button"
                  onclick={() => selectStep(fail.step)}
                  class="shrink-0 cursor-pointer rounded-full bg-rose-600 px-3 py-1 text-[11px] font-bold text-white transition hover:bg-rose-700"
                >
                  Go to Step {fail.step}
                </button>
              </li>
            {/each}
          </ul>
        {/if}
      </div>
    {/if}

    <!-- Main Mockup-Matched Section Card (Dashboard Violet/Indigo/Lavender Palette) -->
    <section
      class="relative overflow-hidden rounded-3xl border border-[#DDD6FE] bg-white shadow-[0_12px_36px_rgba(91,61,245,0.08)]"
    >
      <!-- Top Brand & Team Collaboration Illustration Header -->
      <div class="bg-gradient-to-b from-[#FAF9FF] via-[#F5F3FF]/75 to-white px-4 pt-4 pb-2 sm:px-7">
        <div class="flex flex-wrap items-center justify-between gap-3">
          <div class="flex flex-wrap items-center gap-3">
            <Wordmark size="sm" />
            <span class="hidden h-6 w-px bg-[#C4B5FD] sm:inline-block"></span>
            <span class="text-xs font-extrabold tracking-tight text-[#1E1B4B] sm:text-sm">
              Collaborate. Create. Deliver.
            </span>
          </div>
          <ProjectStepperIllustration />
        </div>

        <!-- Angled Violet Ribbon Banner (replaces blue ribbon in pc1–pc7) -->
        <div class="relative mt-2 flex items-center">
          <div
            class="relative inline-flex max-w-full items-center rounded-r-none rounded-tl-xl rounded-bl-sm bg-gradient-to-r from-[#312E81] via-[#5B3DF5] to-[#6D4AFF] py-2 pr-8 pl-4 text-white shadow-sm sm:pr-10 sm:pl-5"
            style="clip-path: polygon(0 0, 100% 0, calc(100% - 14px) 100%, 0 100%);"
          >
            <h2 class="text-base font-extrabold tracking-tight sm:text-xl">
              {activeStepMeta.ribbonTitle}
            </h2>
          </div>
          <div
            class="-ml-2.5 h-10 w-5 shrink-0 bg-[#A78BFA]/85 sm:h-11"
            style="clip-path: polygon(10px 0, 100% 0, calc(100% - 10px) 100%, 0 100%);"
            aria-hidden="true"
          ></div>
        </div>

        <!-- Subtitle Strip -->
        <p
          class="mt-2 rounded-xl bg-[#EDE9FE]/55 px-4 py-2 text-xs font-semibold text-[#1E1B4B] sm:text-sm"
        >
          {activeStepMeta.subtitle}
        </p>
      </div>

      <!-- Inner Bordered Form Surface -->
      <div class="px-4 pt-2 pb-6 sm:px-7">
        <!-- ================================================================ -->
        <!-- STEP 1: PROJECT IDENTITY (pc1.jpeg)                               -->
        <!-- ================================================================ -->
        {#if activeStep === 1}
          <div class="flex flex-col divide-y divide-[#EDE9FE] rounded-2xl border border-[#C4B5FD] bg-white">
            <!-- 1. Project Title -->
            <div class="grid grid-cols-1 gap-4 p-4 sm:p-5 lg:grid-cols-12 lg:items-center">
              <div class="flex items-start gap-3 lg:col-span-5">
                <span class="mt-0.5 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#5B3DF5] text-sm font-extrabold text-white shadow-2xs">
                  1
                </span>
                <span class="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#EDE9FE] text-[#1E1B4B]">
                  <Icon name="clipboard-list" size={22} />
                </span>
                <div class="min-w-0 flex-1 border-l-2 border-[#1E1B4B]/20 pl-3">
                  <div class="flex flex-wrap items-center gap-2">
                    <h3 class="text-sm font-extrabold text-[#1E1B4B] sm:text-base">Project Title</h3>
                    <span class="rounded-full border border-rose-400 bg-rose-50 px-2.5 py-0.5 text-[11px] font-bold text-rose-600">
                      Mandatory
                    </span>
                  </div>
                  <p class="mt-0.5 text-xs text-slate-600">
                    Provide a clear and concise title for your project.
                  </p>
                </div>
              </div>
              <div class="lg:col-span-7">
                <div class="relative">
                  <input
                    type="text"
                    maxlength={100}
                    bind:value={title}
                    placeholder="Enter project title"
                    class="w-full rounded-xl border border-[#C4B5FD] bg-white px-3.5 pt-2.5 pb-7 text-sm font-medium text-[#1E1B4B] placeholder:text-slate-400 focus:border-[#6D4AFF] focus:ring-2 focus:ring-[#6D4AFF]/20 focus:outline-none"
                  />
                  <span class="pointer-events-none absolute right-2 bottom-1.5 rounded-md bg-[#EDE9FE] px-2 py-0.5 text-[10px] font-bold text-[#4C1D95]">
                    {title.length} / 100 characters · Max 100 characters
                  </span>
                </div>
              </div>
            </div>

            <!-- 2. Problem -->
            <div class="grid grid-cols-1 gap-4 p-4 sm:p-5 lg:grid-cols-12 lg:items-center">
              <div class="flex items-start gap-3 lg:col-span-5">
                <span class="mt-0.5 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#5B3DF5] text-sm font-extrabold text-white shadow-2xs">
                  2
                </span>
                <span class="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#EDE9FE] text-[#1E1B4B]">
                  <Icon name="target" size={22} />
                </span>
                <div class="min-w-0 flex-1 border-l-2 border-[#1E1B4B]/20 pl-3">
                  <div class="flex flex-wrap items-center gap-2">
                    <h3 class="text-sm font-extrabold text-[#1E1B4B] sm:text-base">Problem</h3>
                    <span class="rounded-full border border-rose-400 bg-rose-50 px-2.5 py-0.5 text-[11px] font-bold text-rose-600">
                      Mandatory
                    </span>
                  </div>
                  <p class="mt-0.5 text-xs text-slate-600">
                    Which problem does the project address?
                  </p>
                </div>
              </div>
              <div class="lg:col-span-7">
                <div class="relative">
                  <textarea
                    rows={2}
                    maxlength={200}
                    bind:value={problemStatement}
                    placeholder="Describe the problem (key challenge or need)"
                    class="w-full resize-none rounded-xl border border-[#C4B5FD] bg-white px-3.5 pt-2.5 pb-7 text-sm font-medium text-[#1E1B4B] placeholder:text-slate-400 focus:border-[#6D4AFF] focus:ring-2 focus:ring-[#6D4AFF]/20 focus:outline-none"
                  ></textarea>
                  <span class="pointer-events-none absolute right-2 bottom-2 rounded-md bg-[#EDE9FE] px-2 py-0.5 text-[10px] font-bold text-[#4C1D95]">
                    {problemStatement.length} / 200 characters · Max 200 characters
                  </span>
                </div>
              </div>
            </div>

            <!-- 3. Solution -->
            <div class="flex flex-col gap-2.5 p-4 sm:p-5">
              <div class="grid grid-cols-1 gap-4 lg:grid-cols-12 lg:items-center">
                <div class="flex items-start gap-3 lg:col-span-5">
                  <span class="mt-0.5 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#5B3DF5] text-sm font-extrabold text-white shadow-2xs">
                    3
                  </span>
                  <span class="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#EDE9FE] text-[#1E1B4B]">
                    <Icon name="lightbulb" size={22} />
                  </span>
                  <div class="min-w-0 flex-1 border-l-2 border-[#1E1B4B]/20 pl-3">
                    <div class="flex flex-wrap items-center gap-2">
                      <h3 class="text-sm font-extrabold text-[#1E1B4B] sm:text-base">Solution</h3>
                      <span class="rounded-full border border-[#A78BFA] bg-[#F5F3FF] px-2.5 py-0.5 text-[11px] font-bold text-[#5B3DF5]">
                        Optional
                      </span>
                    </div>
                    <p class="mt-0.5 text-xs text-slate-600">
                      What is the proposed solution?
                    </p>
                  </div>
                </div>
                <div class="lg:col-span-7">
                  <div class="relative">
                    <textarea
                      rows={2}
                      maxlength={200}
                      bind:value={solution}
                      placeholder="Describe the solution"
                      class="w-full resize-none rounded-xl border border-[#C4B5FD] bg-white px-3.5 pt-2.5 pb-7 text-sm font-medium text-[#1E1B4B] placeholder:text-slate-400 focus:border-[#6D4AFF] focus:ring-2 focus:ring-[#6D4AFF]/20 focus:outline-none"
                    ></textarea>
                    <span class="pointer-events-none absolute right-2 bottom-2 rounded-md bg-[#EDE9FE] px-2 py-0.5 text-[10px] font-bold text-[#4C1D95]">
                      {solution.length} / 200 characters · Max 200 characters
                    </span>
                  </div>
                </div>
              </div>
              <div class="flex items-center gap-2 rounded-xl border border-amber-200 bg-[#FEF3C7]/85 px-3.5 py-2 text-xs font-semibold text-[#1E1B4B]">
                <Icon name="info" size={15} class="shrink-0 text-amber-700" />
                <span>Recommended for completeness. Please provide the solution before the final portfolio is created.</span>
              </div>
            </div>

            <!-- 4. Keywords -->
            <div class="grid grid-cols-1 gap-4 p-4 sm:p-5 lg:grid-cols-12 lg:items-start">
              <div class="flex items-start gap-3 lg:col-span-5">
                <span class="mt-0.5 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#5B3DF5] text-sm font-extrabold text-white shadow-2xs">
                  4
                </span>
                <span class="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#EDE9FE] text-[#1E1B4B]">
                  <Icon name="tag" size={22} />
                </span>
                <div class="min-w-0 flex-1 border-l-2 border-[#1E1B4B]/20 pl-3">
                  <div class="flex flex-wrap items-center gap-2">
                    <h3 class="text-sm font-extrabold text-[#1E1B4B] sm:text-base">Keywords</h3>
                    <span class="rounded-full border border-[#A78BFA] bg-[#F5F3FF] px-2.5 py-0.5 text-[11px] font-bold text-[#5B3DF5]">
                      Optional (Recommended)
                    </span>
                  </div>
                  <p class="mt-0.5 text-xs text-slate-600">
                    Add up to 5 keywords to help AI-based matchmaking identify and showcase your project to relevant people, collaborators, industry professionals and potential employers.
                  </p>
                </div>
              </div>
              <div class="flex flex-col gap-2 lg:col-span-7">
                <div class="flex gap-2">
                  <input
                    type="text"
                    bind:value={keywordDraft}
                    disabled={keywords.length >= 5}
                    placeholder="Enter keywords (max 5) — press Enter"
                    onkeydown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        addKeyword();
                      }
                    }}
                    class="flex-1 rounded-xl border border-[#C4B5FD] bg-white px-3.5 py-2 text-sm font-medium text-[#1E1B4B] placeholder:text-slate-400 focus:border-[#6D4AFF] focus:outline-none disabled:bg-slate-50"
                  />
                  <button
                    type="button"
                    disabled={keywords.length >= 5 || !keywordDraft.trim()}
                    onclick={addKeyword}
                    class="cursor-pointer rounded-xl bg-[#5B3DF5] px-3.5 py-2 text-xs font-bold text-white transition hover:bg-[#4F46E5] disabled:cursor-not-allowed disabled:opacity-45"
                  >
                    Add
                  </button>
                </div>
                <div class="flex flex-wrap items-center gap-1.5">
                  {#each keywords as kw (kw)}
                    <span class="inline-flex items-center gap-1.5 rounded-full bg-[#EDE9FE] px-3 py-1 text-xs font-bold text-[#3B0764]">
                      <span>{kw}</span>
                      <button
                        type="button"
                        onclick={() => removeKeyword(kw)}
                        aria-label={`Remove ${kw}`}
                        class="cursor-pointer rounded-full p-0.5 text-[#5B3DF5] transition hover:bg-[#DDD6FE]"
                      >
                        <Icon name="x" size={12} />
                      </button>
                    </span>
                  {/each}
                  {#if keywords.length === 0}
                    <span class="text-[11px] font-medium text-slate-400">
                      e.g., Heat Exchanger, CAD, Solar Dryer, Drone Chassis (up to 5)
                    </span>
                  {/if}
                </div>
              </div>
            </div>

            <!-- 5. Domain -->
            <div class="grid grid-cols-1 gap-4 p-4 sm:p-5 lg:grid-cols-12 lg:items-start">
              <div class="flex items-start gap-3 lg:col-span-5">
                <span class="mt-0.5 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#5B3DF5] text-sm font-extrabold text-white shadow-2xs">
                  5
                </span>
                <span class="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#EDE9FE] text-[#1E1B4B]">
                  <Icon name="layers" size={22} />
                </span>
                <div class="min-w-0 flex-1 border-l-2 border-[#1E1B4B]/20 pl-3">
                  <div class="flex flex-wrap items-center gap-2">
                    <h3 class="text-sm font-extrabold text-[#1E1B4B] sm:text-base">Domain</h3>
                    <span class="rounded-full border border-rose-400 bg-rose-50 px-2.5 py-0.5 text-[11px] font-bold text-rose-600">
                      Mandatory
                    </span>
                  </div>
                  <p class="mt-0.5 text-xs text-slate-600">
                    Select one or more domains from the list (e.g., Mechanical, Thermal &amp; Fluid, Materials, Mechatronics &amp; Robotics, etc.).
                  </p>
                </div>
              </div>
              <div class="relative flex flex-col gap-2 lg:col-span-7">
                <button
                  type="button"
                  onclick={() => (domainDropdownOpen = !domainDropdownOpen)}
                  class="flex w-full cursor-pointer items-center justify-between rounded-xl border border-[#C4B5FD] bg-white px-3.5 py-2.5 text-left text-sm font-semibold text-[#1E1B4B] transition hover:border-[#6D4AFF]"
                >
                  <span class={selectedDomains.length === 0 ? 'text-slate-400' : 'text-[#1E1B4B]'}>
                    {selectedDomains.length === 0
                      ? 'Select domain(s)'
                      : `${selectedDomains.length} domain${selectedDomains.length > 1 ? 's' : ''} selected`}
                  </span>
                  <Icon
                    name="chevron-right"
                    size={16}
                    class="text-[#5B3DF5] transition-transform {domainDropdownOpen ? 'rotate-90' : ''}"
                  />
                </button>

                {#if domainDropdownOpen}
                  <div class="z-20 max-h-56 overflow-y-auto rounded-xl border border-[#C4B5FD] bg-white p-2 shadow-lg">
                    <div class="grid grid-cols-1 gap-1 sm:grid-cols-2">
                      {#each availableDomains as domain (domain)}
                        {@const checked = selectedDomains.includes(domain)}
                        <label
                          class="flex cursor-pointer items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition {checked
                            ? 'bg-[#EDE9FE] text-[#4C1D95]'
                            : 'text-[#1E1B4B] hover:bg-[#FAF9FF]'}"
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onchange={() => toggleDomain(domain)}
                            class="h-3.5 w-3.5 accent-[#6D4AFF]"
                          />
                          <span class="truncate">{domain}</span>
                        </label>
                      {/each}
                    </div>
                  </div>
                {/if}

                {#if selectedDomains.length > 0}
                  <div class="flex flex-wrap gap-1.5">
                    {#each selectedDomains as d (d)}
                      <span class="inline-flex items-center gap-1 rounded-full bg-[#EDE9FE] px-2.5 py-1 text-xs font-bold text-[#4C1D95]">
                        <span>{d}</span>
                        <button
                          type="button"
                          onclick={() => toggleDomain(d)}
                          aria-label={`Remove ${d}`}
                          class="cursor-pointer text-[#5B3DF5] hover:text-rose-600"
                        >
                          <Icon name="x" size={12} />
                        </button>
                      </span>
                    {/each}
                  </div>
                {/if}
              </div>
            </div>

            <!-- 6. Project Sponsor -->
            <div class="grid grid-cols-1 gap-4 p-4 sm:p-5 lg:grid-cols-12 lg:items-start">
              <div class="flex items-start gap-3 lg:col-span-5">
                <span class="mt-0.5 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#5B3DF5] text-sm font-extrabold text-white shadow-2xs">
                  6
                </span>
                <span class="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#EDE9FE] text-[#1E1B4B]">
                  <Icon name="handshake" size={22} />
                </span>
                <div class="min-w-0 flex-1 border-l-2 border-[#1E1B4B]/20 pl-3">
                  <div class="flex flex-wrap items-center gap-2">
                    <h3 class="text-sm font-extrabold text-[#1E1B4B] sm:text-base">Project Sponsor</h3>
                    <span class="rounded-full border border-[#A78BFA] bg-[#F5F3FF] px-2.5 py-0.5 text-[11px] font-bold text-[#5B3DF5]">
                      Optional
                    </span>
                  </div>
                  <p class="mt-0.5 text-xs text-slate-600">
                    Mention the name(s) of project sponsor(s) and the type of support.
                  </p>
                </div>
              </div>
              <div class="flex flex-col gap-2.5 lg:col-span-7">
                {#each sponsors as sponsor (sponsor.id)}
                  <div class="flex flex-wrap items-center gap-2.5">
                    <input
                      type="text"
                      bind:value={sponsor.name}
                      placeholder="Enter sponsor name"
                      class="min-w-[180px] flex-1 rounded-xl border border-[#C4B5FD] bg-white px-3 py-2 text-sm font-medium text-[#1E1B4B] placeholder:text-slate-400 focus:border-[#6D4AFF] focus:outline-none"
                    />
                    <label class="inline-flex cursor-pointer items-center gap-1.5 text-xs font-bold text-[#1E1B4B]">
                      <input
                        type="radio"
                        name={`sponsor-type-${sponsor.id}`}
                        value="cash"
                        checked={sponsor.supportType === 'cash'}
                        onchange={() => (sponsor.supportType = 'cash')}
                        class="h-4 w-4 accent-[#6D4AFF]"
                      />
                      <span>Cash</span>
                    </label>
                    <label class="inline-flex cursor-pointer items-center gap-1.5 text-xs font-bold text-[#1E1B4B]">
                      <input
                        type="radio"
                        name={`sponsor-type-${sponsor.id}`}
                        value="in_kind"
                        checked={sponsor.supportType === 'in_kind'}
                        onchange={() => (sponsor.supportType = 'in_kind')}
                        class="h-4 w-4 accent-[#6D4AFF]"
                      />
                      <span>In-kind</span>
                    </label>
                    <button
                      type="button"
                      onclick={() => removeSponsorRow(sponsor.id)}
                      aria-label="Remove sponsor"
                      class="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-[#5B3DF5] transition hover:bg-rose-50 hover:text-rose-600"
                    >
                      <Icon name="trash" size={16} />
                    </button>
                  </div>
                {/each}
                <div>
                  <button
                    type="button"
                    onclick={addSponsorRow}
                    class="inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-gradient-to-r from-[#5B3DF5] to-[#7C3AED] px-4 py-1.5 text-xs font-bold text-white shadow-2xs transition hover:brightness-105"
                  >
                    <Icon name="plus" size={14} />
                    <span>Add Sponsor</span>
                  </button>
                </div>
              </div>
            </div>

            <!-- 7. Project Status -->
            <div class="grid grid-cols-1 gap-4 p-4 sm:p-5 lg:grid-cols-12 lg:items-center">
              <div class="flex items-start gap-3 lg:col-span-5">
                <span class="mt-0.5 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#5B3DF5] text-sm font-extrabold text-white shadow-2xs">
                  7
                </span>
                <span class="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#EDE9FE] text-[#1E1B4B]">
                  <Icon name="bar-chart-up" size={22} />
                </span>
                <div class="min-w-0 flex-1 border-l-2 border-[#1E1B4B]/20 pl-3">
                  <div class="flex flex-wrap items-center gap-2">
                    <h3 class="text-sm font-extrabold text-[#1E1B4B] sm:text-base">Project Status</h3>
                    <span class="rounded-full border border-rose-400 bg-rose-50 px-2.5 py-0.5 text-[11px] font-bold text-rose-600">
                      Mandatory
                    </span>
                  </div>
                  <p class="mt-0.5 text-xs text-slate-600">
                    Select the current stage of the project (only one).
                  </p>
                </div>
              </div>
              <div class="lg:col-span-7">
                <div class="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#C4B5FD] bg-[#FAF9FF]/60 px-4 py-2.5">
                  {#each [
                    { value: 'idea', label: 'Idea Stage' },
                    { value: 'ongoing', label: 'Ongoing' },
                    { value: 'completed', label: 'Completed' },
                  ] as opt (opt.value)}
                    <label class="inline-flex cursor-pointer items-center gap-2 text-sm font-bold text-[#1E1B4B]">
                      <input
                        type="radio"
                        name="project-status"
                        value={opt.value}
                        checked={projectStatus === opt.value}
                        onchange={() => (projectStatus = opt.value as 'idea' | 'ongoing' | 'completed')}
                        class="h-4 w-4 accent-[#6D4AFF]"
                      />
                      <span>{opt.label}</span>
                    </label>
                  {/each}
                </div>
              </div>
            </div>

            <!-- 8. Cover Photo -->
            <div class="grid grid-cols-1 gap-4 p-4 sm:p-5 lg:grid-cols-12 lg:items-center">
              <div class="flex items-start gap-3 lg:col-span-5">
                <span class="mt-0.5 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#5B3DF5] text-sm font-extrabold text-white shadow-2xs">
                  8
                </span>
                <span class="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#EDE9FE] text-[#1E1B4B]">
                  <Icon name="image" size={22} />
                </span>
                <div class="min-w-0 flex-1 border-l-2 border-[#1E1B4B]/20 pl-3">
                  <div class="flex flex-wrap items-center gap-2">
                    <h3 class="text-sm font-extrabold text-[#1E1B4B] sm:text-base">Cover Photo</h3>
                    <span class="rounded-full border border-[#A78BFA] bg-[#F5F3FF] px-2.5 py-0.5 text-[11px] font-bold text-[#5B3DF5]">
                      Optional (Recommended)
                    </span>
                  </div>
                  <p class="mt-0.5 text-xs text-slate-600">
                    Upload a cover photo for your project. Recommended to upload a representative image of your project (e.g., prototype, setup, concept, team, or application).
                  </p>
                </div>
              </div>
              <div class="lg:col-span-7">
                <input
                  bind:this={coverInputEl}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  class="hidden"
                  onchange={handleCoverUpload}
                />
                {#if coverPhotoUrl}
                  <div class="flex items-center gap-3 rounded-xl border border-[#C4B5FD] bg-[#FAF9FF] p-2.5">
                    <img
                      src={coverPhotoUrl}
                      alt="Project cover preview"
                      class="h-20 w-32 rounded-lg object-cover shadow-2xs"
                    />
                    <div class="min-w-0 flex-1">
                      <p class="truncate text-xs font-extrabold text-[#1E1B4B]">
                        {coverPhotoName || 'Project Cover Photo'}
                      </p>
                      <p class="text-[11px] text-slate-500">Cover photo attached</p>
                      <div class="mt-2 flex flex-wrap gap-2">
                        <button
                          type="button"
                          onclick={() => coverInputEl?.click()}
                          class="cursor-pointer rounded-lg border border-[#C4B5FD] bg-white px-2.5 py-1 text-[11px] font-bold text-[#5B3DF5] hover:bg-[#F5F3FF]"
                        >
                          Change
                        </button>
                        <button
                          type="button"
                          onclick={removeCoverPhoto}
                          class="cursor-pointer rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1 text-[11px] font-bold text-rose-600 hover:bg-rose-100"
                        >
                          Remove
                        </button>
                      </div>
                    </div>
                  </div>
                {:else}
                  <button
                    type="button"
                    disabled={isUploadingCover}
                    onclick={() => coverInputEl?.click()}
                    class="flex w-full cursor-pointer flex-col items-center justify-center gap-1 rounded-xl border-2 border-dashed border-[#A78BFA] bg-[#F5F3FF]/65 px-4 py-5 text-center transition hover:border-[#6D4AFF] hover:bg-[#EDE9FE]/70 disabled:cursor-wait"
                  >
                    {#if isUploadingCover}
                      <Spinner size="sm" />
                      <span class="text-xs font-bold text-[#5B3DF5]">Uploading cover photo...</span>
                    {:else}
                      <Icon name="cloud-upload" size={24} class="text-[#1E1B4B]" />
                      <span class="text-sm font-extrabold text-[#1E1B4B]">Upload Cover Photo</span>
                      <span class="text-[11px] font-semibold text-slate-600">JPG / PNG &nbsp;|&nbsp; Max 5 MB</span>
                    {/if}
                  </button>
                {/if}
              </div>
            </div>

            <!-- 9. Declaration -->
            <div class="flex flex-col gap-3 p-4 sm:p-5">
              <div class="grid grid-cols-1 gap-4 lg:grid-cols-12 lg:items-center">
                <div class="flex items-start gap-3 lg:col-span-9">
                  <span class="mt-0.5 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#5B3DF5] text-sm font-extrabold text-white shadow-2xs">
                    9
                  </span>
                  <span class="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#EDE9FE] text-[#1E1B4B]">
                    <Icon name="shield-check" size={22} />
                  </span>
                  <div class="min-w-0 flex-1 border-l-2 border-[#1E1B4B]/20 pl-3">
                    <div class="flex flex-wrap items-center gap-2">
                      <h3 class="text-sm font-extrabold text-[#1E1B4B] sm:text-base">Declaration</h3>
                      <span class="rounded-full border border-rose-400 bg-rose-50 px-2.5 py-0.5 text-[11px] font-bold text-rose-600">
                        Mandatory
                      </span>
                    </div>
                    <p class="mt-1 text-xs leading-relaxed text-slate-700">
                      I/We hereby declare that the information provided in this project and in all subsequent parts of the project display and portfolio is true, original, and to the best of our knowledge. The work represents our authentic effort, with no plagiarism or any form of academic or professional malpractice. The project is based on real work, results, or developments carried out by the team. AI tools, if used, have only supported specific tasks (e.g., drafting, design, or data analysis) and do not replace the team's original work or fabricate project outcomes.
                    </p>
                  </div>
                </div>
                <div class="flex items-center border-t border-[#EDE9FE] pt-3 lg:col-span-3 lg:border-t-0 lg:border-l lg:pt-0 lg:pl-4">
                  <label class="flex cursor-pointer items-center gap-2.5 text-xs font-extrabold text-[#1E1B4B]">
                    <input
                      type="checkbox"
                      bind:checked={declarationAccepted}
                      class="h-5 w-5 shrink-0 rounded accent-[#6D4AFF]"
                    />
                    <span>I/We agree to the declaration.</span>
                  </label>
                </div>
              </div>

              <div class="flex items-center gap-2.5 rounded-xl border border-amber-200 bg-[#FEF3C7]/90 px-4 py-2.5 text-xs font-bold text-[#1E1B4B]">
                <Icon name="info" size={16} class="shrink-0 text-[#1E1B4B]" />
                <span>
                  You can navigate freely across all steps (Steps 1–7). All mandatory steps (Steps 1–6) and the declaration will be validated together on Step 7 before generating your project portfolio.
                </span>
              </div>
            </div>
          </div>

        <!-- ================================================================ -->
        <!-- STEP 2: PROJECT TEAM (pc2.jpeg)                                   -->
        <!-- ================================================================ -->
        {:else if activeStep === 2}
          <div class="flex flex-col divide-y divide-[#EDE9FE] rounded-2xl border border-[#C4B5FD] bg-white">
            <!-- 1. Project Team -->
            <div class="flex flex-col gap-4 p-4 sm:p-6">
              <div class="flex items-start gap-3">
                <span class="mt-0.5 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#5B3DF5] text-sm font-extrabold text-white">
                  1
                </span>
                <span class="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#EDE9FE] text-[#1E1B4B]">
                  <Icon name="users" size={22} />
                </span>
                <div class="border-l-2 border-[#1E1B4B]/20 pl-3">
                  <h3 class="text-base font-extrabold text-[#1E1B4B]">Project Team</h3>
                  <p class="text-xs text-slate-600">Add team members working on this project.</p>
                </div>
              </div>

              <!-- Team Table -->
              <div class="overflow-hidden rounded-xl border border-[#DDD6FE]">
                <div class="grid grid-cols-12 gap-2 bg-[#EDE9FE] px-4 py-2.5 text-xs font-extrabold text-[#1E1B4B]">
                  <div class="col-span-5 sm:col-span-4">Name</div>
                  <div class="col-span-6 sm:col-span-5">Affiliation</div>
                  <div class="hidden sm:col-span-2 sm:block">Email (Optional)</div>
                  <div class="col-span-1"></div>
                </div>

                <!-- Lead User Row (from profile) -->
                <div class="grid grid-cols-12 items-center gap-2 border-b border-[#EDE9FE] bg-[#FAF9FF] px-4 py-3 text-xs font-semibold text-[#1E1B4B]">
                  <div class="col-span-5 flex items-center gap-2 sm:col-span-4">
                    <Icon name="user" size={16} class="shrink-0 text-[#5B3DF5]" />
                    <span class="truncate font-bold">
                      {activeUser?.name ?? 'Your Name'}
                      <em class="font-normal text-slate-500"> (from profile)</em>
                    </span>
                  </div>
                  <div class="col-span-6 truncate text-slate-700 sm:col-span-5">
                    {userProfileAffiliation}
                    <em class="text-slate-400"> (from profile)</em>
                  </div>
                  <div class="hidden truncate text-[11px] text-slate-500 sm:col-span-2 sm:block">
                    Project Lead
                  </div>
                  <div class="col-span-1"></div>
                </div>

                <!-- Dynamic Team Member Rows -->
                <datalist id="collab47-affiliations-list">
                  {#each availableAffiliations as aff (aff)}
                    <option value={aff}></option>
                  {/each}
                </datalist>

                <div class="divide-y divide-[#F1F2FA] bg-white">
                  {#each teamMembers as member (member.id)}
                    <div class="grid grid-cols-12 items-center gap-2 px-4 py-2.5">
                      <div class="col-span-12 flex items-center gap-2 sm:col-span-4">
                        <Icon name="user" size={16} class="shrink-0 text-slate-500" />
                        <input
                          type="text"
                          bind:value={member.name}
                          placeholder="Team Member Name"
                          class="w-full rounded-lg border border-[#C4B5FD] bg-white px-2.5 py-1.5 text-xs font-medium text-[#1E1B4B] placeholder:text-slate-400 focus:border-[#6D4AFF] focus:outline-none"
                        />
                      </div>
                      <div class="col-span-10 sm:col-span-5">
                        <input
                          type="text"
                          list="collab47-affiliations-list"
                          bind:value={member.affiliation}
                          placeholder="Select / Enter Affiliation"
                          class="w-full rounded-lg border border-[#C4B5FD] bg-white px-2.5 py-1.5 text-xs font-medium text-[#1E1B4B] placeholder:text-slate-400 focus:border-[#6D4AFF] focus:outline-none"
                        />
                      </div>
                      <div class="col-span-10 sm:col-span-2">
                        <input
                          type="email"
                          bind:value={member.email}
                          placeholder="Email to notify"
                          class="w-full rounded-lg border border-[#E2E5F5] bg-[#FAF9FF] px-2.5 py-1.5 text-xs font-medium text-[#1E1B4B] placeholder:text-slate-400 focus:border-[#6D4AFF] focus:bg-white focus:outline-none"
                        />
                      </div>
                      <div class="col-span-2 flex justify-end sm:col-span-1">
                        <button
                          type="button"
                          onclick={() => removeTeamMemberRow(member.id)}
                          aria-label="Remove team member"
                          class="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-[#5B3DF5] hover:bg-rose-50 hover:text-rose-600"
                        >
                          <Icon name="trash" size={15} />
                        </button>
                      </div>
                    </div>
                  {/each}
                </div>
              </div>

              <div class="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onclick={addTeamMemberRow}
                  class="inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-gradient-to-r from-[#5B3DF5] to-[#7C3AED] px-4 py-2 text-xs font-bold text-white shadow-2xs transition hover:brightness-105"
                >
                  <Icon name="plus" size={15} />
                  <span>Add Team Member</span>
                </button>
                <div class="flex flex-1 items-center gap-2 rounded-xl border border-amber-200 bg-[#FEF3C7]/90 px-3.5 py-2 text-xs font-semibold text-[#1E1B4B]">
                  <Icon name="info" size={16} class="shrink-0 text-amber-700" />
                  <span>A notification will be sent to the added person to accept your request for team inclusion.</span>
                </div>
              </div>
            </div>

            <!-- 2. Collaborator Search -->
            <div class="flex flex-col gap-4 p-4 sm:p-6">
              <div class="flex flex-wrap items-center justify-between gap-3">
                <div class="flex items-start gap-3">
                  <span class="mt-0.5 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#5B3DF5] text-sm font-extrabold text-white">
                    2
                  </span>
                  <span class="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#EDE9FE] text-[#1E1B4B]">
                    <Icon name="handshake" size={22} />
                  </span>
                  <div class="border-l-2 border-[#1E1B4B]/20 pl-3">
                    <h3 class="text-base font-extrabold text-[#1E1B4B]">Collaborator Search</h3>
                    <p class="text-xs text-slate-600">Looking for a collaborator?</p>
                  </div>
                </div>

                <!-- Yes / No Pill Toggle -->
                <div class="inline-flex items-center rounded-full border border-[#C4B5FD] bg-white p-1">
                  <button
                    type="button"
                    onclick={() => (lookingForCollaborator = true)}
                    class="inline-flex cursor-pointer items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-extrabold transition {lookingForCollaborator
                      ? 'bg-[#EDE9FE] text-[#4C1D95]'
                      : 'text-slate-600 hover:text-[#1E1B4B]'}"
                  >
                    <span class="inline-flex h-3.5 w-3.5 items-center justify-center rounded-full border-2 {lookingForCollaborator ? 'border-[#5B3DF5]' : 'border-slate-400'}">
                      {#if lookingForCollaborator}
                        <span class="h-1.5 w-1.5 rounded-full bg-[#5B3DF5]"></span>
                      {/if}
                    </span>
                    <span>Yes</span>
                  </button>
                  <button
                    type="button"
                    onclick={() => (lookingForCollaborator = false)}
                    class="inline-flex cursor-pointer items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-extrabold transition {!lookingForCollaborator
                      ? 'bg-[#EDE9FE] text-[#4C1D95]'
                      : 'text-slate-600 hover:text-[#1E1B4B]'}"
                  >
                    <span class="inline-flex h-3.5 w-3.5 items-center justify-center rounded-full border-2 {!lookingForCollaborator ? 'border-[#5B3DF5]' : 'border-slate-400'}">
                      {#if !lookingForCollaborator}
                        <span class="h-1.5 w-1.5 rounded-full bg-[#5B3DF5]"></span>
                      {/if}
                    </span>
                    <span>No</span>
                  </button>
                </div>
              </div>

              {#if lookingForCollaborator}
                <div class="flex flex-col gap-3">
                  {#each collaboratorRequirements as req, idx (req.id)}
                    <div class="grid grid-cols-1 gap-4 rounded-xl border border-[#DDD6FE] bg-[#F5F3FF]/65 p-4 md:grid-cols-2">
                      <!-- Collaborator Domain(s) -->
                      <div class="relative flex flex-col gap-2">
                        <div class="flex items-center justify-between">
                          <span class="text-xs font-extrabold text-[#1E1B4B]">Collaborator Domain(s)</span>
                          {#if collaboratorRequirements.length > 1}
                            <button
                              type="button"
                              onclick={() => removeCollaboratorRequirement(req.id)}
                              class="cursor-pointer text-[11px] font-bold text-rose-600 hover:underline md:hidden"
                            >
                              Remove
                            </button>
                          {/if}
                        </div>
                        <button
                          type="button"
                          onclick={() =>
                            (openCollabDomainId = openCollabDomainId === req.id ? null : req.id)}
                          class="flex w-full cursor-pointer items-center justify-between rounded-xl border border-[#C4B5FD] bg-white px-3 py-2 text-left text-xs font-semibold text-[#1E1B4B]"
                        >
                          <span class={req.domains.length === 0 ? 'text-slate-400' : ''}>
                            {req.domains.length === 0
                              ? 'Select domain(s)'
                              : `${req.domains.length} domain${req.domains.length > 1 ? 's' : ''} selected`}
                          </span>
                          <Icon name="chevron-right" size={14} class="text-[#5B3DF5]" />
                        </button>
                        {#if openCollabDomainId === req.id}
                          <div class="max-h-48 overflow-y-auto rounded-xl border border-[#C4B5FD] bg-white p-2 shadow-md">
                            {#each availableDomains as dom (dom)}
                              <label class="flex cursor-pointer items-center gap-2 rounded-lg px-2 py-1 text-xs font-medium text-[#1E1B4B] hover:bg-[#FAF9FF]">
                                <input
                                  type="checkbox"
                                  checked={req.domains.includes(dom)}
                                  onchange={() => toggleCollabDomain(req.id, dom)}
                                  class="accent-[#6D4AFF]"
                                />
                                <span>{dom}</span>
                              </label>
                            {/each}
                          </div>
                        {/if}
                        {#if req.domains.length > 0}
                          <div class="flex flex-wrap gap-1">
                            {#each req.domains as d (d)}
                              <span class="inline-flex items-center gap-1 rounded-full bg-white px-2.5 py-0.5 text-[11px] font-bold text-[#5B3DF5] ring-1 ring-[#DDD6FE]">
                                {d}
                                <button type="button" onclick={() => toggleCollabDomain(req.id, d)} class="cursor-pointer">
                                  <Icon name="x" size={11} />
                                </button>
                              </span>
                            {/each}
                          </div>
                        {/if}
                      </div>

                      <!-- Skill(s) -->
                      <div class="relative flex flex-col gap-2">
                        <div class="flex items-center justify-between">
                          <span class="text-xs font-extrabold text-[#1E1B4B]">Skill(s)</span>
                          {#if collaboratorRequirements.length > 1}
                            <button
                              type="button"
                              onclick={() => removeCollaboratorRequirement(req.id)}
                              class="hidden cursor-pointer text-[11px] font-bold text-rose-600 hover:underline md:inline"
                            >
                              Remove Role #{idx + 1}
                            </button>
                          {/if}
                        </div>
                        <button
                          type="button"
                          onclick={() =>
                            (openCollabSkillId = openCollabSkillId === req.id ? null : req.id)}
                          class="flex w-full cursor-pointer items-center justify-between rounded-xl border border-[#C4B5FD] bg-white px-3 py-2 text-left text-xs font-semibold text-[#1E1B4B]"
                        >
                          <span class={req.skills.length === 0 ? 'text-slate-400' : ''}>
                            {req.skills.length === 0
                              ? 'Select skill(s)'
                              : `${req.skills.length} skill${req.skills.length > 1 ? 's' : ''} selected`}
                          </span>
                          <Icon name="chevron-right" size={14} class="text-[#5B3DF5]" />
                        </button>
                        {#if openCollabSkillId === req.id}
                          <div class="max-h-48 overflow-y-auto rounded-xl border border-[#C4B5FD] bg-white p-2 shadow-md">
                            {#each availableSkills as sk (sk)}
                              <label class="flex cursor-pointer items-center gap-2 rounded-lg px-2 py-1 text-xs font-medium text-[#1E1B4B] hover:bg-[#FAF9FF]">
                                <input
                                  type="checkbox"
                                  checked={req.skills.includes(sk)}
                                  onchange={() => toggleCollabSkill(req.id, sk)}
                                  class="accent-[#6D4AFF]"
                                />
                                <span>{sk}</span>
                              </label>
                            {/each}
                          </div>
                        {/if}
                        {#if req.skills.length > 0}
                          <div class="flex flex-wrap gap-1">
                            {#each req.skills as s (s)}
                              <span class="inline-flex items-center gap-1 rounded-full bg-white px-2.5 py-0.5 text-[11px] font-bold text-[#5B3DF5] ring-1 ring-[#DDD6FE]">
                                {s}
                                <button type="button" onclick={() => toggleCollabSkill(req.id, s)} class="cursor-pointer">
                                  <Icon name="x" size={11} />
                                </button>
                              </span>
                            {/each}
                          </div>
                        {/if}
                      </div>
                    </div>
                  {/each}

                  <div>
                    <button
                      type="button"
                      onclick={addCollaboratorRequirement}
                      class="inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-gradient-to-r from-[#5B3DF5] to-[#7C3AED] px-4 py-2 text-xs font-bold text-white shadow-2xs transition hover:brightness-105"
                    >
                      <Icon name="plus" size={15} />
                      <span>Add More Collaborators</span>
                    </button>
                  </div>

                  <!-- AI Matchmaking Banner -->
                  <div class="flex items-start gap-2.5 rounded-xl border border-[#DDD6FE] bg-[#EDE9FE]/70 px-4 py-3 text-xs text-[#1E1B4B]">
                    <Icon name="sparkles" size={18} class="mt-0.5 shrink-0 text-[#5B3DF5]" />
                    <p class="leading-relaxed">
                      <strong>AI Matchmaking:</strong> Your collaborator requirement will be shared with relevant users. Those who accept will be automatically added to your project team.
                    </p>
                  </div>
                </div>
              {/if}
            </div>
          </div>

        <!-- ================================================================ -->
        <!-- STEP 3: PROJECT DETAILS (pc3.jpeg)                                -->
        <!-- ================================================================ -->
        {:else if activeStep === 3}
          <div class="flex flex-col gap-5">
            <!-- 1. Project Need -->
            <div class="flex flex-col gap-4 rounded-2xl border border-[#C4B5FD] bg-white p-4 sm:p-5">
              <div class="flex items-start gap-3">
                <span class="mt-0.5 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#5B3DF5] text-sm font-extrabold text-white">
                  1
                </span>
                <span class="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#EDE9FE] text-[#1E1B4B]">
                  <Icon name="target" size={22} />
                </span>
                <div class="border-l-2 border-[#1E1B4B]/20 pl-3">
                  <h3 class="text-base font-extrabold text-[#1E1B4B]">Project Need</h3>
                  <p class="text-xs text-slate-600">Write the need or justification of the project.</p>
                </div>
              </div>

              <SectionMediaUploader
                maxSlots={2}
                items={projectNeedMedia}
                guidelineVariant="details"
                onChange={(next) => (projectNeedMedia = next)}
              />

              <div class="flex items-start gap-3">
                <span class="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#EDE9FE] text-[#1E1B4B]">
                  <Icon name="file-pen" size={20} />
                </span>
                <div class="min-w-0 flex-1">
                  <label for="c-need-desc" class="mb-1.5 block text-sm font-extrabold text-[#1E1B4B]">
                    Brief Description
                  </label>
                  <div class="relative">
                    <textarea
                      id="c-need-desc"
                      rows={3}
                      maxlength={500}
                      bind:value={projectNeedDescription}
                      placeholder="Enter a brief description of the project need..."
                      class="w-full rounded-xl border border-[#C4B5FD] bg-white px-3.5 pt-2.5 pb-7 text-sm font-medium text-[#1E1B4B] placeholder:text-slate-400 focus:border-[#6D4AFF] focus:outline-none"
                    ></textarea>
                    <span class="pointer-events-none absolute right-2 bottom-2 rounded-md bg-[#EDE9FE] px-2 py-0.5 text-[10px] font-bold text-[#4C1D95]">
                      {projectNeedDescription.length} / 500 characters · Max 500 characters
                    </span>
                  </div>
                </div>
              </div>
            </div>

            <!-- 2. Preliminary Design -->
            <div class="flex flex-col gap-4 rounded-2xl border border-[#C4B5FD] bg-white p-4 sm:p-5">
              <div class="flex items-start gap-3">
                <span class="mt-0.5 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#5B3DF5] text-sm font-extrabold text-white">
                  2
                </span>
                <span class="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#EDE9FE] text-[#1E1B4B]">
                  <Icon name="monitor-box" size={22} />
                </span>
                <div class="border-l-2 border-[#1E1B4B]/20 pl-3">
                  <h3 class="text-base font-extrabold text-[#1E1B4B]">Preliminary Design</h3>
                  <p class="text-xs text-slate-600">
                    Provide the preliminary / conceptual design, or initial experimentation or initial modeling.
                  </p>
                </div>
              </div>

              <SectionMediaUploader
                maxSlots={2}
                items={preliminaryDesignMedia}
                guidelineVariant="details"
                onChange={(next) => (preliminaryDesignMedia = next)}
              />

              <div class="flex items-start gap-3">
                <span class="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#EDE9FE] text-[#1E1B4B]">
                  <Icon name="file-pen" size={20} />
                </span>
                <div class="min-w-0 flex-1">
                  <label for="c-prelim-desc" class="mb-1.5 block text-sm font-extrabold text-[#1E1B4B]">
                    Brief Description
                  </label>
                  <div class="relative">
                    <textarea
                      id="c-prelim-desc"
                      rows={3}
                      maxlength={500}
                      bind:value={preliminaryDesignDescription}
                      placeholder="Enter a brief description of the preliminary design..."
                      class="w-full rounded-xl border border-[#C4B5FD] bg-white px-3.5 pt-2.5 pb-7 text-sm font-medium text-[#1E1B4B] placeholder:text-slate-400 focus:border-[#6D4AFF] focus:outline-none"
                    ></textarea>
                    <span class="pointer-events-none absolute right-2 bottom-2 rounded-md bg-[#EDE9FE] px-2 py-0.5 text-[10px] font-bold text-[#4C1D95]">
                      {preliminaryDesignDescription.length} / 500 characters · Max 500 characters
                    </span>
                  </div>
                </div>
              </div>
            </div>

            <!-- 3. Detailed Design -->
            <div class="flex flex-col gap-5 rounded-2xl border border-[#C4B5FD] bg-white p-4 sm:p-5">
              <div class="flex items-start gap-3">
                <span class="mt-0.5 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#5B3DF5] text-sm font-extrabold text-white">
                  3
                </span>
                <span class="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#EDE9FE] text-[#1E1B4B]">
                  <Icon name="cog" size={22} />
                </span>
                <div class="border-l-2 border-[#1E1B4B]/20 pl-3">
                  <h3 class="text-base font-extrabold text-[#1E1B4B]">Detailed Design</h3>
                  <p class="text-xs text-slate-600">
                    Provide the detailed design, detailed experiments or detailed modeling.
                  </p>
                </div>
              </div>

              <SectionMediaUploader
                maxSlots={4}
                items={detailedDesignMedia}
                guidelineVariant="details"
                onChange={(next) => (detailedDesignMedia = next)}
              />

              <!-- Design Standard / Code -->
              <div class="flex flex-col gap-3 border-t border-[#EDE9FE] pt-4">
                <div class="flex items-start gap-3">
                  <span class="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#EDE9FE] text-[#1E1B4B]">
                    <Icon name="file-badge" size={20} />
                  </span>
                  <div class="border-l-2 border-[#1E1B4B]/20 pl-3">
                    <h4 class="text-sm font-extrabold text-[#1E1B4B]">Design Standard / Code</h4>
                    <p class="text-xs text-slate-600">Write the design standard or code you may have used, if any.</p>
                  </div>
                </div>

                {#each designStandards as std (std.id)}
                  <div class="grid grid-cols-12 items-center gap-2">
                    <input
                      type="text"
                      bind:value={std.codeNumber}
                      placeholder="Standard / Code Number (e.g., IS 800 / ASME BPVC)"
                      class="col-span-12 rounded-xl border border-[#C4B5FD] bg-white px-3 py-2 text-xs font-medium text-[#1E1B4B] placeholder:text-slate-400 focus:border-[#6D4AFF] focus:outline-none sm:col-span-5"
                    />
                    <input
                      type="text"
                      bind:value={std.codeName}
                      placeholder="Standard / Code Name"
                      class="col-span-10 rounded-xl border border-[#C4B5FD] bg-white px-3 py-2 text-xs font-medium text-[#1E1B4B] placeholder:text-slate-400 focus:border-[#6D4AFF] focus:outline-none sm:col-span-6"
                    />
                    <div class="col-span-2 flex justify-end sm:col-span-1">
                      <button
                        type="button"
                        onclick={() => removeDesignStandardRow(std.id)}
                        aria-label="Remove standard"
                        class="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-[#5B3DF5] hover:bg-rose-50 hover:text-rose-600"
                      >
                        <Icon name="trash" size={15} />
                      </button>
                    </div>
                  </div>
                {/each}
                <div>
                  <button
                    type="button"
                    onclick={addDesignStandardRow}
                    class="inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-gradient-to-r from-[#5B3DF5] to-[#7C3AED] px-4 py-1.5 text-xs font-bold text-white shadow-2xs transition hover:brightness-105"
                  >
                    <Icon name="plus" size={14} />
                    <span>Add More</span>
                  </button>
                </div>
              </div>

              <!-- Bill of Materials (BOM) -->
              <div class="flex flex-col gap-3 border-t border-[#EDE9FE] pt-4">
                <div class="flex items-start gap-3">
                  <span class="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#EDE9FE] text-[#1E1B4B]">
                    <Icon name="boxes" size={20} />
                  </span>
                  <div class="border-l-2 border-[#1E1B4B]/20 pl-3">
                    <h4 class="text-sm font-extrabold text-[#1E1B4B]">Bill of Materials (BOM)</h4>
                    <p class="text-xs text-slate-600">List the materials, equipment or components used in the project.</p>
                  </div>
                </div>

                <div class="overflow-x-auto rounded-xl border border-[#DDD6FE]">
                  <div class="min-w-[540px]">
                    <div class="grid grid-cols-12 gap-2 bg-[#EDE9FE] px-3 py-2 text-xs font-extrabold text-[#1E1B4B]">
                      <div class="col-span-1 text-center">S. No.</div>
                      <div class="col-span-4">Item / Component</div>
                      <div class="col-span-4">Specification / Description</div>
                      <div class="col-span-2">Quantity</div>
                      <div class="col-span-1"></div>
                    </div>
                    <div class="divide-y divide-[#F1F2FA] bg-white">
                      {#each bomRows as row, idx (row.id)}
                        <div class="grid grid-cols-12 items-center gap-2 px-3 py-2">
                          <div class="col-span-1 text-center text-xs font-extrabold text-[#5B3DF5]">
                            {idx + 1}
                          </div>
                          <input
                            type="text"
                            bind:value={row.item}
                            placeholder="Enter item / component"
                            class="col-span-4 rounded-lg border border-[#C4B5FD] bg-white px-2.5 py-1.5 text-xs font-medium text-[#1E1B4B] placeholder:text-slate-400 focus:border-[#6D4AFF] focus:outline-none"
                          />
                          <input
                            type="text"
                            bind:value={row.specification}
                            placeholder="Enter specification / description"
                            class="col-span-4 rounded-lg border border-[#C4B5FD] bg-white px-2.5 py-1.5 text-xs font-medium text-[#1E1B4B] placeholder:text-slate-400 focus:border-[#6D4AFF] focus:outline-none"
                          />
                          <input
                            type="text"
                            bind:value={row.quantity}
                            placeholder="Enter quantity"
                            class="col-span-2 rounded-lg border border-[#C4B5FD] bg-white px-2.5 py-1.5 text-xs font-medium text-[#1E1B4B] placeholder:text-slate-400 focus:border-[#6D4AFF] focus:outline-none"
                          />
                          <div class="col-span-1 flex justify-end">
                            <button
                              type="button"
                              onclick={() => removeBomRow(row.id)}
                              aria-label="Remove BOM row"
                              class="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-[#5B3DF5] hover:bg-rose-50 hover:text-rose-600"
                            >
                              <Icon name="trash" size={15} />
                            </button>
                          </div>
                        </div>
                      {/each}
                    </div>
                  </div>
                </div>
                <div>
                  <button
                    type="button"
                    onclick={addBomRow}
                    class="inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-gradient-to-r from-[#5B3DF5] to-[#7C3AED] px-4 py-1.5 text-xs font-bold text-white shadow-2xs transition hover:brightness-105"
                  >
                    <Icon name="plus" size={14} />
                    <span>Add More Rows</span>
                  </button>
                </div>
              </div>

              <!-- Detailed Brief Description (Max 1,000 words) -->
              <div class="flex items-start gap-3 border-t border-[#EDE9FE] pt-4">
                <span class="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#EDE9FE] text-[#1E1B4B]">
                  <Icon name="file-pen" size={20} />
                </span>
                <div class="min-w-0 flex-1">
                  <label for="c-detailed-desc" class="mb-1.5 block text-sm font-extrabold text-[#1E1B4B]">
                    Brief Description
                  </label>
                  <div class="relative">
                    <textarea
                      id="c-detailed-desc"
                      rows={4}
                      value={detailedDesignDescription}
                      oninput={handleDetailedDescriptionInput}
                      placeholder="Enter a detailed description of the design, experiments, modeling, and other relevant details..."
                      class="w-full rounded-xl border border-[#C4B5FD] bg-white px-3.5 pt-2.5 pb-7 text-sm font-medium text-[#1E1B4B] placeholder:text-slate-400 focus:border-[#6D4AFF] focus:outline-none"
                    ></textarea>
                    <span class="pointer-events-none absolute right-2 bottom-2 rounded-md bg-[#EDE9FE] px-2 py-0.5 text-[10px] font-bold text-[#4C1D95]">
                      {detailedDesignWordCount} / 1,000 words · Max 1,000 words
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>

        <!-- ================================================================ -->
        <!-- STEP 4: MANUFACTURING (pc4.jpeg)                                  -->
        <!-- ================================================================ -->
        {:else if activeStep === 4}
          <div class="flex flex-col gap-5 rounded-2xl border border-[#C4B5FD] bg-white p-4 sm:p-6">
            <div class="flex items-start gap-3">
              <span class="inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-[#EDE9FE] text-[#1E1B4B]">
                <Icon name="factory" size={25} />
              </span>
              <div class="border-l-2 border-[#1E1B4B]/20 pl-3.5">
                <h3 class="text-base font-extrabold text-[#1E1B4B] sm:text-lg">Manufacturing Detail</h3>
                <p class="text-xs text-slate-600 sm:text-sm">
                  Share the manufacturing process, fabrication process or production drawings, as applicable.
                </p>
              </div>
            </div>

            <SectionMediaUploader
              maxSlots={4}
              items={manufacturingMedia}
              guidelineVariant="manufacturing"
              onChange={(next) => (manufacturingMedia = next)}
            />

            <div class="flex flex-col gap-2 border-t border-[#EDE9FE] pt-4">
              <div class="flex items-center gap-3">
                <span class="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#EDE9FE] text-[#1E1B4B]">
                  <Icon name="file-pen" size={20} />
                </span>
                <label for="d-mfg-desc" class="border-l-2 border-[#1E1B4B]/20 pl-3 text-base font-extrabold text-[#1E1B4B]">
                  Brief Description
                </label>
              </div>
              <div class="relative">
                <textarea
                  id="d-mfg-desc"
                  rows={4}
                  maxlength={500}
                  bind:value={manufacturingDescription}
                  placeholder="Enter a brief description of the manufacturing or fabrication details..."
                  class="w-full rounded-xl border border-[#C4B5FD] bg-white px-3.5 pt-3 pb-8 text-sm font-medium text-[#1E1B4B] placeholder:text-slate-400 focus:border-[#6D4AFF] focus:outline-none"
                ></textarea>
                <span class="pointer-events-none absolute right-2.5 bottom-2.5 rounded-md bg-[#EDE9FE] px-2.5 py-0.5 text-[11px] font-bold text-[#4C1D95]">
                  {manufacturingDescription.length} / 500 characters · Max 500 characters
                </span>
              </div>
            </div>
          </div>

        <!-- ================================================================ -->
        <!-- STEP 5: PROTOTYPE ASSEMBLY & TESTING (pc5.jpeg)                   -->
        <!-- ================================================================ -->
        {:else if activeStep === 5}
          <div class="flex flex-col gap-5 rounded-2xl border border-[#C4B5FD] bg-white p-4 sm:p-6">
            <div class="flex items-start gap-3">
              <span class="inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-[#EDE9FE] text-[#1E1B4B]">
                <Icon name="wrench-screwdriver" size={24} />
              </span>
              <div class="border-l-2 border-[#1E1B4B]/20 pl-3.5">
                <h3 class="text-base font-extrabold text-[#1E1B4B] sm:text-lg">
                  Prototype Assembly &amp; Testing
                </h3>
                <p class="text-xs text-slate-600 sm:text-sm">
                  Upload pictures or videos showing the assembly and testing of the prototype.
                </p>
              </div>
            </div>

            <SectionMediaUploader
              maxSlots={4}
              items={prototypeMedia}
              headerTitle="Upload Pictures or Videos (Maximum 4)"
              showHeaderIcons={true}
              numberedSlots={true}
              guidelineVariant="prototype"
              onChange={(next) => (prototypeMedia = next)}
            />

            <div class="flex flex-col gap-2 border-t border-[#EDE9FE] pt-4">
              <div class="flex items-center gap-3">
                <span class="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#EDE9FE] text-[#1E1B4B]">
                  <Icon name="file-pen" size={20} />
                </span>
                <label for="e-proto-desc" class="border-l-2 border-[#1E1B4B]/20 pl-3 text-base font-extrabold text-[#1E1B4B]">
                  Brief Description
                </label>
              </div>
              <div class="relative">
                <textarea
                  id="e-proto-desc"
                  rows={4}
                  maxlength={500}
                  bind:value={prototypeDescription}
                  placeholder="Enter a brief description of the prototype assembly and testing..."
                  class="w-full rounded-xl border border-[#C4B5FD] bg-white px-3.5 pt-3 pb-8 text-sm font-medium text-[#1E1B4B] placeholder:text-slate-400 focus:border-[#6D4AFF] focus:outline-none"
                ></textarea>
                <span class="pointer-events-none absolute right-2.5 bottom-2.5 rounded-md bg-[#EDE9FE] px-2.5 py-0.5 text-[11px] font-bold text-[#4C1D95]">
                  {prototypeDescription.length} / 500 characters · Max 500 characters
                </span>
              </div>
            </div>
          </div>

        <!-- ================================================================ -->
        <!-- STEP 6: ADDITIONAL INFORMATION (pc6.jpeg)                         -->
        <!-- ================================================================ -->
        {:else if activeStep === 6}
          <div class="flex flex-col divide-y divide-[#EDE9FE] rounded-2xl border border-[#C4B5FD] bg-white">
            <!-- Publications -->
            <div class="flex flex-col gap-3 p-4 sm:p-5">
              <div class="flex items-start gap-3">
                <span class="inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-[#EDE9FE] text-[#1E1B4B]">
                  <Icon name="file-graduation" size={24} />
                </span>
                <div class="border-l-2 border-[#1E1B4B]/20 pl-3.5">
                  <h3 class="text-base font-extrabold text-[#1E1B4B]">Publications</h3>
                  <p class="text-xs text-slate-600">
                    Provide publication details (e.g., title, authors, journal/conference, year, etc.).
                  </p>
                </div>
              </div>
              <div class="flex flex-col gap-2 sm:pl-[60px]">
                {#each publications as pub, idx (idx)}
                  <div class="flex items-center gap-2">
                    <input
                      type="text"
                      value={pub}
                      oninput={(e) =>
                        (publications = updateStringList(
                          publications,
                          idx,
                          (e.currentTarget as HTMLInputElement).value,
                        ))}
                      placeholder="Enter publication details..."
                      class="flex-1 rounded-xl border border-[#C4B5FD] bg-white px-3.5 py-2.5 text-sm font-medium text-[#1E1B4B] placeholder:text-slate-400 focus:border-[#6D4AFF] focus:outline-none"
                    />
                    {#if publications.length > 1}
                      <button
                        type="button"
                        onclick={() => (publications = removeStringListItem(publications, idx))}
                        aria-label="Remove publication"
                        class="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg text-[#5B3DF5] hover:bg-rose-50 hover:text-rose-600"
                      >
                        <Icon name="trash" size={16} />
                      </button>
                    {/if}
                    {#if idx === publications.length - 1}
                      <button
                        type="button"
                        onclick={() => (publications = [...publications, ''])}
                        class="inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-full bg-[#EDE9FE] px-3.5 py-2 text-xs font-extrabold text-[#4C1D95] transition hover:bg-[#DDD6FE]"
                      >
                        <Icon name="plus" size={14} />
                        <span>Add More</span>
                      </button>
                    {/if}
                  </div>
                {/each}
              </div>
            </div>

            <!-- Patents -->
            <div class="flex flex-col gap-3 p-4 sm:p-5">
              <div class="flex items-start gap-3">
                <span class="inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-[#EDE9FE] text-[#1E1B4B]">
                  <Icon name="file-award" size={24} />
                </span>
                <div class="border-l-2 border-[#1E1B4B]/20 pl-3.5">
                  <h3 class="text-base font-extrabold text-[#1E1B4B]">Patents</h3>
                  <p class="text-xs text-slate-600">
                    Provide patent details (e.g., title, application no., status, year, etc.).
                  </p>
                </div>
              </div>
              <div class="flex flex-col gap-2 sm:pl-[60px]">
                {#each patents as pat, idx (idx)}
                  <div class="flex items-center gap-2">
                    <input
                      type="text"
                      value={pat}
                      oninput={(e) =>
                        (patents = updateStringList(
                          patents,
                          idx,
                          (e.currentTarget as HTMLInputElement).value,
                        ))}
                      placeholder="Enter patent details..."
                      class="flex-1 rounded-xl border border-[#C4B5FD] bg-white px-3.5 py-2.5 text-sm font-medium text-[#1E1B4B] placeholder:text-slate-400 focus:border-[#6D4AFF] focus:outline-none"
                    />
                    {#if patents.length > 1}
                      <button
                        type="button"
                        onclick={() => (patents = removeStringListItem(patents, idx))}
                        aria-label="Remove patent"
                        class="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg text-[#5B3DF5] hover:bg-rose-50 hover:text-rose-600"
                      >
                        <Icon name="trash" size={16} />
                      </button>
                    {/if}
                    {#if idx === patents.length - 1}
                      <button
                        type="button"
                        onclick={() => (patents = [...patents, ''])}
                        class="inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-full bg-[#EDE9FE] px-3.5 py-2 text-xs font-extrabold text-[#4C1D95] transition hover:bg-[#DDD6FE]"
                      >
                        <Icon name="plus" size={14} />
                        <span>Add More</span>
                      </button>
                    {/if}
                  </div>
                {/each}
              </div>
            </div>

            <!-- Awards -->
            <div class="flex flex-col gap-3 p-4 sm:p-5">
              <div class="flex items-start gap-3">
                <span class="inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-[#EDE9FE] text-[#1E1B4B]">
                  <Icon name="trophy" size={24} />
                </span>
                <div class="border-l-2 border-[#1E1B4B]/20 pl-3.5">
                  <h3 class="text-base font-extrabold text-[#1E1B4B]">Awards</h3>
                  <p class="text-xs text-slate-600">
                    Provide award details (e.g., name of award, awarding agency, year, etc.).
                  </p>
                </div>
              </div>
              <div class="flex flex-col gap-2 sm:pl-[60px]">
                {#each awards as aw, idx (idx)}
                  <div class="flex items-center gap-2">
                    <input
                      type="text"
                      value={aw}
                      oninput={(e) =>
                        (awards = updateStringList(
                          awards,
                          idx,
                          (e.currentTarget as HTMLInputElement).value,
                        ))}
                      placeholder="Enter award details..."
                      class="flex-1 rounded-xl border border-[#C4B5FD] bg-white px-3.5 py-2.5 text-sm font-medium text-[#1E1B4B] placeholder:text-slate-400 focus:border-[#6D4AFF] focus:outline-none"
                    />
                    {#if awards.length > 1}
                      <button
                        type="button"
                        onclick={() => (awards = removeStringListItem(awards, idx))}
                        aria-label="Remove award"
                        class="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg text-[#5B3DF5] hover:bg-rose-50 hover:text-rose-600"
                      >
                        <Icon name="trash" size={16} />
                      </button>
                    {/if}
                    {#if idx === awards.length - 1}
                      <button
                        type="button"
                        onclick={() => (awards = [...awards, ''])}
                        class="inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-full bg-[#EDE9FE] px-3.5 py-2 text-xs font-extrabold text-[#4C1D95] transition hover:bg-[#DDD6FE]"
                      >
                        <Icon name="plus" size={14} />
                        <span>Add More</span>
                      </button>
                    {/if}
                  </div>
                {/each}
              </div>
            </div>

            <!-- Additional Remarks -->
            <div class="flex flex-col gap-3 p-4 sm:p-5">
              <div class="flex items-center gap-3">
                <span class="inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-[#EDE9FE] text-[#1E1B4B]">
                  <Icon name="file-pen" size={23} />
                </span>
                <label for="f-remarks" class="border-l-2 border-[#1E1B4B]/20 pl-3.5 text-base font-extrabold text-[#1E1B4B]">
                  Additional Remarks
                </label>
              </div>
              <div class="relative sm:pl-[60px]">
                <textarea
                  id="f-remarks"
                  rows={3}
                  maxlength={500}
                  bind:value={additionalRemarks}
                  placeholder="Enter any additional information related to the project..."
                  class="w-full rounded-xl border border-[#C4B5FD] bg-white px-3.5 pt-2.5 pb-7 text-sm font-medium text-[#1E1B4B] placeholder:text-slate-400 focus:border-[#6D4AFF] focus:outline-none"
                ></textarea>
                <span class="pointer-events-none absolute right-2 bottom-2 rounded-md bg-[#EDE9FE] px-2 py-0.5 text-[10px] font-bold text-[#4C1D95]">
                  {additionalRemarks.length} / 500 characters · Max 500 characters
                </span>
              </div>
            </div>
          </div>

        <!-- ================================================================ -->
        <!-- STEP 7: PORTFOLIO (pc7.jpeg)                                      -->
        <!-- ================================================================ -->
        {:else if activeStep === 7}
          <div class="flex flex-col gap-5">
            <!-- Step 1–6 Mandatory Completion Checklist -->
            <div class="flex flex-col gap-4 rounded-2xl border border-[#C4B5FD] bg-white p-5 sm:p-6">
              <div class="flex flex-wrap items-center justify-between gap-2">
                <div class="flex items-center gap-2.5">
                  <span class="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#EDE9FE] text-[#5B3DF5]">
                    <Icon name="clipboard-list" size={20} />
                  </span>
                  <div>
                    <h3 class="text-base font-extrabold text-[#1E1B4B]">
                      Mandatory Steps Checklist (Steps 1–6)
                    </h3>
                    <p class="text-xs text-slate-600">
                      All steps are validated before generating your project portfolio.
                    </p>
                  </div>
                </div>
                <span
                  class="rounded-full px-3 py-1 text-xs font-extrabold {allStepValidationFailures.length === 0
                    ? 'border border-emerald-200 bg-emerald-50 text-emerald-700'
                    : 'border border-amber-200 bg-amber-50 text-amber-800'}"
                >
                  {6 - allStepValidationFailures.length} / 6 steps ready
                </span>
              </div>

              <div class="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                {#each STEPS.slice(0, 6) as st (st.step)}
                  {@const errs = getStepErrors(st.step)}
                  {@const done = errs.length === 0}
                  <button
                    type="button"
                    onclick={() => selectStep(st.step)}
                    class="flex cursor-pointer items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 text-left text-xs transition {done
                      ? 'border-emerald-200 bg-emerald-50/70 text-emerald-900 hover:border-emerald-300'
                      : hasAttemptedFinalSubmit
                        ? 'border-rose-300 bg-rose-50/80 text-rose-900 hover:border-rose-400'
                        : 'border-[#E8EAF6] bg-[#FAF9FF] text-[#1E1B4B] hover:border-[#C4B5FD]'}"
                  >
                    <div class="flex min-w-0 items-center gap-2">
                      <Icon
                        name={done ? 'check-circle' : 'alert-circle'}
                        size={16}
                        class={done
                          ? 'shrink-0 text-emerald-600'
                          : hasAttemptedFinalSubmit
                            ? 'shrink-0 text-rose-600'
                            : 'shrink-0 text-amber-600'}
                      />
                      <div class="min-w-0">
                        <strong class="block truncate font-extrabold">
                          Step {st.index}: {st.navTitle}
                        </strong>
                        <span class="block truncate text-[11px] opacity-80">
                          {done ? 'Complete' : `${errs.length} required ${errs.length === 1 ? 'item' : 'items'} missing`}
                        </span>
                      </div>
                    </div>
                    <Icon name="chevron-right" size={14} class="shrink-0 opacity-60" />
                  </button>
                {/each}
              </div>
            </div>

            <!-- Card 1: Generate Portfolio -->
            <div class="flex flex-col gap-6 rounded-2xl border border-[#C4B5FD] bg-white p-5 sm:p-7">
              <div class="flex items-start gap-3.5">
                <span class="inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-[#EDE9FE] text-[#5B3DF5]">
                  <Icon name="file-clock" size={26} />
                </span>
                <div class="border-l-2 border-[#1E1B4B]/20 pl-3.5">
                  <h3 class="text-lg font-extrabold text-[#1E1B4B]">Generate Portfolio</h3>
                  <p class="mt-0.5 text-xs text-slate-600 sm:text-sm">
                    Click the button below to validate all steps (Steps 1–6) and create your consolidated project portfolio.
                  </p>
                </div>
              </div>

              <div class="flex justify-center py-2">
                <button
                  type="button"
                  disabled={isGeneratingPortfolio || isSaving}
                  onclick={handleGeneratePortfolio}
                  class="inline-flex min-w-[260px] cursor-pointer items-center justify-center gap-3 rounded-full bg-gradient-to-r from-[#4F46E5] via-[#6D4AFF] to-[#7C3AED] px-8 py-4 text-base font-extrabold text-white shadow-[0_12px_28px_rgba(109,74,255,0.34)] transition hover:brightness-105 disabled:cursor-wait disabled:opacity-70"
                >
                  {#if isGeneratingPortfolio}
                    <Spinner size="sm" />
                    <span>Generating Portfolio...</span>
                  {:else}
                    <Icon name="file-down" size={22} />
                    <span>Generate Portfolio</span>
                  {/if}
                </button>
              </div>
            </div>

            <!-- Card 2: Generated Portfolio -->
            {#if savedShortId && (portfolioGeneratedAt || !isDraft)}
              <div class="flex flex-col gap-5 rounded-2xl border border-[#C4B5FD] bg-white p-5 sm:p-7">
                <div class="flex items-start gap-3.5">
                  <span class="inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-[#EDE9FE] text-[#5B3DF5]">
                    <Icon name="link" size={24} />
                  </span>
                  <div class="border-l-2 border-[#1E1B4B]/20 pl-3.5">
                    <h3 class="text-lg font-extrabold text-[#1E1B4B]">Generated Portfolio</h3>
                    <p class="mt-0.5 text-xs text-slate-600 sm:text-sm">
                      Your project portfolio has been generated successfully.
                    </p>
                  </div>
                </div>

                <!-- Shareable URL Bar -->
                <div class="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#DDD6FE] bg-[#EDE9FE]/75 px-4 py-3.5">
                  <div class="flex min-w-0 flex-1 items-center gap-2.5">
                    <Icon name="link" size={18} class="shrink-0 text-[#5B3DF5]" />
                    <a
                      href={`/portfolio/${savedShortId}`}
                      class="truncate text-sm font-extrabold text-[#4F46E5] no-underline hover:underline sm:text-base"
                    >
                      {generatedPortfolioUrl}
                    </a>
                  </div>
                  <button
                    type="button"
                    onclick={copyPortfolioUrl}
                    title="Copy portfolio link"
                    aria-label="Copy portfolio link"
                    class="inline-flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-xl bg-white text-[#1E1B4B] shadow-2xs transition hover:bg-[#5B3DF5] hover:text-white"
                  >
                    <Icon name="copy" size={17} />
                  </button>
                </div>

                <!-- Bottom 2-Column Info Row -->
                <div class="grid grid-cols-1 gap-4 pt-1 sm:grid-cols-2 sm:divide-x sm:divide-[#DDD6FE]">
                  <div class="flex items-center gap-3 text-xs font-semibold text-[#1E1B4B]">
                    <Icon name="check-circle" size={24} class="shrink-0 text-emerald-600" />
                    <span>
                      The portfolio link has been saved in your profile under
                      <a href="/projects" class="font-extrabold text-[#5B3DF5] hover:underline">“My Projects”</a>.
                    </span>
                  </div>
                  <div class="flex items-center gap-3 text-xs font-semibold text-[#1E1B4B] sm:pl-5">
                    <button
                      type="button"
                      onclick={sharePortfolioUrl}
                      class="inline-flex cursor-pointer items-center gap-3 text-left transition hover:text-[#5B3DF5]"
                    >
                      <Icon name="share-2" size={22} class="shrink-0 text-[#5B3DF5]" />
                      <span>You can copy and share this link with others.</span>
                    </button>
                  </div>
                </div>
              </div>
            {/if}
          </div>
        {/if}

        <!-- Unified Stepper Save & Navigation Footer -->
        <div class="mt-6 flex flex-col gap-3 border-t border-[#EDE9FE] pt-5">
          {#if highlightSaveInstruction && currentStepHasUnsavedChanges}
            <div
              role="status"
              class="flex items-center justify-center gap-2 rounded-xl border border-amber-300 bg-amber-50 px-4 py-2.5 text-xs font-bold text-amber-900 shadow-2xs"
            >
              <Icon name="info" size={16} class="shrink-0 text-amber-600" />
              <span>
                Please click the <strong class="underline">Save</strong> button below to save your changes before moving to the next step.
              </span>
            </div>
          {/if}

          <div class="flex flex-wrap items-center justify-between gap-3">
            <!-- Left: Save Actions (Steps 1–6) -->
            <div class="flex flex-wrap items-center gap-2.5">
              {#if activeStep !== 7}
                <button
                  bind:this={saveButtonEl}
                  type="button"
                  disabled={isSaving}
                  onclick={() => persistProject({ publish: false, advanceAfterSave: false })}
                  class="inline-flex min-w-[136px] cursor-pointer items-center justify-center gap-2 rounded-full border-2 px-5 py-2.5 text-sm font-extrabold shadow-2xs transition disabled:opacity-60 {highlightSaveInstruction && currentStepHasUnsavedChanges
                    ? 'border-amber-500 bg-amber-50 text-amber-950 ring-4 ring-amber-400/60 hover:bg-amber-100'
                    : 'border-[#5B3DF5] bg-white text-[#1E1B4B] hover:bg-[#F5F3FF]'}"
                >
                  {#if isSaving}
                    <Spinner size="sm" />
                  {:else}
                    <Icon
                      name="save"
                      size={17}
                      class={highlightSaveInstruction && currentStepHasUnsavedChanges
                        ? 'text-amber-600'
                        : 'text-[#5B3DF5]'}
                    />
                  {/if}
                  <span>Save</span>
                </button>
                <button
                  type="button"
                  disabled={isSaving}
                  onclick={() => persistProject({ publish: true, navigateToDisplay: true })}
                  class="inline-flex min-w-[172px] cursor-pointer items-center justify-center gap-2 rounded-full bg-gradient-to-r from-[#5B3DF5] via-[#6D4AFF] to-[#7C3AED] px-6 py-2.5 text-sm font-extrabold text-white shadow-[0_8px_20px_rgba(109,74,255,0.28)] transition hover:brightness-105 disabled:opacity-60"
                >
                  <Icon name="eye" size={17} />
                  <span>Save &amp; Display</span>
                </button>
              {/if}
            </div>

            <!-- Right: Navigation Buttons (Previous + Next always on far right) -->
            <div class="ml-auto flex flex-wrap items-center justify-end gap-2">
              {#if activeStepMeta.index > 1}
                {@const prev = STEPS[activeStepMeta.index - 2]!}
                <button
                  type="button"
                  onclick={() => selectStep(prev.step)}
                  class="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[#E2E5F5] bg-[#FAF9FF] px-3.5 py-2.5 text-xs font-bold text-[#1E1B4B] transition hover:border-[#6D4AFF] hover:text-[#6D4AFF]"
                >
                  <Icon name="arrow-left" size={14} />
                  <span>Previous: {prev.shortLabel}</span>
                </button>
              {/if}

              {#if activeStepMeta.index < STEPS.length}
                {@const next = STEPS[activeStepMeta.index]!}
                <button
                  type="button"
                  onclick={() => selectStep(next.step)}
                  class="inline-flex min-w-[136px] cursor-pointer items-center justify-center gap-2 rounded-full border-2 border-[#5B3DF5] bg-white px-5 py-2.5 text-sm font-extrabold text-[#1E1B4B] shadow-2xs transition hover:bg-[#F5F3FF]"
                >
                  <span>Next: {next.shortLabel}</span>
                  <Icon name="arrow-right" size={16} class="text-[#5B3DF5]" />
                </button>
              {/if}
            </div>
          </div>
        </div>
      </div>

      <!-- Subtle Dashboard Violet Wave Footer Accent (replaces blue wave in pc1–pc7) -->
      <div
        class="h-3 w-full bg-gradient-to-r from-[#4338CA] via-[#6D4AFF] to-[#A855F7]"
        aria-hidden="true"
      ></div>
    </section>
  {/if}
</div>

{#if unsavedDialogTargetStep !== null && unsavedDialogTargetMeta}
  <div
    class="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
    role="dialog"
    aria-modal="true"
    aria-labelledby="unsaved-step-dialog-title"
    aria-describedby="unsaved-step-dialog-desc"
  >
    <div
      class="flex w-full max-w-md flex-col overflow-hidden rounded-2xl border border-[#DDD6FE] bg-white shadow-2xl"
    >
      <div class="flex items-start justify-between gap-3 border-b border-[#EDE9FE] bg-[#FAF9FF] px-5 py-4">
        <div class="flex items-center gap-3">
          <span
            class="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-amber-700"
          >
            <Icon name="alert-circle" size={20} />
          </span>
          <div>
            <h3 id="unsaved-step-dialog-title" class="text-base font-extrabold text-[#1E1B4B]">
              Do you want to save your data?
            </h3>
            <p class="text-xs font-semibold text-slate-500">
              Unsaved changes on {activeStepMeta.shortLabel}
            </p>
          </div>
        </div>
        <button
          type="button"
          onclick={handleUnsavedDismissOnly}
          aria-label="Close dialog"
          class="inline-flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-slate-200 text-slate-500 transition hover:bg-slate-100 hover:text-slate-800"
        >
          <Icon name="x" size={16} />
        </button>
      </div>

      <div id="unsaved-step-dialog-desc" class="flex flex-col gap-3 px-5 py-4 text-sm text-slate-700">
        <p class="leading-relaxed">
          You have made changes in <strong class="text-[#1E1B4B]">{activeStepMeta.ribbonTitle}</strong> that have not been saved yet.
        </p>
        <div
          class="flex items-start gap-2.5 rounded-xl border border-[#C4B5FD] bg-[#F5F3FF] px-3.5 py-3 text-xs font-bold text-[#1E1B4B]"
        >
          <Icon name="save" size={16} class="mt-0.5 shrink-0 text-[#5B3DF5]" />
          <span>
            To save your data, stay on this step and click the <span class="text-[#5B3DF5] underline">Save</span> button before moving to the next step.
          </span>
        </div>
        <p class="text-xs text-slate-500">
          Click <strong class="text-[#1E1B4B]">Cancel</strong> to proceed to
          <strong class="text-[#1E1B4B]">{unsavedDialogTargetMeta.shortLabel}</strong> without saving.
        </p>
      </div>

      <div class="flex flex-wrap items-center justify-end gap-2.5 border-t border-[#EDE9FE] bg-[#FAF9FF] px-5 py-3.5">
        <button
          type="button"
          onclick={handleUnsavedCancelAndProceed}
          class="inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-bold text-slate-700 transition hover:border-slate-400 hover:bg-slate-50"
        >
          <span>Cancel</span>
        </button>
        <button
          type="button"
          onclick={handleUnsavedStayToSave}
          class="inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-[#5B3DF5] via-[#6D4AFF] to-[#7C3AED] px-4 py-2 text-xs font-extrabold text-white shadow-xs transition hover:brightness-105"
        >
          <Icon name="save" size={14} />
          <span>Yes, Go to Save Button</span>
        </button>
      </div>
    </div>
  </div>
{/if}
