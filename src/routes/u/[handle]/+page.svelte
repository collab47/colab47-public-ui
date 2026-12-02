<script lang="ts">
  import { page } from '$app/stores';
  import { ApiError } from '$lib/api/client';
  import { badgesApi, type UserBadgesSummary } from '$lib/api/badges.api';
  import { profileApi } from '$lib/api/profile.api';
  import type { FullProfile } from '$lib/api/types';
  import { t } from '$lib/stores';
  import { Alert, Avatar, Badge, BadgesShowcase, Button, Card, Footer, SeoHead, Spinner } from '$ui';

  let profile = $state<FullProfile | null>(null);
  let publicBadges = $state<UserBadgesSummary | null>(null);
  let loading = $state(true);
  let error = $state<string | null>(null);

  $effect(() => {
    const handle = $page.params.handle;
    if (!handle) return;
    loading = true;
    error = null;
    Promise.all([
      profileApi.getPublicProfile(handle),
      badgesApi.getPublicBadgesByHandle(handle).catch(() => null),
    ])
      .then(([data, badges]) => {
        profile = data;
        publicBadges = badges;
      })
      .catch((err) => {
        error = err instanceof ApiError ? err.message : 'Unable to load public profile.';
        profile = null;
        publicBadges = null;
      })
      .finally(() => {
        loading = false;
      });
  });
  const profileSeoDescription = $derived(
    (
      profile?.headline ||
      profile?.bio ||
      (profile
        ? `Explore ${profile.name}'s verified STEM projects, skills, and proof-of-work portfolio on Collab47.`
        : 'Verified innovator portfolio on Collab47.')
    ).slice(0, 160),
  );

  const profileJsonLd = $derived(
    profile
      ? {
          '@context': 'https://schema.org',
          '@type': 'Person',
          name: profile.name,
          alternateName: `@${profile.handle}`,
          description: profileSeoDescription,
          image: profile.avatarUrl ?? 'https://collab47.com/images/logo/collab47-logo.png',
          url: `https://collab47.com/u/${profile.handle}`,
        }
      : undefined,
  );
</script>

<SeoHead
  title={profile ? `${profile.name} (@${profile.handle})` : 'Innovator Portfolio'}
  description={profileSeoDescription}
  canonicalPath={`/u/${$page.params.handle ?? ''}`}
  image={profile?.coverImageUrl || profile?.avatarUrl || '/images/carasoul-bg.png'}
  imageAlt={profile ? `${profile.name} on Collab47` : 'Collab47 Portfolio'}
  type="profile"
  jsonLd={profileJsonLd}
/>

<main class="c47-container public-profile">
  {#if loading}
    <div class="public-profile__center">
      <Spinner label={$t.portfolio.loading} size="lg" />
    </div>
  {:else if error || !profile}
    <div class="public-profile__center">
      <Alert tone="error" title={$t.portfolio.unavailable}>{error ?? 'Profile not found.'}</Alert>
      <Button variant="outline" href="/">{$t.portfolio.backToHome}</Button>
    </div>
  {:else}
    <div class="public-profile__stack">
      <section
        class="overflow-hidden rounded-2xl border border-[#E8EAF6] bg-white shadow-[0_8px_30px_rgba(30,27,75,0.06)]"
      >
        <!-- Cover Image Banner -->
        <div
          class="relative h-44 w-full bg-gradient-to-r from-[#312E81] via-[#5B3DF5] to-[#9333EA] sm:h-56"
        >
          {#if profile.coverImageUrl}
            <img
              src={profile.coverImageUrl}
              alt="{profile.name} cover banner"
              class="h-full w-full object-cover"
            />
            <div
              class="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/35 via-transparent to-black/10"
            ></div>
          {:else}
            <div
              class="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_20%_25%,rgba(232,121,249,0.35),transparent_55%),radial-gradient(circle_at_85%_75%,rgba(129,140,248,0.4),transparent_55%)]"
            ></div>
          {/if}
        </div>

        <!-- Overlapping Avatar & Identity Info -->
        <div class="px-5 pb-6 sm:px-7">
          <div class="hero-card">
            <div
              class="relative -mt-12 h-24 w-24 shrink-0 overflow-hidden rounded-full bg-white ring-4 ring-white shadow-lg sm:-mt-16 sm:h-28 sm:w-28"
            >
              {#if profile.avatarUrl}
                <img
                  src={profile.avatarUrl}
                  alt={profile.name}
                  class="h-full w-full object-cover"
                />
              {:else}
                <div class="flex h-full w-full items-center justify-center bg-[#EDE9FE]">
                  <Avatar name={profile.name} src={null} size="lg" />
                </div>
              {/if}
            </div>

            <div class="hero-card__meta pt-3">
              <div class="hero-card__top">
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
                  <Badge tone="moss">{$t.portfolio.openToCollabs}</Badge>
                {/if}
              </div>
              <p class="handle">@{profile.handle}</p>
              {#if profile.headline}
                <p class="headline">{profile.headline}</p>
              {/if}
              <p class="submeta">
                {[profile.college, profile.branch, profile.city].filter(Boolean).join(' · ')}
              </p>
            </div>
          </div>
        </div>
      </section>

      {#if publicBadges && publicBadges.earnedCount > 0}
        <Card title="Badges &amp; Achievements" subtitle="Level {publicBadges.level} · {publicBadges.levelTitle} ({publicBadges.totalPoints} pts)">
          <BadgesShowcase summary={publicBadges} publicOnly />
        </Card>
      {/if}

      {#if profile.expertise.broadDomains.length > 0 || profile.skills.length > 0}
        <Card title={$t.portfolio.expertiseAndSkills}>
          {#if profile.expertise.broadDomains.length > 0}
            <div class="tag-group">
              <h4>{$t.portfolio.broadDomains}</h4>
              <div class="tags">
                {#each profile.expertise.broadDomains as dom (dom.broadDomainId)}
                  <Badge tone={dom.isPrimary ? 'saffron' : 'neutral'}>{dom.label}</Badge>
                {/each}
              </div>
            </div>
          {/if}
          {#if profile.skills.length > 0}
            <div class="tag-group">
              <h4>{$t.portfolio.skills}</h4>
              <div class="tags">
                {#each [...profile.skills].sort((a, b) => a.skillName.localeCompare(b.skillName, undefined, { sensitivity: 'base' })) as skill (skill.id)}
                  <Badge tone="moss">{skill.skillName}</Badge>
                {/each}
              </div>
            </div>
          {/if}
        </Card>
      {/if}

      {#if profile.education.length > 0}
        <Card title={$t.portfolio.education}>
          <div class="list-stack">
            {#each profile.education as edu (edu.id)}
              <div class="list-item">
                <strong>{edu.degree ? `${edu.degree} — ` : ''}{edu.fieldOfStudy}</strong>
                <span>{edu.institution}</span>
                <small>
                  {edu.startYear ?? ''} – {edu.currentlyStudying ? 'Present' : (edu.endYear ?? '')}
                </small>
              </div>
            {/each}
          </div>
        </Card>
      {/if}

      {#if profile.experiences.length > 0}
        <Card title={$t.portfolio.experience}>
          <div class="list-stack">
            {#each profile.experiences as exp (exp.id)}
              <div class="list-item">
                <strong>{exp.title}</strong>
                <span>{exp.organization}{exp.location ? ` · ${exp.location}` : ''}</span>
                <small>
                  {exp.type.replace(/_/g, ' ')}{exp.employmentType ? ` · ${exp.employmentType.replace(/_/g, ' ')}` : ''} · {exp.startYear ?? ''} – {exp.currentlyWorkingHere ? 'Present' : (exp.endYear ?? '')}
                </small>
              </div>
            {/each}
          </div>
        </Card>
      {/if}

      {#if profile.additionalInfo && profile.additionalInfo.length > 0}
        {#each profile.additionalInfo as section (section.id)}
          <Card title={section.heading}>
            <p class="body-text summary">{section.content}</p>
          </Card>
        {/each}
      {/if}
    </div>
  {/if}
</main>

<Footer />

<style>
  .public-profile {
    padding: 2.5rem 1.25rem;
    flex: 1;
  }

  .public-profile__center {
    min-height: 50vh;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 1rem;
  }

  .public-profile__stack {
    max-width: 840px;
    margin: 0 auto;
    display: flex;
    flex-direction: column;
    gap: 1.25rem;
  }

  .hero-card {
    display: flex;
    gap: 1.25rem;
    align-items: center;
    flex-wrap: wrap;
  }

  .hero-card__meta {
    display: flex;
    flex-direction: column;
    gap: 0.3rem;
  }

  .hero-card__top {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 0.55rem;
  }

  .hero-card__top h1 {
    font-family: var(--font-display);
    font-size: 1.85rem;
  }

  .handle,
  .submeta {
    color: var(--c47-ash);
    font-size: 0.9rem;
  }

  .headline {
    font-weight: 600;
    color: var(--c47-ink-soft);
  }

  .body-text {
    font-size: 0.94rem;
    color: var(--c47-ink-soft);
  }

  .summary {
    margin-top: 0.75rem;
    white-space: pre-wrap;
  }

  .tag-group + .tag-group {
    margin-top: 1.15rem;
  }

  .tag-group h4 {
    font-size: 0.85rem;
    color: var(--c47-ash);
    margin-bottom: 0.5rem;
  }

  .tags {
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem;
  }

  .list-stack {
    display: flex;
    flex-direction: column;
    gap: 1rem;
  }

  .list-item {
    display: flex;
    flex-direction: column;
    gap: 0.2rem;
    padding-bottom: 0.85rem;
    border-bottom: 1px solid var(--c47-bone);
  }

  .list-item:last-child {
    border-bottom: none;
    padding-bottom: 0;
  }

  .list-item span {
    font-size: 0.92rem;
    color: var(--c47-ink-soft);
  }

  .list-item small {
    font-size: 0.8rem;
    color: var(--c47-ash);
  }
</style>
