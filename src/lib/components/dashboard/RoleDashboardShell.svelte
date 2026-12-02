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
  import ActivityDonutChart from './ActivityDonutChart.svelte';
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
    GoogleAdSlot,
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

  // 6 KPI Metric Cards (exact layout & colors from student-dashboard.png, backed by live API)
  const kpiCards = $derived.by(() => {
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
                <span class="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#6366F1] to-[#8B5CF6] text-white">
                  <Icon name="users" size={17} />
                </span>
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
          <!-- 1. Hero Banner (Unified for Every Public Role) -->
          <section class="hero-banner relative overflow-hidden rounded-3xl p-5 text-white shadow-[0_14px_34px_rgba(55,41,138,0.22)] sm:p-6">
            <div class="pointer-events-none absolute -top-14 -right-10 h-52 w-52 rounded-full bg-[#A855F7]/25 blur-2xl" aria-hidden="true"></div>
            <div class="pointer-events-none absolute -bottom-16 left-1/3 h-44 w-44 rounded-full bg-[#38BDF8]/15 blur-2xl" aria-hidden="true"></div>

            <div class="relative z-10 flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
              <div class="min-w-0 max-w-2xl">
                <div class="flex flex-wrap items-center gap-2">
                  <span class="inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-white/10 px-3 py-1 text-[11px] font-bold text-white backdrop-blur-xs">
                    <Icon name={roleConfig.icon} size={13} />
                    <span>{roleConfig.badgeLabel}</span>
                  </span>
                  {#if detectedCountry}
                    <span class="inline-flex items-center gap-1 rounded-full border border-white/15 bg-white/10 px-2.5 py-1 text-[11px] font-semibold text-purple-100 backdrop-blur-xs">
                      <span>{countryCodeToFlag(detectedCountryCode)} {detectedCountry}</span>
                      {#if detectedCoordsLabel}
                        <span class="opacity-75">· {detectedCoordsLabel}</span>
                      {/if}
                    </span>
                  {/if}
                </div>

                <h1 class="mt-3 text-2xl font-extrabold tracking-tight text-white sm:text-3xl">
                  Build &bull; Share &bull; Collaborate
                </h1>
                <p class="mt-1.5 text-xs leading-relaxed text-purple-100/90 sm:text-sm">
                  {roleConfig.subtitle}
                </p>

                <div class="mt-4 flex flex-wrap items-center gap-2.5">
                  <a
                    href="/projects/new"
                    class="inline-flex items-center gap-1.5 rounded-full bg-white px-4 py-2 text-xs font-extrabold text-[#37298A] no-underline shadow-sm transition hover:bg-purple-50 hover:no-underline"
                  >
                    <Icon name="plus" size={14} />
                    <span>Create New Project</span>
                  </a>
                  <button
                    type="button"
                    onclick={() => (showPostComposer = !showPostComposer)}
                    class="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-white/25 bg-white/12 px-4 py-2 text-xs font-bold text-white backdrop-blur-xs transition hover:bg-white/20"
                  >
                    <Icon name="send" size={13} />
                    <span>Share Post</span>
                  </button>
                  <a
                    href="/feeds"
                    class="inline-flex items-center gap-1.5 rounded-full border border-white/25 bg-white/12 px-4 py-2 text-xs font-bold text-white no-underline backdrop-blur-xs transition hover:bg-white/20 hover:no-underline"
                  >
                    <Icon name="message-square" size={13} />
                    <span>Feeds ({$liveDashboardState.feed.length})</span>
                  </a>
                  {#if headerExtra}
                    {@render headerExtra()}
                  {/if}
                </div>
              </div>

              <!-- Decorative Floating Cards (Desktop) -->
              <div class="hidden shrink-0 items-center gap-3 xl:flex" aria-hidden="true">
                <div class="dash-float-a flex h-16 w-20 items-center justify-center rounded-2xl border border-white/20 bg-white/12 backdrop-blur-md">
                  <Icon name="cpu" size={24} class="text-cyan-200" />
                </div>
                <div class="dash-float-b flex h-20 w-24 items-center justify-center rounded-2xl border border-white/25 bg-white/18 shadow-lg backdrop-blur-md">
                  <Icon name="play" size={26} class="text-white" />
                </div>
              </div>
            </div>
          </section>

          <!-- 2. Six Horizontal KPI Metric Cards (Dashboard Analytics View ONLY) -->
          <section
            aria-label="Dashboard key metrics"
            class="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6"
          >
            {#each kpiCards as kpi, idx (kpi.id)}
              {#if kpi.href}
                <a
                  href={kpi.href}
                  style="animation-delay: {idx * 55}ms;"
                  class="dash-enter group flex flex-col justify-between gap-2 rounded-2xl border border-[#E8EAF6] bg-white p-3.5 no-underline shadow-[0_2px_10px_rgba(30,27,75,0.04)] transition duration-200 hover:-translate-y-1 hover:border-[#C4B5FD] hover:shadow-[0_10px_24px_rgba(109,74,255,0.12)] hover:no-underline"
                >
                  <div class="flex items-start gap-2.5">
                    <span class="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl transition-transform duration-200 group-hover:scale-110 {kpi.iconBg}">
                      <Icon name={kpi.icon} size={17} />
                    </span>
                    <div class="min-w-0">
                      <strong class="block text-lg leading-tight font-extrabold text-[#1E1B4B]">
                        {kpi.value}
                      </strong>
                      <span class="block truncate text-[11px] font-medium text-slate-500">
                        {kpi.label}
                      </span>
                    </div>
                  </div>
                  <div class="flex items-center justify-end text-[11px] font-bold text-[#6D4AFF]">
                    <Icon name="external-link" size={12} />
                  </div>
                </a>
              {:else}
                <button
                  type="button"
                  onclick={() => kpi.onClick?.()}
                  style="animation-delay: {idx * 55}ms;"
                  class="dash-enter group flex flex-col justify-between gap-2 rounded-2xl border border-[#E8EAF6] bg-white p-3.5 text-left shadow-[0_2px_10px_rgba(30,27,75,0.04)] transition duration-200 {kpi.onClick
                    ? 'cursor-pointer hover:-translate-y-1 hover:border-[#C4B5FD] hover:shadow-[0_10px_24px_rgba(109,74,255,0.12)]'
                    : 'cursor-default'}"
                >
                  <div class="flex items-start gap-2.5">
                    <span class="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl transition-transform duration-200 group-hover:scale-110 {kpi.iconBg}">
                      <Icon name={kpi.icon} size={17} />
                    </span>
                    <div class="min-w-0">
                      <strong class="block text-lg leading-tight font-extrabold text-[#1E1B4B]">
                        {kpi.value}
                      </strong>
                      <span class="block truncate text-[11px] font-medium text-slate-500">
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

          <!-- 3. Responsive Body: Pure Single-Column Feed in Feed Mode vs 3-Column Analytics Grid in Dashboard Mode -->
          <div
            id="workspace-feed"
            class={isFeedMode
              ? 'flex w-full min-w-0 flex-col gap-4'
              : 'grid grid-cols-1 items-start gap-4 lg:grid-cols-[minmax(0,1fr)_260px] 2xl:grid-cols-[240px_minmax(440px,1fr)_250px]'}
          >
            {#if !isFeedMode}
            <!-- INNER COLUMN 1 (Dashboard Analytics ONLY): Your Activity Donut + Trending Tags + Following Communities -->
            <div class="order-2 flex min-w-0 flex-col gap-4 2xl:order-1">
              <!-- Your Activity Donut Chart -->
              <section class="overflow-hidden rounded-2xl border border-slate-200 bg-white p-4 shadow-[0_2px_10px_rgba(15,23,42,0.06)]">
                <div class="mb-3 flex items-center gap-2">
                  <Icon name="shield-check" size={17} class="shrink-0 text-slate-950" />
                  <h2 class="truncate text-sm font-extrabold text-slate-950">{$t.ui.yourActivity}</h2>
                </div>
                <ActivityDonutChart
                  totalProjects={overview?.activityBreakdown.totalProjects ?? $dashboardState.projects.length}
                  codeCount={overview?.activityBreakdown.codeCount ?? $dashboardState.projects.length}
                  mediaCount={overview?.activityBreakdown.mediaCount ?? $dashboardState.projects.reduce((acc, p) => acc + p.media.length, 0)}
                  documentsCount={overview?.activityBreakdown.documentsCount ?? (($profileState.profile?.education.length ?? 0) + ($profileState.profile?.socialLinks.length ?? 0))}
                  otherCount={overview?.activityBreakdown.otherCount ?? $liveDashboardState.feed.filter((f) => f.authorId === activeUser?.id).length}
                />
              </section>

              <!-- Trending Tags -->
              <section class="rounded-2xl border border-[#E8EAF6] bg-white p-4 shadow-[0_2px_10px_rgba(30,27,75,0.04)]">
                <div class="mb-3 flex items-center justify-between gap-2">
                  <h2 class="flex items-center gap-1.5 text-sm font-extrabold text-[#1E1B4B]">
                    <span>🔥</span>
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
                <div class="flex flex-wrap gap-1.5">
                  {#each overview?.trendingTags ?? [] as item (item.tag)}
                    {@const isSelected = $liveDashboardState.selectedTag === item.tag}
                    <button
                      type="button"
                      onclick={() => void handleSelectTag(item.tag)}
                      class="inline-flex cursor-pointer items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold transition {isSelected
                        ? 'bg-[#6D4AFF] text-white'
                        : 'bg-[#F3F1FF] text-[#5B3DF5] hover:bg-[#E7E3FF]'}"
                    >
                      <span>#{item.tag}</span>
                      <span class="text-[10px] opacity-70">{formatCompactNumber(item.count)}</span>
                    </button>
                  {/each}
                </div>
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
                      <!-- YouTube Thumbnail × Instagram Card Hybrid for Projects -->
                      <article class="group overflow-hidden rounded-2xl border border-[#E8EAF6] bg-white shadow-[0_2px_12px_rgba(30,27,75,0.05)] transition duration-200 hover:border-[#C4B5FD] hover:shadow-[0_10px_28px_rgba(109,74,255,0.10)]">
                        <!-- Full-Bleed YouTube 16:9 Thumbnail Stage -->
                        <div class="relative aspect-video w-full overflow-hidden bg-[#0E0720]">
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
                                  class="h-full w-full object-cover transition duration-500 group-hover:scale-[1.03]"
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

                          <!-- Subtle bottom gradient for badge legibility -->
                          {#if coverMedia?.kind !== 'video'}
                            <div class="pointer-events-none absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-black/75 via-black/25 to-transparent"></div>
                          {/if}

                          <!-- Top-Left Status / Draft Floating Pill -->
                          <div class="pointer-events-none absolute top-3 left-3 flex flex-wrap items-center gap-1.5">
                            {#if project.isDraft}
                              <span class="inline-flex items-center gap-1 rounded-full bg-amber-500/95 px-2.5 py-0.5 text-[10px] font-extrabold tracking-wide text-white uppercase shadow-xs">
                                Draft
                              </span>
                            {:else}
                              <span class="inline-flex items-center gap-1 rounded-full bg-black/75 px-2.5 py-0.5 text-[10px] font-extrabold tracking-wide text-white uppercase backdrop-blur-md">
                                <span class="h-1.5 w-1.5 rounded-full {project.status === 'completed' ? 'bg-emerald-400' : 'bg-fuchsia-400'}"></span>
                                <span>{project.status.replace('_', ' ')}</span>
                              </span>
                            {/if}
                            {#if project.membershipRole}
                              <span class="rounded-full bg-[#7C3AED]/90 px-2 py-0.5 text-[10px] font-bold capitalize text-white backdrop-blur-md">
                                {project.membershipRole}
                              </span>
                            {/if}
                          </div>

                          <!-- Top-Right Media Counter / Video Chip (YouTube style) -->
                          {#if project.media.length > 0}
                            <span class="pointer-events-none absolute top-3 right-3 inline-flex items-center gap-1 rounded-md bg-black/75 px-2 py-0.5 text-[10px] font-bold text-white backdrop-blur-md">
                              <Icon name={coverMedia?.kind === 'video' ? 'play' : 'image'} size={10} />
                              <span>{project.media.length}</span>
                            </span>
                          {/if}

                          <!-- Bottom-Right YouTube-Style Sector Tag -->
                          {#if coverMedia?.kind !== 'video'}
                            <span class="pointer-events-none absolute right-3 bottom-2.5 rounded-md bg-black/80 px-2 py-0.5 text-[10px] font-bold text-white backdrop-blur-xs">
                              {project.sector}
                            </span>
                          {/if}
                        </div>

                        <!-- YouTube Channel-Row Metadata + Instagram Caption & Hashtags -->
                        <div class="flex flex-col gap-3 p-4">
                          <div class="flex items-start gap-3">
                            <div class="shrink-0 rounded-full bg-gradient-to-tr from-[#7C3AED] via-[#A855F7] to-[#EC4899] p-[2px]">
                              <div class="rounded-full bg-white p-[1px]">
                                <Avatar name={project.authorName} size="sm" />
                              </div>
                            </div>
                            <div class="min-w-0 flex-1">
                              <a
                                href={`/projects/${project.id}`}
                                class="line-clamp-2 text-[15px] leading-snug font-extrabold text-[#1E1B4B] no-underline transition hover:text-[#6D4AFF] hover:no-underline"
                              >
                                {project.title}
                              </a>
                              <div class="mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11px] font-medium text-slate-500">
                                <span class="font-semibold text-slate-700">{project.authorName}</span>
                                <span>·</span>
                                <span>@{project.authorHandle}</span>
                                <span>·</span>
                                <span>{project.contributorsCount} contributor{project.contributorsCount === 1 ? '' : 's'}</span>
                                <span>·</span>
                                <span>{project.updatedLabel}</span>
                              </div>
                            </div>
                          </div>

                          {#if project.brief}
                            <p class="line-clamp-2 text-xs leading-relaxed text-slate-600">{project.brief}</p>
                          {/if}

                          <!-- Interactive Project Hashtags (Author Only; Read-Only for Viewers) -->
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

                          <!-- Instagram-Style Bottom Engagement & Creator Action Bar -->
                          <div class="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2.5 text-xs">
                            <div class="flex items-center gap-4 text-slate-600">
                              <button
                                type="button"
                                onclick={() => void handleToggleProjectLike(project.id)}
                                class="inline-flex cursor-pointer items-center gap-1.5 font-bold transition active:scale-95 {project.isLiked
                                  ? 'text-rose-500'
                                  : 'hover:text-rose-500'}"
                              >
                                <Icon name="heart" size={17} />
                                <span class="tabular-nums">{project.likesCount ?? 0}</span>
                              </button>
                              <button
                                type="button"
                                onclick={() => toggleProjectComments(project.id)}
                                class="inline-flex cursor-pointer items-center gap-1.5 font-bold transition hover:text-[#6D4AFF]"
                              >
                                <Icon name="message-square" size={17} />
                                <span class="tabular-nums">{project.commentsCount ?? project.comments?.length ?? 0}</span>
                              </button>
                              <button
                                type="button"
                                onclick={() => prefillProjectUpdate(project.id)}
                                class="inline-flex cursor-pointer items-center gap-1 font-bold text-slate-600 transition hover:text-[#6D4AFF]"
                                title="Share project update to feed"
                              >
                                <Icon name="send" size={15} />
                                <span>Share</span>
                              </button>
                            </div>
                            <div class="flex flex-wrap items-center gap-1.5">
                              {#if isProjectAuthor}
                                <a
                                  href={`/projects/${project.id}/edit`}
                                  class="inline-flex cursor-pointer items-center gap-1 rounded-full border border-[#DDD6FE] bg-[#F5F3FF] px-2.5 py-1 text-[11px] font-bold text-[#5B3DF5] no-underline transition hover:bg-[#EDE9FE] hover:no-underline"
                                >
                                  <Icon name="file-text" size={12} />
                                  <span>{project.isDraft ? 'Resume Draft' : $t.forms.editProject}</span>
                                </a>
                                <button
                                  type="button"
                                  onclick={() => (invitingProjectId = project.id)}
                                  class="inline-flex cursor-pointer items-center gap-1 rounded-full border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-bold text-slate-700 transition hover:border-[#C4B5FD] hover:text-[#5B3DF5]"
                                >
                                  <Icon name="users" size={12} />
                                  <span>Invite</span>
                                </button>
                                <button
                                  type="button"
                                  onclick={() => (managingMediaProjectId = project.id)}
                                  class="inline-flex cursor-pointer items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50/70 px-2.5 py-1 text-[11px] font-bold text-emerald-700 transition hover:bg-emerald-100"
                                >
                                  <Icon name="image" size={12} />
                                  <span>Media</span>
                                </button>
                              {:else}
                                <a
                                  href={`/projects/${project.id}`}
                                  class="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-[11px] font-bold text-slate-700 no-underline transition hover:border-[#C4B5FD] hover:text-[#6D4AFF] hover:no-underline"
                                >
                                  <Icon name="eye" size={12} />
                                  <span>View Project</span>
                                </a>
                              {/if}
                            </div>
                          </div>

                          <!-- Threaded Project Comments -->
                          {#if expandedProjectCommentIds.includes(project.id)}
                            <div class="flex flex-col gap-2 rounded-xl bg-[#F8F9FE] p-3">
                              {#each project.comments ?? [] as cmt (cmt.id)}
                                <div class="flex flex-col gap-0.5 rounded-lg bg-white px-3 py-2 text-xs shadow-2xs">
                                  <div class="flex items-center justify-between">
                                    <strong class="text-[#1E1B4B]">{cmt.authorName}</strong>
                                    <span class="text-[10px] text-slate-400">{formatRelativeTime(cmt.createdAt)}</span>
                                  </div>
                                  <p class="text-slate-600">{cmt.body}</p>
                                </div>
                              {/each}
                              <form class="flex gap-2" onsubmit={(e) => void handleAddProjectComment(e, project.id)}>
                                <input
                                  type="text"
                                  value={projectCommentDrafts[project.id] ?? ''}
                                  oninput={(e) =>
                                    (projectCommentDrafts = { ...projectCommentDrafts, [project.id]: e.currentTarget.value })}
                                  placeholder="Comment on this project..."
                                  class="flex-1 rounded-full border border-[#E8EAF6] bg-white px-3.5 py-1.5 text-xs focus:border-[#6D4AFF] focus:outline-none"
                                />
                                <button
                                  type="submit"
                                  class="cursor-pointer rounded-full bg-[#6D4AFF] px-3.5 py-1.5 text-xs font-bold text-white"
                                >
                                  Comment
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
                    <!-- Instagram Story-Ring Header + Full-Bleed YouTube 16:9 Media Stage + Instagram Action Row -->
                    <article class="overflow-hidden rounded-2xl border border-[#E8EAF6] bg-white shadow-[0_2px_12px_rgba(30,27,75,0.05)] transition duration-200 hover:border-[#DDD6FE]">
                      <!-- Instagram-Style Creator Header -->
                      <div class="flex items-center justify-between gap-3 px-4 py-3">
                        <div class="flex min-w-0 items-center gap-2.5">
                          <div class="shrink-0 rounded-full bg-gradient-to-tr from-[#7C3AED] via-[#A855F7] to-[#EC4899] p-[2px]">
                            <div class="rounded-full bg-white p-[1.5px]">
                              <Avatar name={post.authorName} src={post.authorAvatarUrl} size="sm" />
                            </div>
                          </div>
                          <div class="min-w-0">
                            <div class="flex flex-wrap items-center gap-1.5">
                              <strong class="truncate text-sm font-extrabold text-[#1E1B4B]">
                                {post.authorName}
                              </strong>
                              <span class="text-[11px] font-medium text-slate-400">
                                · {formatRelativeTime(post.createdAt)}
                              </span>
                            </div>
                            <span class="block truncate text-[11px] text-slate-500">
                              {post.authorSubtitle ?? `@${post.authorHandle} · ${post.authorRole}`}
                            </span>
                          </div>
                        </div>

                        <div class="flex shrink-0 items-center gap-1.5">
                          {#if isPostAuthor}
                            <a
                              href={`/posts/${post.id}/edit`}
                              class="inline-flex items-center gap-1 rounded-full border border-[#DDD6FE] bg-[#F5F3FF] px-3 py-1 text-[11px] font-bold text-[#5B3DF5] no-underline transition hover:bg-[#EDE9FE] hover:no-underline"
                            >
                              <Icon name="file-text" size={12} />
                              <span>Edit</span>
                            </a>
                          {:else}
                            <a
                              href={`/posts/${post.id}`}
                              title="View post"
                              class="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-500 no-underline transition hover:border-[#C4B5FD] hover:text-[#5B3DF5] hover:no-underline"
                            >
                              <Icon name="eye" size={12} />
                              <span>View</span>
                            </a>
                            <button
                              type="button"
                              onclick={() => void handleToggleFollow(post.authorId, post.authorName)}
                              class="shrink-0 cursor-pointer rounded-full px-3.5 py-1 text-[11px] font-bold transition {post.isFollowingAuthor
                                ? 'border border-[#DDD6FE] bg-[#F3F1FF] text-[#5B3DF5]'
                                : 'bg-[#7C3AED] text-white hover:bg-[#6D28D9]'}"
                            >
                              {post.isFollowingAuthor ? 'Following' : 'Follow'}
                            </button>
                          {/if}
                        </div>
                      </div>

                      <!-- Full-Bleed Edge-to-Edge YouTube 16:9 × Instagram Swipeable Media Stage -->
                      {#if post.media.length > 0}
                        <MediaGalleryGrid
                          bleed
                          sourceProjectTitle={post.projectTitle ?? undefined}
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

                      <!-- Linked Project Bar (YouTube Video-Link Strip style) -->
                      {#if post.projectTitle}
                        <div class="flex items-center justify-between gap-2 border-b border-slate-100 bg-[#FAF9FF] px-4 py-2">
                          <div class="flex min-w-0 items-center gap-1.5 text-xs font-bold text-[#5B3DF5]">
                            <Icon name="rocket" size={13} class="shrink-0" />
                            {#if post.projectId}
                              <a
                                href={`/projects/${post.projectId}`}
                                class="truncate text-[#5B3DF5] no-underline hover:underline"
                              >
                                {post.projectTitle}
                              </a>
                            {:else}
                              <span class="truncate">{post.projectTitle}</span>
                            {/if}
                          </div>
                          {#if post.projectId}
                            <a
                              href={`/projects/${post.projectId}`}
                              class="shrink-0 text-[11px] font-bold text-[#7C3AED] no-underline hover:underline"
                            >
                              Explore →
                            </a>
                          {/if}
                        </div>
                      {/if}

                      <!-- Instagram Action Bar + Caption + Hashtags + Comments -->
                      <div class="flex flex-col gap-2.5 px-4 pt-3 pb-4">
                        <!-- Action Icons Row (Instagram layout: Heart, Comment, Repost left · Bookmark right) -->
                        <div class="flex items-center justify-between">
                          <div class="flex items-center gap-4 text-slate-700">
                            <button
                              type="button"
                              onclick={() => void toggleLivePostLike(post.id)}
                              aria-label={post.isLiked ? 'Unlike post' : 'Like post'}
                              class="inline-flex cursor-pointer items-center gap-1.5 text-xs font-bold transition active:scale-90 {post.isLiked
                                ? 'text-rose-500'
                                : 'hover:text-rose-500'}"
                            >
                              <Icon name="heart" size={19} />
                              <span class="tabular-nums">{post.likesCount}</span>
                            </button>
                            <button
                              type="button"
                              onclick={() => toggleComments(post.id)}
                              aria-label="Toggle comments"
                              class="inline-flex cursor-pointer items-center gap-1.5 text-xs font-bold transition hover:text-[#6D4AFF]"
                            >
                              <Icon name="message-square" size={19} />
                              <span class="tabular-nums">{post.commentsCount}</span>
                            </button>
                            <button
                              type="button"
                              onclick={() => void toggleLivePostRepost(post.id)}
                              class="inline-flex cursor-pointer items-center gap-1.5 text-xs font-bold transition {post.isReposted
                                ? 'text-emerald-600'
                                : 'hover:text-emerald-600'}"
                              title="Repost"
                            >
                              <Icon name="send" size={18} />
                              <span class="tabular-nums">{post.repostCount}</span>
                            </button>
                            <button
                              type="button"
                              onclick={() => void sharePublicPostLink(post.id, post.authorName, post.body)}
                              class="inline-flex cursor-pointer items-center gap-1 text-xs font-bold text-slate-600 transition hover:text-[#6D4AFF]"
                              title="Copy public share link (anyone can view without an account)"
                            >
                              <Icon name="link" size={17} />
                              <span class="hidden sm:inline">Share</span>
                            </button>
                          </div>

                          <button
                            type="button"
                            onclick={() => void toggleLivePostBookmark(post.id)}
                            aria-label={post.isBookmarked ? 'Remove bookmark' : 'Bookmark post'}
                            class="inline-flex cursor-pointer items-center gap-1 text-slate-700 transition active:scale-90 {post.isBookmarked
                              ? 'text-[#6D4AFF]'
                              : 'hover:text-[#6D4AFF]'}"
                          >
                            <Icon name="bookmark" size={19} />
                          </button>
                        </div>

                        <!-- YouTube-Style Stats Line + Instagram Bold-Username Caption -->
                        <div class="space-y-1">
                          <div class="flex flex-wrap items-center gap-2 text-[11px] font-bold text-[#1E1B4B]">
                            <span>{post.likesCount} {post.likesCount === 1 ? 'like' : 'likes'}</span>
                            {#if post.commentsCount > 0}
                              <span class="text-slate-300">·</span>
                              <button
                                type="button"
                                onclick={() => toggleComments(post.id)}
                                class="cursor-pointer font-semibold text-slate-500 hover:text-[#6D4AFF]"
                              >
                                {post.commentsCount} {post.commentsCount === 1 ? 'comment' : 'comments'}
                              </button>
                            {/if}
                          </div>
                          <p class="text-[13px] leading-relaxed text-slate-700">
                            <strong class="mr-1.5 font-extrabold text-[#1E1B4B]">{post.authorName}</strong>
                            <span>{post.body}</span>
                          </p>
                        </div>

                        <!-- Compact Hashtag Pills (Author can Add/Remove inline) -->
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

                        <!-- Threaded Comments (Instagram-style collapsible thread + quick pill input) -->
                        {#if commentsOpen}
                          <div class="mt-1 flex flex-col gap-2 rounded-xl bg-[#F8F9FE] p-3">
                            {#each post.comments as cmt (cmt.id)}
                              <div class="flex flex-col gap-1 rounded-lg bg-white px-3 py-2 text-xs shadow-2xs">
                                <div class="flex items-center justify-between gap-2">
                                  <strong class="text-[#1E1B4B]">{cmt.authorName}</strong>
                                  <span class="text-[10px] text-slate-400">{formatRelativeTime(cmt.createdAt)}</span>
                                </div>
                                <p class="text-slate-600">{cmt.body}</p>
                                <div class="flex items-center gap-2 pt-0.5">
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
                                placeholder="Write a comment..."
                                class="flex-1 rounded-full border border-[#E8EAF6] bg-white px-3.5 py-1.5 text-xs focus:border-[#6D4AFF] focus:outline-none"
                              />
                              <button
                                type="submit"
                                class="cursor-pointer rounded-full bg-[#6D4AFF] px-3.5 py-1.5 text-xs font-bold text-white"
                              >
                                Reply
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
                      <Avatar name={fp.authorName} src={fp.authorAvatarUrl} size="sm" />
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
          <section class="rounded-2xl border border-[#E8EAF6] bg-white p-4 shadow-[0_2px_10px_rgba(30,27,75,0.04)]">
            <div class="mb-3 flex items-center justify-between gap-2">
              <h2 class="flex items-center gap-1.5 text-sm font-extrabold text-[#1E1B4B]">
                <span>🔥</span>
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
            <div class="flex flex-wrap gap-1.5">
              {#each overview?.trendingTags ?? [] as item (item.tag)}
                {@const isSelected = $liveDashboardState.selectedTag === item.tag}
                <button
                  type="button"
                  onclick={() => void handleSelectTag(item.tag)}
                  class="inline-flex cursor-pointer items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold transition {isSelected
                    ? 'bg-[#6D4AFF] text-white'
                    : 'bg-[#F3F1FF] text-[#5B3DF5] hover:bg-[#E7E3FF]'}"
                >
                  <span>#{item.tag}</span>
                  <span class="text-[10px] opacity-70">{formatCompactNumber(item.count)}</span>
                </button>
              {/each}
            </div>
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

          <!-- 4. Google Display Ads -->
          {#if $shouldShowAds}
            <GoogleAdSlot
              slot="dashboard-right-top"
              variant="sidebar"
              label="Google Ads · Sponsored"
            />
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

<style>
  .hero-banner {
    background: linear-gradient(115deg, #1a1744 0%, #37298a 52%, #6d4aff 100%);
  }
</style>
