<script lang="ts">
  import type { BadgeCategory, BadgeTier, UserBadgesSummary } from '$lib/api/badges.api';
  import Badge from './Badge.svelte';
  import BadgeIcon from './BadgeIcon.svelte';
  import Icon from './Icon.svelte';

  interface Props {
    summary: UserBadgesSummary;
    compact?: boolean;
    fullWidthItems?: boolean;
    publicOnly?: boolean;
  }

  let { summary, compact = false, fullWidthItems = false, publicOnly = false }: Props = $props();

  let selectedCategory = $state<'all' | BadgeCategory>('all');

  const CATEGORY_TABS: ReadonlyArray<{ id: 'all' | BadgeCategory; label: string }> = [
    { id: 'all', label: 'All' },
    { id: 'images', label: 'Images' },
    { id: 'videos', label: 'Videos' },
    { id: 'posts', label: 'Posts' },
    { id: 'feeds', label: 'Feeds' },
    { id: 'projects', label: 'Projects' },
    { id: 'profile', label: 'Profile' },
  ];

  const TIER_STYLES: Record<BadgeTier, { ring: string; bg: string; text: string; pill: 'saffron' | 'moss' | 'neutral' | 'ink' }> = {
    bronze: {
      ring: 'border-amber-300/80',
      bg: 'bg-amber-50/90',
      text: 'text-amber-700',
      pill: 'saffron',
    },
    silver: {
      ring: 'border-slate-300',
      bg: 'bg-slate-50',
      text: 'text-slate-700',
      pill: 'neutral',
    },
    gold: {
      ring: 'border-yellow-400',
      bg: 'bg-yellow-50/90',
      text: 'text-yellow-700',
      pill: 'saffron',
    },
    platinum: {
      ring: 'border-violet-400',
      bg: 'bg-violet-50/90',
      text: 'text-violet-700',
      pill: 'ink',
    },
  };

  const earnedBadges = $derived(summary.badges.filter((b) => b.earned));
  const compactOrderedBadges = $derived([
    ...earnedBadges,
    ...summary.badges.filter((b) => !b.earned),
  ]);

  const visibleBadges = $derived.by(() => {
    const base = publicOnly ? earnedBadges : summary.badges;
    if (selectedCategory === 'all') return base;
    return base.filter((b) => b.category === selectedCategory);
  });

  const levelProgress = $derived.by(() => {
    if (summary.nextLevelPoints <= 0) return 100;
    if (summary.totalPoints >= summary.nextLevelPoints) return 100;
    return Math.min(100, Math.round((summary.totalPoints / summary.nextLevelPoints) * 100));
  });
</script>

{#if compact}
  <div class="flex flex-col gap-3">
    <div class="flex items-center justify-between gap-2 rounded-xl border border-[#EAE4FF] bg-[#F7F4FF] px-3.5 py-3">
      <div>
        <span class="text-[10px] font-extrabold tracking-wide text-[#7C3AED] uppercase">
          Level {summary.level} · {summary.levelTitle}
        </span>
        <strong class="mt-0.5 block text-[13px] font-extrabold text-slate-900">
          {summary.earnedCount} / {summary.totalBadges} Badges · {summary.totalPoints} pts
        </strong>
      </div>
      <BadgeIcon badgeCode="power_innovator" tier="gold" earned={true} size={38} />
    </div>

    {#if fullWidthItems}
      <div class="flex w-full flex-col gap-2">
        {#each compactOrderedBadges.slice(0, 5) as badge (badge.badgeCode)}
          {@const style = TIER_STYLES[badge.tier]}
          <div
            title="{badge.name} ({badge.earned ? `+${badge.points} pts` : `${badge.currentValue}/${badge.criteriaThreshold}`}): {badge.description}"
            class="flex h-[46px] w-full items-center justify-between gap-2 rounded-full border px-3 transition {badge.earned
              ? `${style.ring} ${style.bg} ${style.text}`
              : 'border-[#E6E0FF] bg-[#F8F6FF] text-slate-600'}"
          >
            <div class="flex min-w-0 flex-1 items-center gap-2">
              <span class="shrink-0 {badge.earned ? '' : 'opacity-70'}">
                <BadgeIcon badgeCode={badge.badgeCode} tier={badge.tier} earned={badge.earned} size={24} />
              </span>
              <span class="block truncate text-xs font-bold">
                {badge.name}
              </span>
            </div>
            <span class="shrink-0 rounded-full bg-white/80 px-2 py-0.5 text-[10px] font-extrabold {badge.earned ? style.text : 'text-[#6D28D9]'}">
              {badge.earned ? `+${badge.points} pts` : `${badge.currentValue}/${badge.criteriaThreshold}`}
            </span>
          </div>
        {/each}
      </div>
    {:else if earnedBadges.length === 0}
      <div class="flex flex-col gap-2">
        <div class="flex flex-wrap items-center gap-1.5">
          {#each summary.badges.slice(0, 6) as badge (badge.badgeCode)}
            <span
              title="{badge.name} (Locked): {badge.description}"
              class="inline-flex opacity-75 transition hover:scale-105 hover:opacity-100"
            >
              <BadgeIcon badgeCode={badge.badgeCode} tier={badge.tier} earned={false} size={28} />
            </span>
          {/each}
        </div>
        <p class="text-[11px] text-slate-500">
          Upload images/videos, publish posts &amp; projects, or update your profile to unlock badges!
        </p>
      </div>
    {:else}
      <!-- Compact Earned Badge Mini-Pills -->
      <div class="flex flex-wrap items-center gap-1.5">
        {#each earnedBadges.slice(0, 6) as badge (badge.badgeCode)}
          {@const style = TIER_STYLES[badge.tier]}
          <span
            title="{badge.name} (+{badge.points} pts): {badge.description}"
            class="inline-flex items-center gap-1 rounded-full border py-0.5 pr-2 pl-0.5 text-[10px] font-bold shadow-2xs transition hover:scale-[1.03] {style.ring} {style.bg} {style.text}"
          >
            <BadgeIcon badgeCode={badge.badgeCode} tier={badge.tier} earned={true} size={20} />
            <span>{badge.name}</span>
          </span>
        {/each}
      </div>
    {/if}
  </div>
{:else}
  <div class="flex flex-col gap-5">
    <!-- Level, Points & Unlocked Short Badge Icons Strip -->
    <div class="flex flex-col gap-3 rounded-2xl border border-[#DDD6FE] bg-gradient-to-r from-[#FAF9FF] via-white to-[#FFF7ED] p-4">
      <div class="flex flex-wrap items-center justify-between gap-4">
        <div class="flex items-center gap-3">
          <BadgeIcon badgeCode="profile_allstar" tier="platinum" earned={true} size={52} />
          <div>
            <div class="flex flex-wrap items-center gap-2">
              <strong class="text-lg font-extrabold text-[#1E1B4B]">
                Level {summary.level} · {summary.levelTitle}
              </strong>
              <Badge tone="saffron">{summary.totalPoints} pts</Badge>
            </div>
            <p class="mt-0.5 text-xs text-slate-600">
              {summary.earnedCount} of {summary.totalBadges} badges unlocked across Images, Videos, Posts, Feeds, Projects &amp; Profile
            </p>
          </div>
        </div>

        <div class="min-w-[180px]">
          <div class="flex items-center justify-between text-[11px] font-bold text-slate-600">
            <span>Level Progress</span>
            <span>{summary.totalPoints} / {summary.nextLevelPoints} pts</span>
          </div>
          <div class="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-slate-200">
            <div
              class="h-full rounded-full bg-gradient-to-r from-[#6366F1] via-[#7C3AED] to-[#D45F00] transition-all duration-500"
              style="width: {levelProgress}%;"
            ></div>
          </div>
        </div>
      </div>

      <!-- Compact Short Badge Icon Ribbon (all 14 emblems at a glance) -->
      <div class="flex flex-wrap items-center gap-2 border-t border-purple-100/80 pt-3">
        {#each (publicOnly ? earnedBadges : summary.badges) as badge (badge.badgeCode)}
          <span
            title="{badge.name} ({badge.earned ? 'Unlocked' : `${badge.currentValue}/${badge.criteriaThreshold}`}) — {badge.description}"
            class="inline-flex rounded-xl transition hover:-translate-y-0.5 hover:scale-105"
          >
            <BadgeIcon
              badgeCode={badge.badgeCode}
              tier={badge.tier}
              earned={badge.earned}
              size={36}
            />
          </span>
        {/each}
      </div>
    </div>

    <!-- Category Filter Pills -->
    {#if !publicOnly}
      <div class="flex flex-wrap gap-1.5">
        {#each CATEGORY_TABS as tab (tab.id)}
          <button
            type="button"
            onclick={() => (selectedCategory = tab.id)}
            class="cursor-pointer rounded-full px-3 py-1.5 text-xs font-bold transition {selectedCategory === tab.id
              ? 'bg-[#6D4AFF] text-white shadow-xs'
              : 'bg-[#F3F1FF] text-slate-600 hover:text-[#5B3DF5]'}"
          >
            {tab.label}
          </button>
        {/each}
      </div>
    {/if}

    <!-- Badges Grid -->
    {#if visibleBadges.length === 0}
      <p class="text-sm text-slate-500">No badges unlocked in this category yet.</p>
    {:else}
      <div class="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
        {#each visibleBadges as badge (badge.badgeCode)}
          {@const style = TIER_STYLES[badge.tier]}
          <div
            class="flex flex-col justify-between gap-3 rounded-2xl border p-4 transition {badge.earned
              ? `${style.ring} ${style.bg} shadow-xs`
              : 'border-slate-200 bg-white opacity-85'}"
          >
            <div class="flex items-start justify-between gap-2.5">
              <div class="flex items-start gap-3">
                <BadgeIcon
                  badgeCode={badge.badgeCode}
                  tier={badge.tier}
                  earned={badge.earned}
                  size={48}
                />
                <div>
                  <strong class="block text-sm font-extrabold text-slate-900">
                    {badge.name}
                  </strong>
                  <div class="mt-0.5 flex flex-wrap items-center gap-1.5">
                    <Badge tone={badge.earned ? style.pill : 'neutral'}>{badge.tier}</Badge>
                    <span class="text-[10px] font-bold uppercase tracking-wide text-slate-500">
                      {badge.category}
                    </span>
                  </div>
                </div>
              </div>
              <span class="shrink-0 text-xs font-extrabold {badge.earned ? style.text : 'text-slate-400'}">
                +{badge.points}
              </span>
            </div>

            <p class="text-xs leading-relaxed text-slate-600">{badge.description}</p>

            {#if badge.earned}
              <div class="flex items-center justify-between border-t border-black/5 pt-2 text-[11px] font-semibold text-logo-green">
                <span class="inline-flex items-center gap-1">
                  <Icon name="check-circle" size={13} />
                  <span>Unlocked</span>
                </span>
                {#if badge.earnedAt}
                  <span class="text-slate-500">
                    {new Date(badge.earnedAt).toLocaleDateString('en-IN', {
                      day: 'numeric',
                      month: 'short',
                      year: 'numeric',
                    })}
                  </span>
                {/if}
              </div>
            {:else}
              <div class="flex flex-col gap-1 border-t border-slate-100 pt-2">
                <div class="flex items-center justify-between text-[11px] font-semibold text-slate-500">
                  <span>Progress</span>
                  <span>
                    {Math.min(badge.currentValue, badge.criteriaThreshold)} / {badge.criteriaThreshold}
                  </span>
                </div>
                <div class="h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                  <div
                    class="h-full rounded-full bg-[#6D4AFF] transition-all"
                    style="width: {badge.progressPercent}%;"
                  ></div>
                </div>
              </div>
            {/if}
          </div>
        {/each}
      </div>
    {/if}
  </div>
{/if}
