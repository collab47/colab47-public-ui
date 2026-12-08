<script lang="ts">
  import { page } from '$app/stores';
  import { onMount } from 'svelte';
  import { ApiError, ensureFreshSession } from '$lib/api/client';
  import { dashboardApi, type LiveFeedPost } from '$lib/api/dashboard.api';
  import { getDashboardPath } from '$lib/dashboards/role-dashboards';
  import MediaGalleryGrid from '$lib/components/dashboard/MediaGalleryGrid.svelte';
  import { authState, isAuthenticated, profileState, pushToast, t } from '$lib/stores';
  import { Avatar, Button, Icon, Spinner } from '$ui';

  const postId = $derived($page.params.id ?? '');
  const activeUser = $derived($profileState.profile ?? $authState.user);
  const dashboardHref = $derived(getDashboardPath(activeUser?.accountType ?? 'student'));

  let isLoading = $state(true);
  let loadError = $state('');
  let post = $state<LiveFeedPost | null>(null);
  let copiedShareLink = $state(false);

  const isAuthor = $derived(
    Boolean(post && (post.canEdit || (activeUser && post.authorId === activeUser.id))),
  );

  async function copyPublicShareLink(): Promise<void> {
    if (typeof window === 'undefined' || !post) return;
    const shareUrl = `${window.location.origin}/posts/${post.id}`;
    try {
      if (navigator.share) {
        await navigator.share({
          title: `${post.authorName} on Collab47`,
          text: post.body.slice(0, 140),
          url: shareUrl,
        });
        return;
      }
    } catch {
      // User cancelled native share sheet or unsupported — fallback to clipboard
    }

    try {
      await navigator.clipboard.writeText(shareUrl);
      copiedShareLink = true;
      setTimeout(() => (copiedShareLink = false), 2200);
      pushToast({
        tone: 'success',
        title: 'Public link copied!',
        message: 'Anyone can view this post using this link — no Collab47 account required.',
      });
    } catch {
      pushToast({ tone: 'info', title: 'Shareable link', message: shareUrl });
    }
  }

  onMount(async () => {
    let hasSession = false;
    try {
      hasSession = await ensureFreshSession();
    } catch {
      hasSession = false;
    }

    try {
      post = await dashboardApi.getPost(postId, {
        auth: Boolean(hasSession && authState.get().accessToken),
      });
    } catch (err) {
      loadError = err instanceof ApiError ? err.message : 'Unable to load post.';
    } finally {
      isLoading = false;
    }
  });
</script>

<svelte:head>
  <title>{post ? `${post.authorName} on Collab47` : 'Shared Post · Collab47'}</title>
  {#if post}
    <meta name="description" content={post.body.slice(0, 160)} />
  {/if}
</svelte:head>

<div class="mx-auto flex w-full max-w-2xl flex-col gap-5 px-4 py-6 pb-16 sm:px-6">
  <div class="flex flex-wrap items-center justify-between gap-3">
    {#if $isAuthenticated}
      <a
        href={dashboardHref}
        class="inline-flex items-center gap-1.5 rounded-xl border border-[#E2E5F5] bg-white px-3 py-2 text-xs font-bold text-[#1E1B4B] no-underline shadow-xs transition hover:border-[#6D4AFF] hover:text-[#6D4AFF] hover:no-underline"
      >
        <Icon name="arrow-left" size={14} />
        <span>{$t.forms.backToDashboard}</span>
      </a>
    {:else}
      <a
        href="/"
        class="inline-flex items-center gap-1.5 rounded-xl border border-[#E2E5F5] bg-white px-3 py-2 text-xs font-bold text-[#1E1B4B] no-underline shadow-xs transition hover:border-[#6D4AFF] hover:text-[#6D4AFF] hover:no-underline"
      >
        <Icon name="arrow-left" size={14} />
        <span>Explore Collab47</span>
      </a>
    {/if}

    {#if post}
      <div class="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onclick={() => void copyPublicShareLink()}
          class="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[#DDD6FE] bg-[#F5F3FF] px-3.5 py-2 text-xs font-bold text-[#5B3DF5] transition hover:bg-[#EDE9FE]"
        >
          <Icon name={copiedShareLink ? 'check' : 'link'} size={14} />
          <span>{copiedShareLink ? 'Link Copied' : 'Copy Share Link'}</span>
        </button>

        {#if isAuthor}
          <a
            href={`/posts/${post.id}/edit`}
            class="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#6366F1] via-[#7C3AED] to-[#8B5CF6] px-4 py-2 text-xs font-bold text-white no-underline shadow-sm transition hover:brightness-105 hover:no-underline"
          >
            <Icon name="file-text" size={14} />
            <span>Edit Post</span>
          </a>
        {/if}
      </div>
    {/if}
  </div>

  {#if isLoading}
    <div class="flex min-h-[40vh] flex-col items-center justify-center gap-3 rounded-2xl border border-[#E8EAF6] bg-white p-10">
      <Spinner size="lg" />
      <p class="text-sm font-semibold text-slate-600">Loading post...</p>
    </div>
  {:else if loadError || !post}
    <div class="flex flex-col items-start gap-2 rounded-2xl border border-rose-200 bg-rose-50 p-6 text-xs text-rose-700">
      <strong class="text-sm font-extrabold text-rose-800">Post unavailable</strong>
      <p>{loadError || 'Post not found.'}</p>
    </div>
  {:else}
    <article class="flex flex-col gap-4 overflow-hidden rounded-2xl border border-[#E8EAF6] bg-white p-5 shadow-xs sm:p-6">
      <div class="flex items-center justify-between gap-3">
        <a href={`/u/${post.authorHandle}`} class="flex min-w-0 items-center gap-2.5 no-underline hover:no-underline">
          <Avatar name={post.authorName} src={post.authorAvatarUrl} size="sm" ring />
          <div class="min-w-0">
            <strong class="block truncate text-sm font-extrabold text-[#1E1B4B] hover:text-[#6D4AFF]">
              {post.authorName}
            </strong>
            <span class="block truncate text-xs text-slate-500">
              {post.authorSubtitle ?? `@${post.authorHandle} · ${post.authorRole}`}
            </span>
          </div>
        </a>
        <span class="shrink-0 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[11px] font-bold text-emerald-700">
          Public Post
        </span>
      </div>

      {#if post.projectTitle && post.projectId}
        <a
          href={`/projects/${post.projectId}`}
          class="inline-flex w-fit items-center gap-1.5 rounded-full bg-[#F3F1FF] px-3 py-1 text-xs font-bold text-[#5B3DF5] no-underline hover:bg-[#EDE9FE] hover:no-underline"
        >
          <Icon name="rocket" size={13} />
          <span>{post.projectTitle}</span>
        </a>
      {/if}

      <p class="whitespace-pre-line text-sm leading-relaxed text-slate-700">{post.body}</p>

      {#if post.media.length > 0}
        <MediaGalleryGrid
          sourceProjectTitle={post.projectTitle ?? undefined}
          items={post.media.map((m, idx) => ({
            id: m.id,
            projectId: post?.projectId ?? 'feed',
            kind: m.kind === 'video' ? 'video' : 'image',
            url: m.url,
            title: m.title,
            isCover: idx === 0 && m.kind === 'image',
            uploadedAtLabel: '',
          }))}
        />
      {/if}

      {#if post.tags.length > 0 && !post.projectId && post.postType !== 'project_showcase'}
        <div class="flex flex-wrap gap-1.5">
          {#each post.tags as tag (tag)}
            <span class="rounded-full bg-[#F3F1FF] px-2.5 py-0.5 text-[11px] font-semibold text-[#5B3DF5]">
              #{tag}
            </span>
          {/each}
        </div>
      {/if}

      <div class="flex flex-wrap items-center justify-between gap-3 border-t border-[#F1F2FA] pt-3 text-xs font-semibold text-slate-500">
        <div class="flex items-center gap-5">
          <span>{post.likesCount} Likes</span>
          <span>{post.commentsCount} Comments</span>
          <span>{post.viewsCount} Views</span>
        </div>
        <button
          type="button"
          onclick={() => void copyPublicShareLink()}
          class="inline-flex cursor-pointer items-center gap-1 font-bold text-[#6D4AFF] hover:underline"
        >
          <Icon name="link" size={13} />
          <span>Share Link</span>
        </button>
      </div>

      {#if post.comments && post.comments.length > 0}
        <div class="flex flex-col gap-2 border-t border-[#F1F2FA] pt-3">
          <h3 class="text-xs font-extrabold uppercase tracking-wide text-slate-500">
            Comments ({post.comments.length})
          </h3>
          {#each post.comments as cmt (cmt.id)}
            <div class="rounded-xl bg-[#F8F9FE] px-3.5 py-2.5 text-xs">
              <div class="flex items-center gap-2">
                <a href={`/u/${cmt.authorHandle}`} class="inline-flex min-w-0 items-center gap-2 no-underline hover:no-underline">
                  <Avatar name={cmt.authorName} src={cmt.authorAvatarUrl} size="xs" />
                  <strong class="truncate text-[#1E1B4B] hover:text-[#6D4AFF]">{cmt.authorName}</strong>
                </a>
              </div>
              <p class="mt-1 pl-8 text-slate-600">{cmt.body}</p>
            </div>
          {/each}
        </div>
      {/if}
    </article>

    {#if !$isAuthenticated}
      <div class="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#DDD6FE] bg-[#FAF8FF] px-5 py-4">
        <div>
          <strong class="block text-sm font-extrabold text-[#1E1B4B]">
            Welcome to India's own Innovation Platform
          </strong>
          <p class="text-xs text-slate-600">
            Join Collab47 to share your designs, prototypes, and hardware builds with innovators across India.
          </p>
        </div>
        <div class="flex items-center gap-2">
          <Button variant="outline" size="sm" href="/login">Sign In</Button>
          <Button variant="primary" size="sm" href="/signup">Sign Up Free</Button>
        </div>
      </div>
    {/if}
  {/if}
</div>
