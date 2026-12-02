<script lang="ts">
  import { onMount } from 'svelte';
  import { goto } from '$app/navigation';
  import { page } from '$app/stores';
  import { ApiError, ensureFreshSession } from '$lib/api/client';
  import { badgesApi, type UserBadgesSummary } from '$lib/api/badges.api';
  import { profileApi } from '$lib/api/profile.api';
  import { uploadsApi } from '$lib/api/uploads.api';
  import { FALLBACK_INDIAN_INSTITUTIONS } from '$lib/data/indian-institutions';
  import { SKILL_CATEGORIES_CATALOG, skillSelectionKey } from '$lib/data/skills-catalog';
  import type {
    AccountType,
    AdditionalInfoItem,
    DobPrivacy,
    EducationItem,
    EmploymentType,
    ExperienceItem,
    ExperienceType,
    FullProfile,
    OccupationCode,
    ProfileVisibility,
    QualificationLevel,
    SkillCategory,
    StemDisciplineCategory,
    YearOfStudy,
  } from '$lib/api/types';
  import {
    authState,
    isAuthenticated,
    loadMyProfile,
    loadProfileOptions,
    profileState,
    pushToast,
    setProfile,
    t,
    updateAuthUser,
  } from '$lib/stores';
  import {
    Alert,
    Avatar,
    Badge,
    BadgesShowcase,
    Button,
    Card,
    Checkbox,
    ChipGroup,
    Footer,
    Icon,
    Input,
    ProgressBar,
    Select,
    Spinner,
    Tabs,
    Textarea,
    type IconName,
  } from '$ui';

  let activeTab = $state('basic');
  let savingSection = $state<string | null>(null);
  let sectionError = $state<string | null>(null);
  let badgesSummary = $state<UserBadgesSummary | null>(null);
  let loadingBadges = $state(false);

  // Unsaved-changes tracking & confirmation dialog state
  let savedBasicSnapshot = $state('');
  let savedExpertiseDomainsSnapshot = $state('');
  let savedSkillsSnapshot = $state('');
  let profileSnapshotsReady = $state(false);
  let unsavedDialogTargetTab = $state<string | null>(null);
  let highlightSaveInstruction = $state(false);

  // Section 1: Basic Info state
  let name = $state('');
  let handle = $state('');
  let headline = $state('');
  let accountTypes = $state<string[]>(['student']);
  const SHOW_OCCUPATION_FIELD = false;

  let occupations = $state<string[]>([]);
  let occupationOther = $state('');
  let college = $state('');
  let branch = $state('');
  let yearOfStudy = $state('');
  let studentId = $state('');
  let city = $state('');
  let dateOfBirth = $state('');
  let dobPrivacy = $state<DobPrivacy>('private');
  let visibility = $state<ProfileVisibility>('public');
  let openToCollaborations = $state(true);
  let avatarUrl = $state('');
  let coverImageUrl = $state('');
  let uploadingAvatar = $state(false);
  let uploadingCover = $state(false);
  let avatarFileEl = $state<HTMLInputElement | null>(null);
  let coverFileEl = $state<HTMLInputElement | null>(null);

  // Section 2: Education state (supports Add + Edit + Searchable Indian University Dropdown)
  let editingEducationId = $state<string | null>(null);
  let eduQualificationLevel = $state<QualificationLevel>('undergraduate');
  let eduInstitution = $state('');
  let eduInstitutionId = $state<string | undefined>(undefined);
  let eduInstitutionQuery = $state('');
  let eduInstitutionDropdownOpen = $state(false);
  let eduDegree = $state('');
  let eduFieldOfStudy = $state('');
  let eduDisciplineCategory = $state('');
  let eduStartYear = $state('');
  let eduEndYear = $state('');
  let eduCurrentlyStudying = $state(false);

  // Section 3: Experience state (supports Add + Edit; no Skills Used, no Description)
  let editingExperienceId = $state<string | null>(null);
  let expType = $state<ExperienceType>('internship');
  let expEmploymentType = $state('');
  let expTitle = $state('');
  let expOrganization = $state('');
  let expLocation = $state('');
  let expStartYear = $state('');
  let expEndYear = $state('');
  let expCurrentlyWorking = $state(false);
  let expUrl = $state('');

  // Section 4: Expertise & 90-Skill Checkbox Matrix
  let selectedDomainIds = $state<string[]>([]);
  let areasOfInterestCsv = $state('');
  let interestsCsv = $state('');
  let selectedSkillKeys = $state<string[]>([]);
  let skillFilterQuery = $state('');

  // Section 5: Additional Information (Awards, Achievements, Publications, Patents, etc.)
  let editingAdditionalInfoId = $state<string | null>(null);
  let addInfoHeading = $state('');
  let addInfoContent = $state('');

  const ADDITIONAL_INFO_PRESETS = [
    'Awards',
    'Achievements',
    'Publications',
    'Patents',
    'Certifications',
    'Grants & Fellowships',
  ] as const;

  const fallbackAccountTypeOptions = [
    { value: 'student', label: 'Student' },
    { value: 'researcher', label: 'Researcher' },
    { value: 'scientist', label: 'Scientist' },
    { value: 'faculty', label: 'Faculty' },
    { value: 'industry', label: 'Industry' },
    { value: 'startup', label: 'Startup' },
    { value: 'government', label: 'Government' },
    { value: 'others', label: 'Others' },
  ];

  const accountTypeOptions = $derived(
    $profileState.options?.roles && $profileState.options.roles.length > 0
      ? $profileState.options.roles
          .filter((r) => r.roleCategory === 'public')
          .map((r) => ({ value: r.roleCode, label: r.roleName }))
      : fallbackAccountTypeOptions,
  );

  const dobPrivacyOptions = [
    { value: 'private', label: 'Private (only me)' },
    { value: 'connections_only', label: 'Connections Only' },
    { value: 'public', label: 'Public' },
  ];

  const visibilityOptions = [
    { value: 'public', label: 'Public Portfolio' },
    { value: 'campus_only', label: 'Campus Only' },
    { value: 'connections_only', label: 'Connections Only' },
    { value: 'private_link', label: 'Private Link' },
    { value: 'private', label: 'Private' },
  ];

  const occupationOptions = $derived(
    ($profileState.options?.occupations ?? []).map((o) => ({ value: o.code, label: o.label })),
  );
  const qualificationOptions = $derived(
    ($profileState.options?.qualificationLevels ?? []).map((q) => ({
      value: q.code,
      label: q.label,
    })),
  );
  const stemCategoryOptions = $derived(
    ($profileState.options?.stemCategories ?? []).map((c) => ({ value: c.code, label: c.label })),
  );

  // Experience Type: includes Self-employed alongside Internship, Work, Project, Research, Volunteer, Leadership
  const experienceTypeOptions = $derived.by(() => {
    const raw = ($profileState.options?.experienceTypes ?? []).map((e) => ({
      value: e.code,
      label: e.label,
    }));
    const defaults = [
      { value: 'work', label: 'Work' },
      { value: 'internship', label: 'Internship' },
      { value: 'project', label: 'Project' },
      { value: 'research', label: 'Research' },
      { value: 'volunteer', label: 'Volunteer' },
      { value: 'leadership', label: 'Leadership' },
      { value: 'self_employed', label: 'Self-employed' },
    ];
    if (raw.length === 0) return defaults;
    if (!raw.some((item) => item.value === 'self_employed')) {
      return [...raw, { value: 'self_employed', label: 'Self-employed' }];
    }
    return raw;
  });

  // Employment Type: strictly ONLY Full-time, Part-time, Other
  const employmentTypeOptions = $derived.by(() => {
    const allowed = new Set(['full_time', 'part_time', 'other']);
    const raw = ($profileState.options?.employmentTypes ?? [])
      .filter((e) => allowed.has(e.code))
      .map((e) => ({ value: e.code, label: e.label }));
    if (raw.length > 0) return raw;
    return [
      { value: 'full_time', label: 'Full-time' },
      { value: 'part_time', label: 'Part-time' },
      { value: 'other', label: 'Other' },
    ];
  });

  const domainOptions = $derived(
    ($profileState.options?.broadDomains ?? []).map((d) => ({ value: d.id, label: d.label })),
  );

  // Merged Indian Universities / Institutes list (PostgreSQL master list + fallback list)
  interface MergedInstitutionOption {
    id?: string;
    name: string;
    city: string | null;
    state: string | null;
  }

  const allInstitutionOptions = $derived.by<MergedInstitutionOption[]>(() => {
    const map = new Map<string, MergedInstitutionOption>();
    for (const inst of $profileState.options?.institutions ?? []) {
      map.set(inst.name.toLowerCase(), {
        id: inst.id,
        name: inst.name,
        city: inst.city,
        state: inst.state,
      });
    }
    for (const fb of FALLBACK_INDIAN_INSTITUTIONS) {
      const key = fb.name.toLowerCase();
      if (!map.has(key)) {
        map.set(key, { name: fb.name, city: fb.city, state: fb.state });
      }
    }
    return Array.from(map.values()).sort((a, b) => a.name.localeCompare(b.name));
  });

  const filteredInstitutions = $derived.by(() => {
    const q = eduInstitutionQuery.trim().toLowerCase();
    if (!q) return allInstitutionOptions.slice(0, 40);
    return allInstitutionOptions
      .filter(
        (inst) =>
          inst.name.toLowerCase().includes(q) ||
          (inst.city && inst.city.toLowerCase().includes(q)) ||
          (inst.state && inst.state.toLowerCase().includes(q)),
      )
      .slice(0, 40);
  });

  const filteredSkillGroups = $derived.by(() => {
    const q = skillFilterQuery.trim().toLowerCase();
    if (!q) return SKILL_CATEGORIES_CATALOG;
    return SKILL_CATEGORIES_CATALOG.map((group) => ({
      ...group,
      skills: group.skills.filter(
        (s) => s.toLowerCase().includes(q) || group.label.toLowerCase().includes(q),
      ),
    })).filter((group) => group.skills.length > 0);
  });

  const tabs = $derived<Array<{ id: string; label: string; icon: IconName }>>([
    { id: 'basic', label: $t.profile.tabBasic, icon: 'user' },
    {
      id: 'education',
      label: $t.profile.tabEducation,
      icon: 'graduation-cap',
    },
    {
      id: 'experience',
      label: $t.profile.tabExperience,
      icon: 'briefcase',
    },
    {
      id: 'expertise',
      label: $t.profile.tabExpertise,
      icon: 'sparkles',
    },
    {
      id: 'additional',
      label: 'Additional Info',
      icon: 'plus',
    },
    {
      id: 'badges',
      label: 'Badges',
      icon: 'award',
    },
  ]);

  const PUBLIC_ROLE_CODES = new Set<string>([
    'student',
    'researcher',
    'scientist',
    'faculty',
    'industry',
    'startup',
    'government',
    'others',
  ]);

  function hydrateFormsFromProfile(p: FullProfile): void {
    name = p.name;
    handle = p.handle;
    headline = p.headline ?? '';
    const assignedPublicRoles = (p.roles ?? [])
      .map((r) => r.roleCode)
      .filter((code) => PUBLIC_ROLE_CODES.has(code));
    accountTypes =
      assignedPublicRoles.length > 0
        ? Array.from(new Set(assignedPublicRoles))
        : [PUBLIC_ROLE_CODES.has(p.accountType) ? p.accountType : 'student'];
    occupations = [...p.occupations];
    occupationOther = p.occupationOther ?? '';
    college = p.college ?? '';
    branch = p.branch ?? '';
    yearOfStudy = p.yearOfStudy ?? '';
    studentId = p.studentId ?? '';
    city = p.city ?? '';
    dateOfBirth = p.dateOfBirth ?? '';
    dobPrivacy = p.dobPrivacy;
    visibility = p.visibility;
    openToCollaborations = p.openToCollaborations;
    avatarUrl = p.avatarUrl ?? '';
    coverImageUrl = p.coverImageUrl ?? '';

    selectedDomainIds = p.expertise.broadDomains.map((d) => d.broadDomainId);
    areasOfInterestCsv = p.expertise.areasOfInterest.map((a) => a.label).join(', ');
    interestsCsv = p.expertise.interests.join(', ');
    selectedSkillKeys = p.skills.map((s) => skillSelectionKey(s.category, s.skillName));

    syncProfileSnapshots();
    highlightSaveInstruction = false;
  }

  function getBasicSnapshot(): string {
    return JSON.stringify({
      name,
      handle,
      headline,
      accountTypes: [...accountTypes],
      visibility,
      college,
      branch,
      dateOfBirth,
      dobPrivacy,
      openToCollaborations,
    });
  }

  function getExpertiseDomainsSnapshot(): string {
    return JSON.stringify({
      selectedDomainIds: [...selectedDomainIds].sort(),
      areasOfInterestCsv,
      interestsCsv,
    });
  }

  function getSkillsSnapshot(): string {
    return JSON.stringify([...selectedSkillKeys].sort());
  }

  function syncProfileSnapshots(): void {
    savedBasicSnapshot = getBasicSnapshot();
    savedExpertiseDomainsSnapshot = getExpertiseDomainsSnapshot();
    savedSkillsSnapshot = getSkillsSnapshot();
    profileSnapshotsReady = true;
  }

  const isBasicDirty = $derived(profileSnapshotsReady && getBasicSnapshot() !== savedBasicSnapshot);
  const isEducationDirty = $derived(
    Boolean(
      editingEducationId ||
        eduInstitutionQuery.trim() ||
        eduDegree.trim() ||
        eduFieldOfStudy.trim() ||
        eduDisciplineCategory ||
        eduStartYear ||
        eduEndYear ||
        eduCurrentlyStudying,
    ),
  );
  const isExperienceDirty = $derived(
    Boolean(
      editingExperienceId ||
        expTitle.trim() ||
        expOrganization.trim() ||
        expLocation.trim() ||
        expStartYear ||
        expEndYear ||
        expCurrentlyWorking ||
        expUrl.trim() ||
        expEmploymentType,
    ),
  );
  const isExpertiseDomainsDirty = $derived(
    profileSnapshotsReady && getExpertiseDomainsSnapshot() !== savedExpertiseDomainsSnapshot,
  );
  const isSkillsDirty = $derived(
    profileSnapshotsReady && getSkillsSnapshot() !== savedSkillsSnapshot,
  );
  const isAdditionalDirty = $derived(
    Boolean(editingAdditionalInfoId || addInfoHeading.trim() || addInfoContent.trim()),
  );

  const currentTabHasUnsavedChanges = $derived.by(() => {
    if (activeTab === 'basic') return isBasicDirty;
    if (activeTab === 'education') return isEducationDirty;
    if (activeTab === 'experience') return isExperienceDirty;
    if (activeTab === 'expertise') return isExpertiseDomainsDirty || isSkillsDirty;
    if (activeTab === 'additional') return isAdditionalDirty;
    return false;
  });

  const activeTabIndex = $derived(tabs.findIndex((item) => item.id === activeTab));
  const activeTabMeta = $derived(tabs[activeTabIndex] ?? tabs[0]!);
  const prevTabMeta = $derived(activeTabIndex > 0 ? (tabs[activeTabIndex - 1] ?? null) : null);
  const nextTabMeta = $derived(
    activeTabIndex >= 0 && activeTabIndex < tabs.length - 1
      ? (tabs[activeTabIndex + 1] ?? null)
      : null,
  );
  const unsavedDialogTargetMeta = $derived(
    unsavedDialogTargetTab
      ? (tabs.find((item) => item.id === unsavedDialogTargetTab) ?? null)
      : null,
  );

  function performTabNavigation(tabId: string): void {
    sectionError = null;
    activeTab = tabId;
    unsavedDialogTargetTab = null;
    highlightSaveInstruction = false;
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function requestTabNavigation(tabId: string): boolean {
    if (tabId === activeTab) return false;
    if (currentTabHasUnsavedChanges) {
      unsavedDialogTargetTab = tabId;
      return false;
    }
    performTabNavigation(tabId);
    return true;
  }

  function handleUnsavedStayToSave(): void {
    unsavedDialogTargetTab = null;
    highlightSaveInstruction = true;
    queueMicrotask(() => {
      const targetId =
        activeTab === 'expertise' && !isExpertiseDomainsDirty && isSkillsDirty
          ? 'profile-save-skills'
          : `profile-save-${activeTab}`;
      const el = document.getElementById(targetId);
      el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      const btn = el?.querySelector('button[type="submit"], button:not([disabled])') as
        | HTMLButtonElement
        | null;
      btn?.focus();
    });
  }

  function handleUnsavedCancelAndProceed(): void {
    const target = unsavedDialogTargetTab;
    unsavedDialogTargetTab = null;
    if (target) {
      performTabNavigation(target);
    }
  }

  function handleUnsavedDismissOnly(): void {
    unsavedDialogTargetTab = null;
  }

  const VALID_PROFILE_TABS = new Set([
    'basic',
    'education',
    'experience',
    'expertise',
    'additional',
    'about',
    'badges',
  ]);

  async function refreshBadges(showUnlockedToasts = false): Promise<void> {
    loadingBadges = true;
    try {
      const next = await badgesApi.getMyBadges();
      badgesSummary = next;
      if (showUnlockedToasts && next.newlyAwarded.length > 0) {
        for (const unlocked of next.newlyAwarded) {
          pushToast({
            tone: 'success',
            title: `Badge Unlocked: ${unlocked.name}!`,
            message: `+${unlocked.points} pts · ${unlocked.description}`,
          });
        }
      }
    } catch {
      // Non-blocking badge fetch
    } finally {
      loadingBadges = false;
    }
  }

  $effect(() => {
    const tabParam = $page.url.searchParams.get('tab');
    if (tabParam && VALID_PROFILE_TABS.has(tabParam)) {
      activeTab = tabParam === 'about' ? 'additional' : tabParam;
    }
  });

  onMount(async () => {
    const hasSession = await ensureFreshSession();
    if (!hasSession) {
      await goto('/login?next=/profile');
      return;
    }

    const [profile] = await Promise.all([
      loadMyProfile(),
      loadProfileOptions(),
      refreshBadges(false),
    ]);
    if (profile) {
      hydrateFormsFromProfile(profile);
    }
  });

  let photoMenu = $state<'avatar' | 'cover' | null>(null);
  let showUrlInputFor = $state<'avatar' | 'cover' | null>(null);
  let photoUrlDraft = $state('');

  function openPhotoMenu(target: 'avatar' | 'cover'): void {
    if (photoMenu === target) {
      photoMenu = null;
      showUrlInputFor = null;
      return;
    }
    photoMenu = target;
    showUrlInputFor = null;
    photoUrlDraft = target === 'avatar' ? avatarUrl : coverImageUrl;
  }

  function closePhotoMenu(): void {
    photoMenu = null;
    showUrlInputFor = null;
  }

  async function persistProfileMedia(
    target: 'avatar' | 'cover',
    nextUrl: string | null,
    successTitle: string,
  ): Promise<void> {
    const selectedRoles = (accountTypes.length > 0 ? accountTypes : ['student']) as AccountType[];
    const primaryAccountType = selectedRoles[0] ?? 'student';
    const nextAvatar = target === 'avatar' ? nextUrl : avatarUrl.trim() || null;
    const nextCover = target === 'cover' ? nextUrl : coverImageUrl.trim() || null;

    const updated = await profileApi.updateBasicInfo({
      name: (name.trim() || $profileState.profile?.name || 'Member'),
      handle: (handle.trim() || $profileState.profile?.handle || 'member').toLowerCase(),
      headline: headline.trim() || null,
      accountType: primaryAccountType,
      accountTypes: selectedRoles,
      occupations: occupations as OccupationCode[],
      occupationOther: occupations.includes('other') ? occupationOther.trim() : null,
      college: college.trim() || null,
      branch: branch.trim() || null,
      yearOfStudy: (yearOfStudy || null) as YearOfStudy | null,
      studentId: studentId.trim() || null,
      city: city.trim() || null,
      dateOfBirth: dateOfBirth || null,
      dobPrivacy,
      visibility,
      openToCollaborations,
      avatarUrl: nextAvatar,
      coverImageUrl: nextCover,
    });
    setProfile(updated);
    updateAuthUser({
      name: updated.name,
      handle: updated.handle,
      accountType: updated.accountType,
      primaryRole: updated.primaryRole,
      roles: updated.roles,
      avatarUrl: updated.avatarUrl,
      college: updated.college,
      city: updated.city,
    });
    hydrateFormsFromProfile(updated);
    pushToast({ tone: 'success', title: successTitle });
    void refreshBadges(true);
  }

  async function handleProfileImageUpload(
    event: Event,
    target: 'avatar' | 'cover',
  ): Promise<void> {
    const input = event.currentTarget as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;

    sectionError = null;
    closePhotoMenu();
    if (target === 'avatar') uploadingAvatar = true;
    else uploadingCover = true;

    try {
      const items = await uploadsApi.uploadFiles(
        [file],
        target === 'avatar' ? 'avatars' : 'covers',
      );
      const uploaded = items[0];
      if (uploaded) {
        if (target === 'avatar') {
          avatarUrl = uploaded.url;
        } else {
          coverImageUrl = uploaded.url;
        }
        await persistProfileMedia(
          target,
          uploaded.url,
          target === 'avatar' ? 'Profile photo updated' : 'Cover photo updated',
        );
      }
    } catch (err) {
      sectionError =
        err instanceof ApiError ? err.message : 'Unable to upload image. Please try again.';
    } finally {
      if (target === 'avatar') uploadingAvatar = false;
      else uploadingCover = false;
    }
  }

  async function applyProfileMediaUrl(target: 'avatar' | 'cover'): Promise<void> {
    const trimmed = photoUrlDraft.trim();
    if (!trimmed) {
      sectionError = 'Please enter a valid image URL.';
      return;
    }
    sectionError = null;
    if (target === 'avatar') uploadingAvatar = true;
    else uploadingCover = true;
    try {
      if (target === 'avatar') avatarUrl = trimmed;
      else coverImageUrl = trimmed;
      await persistProfileMedia(
        target,
        trimmed,
        target === 'avatar' ? 'Profile photo updated' : 'Cover photo updated',
      );
      closePhotoMenu();
    } catch (err) {
      sectionError =
        err instanceof ApiError ? err.message : 'Unable to save image URL. Please try again.';
    } finally {
      if (target === 'avatar') uploadingAvatar = false;
      else uploadingCover = false;
    }
  }

  async function removeProfileMedia(target: 'avatar' | 'cover'): Promise<void> {
    sectionError = null;
    closePhotoMenu();
    if (target === 'avatar') uploadingAvatar = true;
    else uploadingCover = true;
    try {
      if (target === 'avatar') avatarUrl = '';
      else coverImageUrl = '';
      await persistProfileMedia(
        target,
        null,
        target === 'avatar' ? 'Profile photo removed' : 'Cover photo removed',
      );
    } catch (err) {
      sectionError =
        err instanceof ApiError ? err.message : 'Unable to remove image. Please try again.';
    } finally {
      if (target === 'avatar') uploadingAvatar = false;
      else uploadingCover = false;
    }
  }

  async function saveBasicInfo(event: SubmitEvent): Promise<void> {
    event.preventDefault();
    sectionError = null;
    if (accountTypes.length === 0) {
      sectionError = 'Please select at least one account persona role.';
      return;
    }
    savingSection = 'basic';
    try {
      const selectedRoles = accountTypes as AccountType[];
      const primaryAccountType = selectedRoles[0] ?? 'student';
      const updated = await profileApi.updateBasicInfo({
        name: name.trim(),
        handle: handle.trim().toLowerCase(),
        headline: headline.trim() || null,
        accountType: primaryAccountType,
        accountTypes: selectedRoles,
        occupations: occupations as OccupationCode[],
        occupationOther: occupations.includes('other') ? occupationOther.trim() : null,
        college: college.trim() || null,
        branch: branch.trim() || null,
        yearOfStudy: (yearOfStudy || null) as YearOfStudy | null,
        studentId: studentId.trim() || null,
        city: city.trim() || null,
        dateOfBirth: dateOfBirth || null,
        dobPrivacy,
        visibility,
        openToCollaborations,
        avatarUrl: avatarUrl.trim() || null,
        coverImageUrl: coverImageUrl.trim() || null,
      });
      setProfile(updated);
      updateAuthUser({
        name: updated.name,
        handle: updated.handle,
        accountType: updated.accountType,
        primaryRole: updated.primaryRole,
        roles: updated.roles,
        avatarUrl: updated.avatarUrl,
        college: updated.college,
        city: updated.city,
      });
      hydrateFormsFromProfile(updated);
      pushToast({ tone: 'success', title: 'Basic info saved' });
      void refreshBadges(true);
    } catch (err) {
      sectionError = err instanceof ApiError ? err.message : 'Failed to update basic information.';
    } finally {
      savingSection = null;
    }
  }

  // ==================== EDUCATION HANDLERS ====================

  function selectInstitution(inst: MergedInstitutionOption): void {
    eduInstitution = inst.name;
    eduInstitutionQuery = inst.name;
    eduInstitutionId = inst.id;
    eduInstitutionDropdownOpen = false;
  }

  function handleInstitutionInput(val: string): void {
    eduInstitutionQuery = val;
    eduInstitution = val;
    const exactMatch = allInstitutionOptions.find(
      (i) => i.name.toLowerCase() === val.trim().toLowerCase(),
    );
    eduInstitutionId = exactMatch?.id;
    eduInstitutionDropdownOpen = true;
  }

  function resetEducationForm(): void {
    editingEducationId = null;
    eduQualificationLevel = 'undergraduate';
    eduInstitution = '';
    eduInstitutionId = undefined;
    eduInstitutionQuery = '';
    eduInstitutionDropdownOpen = false;
    eduDegree = '';
    eduFieldOfStudy = '';
    eduDisciplineCategory = '';
    eduStartYear = '';
    eduEndYear = '';
    eduCurrentlyStudying = false;
  }

  function startEditEducation(edu: EducationItem): void {
    sectionError = null;
    editingEducationId = edu.id;
    eduQualificationLevel = edu.qualificationLevel;
    eduInstitution = edu.institution;
    eduInstitutionQuery = edu.institution;
    eduInstitutionId = edu.institutionId ?? undefined;
    eduInstitutionDropdownOpen = false;
    eduDegree = edu.degree ?? '';
    eduFieldOfStudy = edu.fieldOfStudy;
    eduDisciplineCategory = edu.disciplineCategory ?? '';
    eduStartYear = edu.startYear ? String(edu.startYear) : '';
    eduEndYear = edu.endYear ? String(edu.endYear) : '';
    eduCurrentlyStudying = edu.currentlyStudying;
    document.getElementById('edu-form-card')?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }

  async function saveEducation(event: SubmitEvent): Promise<void> {
    event.preventDefault();
    sectionError = null;
    if (!eduInstitution.trim()) {
      sectionError = 'Please select or enter an institution.';
      return;
    }
    savingSection = 'education';
    try {
      const payload = {
        qualificationLevel: eduQualificationLevel,
        institution: eduInstitution.trim(),
        institutionId: eduInstitutionId,
        degree: eduDegree.trim() || undefined,
        fieldOfStudy: eduFieldOfStudy.trim(),
        disciplineCategory: (eduDisciplineCategory || undefined) as
          | StemDisciplineCategory
          | undefined,
        startYear: eduStartYear ? Number(eduStartYear) : undefined,
        endYear: !eduCurrentlyStudying && eduEndYear ? Number(eduEndYear) : undefined,
        currentlyStudying: eduCurrentlyStudying,
      };

      if (editingEducationId) {
        await profileApi.updateEducation(editingEducationId, payload);
        pushToast({ tone: 'success', title: 'Education updated' });
      } else {
        await profileApi.createEducation(payload);
        pushToast({ tone: 'success', title: 'Education added' });
      }
      resetEducationForm();
      const refreshed = await loadMyProfile();
      if (refreshed) hydrateFormsFromProfile(refreshed);
    } catch (err) {
      sectionError =
        err instanceof ApiError
          ? err.message
          : editingEducationId
            ? 'Failed to update education record.'
            : 'Failed to add education record.';
    } finally {
      savingSection = null;
    }
  }

  async function removeEducation(id: string): Promise<void> {
    try {
      await profileApi.deleteEducation(id);
      if (editingEducationId === id) resetEducationForm();
      await loadMyProfile();
      pushToast({ tone: 'info', title: 'Education removed' });
    } catch (err) {
      sectionError = err instanceof ApiError ? err.message : 'Failed to delete education record.';
    }
  }

  // ==================== EXPERIENCE HANDLERS ====================

  function resetExperienceForm(): void {
    editingExperienceId = null;
    expType = 'internship';
    expEmploymentType = '';
    expTitle = '';
    expOrganization = '';
    expLocation = '';
    expStartYear = '';
    expEndYear = '';
    expCurrentlyWorking = false;
    expUrl = '';
  }

  function startEditExperience(exp: ExperienceItem): void {
    sectionError = null;
    editingExperienceId = exp.id;
    expType = exp.type;
    expEmploymentType =
      exp.employmentType && ['full_time', 'part_time', 'other'].includes(exp.employmentType)
        ? exp.employmentType
        : '';
    expTitle = exp.title;
    expOrganization = exp.organization;
    expLocation = exp.location ?? '';
    expStartYear = exp.startYear ? String(exp.startYear) : '';
    expEndYear = exp.endYear ? String(exp.endYear) : '';
    expCurrentlyWorking = exp.currentlyWorkingHere;
    expUrl = exp.url ?? '';
    document.getElementById('exp-form-card')?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }

  async function saveExperience(event: SubmitEvent): Promise<void> {
    event.preventDefault();
    sectionError = null;
    savingSection = 'experience';
    try {
      const payload = {
        type: expType,
        employmentType: (expEmploymentType || undefined) as EmploymentType | undefined,
        title: expTitle.trim(),
        organization: expOrganization.trim(),
        location: expLocation.trim() || undefined,
        startYear: expStartYear ? Number(expStartYear) : undefined,
        endYear: !expCurrentlyWorking && expEndYear ? Number(expEndYear) : undefined,
        currentlyWorkingHere: expCurrentlyWorking,
        url: expUrl.trim() || undefined,
      };
      if (editingExperienceId) {
        await profileApi.updateExperience(editingExperienceId, payload);
        pushToast({ tone: 'success', title: 'Experience updated' });
      } else {
        await profileApi.createExperience(payload);
        pushToast({ tone: 'success', title: 'Experience added' });
      }
      resetExperienceForm();
      highlightSaveInstruction = false;
      await loadMyProfile();
    } catch (err) {
      sectionError =
        err instanceof ApiError
          ? err.message
          : editingExperienceId
            ? 'Failed to update experience record.'
            : 'Failed to add experience record.';
    } finally {
      savingSection = null;
    }
  }

  async function removeExperience(id: string): Promise<void> {
    try {
      await profileApi.deleteExperience(id);
      if (editingExperienceId === id) resetExperienceForm();
      await loadMyProfile();
      pushToast({ tone: 'info', title: 'Experience removed' });
    } catch (err) {
      sectionError = err instanceof ApiError ? err.message : 'Failed to delete experience record.';
    }
  }

  // ==================== EXPERTISE & 90-SKILL MATRIX HANDLERS ====================

  async function saveExpertise(event: SubmitEvent): Promise<void> {
    event.preventDefault();
    sectionError = null;
    savingSection = 'expertise';
    try {
      const areasOfInterest = areasOfInterestCsv
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      const interests = interestsCsv
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      await profileApi.updateExpertise({
        broadDomainIds: selectedDomainIds,
        areasOfInterest,
        interests,
      });
      const refreshed = await loadMyProfile();
      if (refreshed) hydrateFormsFromProfile(refreshed);
      pushToast({ tone: 'success', title: 'Expertise & domains updated' });
    } catch (err) {
      sectionError = err instanceof ApiError ? err.message : 'Failed to update expertise.';
    } finally {
      savingSection = null;
    }
  }

  function toggleSkillSelection(category: SkillCategory, skillName: string): void {
    const key = skillSelectionKey(category, skillName);
    if (selectedSkillKeys.includes(key)) {
      selectedSkillKeys = selectedSkillKeys.filter((k) => k !== key);
    } else {
      selectedSkillKeys = [...selectedSkillKeys, key];
    }
  }

  async function saveSelectedSkills(): Promise<void> {
    sectionError = null;
    savingSection = 'skills';
    try {
      const catalogLookup = new Map<string, { category: SkillCategory; skillName: string }>();
      for (const group of SKILL_CATEGORIES_CATALOG) {
        for (const s of group.skills) {
          catalogLookup.set(skillSelectionKey(group.code, s), {
            category: group.code,
            skillName: s,
          });
        }
      }
      // Preserve any previously saved custom skills still selected
      for (const existing of $profileState.profile?.skills ?? []) {
        const key = skillSelectionKey(existing.category, existing.skillName);
        if (!catalogLookup.has(key)) {
          catalogLookup.set(key, { category: existing.category, skillName: existing.skillName });
        }
      }

      const payload = selectedSkillKeys
        .map((key) => catalogLookup.get(key))
        .filter((item): item is { category: SkillCategory; skillName: string } => Boolean(item));

      await profileApi.syncSkills(payload);
      const refreshed = await loadMyProfile();
      if (refreshed) hydrateFormsFromProfile(refreshed);
      pushToast({
        tone: 'success',
        title: 'Skills saved',
        message: `${payload.length} skill${payload.length === 1 ? '' : 's'} saved to your profile.`,
      });
      void refreshBadges(true);
    } catch (err) {
      sectionError = err instanceof ApiError ? err.message : 'Failed to save selected skills.';
    } finally {
      savingSection = null;
    }
  }

  // ==================== ADDITIONAL INFORMATION HANDLERS ====================

  function resetAdditionalInfoForm(): void {
    editingAdditionalInfoId = null;
    addInfoHeading = '';
    addInfoContent = '';
  }

  function startEditAdditionalInfo(item: AdditionalInfoItem): void {
    sectionError = null;
    editingAdditionalInfoId = item.id;
    addInfoHeading = item.heading;
    addInfoContent = item.content;
  }

  async function saveAdditionalInfo(event: SubmitEvent): Promise<void> {
    event.preventDefault();
    if (!addInfoHeading.trim() || !addInfoContent.trim()) return;
    sectionError = null;
    savingSection = 'additional';
    try {
      if (editingAdditionalInfoId) {
        await profileApi.updateAdditionalInfo(editingAdditionalInfoId, {
          heading: addInfoHeading.trim(),
          content: addInfoContent.trim(),
        });
        pushToast({ tone: 'success', title: 'Section updated' });
      } else {
        await profileApi.createAdditionalInfo({
          heading: addInfoHeading.trim(),
          content: addInfoContent.trim(),
        });
        pushToast({ tone: 'success', title: 'Additional information added' });
      }
      resetAdditionalInfoForm();
      highlightSaveInstruction = false;
      await loadMyProfile();
      void refreshBadges(true);
    } catch (err) {
      sectionError =
        err instanceof ApiError ? err.message : 'Failed to save additional information.';
    } finally {
      savingSection = null;
    }
  }

  async function removeAdditionalInfo(id: string): Promise<void> {
    try {
      await profileApi.deleteAdditionalInfo(id);
      if (editingAdditionalInfoId === id) resetAdditionalInfoForm();
      await loadMyProfile();
      pushToast({ tone: 'info', title: 'Section removed' });
    } catch (err) {
      sectionError =
        err instanceof ApiError ? err.message : 'Failed to remove additional information.';
    }
  }
</script>

<svelte:window
  onkeydown={(event) => {
    if (event.key === 'Escape' && unsavedDialogTargetTab !== null) {
      handleUnsavedDismissOnly();
    }
  }}
/>

<svelte:head>
  <title>My Profile · Collab47</title>
</svelte:head>

<main class="c47-container profile-page">
  {#if !$authState.isHydrated || ($profileState.isLoading && !$profileState.profile)}
    <div class="profile-page__loading">
      <Spinner label="Loading your profile..." size="lg" />
    </div>
  {:else if $isAuthenticated && $profileState.profile}
    {@const profile = $profileState.profile}

    <div class="profile-stack">
      <!-- Facebook / LinkedIn-Style Interactive Profile Header (Cover + Avatar) -->
      <section
        class="overflow-visible rounded-2xl border border-[#E8EAF6] bg-white shadow-[0_8px_30px_rgba(30,27,75,0.06)]"
      >
        <!-- Hidden File Pickers for Direct Cover & Avatar Upload -->
        <input
          bind:this={avatarFileEl}
          type="file"
          accept="image/png,image/jpeg,image/webp,image/gif,image/avif"
          class="hidden"
          onchange={(e) => handleProfileImageUpload(e, 'avatar')}
        />
        <input
          bind:this={coverFileEl}
          type="file"
          accept="image/png,image/jpeg,image/webp,image/gif,image/avif"
          class="hidden"
          onchange={(e) => handleProfileImageUpload(e, 'cover')}
        />

        <!-- Cover Image Banner -->
        <div
          class="relative h-40 w-full rounded-t-2xl bg-gradient-to-r from-[#312E81] via-[#5B3DF5] to-[#9333EA] sm:h-52"
        >
          {#if coverImageUrl || profile.coverImageUrl}
            <img
              src={coverImageUrl || profile.coverImageUrl || ''}
              alt="{profile.name} cover banner"
              class="h-full w-full rounded-t-2xl object-cover"
            />
            <div
              class="pointer-events-none absolute inset-0 rounded-t-2xl bg-gradient-to-t from-black/35 via-transparent to-black/15"
            ></div>
          {:else}
            <div
              class="pointer-events-none absolute inset-0 rounded-t-2xl bg-[radial-gradient(circle_at_20%_25%,rgba(232,121,249,0.35),transparent_55%),radial-gradient(circle_at_85%_75%,rgba(129,140,248,0.4),transparent_55%)]"
            ></div>
          {/if}

          {#if uploadingCover}
            <div
              class="absolute inset-0 z-10 flex items-center justify-center rounded-t-2xl bg-black/45 backdrop-blur-xs"
            >
              <div class="inline-flex items-center gap-2 rounded-full bg-white/95 px-4 py-2 text-xs font-bold text-[#1E1B4B] shadow-md">
                <Spinner size="sm" />
                <span>Updating cover photo...</span>
              </div>
            </div>
          {/if}

          <!-- Edit Cover Button + Popover -->
          <div class="absolute right-4 bottom-3 z-20">
            <button
              type="button"
              disabled={uploadingCover}
              onclick={() => openPhotoMenu('cover')}
              class="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-white/30 bg-white/95 px-3.5 py-2 text-xs font-bold text-[#1E1B4B] shadow-md backdrop-blur-md transition hover:bg-white hover:text-[#5B3DF5] disabled:opacity-60"
            >
              <Icon name="camera" size={15} />
              <span>{coverImageUrl || profile.coverImageUrl ? 'Edit cover photo' : 'Add cover photo'}</span>
            </button>

            {#if photoMenu === 'cover'}
              <div
                class="absolute right-0 mt-2 w-64 rounded-2xl border border-[#DDD6FE] bg-white p-2 shadow-xl"
              >
                <button
                  type="button"
                  onclick={() => coverFileEl?.click()}
                  class="flex w-full cursor-pointer items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-bold text-[#1E1B4B] transition hover:bg-[#F5F3FF] hover:text-[#5B3DF5]"
                >
                  <Icon name="upload" size={15} />
                  <span>Upload cover photo</span>
                </button>
                <button
                  type="button"
                  onclick={() => {
                    showUrlInputFor = showUrlInputFor === 'cover' ? null : 'cover';
                    photoUrlDraft = coverImageUrl || profile.coverImageUrl || '';
                  }}
                  class="flex w-full cursor-pointer items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-bold text-[#1E1B4B] transition hover:bg-[#F5F3FF] hover:text-[#5B3DF5]"
                >
                  <Icon name="link" size={15} />
                  <span>Use image URL</span>
                </button>
                {#if showUrlInputFor === 'cover'}
                  <div class="mt-1.5 flex flex-col gap-1.5 border-t border-[#F1F2FA] px-2 pt-2 pb-1">
                    <input
                      id="p-cover"
                      type="url"
                      bind:value={photoUrlDraft}
                      placeholder="https://example.com/cover.jpg"
                      class="w-full rounded-lg border border-[#C4B5FD] px-2.5 py-1.5 text-xs text-[#1E1B4B] focus:border-[#6D4AFF] focus:outline-none"
                    />
                    <div class="flex justify-end gap-1.5">
                      <button
                        type="button"
                        onclick={closePhotoMenu}
                        class="cursor-pointer rounded-lg px-2.5 py-1 text-[11px] font-semibold text-slate-500 hover:bg-slate-100"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        onclick={() => applyProfileMediaUrl('cover')}
                        class="cursor-pointer rounded-lg bg-[#5B3DF5] px-3 py-1 text-[11px] font-bold text-white hover:bg-[#4F46E5]"
                      >
                        Save
                      </button>
                    </div>
                  </div>
                {/if}
                {#if coverImageUrl || profile.coverImageUrl}
                  <button
                    type="button"
                    onclick={() => removeProfileMedia('cover')}
                    class="mt-1 flex w-full cursor-pointer items-center gap-2.5 rounded-xl border-t border-[#F1F2FA] px-3 py-2 text-left text-xs font-bold text-rose-600 transition hover:bg-rose-50"
                  >
                    <Icon name="trash" size={15} />
                    <span>Remove cover photo</span>
                  </button>
                {/if}
              </div>
            {/if}
          </div>
        </div>

        <!-- Profile Avatar (Overlapping Cover) + Identity Info -->
        <div class="px-5 pb-6 sm:px-7">
          <div class="profile-hero">
            <div class="profile-hero__left">
              <!-- Overlapping Avatar with Direct Camera Button -->
              <div class="relative -mt-12 shrink-0 sm:-mt-16">
                <div
                  class="relative h-24 w-24 overflow-hidden rounded-full bg-white ring-4 ring-white shadow-lg sm:h-28 sm:w-28"
                >
                  {#if avatarUrl || profile.avatarUrl}
                    <img
                      src={avatarUrl || profile.avatarUrl || ''}
                      alt={profile.name}
                      class="h-full w-full object-cover"
                    />
                  {:else}
                    <div class="flex h-full w-full items-center justify-center bg-[#EDE9FE]">
                      <Avatar name={profile.name} src={null} size="lg" />
                    </div>
                  {/if}

                  {#if uploadingAvatar}
                    <div class="absolute inset-0 flex items-center justify-center bg-black/45">
                      <Spinner size="sm" />
                    </div>
                  {/if}
                </div>

                <button
                  type="button"
                  disabled={uploadingAvatar}
                  onclick={() => openPhotoMenu('avatar')}
                  title="Edit profile photo"
                  aria-label="Edit profile photo"
                  class="absolute right-0 bottom-0 z-20 inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-full border-2 border-white bg-[#F5F3FF] text-[#1E1B4B] shadow-md transition hover:bg-[#5B3DF5] hover:text-white disabled:opacity-60"
                >
                  <Icon name="camera" size={16} />
                </button>

                {#if photoMenu === 'avatar'}
                  <div
                    class="absolute left-0 z-30 mt-2 w-64 rounded-2xl border border-[#DDD6FE] bg-white p-2 shadow-xl"
                  >
                    <button
                      type="button"
                      onclick={() => avatarFileEl?.click()}
                      class="flex w-full cursor-pointer items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-bold text-[#1E1B4B] transition hover:bg-[#F5F3FF] hover:text-[#5B3DF5]"
                    >
                      <Icon name="upload" size={15} />
                      <span>Upload profile photo</span>
                    </button>
                    <button
                      type="button"
                      onclick={() => {
                        showUrlInputFor = showUrlInputFor === 'avatar' ? null : 'avatar';
                        photoUrlDraft = avatarUrl || profile.avatarUrl || '';
                      }}
                      class="flex w-full cursor-pointer items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-bold text-[#1E1B4B] transition hover:bg-[#F5F3FF] hover:text-[#5B3DF5]"
                    >
                      <Icon name="link" size={15} />
                      <span>Use image URL</span>
                    </button>
                    {#if showUrlInputFor === 'avatar'}
                      <div class="mt-1.5 flex flex-col gap-1.5 border-t border-[#F1F2FA] px-2 pt-2 pb-1">
                        <input
                          id="p-avatar"
                          type="url"
                          bind:value={photoUrlDraft}
                          placeholder="https://example.com/photo.jpg"
                          class="w-full rounded-lg border border-[#C4B5FD] px-2.5 py-1.5 text-xs text-[#1E1B4B] focus:border-[#6D4AFF] focus:outline-none"
                        />
                        <div class="flex justify-end gap-1.5">
                          <button
                            type="button"
                            onclick={closePhotoMenu}
                            class="cursor-pointer rounded-lg px-2.5 py-1 text-[11px] font-semibold text-slate-500 hover:bg-slate-100"
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            onclick={() => applyProfileMediaUrl('avatar')}
                            class="cursor-pointer rounded-lg bg-[#5B3DF5] px-3 py-1 text-[11px] font-bold text-white hover:bg-[#4F46E5]"
                          >
                            Save
                          </button>
                        </div>
                      </div>
                    {/if}
                    {#if avatarUrl || profile.avatarUrl}
                      <button
                        type="button"
                        onclick={() => removeProfileMedia('avatar')}
                        class="mt-1 flex w-full cursor-pointer items-center gap-2.5 rounded-xl border-t border-[#F1F2FA] px-3 py-2 text-left text-xs font-bold text-rose-600 transition hover:bg-rose-50"
                      >
                        <Icon name="trash" size={15} />
                        <span>Remove profile photo</span>
                      </button>
                    {/if}
                  </div>
                {/if}
              </div>

              <div class="pt-3">
                <div class="profile-hero__title-row">
                  <h1>{profile.name}</h1>
                  {#if profile.roles && profile.roles.length > 0}
                    {#each profile.roles as role (role.roleId)}
                      <Badge tone={role.isPrimary ? 'saffron' : 'neutral'}>
                        {role.badgeLabel ?? role.roleName}
                      </Badge>
                    {/each}
                  {:else}
                    <Badge tone="saffron">{profile.accountType}</Badge>
                  {/if}
                  {#if profile.openToCollaborations}
                    <Badge tone="moss">Open to Collaborations</Badge>
                  {/if}
                  {#if badgesSummary}
                    <Badge tone="ink">
                      Lvl {badgesSummary.level} · {badgesSummary.earnedCount}/{badgesSummary.totalBadges} Badges
                    </Badge>
                  {/if}
                </div>
                <p class="muted">@{profile.handle} · {profile.email}</p>
                {#if profile.headline}
                  <p class="headline">{profile.headline}</p>
                {/if}
              </div>
            </div>

            <div class="profile-hero__right pt-3">
              <Button variant="outline" size="sm" href="/u/{profile.handle}">
                <Icon name="external-link" size={15} />
                <span>{$t.profile.viewPublicPortfolio}</span>
              </Button>
              <Button variant="ghost" size="sm" href="/onboarding">
                <Icon name="compass" size={15} />
                <span>{$t.footer.onboardingWizard}</span>
              </Button>
            </div>
          </div>

          <div class="profile-hero__progress">
            <ProgressBar value={profile.completenessPercent} label={$t.forms.profileCompleteness} />
          </div>
        </div>
      </section>

      {#if sectionError}
        <Alert
          tone="error"
          title="Update error"
          dismissible
          ondismiss={() => (sectionError = null)}
        >
          {sectionError}
        </Alert>
      {/if}

      <Tabs
        {tabs}
        {activeTab}
        onBeforeChange={(tabId) => requestTabNavigation(tabId)}
      />

      {#if highlightSaveInstruction && currentTabHasUnsavedChanges}
        <div
          role="status"
          class="flex items-center gap-2.5 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-xs font-bold text-amber-900 shadow-2xs"
        >
          <Icon name="info" size={16} class="shrink-0 text-amber-600" />
          <span>
            You have unsaved changes in <strong>{activeTabMeta.label}</strong>. Please click the
            <strong class="underline">Save</strong> button below to save your data before moving to the next step.
          </span>
        </div>
      {/if}

      <!-- TAB 1: BASIC INFORMATION -->
      {#if activeTab === 'basic'}
        <Card title={$t.profile.tabBasic} subtitle={$t.ui.basicSubtitle}>
          <form class="form-stack" onsubmit={saveBasicInfo}>
            <div class="two-col">
              <Input id="p-name" label={$t.forms.fullName} bind:value={name} required maxlength={100} />
              <Input id="p-handle" label={$t.forms.handle} prefix="@" bind:value={handle} required maxlength={50} />
            </div>

            <Input
              id="p-headline"
              label={$t.forms.headline}
              bind:value={headline}
              placeholder="e.g., Mechanical Design Engineer | Hardware Prototyping"
              maxlength={120}
            />

            <ChipGroup
              label={$t.forms.accountPersona}
              hint="Select one or more roles (e.g., Researcher + Startup). The first selected role is your primary persona."
              options={accountTypeOptions}
              bind:selected={accountTypes}
              max={8}
            />

            <Select
              id="p-visibility"
              label={$t.forms.profileVisibility}
              options={visibilityOptions}
              bind:value={visibility}
            />

            {#if SHOW_OCCUPATION_FIELD && occupationOptions.length > 0}
              <ChipGroup
                label={$t.forms.occupations}
                options={occupationOptions}
                bind:selected={occupations}
                max={10}
              />
            {/if}

            {#if SHOW_OCCUPATION_FIELD && occupations.includes('other')}
              <Input
                id="p-occ-other"
                label={$t.forms.specifyOccupation}
                bind:value={occupationOther}
                required
                maxlength={150}
              />
            {/if}

            <div class="two-col">
              <Input
                id="p-college"
                label={$t.forms.collegeUniversity}
                bind:value={college}
                placeholder="e.g., ABC University or Industry Organization"
                maxlength={200}
              />
              <Input
                id="p-branch"
                label={$t.forms.branchDepartment}
                bind:value={branch}
                placeholder="e.g., Mechanical Engineering"
                maxlength={150}
              />
            </div>

            <div class="two-col">
              <Input id="p-dob" label={$t.forms.dateOfBirth} type="date" bind:value={dateOfBirth} />
              <Select
                id="p-dob-privacy"
                label={$t.forms.dobPrivacy}
                options={dobPrivacyOptions}
                bind:value={dobPrivacy}
              />
            </div>

            <Checkbox
              id="p-open-collab"
              label={$t.forms.openToCollaborations}
              description={$t.ui.openToCollabHint}
              bind:checked={openToCollaborations}
            />

            <div
              id="profile-save-basic"
              class="flex flex-wrap items-center justify-between gap-3 pt-2 {highlightSaveInstruction && isBasicDirty
                ? 'rounded-xl bg-amber-50 p-2.5 ring-2 ring-amber-400'
                : ''}"
            >
              <div class="flex flex-wrap items-center gap-2">
                <Button type="submit" variant="primary" loading={savingSection === 'basic'}>
                  {$t.ui.saveBasicInfo}
                </Button>
              </div>
              <div class="flex flex-wrap items-center gap-2">
                {#if nextTabMeta}
                  <Button
                    type="button"
                    variant="primary"
                    onclick={() => requestTabNavigation(nextTabMeta.id)}
                  >
                    <span>Next: {nextTabMeta.label}</span>
                    <Icon name="arrow-right" size={14} />
                  </Button>
                {/if}
              </div>
            </div>
          </form>
        </Card>

      <!-- TAB 2: EDUCATION -->
      {:else if activeTab === 'education'}
        <div class="flex flex-col gap-5">
          <div id="edu-form-card">
            <Card
              title={editingEducationId ? 'Edit Education' : $t.ui.addEducationBtn}
              subtitle={$t.ui.educationSubtitle}
            >
              <form class="form-stack" onsubmit={saveEducation}>
                <Select
                  id="edu-qual"
                  label={$t.forms.qualificationLevel}
                  options={qualificationOptions.length > 0
                    ? qualificationOptions
                    : [{ value: 'undergraduate', label: 'Undergraduate' }]}
                  bind:value={eduQualificationLevel}
                  required
                />

                <!-- Searchable Indian University / Institution Dropdown -->
                <div class="relative flex flex-col gap-1.5">
                  <label class="text-sm font-semibold text-slate-900" for="edu-inst-search">
                    {$t.forms.institution}
                    <span class="ml-0.5 text-rose-600" aria-hidden="true">*</span>
                  </label>
                  <div class="relative">
                    <input
                      id="edu-inst-search"
                      type="text"
                      value={eduInstitutionQuery}
                      placeholder="Search university / institute (e.g., ABC University)"
                      autocomplete="off"
                      required
                      onfocus={() => (eduInstitutionDropdownOpen = true)}
                      oninput={(e) => handleInstitutionInput(e.currentTarget.value)}
                      onblur={() => setTimeout(() => (eduInstitutionDropdownOpen = false), 180)}
                      class="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-[#6D4AFF] focus:ring-3 focus:ring-indigo-500/15"
                    />
                    {#if eduInstitutionDropdownOpen}
                      <div
                        class="absolute top-full right-0 left-0 z-30 mt-1 max-h-60 overflow-y-auto rounded-xl border border-slate-200 bg-white py-1 shadow-lg"
                        role="listbox"
                      >
                        {#if filteredInstitutions.length > 0}
                          {#each filteredInstitutions as inst (inst.name)}
                            <button
                              type="button"
                              onmousedown={(e) => {
                                e.preventDefault();
                                selectInstitution(inst);
                              }}
                              class="flex w-full cursor-pointer flex-col items-start px-3.5 py-2 text-left text-xs transition hover:bg-[#F5F3FF]"
                            >
                              <strong class="font-semibold text-slate-900">{inst.name}</strong>
                              {#if inst.city || inst.state}
                                <span class="text-[11px] text-slate-500">
                                  {[inst.city, inst.state].filter(Boolean).join(', ')}
                                </span>
                              {/if}
                            </button>
                          {/each}
                        {:else}
                          <div class="px-3.5 py-2 text-xs text-slate-500">
                            No exact match in master list — your entered institution name will be saved.
                          </div>
                        {/if}
                      </div>
                    {/if}
                  </div>
                  <p class="text-xs text-slate-500">
                    Select from the master list of Indian universities &amp; institutes, or type your institution name if not listed.
                  </p>
                </div>

                <div class="two-col">
                  <Input
                    id="edu-deg"
                    label="{$t.forms.degreeCourse} (optional)"
                    bind:value={eduDegree}
                    placeholder="e.g., BTech, MTech, PhD"
                  />
                  <Input
                    id="edu-field"
                    label={$t.forms.fieldOfStudy}
                    bind:value={eduFieldOfStudy}
                    placeholder="Mechanical Engineering"
                    required
                  />
                </div>
                <Select
                  id="edu-stem"
                  label={$t.forms.stemCategoryOptional}
                  options={stemCategoryOptions}
                  placeholder="Select category"
                  bind:value={eduDisciplineCategory}
                />
                <div class="two-col">
                  <Input
                    id="edu-sy"
                    label={$t.forms.startYear}
                    type="number"
                    bind:value={eduStartYear}
                    placeholder="2023"
                  />
                  <Input
                    id="edu-ey"
                    label={$t.forms.endYear}
                    type="number"
                    bind:value={eduEndYear}
                    placeholder="2027"
                    disabled={eduCurrentlyStudying}
                  />
                </div>
                <Checkbox
                  id="edu-curr"
                  label={$t.forms.currentlyStudying}
                  bind:checked={eduCurrentlyStudying}
                />
                <div
                  id="profile-save-education"
                  class="flex flex-wrap items-center justify-between gap-3 pt-2 {highlightSaveInstruction && isEducationDirty
                    ? 'rounded-xl bg-amber-50 p-2.5 ring-2 ring-amber-400'
                    : ''}"
                >
                  <div class="flex flex-wrap items-center gap-2">
                    <Button type="submit" variant="primary" loading={savingSection === 'education'}>
                      {editingEducationId ? 'Update Education' : $t.profile.saveChanges}
                    </Button>
                    {#if editingEducationId}
                      <Button type="button" variant="outline" onclick={resetEducationForm}>
                        Cancel Edit
                      </Button>
                    {/if}
                  </div>
                  <div class="flex flex-wrap items-center gap-2">
                    {#if prevTabMeta}
                      <Button
                        type="button"
                        variant="ghost"
                        onclick={() => requestTabNavigation(prevTabMeta.id)}
                      >
                        <Icon name="arrow-left" size={14} />
                        <span>Previous</span>
                      </Button>
                    {/if}
                    {#if nextTabMeta}
                      <Button
                        type="button"
                        variant="primary"
                        onclick={() => requestTabNavigation(nextTabMeta.id)}
                      >
                        <span>Next: {nextTabMeta.label}</span>
                        <Icon name="arrow-right" size={14} />
                      </Button>
                    {/if}
                  </div>
                </div>
              </form>
            </Card>
          </div>

          {#if profile.education.length > 0}
            <Card>
              <div class="record-list">
                {#each profile.education as edu (edu.id)}
                  <div class="record-row">
                    <div>
                      <strong>
                        {edu.degree ? `${edu.degree} · ` : ''}{edu.fieldOfStudy}
                      </strong>
                      <p class="muted">{edu.institution}</p>
                      <small class="muted">
                        {edu.qualificationLevel.replace(/_/g, ' ')} · {edu.startYear ?? '—'} – {edu.currentlyStudying
                          ? 'Present'
                          : (edu.endYear ?? '—')}
                      </small>
                    </div>
                    <div class="record-actions">
                      <Button variant="outline" size="sm" onclick={() => startEditEducation(edu)}>
                        Edit
                      </Button>
                      <Button variant="ghost" size="sm" onclick={() => removeEducation(edu.id)}>
                        {$t.ui.remove}
                      </Button>
                    </div>
                  </div>
                {/each}
              </div>
            </Card>
          {/if}
        </div>

      <!-- TAB 3: EXPERIENCE -->
      {:else if activeTab === 'experience'}
        <div class="flex flex-col gap-5">
          <div id="exp-form-card">
            <Card
              title={editingExperienceId ? 'Edit Experience' : $t.ui.addExperienceBtn}
              subtitle={$t.ui.experienceSubtitle}
            >
              <form class="form-stack" onsubmit={saveExperience}>
                <div class="two-col">
                  <Select
                    id="exp-type"
                    label={$t.forms.experienceType}
                    options={experienceTypeOptions}
                    bind:value={expType}
                    required
                  />
                  <Select
                    id="exp-emp"
                    label={$t.forms.employmentType}
                    options={employmentTypeOptions}
                    placeholder="Optional"
                    bind:value={expEmploymentType}
                  />
                </div>
                <div class="two-col">
                  <Input
                    id="exp-title"
                    label={$t.forms.roleTitle}
                    bind:value={expTitle}
                    placeholder="e.g., Mechanical Design Intern"
                    required
                  />
                  <Input
                    id="exp-org"
                    label={$t.forms.organizationLab}
                    bind:value={expOrganization}
                    placeholder="e.g., Bharat Precision Engineering Lab"
                    required
                  />
                </div>
                <div class="three-col">
                  <Input id="exp-loc" label={$t.forms.location} bind:value={expLocation} placeholder="Bengaluru" />
                  <Input id="exp-sy" label={$t.forms.startYear} type="number" bind:value={expStartYear} placeholder="2025" />
                  <Input
                    id="exp-ey"
                    label={$t.forms.endYear}
                    type="number"
                    bind:value={expEndYear}
                    placeholder="2026"
                    disabled={expCurrentlyWorking}
                  />
                </div>
                <Checkbox id="exp-curr" label={$t.forms.currentlyWorking} bind:checked={expCurrentlyWorking} />
                <Input id="exp-url" label={$t.forms.projectOrgUrl} type="url" bind:value={expUrl} placeholder="https://..." />
                <div
                  id="profile-save-experience"
                  class="flex flex-wrap items-center justify-between gap-3 pt-2 {highlightSaveInstruction && isExperienceDirty
                    ? 'rounded-xl bg-amber-50 p-2.5 ring-2 ring-amber-400'
                    : ''}"
                >
                  <div class="flex flex-wrap items-center gap-2">
                    <Button type="submit" variant="primary" loading={savingSection === 'experience'}>
                      {editingExperienceId ? 'Update Experience' : $t.profile.saveChanges}
                    </Button>
                    {#if editingExperienceId}
                      <Button type="button" variant="outline" onclick={resetExperienceForm}>
                        Cancel Edit
                      </Button>
                    {/if}
                  </div>
                  <div class="flex flex-wrap items-center gap-2">
                    {#if prevTabMeta}
                      <Button
                        type="button"
                        variant="ghost"
                        onclick={() => requestTabNavigation(prevTabMeta.id)}
                      >
                        <Icon name="arrow-left" size={14} />
                        <span>Previous</span>
                      </Button>
                    {/if}
                    {#if nextTabMeta}
                      <Button
                        type="button"
                        variant="primary"
                        onclick={() => requestTabNavigation(nextTabMeta.id)}
                      >
                        <span>Next: {nextTabMeta.label}</span>
                        <Icon name="arrow-right" size={14} />
                      </Button>
                    {/if}
                  </div>
                </div>
              </form>
            </Card>
          </div>

          {#if profile.experiences.length > 0}
            <Card>
              <div class="record-list">
                {#each profile.experiences as exp (exp.id)}
                  <div class="record-row">
                    <div>
                      <strong>{exp.title}</strong>
                      <p class="muted">{exp.organization}{exp.location ? ` · ${exp.location}` : ''}</p>
                      <small class="muted">
                        {exp.type.replace(/_/g, ' ')}{exp.employmentType ? ` · ${exp.employmentType.replace(/_/g, ' ')}` : ''} · {exp.startYear ?? '—'} – {exp.currentlyWorkingHere
                          ? 'Present'
                          : (exp.endYear ?? '—')}
                      </small>
                    </div>
                    <div class="record-actions">
                      <Button variant="outline" size="sm" onclick={() => startEditExperience(exp)}>
                        Edit
                      </Button>
                      <Button variant="ghost" size="sm" onclick={() => removeExperience(exp.id)}>
                        {$t.ui.remove}
                      </Button>
                    </div>
                  </div>
                {/each}
              </div>
            </Card>
          {/if}
        </div>

      <!-- TAB 4: EXPERTISE & 90-SKILL CHECKBOX MATRIX -->
      {:else if activeTab === 'expertise'}
        <div class="flex flex-col gap-5">
          <Card title={$t.portfolio.broadDomains} subtitle={$t.ui.expertiseSubtitle}>
            <form class="form-stack" onsubmit={saveExpertise}>
              {#if domainOptions.length > 0}
                <ChipGroup
                  label={$t.forms.broadDomainsUpTo10}
                  options={domainOptions}
                  bind:selected={selectedDomainIds}
                  max={10}
                />
              {/if}
              <div class="two-col">
                <Input
                  id="exp-aoi"
                  label={$t.forms.areasOfInterest}
                  bind:value={areasOfInterestCsv}
                  placeholder="Mechanical Design, Prototyping, Renewable Energy"
                />
                <Input
                  id="exp-tags"
                  label={$t.forms.discoveryTags}
                  bind:value={interestsCsv}
                  placeholder="hardware, cad-design, manufacturing"
                />
              </div>
              <div
                id="profile-save-expertise"
                class="flex flex-wrap items-center justify-between gap-3 pt-2 {highlightSaveInstruction && isExpertiseDomainsDirty
                  ? 'rounded-xl bg-amber-50 p-2.5 ring-2 ring-amber-400'
                  : ''}"
              >
                <Button type="submit" variant="primary" loading={savingSection === 'expertise'}>
                  {$t.profile.saveChanges}
                </Button>
                {#if nextTabMeta}
                  <Button
                    type="button"
                    variant="primary"
                    onclick={() => requestTabNavigation(nextTabMeta.id)}
                  >
                    <span>Next: {nextTabMeta.label}</span>
                    <Icon name="arrow-right" size={14} />
                  </Button>
                {/if}
              </div>
            </form>
          </Card>

          <Card
            title={$t.portfolio.skills}
            subtitle="Select all skills that apply across all 9 categories — multiple selections allowed."
          >
            <div class="flex flex-col gap-4">
              <div class="flex flex-wrap items-center justify-between gap-3">
                <div class="relative flex-1 min-w-[220px]">
                  <span class="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-slate-400">
                    <Icon name="search" size={14} />
                  </span>
                  <input
                    type="search"
                    bind:value={skillFilterQuery}
                    placeholder="Filter skills (e.g., SolidWorks, ANSYS, Prototyping, Patent Research)..."
                    class="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pr-3 pl-9 text-xs text-slate-800 outline-none focus:border-[#6D4AFF] focus:bg-white"
                  />
                </div>
                <Button
                  type="button"
                  variant="primary"
                  size="sm"
                  loading={savingSection === 'skills'}
                  onclick={() => void saveSelectedSkills()}
                >
                  Save Selected Skills
                </Button>
              </div>

              <div class="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
                {#each filteredSkillGroups as group (group.code)}
                  <fieldset class="flex flex-col gap-2 rounded-2xl border border-slate-200 bg-slate-50/50 p-4">
                    <legend class="px-1 text-xs font-extrabold tracking-wide text-[#1E1B4B]">
                      {group.label}
                    </legend>
                    <div class="flex flex-col gap-1.5">
                      {#each group.skills as skillName (skillSelectionKey(group.code, skillName))}
                        {@const checked = selectedSkillKeys.includes(
                          skillSelectionKey(group.code, skillName),
                        )}
                        <label
                          class="flex cursor-pointer items-center gap-2.5 rounded-lg px-2 py-1.5 text-xs font-medium transition {checked
                            ? 'bg-[#F3F0FF] font-semibold text-[#4C1D95]'
                            : 'text-slate-700 hover:bg-white'}"
                        >
                          <input
                            type="checkbox"
                            {checked}
                            onchange={() => toggleSkillSelection(group.code, skillName)}
                            class="h-4 w-4 shrink-0 rounded border-slate-300 accent-[#6D4AFF]"
                          />
                          <span>{skillName}</span>
                        </label>
                      {/each}
                    </div>
                  </fieldset>
                {/each}
              </div>

              <div
                id="profile-save-skills"
                class="flex flex-wrap items-center justify-between gap-3 pt-2 {highlightSaveInstruction && isSkillsDirty
                  ? 'rounded-xl bg-amber-50 p-2.5 ring-2 ring-amber-400'
                  : ''}"
              >
                <Button
                  type="button"
                  variant="primary"
                  loading={savingSection === 'skills'}
                  onclick={() => void saveSelectedSkills()}
                >
                  Save Selected Skills
                </Button>
                <div class="flex flex-wrap items-center gap-2">
                  {#if prevTabMeta}
                    <Button
                      type="button"
                      variant="ghost"
                      onclick={() => requestTabNavigation(prevTabMeta.id)}
                    >
                      <Icon name="arrow-left" size={14} />
                      <span>Previous</span>
                    </Button>
                  {/if}
                  {#if nextTabMeta}
                    <Button
                      type="button"
                      variant="primary"
                      onclick={() => requestTabNavigation(nextTabMeta.id)}
                    >
                      <span>Next: {nextTabMeta.label}</span>
                      <Icon name="arrow-right" size={14} />
                    </Button>
                  {/if}
                </div>
              </div>
            </div>
          </Card>
        </div>

      <!-- TAB 5: + ADDITIONAL INFORMATION (Awards, Achievements, Publications, Patents) -->
      {:else if activeTab === 'additional'}
        <div class="flex flex-col gap-5">
          <Card
            title={editingAdditionalInfoId ? 'Edit Section' : '+ Add Additional Information'}
            subtitle="Choose a preset heading or type your own heading."
          >
            <form class="form-stack" onsubmit={saveAdditionalInfo}>
              <div class="flex flex-wrap gap-1.5">
                {#each ADDITIONAL_INFO_PRESETS as preset (preset)}
                  <button
                    type="button"
                    onclick={() => (addInfoHeading = preset)}
                    class="cursor-pointer rounded-full border px-3 py-1 text-xs font-semibold transition {addInfoHeading ===
                    preset
                      ? 'border-[#6D4AFF] bg-[#6D4AFF] text-white'
                      : 'border-slate-200 bg-slate-50 text-slate-700 hover:border-[#6D4AFF]'}"
                  >
                    + {preset}
                  </button>
                {/each}
              </div>

              <Input
                id="add-info-heading"
                label="Section Heading"
                bind:value={addInfoHeading}
                placeholder="e.g., Awards, Achievements, Publications, Patents"
                required
                maxlength={120}
              />

              <Textarea
                id="add-info-content"
                label="Details"
                bind:value={addInfoContent}
                rows={5}
                maxlength={3000}
                placeholder="List your awards, patents, publications, or key recognitions..."
                required
              />

              <div
                id="profile-save-additional"
                class="flex flex-wrap items-center justify-between gap-3 pt-2 {highlightSaveInstruction && isAdditionalDirty
                  ? 'rounded-xl bg-amber-50 p-2.5 ring-2 ring-amber-400'
                  : ''}"
              >
                <div class="flex flex-wrap items-center gap-2">
                  <Button type="submit" variant="primary" loading={savingSection === 'additional'}>
                    {editingAdditionalInfoId ? 'Update Section' : 'Add Section'}
                  </Button>
                  {#if editingAdditionalInfoId}
                    <Button type="button" variant="outline" onclick={resetAdditionalInfoForm}>
                      Cancel Edit
                    </Button>
                  {/if}
                </div>
                <div class="flex flex-wrap items-center gap-2">
                  {#if prevTabMeta}
                    <Button
                      type="button"
                      variant="ghost"
                      onclick={() => requestTabNavigation(prevTabMeta.id)}
                    >
                      <Icon name="arrow-left" size={14} />
                      <span>Previous</span>
                    </Button>
                  {/if}
                  {#if nextTabMeta}
                    <Button
                      type="button"
                      variant="primary"
                      onclick={() => requestTabNavigation(nextTabMeta.id)}
                    >
                      <span>Next: {nextTabMeta.label}</span>
                      <Icon name="arrow-right" size={14} />
                    </Button>
                  {/if}
                </div>
              </div>
            </form>
          </Card>

          {#if profile.additionalInfo && profile.additionalInfo.length > 0}
            <Card>
              <div class="record-list">
                {#each profile.additionalInfo as item (item.id)}
                  <div class="record-row">
                    <div class="min-w-0 flex-1">
                      <strong class="block text-sm font-bold text-[#1E1B4B]">{item.heading}</strong>
                      <p class="mt-1 whitespace-pre-line text-xs leading-relaxed text-slate-600">
                        {item.content}
                      </p>
                    </div>
                    <div class="record-actions">
                      <Button variant="outline" size="sm" onclick={() => startEditAdditionalInfo(item)}>
                        Edit
                      </Button>
                      <Button variant="ghost" size="sm" onclick={() => removeAdditionalInfo(item.id)}>
                        {$t.ui.remove}
                      </Button>
                    </div>
                  </div>
                {/each}
              </div>
            </Card>
          {/if}
        </div>

      <!-- TAB 6: ACTIVITY BADGES & ACHIEVEMENTS -->
      {:else if activeTab === 'badges'}
        <Card
          title="Activity Badges &amp; Achievements"
          subtitle="Earn badges automatically as you upload images &amp; videos, publish posts, engage with feeds, launch projects, and complete your profile."
        >
          {#if loadingBadges && !badgesSummary}
            <div class="flex justify-center py-8">
              <Spinner label="Evaluating your activity badges..." size="md" />
            </div>
          {:else if badgesSummary}
            <BadgesShowcase summary={badgesSummary} />
          {:else}
            <p class="text-sm text-slate-500">Unable to load badges right now. Please refresh.</p>
          {/if}
          {#if prevTabMeta}
            <div class="mt-5 flex items-center justify-start border-t border-slate-100 pt-4">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onclick={() => requestTabNavigation(prevTabMeta.id)}
              >
                <Icon name="arrow-left" size={14} />
                <span>Previous: {prevTabMeta.label}</span>
              </Button>
            </div>
          {/if}
        </Card>
      {/if}
    </div>
  {/if}
</main>

{#if unsavedDialogTargetTab !== null && unsavedDialogTargetMeta}
  <div
    class="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
    role="dialog"
    aria-modal="true"
    aria-labelledby="profile-unsaved-dialog-title"
    aria-describedby="profile-unsaved-dialog-desc"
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
            <h3 id="profile-unsaved-dialog-title" class="text-base font-extrabold text-[#1E1B4B]">
              Do you want to save your data?
            </h3>
            <p class="text-xs font-semibold text-slate-500">
              Unsaved changes in {activeTabMeta.label}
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

      <div id="profile-unsaved-dialog-desc" class="flex flex-col gap-3 px-5 py-4 text-sm text-slate-700">
        <p class="leading-relaxed">
          You have made changes in <strong class="text-[#1E1B4B]">{activeTabMeta.label}</strong> that have not been saved yet.
        </p>
        <div
          class="flex items-start gap-2.5 rounded-xl border border-[#C4B5FD] bg-[#F5F3FF] px-3.5 py-3 text-xs font-bold text-[#1E1B4B]"
        >
          <Icon name="save" size={16} class="mt-0.5 shrink-0 text-[#5B3DF5]" />
          <span>
            To save your data, stay on this section and click the <span class="text-[#5B3DF5] underline">Save</span> button before moving to the next step.
          </span>
        </div>
        <p class="text-xs text-slate-500">
          Click <strong class="text-[#1E1B4B]">Cancel</strong> to proceed to
          <strong class="text-[#1E1B4B]">{unsavedDialogTargetMeta.label}</strong> without saving.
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

<Footer />

<style>
  .profile-page {
    padding: 1.5rem 1rem calc(5rem + env(safe-area-inset-bottom, 0px));
    flex: 1;
  }

  @media (min-width: 640px) {
    .profile-page {
      padding: 2rem 1.25rem 3.5rem;
    }
  }

  .profile-page__loading {
    min-height: 55vh;
    display: flex;
    align-items: center;
    justify-content: center;
  }

  .profile-stack {
    display: flex;
    flex-direction: column;
    gap: 1.4rem;
  }

  .profile-hero {
    display: flex;
    justify-content: space-between;
    align-items: flex-start;
    flex-wrap: wrap;
    gap: 1.25rem;
  }

  .profile-hero__left {
    display: flex;
    align-items: center;
    gap: 1.1rem;
    flex-wrap: wrap;
  }

  .profile-hero__title-row {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 0.55rem;
  }

  .profile-hero__title-row h1 {
    font-family: var(--font-display);
    font-size: 1.75rem;
  }

  .profile-hero__right {
    display: flex;
    gap: 0.5rem;
    flex-wrap: wrap;
  }

  .profile-hero__progress {
    margin-top: 1.25rem;
    padding-top: 1rem;
    border-top: 1px solid var(--c47-bone);
  }

  .muted {
    color: var(--c47-ash);
    font-size: 0.88rem;
  }

  .headline {
    margin-top: 0.25rem;
    color: var(--c47-ink-soft);
    font-weight: 500;
    font-size: 0.94rem;
  }

  .form-stack {
    display: flex;
    flex-direction: column;
    gap: 1rem;
  }

  .two-col {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 1rem;
  }

  .three-col {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: 1rem;
  }

  .record-list {
    display: flex;
    flex-direction: column;
    gap: 0.85rem;
  }

  .record-row {
    display: flex;
    justify-content: space-between;
    align-items: flex-start;
    gap: 0.75rem;
    padding-bottom: 0.85rem;
    border-bottom: 1px solid var(--c47-bone);
  }

  .record-row:last-child {
    border-bottom: none;
    padding-bottom: 0;
  }

  .record-actions {
    display: flex;
    align-items: center;
    gap: 0.35rem;
    flex-shrink: 0;
  }

  @media (max-width: 640px) {
    .two-col,
    .three-col {
      grid-template-columns: 1fr;
    }
  }
</style>
