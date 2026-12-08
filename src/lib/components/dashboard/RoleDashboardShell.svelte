<script lang="ts">
  import { onMount } from 'svelte';
  import type { Snippet } from 'svelte';
  import { goto } from '$app/navigation';
  import { ApiError, ensureFreshSession } from '$lib/api/client';
  import { badgesApi, type UserBadgesSummary } from '$lib/api/badges.api';
  import { dashboardApi, type FeedFilterTab, type SuggestedPerson } from '$lib/api/dashboard.api';
  import type { AccountType } from '$lib/api/types';
  import { uploadsApi, type UploadFolder } from '$lib/api/uploads.api';
  import {
    ROLE_DASHBOARD_MAP,
    getDashboardPath,
    resolveDashboardTranslationKey,
  } from '$lib/dashboards/role-dashboards';
  import {
    addProjectMedia,
    authState,
    countryCodeToFlag,
    dashboardState,
    detectUserLocation,
    formatCoordinates,
    formatMediaFileSize,
    geoState,
    getProjectCoverMedia,
    isAuthenticated,
    liveDashboardState,
    loadDashboardFeed,
    loadDashboardOverview,
    loadDashboardWorkspace,
    loadMyInvitations,
    loadMyProfile,
    loadMyProjects,
    profileState,
    publishLiveFeedPost,
    pushToast,
    respondToProjectInvitation,
    setDashboardActiveTab,
    setDashboardSearchQuery,
    shouldShowAds,
    sidebarState,
    submitLivePostComment,
    submitProjectComment,
    t,
    toggleLiveCommentLike,
    toggleLiveCommunity,
    toggleLiveEventRsvp,
    toggleLiveFollowUser,
    toggleLivePostBookmark,
    toggleLivePostLike,
    toggleLivePostRepost,
    toggleProjectLike,
    updateLivePostTags,
    updateProjectTags,
    type ProjectMediaKind,
    type ProjectStatus,
  } from '$lib/stores';
  import WeeklyProgressionBarChart from './WeeklyProgressionBarChart.svelte';
  import InviteContributorModal from './InviteContributorModal.svelte';
  import MediaGalleryGrid from './MediaGalleryGrid.svelte';
  import NetworkModal from './NetworkModal.svelte';
  import ProjectMediaManagerModal from './ProjectMediaManagerModal.svelte';
  import TagPicker from './TagPicker.svelte';
  import {
    Avatar,
    Badge,
    BadgesShowcase,
    Button,
    Card,
    GoogleAdVertical,
    Icon,
    Input,
    ProgressBar,
    Select,
    Spinner,
    Textarea,
    type IconName,
  } from '$ui';

  interface Props {
    role?: AccountType;
    roleModules?: Snippet;
    roleSidebar?: Snippet;
    headerExtra?: Snippet;
  }

  let { role: roleProp, roleModules, roleSidebar, headerExtra }: Props = $props();

  interface PendingUploadMedia {
    tempId: string;
    kind: ProjectMediaKind;
    url: string;
    title: string;
    mimeType: string;
    fileSizeLabel: string;
    isCover: boolean;
  }

  let searchQuery = $state('');
  const activeTab = $derived($sidebarState.activeTab || 'all');
  const isFeedMode = $derived(activeTab === 'posts' || activeTab === 'saved');
  let selectedSector = $state('');
  let showPostComposer = $state(false);
  let managingMediaProjectId = $state<string | null>(null);
  let invitingProjectId = $state<string | null>(null);
  let isPublishingPost = $state(false);
  let respondingInviteId = $state<string | null>(null);
  let myBadges = $state<UserBadgesSummary | null>(null);
  let lastNewProjectTrigger = $state(sidebarState.get().newProjectTrigger);
  let lastNewPostTrigger = $state(sidebarState.get().newPostTrigger);

  // Redesigned YouTube × LinkedIn Feed UI state
  let dislikedPostIds = $state<string[]>([]);
  let expandedBodyPostIds = $state<string[]>([]);
  let openPostMenuId = $state<string | null>(null);
  let autoplayUpNext = $state(true);
  let showAllTrendingTags = $state(false);
  let upcomingEventsVisibleCount = $state(5);
  let suggestedPeopleVisibleCount = $state(5);
  let discoverPeople = $state<SuggestedPerson[]>([]);
  let focusedPostId = $state<string | null>(null);

  $effect(() => {
    const trigger = $sidebarState.newProjectTrigger;
    if (trigger > lastNewProjectTrigger) {
      lastNewProjectTrigger = trigger;
      void goto('/projects/new');
    }
  });

  $effect(() => {
    const trigger = $sidebarState.newPostTrigger;
    if (trigger > lastNewPostTrigger) {
      lastNewPostTrigger = trigger;
      showPostComposer = true;
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  });

  $effect(() => {
    const headerQuery = $sidebarState.searchQuery;
    if (headerQuery !== searchQuery) {
      searchQuery = headerQuery;
      const timer = setTimeout(() => {
        void loadDashboardFeed({ search: headerQuery });
      }, 280);
      return () => clearTimeout(timer);
    }
  });

  // Post Composer state (persisted via POST /api/v1/dashboard/posts)
  let newPostBody = $state('');
  let newPostTagsList = $state<string[]>([]);
  let newPostType = $state<'project_showcase' | 'milestone_update' | 'article' | 'opportunity'>('project_showcase');
  let newPostProjectId = $state('');
  let selectedPostMediaIds = $state<string[]>([]);
  let extraPostUploads = $state<PendingUploadMedia[]>([]);
  let postCoverId = $state<string | null>(null);
  let postFileInputEl = $state<HTMLInputElement | null>(null);

  // Interactive Comments, Inline Tag Editing & Network Modal state
  let expandedCommentPostIds = $state<string[]>([]);
  let commentDrafts = $state<Record<string, string>>({});
  let expandedProjectCommentIds = $state<string[]>([]);
  let projectCommentDrafts = $state<Record<string, string>>({});
  let addingTagProjectId = $state<string | null>(null);
  let projectInlineTagDraft = $state('');
  let addingTagPostId = $state<string | null>(null);
  let postInlineTagDraft = $state('');
  let networkModalTab = $state<'followers' | 'following' | 'discover' | null>(null);

  const feedFilterTabs: ReadonlyArray<{ id: FeedFilterTab; label: string }> = [
    { id: 'for_you', label: 'For You' },
    { id: 'following', label: 'Following' },
    { id: 'trending', label: 'Trending' },
    { id: 'latest', label: 'Latest' },
  ];

  const postTypeOptions = [
    { value: 'project_showcase', label: 'Project Showcase' },
    { value: 'milestone_update', label: 'Milestone Update' },
    { value: 'article', label: 'Build Note / Article' },
  ];

  const statusToneMap: Record<ProjectStatus, 'saffron' | 'moss' | 'neutral' | 'ink'> = {
    idea: 'neutral',
    ongoing: 'saffron',
    in_progress: 'ink',
    completed: 'moss',
  };

  const activeUser = $derived($profileState.profile ?? $authState.user);
  const fullProfile = $derived($profileState.profile);
  const role = $derived<AccountType>(
    roleProp ?? fullProfile?.accountType ?? $authState.user?.accountType ?? 'student',
  );
  const roleConfig = $derived(ROLE_DASHBOARD_MAP[role] ?? ROLE_DASHBOARD_MAP.student);
  const roleCopy = $derived($t.dashboard.roles[resolveDashboardTranslationKey(role)]);
  const completeness = $derived(fullProfile?.completenessPercent ?? 30);
  const overview = $derived($liveDashboardState.overview);
  const allTrendingTags = $derived(overview?.trendingTags ?? []);
  const visibleTrendingTags = $derived(allTrendingTags.slice(0, showAllTrendingTags ? 25 : 5));
  const allUpcomingEvents = $derived(overview?.upcomingEvents ?? []);
  const visibleUpcomingEvents = $derived(allUpcomingEvents.slice(0, upcomingEventsVisibleCount));
  const allSuggestedPeople = $derived.by(() => {
    const merged: SuggestedPerson[] = [];
    const seen = new Set<string>();
    for (const person of overview?.suggestedPeople ?? []) {
      if (seen.has(person.id)) continue;
      seen.add(person.id);
      merged.push(person);
    }
    for (const person of discoverPeople) {
      if (seen.has(person.id)) continue;
      seen.add(person.id);
      merged.push(person);
    }
    return merged;
  });
  const visibleSuggestedPeople = $derived(allSuggestedPeople.slice(0, suggestedPeopleVisibleCount));

  const managingMediaProject = $derived(
    $dashboardState.projects.find((p) => p.id === managingMediaProjectId) ?? null,
  );
  const invitingProject = $derived(
    $dashboardState.projects.find((p) => p.id === invitingProjectId) ?? null,
  );
  const pendingIncomingInvitations = $derived(
    $dashboardState.incomingInvitations.filter((inv) => inv.status === 'pending'),
  );
  const selectedProjectForPost = $derived(
    $dashboardState.projects.find((p) => p.id === newPostProjectId) ?? null,
  );

  // Profile Completion checklist values (clickable -> /profile?tab=... or /onboarding)
  const basicInfoReady = $derived(
    Boolean(
      fullProfile?.headline ||
        fullProfile?.college ||
        fullProfile?.city ||
        (fullProfile?.occupations.length ?? 0) > 0,
    ),
  );
  const educationCount = $derived(fullProfile?.education.length ?? 0);
  const experienceCount = $derived(fullProfile?.experiences.length ?? 0);
  const expertiseSkillsCount = $derived(fullProfile?.skills.length ?? 0);
  const additionalInfoCount = $derived(fullProfile?.additionalInfo?.length ?? 0);
  const onboardingCompleted = $derived(
    Boolean(
      fullProfile &&
        (fullProfile.occupations.length > 0 ||
          Boolean(fullProfile.college) ||
          fullProfile.expertise.broadDomains.length > 0 ||
          fullProfile.completenessPercent >= 50),
    ),
  );

  // Geolocation display
  const detectedCountry = $derived($geoState.country ?? fullProfile?.country ?? null);
  const detectedCountryCode = $derived($geoState.countryCode ?? fullProfile?.countryCode ?? null);
  const detectedLat = $derived($geoState.latitude ?? fullProfile?.latitude ?? null);
  const detectedLng = $derived($geoState.longitude ?? fullProfile?.longitude ?? null);
  const detectedCoordsLabel = $derived(formatCoordinates(detectedLat, detectedLng));

  interface KpiMetricItem {
    id: string;
    label: string;
    value: string;
    delta: string | null;
    icon: IconName;
    iconBg: string;
    href?: string;
    onClick?: () => void;
  }

  // 6 Individual KPI Stat Cards (3 on Row 1, 3 on Row 2 — backed by live API)
  const kpiCards = $derived.by((): KpiMetricItem[] => {
    const m = overview?.metrics;
    const projectsPosted = m?.projectsPosted ?? $dashboardState.projects.length;
    const followersCount = m?.followersCount ?? 0;
    const followingCount = m?.followingCount ?? 0;
    const postViews = m?.postViews ?? 0;
    const likesCount = m?.likesCount ?? 0;
    const additionalSectionsCount = fullProfile?.additionalInfo?.length ?? 0;

    return [
      {
        id: 'projects',
        label: $t.ui.myProjects,
        value: formatCompactNumber(projectsPosted),
        delta: projectsPosted > 0 ? m?.projectsGrowthLabel ?? '+100%' : null,
        icon: 'layers' as IconName,
        iconBg: 'bg-[#F3EEFF] text-[#6D4AFF]',
        href: '/projects',
      },
      {
        id: 'followers',
        label: $t.ui.followers,
        value: formatCompactNumber(followersCount),
        delta: followersCount > 0 ? m?.followersGrowthLabel ?? '+12%' : null,
        icon: 'users' as IconName,
        iconBg: 'bg-[#EEF2FF] text-[#4F46E5]',
        onClick: () => (networkModalTab = 'followers'),
      },
      {
        id: 'following',
        label: $t.ui.following,
        value: formatCompactNumber(followingCount),
        delta: null,
        icon: 'user' as IconName,
        iconBg: 'bg-[#F0F4FF] text-[#3B82F6]',
        onClick: () => (networkModalTab = 'following'),
      },
      {
        id: 'views',
        label: $t.ui.postViews,
        value: formatCompactNumber(postViews),
        delta: postViews > 0 ? m?.postViewsGrowthLabel ?? '+65%' : null,
        icon: 'star' as IconName,
        iconBg: 'bg-[#FFF7E6] text-[#F59E0B]',
        onClick: () => setDashboardActiveTab('posts'),
      },
      {
        id: 'likes',
        label: $t.ui.likes,
        value: formatCompactNumber(likesCount),
        delta: null,
        icon: 'heart' as IconName,
        iconBg: 'bg-[#FFF0F6] text-[#EC4899]',
        onClick: () => setDashboardActiveTab('posts'),
      },
      {
        id: 'additional',
        label: 'Additional Info',
        value: formatCompactNumber(additionalSectionsCount),
        delta: null,
        icon: 'award' as IconName,
        iconBg: 'bg-[#EFF6FF] text-[#2563EB]',
        href: '/profile?tab=additional',
      },
    ];
  });

  const normalizedQuery = $derived(searchQuery.trim().toLowerCase());

  const filteredProjects = $derived(
    $dashboardState.projects.filter((project) => {
      if (selectedSector && project.sector !== selectedSector) return false;
      if (!normalizedQuery) return true;
      return (
        project.title.toLowerCase().includes(normalizedQuery) ||
        project.brief.toLowerCase().includes(normalizedQuery) ||
        project.sector.toLowerCase().includes(normalizedQuery) ||
        project.tags.some((tg) => tg.toLowerCase().includes(normalizedQuery))
      );
    }),
  );

  const filteredOpportunities = $derived(
    $dashboardState.opportunities.filter((opp) => {
      if (selectedSector && opp.sector !== selectedSector) return false;
      if (!normalizedQuery) return true;
      return (
        opp.title.toLowerCase().includes(normalizedQuery) ||
        opp.organization.toLowerCase().includes(normalizedQuery) ||
        opp.sector.toLowerCase().includes(normalizedQuery)
      );
    }),
  );

  const projectSelectOptions = $derived([
    { value: '', label: 'None (General Feed Post)' },
    ...$dashboardState.projects.map((p) => ({
      value: p.id,
      label: `${p.title} (${p.media.length} media)`,
    })),
  ]);

  function formatCompactNumber(num: number): string {
    if (num >= 1_000_000) return `${(num / 1_000_000).toFixed(1)}M`;
    if (num >= 1_000) return `${(num / 1_000).toFixed(1)}K`;
    return String(num);
  }

  function formatRelativeTime(iso: string): string {
    const diffMs = Date.now() - new Date(iso).getTime();
    if (!Number.isFinite(diffMs) || diffMs < 60_000) return 'Just now';
    const mins = Math.floor(diffMs / 60_000);
    if (mins < 60) return `${mins}m ago`;
    const hrs = Math.floor(mins / 60);
    if (hrs < 24) return `${hrs}h ago`;
    const days = Math.floor(hrs / 24);
    return `${days}d ago`;
  }

  function formatLongRelativeTime(iso: string): string {
    const diffMs = Date.now() - new Date(iso).getTime();
    if (!Number.isFinite(diffMs) || diffMs < 60_000) return 'Just now';
    const mins = Math.floor(diffMs / 60_000);
    if (mins < 60) return `${mins} ${mins === 1 ? 'minute' : 'minutes'} ago`;
    const hrs = Math.floor(mins / 60);
    if (hrs < 24) return `${hrs} ${hrs === 1 ? 'hour' : 'hours'} ago`;
    const days = Math.floor(hrs / 24);
    if (days < 7) return `${days} ${days === 1 ? 'day' : 'days'} ago`;
    const weeks = Math.floor(days / 7);
    if (weeks < 5) return `${weeks} ${weeks === 1 ? 'week' : 'weeks'} ago`;
    const months = Math.floor(days / 30);
    return `${months} ${months === 1 ? 'month' : 'months'} ago`;
  }

  function formatFeedPostTitle(post: {
    authorName: string;
    projectTitle: string | null;
    body: string;
  }): string {
    if (post.projectTitle) {
      return `${post.authorName.toUpperCase()} – ${post.projectTitle}`;
    }
    const clean = post.body.replace(/\s+/g, ' ').trim();
    const firstSentence = clean.split(/(?<=[.!?])\s+/)[0] ?? clean;
    const clipped = firstSentence.length > 88 ? `${firstSentence.slice(0, 85).trimEnd()}...` : firstSentence;
    return `${post.authorName.toUpperCase()} – ${clipped}`;
  }

  function toggleDislike(postId: string): void {
    if (dislikedPostIds.includes(postId)) {
      dislikedPostIds = dislikedPostIds.filter((id) => id !== postId);
    } else {
      dislikedPostIds = [...dislikedPostIds, postId];
    }
  }

  function toggleExpandedBody(postId: string): void {
    if (expandedBodyPostIds.includes(postId)) {
      expandedBodyPostIds = expandedBodyPostIds.filter((id) => id !== postId);
    } else {
      expandedBodyPostIds = [...expandedBodyPostIds, postId];
    }
  }

  const orderedFeedPosts = $derived.by(() => {
    const items = $liveDashboardState.feed;
    if (!focusedPostId) return items;
    const picked = items.find((p) => p.id === focusedPostId);
    if (!picked) return items;
    return [picked, ...items.filter((p) => p.id !== focusedPostId)];
  });

  interface UpNextItem {
    id: string;
    kind: 'post' | 'project';
    title: string;
    authorName: string;
    viewsLabel: string;
    timeLabel: string;
    thumbnailUrl: string | null;
    thumbnailKind: 'image' | 'video' | null;
    badgeLabel: string;
    href?: string;
  }

  const upNextQueue = $derived.by<UpNextItem[]>(() => {
    const list: UpNextItem[] = [];
    const leadId = orderedFeedPosts[0]?.id ?? null;

    for (const post of orderedFeedPosts) {
      if (orderedFeedPosts.length > 1 && post.id === leadId) continue;
      const firstMedia = post.media[0] ?? null;
      const isVideo = firstMedia?.kind === 'video';
      list.push({
        id: post.id,
        kind: 'post',
        title: post.projectTitle ?? (post.body.replace(/\s+/g, ' ').trim().slice(0, 68) || 'Research Update'),
        authorName: post.authorName,
        viewsLabel: `${formatCompactNumber(post.viewsCount || post.likesCount * 9 + 120)} views`,
        timeLabel: formatLongRelativeTime(post.createdAt),
        thumbnailUrl: firstMedia?.url ?? null,
        thumbnailKind: firstMedia ? (isVideo ? 'video' : 'image') : null,
        badgeLabel: isVideo ? 'Video' : post.media.length > 1 ? `1/${post.media.length}` : 'Post',
      });
      if (list.length >= 6) break;
    }

    if (list.length < 5) {
      for (const proj of $dashboardState.projects) {
        if (list.some((item) => item.id === proj.id)) continue;
        const cover = getProjectCoverMedia(proj);
        list.push({
          id: proj.id,
          kind: 'project',
          title: proj.title,
          authorName: proj.authorName,
          viewsLabel: `${formatCompactNumber(Math.max(1, (proj.likesCount ?? 0) * 12 + 40))} views`,
          timeLabel: proj.updatedLabel,
          thumbnailUrl: cover?.url ?? null,
          thumbnailKind: cover ? (cover.kind === 'video' ? 'video' : 'image') : null,
          badgeLabel: cover?.kind === 'video' ? 'Video' : proj.sector.slice(0, 10),
          href: `/projects/${proj.id}`,
        });
        if (list.length >= 6) break;
      }
    }

    return list;
  });

  function handleSelectUpNext(item: UpNextItem): void {
    if (item.kind === 'project' && item.href) {
      void goto(item.href);
      return;
    }
    focusedPostId = item.id;
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function formatEventBadge(iso: string): { month: string; day: string } {
    const d = new Date(iso);
    return {
      month: d.toLocaleString('en-US', { month: 'short' }).toUpperCase(),
      day: String(d.getDate()).padStart(2, '0'),
    };
  }

  $effect(() => {
    if (typeof window === 'undefined') return;
    const onOpenProjectComposer = () => {
      void goto('/projects/new');
    };
    const onOpenProjectMedia = () => {
      const firstProject = $dashboardState.projects[0];
      if (firstProject) {
        managingMediaProjectId = firstProject.id;
      } else {
        void goto('/projects/new');
      }
    };
    const onOpenProjectInvite = () => {
      const firstProject = $dashboardState.projects[0];
      if (firstProject) {
        invitingProjectId = firstProject.id;
      } else {
        void goto('/projects/new');
      }
    };
    window.addEventListener('collab47:open-project-composer', onOpenProjectComposer);
    window.addEventListener('collab47:open-project-media', onOpenProjectMedia);
    window.addEventListener('collab47:open-project-invite', onOpenProjectInvite);
    return () => {
      window.removeEventListener('collab47:open-project-composer', onOpenProjectComposer);
      window.removeEventListener('collab47:open-project-media', onOpenProjectMedia);
      window.removeEventListener('collab47:open-project-invite', onOpenProjectInvite);
    };
  });

  $effect(() => {
    if (activeTab === 'saved') {
      void loadDashboardFeed({ bookmarkedOnly: true });
    } else if (activeTab === 'all' || activeTab === 'posts') {
      if ($liveDashboardState.bookmarkedOnly) {
        void loadDashboardFeed({ bookmarkedOnly: false });
      }
    }
  });

  onMount(async () => {
    const hasSession = await ensureFreshSession();
    if (!hasSession) {
      await goto('/login?next=%2Fdashboard');
      return;
    }
    await loadMyProfile();
    setDashboardActiveTab('all');
    void Promise.all([
      loadMyProjects(),
      loadMyInvitations(),
      loadDashboardOverview(),
      loadDashboardWorkspace(),
      loadDashboardFeed({ tab: 'for_you', bookmarkedOnly: false }),
      detectUserLocation(),
      badgesApi
        .getMyBadges()
        .then((b) => {
          myBadges = b;
        })
        .catch(() => null),
      dashboardApi
        .searchPeople()
        .then((people) => {
          discoverPeople = people;
        })
        .catch(() => null),
    ]);
  });

  async function handleSelectFeedTab(tab: FeedFilterTab): Promise<void> {
    if (activeTab !== 'posts') {
      setDashboardActiveTab('posts');
    }
    await loadDashboardFeed({ tab, bookmarkedOnly: false, search: searchQuery });
  }

  async function handleSelectTag(tag: string): Promise<void> {
    const nextTag = $liveDashboardState.selectedTag === tag ? null : tag;
    if (activeTab !== 'posts') {
      setDashboardActiveTab('posts');
    }
    await loadDashboardFeed({ tag: nextTag, bookmarkedOnly: false, search: searchQuery });
  }

  async function sharePublicPostLink(postId: string, authorName: string, body: string): Promise<void> {
    if (typeof window === 'undefined') return;
    const shareUrl = `${window.location.origin}/posts/${postId}`;
    try {
      if (navigator.share) {
        await navigator.share({
          title: `${authorName} on Collab47`,
          text: body.slice(0, 140),
          url: shareUrl,
        });
        return;
      }
    } catch {
      // Fall back to clipboard copy
    }

    try {
      await navigator.clipboard.writeText(shareUrl);
      pushToast({
        tone: 'success',
        title: 'Public link copied!',
        message: 'Anyone can view this post using this link — no Collab47 account required.',
      });
    } catch {
      pushToast({ tone: 'info', title: 'Shareable link', message: shareUrl });
    }
  }

  async function handleSearchSubmit(event: SubmitEvent): Promise<void> {
    event.preventDefault();
    await loadDashboardFeed({ search: searchQuery });
  }

  async function handleRespondDashboardInvite(
    invitationId: string,
    action: 'accept' | 'reject',
  ): Promise<void> {
    respondingInviteId = invitationId;
    try {
      const res = await respondToProjectInvitation(invitationId, action);
      void loadDashboardOverview();
      pushToast({
        tone: action === 'accept' ? 'success' : 'info',
        title: action === 'accept' ? 'Invitation accepted!' : 'Invitation declined',
        message:
          action === 'accept'
            ? `You joined "${res.projectTitle}". It is now visible in your Projects.`
            : `You declined the invitation to "${res.projectTitle}".`,
      });
    } catch (err) {
      pushToast({
        tone: 'error',
        title: 'Unable to update invitation',
        message: err instanceof ApiError ? err.message : 'Please try again.',
      });
    } finally {
      respondingInviteId = null;
    }
  }

  async function uploadFilesToPending(
    files: FileList | null,
    folder: UploadFolder,
    markFirstCover: boolean,
  ): Promise<PendingUploadMedia[]> {
    if (!files || files.length === 0) return [];
    const validFiles = Array.from(files).filter(
      (f) => f.type.startsWith('image/') || f.type.startsWith('video/'),
    );
    if (validFiles.length === 0) return [];

    let results: PendingUploadMedia[] = [];
    try {
      const uploaded = await uploadsApi.uploadFiles(validFiles, folder);
      results = uploaded.map((u, idx) => ({
        tempId: `s3-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
        kind: u.kind as ProjectMediaKind,
        url: u.url,
        title: u.originalName.replace(/\.[^.]+$/, ''),
        mimeType: u.contentType,
        fileSizeLabel: formatMediaFileSize(u.sizeBytes),
        isCover: false,
      }));
    } catch {
      results = validFiles.map((file, idx) => ({
        tempId: `tmp-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
        kind: (file.type.startsWith('video/') ? 'video' : 'image') as ProjectMediaKind,
        url: URL.createObjectURL(file),
        title: file.name.replace(/\.[^.]+$/, ''),
        mimeType: file.type,
        fileSizeLabel: formatMediaFileSize(file.size),
        isCover: false,
      }));
    }

    if (markFirstCover && results.length > 0) {
      const firstImg = results.find((r) => r.kind === 'image');
      if (firstImg) {
        firstImg.isCover = true;
      }
    }
    return results;
  }

  const postSelectedImageIds = $derived.by(() => {
    const ids: string[] = [];
    if (selectedProjectForPost) {
      for (const m of selectedProjectForPost.media) {
        if (m.kind === 'image' && selectedPostMediaIds.includes(m.id)) {
          ids.push(m.id);
        }
      }
    }
    for (const u of extraPostUploads) {
      if (u.kind === 'image') {
        ids.push(u.tempId);
      }
    }
    return ids;
  });

  const postHasCoverImage = $derived(
    postCoverId !== null && postSelectedImageIds.includes(postCoverId),
  );

  async function handleExtraPostFiles(event: Event): Promise<void> {
    const input = event.currentTarget as HTMLInputElement;
    const added = await uploadFilesToPending(input.files, 'posts', false);
    input.value = '';
    if (added.length === 0) return;
    extraPostUploads = [...extraPostUploads, ...added];
    if (!postCoverId || !postSelectedImageIds.includes(postCoverId)) {
      const firstImg = added.find((u) => u.kind === 'image');
      if (firstImg) {
        postCoverId = firstImg.tempId;
      }
    }
  }

  function setPostCover(id: string): void {
    postCoverId = id;
  }

  function removeExtraPostUpload(tempId: string): void {
    const remaining = extraPostUploads.filter((u) => u.tempId !== tempId);
    extraPostUploads = remaining;
    if (postCoverId === tempId) {
      const nextUploadImg = remaining.find((u) => u.kind === 'image');
      const nextReusedImg = selectedProjectForPost?.media.find(
        (m) => m.kind === 'image' && selectedPostMediaIds.includes(m.id),
      );
      postCoverId = nextUploadImg?.tempId ?? nextReusedImg?.id ?? null;
    }
  }

  function togglePostProjectMedia(mediaId: string): void {
    if (selectedPostMediaIds.includes(mediaId)) {
      selectedPostMediaIds = selectedPostMediaIds.filter((id) => id !== mediaId);
      if (postCoverId === mediaId) {
        const nextReusedImg = selectedProjectForPost?.media.find(
          (m) => m.kind === 'image' && selectedPostMediaIds.includes(m.id) && m.id !== mediaId,
        );
        const nextUploadImg = extraPostUploads.find((u) => u.kind === 'image');
        postCoverId = nextReusedImg?.id ?? nextUploadImg?.tempId ?? null;
      }
    } else {
      selectedPostMediaIds = [...selectedPostMediaIds, mediaId];
      const clicked = selectedProjectForPost?.media.find((m) => m.id === mediaId);
      if (clicked?.kind === 'image' && (!postCoverId || !postSelectedImageIds.includes(postCoverId))) {
        postCoverId = mediaId;
      }
    }
  }

  function prefillProjectUpdate(projectId: string, preselectedMediaIds?: string[]): void {
    const project = $dashboardState.projects.find((p) => p.id === projectId);
    newPostProjectId = projectId;
    newPostType = 'project_showcase';
    showPostComposer = true;
    if (preselectedMediaIds && preselectedMediaIds.length > 0) {
      selectedPostMediaIds = [...preselectedMediaIds];
      const firstImg = project?.media.find(
        (m) => m.kind === 'image' && preselectedMediaIds.includes(m.id),
      );
      postCoverId = firstImg?.id ?? null;
    } else if (project && project.media.length > 0) {
      const cover = getProjectCoverMedia(project);
      selectedPostMediaIds = cover ? [cover.id] : [];
      postCoverId = cover?.kind === 'image' ? cover.id : (project.media.find((m) => m.kind === 'image')?.id ?? null);
    } else {
      selectedPostMediaIds = [];
      postCoverId = null;
    }
    setDashboardActiveTab('posts');
    setTimeout(() => {
      const el = document.getElementById('dash-post-body');
      el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      el?.focus();
    }, 50);
  }

  async function handlePublishPost(event: SubmitEvent): Promise<void> {
    event.preventDefault();
    if (!newPostBody.trim() || isPublishingPost) return;

    if (!postHasCoverImage) {
      pushToast({
        tone: 'error',
        title: 'Cover image required',
        message: 'Upload or select at least one image and mark one image as the cover image before publishing your post.',
      });
      return;
    }

    const tags = newPostTagsList.length > 0 ? [...newPostTagsList] : [role];

    const linkedProject = selectedProjectForPost;
    const reused = linkedProject
      ? linkedProject.media
          .filter((m) => selectedPostMediaIds.includes(m.id))
          .map((m) => ({
            kind: m.kind as 'image' | 'video',
            url: m.url,
            title: m.title,
            projectMediaId: m.id,
            isCover: m.kind === 'image' && postCoverId === m.id,
          }))
      : [];

    const extra = extraPostUploads.map((u) => ({
      kind: u.kind as 'image' | 'video',
      url: u.url,
      title: u.title,
      isCover: u.kind === 'image' && postCoverId === u.tempId,
    }));

    const combinedMedia = [...reused, ...extra];
    combinedMedia.sort((a, b) => Number(Boolean(b.isCover)) - Number(Boolean(a.isCover)));

    if (linkedProject && extraPostUploads.length > 0) {
      addProjectMedia(
        linkedProject.id,
        extraPostUploads.map((u) => ({
          kind: u.kind,
          url: u.url,
          title: u.title,
          mimeType: u.mimeType,
          fileSizeLabel: u.fileSizeLabel,
        })),
      );
    }

    isPublishingPost = true;
    try {
      await publishLiveFeedPost({
        postType: newPostType,
        body: newPostBody.trim(),
        attachedProjectId: linkedProject?.id,
        tags,
        media: combinedMedia,
      });

      newPostBody = '';
      newPostTagsList = [];
      newPostProjectId = '';
      selectedPostMediaIds = [];
      extraPostUploads = [];
      postCoverId = null;
      showPostComposer = false;
      pushToast({
        tone: 'success',
        title: 'Post published to feed!',
        message: 'Your update is live and saved to PostgreSQL.',
      });
    } catch (err) {
      pushToast({
        tone: 'error',
        title: 'Failed to publish post',
        message: err instanceof ApiError ? err.message : 'Please check backend API server.',
      });
    } finally {
      isPublishingPost = false;
    }
  }

  function toggleProjectComments(projectId: string): void {
    if (expandedProjectCommentIds.includes(projectId)) {
      expandedProjectCommentIds = expandedProjectCommentIds.filter((id) => id !== projectId);
    } else {
      expandedProjectCommentIds = [...expandedProjectCommentIds, projectId];
    }
  }

  async function handleToggleProjectLike(projectId: string): Promise<void> {
    try {
      await toggleProjectLike(projectId);
      void loadDashboardOverview();
    } catch (err) {
      pushToast({
        tone: 'error',
        title: 'Could not like project',
        message: err instanceof ApiError ? err.message : 'Please try again.',
      });
    }
  }

  async function handleAddProjectComment(event: SubmitEvent, projectId: string): Promise<void> {
    event.preventDefault();
    const text = (projectCommentDrafts[projectId] ?? '').trim();
    if (!text) return;
    try {
      await submitProjectComment(projectId, text);
      projectCommentDrafts = { ...projectCommentDrafts, [projectId]: '' };
      if (!expandedProjectCommentIds.includes(projectId)) {
        expandedProjectCommentIds = [...expandedProjectCommentIds, projectId];
      }
    } catch (err) {
      pushToast({
        tone: 'error',
        title: 'Could not add project comment',
        message: err instanceof ApiError ? err.message : 'Please try again.',
      });
    }
  }

  async function handleAddInlineProjectTag(event: SubmitEvent, projectId: string, existing: string[]): Promise<void> {
    event.preventDefault();
    const raw = projectInlineTagDraft.trim().toLowerCase().replace(/^#+/, '').replace(/\s+/g, '-');
    if (!raw) return;
    try {
      const next = Array.from(new Set([...existing, raw]));
      await updateProjectTags(projectId, next);
      void loadDashboardOverview();
      projectInlineTagDraft = '';
      addingTagProjectId = null;
    } catch (err) {
      pushToast({
        tone: 'error',
        title: 'Could not update project tags',
        message: err instanceof ApiError ? err.message : 'Please try again.',
      });
    }
  }

  async function handleRemoveProjectTag(projectId: string, existing: string[], tagToRemove: string): Promise<void> {
    try {
      await updateProjectTags(
        projectId,
        existing.filter((tg) => tg !== tagToRemove),
      );
      void loadDashboardOverview();
    } catch (err) {
      pushToast({
        tone: 'error',
        title: 'Could not remove tag',
        message: err instanceof ApiError ? err.message : 'Please try again.',
      });
    }
  }

  async function handleAddInlinePostTag(event: SubmitEvent, postId: string, existing: string[]): Promise<void> {
    event.preventDefault();
    const raw = postInlineTagDraft.trim().toLowerCase().replace(/^#+/, '').replace(/\s+/g, '-');
    if (!raw) return;
    try {
      const next = Array.from(new Set([...existing, raw]));
      await updateLivePostTags(postId, next);
      postInlineTagDraft = '';
      addingTagPostId = null;
    } catch (err) {
      pushToast({
        tone: 'error',
        title: 'Could not update post tags',
        message: err instanceof ApiError ? err.message : 'Please try again.',
      });
    }
  }

  async function handleRemovePostTag(postId: string, existing: string[], tagToRemove: string): Promise<void> {
    try {
      await updateLivePostTags(
        postId,
        existing.filter((tg) => tg !== tagToRemove),
      );
    } catch (err) {
      pushToast({
        tone: 'error',
        title: 'Could not remove tag',
        message: err instanceof ApiError ? err.message : 'Please try again.',
      });
    }
  }

  function toggleComments(postId: string): void {
    if (expandedCommentPostIds.includes(postId)) {
      expandedCommentPostIds = expandedCommentPostIds.filter((id) => id !== postId);
    } else {
      expandedCommentPostIds = [...expandedCommentPostIds, postId];
    }
  }

  async function handleAddComment(event: SubmitEvent, postId: string): Promise<void> {
    event.preventDefault();
    const text = (commentDrafts[postId] ?? '').trim();
    if (!text) return;
    try {
      await submitLivePostComment(postId, text);
      commentDrafts = { ...commentDrafts, [postId]: '' };
      if (!expandedCommentPostIds.includes(postId)) {
        expandedCommentPostIds = [...expandedCommentPostIds, postId];
      }
    } catch (err) {
      pushToast({
        tone: 'error',
        title: 'Could not add comment',
        message: err instanceof ApiError ? err.message : 'Please try again.',
      });
    }
  }

  async function handleToggleFollow(targetUserId: string, name: string): Promise<void> {
    try {
      const res = await toggleLiveFollowUser(targetUserId);
      discoverPeople = discoverPeople.map((p) =>
        p.id === targetUserId ? { ...p, isFollowing: res.following } : p,
      );
      pushToast({
        tone: 'success',
        title: res.following ? `Following ${name}` : `Unfollowed ${name}`,
      });
    } catch (err) {
      pushToast({
        tone: 'error',
        title: 'Follow action failed',
        message: err instanceof ApiError ? err.message : 'Please try again.',
      });
    }
  }

  async function handleToggleCommunity(communityId: string, name: string): Promise<void> {
    try {
      const res = await toggleLiveCommunity(communityId);
      pushToast({
        tone: 'success',
        title: res.joined ? `Joined ${name}` : `Left ${name}`,
      });
    } catch (err) {
      pushToast({
        tone: 'error',
        title: 'Community action failed',
        message: err instanceof ApiError ? err.message : 'Please try again.',
      });
    }
  }

  async function handleToggleEventRsvp(eventId: string, title: string): Promise<void> {
    try {
      const res = await toggleLiveEventRsvp(eventId);
      pushToast({
        tone: res.status === 'going' ? 'success' : 'info',
        title: res.status === 'going' ? `RSVP confirmed: ${title}` : `RSVP cancelled: ${title}`,
      });
    } catch (err) {
      pushToast({
        tone: 'error',
        title: 'RSVP failed',
        message: err instanceof ApiError ? err.message : 'Please try again.',
      });
    }
  }
</script>

<svelte:head>
  <title>{roleConfig.title} · Collab47</title>
</svelte:head>

<div class="flex min-h-[calc(100vh-69px)] w-full flex-1 flex-col bg-[#F5F6FB]">
  {#if !$authState.isHydrated || ($profileState.isLoading && !activeUser)}
    <main class="flex min-h-[60vh] w-full flex-1 items-center justify-center">
      <Spinner label={$t.ui.loadingDashboard} size="lg" />
    </main>
  {:else if $isAuthenticated && activeUser}
    <main class="flex w-full flex-1 flex-col gap-4 px-3 py-4 sm:px-5">
      <!-- Pending Project Contributor Invitations Alert Bar -->
      {#if pendingIncomingInvitations.length > 0}
        <section class="flex flex-col gap-2" aria-label="Pending project invitations">
          {#each pendingIncomingInvitations as inv (inv.id)}
            <div class="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#DDD6FE] bg-[#F5F3FF] px-4 py-3 shadow-xs">
              <div class="flex min-w-0 items-center gap-3">
                <Avatar name={inv.inviterName} src={inv.inviterAvatarUrl} size="sm" />
                <div class="min-w-0">
                  <p class="text-sm font-bold text-[#1E1B4B]">
                    {inv.inviterName} invited you to join "{inv.projectTitle}" as {inv.roleTitle}
                  </p>
                  {#if inv.message}
                    <p class="truncate text-xs text-slate-600">"{inv.message}"</p>
                  {/if}
                </div>
              </div>
              <div class="flex shrink-0 items-center gap-2">
                <button
                  type="button"
                  disabled={respondingInviteId !== null}
                  onclick={() => void handleRespondDashboardInvite(inv.id, 'accept')}
                  class="inline-flex cursor-pointer items-center gap-1 rounded-xl bg-gradient-to-r from-[#6366F1] to-[#7C3AED] px-3.5 py-1.5 text-xs font-bold text-white shadow-xs transition hover:brightness-105 disabled:opacity-60"
                >
                  <Icon name="check" size={14} />
                  <span>Accept</span>
                </button>
                <button
                  type="button"
                  disabled={respondingInviteId !== null}
                  onclick={() => void handleRespondDashboardInvite(inv.id, 'reject')}
                  class="inline-flex cursor-pointer items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 transition hover:bg-rose-50 hover:text-rose-600 disabled:opacity-60"
                >
                  <Icon name="x" size={14} />
                  <span>Reject</span>
                </button>
              </div>
            </div>
          {/each}
        </section>
      {/if}

      <!-- Master Outer Layout: Clean Dedicated Feed Mode vs Full Dashboard Analytics Mode -->
      <div
        class="grid grid-cols-1 items-start gap-4 {isFeedMode
          ? 'mx-auto w-full max-w-[1060px] xl:grid-cols-[minmax(0,680px)_300px] xl:justify-center'
          : 'xl:grid-cols-[minmax(0,1fr)_305px]'}"
      >
        <!-- LEFT + CENTER MAIN WORKSPACE -->
        <div class="flex min-w-0 flex-col gap-4">
          {#if !isFeedMode}
          <!-- 1. Six KPI Stat Cards (First 3 in Row 1, Next 3 in Row 2) -->
          <section
            aria-label="Dashboard key metrics"
            class="grid grid-cols-1 gap-3 sm:grid-cols-2 md:grid-cols-3"
          >
            {#each kpiCards as kpi, idx (kpi.id)}
              {#if kpi.href}
                <a
                  href={kpi.href}
                  style="animation-delay: {idx * 45}ms;"
                  class="dash-enter group flex min-w-0 flex-col justify-between gap-2.5 rounded-2xl border border-[#E8EAF6] bg-white p-4 no-underline shadow-[0_2px_10px_rgba(30,27,75,0.04)] transition duration-200 hover:-translate-y-0.5 hover:border-[#C4B5FD] hover:bg-[#FAF9FF] hover:no-underline hover:shadow-[0_10px_24px_rgba(109,74,255,0.10)]"
                >
                  <div class="flex items-start gap-3">
                    <span class="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl transition-transform duration-200 group-hover:scale-105 {kpi.iconBg}">
                      <Icon name={kpi.icon} size={18} />
                    </span>
                    <div class="min-w-0 flex-1">
                      <strong class="block text-xl leading-tight font-extrabold text-[#1E1B4B]">
                        {kpi.value}
                      </strong>
                      <span class="block truncate text-xs font-medium text-slate-500">
                        {kpi.label}
                      </span>
                    </div>
                  </div>
                  <div class="flex items-center justify-between text-[11px] font-bold">
                    {#if kpi.delta}
                      <span class="text-emerald-600">↑ {kpi.delta}</span>
                    {:else}
                      <span></span>
                    {/if}
                    <Icon name="external-link" size={12} class="text-[#6D4AFF]" />
                  </div>
                </a>
              {:else}
                <button
                  type="button"
                  onclick={() => kpi.onClick?.()}
                  style="animation-delay: {idx * 45}ms;"
                  class="dash-enter group flex min-w-0 flex-col justify-between gap-2.5 rounded-2xl border border-[#E8EAF6] bg-white p-4 text-left shadow-[0_2px_10px_rgba(30,27,75,0.04)] transition duration-200 hover:-translate-y-0.5 hover:border-[#C4B5FD] hover:shadow-[0_10px_24px_rgba(109,74,255,0.10)] {kpi.onClick
                    ? 'cursor-pointer hover:bg-[#FAF9FF]'
                    : 'cursor-default'}"
                >
                  <div class="flex items-start gap-3">
                    <span class="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl transition-transform duration-200 group-hover:scale-105 {kpi.iconBg}">
                      <Icon name={kpi.icon} size={18} />
                    </span>
                    <div class="min-w-0 flex-1">
                      <strong class="block text-xl leading-tight font-extrabold text-[#1E1B4B]">
                        {kpi.value}
                      </strong>
                      <span class="block truncate text-xs font-medium text-slate-500">
                        {kpi.label}
                      </span>
                    </div>
                  </div>
                  {#if kpi.delta}
                    <div class="text-right text-[11px] font-bold text-emerald-600">
                      ↑ {kpi.delta}
                    </div>
                  {:else}
                    <div class="h-4"></div>
                  {/if}
                </button>
              {/if}
            {/each}
          </section>
          {/if}

          <!-- 2. Responsive Body: Pure Single-Column Feed in Feed Mode vs 3-Column Analytics Grid in Dashboard Mode -->
          <div
            id="workspace-feed"
            class={isFeedMode
              ? 'flex w-full min-w-0 flex-col gap-4'
              : 'grid grid-cols-1 items-start gap-4 lg:grid-cols-[minmax(0,1fr)_260px] 2xl:grid-cols-[268px_minmax(440px,1fr)_250px]'}
          >
            {#if !isFeedMode}
            <!-- INNER COLUMN 1 (Dashboard Analytics ONLY): Your Progression Weekly Bar Chart + Trending Tags + Following Communities -->
            <div class="order-2 flex min-w-0 flex-col gap-4 2xl:order-1">
              <!-- Your Progression Weekly Bar Chart -->
              <section class="overflow-hidden rounded-2xl border border-slate-200 bg-white p-4 shadow-[0_2px_10px_rgba(15,23,42,0.06)]">
                <div class="mb-3 flex items-center gap-2">
                  <Icon name="bar-chart-up" size={17} class="shrink-0 text-[#6D4AFF]" />
                  <h2 class="truncate text-sm font-extrabold text-slate-950">Your Progression</h2>
                </div>
                <WeeklyProgressionBarChart
                  weeklyProgression={overview?.weeklyProgression}
                  fallbackProjects={overview?.activityBreakdown.totalProjects ?? $dashboardState.projects.length}
                  fallbackPosts={$liveDashboardState.feed.filter((f) => f.authorId === activeUser?.id).length}
                  fallbackMedia={overview?.activityBreakdown.mediaCount ?? $dashboardState.projects.reduce((acc, p) => acc + p.media.length, 0)}
                />
              </section>

              <!-- Trending Tags (Full-width items matching Feeds + View more button) -->
              <section class="w-full rounded-2xl border border-slate-200/80 bg-white p-4 shadow-[0_2px_10px_rgba(15,23,42,0.03)]">
                <div class="mb-3 flex items-center justify-between gap-2">
                  <h2 class="flex items-center gap-1.5 text-[13px] font-extrabold text-slate-900">
                    <Icon name="flame" size={16} class="text-orange-500" />
                    <span>{$t.ui.trendingTags}</span>
                  </h2>
                  {#if $liveDashboardState.selectedTag}
                    <button
                      type="button"
                      onclick={() => void handleSelectTag($liveDashboardState.selectedTag!)}
                      class="cursor-pointer text-[11px] font-bold text-[#6D4AFF] hover:underline"
                    >
                      Clear
                    </button>
                  {/if}
                </div>
                <div class="flex w-full flex-col gap-2">
                  {#each visibleTrendingTags as item (item.tag)}
                    {@const isSelected = $liveDashboardState.selectedTag === item.tag}
                    <button
                      type="button"
                      onclick={() => void handleSelectTag(item.tag)}
                      class="flex w-full cursor-pointer items-center justify-between gap-2 rounded-full border px-4 py-2 text-left text-xs font-semibold transition {isSelected
                        ? 'border-[#7C3AED] bg-[#7C3AED] text-white shadow-2xs'
                        : 'border-[#E6E0FF] bg-[#F8F6FF] text-[#4C2CE5] hover:border-[#C4B5FD] hover:bg-[#EFEAFF]'}"
                    >
                      <span class="min-w-0 flex-1 whitespace-normal break-words leading-snug">
                        #{item.tag}
                      </span>
                      <span class="inline-flex shrink-0 items-center gap-1 text-[10px] opacity-75">
                        <span>{formatCompactNumber(item.count)}</span>
                        <Icon name="arrow-up-right" size={13} />
                      </span>
                    </button>
                  {/each}
                </div>
                {#if allTrendingTags.length > 5}
                  <button
                    type="button"
                    onclick={() => (showAllTrendingTags = !showAllTrendingTags)}
                    class="mt-3 flex w-full cursor-pointer items-center justify-center gap-1 rounded-xl border border-[#E6E0FF] bg-[#FAF9FF] px-3 py-2 text-xs font-bold text-[#7C3AED] transition hover:border-[#C4B5FD] hover:bg-[#F3F1FF] hover:text-[#5B21B6]"
                  >
                    <span>{showAllTrendingTags ? 'Show less' : 'View more'}</span>
                  </button>
                {/if}
              </section>

              <!-- Following Communities (Real PostgreSQL Toggle) -->
              <section class="rounded-2xl border border-[#E8EAF6] bg-white p-4 shadow-[0_2px_10px_rgba(30,27,75,0.04)]">
                <div class="mb-3 flex items-center gap-2">
                  <Icon name="users" size={16} class="text-[#1E1B4B]" />
                  <h2 class="text-sm font-extrabold text-[#1E1B4B]">{$t.ui.followingCommunities}</h2>
                </div>
                <div class="flex flex-col gap-2.5">
                  {#each (overview?.communities ?? []).slice(0, 4) as comm (comm.id)}
                    <div class="flex items-center justify-between gap-2">
                      <div class="flex min-w-0 items-center gap-2.5">
                        <span class="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#1E1B4B] to-[#4C39B8] text-xs font-extrabold text-white">
                          {comm.name.slice(0, 2).toUpperCase()}
                        </span>
                        <div class="min-w-0">
                          <strong class="block truncate text-xs font-bold text-[#1E1B4B]">{comm.name}</strong>
                          <span class="block text-[11px] text-slate-500">
                            {formatCompactNumber(comm.membersCount)} members
                          </span>
                        </div>
                      </div>
                      <button
                        type="button"
                        onclick={() => void handleToggleCommunity(comm.id, comm.name)}
                        aria-label="{comm.isJoined ? 'Leave' : 'Join'} {comm.name}"
                        class="inline-flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-full border text-xs font-bold transition {comm.isJoined
                          ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                          : 'border-slate-200 bg-white text-slate-600 hover:border-[#6D4AFF] hover:text-[#6D4AFF]'}"
                      >
                        <Icon name={comm.isJoined ? 'check' : 'plus'} size={13} />
                      </button>
                    </div>
                  {/each}
                </div>
              </section>

              <!-- Role-Specific Left Column Cards (e.g., 5-Step Living Workbench Checklist) -->
              {#if roleModules}
                <div class="flex min-w-0 flex-col gap-4">
                  {@render roleModules()}
                </div>
              {/if}
            </div>
            {/if}

            <!-- INNER COLUMN 2 (CENTER): Clean Dedicated Feed OR Dashboard Workspace Projects -->
            <div class="{isFeedMode ? 'flex min-w-0 flex-col gap-4' : 'order-1 flex min-w-0 flex-col gap-4 lg:row-span-2 2xl:order-2 2xl:row-span-1'}">
              {#if isFeedMode}
                <!-- Dedicated Feed Header Bar (Clean Instagram/LinkedIn Style) -->
                <div class="flex flex-col gap-3 rounded-2xl border border-[#E8EAF6] bg-white p-3.5 shadow-[0_2px_10px_rgba(30,27,75,0.04)]">
                  <div class="flex flex-wrap items-center justify-between gap-2">
                    <div class="flex flex-wrap items-center gap-1.5">
                      {#if activeTab === 'saved'}
                        <span class="rounded-full bg-gradient-to-r from-[#6366F1] to-[#8B5CF6] px-3.5 py-1.5 text-xs font-bold text-white shadow-xs">
                          Bookmarks &amp; Saved
                        </span>
                        <button
                          type="button"
                          onclick={() => setDashboardActiveTab('posts')}
                          class="cursor-pointer rounded-full px-3 py-1.5 text-xs font-semibold text-slate-600 hover:bg-[#F3F1FF] hover:text-[#5B3DF5]"
                        >
                          All Feed
                        </button>
                      {:else}
                        {#each feedFilterTabs as tab (tab.id)}
                          {@const active = $liveDashboardState.feedTab === tab.id}
                          <button
                            type="button"
                            onclick={() => void handleSelectFeedTab(tab.id)}
                            class="cursor-pointer rounded-full px-3.5 py-1.5 text-xs font-bold transition {active
                              ? 'bg-gradient-to-r from-[#6366F1] via-[#7C3AED] to-[#8B5CF6] text-white shadow-xs'
                              : 'text-slate-600 hover:bg-[#F3F1FF] hover:text-[#5B3DF5]'}"
                          >
                            {tab.label}
                          </button>
                        {/each}
                      {/if}
                    </div>

                    <button
                      type="button"
                      onclick={() => (showPostComposer = !showPostComposer)}
                      class="inline-flex cursor-pointer items-center gap-1 rounded-xl bg-gradient-to-r from-[#6366F1] to-[#8B5CF6] px-3.5 py-1.5 text-xs font-bold text-white shadow-xs transition hover:brightness-105"
                    >
                      <Icon name="plus" size={13} />
                      <span>New Post</span>
                    </button>
                  </div>

                  <form class="flex items-center gap-2" onsubmit={handleSearchSubmit}>
                    <div class="relative flex-1">
                      <span class="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-slate-400">
                        <Icon name="search" size={14} />
                      </span>
                      <input
                        type="search"
                        bind:value={searchQuery}
                        placeholder="Search feed posts, #tags, people..."
                        class="w-full rounded-xl border border-[#E8EAF6] bg-[#F8F9FE] py-2 pr-3 pl-9 text-xs text-slate-800 placeholder:text-slate-400 focus:border-[#6D4AFF] focus:bg-white focus:outline-none"
                      />
                    </div>
                    <button
                      type="submit"
                      class="cursor-pointer rounded-xl bg-[#F3F1FF] px-3 py-2 text-xs font-bold text-[#5B3DF5] hover:bg-[#E7E3FF]"
                    >
                      Search
                    </button>
                  </form>
                </div>
              {:else}
                <!-- Dashboard Analytics Mode Header Bar (Projects + Quick Feed Link) -->
                <div class="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#E8EAF6] bg-white px-4 py-3.5 shadow-[0_2px_10px_rgba(30,27,75,0.04)]">
                  <div>
                    <h2 class="text-sm font-extrabold text-[#1E1B4B]">
                      {$t.ui.myProjects} ({filteredProjects.length})
                    </h2>
                    <p class="text-[11px] text-slate-500">
                      Manage your hardware builds, drafts, and contributor invitations
                    </p>
                  </div>
                  <div class="flex flex-wrap items-center gap-2">
                    <a
                      href="/feeds"
                      class="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[#DDD6FE] bg-[#F5F3FF] px-3 py-1.5 text-xs font-bold text-[#5B3DF5] no-underline transition hover:bg-[#EDE9FE] hover:no-underline"
                    >
                      <Icon name="message-square" size={13} />
                      <span>Open Feed</span>
                    </a>
                    <a
                      href="/projects/new"
                      class="inline-flex items-center gap-1 rounded-xl bg-gradient-to-r from-[#6366F1] to-[#8B5CF6] px-3.5 py-1.5 text-xs font-bold text-white no-underline shadow-xs transition hover:brightness-105 hover:no-underline"
                    >
                      <Icon name="plus" size={13} />
                      <span>{$t.dashboard.addProject}</span>
                    </a>
                  </div>
                </div>
              {/if}

              <!-- Collapsible Post Composer (Persisted via POST /api/v1/dashboard/posts) -->
              {#if showPostComposer}
                <div class="dash-slide-down rounded-2xl border border-[#DDD6FE] bg-white p-4 shadow-sm">
                  <form class="flex flex-col gap-3" onsubmit={handlePublishPost}>
                    <div class="flex items-center justify-between">
                      <div class="flex items-center gap-2.5">
                        <Avatar name={activeUser.name} src={activeUser.avatarUrl} size="sm" />
                        <strong class="text-xs font-extrabold text-[#1E1B4B]">{$t.ui.shareBuildUpdate}</strong>
                      </div>
                      <button type="button" class="cursor-pointer text-xs text-slate-400 hover:text-slate-700" onclick={() => (showPostComposer = false)}>
                        <Icon name="x" size={15} />
                      </button>
                    </div>

                    <div class="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                      <Select id="dash-post-type" label={$t.forms.postType} options={postTypeOptions} bind:value={newPostType} />
                      <Select id="dash-post-project" label={$t.forms.attachProject} options={projectSelectOptions} bind:value={newPostProjectId} />
                    </div>

                    {#if selectedProjectForPost && selectedProjectForPost.media.length > 0}
                      <div class="rounded-xl border border-[#E8EAF6] bg-[#FAF9FF] p-2.5">
                        <span class="mb-2 block text-[11px] font-bold text-[#5B3DF5]">
                          Reuse media from "{selectedProjectForPost.title}" ({selectedPostMediaIds.length} selected)
                        </span>
                        <div class="grid grid-cols-2 gap-2 sm:grid-cols-3">
                          {#each selectedProjectForPost.media as m (m.id)}
                            {@const picked = selectedPostMediaIds.includes(m.id)}
                            {@const isPostCover = picked && m.kind === 'image' && postCoverId === m.id}
                            <div class="overflow-hidden rounded-lg border bg-white {isPostCover ? 'border-[#6D4AFF] ring-2 ring-[#6D4AFF]/30' : picked ? 'border-[#A78BFA]' : 'border-slate-200 opacity-80'}">
                              <button
                                type="button"
                                onclick={() => togglePostProjectMedia(m.id)}
                                class="relative block aspect-video w-full cursor-pointer overflow-hidden bg-slate-900"
                              >
                                {#if m.kind === 'video'}
                                  <!-- svelte-ignore a11y_media_has_caption -->
                                  <video src={m.url} muted preload="metadata" class="h-full w-full object-cover"></video>
                                {:else}
                                  <img src={m.url} alt={m.title} class="h-full w-full object-cover" />
                                {/if}
                                {#if isPostCover}
                                  <span class="absolute top-1 left-1 rounded bg-emerald-600 px-1.5 py-0.5 text-[9px] font-extrabold text-white">
                                    COVER
                                  </span>
                                {/if}
                              </button>
                              {#if picked && m.kind === 'image'}
                                <div class="flex items-center justify-between px-1.5 py-1 text-[10px]">
                                  {#if isPostCover}
                                    <span class="font-bold text-emerald-600">Cover Image</span>
                                  {:else}
                                    <button type="button" class="cursor-pointer font-bold text-[#6D4AFF] hover:underline" onclick={() => setPostCover(m.id)}>
                                      Mark as Cover
                                    </button>
                                  {/if}
                                </div>
                              {/if}
                            </div>
                          {/each}
                        </div>
                      </div>
                    {/if}

                    <Textarea
                      id="dash-post-body"
                      label={$t.forms.whatAreYouBuilding}
                      bind:value={newPostBody}
                      rows={3}
                      maxlength={1500}
                      placeholder="Share your latest prototype, benchmark, demo video, or open collaboration call..."
                    />

                    <TagPicker
                      label={$t.forms.postTags}
                      bind:tags={newPostTagsList}
                      placeholder="Type tag & press Enter (ai, webdev, buildinpublic)"
                    />

                    <!-- Post Media Gallery & Mandatory Cover Image Picker -->
                    <div class="flex flex-col gap-2.5 rounded-xl border {postHasCoverImage ? 'border-[#E8EAF6] bg-[#FAF9FF]' : 'border-amber-200 bg-amber-50/40'} p-3">
                      <div class="flex flex-wrap items-center justify-between gap-2">
                        <div class="flex flex-wrap items-center gap-2">
                          <span class="text-xs font-bold text-[#1E1B4B]">
                            {$t.ui.projectPhotosVideos} ({extraPostUploads.length + selectedPostMediaIds.length}) *
                          </span>
                          {#if postHasCoverImage}
                            <span class="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-700">
                              Cover Image Selected
                            </span>
                          {:else}
                            <span class="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800">
                              Cover Image Required
                            </span>
                          {/if}
                        </div>
                        <input
                          bind:this={postFileInputEl}
                          type="file"
                          accept="image/jpeg,image/png,image/webp,image/gif,image/avif,video/mp4,video/webm,video/quicktime,.jpg,.jpeg,.png,.webp,.gif,.avif,.mp4,.webm,.mov"
                          multiple
                          class="hidden"
                          onchange={handleExtraPostFiles}
                        />
                        <Button variant="outline" size="sm" onclick={() => postFileInputEl?.click()}>
                          <Icon name="upload" size={13} />
                          <span>{$t.forms.uploadMedia}</span>
                        </Button>
                      </div>
                      <p class="text-[11px] leading-relaxed text-slate-500">
                        {$t.ui.supportedMediaFormats} Add multiple images and mark one image as the <strong>Cover Image</strong>.
                      </p>

                      {#if extraPostUploads.length > 0}
                        <div class="grid grid-cols-2 gap-2 sm:grid-cols-4">
                          {#each extraPostUploads as item (item.tempId)}
                            {@const isCover = item.kind === 'image' && postCoverId === item.tempId}
                            <div class="overflow-hidden rounded-xl border bg-white {isCover ? 'border-[#6D4AFF] ring-2 ring-[#6D4AFF]/25' : 'border-slate-200'}">
                              <div class="relative aspect-video bg-slate-900">
                                {#if item.kind === 'video'}
                                  <!-- svelte-ignore a11y_media_has_caption -->
                                  <video src={item.url} muted playsinline preload="metadata" class="h-full w-full object-cover"></video>
                                {:else}
                                  <img src={item.url} alt={item.title} class="h-full w-full object-cover" />
                                {/if}
                                {#if isCover}
                                  <span class="absolute top-1 left-1 rounded bg-emerald-600 px-1.5 py-0.5 text-[9px] font-extrabold text-white">
                                    COVER
                                  </span>
                                {/if}
                              </div>
                              <div class="flex items-center justify-between p-1.5 text-[10px]">
                                {#if item.kind === 'video'}
                                  <span class="font-semibold text-slate-500">Video</span>
                                {:else if isCover}
                                  <span class="font-bold text-emerald-600">Cover Image</span>
                                {:else}
                                  <button type="button" class="cursor-pointer font-bold text-[#6D4AFF] hover:underline" onclick={() => setPostCover(item.tempId)}>
                                    Mark as Cover
                                  </button>
                                {/if}
                                <button type="button" class="cursor-pointer font-semibold text-rose-600 hover:underline" onclick={() => removeExtraPostUpload(item.tempId)}>
                                  {$t.ui.remove}
                                </button>
                              </div>
                            </div>
                          {/each}
                        </div>
                      {/if}
                    </div>

                    <div class="flex justify-end">
                      <button
                        type="submit"
                        disabled={isPublishingPost || !newPostBody.trim() || !postHasCoverImage}
                        class="shrink-0 cursor-pointer rounded-xl bg-gradient-to-r from-[#6366F1] to-[#8B5CF6] px-5 py-2 text-xs font-bold text-white shadow-xs disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        {isPublishingPost ? $t.ui.publishing : $t.ui.publishPostBtn}
                      </button>
                    </div>
                  </form>
                </div>
              {/if}

              <!-- MY PROJECTS VIEW (Dashboard Mode: User's Own + Accepted Contributor Projects) -->
              {#if !isFeedMode}
                <div class="flex flex-col gap-3.5">
                  {#if $dashboardState.projectsLoading && !$dashboardState.projectsLoaded}
                    <div class="flex justify-center rounded-2xl border border-[#E8EAF6] bg-white py-10">
                      <Spinner label="Loading your projects..." size="md" />
                    </div>
                  {:else if filteredProjects.length === 0}
                    <div class="flex flex-col items-center gap-3 rounded-2xl border border-[#E8EAF6] bg-white px-6 py-10 text-center">
                      <span class="inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-[#F3F1FF] text-[#6D4AFF]">
                        <Icon name="folder-open" size={24} />
                      </span>
                      <div>
                        <h3 class="text-base font-extrabold text-[#1E1B4B]">
                          You haven't posted or joined any projects yet
                        </h3>
                        <p class="mt-1 max-w-md text-xs text-slate-500">
                          Only projects you create or join via contributor invitations appear here.
                          Start your first project and invite teammates by email.
                        </p>
                      </div>
                      <a
                        href="/projects/new"
                        class="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#6366F1] via-[#7C3AED] to-[#8B5CF6] px-4 py-2 text-xs font-bold text-white no-underline shadow-sm hover:brightness-105 hover:no-underline"
                      >
                        <Icon name="plus" size={14} />
                        <span>Create Your First Project</span>
                      </a>
                    </div>
                  {:else}
                    {#each filteredProjects as project (project.id)}
                      {@const coverMedia = getProjectCoverMedia(project)}
                      {@const isProjectAuthor =
                        project.canEdit ??
                        (project.authorId
                          ? project.authorId === activeUser.id
                          : project.membershipRole === 'owner')}
                      {@const projectCaption = project.brief || project.title}
                      {@const projectCommentsOpen = expandedProjectCommentIds.includes(project.id)}
                      {@const latestProjectComment =
                        project.comments && project.comments.length > 0
                          ? project.comments[project.comments.length - 1]
                          : null}
                      <!-- Instagram-Style Project Card (Without Title) -->
                      <article class="group overflow-hidden rounded-2xl border border-[#E8EAF6] bg-white shadow-[0_2px_12px_rgba(30,27,75,0.05)] transition duration-200 hover:border-[#C4B5FD] hover:shadow-[0_10px_28px_rgba(109,74,255,0.08)]">
                        <!-- 1. Compact Creator Header Row -->
                        <div class="flex items-center justify-between gap-3 px-4 py-3">
                          <a
                            href={`/u/${project.authorHandle}`}
                            class="flex min-w-0 items-center gap-2.5 no-underline hover:no-underline"
                          >
                            <Avatar
                              name={project.authorName}
                              src={project.authorId === activeUser.id ? activeUser.avatarUrl : project.authorAvatarUrl}
                              size="sm"
                              ring
                            />
                            <div class="min-w-0">
                              <div class="flex flex-wrap items-center gap-1.5">
                                <strong class="truncate text-[13px] font-bold text-slate-900">
                                  {project.authorName}
                                </strong>
                                <span class="text-xs font-medium text-slate-400">
                                  · {project.updatedLabel}
                                </span>
                                {#if project.isDraft}
                                  <span class="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800">
                                    Draft
                                  </span>
                                {/if}
                              </div>
                              <span class="block truncate text-[11px] text-slate-500">
                                {project.sector} · {project.contributorsCount} contributor{project.contributorsCount === 1 ? '' : 's'}
                              </span>
                            </div>
                          </a>

                          <div class="flex shrink-0 items-center gap-1.5">
                            {#if isProjectAuthor}
                              <a
                                href={`/projects/${project.id}/edit`}
                                class="inline-flex cursor-pointer items-center gap-1 rounded-full bg-[#F5F3FF] px-2.5 py-1 text-[11px] font-bold text-[#5B3DF5] no-underline transition hover:bg-[#EDE9FE] hover:no-underline"
                              >
                                <span>{project.isDraft ? 'Resume' : 'Edit'}</span>
                              </a>
                              <button
                                type="button"
                                onclick={() => (invitingProjectId = project.id)}
                                title="Invite contributors"
                                class="inline-flex cursor-pointer items-center gap-1 rounded-full border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-bold text-slate-700 transition hover:border-[#C4B5FD] hover:text-[#5B3DF5]"
                              >
                                <Icon name="users" size={12} />
                                <span class="hidden sm:inline">Invite</span>
                              </button>
                              <button
                                type="button"
                                onclick={() => (managingMediaProjectId = project.id)}
                                title="Manage project media"
                                class="inline-flex cursor-pointer items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50/70 px-2.5 py-1 text-[11px] font-bold text-emerald-700 transition hover:bg-emerald-100"
                              >
                                <Icon name="image" size={12} />
                                <span class="hidden sm:inline">Media</span>
                              </button>
                            {:else}
                              <a
                                href={`/projects/${project.id}`}
                                class="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-bold text-slate-700 no-underline transition hover:border-[#C4B5FD] hover:text-[#6D4AFF] hover:no-underline"
                              >
                                <span>View</span>
                              </a>
                            {/if}
                          </div>
                        </div>

                        <!-- 2. Full-Bleed Edge-to-Edge Media Stage -->
                        <div class="relative aspect-[4/3] w-full overflow-hidden border-y border-slate-100 bg-[#0E0720] sm:aspect-[16/10]">
                          {#if coverMedia}
                            {#if coverMedia.kind === 'video'}
                              <!-- svelte-ignore a11y_media_has_caption -->
                              <video
                                src={coverMedia.url}
                                controls
                                playsinline
                                preload="metadata"
                                class="h-full w-full bg-black object-cover"
                              ></video>
                            {:else}
                              <a href={`/projects/${project.id}`} class="block h-full w-full no-underline">
                                <img
                                  src={coverMedia.url}
                                  alt={coverMedia.title}
                                  class="h-full w-full object-cover transition duration-500 group-hover:scale-[1.015]"
                                />
                              </a>
                            {/if}
                          {:else}
                            <a
                              href={`/projects/${project.id}`}
                              class="flex h-full w-full flex-col items-center justify-center gap-2 bg-gradient-to-br from-[#1E1B4B] via-[#4C1D95] to-[#7C3AED] text-white/85 no-underline"
                            >
                              <Icon name="rocket" size={34} />
                              <span class="text-xs font-bold tracking-wide uppercase text-purple-100/90">
                                {project.sector}
                              </span>
                            </a>
                          {/if}

                          {#if project.media.length > 1}
                            <span class="pointer-events-none absolute top-3 right-3 rounded-full bg-black/70 px-2.5 py-0.5 text-[11px] font-bold tabular-nums text-white backdrop-blur-md">
                              1 / {project.media.length}
                            </span>
                          {/if}
                        </div>

                        <!-- 3. Instagram Action Row + Inline Author & Caption (No Title) + Comments -->
                        <div class="flex flex-col gap-2.5 px-4 pt-3 pb-4">
                          <div class="flex items-center justify-between gap-2 text-slate-900">
                            <div class="flex items-center gap-4">
                              <button
                                type="button"
                                onclick={() => void handleToggleProjectLike(project.id)}
                                aria-label={project.isLiked ? 'Unlike project' : 'Like project'}
                                class="inline-flex cursor-pointer items-center gap-1.5 text-[13px] font-semibold transition active:scale-90 {project.isLiked
                                  ? 'text-rose-500'
                                  : 'text-slate-900 hover:text-rose-500'}"
                              >
                                <Icon name="heart" size={20} />
                                <span class="tabular-nums">{project.likesCount ?? 0}</span>
                              </button>
                              <button
                                type="button"
                                onclick={() => toggleProjectComments(project.id)}
                                aria-label="Toggle comments"
                                class="inline-flex cursor-pointer items-center gap-1.5 text-[13px] font-semibold transition {projectCommentsOpen
                                  ? 'text-[#6D28D9]'
                                  : 'text-slate-900 hover:text-[#6D28D9]'}"
                              >
                                <Icon name="message-square" size={19} />
                                <span class="tabular-nums">{project.commentsCount ?? project.comments?.length ?? 0}</span>
                              </button>
                              <button
                                type="button"
                                onclick={() => prefillProjectUpdate(project.id)}
                                aria-label="Share project update to feed"
                                title="Share project update to feed"
                                class="inline-flex cursor-pointer items-center text-slate-900 transition hover:text-[#6D28D9]"
                              >
                                <Icon name="send" size={19} />
                              </button>
                            </div>

                            <a
                              href={`/projects/${project.id}`}
                              aria-label="Open project"
                              title="Open project"
                              class="inline-flex items-center text-slate-900 no-underline transition hover:text-[#6D28D9] hover:no-underline"
                            >
                              <Icon name="bookmark" size={20} />
                            </a>
                          </div>

                          <!-- Inline Bold Author + Caption (Instagram Style — No Title) -->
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
                              {projectCaption}
                            </a>
                          </p>

                          <!-- Interactive Project Hashtags (Author Only; Read-Only for Viewers) -->
                          {#if project.tags.length > 0 || isProjectAuthor}
                            <div class="flex flex-wrap items-center gap-1.5">
                              {#each project.tags as tag (tag)}
                                <span class="inline-flex items-center gap-1 rounded-full bg-[#F5F3FF] px-2.5 py-0.5 text-[11px] font-semibold text-[#6D28D9]">
                                  <span>#{tag}</span>
                                  {#if isProjectAuthor}
                                    <button
                                      type="button"
                                      onclick={() => void handleRemoveProjectTag(project.id, project.tags, tag)}
                                      aria-label="Remove tag {tag}"
                                      class="cursor-pointer rounded-full p-0.5 text-[#6D28D9]/60 hover:bg-[#6D28D9]/15 hover:text-[#6D28D9]"
                                    >
                                      <Icon name="x" size={10} />
                                    </button>
                                  {/if}
                                </span>
                              {/each}
                              {#if isProjectAuthor}
                                {#if addingTagProjectId === project.id}
                                  <form
                                    class="inline-flex items-center gap-1"
                                    onsubmit={(e) => void handleAddInlineProjectTag(e, project.id, project.tags)}
                                  >
                                    <input
                                      type="text"
                                      bind:value={projectInlineTagDraft}
                                      placeholder="new tag..."
                                      class="w-24 rounded-full border border-[#C4B5FD] bg-white px-2.5 py-0.5 text-[11px] focus:border-[#6D4AFF] focus:outline-none"
                                    />
                                    <button
                                      type="submit"
                                      class="cursor-pointer rounded-full bg-[#6D4AFF] px-2 py-0.5 text-[10px] font-bold text-white"
                                    >
                                      Add
                                    </button>
                                    <button
                                      type="button"
                                      onclick={() => {
                                        addingTagProjectId = null;
                                        projectInlineTagDraft = '';
                                      }}
                                      class="cursor-pointer text-[10px] text-slate-400 hover:text-slate-600"
                                    >
                                      Cancel
                                    </button>
                                  </form>
                                {:else}
                                  <button
                                    type="button"
                                    onclick={() => {
                                      addingTagProjectId = project.id;
                                      projectInlineTagDraft = '';
                                    }}
                                    class="inline-flex cursor-pointer items-center gap-0.5 rounded-full border border-dashed border-[#C4B5FD] px-2 py-0.5 text-[10px] font-bold text-[#6D4AFF] hover:bg-[#F3F1FF]"
                                  >
                                    <Icon name="plus" size={10} />
                                    <span>Add Tag</span>
                                  </button>
                                {/if}
                              {/if}
                            </div>
                          {/if}

                          <!-- Inline Latest Comment Preview (When Collapsed) -->
                          {#if !projectCommentsOpen && latestProjectComment}
                            <div class="space-y-1 text-[13px] leading-snug text-slate-700">
                              {#if (project.commentsCount ?? project.comments?.length ?? 0) > 1}
                                <button
                                  type="button"
                                  onclick={() => toggleProjectComments(project.id)}
                                  class="block cursor-pointer text-xs font-medium text-slate-400 hover:text-slate-700"
                                >
                                  View all {project.commentsCount ?? project.comments?.length ?? 0} comments
                                </button>
                              {/if}
                              <p class="truncate">
                                <a
                                  href={`/u/${latestProjectComment.authorHandle}`}
                                  class="mr-1.5 font-bold text-slate-900 no-underline hover:text-[#6D28D9] hover:no-underline"
                                >
                                  {latestProjectComment.authorName}
                                </a>
                                <span>{latestProjectComment.body}</span>
                              </p>
                            </div>
                          {/if}

                          <!-- Threaded Project Comments -->
                          {#if projectCommentsOpen}
                            <div class="flex flex-col gap-2 rounded-xl bg-[#F8F9FE] p-3">
                              {#each project.comments ?? [] as cmt (cmt.id)}
                                <div class="flex flex-col gap-1 rounded-lg bg-white px-3 py-2 text-xs shadow-2xs">
                                  <div class="flex items-center justify-between gap-2">
                                    <a
                                      href={`/u/${cmt.authorHandle}`}
                                      class="inline-flex min-w-0 items-center gap-2 no-underline hover:no-underline"
                                    >
                                      <Avatar name={cmt.authorName} src={cmt.authorAvatarUrl} size="xs" />
                                      <strong class="truncate text-[#1E1B4B] hover:text-[#6D4AFF]">{cmt.authorName}</strong>
                                    </a>
                                    <span class="shrink-0 text-[10px] text-slate-400">{formatRelativeTime(cmt.createdAt)}</span>
                                  </div>
                                  <p class="pl-8 text-slate-600">{cmt.body}</p>
                                </div>
                              {/each}
                              <form class="flex gap-2" onsubmit={(e) => void handleAddProjectComment(e, project.id)}>
                                <input
                                  type="text"
                                  value={projectCommentDrafts[project.id] ?? ''}
                                  oninput={(e) =>
                                    (projectCommentDrafts = { ...projectCommentDrafts, [project.id]: e.currentTarget.value })}
                                  placeholder="Add a comment..."
                                  class="flex-1 rounded-full border border-[#E8EAF6] bg-white px-3.5 py-1.5 text-xs focus:border-[#6D4AFF] focus:outline-none"
                                />
                                <button
                                  type="submit"
                                  class="cursor-pointer rounded-full bg-[#6D4AFF] px-3.5 py-1.5 text-xs font-bold text-white"
                                >
                                  Post
                                </button>
                              </form>
                            </div>
                          {/if}
                        </div>
                      </article>
                    {/each}
                  {/if}
                </div>

              <!-- SOCIAL FEED VIEW (Dedicated Clean Feed Mode: Real PostgreSQL Feed Posts) -->
              {:else}
                {#if $liveDashboardState.feedLoading && $liveDashboardState.feed.length === 0}
                  <div class="flex justify-center rounded-2xl border border-[#E8EAF6] bg-white py-10">
                    <Spinner label="Loading live feed..." size="md" />
                  </div>
                {:else if $liveDashboardState.feed.length === 0}
                  <div class="flex flex-col items-center gap-3 rounded-2xl border border-[#E8EAF6] bg-white px-6 py-10 text-center">
                    <span class="inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-[#F3F1FF] text-[#6D4AFF]">
                      <Icon name="sparkles" size={24} />
                    </span>
                    <div>
                      <h3 class="text-base font-extrabold text-[#1E1B4B]">
                        {activeTab === 'saved' ? 'No saved bookmarks yet' : 'Your feed is ready for your first post'}
                      </h3>
                      <p class="mt-1 max-w-md text-xs text-slate-500">
                        {activeTab === 'saved'
                          ? 'Bookmark posts from your feed to revisit them here.'
                          : 'Share a project update, demo video, or learning milestone to kick off your campus & innovation feed.'}
                      </p>
                    </div>
                    <button
                      type="button"
                      onclick={() => (showPostComposer = true)}
                      class="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#6366F1] via-[#7C3AED] to-[#8B5CF6] px-4 py-2 text-xs font-bold text-white shadow-sm"
                    >
                      <Icon name="plus" size={14} />
                      <span>Publish First Post</span>
                    </button>
                  </div>
                {:else}
                  {#each $liveDashboardState.feed as post (post.id)}
                    {@const commentsOpen = expandedCommentPostIds.includes(post.id)}
                    {@const isPostAuthor = post.canEdit ?? post.authorId === activeUser.id}
                    {@const isExpanded = expandedBodyPostIds.includes(post.id)}
                    {@const isLongBody = post.body.length > 185}
                    {@const latestComment = post.comments.length > 0 ? post.comments[post.comments.length - 1] : null}
                    <!-- Instagram-Style Clean Feed Post Card (Without Title) -->
                    <article class="overflow-hidden rounded-2xl border border-[#E8EAF6] bg-white shadow-[0_2px_12px_rgba(30,27,75,0.05)] transition duration-200 hover:border-[#DDD6FE]">
                      <!-- Instagram-Style Creator Header -->
                      <div class="flex items-center justify-between gap-3 px-4 py-3">
                        <a
                          href={`/u/${post.authorHandle}`}
                          class="flex min-w-0 items-center gap-2.5 no-underline hover:no-underline"
                        >
                          <Avatar
                            name={post.authorName}
                            src={post.authorId === activeUser.id ? activeUser.avatarUrl : post.authorAvatarUrl}
                            size="sm"
                            ring
                          />
                          <div class="min-w-0">
                            <div class="flex flex-wrap items-center gap-1.5">
                              <strong class="truncate text-[13px] font-bold text-slate-900">
                                {post.authorName}
                              </strong>
                              <span class="text-xs font-medium text-slate-400">
                                · {formatRelativeTime(post.createdAt)}
                              </span>
                            </div>
                            <span class="block truncate text-[11px] text-slate-500">
                              {post.authorSubtitle ?? `@${post.authorHandle} · ${post.authorRole}`}
                            </span>
                          </div>
                        </a>

                        <div class="flex shrink-0 items-center gap-1.5">
                          {#if isPostAuthor}
                            <a
                              href={`/posts/${post.id}/edit`}
                              class="inline-flex items-center gap-1 rounded-full bg-[#F5F3FF] px-3 py-1 text-xs font-bold text-[#6D28D9] no-underline transition hover:bg-[#EDE9FE] hover:no-underline"
                            >
                              <span>Edit</span>
                            </a>
                          {:else}
                            <button
                              type="button"
                              onclick={() => void handleToggleFollow(post.authorId, post.authorName)}
                              class="shrink-0 cursor-pointer rounded-full px-3.5 py-1 text-xs font-bold transition {post.isFollowingAuthor
                                ? 'border border-[#DDD6FE] bg-[#F3F1FF] text-[#5B3DF5]'
                                : 'bg-[#7C3AED] text-white hover:bg-[#6D28D9]'}"
                            >
                              {post.isFollowingAuthor ? 'Following' : 'Follow'}
                            </button>
                          {/if}
                          <a
                            href={`/posts/${post.id}`}
                            aria-label="Open post"
                            title="Open post"
                            class="inline-flex h-8 w-8 items-center justify-center rounded-full text-slate-600 no-underline transition hover:bg-slate-100 hover:text-slate-900 hover:no-underline"
                          >
                            <Icon name="more-horizontal" size={18} />
                          </a>
                        </div>
                      </div>

                      <!-- Full-Bleed Edge-to-Edge Media Stage -->
                      {#if post.media.length > 0}
                        <MediaGalleryGrid
                          bleed
                          items={post.media.map((m, idx) => ({
                            id: m.id,
                            projectId: post.projectId ?? 'feed',
                            kind: m.kind === 'video' ? 'video' : 'image',
                            url: m.url,
                            title: m.title,
                            isCover: idx === 0,
                            uploadedAtLabel: formatRelativeTime(post.createdAt),
                          }))}
                        />
                      {/if}

                      <!-- Instagram Action Bar + Inline Caption (No Title) + Comments -->
                      <div class="flex flex-col gap-2.5 px-4 pt-3 pb-4">
                        <!-- Action Icons Row (Heart · Comment · Repost · Share left | Bookmark right) -->
                        <div class="flex items-center justify-between gap-2">
                          <div class="flex items-center gap-4 text-slate-900">
                            <button
                              type="button"
                              onclick={() => void toggleLivePostLike(post.id)}
                              aria-label={post.isLiked ? 'Unlike post' : 'Like post'}
                              class="inline-flex cursor-pointer items-center gap-1.5 text-[13px] font-semibold transition active:scale-90 {post.isLiked
                                ? 'text-rose-500'
                                : 'text-slate-900 hover:text-rose-500'}"
                            >
                              <Icon name="heart" size={20} />
                              <span class="tabular-nums">{post.likesCount}</span>
                            </button>
                            <button
                              type="button"
                              onclick={() => toggleComments(post.id)}
                              aria-label="Toggle comments"
                              class="inline-flex cursor-pointer items-center gap-1.5 text-[13px] font-semibold transition {commentsOpen
                                ? 'text-[#6D28D9]'
                                : 'text-slate-900 hover:text-[#6D28D9]'}"
                            >
                              <Icon name="message-square" size={19} />
                              <span class="tabular-nums">{post.commentsCount}</span>
                            </button>
                            <button
                              type="button"
                              onclick={() => void toggleLivePostRepost(post.id)}
                              class="inline-flex cursor-pointer items-center gap-1.5 text-[13px] font-semibold transition {post.isReposted
                                ? 'text-emerald-600'
                                : 'text-slate-900 hover:text-emerald-600'}"
                              title="Repost"
                            >
                              <Icon name="repeat" size={19} />
                              {#if post.repostCount > 0}
                                <span class="tabular-nums">{post.repostCount}</span>
                              {/if}
                            </button>
                            <button
                              type="button"
                              onclick={() => void sharePublicPostLink(post.id, post.authorName, post.body)}
                              aria-label="Share post"
                              class="inline-flex cursor-pointer items-center text-slate-900 transition hover:text-[#6D28D9]"
                              title="Copy public share link"
                            >
                              <Icon name="send" size={19} />
                            </button>
                          </div>

                          <button
                            type="button"
                            onclick={() => void toggleLivePostBookmark(post.id)}
                            aria-label={post.isBookmarked ? 'Remove bookmark' : 'Bookmark post'}
                            class="inline-flex cursor-pointer items-center transition active:scale-90 {post.isBookmarked
                              ? 'text-[#6D28D9]'
                              : 'text-slate-900 hover:text-[#6D28D9]'}"
                          >
                            <Icon name="bookmark" size={20} />
                          </button>
                        </div>

                        <!-- Inline Bold Author + Caption (Instagram Style — No Title) -->
                        <div class="text-[13px] leading-relaxed text-slate-800">
                          <p class={!isExpanded && isLongBody ? 'line-clamp-3' : ''}>
                            <a
                              href={`/u/${post.authorHandle}`}
                              class="mr-1.5 font-bold text-slate-900 no-underline hover:text-[#6D28D9] hover:no-underline"
                            >
                              {post.authorName}
                            </a>
                            <span>{post.body}</span>
                          </p>
                          {#if isLongBody}
                            <button
                              type="button"
                              onclick={() => toggleExpandedBody(post.id)}
                              class="mt-0.5 cursor-pointer text-xs font-semibold text-slate-400 hover:text-slate-700"
                            >
                              {isExpanded ? 'less' : 'more'}
                            </button>
                          {/if}
                        </div>

                        <!-- Compact Hashtag Pills (Author can Add/Remove inline) -->
                        {#if post.tags.length > 0 || post.authorId === activeUser.id}
                          <div class="flex flex-wrap items-center gap-1.5">
                            {#each post.tags as tag (tag)}
                              <span class="inline-flex items-center gap-1 rounded-full bg-[#F5F3FF] px-2.5 py-0.5 text-[11px] font-semibold text-[#6D28D9] transition hover:bg-[#EDE9FE]">
                                <button
                                  type="button"
                                  onclick={() => void handleSelectTag(tag)}
                                  class="cursor-pointer"
                                >
                                  #{tag}
                                </button>
                                {#if post.authorId === activeUser.id}
                                  <button
                                    type="button"
                                    onclick={() => void handleRemovePostTag(post.id, post.tags, tag)}
                                    aria-label="Remove tag {tag}"
                                    class="cursor-pointer rounded-full p-0.5 text-[#6D28D9]/60 hover:bg-[#6D28D9]/15 hover:text-[#6D28D9]"
                                  >
                                    <Icon name="x" size={10} />
                                  </button>
                                {/if}
                              </span>
                            {/each}
                            {#if post.authorId === activeUser.id}
                              {#if addingTagPostId === post.id}
                                <form
                                  class="inline-flex items-center gap-1"
                                  onsubmit={(e) => void handleAddInlinePostTag(e, post.id, post.tags)}
                                >
                                  <input
                                    type="text"
                                    bind:value={postInlineTagDraft}
                                    placeholder="new tag..."
                                    class="w-24 rounded-full border border-[#C4B5FD] bg-white px-2.5 py-0.5 text-[11px] focus:border-[#6D4AFF] focus:outline-none"
                                  />
                                  <button
                                    type="submit"
                                    class="cursor-pointer rounded-full bg-[#6D4AFF] px-2 py-0.5 text-[10px] font-bold text-white"
                                  >
                                    Add
                                  </button>
                                  <button
                                    type="button"
                                    onclick={() => {
                                      addingTagPostId = null;
                                      postInlineTagDraft = '';
                                    }}
                                    class="cursor-pointer text-[10px] text-slate-400 hover:text-slate-600"
                                  >
                                    Cancel
                                  </button>
                                </form>
                              {:else}
                                <button
                                  type="button"
                                  onclick={() => {
                                    addingTagPostId = post.id;
                                    postInlineTagDraft = '';
                                  }}
                                  class="inline-flex cursor-pointer items-center gap-0.5 rounded-full border border-dashed border-[#C4B5FD] px-2 py-0.5 text-[10px] font-bold text-[#6D4AFF] hover:bg-[#F3F1FF]"
                                >
                                  <Icon name="plus" size={10} />
                                  <span>Add Tag</span>
                                </button>
                              {/if}
                            {/if}
                          </div>
                        {/if}

                        <!-- Instagram-Style Inline Latest Comment Preview (When Collapsed) -->
                        {#if !commentsOpen && latestComment}
                          <div class="space-y-1 text-[13px] leading-snug text-slate-700">
                            {#if post.commentsCount > 1}
                              <button
                                type="button"
                                onclick={() => toggleComments(post.id)}
                                class="block cursor-pointer text-xs font-medium text-slate-400 hover:text-slate-700"
                              >
                                View all {post.commentsCount} comments
                              </button>
                            {/if}
                            <p class="truncate">
                              <a
                                href={`/u/${latestComment.authorHandle}`}
                                class="mr-1.5 font-bold text-slate-900 no-underline hover:text-[#6D28D9] hover:no-underline"
                              >
                                {latestComment.authorName}
                              </a>
                              <span>{latestComment.body}</span>
                            </p>
                          </div>
                        {/if}

                        <!-- Threaded Comments (Instagram-style collapsible thread + quick pill input) -->
                        {#if commentsOpen}
                          <div class="mt-1 flex flex-col gap-2 rounded-xl bg-[#F8F9FE] p-3">
                            {#each post.comments as cmt (cmt.id)}
                              <div class="flex flex-col gap-1 rounded-lg bg-white px-3 py-2 text-xs shadow-2xs">
                                <div class="flex items-center justify-between gap-2">
                                  <a
                                    href={`/u/${cmt.authorHandle}`}
                                    class="inline-flex min-w-0 items-center gap-2 no-underline hover:no-underline"
                                  >
                                    <Avatar name={cmt.authorName} src={cmt.authorAvatarUrl} size="xs" />
                                    <strong class="truncate text-[#1E1B4B] hover:text-[#6D4AFF]">{cmt.authorName}</strong>
                                  </a>
                                  <span class="shrink-0 text-[10px] text-slate-400">{formatRelativeTime(cmt.createdAt)}</span>
                                </div>
                                <p class="pl-8 text-slate-600">{cmt.body}</p>
                                <div class="flex items-center gap-2 pl-8 pt-0.5">
                                  <button
                                    type="button"
                                    onclick={() => void toggleLiveCommentLike(post.id, cmt.id)}
                                    class="inline-flex cursor-pointer items-center gap-1 text-[11px] font-semibold transition {cmt.isLiked
                                      ? 'text-rose-500'
                                      : 'text-slate-400 hover:text-rose-500'}"
                                  >
                                    <Icon name="heart" size={12} />
                                    <span>{cmt.likesCount ?? 0}</span>
                                  </button>
                                </div>
                              </div>
                            {/each}
                            <form class="flex gap-2" onsubmit={(e) => void handleAddComment(e, post.id)}>
                              <input
                                type="text"
                                value={commentDrafts[post.id] ?? ''}
                                oninput={(e) =>
                                  (commentDrafts = { ...commentDrafts, [post.id]: e.currentTarget.value })}
                                placeholder="Add a comment..."
                                class="flex-1 rounded-full border border-[#E8EAF6] bg-white px-3.5 py-1.5 text-xs focus:border-[#6D4AFF] focus:outline-none"
                              />
                              <button
                                type="submit"
                                class="cursor-pointer rounded-full bg-[#6D4AFF] px-3.5 py-1.5 text-xs font-bold text-white"
                              >
                                Post
                              </button>
                            </form>
                          </div>
                        {/if}
                      </div>
                    </article>
                  {/each}
                {/if}
              {/if}
            </div>

            {#if !isFeedMode}
            <!-- INNER COLUMN 3 (Dashboard Mode ONLY): Featured Project + Project Showcase 2x2 Grid -->
            <div class="order-3 flex min-w-0 flex-col gap-4 2xl:order-3">
              <!-- Featured Project Card -->
              <section class="rounded-2xl border border-[#E8EAF6] bg-white p-4 shadow-[0_2px_10px_rgba(30,27,75,0.04)]">
                <h2 class="mb-3 text-sm font-extrabold text-[#1E1B4B]">{$t.ui.featuredProject}</h2>

                {#if overview?.featuredProject}
                  {@const fp = overview.featuredProject}
                  <div class="relative aspect-[16/10] overflow-hidden rounded-xl bg-gradient-to-br from-[#6366F1] via-[#7C3AED] to-[#3B82F6]">
                    {#if fp.coverUrl}
                      {#if fp.coverType === 'video'}
                        <!-- svelte-ignore a11y_media_has_caption -->
                        <video src={fp.coverUrl} muted playsinline preload="metadata" class="h-full w-full object-cover"></video>
                      {:else}
                        <img src={fp.coverUrl} alt={fp.title} class="h-full w-full object-cover" />
                      {/if}
                    {:else}
                      <div class="flex h-full w-full items-center justify-center text-white/90">
                        <Icon name="rocket" size={34} />
                      </div>
                    {/if}
                    <span class="absolute top-2 left-2 inline-flex items-center gap-1 rounded-full bg-white/95 px-2.5 py-0.5 text-[10px] font-extrabold text-[#6D4AFF] shadow-xs">
                      <Icon name="star" size={10} />
                      <span>Featured</span>
                    </span>
                  </div>

                  <a
                    href={`/projects/${fp.id}`}
                    class="mt-3 block text-sm font-extrabold text-[#1E1B4B] no-underline hover:text-[#6D4AFF] hover:underline"
                  >
                    {fp.title}
                  </a>
                  <p class="mt-1 line-clamp-2 text-xs leading-relaxed text-slate-500">{fp.brief}</p>

                  {#if fp.tags.length > 0}
                    <div class="mt-2.5 flex flex-wrap gap-1">
                      {#each fp.tags.slice(0, 3) as tag (tag)}
                        <span class="rounded-full bg-[#F3F1FF] px-2 py-0.5 text-[10px] font-semibold text-[#5B3DF5]">
                          #{tag}
                        </span>
                      {/each}
                    </div>
                  {/if}

                  <div class="mt-3 flex items-center justify-between border-t border-[#F1F2FA] pt-2.5 text-xs">
                    <div class="flex min-w-0 items-center gap-2">
                      <Avatar name={fp.authorName} src={fp.authorAvatarUrl} size="sm" ring />
                      <div class="min-w-0">
                        <strong class="block truncate text-[11px] font-bold text-[#1E1B4B]">{fp.authorName}</strong>
                        <span class="block truncate text-[10px] text-slate-400">@{fp.authorHandle}</span>
                      </div>
                    </div>
                    <div class="flex items-center gap-2 text-[11px] font-semibold text-slate-500">
                      <span class="inline-flex items-center gap-0.5">
                        <Icon name="users" size={12} class="text-amber-500" />
                        {fp.contributorsCount}
                      </span>
                      <span class="inline-flex items-center gap-0.5">
                        <Icon name="eye" size={12} />
                        {formatCompactNumber(fp.viewsCount)}
                      </span>
                    </div>
                  </div>
                {:else}
                  <div class="rounded-xl border border-dashed border-[#DDD6FE] bg-[#FAF9FF] p-4 text-center">
                    <p class="text-xs font-semibold text-slate-600">No featured project yet.</p>
                    <a
                      href="/projects/new"
                      class="mt-2 inline-flex items-center gap-1 rounded-lg bg-[#6D4AFF] px-3 py-1.5 text-[11px] font-bold text-white no-underline hover:no-underline"
                    >
                      <Icon name="plus" size={12} />
                      <span>Publish First Project</span>
                    </a>
                  </div>
                {/if}
              </section>

              <!-- Project Showcase 2x2 Media Grid -->
              <section class="rounded-2xl border border-[#E8EAF6] bg-white p-4 shadow-[0_2px_10px_rgba(30,27,75,0.04)]">
                <div class="mb-3 flex items-center justify-between gap-2">
                  <h2 class="text-sm font-extrabold text-[#1E1B4B]">{$t.ui.projectShowcase}</h2>
                  <a
                    href="/projects"
                    class="text-[11px] font-bold text-[#6D4AFF] no-underline hover:underline"
                  >
                    View All
                  </a>
                </div>
                {#if overview && overview.projectShowcase.length > 0}
                  <div class="grid grid-cols-2 gap-2">
                    {#each overview.projectShowcase.slice(0, 4) as item (item.id)}
                      <a
                        href="/projects/{item.projectId}"
                        title={item.projectTitle}
                        class="group relative aspect-square overflow-hidden rounded-xl bg-slate-100 no-underline"
                      >
                        {#if item.kind === 'video'}
                          <!-- svelte-ignore a11y_media_has_caption -->
                          <video
                            src={item.url}
                            muted
                            playsinline
                            preload="metadata"
                            class="h-full w-full object-cover transition duration-300 group-hover:scale-105"
                          ></video>
                          <span class="absolute top-1.5 right-1.5 inline-flex h-5 w-5 items-center justify-center rounded-full bg-black/65 text-white">
                            <Icon name="play" size={10} />
                          </span>
                        {:else}
                          <img
                            src={item.url}
                            alt={item.title || item.projectTitle}
                            loading="lazy"
                            class="h-full w-full object-cover transition duration-300 group-hover:scale-105"
                          />
                        {/if}
                        <div class="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/75 via-black/30 to-transparent px-2 py-1.5">
                          <span class="block truncate text-[10px] font-bold text-white">
                            {item.projectTitle}
                          </span>
                        </div>
                      </a>
                    {/each}
                  </div>
                {:else}
                  <p class="text-xs text-slate-500">
                    Upload cover images or demo videos to your projects to feature them here.
                  </p>
                {/if}
              </section>
            </div>
            {/if}
          </div>
        </div>

        <!-- RIGHT SIDEBAR RAIL -->
        <aside class="flex min-w-0 flex-col gap-4" aria-label="Dashboard sidebar">
          {#if !isFeedMode}
          <!-- 1. Profile Completion Card -->
          <section class="rounded-2xl border border-[#E8EAF6] bg-white p-4 shadow-[0_2px_10px_rgba(30,27,75,0.04)]">
            <div class="mb-2 flex items-center justify-between gap-2">
              <h2 class="text-sm font-extrabold text-[#1E1B4B]">Profile Completion</h2>
              <strong class="text-xs font-extrabold text-[#6D4AFF]">{completeness}%</strong>
            </div>
            <ProgressBar value={completeness} />
            <div class="mt-3 flex flex-col gap-1">
              <a
                href="/profile?tab=basic"
                class="flex items-center justify-between rounded-xl px-2 py-1.5 text-xs font-semibold text-slate-700 no-underline transition hover:bg-[#F5F3FF] hover:text-[#5B3DF5] hover:no-underline"
              >
                <span class="flex items-center gap-2">
                  <span class="inline-flex h-4.5 w-4.5 items-center justify-center rounded-full {basicInfoReady ? 'bg-emerald-500 text-white' : 'border border-slate-300'}">
                    {#if basicInfoReady}<Icon name="check" size={11} />{/if}
                  </span>
                  <span>Basic Info</span>
                </span>
                <span class="text-[10px] font-bold {basicInfoReady ? 'text-emerald-600' : 'text-[#6D4AFF]'}">
                  {basicInfoReady ? 'Done' : 'Add'}
                </span>
              </a>

              <a
                href="/profile?tab=education"
                class="flex items-center justify-between rounded-xl px-2 py-1.5 text-xs font-semibold text-slate-700 no-underline transition hover:bg-[#F5F3FF] hover:text-[#5B3DF5] hover:no-underline"
              >
                <span class="flex items-center gap-2">
                  <span class="inline-flex h-4.5 w-4.5 items-center justify-center rounded-full {educationCount > 0 ? 'bg-emerald-500 text-white' : 'border border-slate-300'}">
                    {#if educationCount > 0}<Icon name="check" size={11} />{/if}
                  </span>
                  <span>Education</span>
                </span>
                <span class="rounded-full bg-[#F3F1FF] px-2 py-0.5 text-[10px] font-extrabold text-[#5B3DF5]">
                  {educationCount}
                </span>
              </a>

              <a
                href="/profile?tab=experience"
                class="flex items-center justify-between rounded-xl px-2 py-1.5 text-xs font-semibold text-slate-700 no-underline transition hover:bg-[#F5F3FF] hover:text-[#5B3DF5] hover:no-underline"
              >
                <span class="flex items-center gap-2">
                  <span class="inline-flex h-4.5 w-4.5 items-center justify-center rounded-full {experienceCount > 0 ? 'bg-emerald-500 text-white' : 'border border-slate-300'}">
                    {#if experienceCount > 0}<Icon name="check" size={11} />{/if}
                  </span>
                  <span>Experience</span>
                </span>
                <span class="rounded-full bg-[#F3F1FF] px-2 py-0.5 text-[10px] font-extrabold text-[#5B3DF5]">
                  {experienceCount}
                </span>
              </a>

              <a
                href="/profile?tab=expertise"
                class="flex items-center justify-between rounded-xl px-2 py-1.5 text-xs font-semibold text-slate-700 no-underline transition hover:bg-[#F5F3FF] hover:text-[#5B3DF5] hover:no-underline"
              >
                <span class="flex items-center gap-2">
                  <span class="inline-flex h-4.5 w-4.5 items-center justify-center rounded-full {expertiseSkillsCount > 0 ? 'bg-emerald-500 text-white' : 'border border-slate-300'}">
                    {#if expertiseSkillsCount > 0}<Icon name="check" size={11} />{/if}
                  </span>
                  <span>Expertise &amp; Skills</span>
                </span>
                <span class="rounded-full bg-[#F3F1FF] px-2 py-0.5 text-[10px] font-extrabold text-[#5B3DF5]">
                  {expertiseSkillsCount}
                </span>
              </a>

              <a
                href="/profile?tab=additional"
                class="flex items-center justify-between rounded-xl px-2 py-1.5 text-xs font-semibold text-slate-700 no-underline transition hover:bg-[#F5F3FF] hover:text-[#5B3DF5] hover:no-underline"
              >
                <span class="flex items-center gap-2">
                  <span class="inline-flex h-4.5 w-4.5 items-center justify-center rounded-full {additionalInfoCount > 0 ? 'bg-emerald-500 text-white' : 'border border-slate-300'}">
                    {#if additionalInfoCount > 0}<Icon name="check" size={11} />{/if}
                  </span>
                  <span>Additional Info</span>
                </span>
                <span class="rounded-full bg-[#F3F1FF] px-2 py-0.5 text-[10px] font-extrabold text-[#5B3DF5]">
                  {additionalInfoCount}
                </span>
              </a>

              <a
                href={onboardingCompleted ? '/profile' : '/onboarding'}
                class="flex items-center justify-between rounded-xl px-2 py-1.5 text-xs font-semibold text-slate-700 no-underline transition hover:bg-[#F5F3FF] hover:text-[#5B3DF5] hover:no-underline"
              >
                <span class="flex items-center gap-2">
                  <span class="inline-flex h-4.5 w-4.5 items-center justify-center rounded-full {onboardingCompleted ? 'bg-emerald-500 text-white' : 'border border-slate-300'}">
                    {#if onboardingCompleted}<Icon name="check" size={11} />{/if}
                  </span>
                  <span>Onboarding Status</span>
                </span>
                <span class="text-[10px] font-bold {onboardingCompleted ? 'text-emerald-600' : 'text-[#6D4AFF]'}">
                  {onboardingCompleted ? 'Complete' : 'Pending'}
                </span>
              </a>

              <a
                href="/projects/new"
                class="flex w-full cursor-pointer items-center justify-between rounded-xl px-2 py-1.5 text-left text-xs font-semibold text-slate-700 no-underline transition hover:bg-[#F5F3FF] hover:text-[#5B3DF5] hover:no-underline"
              >
                <span class="flex items-center gap-2">
                  <span class="inline-flex h-4.5 w-4.5 items-center justify-center rounded-full {$dashboardState.projects.length > 0 ? 'bg-emerald-500 text-white' : 'border border-slate-300'}">
                    {#if $dashboardState.projects.length > 0}<Icon name="check" size={11} />{/if}
                  </span>
                  <span>Add a Project (+20%)</span>
                </span>
                <span class="text-[10px] font-bold text-[#6D4AFF]">{$dashboardState.projects.length}</span>
              </a>
            </div>

            <a
              href="/profile"
              class="mt-3.5 flex w-full items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-[#6366F1] via-[#7C3AED] to-[#8B5CF6] px-4 py-2.5 text-xs font-extrabold text-white no-underline shadow-[0_6px_16px_rgba(109,74,255,0.28)] transition hover:brightness-105 hover:no-underline"
            >
              <span>Complete Now</span>
              <Icon name="arrow-right" size={14} />
            </a>
          </section>

          <!-- 2. Upcoming Events (Real PostgreSQL public.events + RSVP toggle) -->
          <section class="w-full rounded-2xl border border-[#E8EAF6] bg-white p-4 shadow-[0_2px_10px_rgba(30,27,75,0.04)]">
            <div class="mb-3 flex items-center justify-between gap-2">
              <h2 class="flex items-center gap-1.5 text-sm font-extrabold text-[#1E1B4B]">
                <Icon name="calendar" size={15} class="text-[#6D4AFF]" />
                <span>{$t.ui.upcomingEvents}</span>
              </h2>
            </div>

            {#if allUpcomingEvents.length > 0}
              <div class="flex w-full flex-col gap-2">
                {#each visibleUpcomingEvents as evt, idx (evt.id)}
                  {@const badge = formatEventBadge(evt.startTime)}
                  {@const isGoing = evt.userRsvpStatus === 'going'}
                  <div class="flex h-[54px] w-full items-center justify-between gap-2 rounded-full border border-[#E6E0FF] bg-[#F8F6FF] px-3 transition hover:border-[#C4B5FD] hover:bg-[#EFEAFF]">
                    <div class="flex min-w-0 flex-1 items-center gap-2.5">
                      <div
                        class="flex h-9 w-9 shrink-0 flex-col items-center justify-center rounded-full text-center {idx % 3 === 0
                          ? 'bg-[#EEF2FF] text-[#4F46E5]'
                          : idx % 3 === 1
                            ? 'bg-[#FFF0F6] text-[#DB2777]'
                            : 'bg-[#EDE9FE] text-[#7C3AED]'}"
                      >
                        <span class="text-[8px] leading-none font-extrabold tracking-wider">{badge.month}</span>
                        <strong class="text-xs leading-tight font-extrabold">{badge.day}</strong>
                      </div>
                      <div class="min-w-0 flex-1">
                        <strong
                          title={evt.title}
                          class="block truncate text-xs leading-tight font-bold text-[#1E1B4B]"
                        >
                          {evt.title}
                        </strong>
                        <span
                          title={evt.venue ?? evt.mode}
                          class="block truncate text-[11px] leading-tight text-slate-500"
                        >
                          {evt.venue ?? evt.mode}
                        </span>
                      </div>
                    </div>
                    <button
                      type="button"
                      onclick={() => void handleToggleEventRsvp(evt.id, evt.title)}
                      class="shrink-0 cursor-pointer rounded-full border px-3 py-1 text-[10px] font-bold transition {isGoing
                        ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                        : 'border-[#DDD6FE] bg-white text-[#5B3DF5] hover:border-[#7C3AED] hover:bg-[#7C3AED] hover:text-white'}"
                    >
                      {isGoing ? 'Going ✓' : 'RSVP'}
                    </button>
                  </div>
                {/each}
              </div>

              <div class="mt-2.5 flex items-center justify-between gap-2">
                {#if upcomingEventsVisibleCount > 5}
                  <button
                    type="button"
                    onclick={() => (upcomingEventsVisibleCount = 5)}
                    class="cursor-pointer text-xs font-semibold text-slate-500 transition hover:text-slate-800 hover:underline"
                  >
                    Show less
                  </button>
                {:else}
                  <span></span>
                {/if}
                {#if upcomingEventsVisibleCount < allUpcomingEvents.length}
                  <button
                    type="button"
                    onclick={() => (upcomingEventsVisibleCount += 5)}
                    class="cursor-pointer text-xs font-bold text-[#7C3AED] transition hover:text-[#5B21B6] hover:underline"
                  >
                    View more ...
                  </button>
                {:else}
                  <a
                    href="/events"
                    class="text-xs font-bold text-[#7C3AED] no-underline transition hover:text-[#5B21B6] hover:underline"
                  >
                    View all
                  </a>
                {/if}
              </div>
            {:else}
              <p class="text-xs text-slate-500">No upcoming events right now.</p>
            {/if}
          </section>
          {/if}

          {#if isFeedMode}
          <!-- Compact Trending Tags Widget (Desktop Feed Mode only) -->
          <section class="w-full rounded-2xl border border-slate-200/80 bg-white p-4 shadow-[0_2px_10px_rgba(15,23,42,0.03)]">
            <div class="mb-3 flex items-center justify-between gap-2">
              <h2 class="flex items-center gap-1.5 text-[13px] font-extrabold text-slate-900">
                <Icon name="flame" size={16} class="text-orange-500" />
                <span>{$t.ui.trendingTags}</span>
              </h2>
              {#if $liveDashboardState.selectedTag}
                <button
                  type="button"
                  onclick={() => void handleSelectTag($liveDashboardState.selectedTag!)}
                  class="cursor-pointer text-[11px] font-bold text-[#6D4AFF] hover:underline"
                >
                  Clear
                </button>
              {/if}
            </div>
            <div class="flex w-full flex-col gap-2">
              {#each visibleTrendingTags as item (item.tag)}
                {@const isSelected = $liveDashboardState.selectedTag === item.tag}
                <button
                  type="button"
                  onclick={() => void handleSelectTag(item.tag)}
                  class="flex w-full cursor-pointer items-center justify-between gap-2 rounded-full border px-4 py-2 text-left text-xs font-semibold transition {isSelected
                    ? 'border-[#7C3AED] bg-[#7C3AED] text-white shadow-2xs'
                    : 'border-[#E6E0FF] bg-[#F8F6FF] text-[#4C2CE5] hover:border-[#C4B5FD] hover:bg-[#EFEAFF]'}"
                >
                  <span class="min-w-0 flex-1 whitespace-normal break-words leading-snug">
                    #{item.tag}
                  </span>
                  <span class="inline-flex shrink-0 items-center gap-1 text-[10px] opacity-75">
                    <span>{formatCompactNumber(item.count)}</span>
                    <Icon name="arrow-up-right" size={13} />
                  </span>
                </button>
              {/each}
            </div>
            {#if allTrendingTags.length > 5}
              <button
                type="button"
                onclick={() => (showAllTrendingTags = !showAllTrendingTags)}
                class="mt-3 flex w-full cursor-pointer items-center justify-center gap-1 rounded-xl border border-[#E6E0FF] bg-[#FAF9FF] px-3 py-2 text-xs font-bold text-[#7C3AED] transition hover:border-[#C4B5FD] hover:bg-[#F3F1FF] hover:text-[#5B21B6]"
              >
                <span>{showAllTrendingTags ? 'Show less' : 'View more'}</span>
              </button>
            {/if}
          </section>
          {/if}

          <!-- 3. Suggested People (Real PostgreSQL public.profiles + Follow toggle) -->
          <section class="w-full rounded-2xl border border-[#E8EAF6] bg-white p-4 shadow-[0_2px_10px_rgba(30,27,75,0.04)]">
            <div class="mb-3 flex items-center justify-between gap-2">
              <h2 class="flex items-center gap-1.5 text-sm font-extrabold text-[#1E1B4B]">
                <Icon name="user-plus" size={15} class="text-[#6D4AFF]" />
                <span>{$t.ui.suggestedPeople}</span>
              </h2>
            </div>

            {#if allSuggestedPeople.length > 0}
              <div class="flex w-full flex-col gap-2">
                {#each visibleSuggestedPeople as person (person.id)}
                  <div class="flex h-[52px] w-full items-center justify-between gap-2 rounded-full border border-[#E6E0FF] bg-[#F8F6FF] px-3 transition hover:border-[#C4B5FD] hover:bg-[#EFEAFF]">
                    <a
                      href="/u/{person.handle}"
                      class="flex min-w-0 flex-1 items-center gap-2.5 no-underline hover:no-underline"
                    >
                      <Avatar name={person.name} src={person.avatarUrl} size="sm" />
                      <div class="min-w-0 flex-1">
                        <strong
                          title={person.name}
                          class="block truncate text-xs leading-tight font-extrabold text-[#1E1B4B]"
                        >
                          {person.name}
                        </strong>
                        <span
                          title="@{person.handle}"
                          class="block truncate text-[11px] leading-tight text-slate-500"
                        >
                          @{person.handle}
                        </span>
                      </div>
                    </a>
                    <button
                      type="button"
                      onclick={() => void handleToggleFollow(person.id, person.name)}
                      class="shrink-0 cursor-pointer rounded-full border px-3 py-1 text-[11px] font-bold transition {person.isFollowing
                        ? 'border-[#DDD6FE] bg-[#EDE9FE] text-[#6D28D9]'
                        : 'border-[#DDD6FE] bg-white text-[#6D28D9] hover:border-[#7C3AED] hover:bg-[#7C3AED] hover:text-white'}"
                    >
                      {person.isFollowing ? 'Following' : '+ Follow'}
                    </button>
                  </div>
                {/each}
              </div>

              {#if allSuggestedPeople.length > 5}
                <div class="mt-2.5 flex items-center justify-between gap-2">
                  {#if suggestedPeopleVisibleCount > 5}
                    <button
                      type="button"
                      onclick={() => (suggestedPeopleVisibleCount = 5)}
                      class="cursor-pointer text-xs font-semibold text-slate-500 transition hover:text-slate-800 hover:underline"
                    >
                      Show less
                    </button>
                  {:else}
                    <span></span>
                  {/if}
                  {#if suggestedPeopleVisibleCount < allSuggestedPeople.length}
                    <button
                      type="button"
                      onclick={() => (suggestedPeopleVisibleCount += 5)}
                      class="cursor-pointer text-xs font-bold text-[#7C3AED] transition hover:text-[#5B21B6] hover:underline"
                    >
                      View more ...
                    </button>
                  {/if}
                </div>
              {/if}
            {:else}
              <p class="text-xs text-slate-500">
                Invite classmates or teammates to a project to grow your Collab47 network.
              </p>
            {/if}
          </section>

          <!-- 3b. Activity Badges & Achievements -->
          {#if myBadges}
            <section class="w-full rounded-2xl border border-[#E8EAF6] bg-white p-4 shadow-[0_2px_10px_rgba(30,27,75,0.04)]">
              <div class="mb-3 flex items-center justify-between gap-2">
                <h2 class="flex items-center gap-1.5 text-sm font-extrabold text-[#1E1B4B]">
                  <Icon name="award" size={15} class="text-amber-500" />
                  <span>Badges &amp; Level</span>
                </h2>
              </div>
              <BadgesShowcase summary={myBadges} compact fullWidthItems />
              <div class="mt-2.5 flex justify-end">
                <a
                  href="/profile?tab=badges"
                  class="text-xs font-bold text-[#7C3AED] no-underline transition hover:text-[#5B21B6] hover:underline"
                >
                  View all
                </a>
              </div>
            </section>
          {/if}

          <!-- 4. Google Vertical Display Ad -->
          {#if $shouldShowAds}
            <GoogleAdVertical label="Google Ads · Sponsored" />
          {/if}
        </aside>
      </div>
    </main>
  {/if}
</div>

{#if managingMediaProject}
  <ProjectMediaManagerModal
    project={managingMediaProject}
    onClose={() => (managingMediaProjectId = null)}
    onShareToWall={(projectId, mediaIds) => prefillProjectUpdate(projectId, mediaIds)}
  />
{/if}

{#if invitingProject}
  <InviteContributorModal
    project={invitingProject}
    onClose={() => (invitingProjectId = null)}
  />
{/if}

{#if networkModalTab}
  <NetworkModal
    initialTab={networkModalTab}
    onClose={() => (networkModalTab = null)}
  />
{/if}
