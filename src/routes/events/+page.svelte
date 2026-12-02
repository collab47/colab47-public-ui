<script lang="ts">
  import { onMount } from 'svelte';
  import { ApiError, ensureFreshSession } from '$lib/api/client';
  import { dashboardApi, type UpcomingEvent } from '$lib/api/dashboard.api';
  import { getDashboardPath } from '$lib/dashboards/role-dashboards';
  import { currentUser, isAuthenticated, pushToast } from '$lib/stores';
  import { Footer, Icon, SeoHead, Spinner } from '$ui';

  let events = $state<UpcomingEvent[]>([]);
  let loading = $state(true);
  let selectedType = $state<string>('all');
  let searchQuery = $state('');
  let rsvpLoadingId = $state<string | null>(null);

  const dashboardHref = $derived(
    $currentUser ? getDashboardPath($currentUser.accountType) : '/dashboard',
  );

  const eventTypes = $derived.by(() => {
    const types = Array.from(new Set(events.map((e) => e.type).filter(Boolean)));
    return ['all', ...types];
  });

  const filteredEvents = $derived.by(() => {
    const q = searchQuery.trim().toLowerCase();
    return events.filter((evt) => {
      if (selectedType !== 'all' && evt.type !== selectedType) return false;
      if (!q) return true;
      return (
        evt.title.toLowerCase().includes(q) ||
        evt.organizer.toLowerCase().includes(q) ||
        (evt.venue ?? '').toLowerCase().includes(q) ||
        evt.type.toLowerCase().includes(q) ||
        evt.mode.toLowerCase().includes(q) ||
        (evt.tags ?? []).some((tg) => tg.toLowerCase().includes(q))
      );
    });
  });

  function formatTypeLabel(value: string): string {
    if (value === 'all') return 'All Events';
    return value
      .replace(/_/g, ' ')
      .replace(/\b\w/g, (ch) => ch.toUpperCase());
  }

  function formatDateBadge(iso: string): { month: string; day: string; year: string } {
    const d = new Date(iso);
    return {
      month: d.toLocaleString('en-US', { month: 'short' }).toUpperCase(),
      day: String(d.getDate()).padStart(2, '0'),
      year: String(d.getFullYear()),
    };
  }

  function formatDateRange(startIso: string, endIso: string): string {
    const start = new Date(startIso);
    const end = new Date(endIso);
    const datePart = start.toLocaleDateString('en-IN', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    });
    const startTime = start.toLocaleTimeString('en-IN', {
      hour: '2-digit',
      minute: '2-digit',
    });
    const endTime = end.toLocaleTimeString('en-IN', {
      hour: '2-digit',
      minute: '2-digit',
    });
    return `${datePart} · ${startTime} – ${endTime}`;
  }

  async function handleToggleRsvp(evt: UpcomingEvent): Promise<void> {
    if (!$isAuthenticated) return;
    rsvpLoadingId = evt.id;
    try {
      const res = await dashboardApi.toggleEventRsvp(evt.id, 'going');
      events = events.map((item) =>
        item.id === evt.id
          ? { ...item, userRsvpStatus: res.status, rsvpCount: res.rsvpCount }
          : item,
      );
      pushToast({
        tone: res.status === 'going' ? 'success' : 'info',
        title: res.status === 'going' ? `RSVP confirmed: ${evt.title}` : `RSVP cancelled: ${evt.title}`,
      });
    } catch (err) {
      pushToast({
        tone: 'error',
        title: 'RSVP failed',
        message: err instanceof ApiError ? err.message : 'Please try again.',
      });
    } finally {
      rsvpLoadingId = null;
    }
  }

  onMount(async () => {
    const hasSession = await ensureFreshSession().catch(() => false);
    try {
      events = await dashboardApi.listEvents();
    } catch {
      if (hasSession) {
        try {
          const overview = await dashboardApi.getOverview();
          events = overview.upcomingEvents ?? [];
        } catch {
          events = [];
        }
      } else {
        events = [];
      }
    } finally {
      loading = false;
    }
  });

  const eventsJsonLd = {
    '@context': 'https://schema.org',
    '@type': 'WebPage',
    name: 'Collab47 Events',
    url: 'https://collab47.com/events',
    description:
      'Discover upcoming Collab47 events, hackathons, prototype showcases, and innovation challenges across India.',
  };
</script>

<SeoHead
  title="Events"
  description="Discover upcoming Collab47 innovation showcases, hackathons, workshops, and industry challenges across India."
  keywords="Collab47 events, India innovation hackathons, STEM workshops, prototype showcases, Viksit Bharat 2047 events"
  canonicalPath="/events"
  jsonLd={eventsJsonLd}
/>

<main class="relative min-h-[78vh] w-full overflow-hidden bg-[#070312] text-white">
  <div
    class="pointer-events-none absolute -top-28 left-1/4 h-80 w-80 rounded-full bg-fuchsia-600/20 blur-3xl"
    aria-hidden="true"
  ></div>
  <div
    class="pointer-events-none absolute -bottom-24 right-1/4 h-72 w-72 rounded-full bg-violet-600/15 blur-3xl"
    aria-hidden="true"
  ></div>

  <section class="c47-container relative z-10 py-14 sm:py-20">
    <div class="mx-auto flex max-w-2xl items-center justify-center gap-4 text-center">
      <span
        class="inline-flex h-14 w-14 items-center justify-center rounded-2xl border border-fuchsia-400/35 bg-gradient-to-br from-fuchsia-500/25 via-purple-500/20 to-violet-500/25 text-fuchsia-200 shadow-[0_0_28px_rgba(217,70,239,0.3)]"
      >
        <Icon name="calendar" size={28} />
      </span>
      <h1 class="text-4xl font-bold tracking-tight text-white sm:text-5xl">
        Events
      </h1>
    </div>

    {#if loading}
      <div class="mt-14 flex min-h-[260px] items-center justify-center">
        <Spinner label="Loading events..." size="lg" />
      </div>
    {:else if events.length === 0}
      <!-- Exact empty-state card preserved when no events exist -->
      <div
        class="mx-auto mt-10 max-w-2xl rounded-3xl border border-white/12 bg-[#12082B]/80 p-8 text-center shadow-[0_20px_60px_rgba(147,51,234,0.2)] backdrop-blur-md sm:p-12"
      >
        <div
          class="mx-auto inline-flex h-16 w-16 items-center justify-center rounded-2xl border border-fuchsia-400/30 bg-fuchsia-500/15 text-fuchsia-300"
        >
          <Icon name="calendar" size={28} />
        </div>

        <h2 class="mt-5 text-2xl font-bold tracking-tight text-white">
          Currently No Events
        </h2>
        <p class="mx-auto mt-3 max-w-lg text-sm leading-relaxed text-purple-200/75 sm:text-base">
          There are no scheduled events at this time. Check back soon for upcoming hackathons,
          prototype showcases, and community sessions.
        </p>

        <div class="mt-8 flex flex-wrap items-center justify-center gap-3.5">
          <a
            href="/"
            class="inline-flex min-h-11 items-center gap-2 rounded-full border border-white/20 bg-white/5 px-6 py-2.5 text-sm font-semibold text-purple-100 no-underline transition hover:border-purple-300/60 hover:bg-white/10 hover:text-white hover:no-underline"
          >
            <Icon name="arrow-left" size={16} />
            <span>Back to Home</span>
          </a>

          {#if $isAuthenticated && $currentUser}
            <a
              href={dashboardHref}
              class="inline-flex min-h-11 items-center gap-2 rounded-full bg-gradient-to-r from-[#7C3AED] via-[#8B5CF6] to-[#A855F7] px-6 py-2.5 text-sm font-semibold text-white no-underline shadow-[0_0_24px_rgba(139,92,246,0.45)] transition hover:brightness-110 hover:no-underline"
            >
              <span>Go to Dashboard</span>
              <Icon name="arrow-right" size={16} />
            </a>
          {:else}
            <a
              href="/signup"
              class="inline-flex min-h-11 items-center gap-2 rounded-full bg-gradient-to-r from-[#7C3AED] via-[#8B5CF6] to-[#A855F7] px-6 py-2.5 text-sm font-semibold text-white no-underline shadow-[0_0_24px_rgba(139,92,246,0.45)] transition hover:brightness-110 hover:no-underline"
            >
              <span>Join Collab47</span>
              <Icon name="arrow-right" size={16} />
            </a>
          {/if}
        </div>
      </div>
    {:else}
      <!-- Events Directory Header, Filter Pills & Search -->
      <p class="mx-auto mt-4 max-w-2xl text-center text-sm text-purple-200/80 sm:text-base">
        Explore all hackathons, workshops, conferences, hiring drives, and grant deadlines across the Collab47 community.
      </p>

      <div class="mx-auto mt-8 flex max-w-5xl flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div class="flex flex-wrap items-center gap-2">
          {#each eventTypes as typeOpt (typeOpt)}
            <button
              type="button"
              onclick={() => (selectedType = typeOpt)}
              class="cursor-pointer rounded-full border px-3.5 py-1.5 text-xs font-bold transition {selectedType === typeOpt
                ? 'border-fuchsia-400/70 bg-gradient-to-r from-[#7C3AED] to-[#A855F7] text-white shadow-[0_0_18px_rgba(139,92,246,0.35)]'
                : 'border-white/15 bg-white/5 text-purple-200 hover:border-purple-300/40 hover:bg-white/10 hover:text-white'}"
            >
              {formatTypeLabel(typeOpt)}
            </button>
          {/each}
        </div>

        <div class="relative w-full sm:w-64">
          <span class="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-purple-300/70">
            <Icon name="search" size={15} />
          </span>
          <input
            type="search"
            bind:value={searchQuery}
            placeholder="Search events..."
            class="w-full rounded-full border border-white/15 bg-[#12082B]/90 py-2 pr-4 pl-9 text-xs font-medium text-white placeholder:text-purple-200/50 focus:border-fuchsia-400/70 focus:outline-none"
          />
        </div>
      </div>

      <!-- Events Cards Grid -->
      {#if filteredEvents.length === 0}
        <div class="mx-auto mt-10 max-w-xl rounded-2xl border border-white/12 bg-[#12082B]/80 p-8 text-center">
          <p class="text-sm font-semibold text-purple-100">No events match your current filter.</p>
          <button
            type="button"
            onclick={() => {
              selectedType = 'all';
              searchQuery = '';
            }}
            class="mt-4 cursor-pointer rounded-full border border-purple-400/40 bg-purple-500/20 px-4 py-1.5 text-xs font-bold text-purple-100 hover:bg-purple-500/30"
          >
            Reset Filters
          </button>
        </div>
      {:else}
        <div class="mx-auto mt-8 grid max-w-5xl grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
          {#each filteredEvents as evt (evt.id)}
            {@const badge = formatDateBadge(evt.startTime)}
            {@const isGoing = evt.userRsvpStatus === 'going'}
            <article class="flex flex-col justify-between gap-4 rounded-3xl border border-white/12 bg-[#12082B]/85 p-5 shadow-[0_14px_40px_rgba(124,58,237,0.16)] backdrop-blur-md transition hover:border-fuchsia-400/45 hover:bg-[#170B36]/90">
              <div class="flex flex-col gap-3.5">
                <!-- Top Row: Date Badge + Type & Mode Pills -->
                <div class="flex items-start justify-between gap-3">
                  <div class="flex h-14 w-14 shrink-0 flex-col items-center justify-center rounded-2xl border border-fuchsia-400/30 bg-gradient-to-br from-fuchsia-500/25 via-purple-500/20 to-violet-500/25 text-center">
                    <span class="text-[10px] leading-none font-extrabold tracking-wider text-fuchsia-200">
                      {badge.month}
                    </span>
                    <strong class="mt-0.5 text-lg leading-none font-extrabold text-white">
                      {badge.day}
                    </strong>
                  </div>

                  <div class="flex flex-wrap justify-end gap-1.5">
                    <span class="rounded-full border border-fuchsia-400/30 bg-fuchsia-500/15 px-2.5 py-0.5 text-[10px] font-bold text-fuchsia-200">
                      {formatTypeLabel(evt.type)}
                    </span>
                    <span class="rounded-full border border-white/15 bg-white/8 px-2.5 py-0.5 text-[10px] font-semibold text-purple-100">
                      {formatTypeLabel(evt.mode)}
                    </span>
                  </div>
                </div>

                <!-- Event Title & Organizer -->
                <div>
                  <h2 class="text-base leading-snug font-extrabold text-white">
                    {evt.title}
                  </h2>
                  <p class="mt-1 text-xs font-semibold text-purple-300">
                    {evt.organizer}
                  </p>
                </div>

                <!-- Date, Time & Venue Details -->
                <div class="flex flex-col gap-1.5 text-xs text-purple-200/80">
                  <div class="flex items-center gap-2">
                    <Icon name="calendar" size={13} class="shrink-0 text-fuchsia-300" />
                    <span>{formatDateRange(evt.startTime, evt.endTime)}</span>
                  </div>
                  {#if evt.venue}
                    <div class="flex items-center gap-2">
                      <Icon name="map-pin" size={13} class="shrink-0 text-fuchsia-300" />
                      <span class="truncate" title={evt.venue}>{evt.venue}</span>
                    </div>
                  {/if}
                </div>

                <!-- Optional Tags -->
                {#if evt.tags && evt.tags.length > 0}
                  <div class="flex flex-wrap gap-1.5">
                    {#each evt.tags.slice(0, 4) as tag (tag)}
                      <span class="rounded-full bg-white/8 px-2.5 py-0.5 text-[10px] font-semibold text-purple-200">
                        #{tag}
                      </span>
                    {/each}
                  </div>
                {/if}
              </div>

              <!-- Card Footer: RSVP Count + Action -->
              <div class="flex items-center justify-between gap-2 border-t border-white/10 pt-3.5">
                <span class="inline-flex items-center gap-1.5 text-xs font-semibold text-purple-200/80">
                  <Icon name="users" size={13} class="text-fuchsia-300" />
                  <span>{evt.rsvpCount} {evt.rsvpCount === 1 ? 'attendee' : 'attendees'}</span>
                </span>

                <div class="flex items-center gap-2">
                  {#if evt.registrationUrl}
                    <a
                      href={evt.registrationUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      class="inline-flex items-center gap-1 rounded-full border border-white/20 bg-white/5 px-3 py-1.5 text-[11px] font-bold text-purple-100 no-underline transition hover:border-purple-300/60 hover:bg-white/10 hover:text-white hover:no-underline"
                    >
                      <span>Details</span>
                      <Icon name="external-link" size={11} />
                    </a>
                  {/if}

                  {#if $isAuthenticated}
                    <button
                      type="button"
                      disabled={rsvpLoadingId === evt.id}
                      onclick={() => void handleToggleRsvp(evt)}
                      class="cursor-pointer rounded-full px-3.5 py-1.5 text-[11px] font-extrabold transition disabled:opacity-60 {isGoing
                        ? 'border border-emerald-400/50 bg-emerald-500/20 text-emerald-200 hover:bg-emerald-500/30'
                        : 'bg-gradient-to-r from-[#7C3AED] to-[#A855F7] text-white shadow-xs hover:brightness-110'}"
                    >
                      {isGoing ? 'Going ✓' : 'RSVP'}
                    </button>
                  {:else}
                    <a
                      href="/login?next=%2Fevents"
                      class="inline-flex items-center rounded-full bg-gradient-to-r from-[#7C3AED] to-[#A855F7] px-3.5 py-1.5 text-[11px] font-extrabold text-white no-underline shadow-xs transition hover:brightness-110 hover:no-underline"
                    >
                      Sign in to RSVP
                    </a>
                  {/if}
                </div>
              </div>
            </article>
          {/each}
        </div>
      {/if}
    {/if}
  </section>
</main>

<Footer variant="dark" />
