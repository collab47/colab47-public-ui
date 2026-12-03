<script lang="ts">
  import type { WeeklyProgressionPoint } from '$lib/api/dashboard.api';

  interface Props {
    weeklyProgression?: readonly WeeklyProgressionPoint[];
    fallbackProjects?: number;
    fallbackPosts?: number;
    fallbackMedia?: number;
  }

  let {
    weeklyProgression = [],
    fallbackProjects = 0,
    fallbackPosts = 0,
    fallbackMedia = 0,
  }: Props = $props();

  const weeks = $derived.by((): WeeklyProgressionPoint[] => {
    if (weeklyProgression && weeklyProgression.length > 0) {
      return weeklyProgression.slice(-6).map((w) => ({
        ...w,
        projectsCount: Math.max(0, Number(w.projectsCount) || 0),
        postsCount: Math.max(0, Number(w.postsCount) || 0),
        mediaCount: Math.max(0, Number(w.mediaCount) || 0),
        totalCount:
          Math.max(0, Number(w.projectsCount) || 0) +
          Math.max(0, Number(w.postsCount) || 0) +
          Math.max(0, Number(w.mediaCount) || 0),
      }));
    }

    // Fallback 6-week series when weeklyProgression has not loaded yet
    const now = new Date();
    const list: WeeklyProgressionPoint[] = [];
    for (let i = 5; i >= 0; i -= 1) {
      const d = new Date(now.getTime() - i * 7 * 86400 * 1000);
      const isLatest = i === 0;
      const projectsCount = isLatest ? Math.max(0, Number(fallbackProjects) || 0) : 0;
      const postsCount = isLatest ? Math.max(0, Number(fallbackPosts) || 0) : 0;
      const mediaCount = isLatest ? Math.max(0, Number(fallbackMedia) || 0) : 0;
      list.push({
        weekStart: d.toISOString().slice(0, 10),
        weekLabel: isLatest ? 'This Wk' : `W${6 - i}`,
        projectsCount,
        postsCount,
        mediaCount,
        totalCount: projectsCount + postsCount + mediaCount,
      });
    }
    return list;
  });

  const maxWeeklyTotal = $derived(
    Math.max(1, ...weeks.map((w) => w.totalCount)),
  );

  const totals = $derived({
    projects: weeks.reduce((acc, w) => acc + w.projectsCount, 0),
    posts: weeks.reduce((acc, w) => acc + w.postsCount, 0),
    media: weeks.reduce((acc, w) => acc + w.mediaCount, 0),
    all: weeks.reduce((acc, w) => acc + w.totalCount, 0),
  });
</script>

<div class="flex w-full min-w-0 flex-col gap-3">
  <!-- Top Weekly Summary Strip -->
  <div class="flex items-center justify-between gap-2 text-[11px]">
    <span class="font-semibold text-slate-500">Last 6 weeks</span>
    <span class="rounded-full bg-[#F3F1FF] px-2 py-0.5 font-extrabold text-[#5B3DF5] tabular-nums">
      {totals.all} total
    </span>
  </div>

  <!-- Weekly Stacked Bar Chart -->
  <div
    class="relative flex h-[142px] w-full items-end gap-1.5 rounded-xl border border-slate-100 bg-slate-50/70 px-2.5 pt-6 pb-2"
    role="img"
    aria-label="Weekly progression bar chart over the last 6 weeks with {totals.all} total contributions"
  >
    <!-- Subtle Horizontal Gridlines -->
    <div class="pointer-events-none absolute inset-x-2.5 top-6 bottom-7 flex flex-col justify-between" aria-hidden="true">
      <div class="border-t border-dashed border-slate-200/80"></div>
      <div class="border-t border-dashed border-slate-200/80"></div>
      <div class="border-t border-slate-200"></div>
    </div>

    {#each weeks as week, idx (week.weekStart + idx)}
      {@const totalPct = week.totalCount > 0 ? Math.max(10, Math.round((week.totalCount / maxWeeklyTotal) * 100)) : 4}
      {@const projPct = week.totalCount > 0 ? (week.projectsCount / week.totalCount) * 100 : 0}
      {@const postPct = week.totalCount > 0 ? (week.postsCount / week.totalCount) * 100 : 0}
      {@const mediaPct = week.totalCount > 0 ? (week.mediaCount / week.totalCount) * 100 : 0}
      <div
        class="relative z-10 flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-1"
        title="{week.weekLabel}: {week.projectsCount} projects, {week.postsCount} posts, {week.mediaCount} media"
      >
        <span class="text-[10px] leading-none font-bold tabular-nums {week.totalCount > 0 ? 'text-slate-700' : 'text-slate-300'}">
          {week.totalCount}
        </span>

        <div class="flex h-[84px] w-full max-w-[26px] items-end justify-center">
          {#if week.totalCount > 0}
            <div
              class="flex w-full flex-col-reverse overflow-hidden rounded-t-md shadow-2xs transition-all duration-500 ease-out"
              style="height: {totalPct}%;"
            >
              {#if week.projectsCount > 0}
                <div class="w-full bg-[#6D4AFF]" style="height: {projPct}%;"></div>
              {/if}
              {#if week.postsCount > 0}
                <div class="w-full bg-[#0EA5E9]" style="height: {postPct}%;"></div>
              {/if}
              {#if week.mediaCount > 0}
                <div class="w-full bg-[#10B981]" style="height: {mediaPct}%;"></div>
              {/if}
            </div>
          {:else}
            <div class="h-1 w-full rounded-t-sm bg-slate-200"></div>
          {/if}
        </div>

        <span class="w-full truncate text-center text-[9.5px] leading-tight font-semibold {idx === weeks.length - 1 ? 'text-[#5B3DF5]' : 'text-slate-500'}">
          {week.weekLabel}
        </span>
      </div>
    {/each}
  </div>

  <!-- Compact Category Legend -->
  <div class="grid grid-cols-3 gap-1.5 text-[10.5px]">
    <div class="flex items-center justify-between gap-1 rounded-lg border border-purple-100 bg-[#F5F3FF] px-2 py-1.5">
      <span class="flex min-w-0 items-center gap-1 font-semibold text-slate-700">
        <span class="h-2 w-2 shrink-0 rounded-full bg-[#6D4AFF]"></span>
        <span class="truncate">Projects</span>
      </span>
      <strong class="shrink-0 font-extrabold text-[#4C1D95] tabular-nums">{totals.projects}</strong>
    </div>
    <div class="flex items-center justify-between gap-1 rounded-lg border border-sky-100 bg-sky-50 px-2 py-1.5">
      <span class="flex min-w-0 items-center gap-1 font-semibold text-slate-700">
        <span class="h-2 w-2 shrink-0 rounded-full bg-[#0EA5E9]"></span>
        <span class="truncate">Posts</span>
      </span>
      <strong class="shrink-0 font-extrabold text-sky-900 tabular-nums">{totals.posts}</strong>
    </div>
    <div class="flex items-center justify-between gap-1 rounded-lg border border-emerald-100 bg-emerald-50 px-2 py-1.5">
      <span class="flex min-w-0 items-center gap-1 font-semibold text-slate-700">
        <span class="h-2 w-2 shrink-0 rounded-full bg-[#10B981]"></span>
        <span class="truncate">Media</span>
      </span>
      <strong class="shrink-0 font-extrabold text-emerald-900 tabular-nums">{totals.media}</strong>
    </div>
  </div>
</div>
