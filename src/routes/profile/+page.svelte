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

  // Section 1: Basic Info state
  let name = $state('');
  let handle = $state('');
  let headline = $state('');
  let accountTypes = $state<string[]>(['student']);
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

  const yearOptions = [
    { value: '1', label: '1st Year' },
    { value: '2', label: '2nd Year' },
    { value: '3', label: '3rd Year' },
    { value: '4', label: '4th Year' },
    { value: '5', label: '5th Year' },
    { value: 'graduated', label: 'Graduated' },
  ];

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

  const tabs = $derived<Array<{ id: string; label: string; icon: IconName; count?: number }>>([
    { id: 'basic', label: $t.profile.tabBasic, icon: 'user' },
    {
      id: 'education',
      label: $t.profile.tabEducation,
      icon: 'graduation-cap',
      count: $profileState.profile?.education.length ?? 0,
    },
    {
      id: 'experience',
      label: $t.profile.tabExperience,
      icon: 'briefcase',
      count: $profileState.profile?.experiences.length ?? 0,
    },
    {
      id: 'expertise',
      label: $t.profile.tabExpertise,
      icon: 'sparkles',
      count: $profileState.profile?.skills.length ?? 0,
    },
    {
      id: 'additional',
      label: 'Additional Info',
      icon: 'plus',
      count: $profileState.profile?.additionalInfo?.length ?? 0,
    },
    {
      id: 'badges',
      label: 'Badges',
      icon: 'award',
      count: badgesSummary?.earnedCount ?? 0,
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

  async function handleProfileImageUpload(
    event: Event,
    target: 'avatar' | 'cover',
  ): Promise<void> {
    const input = event.currentTarget as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;

    sectionError = null;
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
        pushToast({
          tone: 'success',
          title: target === 'avatar' ? 'Avatar uploaded' : 'Cover image uploaded',
          message: 'Uploaded successfully. Click Save Changes to persist on your profile.',
        });
      }
    } catch (err) {
      sectionError =
        err instanceof ApiError ? err.message : 'Unable to upload image. Please try again.';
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
      await loadMyProfile();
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
      <!-- Profile Summary Header -->
      <Card surface="paper" padding="lg" elevated>
        <div class="profile-hero">
          <div class="profile-hero__left">
            <Avatar name={profile.name} src={profile.avatarUrl} size="lg" />
            <div>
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

          <div class="profile-hero__right">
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
      </Card>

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

      <Tabs {tabs} bind:activeTab onchange={() => (sectionError = null)} />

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

            {#if occupationOptions.length > 0}
              <ChipGroup
                label={$t.forms.occupations}
                options={occupationOptions}
                bind:selected={occupations}
                max={10}
              />
            {/if}

            {#if occupations.includes('other')}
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
                placeholder="e.g., ABC University"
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

            <div class="three-col">
              <Select
                id="p-year"
                label={$t.forms.yearOfStudy}
                options={yearOptions}
                placeholder="Select year"
                bind:value={yearOfStudy}
              />
              <Input id="p-student-id" label={$t.forms.studentRollId} bind:value={studentId} maxlength={100} />
              <Input id="p-city" label={$t.forms.city} bind:value={city} maxlength={120} />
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

            <div class="two-col">
              <div class="flex flex-col gap-2">
                <Input
                  id="p-avatar"
                  label={$t.forms.avatarImage}
                  type="url"
                  bind:value={avatarUrl}
                  placeholder="https://..."
                />
                <div class="flex items-center gap-2">
                  <input
                    bind:this={avatarFileEl}
                    type="file"
                    accept="image/png,image/jpeg,image/webp,image/gif,image/avif"
                    class="hidden"
                    onchange={(e) => handleProfileImageUpload(e, 'avatar')}
                  />
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    loading={uploadingAvatar}
                    onclick={() => avatarFileEl?.click()}
                  >
                    <Icon name="upload" size={14} />
                    <span>{uploadingAvatar ? $t.ui.uploading : $t.forms.uploadAvatar}</span>
                  </Button>
                </div>
              </div>

              <div class="flex flex-col gap-2">
                <Input
                  id="p-cover"
                  label={$t.forms.coverImage}
                  type="url"
                  bind:value={coverImageUrl}
                  placeholder="https://..."
                />
                <div class="flex items-center gap-2">
                  <input
                    bind:this={coverFileEl}
                    type="file"
                    accept="image/png,image/jpeg,image/webp,image/gif,image/avif"
                    class="hidden"
                    onchange={(e) => handleProfileImageUpload(e, 'cover')}
                  />
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    loading={uploadingCover}
                    onclick={() => coverFileEl?.click()}
                  >
                    <Icon name="upload" size={14} />
                    <span>{uploadingCover ? $t.ui.uploading : $t.forms.uploadCover}</span>
                  </Button>
                </div>
              </div>
            </div>

            <Checkbox
              id="p-open-collab"
              label={$t.forms.openToCollaborations}
              description={$t.ui.openToCollabHint}
              bind:checked={openToCollaborations}
            />

            <div class="form-footer">
              <Button type="submit" variant="primary" loading={savingSection === 'basic'}>
                {$t.ui.saveBasicInfo}
              </Button>
            </div>
          </form>
        </Card>

      <!-- TAB 2: EDUCATION -->
      {:else if activeTab === 'education'}
        <div class="section-grid">
          <Card title="{$t.profile.tabEducation} ({profile.education.length})">
            {#if profile.education.length === 0}
              <p class="muted">{$t.ui.noEducationYet}</p>
            {:else}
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
            {/if}
          </Card>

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
                <div class="form-footer gap-2">
                  {#if editingEducationId}
                    <Button type="button" variant="outline" onclick={resetEducationForm}>
                      Cancel Edit
                    </Button>
                  {/if}
                  <Button type="submit" variant="primary" loading={savingSection === 'education'}>
                    {editingEducationId ? 'Update Education' : $t.profile.saveChanges}
                  </Button>
                </div>
              </form>
            </Card>
          </div>
        </div>

      <!-- TAB 3: EXPERIENCE -->
      {:else if activeTab === 'experience'}
        <div class="section-grid">
          <Card title="{$t.profile.tabExperience} ({profile.experiences.length})">
            {#if profile.experiences.length === 0}
              <p class="muted">{$t.ui.noExperienceYet}</p>
            {:else}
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
            {/if}
          </Card>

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
                <div class="form-footer gap-2">
                  {#if editingExperienceId}
                    <Button type="button" variant="outline" onclick={resetExperienceForm}>
                      Cancel Edit
                    </Button>
                  {/if}
                  <Button type="submit" variant="primary" loading={savingSection === 'experience'}>
                    {editingExperienceId ? 'Update Experience' : $t.profile.saveChanges}
                  </Button>
                </div>
              </form>
            </Card>
          </div>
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
              <div class="form-footer">
                <Button type="submit" variant="primary" loading={savingSection === 'expertise'}>
                  {$t.profile.saveChanges}
                </Button>
              </div>
            </form>
          </Card>

          <Card
            title="{$t.portfolio.skills} ({selectedSkillKeys.length} selected)"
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
                  Save Selected Skills ({selectedSkillKeys.length})
                </Button>
              </div>

              <div class="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
                {#each filteredSkillGroups as group (group.code)}
                  {@const groupSelectedCount = group.skills.filter((s) =>
                    selectedSkillKeys.includes(skillSelectionKey(group.code, s)),
                  ).length}
                  <fieldset class="flex flex-col gap-2 rounded-2xl border border-slate-200 bg-slate-50/50 p-4">
                    <legend class="px-1 text-xs font-extrabold tracking-wide text-[#1E1B4B]">
                      {group.label}
                      {#if groupSelectedCount > 0}
                        <span class="ml-1.5 rounded-full bg-[#6D4AFF] px-2 py-0.5 text-[10px] font-bold text-white">
                          {groupSelectedCount}
                        </span>
                      {/if}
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

              <div class="form-footer">
                <Button
                  type="button"
                  variant="primary"
                  loading={savingSection === 'skills'}
                  onclick={() => void saveSelectedSkills()}
                >
                  Save Selected Skills ({selectedSkillKeys.length})
                </Button>
              </div>
            </div>
          </Card>
        </div>

      <!-- TAB 5: + ADDITIONAL INFORMATION (Awards, Achievements, Publications, Patents) -->
      {:else if activeTab === 'additional'}
        <div class="section-grid">
          <Card
            title="Additional Information ({profile.additionalInfo?.length ?? 0})"
            subtitle="Highlight your awards, achievements, publications, patents, or custom milestones."
          >
            {#if !profile.additionalInfo || profile.additionalInfo.length === 0}
              <p class="muted">
                No additional sections added yet. Use the form to add headings like Awards, Achievements, Publications, or Patents.
              </p>
            {:else}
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
            {/if}
          </Card>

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

              <div class="form-footer gap-2">
                {#if editingAdditionalInfoId}
                  <Button type="button" variant="outline" onclick={resetAdditionalInfoForm}>
                    Cancel Edit
                  </Button>
                {/if}
                <Button type="submit" variant="primary" loading={savingSection === 'additional'}>
                  {editingAdditionalInfoId ? 'Update Section' : 'Add Section'}
                </Button>
              </div>
            </form>
          </Card>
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
        </Card>
      {/if}
    </div>
  {/if}
</main>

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

  .section-grid {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 1.25rem;
    align-items: start;
  }

  .form-footer {
    display: flex;
    justify-content: flex-end;
    padding-top: 0.5rem;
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

  @media (max-width: 900px) {
    .section-grid {
      grid-template-columns: 1fr;
    }
  }

  @media (max-width: 640px) {
    .two-col,
    .three-col {
      grid-template-columns: 1fr;
    }
  }
</style>
