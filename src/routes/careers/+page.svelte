<script lang="ts">
  import { getDashboardPath } from '$lib/dashboards/role-dashboards';
  import { currentUser, isAuthenticated } from '$lib/stores';
  import { Footer, Icon, SeoHead } from '$ui';

  const dashboardHref = $derived(
    $currentUser ? getDashboardPath($currentUser.accountType) : '/dashboard',
  );

  const careersJsonLd = {
    '@context': 'https://schema.org',
    '@type': 'WebPage',
    name: 'Careers at Collab47',
    url: 'https://collab47.com/careers',
    description:
      'Explore career opportunities at Collab47. Currently there are no open positions.',
  };
</script>

<SeoHead
  title="Careers"
  description="Explore career opportunities at Collab47, India's own Innovation Platform. Currently there are no open positions — check back soon."
  keywords="Collab47 careers, jobs at Collab47, innovation platform jobs India, edtech STEM careers"
  canonicalPath="/careers"
  jsonLd={careersJsonLd}
/>

<main class="relative min-h-[78vh] w-full overflow-hidden bg-[#070312] text-white">
  <div
    class="pointer-events-none absolute -top-28 right-1/4 h-80 w-80 rounded-full bg-purple-600/20 blur-3xl"
    aria-hidden="true"
  ></div>
  <div
    class="pointer-events-none absolute -bottom-24 left-1/4 h-72 w-72 rounded-full bg-fuchsia-600/15 blur-3xl"
    aria-hidden="true"
  ></div>

  <section class="c47-container relative z-10 py-16 sm:py-24">
    <div class="mx-auto flex max-w-2xl items-center justify-center gap-4 text-center">
      <span
        class="inline-flex h-14 w-14 items-center justify-center rounded-2xl border border-violet-400/35 bg-gradient-to-br from-violet-500/25 via-purple-500/20 to-fuchsia-500/25 text-violet-200 shadow-[0_0_28px_rgba(139,92,246,0.3)]"
      >
        <Icon name="briefcase" size={28} />
      </span>
      <h1 class="text-4xl font-bold tracking-tight text-white sm:text-5xl">
        Careers
      </h1>
    </div>

    <div
      class="mx-auto mt-10 max-w-2xl rounded-3xl border border-white/12 bg-[#12082B]/80 p-8 text-center shadow-[0_20px_60px_rgba(124,58,237,0.2)] backdrop-blur-md sm:p-12"
    >
      <div
        class="mx-auto inline-flex h-16 w-16 items-center justify-center rounded-2xl border border-violet-400/30 bg-violet-500/15 text-violet-300"
      >
        <Icon name="briefcase" size={28} />
      </div>

      <h2 class="mt-5 text-2xl font-bold tracking-tight text-white">
        Currently No Openings
      </h2>
      <p class="mx-auto mt-3 max-w-lg text-sm leading-relaxed text-purple-200/75 sm:text-base">
        We do not have any open positions at the moment. Please check back soon — new engineering,
        research, and ecosystem roles will be posted right here as our team grows.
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
  </section>
</main>

<Footer variant="dark" />
