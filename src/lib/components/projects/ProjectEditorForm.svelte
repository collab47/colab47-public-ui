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
    type ProjectDeclaration,
    type ProjectDesignStandardItem,
    type ProjectEditorOptions,
    type ProjectSectionData,
    type ProjectSectionMediaItem,
    type ProjectSponsorItem,
    type ProjectTeamMemberEntry,
    type ProjectWorkbenchStatus,
    type UpdateProjectPayload,
  } from '$lib/api/projects.api';
  import { dashboardApi } from '$lib/api/dashboard.api';
  import { uploadsApi } from '$lib/api/uploads.api';
  import { FULL_PROJECT_DECLARATION, TRL_LEVEL_OPTIONS } from '$lib/data/project-declaration';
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
  import FixedSectionMediaSlots from './FixedSectionMediaSlots.svelte';
  import ProjectDeclarationBox from './ProjectDeclarationBox.svelte';
  import ProjectDevelopmentGuideline from './ProjectDevelopmentGuideline.svelte';
  import ProjectStepperIllustration from './ProjectStepperIllustration.svelte';
  import SupervisorVerificationCard from './SupervisorVerificationCard.svelte';

  interface Props {
    mode: 'create' | 'edit';
    projectId?: string;
  }

  let { mode, projectId }: Props = $props();

  type StepNumber = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8;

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

  const FALLBACK_DECLARATION: ProjectDeclaration = FULL_PROJECT_DECLARATION;
  const TRL_OPTIONS = TRL_LEVEL_OPTIONS;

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
      subtitle: 'Add your project team, invite members, and search for collaborators.',
      icon: 'users',
    },
    {
      step: 3,
      index: 3,
      title: 'Design',
      navTitle: 'Design',
      shortLabel: 'Step 3: Design',
      ribbonTitle: 'Step 3: Design',
      subtitle: 'Document project need, preliminary design, and detailed design with standards and BOM.',
      icon: 'cog',
    },
    {
      step: 4,
      index: 4,
      title: 'Manufacturing',
      navTitle: 'Manufacturing',
      shortLabel: 'Step 4: Manufacturing',
      ribbonTitle: 'Step 4: Manufacturing',
      subtitle: 'Provide details of the manufacturing, fabrication, or production of the project.',
      icon: 'factory',
    },
    {
      step: 5,
      index: 5,
      title: 'Assembly and Testing',
      navTitle: 'Assembly & Testing',
      shortLabel: 'Step 5: Assembly & Testing',
      ribbonTitle: 'Step 5: Assembly and Testing',
      subtitle: 'Document system assembly, integration, calibration, and test validation.',
      icon: 'wrench-screwdriver',
    },
    {
      step: 6,
      index: 6,
      title: 'Prototype Showcase',
      navTitle: 'Prototype Showcase',
      shortLabel: 'Step 6: Prototype Showcase',
      ribbonTitle: 'Step 6: Prototype Showcase',
      subtitle: 'Provide evidence of the functional prototypes.',
      icon: 'rocket',
    },
    {
      step: 7,
      index: 7,
      title: 'IP and Technology Readiness Level',
      navTitle: 'IP and TRL',
      shortLabel: 'Step 7: IP and TRL',
      ribbonTitle: 'Step 7: IP and Technology Readiness Level',
      subtitle: 'Provide publications, patents, awards, and the Technology Readiness Level (TRL 1–9).',
      icon: 'trophy',
    },
    {
      step: 8,
      index: 8,
      title: 'Portfolio',
      navTitle: 'Portfolio',
      shortLabel: 'Step 8: Portfolio',
      ribbonTitle: 'Step 8: Portfolio',
      subtitle: 'Generate a consolidated project portfolio from the information provided in Steps 1–7.',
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
  let currentDeclaration = $state<ProjectDeclaration>(FALLBACK_DECLARATION);

  // Project Development Guideline intro screen (first screen in create mode; toggleable anytime)
  let guidelineOverride = $state<boolean | null>(null);
  const showGuidelineScreen = $derived(guidelineOverride ?? mode === 'create');

  // Active Step (1..8)
  let activeStep = $state<StepNumber>(1);
  const activeStepMeta = $derived(STEPS.find((s) => s.step === activeStep) ?? STEPS[0]!);
  const progressPercent = $derived(Math.round((activeStepMeta.index / STEPS.length) * 100));

  // Persisted project ID & shortId
  let savedProjectId = $state<string | null>(null);
  let savedShortId = $state<string | null>(null);
  let portfolioGeneratedAt = $state<string | null>(null);
  let portfolioVisibility = $state<'public' | 'private'>('public');
  let isDraft = $state(true);
  let lastSavedAt = $state<string | null>(null);
  let sentInviteEmails = $state<string[]>([]);
  let showTrlGuide = $state(false);
  let coverSharedToFeed = $state(false);
  let isSharingCover = $state(false);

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
    8: '',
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
  let coverUploadProgress = $state(0);
  let coverInputEl = $state<HTMLInputElement | null>(null);
  let declarationAccepted = $state(false);
  let declarationVersion = $state<string>(FALLBACK_DECLARATION.version);
  let previouslyAcceptedDeclarationVersion = $state<string | null>(null);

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

  // ==================== STEP 3: PROJECT DETAIL ====================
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

  // ==================== STEP 5: ASSEMBLY AND TESTING ====================
  let testingAssemblyMedia = $state<ProjectSectionMediaItem[]>([]);
  let testingAssemblyDescription = $state('');

  // ==================== STEP 6: PROTOTYPE SHOWCASE ====================
  let prototypeShowcaseMedia = $state<ProjectSectionMediaItem[]>([]);
  let prototypeShowcaseDescription = $state('');

  // ==================== STEP 7: IP AND TRL ====================
  let publications = $state<string[]>(['']);
  let patents = $state<string[]>(['']);
  let awards = $state<string[]>(['']);
  let trl = $state<number | null>(null);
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

  const declarationError = $derived.by(() => {
    if (!hasAttemptedFinalSubmit) return null;
    if (!declarationAccepted) {
      return 'Scroll to the bottom of the declaration and check "I/We agree" before submitting.';
    }
    if (declarationVersion !== currentDeclaration.version) {
      return `Please agree to the current declaration version (v${currentDeclaration.version}).`;
    }
    return null;
  });

  function getStepErrors(step: StepNumber): string[] {
    if (step === 1) {
      const errs: string[] = [];
      if (!title.trim()) errs.push('Project Title is mandatory (item 1).');
      if (!problemStatement.trim()) errs.push('Problem description is mandatory (item 2).');
      if (selectedDomains.length === 0) errs.push('Select at least one Domain (item 5).');
      if (!declarationAccepted || declarationVersion !== currentDeclaration.version) {
        errs.push(`Read and agree to the current Declaration v${currentDeclaration.version} (item 9).`);
      }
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
        errs.push('Provide Detail Design description or upload media (item 3).');
      }
      return errs;
    }

    if (step === 4) {
      if (!manufacturingDescription.trim() && manufacturingMedia.length === 0) {
        return ['Provide Manufacturing description or upload media.'];
      }
      return [];
    }

    if (step === 5) {
      if (!testingAssemblyDescription.trim() && testingAssemblyMedia.length === 0) {
        return ['Provide Assembly and Testing description or upload media.'];
      }
      return [];
    }

    if (step === 6) {
      if (!prototypeShowcaseDescription.trim() && prototypeShowcaseMedia.length === 0) {
        return ['Provide Prototype Showcase evidence (photo/video or description).'];
      }
      return [];
    }

    if (step === 7) {
      const hasAnyIpOrTrl =
        trl !== null ||
        publications.some((v) => v.trim().length > 0) ||
        patents.some((v) => v.trim().length > 0) ||
        awards.some((v) => v.trim().length > 0) ||
        additionalRemarks.trim().length > 0;
      if (!hasAnyIpOrTrl) {
        return [
          'Select a Technology Readiness Level (TRL) or provide at least one entry in Publications, Patents, Awards, or Remarks.',
        ];
      }
      return [];
    }

    return [];
  }

  const allStepValidationFailures = $derived.by<StepValidationFailure[]>(() => {
    const mandatorySteps: StepNumber[] = [1, 2, 3, 4, 5, 6, 7];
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
    if (step === 8) return Boolean(savedShortId && (portfolioGeneratedAt || !isDraft));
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

  function populateFromProject(project: ApiProject, activeDecl: ProjectDeclaration): void {
    loadedProject = project;
    savedProjectId = project.id;
    savedShortId = project.shortId;
    portfolioGeneratedAt = project.portfolioGeneratedAt ?? null;
    portfolioVisibility = project.visibility === 'private' ? 'private' : 'public';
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

    const cover =
      project.media.find((m) => m.kind === 'image' && m.isCover) ??
      project.media.find((m) => m.kind === 'image');
    if (cover) {
      coverPhotoUrl = cover.url;
      coverPhotoName = cover.title;
      coverPhotoMime = cover.mimeType ?? '';
      coverPhotoSize = cover.fileSizeBytes ?? undefined;
      coverPhotoSavedId = cover.id;
    }

    const savedVer = project.declarationVersion ?? null;
    previouslyAcceptedDeclarationVersion = savedVer;
    const matchesCurrentVersion = !savedVer || savedVer === activeDecl.version;
    declarationAccepted = Boolean(
      (project.confidentialityWarningAcknowledged || Boolean(project.declarationAcceptedAt)) &&
        matchesCurrentVersion,
    );
    declarationVersion = matchesCurrentVersion ? activeDecl.version : savedVer ?? '';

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

    // Backward compatible hydration: prefer testingAssembly, fall back to legacy prototypeTesting
    const testingSource = sd.testingAssembly ?? sd.prototypeTesting;
    testingAssemblyMedia = [...(testingSource?.media ?? [])];
    testingAssemblyDescription = testingSource?.description ?? '';

    prototypeShowcaseMedia = [...(sd.prototypeShowcasing?.media ?? [])];
    prototypeShowcaseDescription = sd.prototypeShowcasing?.description ?? '';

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
    trl = project.trl ?? sd.additionalInfo?.trl ?? null;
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
          declarationVersion,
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
          testingAssemblyMedia,
          testingAssemblyDescription,
        });
      case 6:
        return JSON.stringify({
          prototypeShowcaseMedia,
          prototypeShowcaseDescription,
        });
      case 7:
        return JSON.stringify({
          publications,
          patents,
          awards,
          trl,
          additionalRemarks,
        });
      case 8:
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
      7: getStepSnapshot(7),
      8: '',
    };
    snapshotsInitialized = true;
  }

  const currentStepHasUnsavedChanges = $derived(
    snapshotsInitialized &&
      activeStep !== 8 &&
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

      let activeDecl = opts?.currentDeclaration ?? null;
      if (!activeDecl) {
        activeDecl = await projectsApi.getCurrentDeclaration().catch(() => null);
      }
      currentDeclaration = activeDecl ?? FALLBACK_DECLARATION;
      declarationVersion = currentDeclaration.version;

      if (existing) {
        if (!existing.canEdit) {
          loadError = 'Only the project creator can edit this project.';
          return;
        }
        populateFromProject(existing, currentDeclaration);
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

    const mime = (file.type || '').toLowerCase();
    const isImage = mime.startsWith('image/') || /\.(jpe?g|png|webp)$/i.test(file.name);
    if (!isImage || mime.startsWith('video/')) {
      formError = 'Cover photo must be a JPG, PNG, or WebP image.';
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      formError = 'Cover photo must be 5 MB or less.';
      return;
    }

    formError = '';
    isUploadingCover = true;
    coverUploadProgress = 0;
    try {
      const uploaded = await uploadsApi.uploadFileWithProgress(file, 'projects', {
        expectedKind: 'image',
        onProgress: (pct) => {
          coverUploadProgress = pct;
        },
      });
      coverPhotoUrl = uploaded.url;
      coverPhotoName = uploaded.originalName || 'Cover Photo';
      coverPhotoMime = uploaded.contentType;
      coverPhotoSize = uploaded.sizeBytes;
      coverPhotoSavedId = undefined;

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
      coverUploadProgress = 0;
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

  async function shareMediaItemToFeed(
    item: { kind: 'image' | 'video'; url: string; caption?: string },
    sectionLabel: string,
  ): Promise<boolean> {
    let targetProjectId = savedProjectId;
    if (!targetProjectId && title.trim()) {
      const savedDraft = await persistProject({ publish: false, advanceAfterSave: false });
      targetProjectId = savedDraft?.id ?? null;
    }
    const projectLabel = title.trim() || 'my project';
    const captionLine = item.caption?.trim() ? `${item.caption.trim()} — ` : '';
    const body = `${captionLine}${sectionLabel} update from "${projectLabel}".`;

    try {
      await dashboardApi.createPost({
        postType: 'project_showcase',
        attachedProjectId: targetProjectId ?? undefined,
        body,
        // Keywords and domains stay in the background; never attach visible hashtags to project feed posts
        tags: [],
        media: [
          {
            kind: item.kind,
            url: item.url,
            title: item.caption?.trim() || `${projectLabel} · ${sectionLabel}`,
            isCover: item.kind === 'image',
          },
        ],
      });
      pushToast({
        tone: 'success',
        title: 'Shared to your feed!',
        message: `Your ${item.kind === 'image' ? 'picture' : 'video'} from ${sectionLabel} is now live on your Collab47 feed.`,
      });
      return true;
    } catch (err) {
      pushToast({
        tone: 'error',
        title: 'Could not share to feed',
        message: formatApiError(err, 'Save a draft with a Project Title first, then try sharing again.'),
      });
      return false;
    }
  }

  async function handleShareCoverToFeed(): Promise<void> {
    if (!coverPhotoUrl || isSharingCover) return;
    isSharingCover = true;
    try {
      const ok = await shareMediaItemToFeed(
        { kind: 'image', url: coverPhotoUrl, caption: coverPhotoName || title.trim() },
        'Cover Photo',
      );
      if (ok) coverSharedToFeed = true;
    } finally {
      isSharingCover = false;
    }
  }

  function handleDeclarationChange(nextAccepted: boolean, version: string): void {
    declarationAccepted = nextAccepted;
    declarationVersion = version;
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
    const testingBlock = {
      media: testingAssemblyMedia,
      description: testingAssemblyDescription.trim(),
    };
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
      testingAssembly: testingBlock,
      prototypeTesting: testingBlock,
      prototypeShowcasing: {
        media: prototypeShowcaseMedia,
        description: prototypeShowcaseDescription.trim(),
      },
      additionalInfo: {
        publications: publications.map((v) => v.trim()).filter(Boolean),
        patents: patents.map((v) => v.trim()).filter(Boolean),
        awards: awards.map((v) => v.trim()).filter(Boolean),
        trl,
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
      visibility: portfolioVisibility,
      projectFormat: 'advanced',
      isDraft: targetIsDraft,
      confidentialityWarningAcknowledged: declarationAccepted,
      declarationAccepted,
      declarationVersion: declarationAccepted ? declarationVersion || currentDeclaration.version : undefined,
      trl: trl ?? undefined,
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
      visibility: portfolioVisibility,
      projectFormat: 'advanced',
      isDraft: targetIsDraft,
      confidentialityWarningAcknowledged: declarationAccepted,
      declarationAccepted,
      declarationVersion: declarationAccepted ? declarationVersion || currentDeclaration.version : null,
      trl: trl ?? null,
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
        formError = `All steps (Steps 1–7) are required before publishing. Please complete: ${missingSteps}.`;
        pushToast({
          tone: 'error',
          title: 'Incomplete mandatory steps',
          message: `Please complete ${missingSteps} before generating or displaying your portfolio.`,
        });
        window.scrollTo({ top: 0, behavior: 'smooth' });
        return null;
      }
    } else if (!title.trim()) {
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
          message: 'Enter a Project Title in Step 1 whenever you are ready to save a draft. All steps are validated on Step 8.',
        });
        return null;
      }
      formError = 'Enter a Project Title in Step 1 to save a draft, or navigate freely across Steps 1–8.';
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
      if (saved.declarationVersion) {
        previouslyAcceptedDeclarationVersion = saved.declarationVersion;
      }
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

{#if !isBootstrapping && !loadError && showGuidelineScreen}
  <ProjectDevelopmentGuideline
    {dashboardHref}
    isEditMode={mode === 'edit'}
    onContinue={() => {
      guidelineOverride = false;
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }}
  />
{:else}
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

      <div class="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onclick={() => {
            guidelineOverride = true;
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
          class="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[#E2E5F5] bg-white px-3 py-2 text-xs font-bold text-[#1E1B4B] shadow-2xs transition hover:border-[#6D4AFF] hover:text-[#6D4AFF]"
        >
          <Icon name="compass" size={14} class="text-[#5B3DF5]" />
          <span>Guidelines</span>
        </button>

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
    </div>

    {#if isBootstrapping}
      <div class="flex min-h-[45vh] flex-col items-center justify-center gap-3 rounded-2xl border border-[#E8EAF6] bg-white p-10">
        <Spinner size="lg" />
        <p class="text-sm font-semibold text-slate-600">Loading project submission workflow...</p>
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
      <!-- 8-Step Stepper Navigation Bar -->
      <nav
        aria-label="Project creation steps 1 to 8"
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

        <div class="grid grid-cols-2 gap-1.5 sm:grid-cols-4 lg:grid-cols-8">
          {#each STEPS as st (st.step)}
            {@const isActive = activeStep === st.step}
            {@const isCompleted = isStepComplete(st.step)}
            {@const hasStepError =
              hasAttemptedFinalSubmit && st.step !== 8 && !isCompleted}
            <button
              type="button"
              onclick={() => selectStep(st.step)}
              class="flex cursor-pointer items-center gap-1.5 rounded-xl border px-2 py-2 text-left text-[11px] font-bold transition {isActive
                ? 'border-[#6D4AFF] bg-gradient-to-r from-[#6366F1] via-[#6D4AFF] to-[#7C3AED] text-white shadow-xs'
                : hasStepError
                  ? 'border-rose-300 bg-rose-50 text-rose-700 hover:border-rose-400'
                  : isCompleted
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-700 hover:border-emerald-300'
                    : 'border-[#E8EAF6] bg-[#FAF9FF] text-[#1E1B4B] hover:border-[#C4B5FD] hover:bg-[#F5F3FF]'}"
            >
              <Icon
                name={hasStepError ? 'alert-circle' : isCompleted ? 'check-circle' : st.icon}
                size={13}
                class="shrink-0"
              />
              <span class="min-w-0 leading-tight">
                <span class="block text-[9px] font-extrabold opacity-80">Step {st.index}</span>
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

      <!-- Main Section Card -->
      <section
        class="relative overflow-hidden rounded-3xl border border-[#DDD6FE] bg-white shadow-[0_12px_36px_rgba(91,61,245,0.08)]"
      >
        <!-- Top Brand & Illustration Header -->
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

          <!-- Angled Violet Ribbon Banner -->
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
          <!-- STEP 1: PROJECT IDENTITY (Vertical Stacked Layout)               -->
          <!-- ================================================================ -->
          {#if activeStep === 1}
            <div class="flex flex-col divide-y divide-[#EDE9FE] rounded-2xl border border-[#C4B5FD] bg-white">
              <!-- 1. Project Title -->
              <div class="flex flex-col gap-2.5 p-4 sm:p-6">
                <div class="flex flex-col gap-1">
                  <div class="flex flex-wrap items-center gap-2.5">
                    <span class="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#5B3DF5] text-xs font-extrabold text-white shadow-2xs">
                      1
                    </span>
                    <span class="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#EDE9FE] text-[#5B3DF5]">
                      <Icon name="file-text" size={15} />
                    </span>
                    <label for="p-title" class="text-sm font-extrabold text-[#1E1B4B] sm:text-base">
                      Project Title
                    </label>
                    <span class="rounded-full border border-rose-400 bg-rose-50 px-2.5 py-0.5 text-[11px] font-bold text-rose-600">
                      Mandatory
                    </span>
                  </div>
                  <p class="text-xs text-slate-600">
                    Provide a clear and concise title for your project.
                  </p>
                </div>
                <div class="relative w-full">
                  <input
                    id="p-title"
                    type="text"
                    maxlength={100}
                    bind:value={title}
                    placeholder="Enter project title"
                    class="w-full rounded-xl border border-[#C4B5FD] bg-white px-3.5 py-2.5 pr-16 text-sm font-medium text-[#1E1B4B] placeholder:text-slate-400 focus:border-[#6D4AFF] focus:ring-2 focus:ring-[#6D4AFF]/20 focus:outline-none"
                  />
                  <span class="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 rounded-md bg-[#EDE9FE] px-2 py-0.5 text-[11px] font-bold text-[#4C1D95]">
                    {title.length}/100
                  </span>
                </div>
              </div>

              <!-- 2. Problem -->
              <div class="flex flex-col gap-2.5 p-4 sm:p-6">
                <div class="flex flex-col gap-1">
                  <div class="flex flex-wrap items-center gap-2.5">
                    <span class="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#5B3DF5] text-xs font-extrabold text-white shadow-2xs">
                      2
                    </span>
                    <span class="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#EDE9FE] text-[#5B3DF5]">
                      <Icon name="target" size={15} />
                    </span>
                    <label for="p-problem" class="text-sm font-extrabold text-[#1E1B4B] sm:text-base">
                      Problem
                    </label>
                    <span class="rounded-full border border-rose-400 bg-rose-50 px-2.5 py-0.5 text-[11px] font-bold text-rose-600">
                      Mandatory
                    </span>
                  </div>
                  <p class="text-xs text-slate-600">
                    Which problem does the project address?
                  </p>
                </div>
                <div class="relative w-full">
                  <textarea
                    id="p-problem"
                    rows={3}
                    maxlength={200}
                    bind:value={problemStatement}
                    placeholder="Describe the problem (key challenge or need)"
                    class="w-full resize-none rounded-xl border border-[#C4B5FD] bg-white px-3.5 pt-2.5 pb-7 text-sm font-medium text-[#1E1B4B] placeholder:text-slate-400 focus:border-[#6D4AFF] focus:ring-2 focus:ring-[#6D4AFF]/20 focus:outline-none"
                  ></textarea>
                  <span class="pointer-events-none absolute right-2.5 bottom-2 rounded-md bg-[#EDE9FE] px-2 py-0.5 text-[11px] font-bold text-[#4C1D95]">
                    {problemStatement.length}/200
                  </span>
                </div>
              </div>

              <!-- 3. Solution -->
              <div class="flex flex-col gap-2.5 p-4 sm:p-6">
                <div class="flex flex-col gap-1">
                  <div class="flex flex-wrap items-center gap-2.5">
                    <span class="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#5B3DF5] text-xs font-extrabold text-white shadow-2xs">
                      3
                    </span>
                    <span class="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#EDE9FE] text-[#5B3DF5]">
                      <Icon name="lightbulb" size={15} />
                    </span>
                    <label for="p-solution" class="text-sm font-extrabold text-[#1E1B4B] sm:text-base">
                      Solution
                    </label>
                    <span class="rounded-full border border-[#A78BFA] bg-[#F5F3FF] px-2.5 py-0.5 text-[11px] font-bold text-[#5B3DF5]">
                      Optional
                    </span>
                  </div>
                  <p class="text-xs text-slate-600">
                    What is the proposed solution?
                  </p>
                </div>
                <div class="relative w-full">
                  <textarea
                    id="p-solution"
                    rows={3}
                    maxlength={200}
                    bind:value={solution}
                    placeholder="Describe the solution"
                    class="w-full resize-none rounded-xl border border-[#C4B5FD] bg-white px-3.5 pt-2.5 pb-7 text-sm font-medium text-[#1E1B4B] placeholder:text-slate-400 focus:border-[#6D4AFF] focus:ring-2 focus:ring-[#6D4AFF]/20 focus:outline-none"
                  ></textarea>
                  <span class="pointer-events-none absolute right-2.5 bottom-2 rounded-md bg-[#EDE9FE] px-2 py-0.5 text-[11px] font-bold text-[#4C1D95]">
                    {solution.length}/200
                  </span>
                </div>
                <div class="flex items-center gap-2 rounded-xl border border-amber-200 bg-[#FEF3C7]/85 px-3.5 py-2 text-xs font-semibold text-[#1E1B4B]">
                  <Icon name="info" size={15} class="shrink-0 text-amber-700" />
                  <span>Recommended for completeness. Please provide the solution before the final portfolio is created.</span>
                </div>
              </div>

              <!-- 4. Keywords -->
              <div class="flex flex-col gap-2.5 p-4 sm:p-6">
                <div class="flex flex-col gap-1">
                  <div class="flex flex-wrap items-center gap-2.5">
                    <span class="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#5B3DF5] text-xs font-extrabold text-white shadow-2xs">
                      4
                    </span>
                    <span class="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#EDE9FE] text-[#5B3DF5]">
                      <Icon name="tag" size={15} />
                    </span>
                    <label for="p-keywords" class="text-sm font-extrabold text-[#1E1B4B] sm:text-base">
                      Keywords
                    </label>
                    <span class="rounded-full border border-[#A78BFA] bg-[#F5F3FF] px-2.5 py-0.5 text-[11px] font-bold text-[#5B3DF5]">
                      Optional / Recommended
                    </span>
                  </div>
                  <p class="text-xs text-slate-600">
                    Add up to 5 keywords for background search and discovery. Keywords stay in the background (no hashtags appear on feeds), and published projects are visible to all investors by default.
                  </p>
                </div>
                <div class="flex w-full flex-col gap-2">
                  <div class="flex gap-2">
                    <input
                      id="p-keywords"
                      type="text"
                      bind:value={keywordDraft}
                      disabled={keywords.length >= 5}
                      placeholder="Enter keywords (up to 5) — press Enter"
                      onkeydown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          addKeyword();
                        }
                      }}
                      class="flex-1 rounded-xl border border-[#C4B5FD] bg-white px-3.5 py-2.5 text-sm font-medium text-[#1E1B4B] placeholder:text-slate-400 focus:border-[#6D4AFF] focus:ring-2 focus:ring-[#6D4AFF]/20 focus:outline-none disabled:bg-slate-50"
                    />
                    <button
                      type="button"
                      disabled={keywords.length >= 5 || !keywordDraft.trim()}
                      onclick={addKeyword}
                      class="cursor-pointer rounded-xl bg-[#5B3DF5] px-4 py-2.5 text-xs font-bold text-white transition hover:bg-[#4F46E5] disabled:cursor-not-allowed disabled:opacity-45"
                    >
                      Add
                    </button>
                  </div>
                  <div class="flex flex-wrap items-center justify-between gap-2">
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
                          e.g., Heat Exchanger, CAD, Solar Dryer, Drone Chassis
                        </span>
                      {/if}
                    </div>
                    <span class="rounded-md bg-[#EDE9FE] px-2 py-0.5 text-[11px] font-bold text-[#4C1D95]">
                      {keywords.length}/5
                    </span>
                  </div>
                </div>
              </div>

              <!-- 5. Domain -->
              <div class="flex flex-col gap-2.5 p-4 sm:p-6">
                <div class="flex flex-col gap-1">
                  <div class="flex flex-wrap items-center gap-2.5">
                    <span class="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#5B3DF5] text-xs font-extrabold text-white shadow-2xs">
                      5
                    </span>
                    <span class="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#EDE9FE] text-[#5B3DF5]">
                      <Icon name="layers" size={15} />
                    </span>
                    <span class="text-sm font-extrabold text-[#1E1B4B] sm:text-base">Domain</span>
                    <span class="rounded-full border border-rose-400 bg-rose-50 px-2.5 py-0.5 text-[11px] font-bold text-rose-600">
                      Mandatory
                    </span>
                  </div>
                  <p class="text-xs text-slate-600">
                    Select one or more domains from the list (e.g., Mechanical, Thermal &amp; Fluid, Materials, Mechatronics &amp; Robotics, etc.).
                  </p>
                </div>
                <div class="relative flex w-full flex-col gap-2">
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
              <div class="flex flex-col gap-2.5 p-4 sm:p-6">
                <div class="flex flex-col gap-1">
                  <div class="flex flex-wrap items-center gap-2.5">
                    <span class="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#5B3DF5] text-xs font-extrabold text-white shadow-2xs">
                      6
                    </span>
                    <span class="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#EDE9FE] text-[#5B3DF5]">
                      <Icon name="handshake" size={15} />
                    </span>
                    <span class="text-sm font-extrabold text-[#1E1B4B] sm:text-base">Project Sponsor</span>
                    <span class="rounded-full border border-[#A78BFA] bg-[#F5F3FF] px-2.5 py-0.5 text-[11px] font-bold text-[#5B3DF5]">
                      Optional
                    </span>
                  </div>
                  <p class="text-xs text-slate-600">
                    Mention the name(s) of project sponsor(s) and the type of support.
                  </p>
                </div>
                <div class="flex w-full flex-col gap-2.5">
                  {#each sponsors as sponsor (sponsor.id)}
                    <div class="flex flex-wrap items-center gap-2.5">
                      <input
                        type="text"
                        bind:value={sponsor.name}
                        placeholder="Enter sponsor name"
                        class="min-w-[200px] flex-1 rounded-xl border border-[#C4B5FD] bg-white px-3.5 py-2.5 text-sm font-medium text-[#1E1B4B] placeholder:text-slate-400 focus:border-[#6D4AFF] focus:ring-2 focus:ring-[#6D4AFF]/20 focus:outline-none"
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
              <div class="flex flex-col gap-2.5 p-4 sm:p-6">
                <div class="flex flex-col gap-1">
                  <div class="flex flex-wrap items-center gap-2.5">
                    <span class="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#5B3DF5] text-xs font-extrabold text-white shadow-2xs">
                      7
                    </span>
                    <span class="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#EDE9FE] text-[#5B3DF5]">
                      <Icon name="compass" size={15} />
                    </span>
                    <span class="text-sm font-extrabold text-[#1E1B4B] sm:text-base">Project Status</span>
                    <span class="rounded-full border border-rose-400 bg-rose-50 px-2.5 py-0.5 text-[11px] font-bold text-rose-600">
                      Mandatory
                    </span>
                  </div>
                  <p class="text-xs text-slate-600">
                    Select the current stage of the project (only one).
                  </p>
                </div>
                <div class="flex w-full flex-wrap items-center gap-4 rounded-xl border border-[#C4B5FD] bg-[#FAF9FF]/60 px-4 py-3 sm:gap-8">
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

              <!-- 8. Cover Photo (Vertical Stacked + Optional / Recommended to right of caption + Max 5 MB) -->
              <div class="flex flex-col gap-2.5 p-4 sm:p-6">
                <div class="flex flex-col gap-1">
                  <div class="flex flex-wrap items-center gap-2.5">
                    <span class="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#5B3DF5] text-xs font-extrabold text-white shadow-2xs">
                      8
                    </span>
                    <span class="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#EDE9FE] text-[#5B3DF5]">
                      <Icon name="image" size={15} />
                    </span>
                    <span class="text-sm font-extrabold text-[#1E1B4B] sm:text-base">Cover Photo</span>
                    <span class="rounded-full border border-[#A78BFA] bg-[#F5F3FF] px-2.5 py-0.5 text-[11px] font-bold text-[#5B3DF5]">
                      Optional / Recommended
                    </span>
                  </div>
                  <p class="text-xs text-slate-600">
                    Upload a representative cover photo of your project (e.g., prototype, setup, concept, team, or application). Supported formats: JPG, PNG, WebP (Max 5 MB).
                  </p>
                </div>
                <div class="w-full">
                  <input
                    bind:this={coverInputEl}
                    type="file"
                    accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp"
                    class="hidden"
                    onchange={handleCoverUpload}
                  />
                  {#if coverPhotoUrl}
                    <div class="flex flex-col gap-3 rounded-xl border border-[#C4B5FD] bg-[#FAF9FF] p-3 sm:flex-row sm:items-center">
                      <img
                        src={coverPhotoUrl}
                        alt="Project cover preview"
                        class="h-28 w-full rounded-lg object-cover shadow-2xs sm:h-24 sm:w-40"
                      />
                      <div class="min-w-0 flex-1">
                        <p class="truncate text-xs font-extrabold text-[#1E1B4B]">
                          {coverPhotoName || 'Project Cover Photo'}
                        </p>
                        <p class="mt-0.5 text-[11px] font-semibold text-emerald-700">
                          Cover photo uploaded
                        </p>
                        <div class="mt-2.5 flex flex-wrap gap-2">
                          <button
                            type="button"
                            onclick={() => coverInputEl?.click()}
                            class="cursor-pointer rounded-lg border border-[#C4B5FD] bg-white px-3 py-1 text-[11px] font-bold text-[#5B3DF5] hover:bg-[#F5F3FF]"
                          >
                            Replace Photo
                          </button>
                          <button
                            type="button"
                            onclick={removeCoverPhoto}
                            class="cursor-pointer rounded-lg border border-rose-200 bg-rose-50 px-3 py-1 text-[11px] font-bold text-rose-600 hover:bg-rose-100"
                          >
                            Remove
                          </button>
                          {#if coverSharedToFeed}
                            <span class="inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[11px] font-bold text-emerald-700">
                              <Icon name="check-circle" size={12} />
                              <span>Shared to My Feed</span>
                            </span>
                          {:else}
                            <button
                              type="button"
                              disabled={isSharingCover}
                              onclick={() => void handleShareCoverToFeed()}
                              class="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-[#C4B5FD] bg-[#F5F3FF] px-3 py-1 text-[11px] font-bold text-[#5B3DF5] hover:bg-[#EDE9FE] disabled:opacity-60"
                            >
                              <Icon name="send" size={11} />
                              <span>{isSharingCover ? 'Sharing...' : 'Share to my feed'}</span>
                            </button>
                          {/if}
                        </div>
                      </div>
                    </div>
                  {:else}
                    <button
                      type="button"
                      disabled={isUploadingCover}
                      onclick={() => coverInputEl?.click()}
                      class="flex w-full cursor-pointer flex-col items-center justify-center gap-1.5 rounded-xl border-2 border-dashed border-[#A78BFA] bg-[#F5F3FF]/65 px-4 py-6 text-center transition hover:border-[#6D4AFF] hover:bg-[#EDE9FE]/70 disabled:cursor-wait"
                    >
                      {#if isUploadingCover}
                        <Spinner size="sm" />
                        <span class="text-xs font-bold text-[#5B3DF5]">
                          Uploading cover photo... {coverUploadProgress}%
                        </span>
                        <div class="mt-1 h-1.5 w-48 overflow-hidden rounded-full bg-[#DDD6FE]">
                          <div
                            class="h-full rounded-full bg-[#5B3DF5] transition-all"
                            style="width: {coverUploadProgress}%;"
                          ></div>
                        </div>
                      {:else}
                        <Icon name="cloud-upload" size={24} class="text-[#1E1B4B]" />
                        <span class="text-sm font-extrabold text-[#1E1B4B]">Upload Cover Photo</span>
                        <span class="text-[11px] font-semibold text-slate-600">
                          JPG, PNG, WebP · Max 5 MB
                        </span>
                      {/if}
                    </button>
                  {/if}
                </div>
              </div>

              <!-- 9. Declaration (Scroll-to-Agree Component) -->
              <div class="flex flex-col gap-3 p-4 sm:p-6">
                <div class="flex flex-col gap-1">
                  <div class="flex flex-wrap items-center gap-2.5">
                    <span class="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#5B3DF5] text-xs font-extrabold text-white shadow-2xs">
                      9
                    </span>
                    <span class="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#EDE9FE] text-[#5B3DF5]">
                      <Icon name="shield-check" size={15} />
                    </span>
                    <span class="text-sm font-extrabold text-[#1E1B4B] sm:text-base">Declaration</span>
                    <span class="rounded-full border border-rose-400 bg-rose-50 px-2.5 py-0.5 text-[11px] font-bold text-rose-600">
                      Mandatory
                    </span>
                  </div>
                  <p class="text-xs text-slate-600">
                    Read the complete declaration below and scroll to the bottom to enable agreement.
                  </p>
                </div>

                <ProjectDeclarationBox
                  declaration={currentDeclaration}
                  accepted={declarationAccepted}
                  previouslyAcceptedVersion={previouslyAcceptedDeclarationVersion}
                  error={declarationError}
                  onAcceptedChange={handleDeclarationChange}
                />

                <div class="flex items-center gap-2.5 rounded-xl border border-amber-200 bg-[#FEF3C7]/90 px-4 py-2.5 text-xs font-bold text-[#1E1B4B]">
                  <Icon name="info" size={16} class="shrink-0 text-[#1E1B4B]" />
                  <span>
                    You can navigate freely across all steps (Steps 1–8). All steps (Steps 1–7) and the declaration will be validated together on Step 8 before generating your project portfolio.
                  </span>
                </div>
              </div>
            </div>

          <!-- ================================================================ -->
          <!-- STEP 2: PROJECT TEAM (Vertical Stacked Layout)                   -->
          <!-- ================================================================ -->
          {:else if activeStep === 2}
            <div class="flex flex-col divide-y divide-[#EDE9FE] rounded-2xl border border-[#C4B5FD] bg-white">
              <!-- 1. Project Team -->
              <div class="flex flex-col gap-3 p-4 sm:p-6">
                <div class="flex flex-col gap-1">
                  <div class="flex flex-wrap items-center gap-2.5">
                    <span class="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#5B3DF5] text-xs font-extrabold text-white">
                      1
                    </span>
                    <span class="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#EDE9FE] text-[#5B3DF5]">
                      <Icon name="users" size={15} />
                    </span>
                    <h3 class="text-sm font-extrabold text-[#1E1B4B] sm:text-base">Project Team</h3>
                    <span class="rounded-full border border-[#A78BFA] bg-[#F5F3FF] px-2.5 py-0.5 text-[11px] font-bold text-[#5B3DF5]">
                      Optional
                    </span>
                  </div>
                  <p class="text-xs text-slate-600">Add team members working on this project.</p>
                </div>

                <!-- Team Table -->
                <div class="overflow-hidden rounded-xl border border-[#DDD6FE]">
                  <div class="grid grid-cols-12 gap-2 bg-[#EDE9FE] px-4 py-2.5 text-xs font-extrabold text-[#1E1B4B]">
                    <div class="col-span-5 sm:col-span-4">Name</div>
                    <div class="col-span-6 sm:col-span-5">Affiliation</div>
                    <div class="hidden sm:col-span-2 sm:block">Email (Optional)</div>
                    <div class="col-span-1"></div>
                  </div>

                  <!-- Lead User Row -->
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
              <div class="flex flex-col gap-3 p-4 sm:p-6">
                <div class="flex flex-col gap-1">
                  <div class="flex flex-wrap items-center gap-2.5">
                    <span class="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#5B3DF5] text-xs font-extrabold text-white">
                      2
                    </span>
                    <span class="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#EDE9FE] text-[#5B3DF5]">
                      <Icon name="user-plus" size={15} />
                    </span>
                    <h3 class="text-sm font-extrabold text-[#1E1B4B] sm:text-base">Collaborator Search</h3>
                    <span class="rounded-full border border-rose-400 bg-rose-50 px-2.5 py-0.5 text-[11px] font-bold text-rose-600">
                      Mandatory
                    </span>
                  </div>
                  <p class="text-xs text-slate-600">Are you looking for collaborators for this project?</p>
                </div>

                <!-- Yes / No Pill Toggle -->
                <div>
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
                      <div class="flex flex-col gap-4 rounded-xl border border-[#DDD6FE] bg-[#F5F3FF]/65 p-4">
                        <div class="flex items-center justify-between">
                          <span class="text-xs font-extrabold text-[#4C1D95]">
                            Collaborator Requirement #{idx + 1}
                          </span>
                          {#if collaboratorRequirements.length > 1}
                            <button
                              type="button"
                              onclick={() => removeCollaboratorRequirement(req.id)}
                              class="cursor-pointer text-[11px] font-bold text-rose-600 hover:underline"
                            >
                              Remove Role #{idx + 1}
                            </button>
                          {/if}
                        </div>

                        <!-- Collaborator Domain(s) -->
                        <div class="relative flex flex-col gap-1.5">
                          <span class="text-xs font-extrabold text-[#1E1B4B]">Collaborator Domain(s)</span>
                          <button
                            type="button"
                            onclick={() =>
                              (openCollabDomainId = openCollabDomainId === req.id ? null : req.id)}
                            class="flex w-full cursor-pointer items-center justify-between rounded-xl border border-[#C4B5FD] bg-white px-3.5 py-2.5 text-left text-xs font-semibold text-[#1E1B4B]"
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
                        <div class="relative flex flex-col gap-1.5">
                          <span class="text-xs font-extrabold text-[#1E1B4B]">Skill(s)</span>
                          <button
                            type="button"
                            onclick={() =>
                              (openCollabSkillId = openCollabSkillId === req.id ? null : req.id)}
                            class="flex w-full cursor-pointer items-center justify-between rounded-xl border border-[#C4B5FD] bg-white px-3.5 py-2.5 text-left text-xs font-semibold text-[#1E1B4B]"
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
          <!-- STEP 3: PROJECT DETAIL (Fixed Vertical Media Slots)              -->
          <!-- ================================================================ -->
          {:else if activeStep === 3}
            <div class="flex flex-col gap-5">
              <!-- 1. Project Need (1 Image + 1 Video) -->
              <div class="flex flex-col gap-4 rounded-2xl border border-[#C4B5FD] bg-white p-4 sm:p-6">
                <div class="flex flex-col gap-1">
                  <div class="flex flex-wrap items-center gap-2.5">
                    <span class="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#5B3DF5] text-xs font-extrabold text-white">
                      1
                    </span>
                    <span class="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#EDE9FE] text-[#5B3DF5]">
                      <Icon name="target" size={15} />
                    </span>
                    <h3 class="text-sm font-extrabold text-[#1E1B4B] sm:text-base">Project Need</h3>
                    <span class="rounded-full border border-rose-400 bg-rose-50 px-2.5 py-0.5 text-[11px] font-bold text-rose-600">
                      Mandatory
                    </span>
                  </div>
                  <p class="text-xs text-slate-600">
                    Write the need or justification of the project and upload supporting media (1 picture, 1 video).
                  </p>
                </div>

                <FixedSectionMediaSlots
                  sectionLabel="Project Need"
                  imageSlots={1}
                  videoSlots={1}
                  items={projectNeedMedia}
                  onChange={(next) => (projectNeedMedia = next)}
                  onShareToFeed={shareMediaItemToFeed}
                />

                <div class="flex flex-col gap-1.5 border-t border-[#EDE9FE] pt-4">
                  <label for="c-need-desc" class="text-sm font-extrabold text-[#1E1B4B]">
                    Brief Description
                  </label>
                  <p class="text-xs text-slate-600">
                    Explain the real-world gap, engineering motivation, or need addressed by this project.
                  </p>
                  <div class="relative w-full">
                    <textarea
                      id="c-need-desc"
                      rows={3}
                      maxlength={500}
                      bind:value={projectNeedDescription}
                      placeholder="Enter a brief description of the project need..."
                      class="w-full rounded-xl border border-[#C4B5FD] bg-white px-3.5 pt-2.5 pb-7 text-sm font-medium text-[#1E1B4B] placeholder:text-slate-400 focus:border-[#6D4AFF] focus:ring-2 focus:ring-[#6D4AFF]/20 focus:outline-none"
                    ></textarea>
                    <span class="pointer-events-none absolute right-2.5 bottom-2 rounded-md bg-[#EDE9FE] px-2 py-0.5 text-[11px] font-bold text-[#4C1D95]">
                      {projectNeedDescription.length}/500
                    </span>
                  </div>
                </div>
              </div>

              <!-- 2. Preliminary Design (1 Image + 1 Video) -->
              <div class="flex flex-col gap-4 rounded-2xl border border-[#C4B5FD] bg-white p-4 sm:p-6">
                <div class="flex flex-col gap-1">
                  <div class="flex flex-wrap items-center gap-2.5">
                    <span class="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#5B3DF5] text-xs font-extrabold text-white">
                      2
                    </span>
                    <span class="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#EDE9FE] text-[#5B3DF5]">
                      <Icon name="monitor-box" size={15} />
                    </span>
                    <h3 class="text-sm font-extrabold text-[#1E1B4B] sm:text-base">Preliminary Design</h3>
                    <span class="rounded-full border border-rose-400 bg-rose-50 px-2.5 py-0.5 text-[11px] font-bold text-rose-600">
                      Mandatory
                    </span>
                  </div>
                  <p class="text-xs text-slate-600">
                    Provide the preliminary / conceptual design, initial experimentation, or initial modeling (1 picture, 1 video).
                  </p>
                </div>

                <FixedSectionMediaSlots
                  sectionLabel="Preliminary Design"
                  imageSlots={1}
                  videoSlots={1}
                  items={preliminaryDesignMedia}
                  onChange={(next) => (preliminaryDesignMedia = next)}
                  onShareToFeed={shareMediaItemToFeed}
                />

                <div class="flex flex-col gap-1.5 border-t border-[#EDE9FE] pt-4">
                  <label for="c-prelim-desc" class="text-sm font-extrabold text-[#1E1B4B]">
                    Brief Description
                  </label>
                  <p class="text-xs text-slate-600">
                    Summarize the conceptual architecture, sketches, trade-offs, or early simulations.
                  </p>
                  <div class="relative w-full">
                    <textarea
                      id="c-prelim-desc"
                      rows={3}
                      maxlength={500}
                      bind:value={preliminaryDesignDescription}
                      placeholder="Enter a brief description of the preliminary design..."
                      class="w-full rounded-xl border border-[#C4B5FD] bg-white px-3.5 pt-2.5 pb-7 text-sm font-medium text-[#1E1B4B] placeholder:text-slate-400 focus:border-[#6D4AFF] focus:ring-2 focus:ring-[#6D4AFF]/20 focus:outline-none"
                    ></textarea>
                    <span class="pointer-events-none absolute right-2.5 bottom-2 rounded-md bg-[#EDE9FE] px-2 py-0.5 text-[11px] font-bold text-[#4C1D95]">
                      {preliminaryDesignDescription.length}/500
                    </span>
                  </div>
                </div>
              </div>

              <!-- 3. Detail Design (Central Project Development Section: 2 Images + 2 Videos) -->
              <div class="flex flex-col gap-5 rounded-2xl border-2 border-[#6D4AFF] bg-gradient-to-b from-[#FAF9FF] to-white p-4 shadow-[0_8px_24px_rgba(91,61,245,0.10)] sm:p-6">
                <div class="flex flex-col gap-1">
                  <div class="flex flex-wrap items-center gap-2.5">
                    <span class="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#5B3DF5] text-xs font-extrabold text-white">
                      3
                    </span>
                    <span class="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#EDE9FE] text-[#5B3DF5]">
                      <Icon name="cog" size={15} />
                    </span>
                    <h3 class="text-sm font-extrabold text-[#1E1B4B] sm:text-base">Detail Design</h3>
                    <span class="rounded-full border border-rose-400 bg-rose-50 px-2.5 py-0.5 text-[11px] font-bold text-rose-600">
                      Mandatory
                    </span>
                    <span class="rounded-full bg-[#5B3DF5] px-2.5 py-0.5 text-[11px] font-extrabold text-white">
                      Core Development Section
                    </span>
                  </div>
                  <p class="text-xs text-slate-600">
                    Provide detailed engineering drawings, CAD/EDA models, detailed experiments, standards/codes, and BOM (2 pictures, 2 videos).
                  </p>
                </div>

                <FixedSectionMediaSlots
                  sectionLabel="Detail Design"
                  imageSlots={2}
                  videoSlots={2}
                  items={detailedDesignMedia}
                  onChange={(next) => (detailedDesignMedia = next)}
                  onShareToFeed={shareMediaItemToFeed}
                />

                <!-- Design Standard / Code -->
                <div class="flex flex-col gap-3 border-t border-[#DDD6FE] pt-4">
                  <div class="flex flex-col gap-1">
                    <div class="flex flex-wrap items-center gap-2">
                      <h4 class="text-sm font-extrabold text-[#1E1B4B]">Design Standard / Code</h4>
                      <span class="rounded-full border border-[#A78BFA] bg-[#F5F3FF] px-2.5 py-0.5 text-[11px] font-bold text-[#5B3DF5]">
                        Optional
                      </span>
                    </div>
                    <p class="text-xs text-slate-600">
                      Write the design standard or code you may have used, if any.
                    </p>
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
                <div class="flex flex-col gap-3 border-t border-[#DDD6FE] pt-4">
                  <div class="flex flex-col gap-1">
                    <div class="flex flex-wrap items-center gap-2">
                      <h4 class="text-sm font-extrabold text-[#1E1B4B]">Bill of Materials (BOM)</h4>
                      <span class="rounded-full border border-[#A78BFA] bg-[#F5F3FF] px-2.5 py-0.5 text-[11px] font-bold text-[#5B3DF5]">
                        Optional
                      </span>
                    </div>
                    <p class="text-xs text-slate-600">
                      List the materials, equipment, or components used in the project.
                    </p>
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
                <div class="flex flex-col gap-1.5 border-t border-[#DDD6FE] pt-4">
                  <label for="c-detailed-desc" class="text-sm font-extrabold text-[#1E1B4B]">
                    Detailed Description
                  </label>
                  <p class="text-xs text-slate-600">
                    Provide full technical details of the design, calculations, modeling, and experiments.
                  </p>
                  <div class="relative w-full">
                    <textarea
                      id="c-detailed-desc"
                      rows={5}
                      value={detailedDesignDescription}
                      oninput={handleDetailedDescriptionInput}
                      placeholder="Enter a detailed description of the design, experiments, modeling, and other relevant details..."
                      class="w-full rounded-xl border border-[#C4B5FD] bg-white px-3.5 pt-2.5 pb-7 text-sm font-medium text-[#1E1B4B] placeholder:text-slate-400 focus:border-[#6D4AFF] focus:ring-2 focus:ring-[#6D4AFF]/20 focus:outline-none"
                    ></textarea>
                    <span class="pointer-events-none absolute right-2.5 bottom-2 rounded-md bg-[#EDE9FE] px-2 py-0.5 text-[11px] font-bold text-[#4C1D95]">
                      {detailedDesignWordCount}/1000 words
                    </span>
                  </div>
                </div>
              </div>
            </div>

          <!-- ================================================================ -->
          <!-- STEP 4: MANUFACTURING (Central Project Development Section)      -->
          <!-- ================================================================ -->
          {:else if activeStep === 4}
            <div class="flex flex-col gap-5 rounded-2xl border-2 border-[#6D4AFF] bg-gradient-to-b from-[#FAF9FF] to-white p-4 shadow-[0_8px_24px_rgba(91,61,245,0.10)] sm:p-6">
              <div class="flex flex-col gap-1">
                <div class="flex flex-wrap items-center gap-2.5">
                  <span class="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#5B3DF5] text-xs font-extrabold text-white">
                    1
                  </span>
                  <span class="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#EDE9FE] text-[#5B3DF5]">
                    <Icon name="factory" size={15} />
                  </span>
                  <h3 class="text-sm font-extrabold text-[#1E1B4B] sm:text-base">Manufacturing Detail</h3>
                  <span class="rounded-full border border-rose-400 bg-rose-50 px-2.5 py-0.5 text-[11px] font-bold text-rose-600">
                    Mandatory
                  </span>
                  <span class="rounded-full bg-[#5B3DF5] px-2.5 py-0.5 text-[11px] font-extrabold text-white">
                    Core Development Section
                  </span>
                </div>
                <p class="text-xs text-slate-600">
                  Share the manufacturing process, fabrication process, machining steps, or production drawings (2 pictures, 2 videos).
                </p>
              </div>

              <FixedSectionMediaSlots
                sectionLabel="Manufacturing"
                imageSlots={2}
                videoSlots={2}
                items={manufacturingMedia}
                onChange={(next) => (manufacturingMedia = next)}
                onShareToFeed={shareMediaItemToFeed}
              />

              <div class="flex flex-col gap-1.5 border-t border-[#DDD6FE] pt-4">
                <label for="d-mfg-desc" class="text-sm font-extrabold text-[#1E1B4B]">
                  Brief Description
                </label>
                <p class="text-xs text-slate-600">
                  Describe fabrication methods, tolerances, materials processing, or equipment used.
                </p>
                <div class="relative w-full">
                  <textarea
                    id="d-mfg-desc"
                    rows={4}
                    maxlength={500}
                    bind:value={manufacturingDescription}
                    placeholder="Enter a brief description of the manufacturing or fabrication details..."
                    class="w-full rounded-xl border border-[#C4B5FD] bg-white px-3.5 pt-3 pb-8 text-sm font-medium text-[#1E1B4B] placeholder:text-slate-400 focus:border-[#6D4AFF] focus:ring-2 focus:ring-[#6D4AFF]/20 focus:outline-none"
                  ></textarea>
                  <span class="pointer-events-none absolute right-2.5 bottom-2.5 rounded-md bg-[#EDE9FE] px-2 py-0.5 text-[11px] font-bold text-[#4C1D95]">
                    {manufacturingDescription.length}/500
                  </span>
                </div>
              </div>
            </div>

          <!-- ================================================================ -->
          <!-- STEP 5: ASSEMBLY AND TESTING (1 Image + 1 Video)                 -->
          <!-- ================================================================ -->
          {:else if activeStep === 5}
            <div class="flex flex-col gap-5 rounded-2xl border border-[#C4B5FD] bg-white p-4 sm:p-6">
              <div class="flex flex-col gap-1">
                <div class="flex flex-wrap items-center gap-2.5">
                  <span class="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#5B3DF5] text-xs font-extrabold text-white">
                    1
                  </span>
                  <span class="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#EDE9FE] text-[#5B3DF5]">
                    <Icon name="wrench-screwdriver" size={15} />
                  </span>
                  <h3 class="text-sm font-extrabold text-[#1E1B4B] sm:text-base">
                    Assembly and Testing
                  </h3>
                  <span class="rounded-full border border-rose-400 bg-rose-50 px-2.5 py-0.5 text-[11px] font-bold text-rose-600">
                    Mandatory
                  </span>
                </div>
                <p class="text-xs text-slate-600">
                  Upload pictures or videos showing component integration, bench setup, calibration, and testing (1 picture, 1 video).
                </p>
              </div>

              <FixedSectionMediaSlots
                sectionLabel="Assembly and Testing"
                imageSlots={1}
                videoSlots={1}
                items={testingAssemblyMedia}
                onChange={(next) => (testingAssemblyMedia = next)}
                onShareToFeed={shareMediaItemToFeed}
              />

              <div class="flex flex-col gap-1.5 border-t border-[#EDE9FE] pt-4">
                <label for="e-testing-desc" class="text-sm font-extrabold text-[#1E1B4B]">
                  Brief Description
                </label>
                <p class="text-xs text-slate-600">
                  Describe the assembly workflow, test procedure, measurements, and observations.
                </p>
                <div class="relative w-full">
                  <textarea
                    id="e-testing-desc"
                    rows={4}
                    maxlength={500}
                    bind:value={testingAssemblyDescription}
                    placeholder="Enter a brief description of the assembly and testing process..."
                    class="w-full rounded-xl border border-[#C4B5FD] bg-white px-3.5 pt-3 pb-8 text-sm font-medium text-[#1E1B4B] placeholder:text-slate-400 focus:border-[#6D4AFF] focus:ring-2 focus:ring-[#6D4AFF]/20 focus:outline-none"
                  ></textarea>
                  <span class="pointer-events-none absolute right-2.5 bottom-2.5 rounded-md bg-[#EDE9FE] px-2 py-0.5 text-[11px] font-bold text-[#4C1D95]">
                    {testingAssemblyDescription.length}/500
                  </span>
                </div>
              </div>
            </div>

          <!-- ================================================================ -->
          <!-- STEP 6: PROTOTYPE SHOWCASE (1 Image + 1 Video)                   -->
          <!-- ================================================================ -->
          {:else if activeStep === 6}
            <div class="flex flex-col gap-5 rounded-2xl border border-[#C4B5FD] bg-white p-4 sm:p-6">
              <div class="flex flex-col gap-1">
                <div class="flex flex-wrap items-center gap-2.5">
                  <span class="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#5B3DF5] text-xs font-extrabold text-white">
                    1
                  </span>
                  <span class="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#EDE9FE] text-[#5B3DF5]">
                    <Icon name="rocket" size={15} />
                  </span>
                  <h3 class="text-sm font-extrabold text-[#1E1B4B] sm:text-base">
                    Prototype Showcase
                  </h3>
                  <span class="rounded-full border border-rose-400 bg-rose-50 px-2.5 py-0.5 text-[11px] font-bold text-rose-600">
                    Mandatory
                  </span>
                </div>
                <p class="text-xs text-slate-600">
                  Provide evidence of the functional prototypes. Upload clear visual proof of the working prototype in operation (1 picture, 1 video).
                </p>
              </div>

              <FixedSectionMediaSlots
                sectionLabel="Prototype Showcase"
                imageSlots={1}
                videoSlots={1}
                items={prototypeShowcaseMedia}
                onChange={(next) => (prototypeShowcaseMedia = next)}
                onShareToFeed={shareMediaItemToFeed}
              />

              <div class="flex flex-col gap-1.5 border-t border-[#EDE9FE] pt-4">
                <label for="f-showcase-desc" class="text-sm font-extrabold text-[#1E1B4B]">
                  Functional Prototype Summary
                </label>
                <p class="text-xs text-slate-600">
                  Explain what is demonstrated by the working prototype, achieved performance metrics, and operating conditions.
                </p>
                <div class="relative w-full">
                  <textarea
                    id="f-showcase-desc"
                    rows={4}
                    maxlength={500}
                    bind:value={prototypeShowcaseDescription}
                    placeholder="Describe the working prototype demonstration and key functional outcomes..."
                    class="w-full rounded-xl border border-[#C4B5FD] bg-white px-3.5 pt-3 pb-8 text-sm font-medium text-[#1E1B4B] placeholder:text-slate-400 focus:border-[#6D4AFF] focus:ring-2 focus:ring-[#6D4AFF]/20 focus:outline-none"
                  ></textarea>
                  <span class="pointer-events-none absolute right-2.5 bottom-2.5 rounded-md bg-[#EDE9FE] px-2 py-0.5 text-[11px] font-bold text-[#4C1D95]">
                    {prototypeShowcaseDescription.length}/500
                  </span>
                </div>
              </div>
            </div>

          <!-- ================================================================ -->
          <!-- STEP 7: IP AND TECHNOLOGY READINESS LEVEL (TRL 1–9)              -->
          <!-- ================================================================ -->
          {:else if activeStep === 7}
            <div class="flex flex-col divide-y divide-[#EDE9FE] rounded-2xl border border-[#C4B5FD] bg-white">
              <!-- 1. Publications -->
              <div class="flex flex-col gap-2.5 p-4 sm:p-6">
                <div class="flex flex-col gap-1">
                  <div class="flex flex-wrap items-center gap-2.5">
                    <span class="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#5B3DF5] text-xs font-extrabold text-white">
                      1
                    </span>
                    <span class="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#EDE9FE] text-[#5B3DF5]">
                      <Icon name="file-graduation" size={15} />
                    </span>
                    <h3 class="text-sm font-extrabold text-[#1E1B4B] sm:text-base">Publications</h3>
                    <span class="rounded-full border border-[#A78BFA] bg-[#F5F3FF] px-2.5 py-0.5 text-[11px] font-bold text-[#5B3DF5]">
                      Optional
                    </span>
                  </div>
                  <p class="text-xs text-slate-600">
                    Provide publication details (e.g., title, authors, journal/conference, year, etc.).
                  </p>
                </div>
                <div class="flex w-full flex-col gap-2">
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

              <!-- 2. Patents -->
              <div class="flex flex-col gap-2.5 p-4 sm:p-6">
                <div class="flex flex-col gap-1">
                  <div class="flex flex-wrap items-center gap-2.5">
                    <span class="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#5B3DF5] text-xs font-extrabold text-white">
                      2
                    </span>
                    <span class="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#EDE9FE] text-[#5B3DF5]">
                      <Icon name="file-award" size={15} />
                    </span>
                    <h3 class="text-sm font-extrabold text-[#1E1B4B] sm:text-base">Patents</h3>
                    <span class="rounded-full border border-[#A78BFA] bg-[#F5F3FF] px-2.5 py-0.5 text-[11px] font-bold text-[#5B3DF5]">
                      Optional
                    </span>
                  </div>
                  <p class="text-xs text-slate-600">
                    Provide patent details (e.g., title, application no., status, year, etc.).
                  </p>
                </div>
                <div class="flex w-full flex-col gap-2">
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

              <!-- 3. Awards -->
              <div class="flex flex-col gap-2.5 p-4 sm:p-6">
                <div class="flex flex-col gap-1">
                  <div class="flex flex-wrap items-center gap-2.5">
                    <span class="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#5B3DF5] text-xs font-extrabold text-white">
                      3
                    </span>
                    <span class="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#EDE9FE] text-[#5B3DF5]">
                      <Icon name="trophy" size={15} />
                    </span>
                    <h3 class="text-sm font-extrabold text-[#1E1B4B] sm:text-base">Awards</h3>
                    <span class="rounded-full border border-[#A78BFA] bg-[#F5F3FF] px-2.5 py-0.5 text-[11px] font-bold text-[#5B3DF5]">
                      Optional
                    </span>
                  </div>
                  <p class="text-xs text-slate-600">
                    Provide award details (e.g., name of award, awarding agency, year, etc.).
                  </p>
                </div>
                <div class="flex w-full flex-col gap-2">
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

              <!-- 4. Technology Readiness Level (TRL 1–9) -->
              <div class="flex flex-col gap-2.5 p-4 sm:p-6">
                <div class="flex flex-col gap-1">
                  <div class="flex flex-wrap items-center justify-between gap-2">
                    <div class="flex flex-wrap items-center gap-2.5">
                      <span class="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#5B3DF5] text-xs font-extrabold text-white">
                        4
                      </span>
                      <span class="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#EDE9FE] text-[#5B3DF5]">
                        <Icon name="bar-chart-up" size={15} />
                      </span>
                      <label for="g-trl-select" class="text-sm font-extrabold text-[#1E1B4B] sm:text-base">
                        Technology Readiness Level (TRL)
                      </label>
                      <span class="rounded-full border border-[#A78BFA] bg-[#F5F3FF] px-2.5 py-0.5 text-[11px] font-bold text-[#5B3DF5]">
                        Optional / Recommended
                      </span>
                    </div>
                    <button
                      type="button"
                      onclick={() => (showTrlGuide = !showTrlGuide)}
                      class="inline-flex cursor-pointer items-center gap-1 rounded-full border border-[#C4B5FD] bg-[#F5F3FF] px-3 py-1 text-[11px] font-bold text-[#5B3DF5] hover:bg-[#EDE9FE]"
                    >
                      <Icon name="info" size={13} />
                      <span>{showTrlGuide ? 'Hide TRL 1–9 Guide' : 'View TRL 1–9 Chart'}</span>
                    </button>
                  </div>
                  <p class="text-xs text-slate-600">
                    Select the current maturity stage of your innovation from TRL 1 to TRL 9. Investors and incubators typically focus on projects at <strong>TRL 4–6 and above</strong>.
                  </p>
                </div>
                <div class="flex w-full flex-col gap-3">
                  <select
                    id="g-trl-select"
                    value={trl === null ? '' : String(trl)}
                    onchange={(e) => {
                      const raw = (e.currentTarget as HTMLSelectElement).value;
                      trl = raw ? Number(raw) : null;
                    }}
                    class="w-full cursor-pointer rounded-xl border border-[#C4B5FD] bg-white px-3.5 py-2.5 text-sm font-semibold text-[#1E1B4B] focus:border-[#6D4AFF] focus:ring-2 focus:ring-[#6D4AFF]/20 focus:outline-none"
                  >
                    <option value="">Select Technology Readiness Level (TRL 1 – TRL 9)</option>
                    {#each TRL_OPTIONS as item (item.value)}
                      <option value={String(item.value)}>{item.label}</option>
                    {/each}
                  </select>

                  {#if showTrlGuide}
                    <div class="rounded-2xl border border-[#DDD6FE] bg-[#FAF9FF] p-4">
                      <div class="flex flex-col gap-3">
                        {#each [
                          { phase: 'DEPLOYMENT', color: 'bg-amber-500 text-white', labelColor: 'text-amber-600', levels: TRL_OPTIONS.filter((o) => o.phase === 'DEPLOYMENT').reverse() },
                          { phase: 'DEVELOPMENT', color: 'bg-orange-500 text-white', labelColor: 'text-orange-600', levels: TRL_OPTIONS.filter((o) => o.phase === 'DEVELOPMENT').reverse() },
                          { phase: 'RESEARCH', color: 'bg-[#6D4AFF] text-white', labelColor: 'text-[#6D4AFF]', levels: TRL_OPTIONS.filter((o) => o.phase === 'RESEARCH').reverse() },
                        ] as group (group.phase)}
                          <div class="grid grid-cols-1 gap-2 sm:grid-cols-[120px_1fr] sm:items-center">
                            <span class="text-xs font-extrabold tracking-wider uppercase {group.labelColor}">
                              {group.phase}
                            </span>
                            <div class="flex flex-col gap-1.5">
                              {#each group.levels as lvl (lvl.value)}
                                <button
                                  type="button"
                                  onclick={() => (trl = lvl.value)}
                                  class="flex cursor-pointer items-center gap-2.5 rounded-xl border px-2.5 py-1.5 text-left text-xs transition {trl === lvl.value
                                    ? 'border-[#5B3DF5] bg-[#EDE9FE] font-extrabold text-[#1E1B4B]'
                                    : 'border-slate-200 bg-white font-semibold text-slate-700 hover:border-[#C4B5FD]'}"
                                >
                                  <span class="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-xs font-extrabold {group.color}">
                                    {lvl.value}
                                  </span>
                                  <span class="uppercase">{lvl.shortTitle}</span>
                                </button>
                              {/each}
                            </div>
                          </div>
                        {/each}
                      </div>
                    </div>
                  {/if}
                </div>
              </div>

              <!-- 5. Additional Remarks -->
              <div class="flex flex-col gap-2.5 p-4 sm:p-6">
                <div class="flex flex-col gap-1">
                  <div class="flex flex-wrap items-center gap-2.5">
                    <span class="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#5B3DF5] text-xs font-extrabold text-white">
                      5
                    </span>
                    <span class="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#EDE9FE] text-[#5B3DF5]">
                      <Icon name="file-pen" size={15} />
                    </span>
                    <label for="g-remarks" class="text-sm font-extrabold text-[#1E1B4B] sm:text-base">
                      Additional Remarks
                    </label>
                    <span class="rounded-full border border-[#A78BFA] bg-[#F5F3FF] px-2.5 py-0.5 text-[11px] font-bold text-[#5B3DF5]">
                      Optional
                    </span>
                  </div>
                  <p class="text-xs text-slate-600">
                    Share any additional context, commercialization roadmap, or notes for reviewers and collaborators.
                  </p>
                </div>
                <div class="relative w-full">
                  <textarea
                    id="g-remarks"
                    rows={3}
                    maxlength={500}
                    bind:value={additionalRemarks}
                    placeholder="Enter any additional information related to the project..."
                    class="w-full rounded-xl border border-[#C4B5FD] bg-white px-3.5 pt-2.5 pb-7 text-sm font-medium text-[#1E1B4B] placeholder:text-slate-400 focus:border-[#6D4AFF] focus:ring-2 focus:ring-[#6D4AFF]/20 focus:outline-none"
                  ></textarea>
                  <span class="pointer-events-none absolute right-2.5 bottom-2 rounded-md bg-[#EDE9FE] px-2 py-0.5 text-[11px] font-bold text-[#4C1D95]">
                    {additionalRemarks.length}/500
                  </span>
                </div>
              </div>
            </div>

          <!-- ================================================================ -->
          <!-- STEP 8: PORTFOLIO                                                 -->
          <!-- ================================================================ -->
          {:else if activeStep === 8}
            <div class="flex flex-col gap-5">
              <!-- Steps 1–7 Readiness Checklist -->
              <div class="flex flex-col gap-4 rounded-2xl border border-[#C4B5FD] bg-white p-5 sm:p-6">
                <div class="flex flex-wrap items-center justify-between gap-2">
                  <div class="flex items-center gap-2.5">
                    <span class="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#EDE9FE] text-[#5B3DF5]">
                      <Icon name="clipboard-list" size={20} />
                    </span>
                    <div>
                      <h3 class="text-base font-extrabold text-[#1E1B4B]">
                        Mandatory Steps Checklist (Steps 1–7)
                      </h3>
                      <p class="text-xs text-slate-600">
                        All steps and the project declaration are validated before generating your portfolio.
                      </p>
                    </div>
                  </div>
                  <span
                    class="rounded-full px-3 py-1 text-xs font-extrabold {allStepValidationFailures.length === 0
                      ? 'border border-emerald-200 bg-emerald-50 text-emerald-700'
                      : 'border border-amber-200 bg-amber-50 text-amber-800'}"
                  >
                    {7 - allStepValidationFailures.length} / 7 steps ready
                  </span>
                </div>

                <div class="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
                  {#each STEPS.slice(0, 7) as st (st.step)}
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

              <!-- Card 1: Portfolio Visibility & Generate Portfolio -->
              <div class="flex flex-col gap-5 rounded-2xl border border-[#C4B5FD] bg-white p-5 sm:p-7">
                <div class="flex items-start gap-3.5">
                  <span class="inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-[#EDE9FE] text-[#5B3DF5]">
                    <Icon name="file-clock" size={26} />
                  </span>
                  <div class="border-l-2 border-[#1E1B4B]/20 pl-3.5">
                    <h3 class="text-lg font-extrabold text-[#1E1B4B]">Generate Project Portfolio</h3>
                    <p class="mt-0.5 text-xs text-slate-600 sm:text-sm">
                      Each project generates its own separate portfolio saved to your profile (portfolios from multiple projects stay separate to showcase your full volume of work).
                    </p>
                  </div>
                </div>

                <!-- Public / Private Portfolio Visibility Selector -->
                <div class="flex flex-col gap-2 rounded-2xl border border-[#DDD6FE] bg-[#FAF9FF] p-4">
                  <span class="text-xs font-extrabold text-[#1E1B4B]">Portfolio Visibility</span>
                  <div class="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                    <button
                      type="button"
                      onclick={() => (portfolioVisibility = 'public')}
                      class="flex cursor-pointer items-start gap-2.5 rounded-xl border p-3 text-left transition {portfolioVisibility === 'public'
                        ? 'border-[#5B3DF5] bg-white ring-2 ring-[#5B3DF5]/20'
                        : 'border-slate-200 bg-white/70 hover:border-[#C4B5FD]'}"
                    >
                      <Icon name="globe" size={18} class="mt-0.5 shrink-0 text-[#5B3DF5]" />
                      <div>
                        <strong class="block text-xs font-extrabold text-[#1E1B4B]">Public Portfolio</strong>
                        <span class="text-[11px] text-slate-600">
                          Visible on Collab47 and to all investors, recruiters, and via share link.
                        </span>
                      </div>
                    </button>
                    <button
                      type="button"
                      onclick={() => (portfolioVisibility = 'private')}
                      class="flex cursor-pointer items-start gap-2.5 rounded-xl border p-3 text-left transition {portfolioVisibility === 'private'
                        ? 'border-[#5B3DF5] bg-white ring-2 ring-[#5B3DF5]/20'
                        : 'border-slate-200 bg-white/70 hover:border-[#C4B5FD]'}"
                    >
                      <Icon name="lock" size={18} class="mt-0.5 shrink-0 text-[#5B3DF5]" />
                      <div>
                        <strong class="block text-xs font-extrabold text-[#1E1B4B]">Private Portfolio</strong>
                        <span class="text-[11px] text-slate-600">
                          Saved in your database; visible only to you, accepted team members, and an invited supervisor.
                        </span>
                      </div>
                    </button>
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
              <!-- Left: Save Actions (Steps 1–7) -->
              <div class="flex flex-wrap items-center gap-2.5">
                {#if activeStep !== 8}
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

              <!-- Right: Navigation Buttons -->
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

        <div
          class="h-3 w-full bg-gradient-to-r from-[#4338CA] via-[#6D4AFF] to-[#A855F7]"
          aria-hidden="true"
        ></div>
      </section>
    {/if}
  </div>
{/if}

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
