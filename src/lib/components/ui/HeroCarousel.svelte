<script lang="ts" module>
  import type { IconName } from './Icon.svelte';

  export interface HeroSlideHighlight {
    icon: IconName;
    highlight: string;
    text: string;
  }

  export interface HeroSlideShowcaseCard {
    id: string;
    title: string;
    icon: IconName;
    image: string;
    alt?: string;
    href?: string;
  }

  export interface HeroSlideStat {
    value: string;
    label: string;
  }

  export interface HeroCarouselSlide {
    id: string;
    badge: string;
    titlePrimary: string;
    titleSecondary: string;
    highlights: readonly HeroSlideHighlight[];
    showcaseCards: readonly HeroSlideShowcaseCard[];
    stats: readonly HeroSlideStat[];
    ctaLabel?: string;
    ctaHref?: string;
  }

  export interface HeroCarouselConfig {
    autoplayDuration?: number;
    slides: readonly HeroCarouselSlide[];
  }
</script>

<script lang="ts">
  import { browser } from '$app/environment';
  import Avatar from './Avatar.svelte';
  import Icon from './Icon.svelte';

  interface Props {
    slides?: readonly HeroCarouselSlide[];
    autoplayDuration?: number;
    isAuthenticated?: boolean;
    userName?: string;
    userAvatarUrl?: string | null | undefined;
    continueHref?: string;
    signUpLabel?: string;
    signInLabel?: string;
    dpdpNote?: string;
  }

  let {
    slides = [],
    autoplayDuration = 6000,
    isAuthenticated = false,
    userName = '',
    userAvatarUrl = undefined,
    continueHref = '/dashboard',
    signUpLabel = 'Sign Up',
    signInLabel = 'Sign In',
    dpdpNote = '',
  }: Props = $props();

  let activeIndex = $state(0);
  let isPaused = $state(false);
  let pointerStartX = $state<number | null>(null);
  let pointerStartY = $state<number | null>(null);
  let timerResetTick = $state(0);

  const slideCount = $derived(slides.length);

  $effect(() => {
    if (slideCount > 0 && activeIndex >= slideCount) {
      activeIndex = 0;
    }
  });

  $effect(() => {
    void timerResetTick;
    if (!browser || slideCount <= 1 || isPaused || autoplayDuration <= 0) return;

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (prefersReducedMotion) return;

    const id = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        activeIndex = (activeIndex + 1) % slideCount;
      }
    }, autoplayDuration);

    return () => window.clearInterval(id);
  });

  function goToSlide(index: number): void {
    if (slideCount <= 0) return;
    activeIndex = ((index % slideCount) + slideCount) % slideCount;
    timerResetTick += 1;
  }

  function showPrevSlide(): void {
    goToSlide(activeIndex - 1);
  }

  function showNextSlide(): void {
    goToSlide(activeIndex + 1);
  }

  function handlePointerDown(event: PointerEvent): void {
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    pointerStartX = event.clientX;
    pointerStartY = event.clientY;
  }

  function handlePointerUp(event: PointerEvent): void {
    if (pointerStartX === null || pointerStartY === null) return;
    const dx = event.clientX - pointerStartX;
    const dy = event.clientY - pointerStartY;
    pointerStartX = null;
    pointerStartY = null;

    if (Math.abs(dx) >= 48 && Math.abs(dx) > Math.abs(dy) * 1.2) {
      if (dx < 0) showNextSlide();
      else showPrevSlide();
    }
  }

  function handlePointerCancel(): void {
    pointerStartX = null;
    pointerStartY = null;
  }

  function handleKeydown(event: KeyboardEvent): void {
    if (slideCount <= 1) return;
    if (event.key === 'ArrowLeft') {
      event.preventDefault();
      showPrevSlide();
    } else if (event.key === 'ArrowRight') {
      event.preventDefault();
      showNextSlide();
    }
  }

  function handleFocusOut(event: FocusEvent): void {
    const current = event.currentTarget as HTMLElement | null;
    const next = event.relatedTarget as Node | null;
    if (!current || !next || !current.contains(next)) {
      isPaused = false;
    }
  }
</script>

<section
  class="hero-shell relative w-full overflow-hidden bg-[#12032E] text-white"
  aria-label="Collab47 hero section"
  aria-roledescription="carousel"
>
  <!-- Cosmic Deep Purple & Glowing Neon-Magenta Sweeping Arcs Backdrop (matching landing-slider.jpeg) -->
  <div class="hero-backdrop pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
    <div class="hero-orb hero-orb-top"></div>
    <div class="hero-orb hero-orb-right"></div>
    <div class="hero-orb hero-orb-bottom"></div>

    <svg
      class="absolute inset-0 h-full w-full"
      viewBox="0 0 1440 860"
      preserveAspectRatio="xMidYMid slice"
      fill="none"
    >
      <defs>
        <linearGradient id="neonRibbonMain" x1="100%" y1="15%" x2="25%" y2="85%">
          <stop offset="0%" stop-color="#F0ABFC" stop-opacity="0.95" />
          <stop offset="35%" stop-color="#D946EF" stop-opacity="0.72" />
          <stop offset="70%" stop-color="#7C3AED" stop-opacity="0.35" />
          <stop offset="100%" stop-color="#4C1D95" stop-opacity="0" />
        </linearGradient>
        <linearGradient id="neonRibbonEdge" x1="100%" y1="12%" x2="35%" y2="88%">
          <stop offset="0%" stop-color="#FFFFFF" stop-opacity="0.9" />
          <stop offset="35%" stop-color="#F0ABFC" stop-opacity="0.85" />
          <stop offset="75%" stop-color="#A855F7" stop-opacity="0.28" />
          <stop offset="100%" stop-color="#7C3AED" stop-opacity="0" />
        </linearGradient>
        <linearGradient id="neonBottomWave" x1="0%" y1="100%" x2="100%" y2="65%">
          <stop offset="0%" stop-color="#7C3AED" stop-opacity="0.1" />
          <stop offset="45%" stop-color="#D946EF" stop-opacity="0.82" />
          <stop offset="78%" stop-color="#F5D0FE" stop-opacity="0.95" />
          <stop offset="100%" stop-color="#A855F7" stop-opacity="0.4" />
        </linearGradient>
        <filter id="neonGlowHeavy" x="-25%" y="-25%" width="150%" height="150%">
          <feGaussianBlur stdDeviation="22" />
        </filter>
        <filter id="neonGlowSoft" x="-20%" y="-20%" width="140%" height="140%">
          <feGaussianBlur stdDeviation="6" />
        </filter>
      </defs>

      <!-- Sweeping Upper-Right Diagonal Magenta Light Ribbon -->
      <path
        d="M 1490 110 C 1220 260, 1020 430, 810 660 L 940 720 C 1150 490, 1320 350, 1520 240 Z"
        fill="url(#neonRibbonMain)"
        filter="url(#neonGlowHeavy)"
      />
      <path
        d="M 1470 140 C 1220 285, 1030 455, 830 675"
        stroke="url(#neonRibbonEdge)"
        stroke-width="3.5"
        filter="url(#neonGlowSoft)"
      />
      <path
        d="M 1470 140 C 1220 285, 1030 455, 830 675"
        stroke="#FAE8FF"
        stroke-opacity="0.88"
        stroke-width="1.6"
      />

      <!-- Secondary Lower-Right Glowing Sweeping Beam -->
      <path
        d="M 1480 410 C 1290 520, 1130 610, 960 715"
        stroke="url(#neonRibbonEdge)"
        stroke-width="3"
        filter="url(#neonGlowSoft)"
      />

      <!-- Bottom Horizon Neon-Magenta Arc -->
      <path
        d="M -60 870 C 380 795, 960 760, 1500 845 L 1500 900 L -60 900 Z"
        fill="url(#neonBottomWave)"
        filter="url(#neonGlowHeavy)"
      />
      <path
        d="M -40 858 C 410 795, 980 765, 1480 838"
        stroke="#F5D0FE"
        stroke-opacity="0.9"
        stroke-width="2.5"
        filter="url(#neonGlowSoft)"
      />
    </svg>
  </div>

  <!-- Configurable Hero Slider Region -->
  <!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
  <div
    class="relative z-10 w-full"
    role="region"
    aria-label="Featured Collab47 innovation showcase"
    onmouseenter={() => (isPaused = true)}
    onmouseleave={() => (isPaused = false)}
    onfocusin={() => (isPaused = true)}
    onfocusout={handleFocusOut}
    onpointerdown={handlePointerDown}
    onpointerup={handlePointerUp}
    onpointercancel={handlePointerCancel}
    onkeydown={handleKeydown}
  >
    {#if slideCount > 1}
      <div class="absolute top-1/2 left-2 z-20 hidden -translate-y-1/2 xl:left-5 xl:block">
        <button
          type="button"
          onclick={showPrevSlide}
          aria-label="Previous slide"
          class="inline-flex h-10 w-10 cursor-pointer items-center justify-center rounded-full border border-fuchsia-300/35 bg-[#1B0738]/75 text-purple-100 backdrop-blur-md transition hover:border-fuchsia-300 hover:bg-[#8B3DFF] hover:text-white"
        >
          <Icon name="chevron-left" size={18} />
        </button>
      </div>

      <div class="absolute top-1/2 right-2 z-20 hidden -translate-y-1/2 xl:right-5 xl:block">
        <button
          type="button"
          onclick={showNextSlide}
          aria-label="Next slide"
          class="inline-flex h-10 w-10 cursor-pointer items-center justify-center rounded-full border border-fuchsia-300/35 bg-[#1B0738]/75 text-purple-100 backdrop-blur-md transition hover:border-fuchsia-300 hover:bg-[#8B3DFF] hover:text-white"
        >
          <Icon name="chevron-right" size={18} />
        </button>
      </div>
    {/if}

    {#if slideCount > 0}
      <div class="mx-auto w-full max-w-5xl px-4 pt-7 pb-10 sm:px-6 sm:pt-10 sm:pb-12 lg:pt-12 lg:pb-14">
        <div class="hero-slide-stack">
          {#each slides as slide, idx (slide.id)}
            {@const isActive = idx === activeIndex}
            <div
              class="hero-slide-item flex w-full flex-col items-center"
              class:hero-slide-active={isActive}
              aria-hidden={!isActive}
              inert={!isActive}
            >
              <!-- Upper Content Column (Left-aligned block matching landing-slider.jpeg) -->
              <div class="flex w-full max-w-2xl flex-col items-start text-left">
                <!-- 1. Neon Magenta Glow Pill Badge -->
                <span
                  class="inline-flex items-center gap-2.5 rounded-full border-2 border-[#E879F9] bg-[#1F0742]/85 px-4 py-1.5 text-xs font-bold tracking-wide text-white shadow-[0_0_22px_rgba(232,121,249,0.6),inset_0_0_12px_rgba(217,70,239,0.3)] sm:px-5 sm:text-sm"
                >
                  <span
                    class="h-2.5 w-2.5 shrink-0 rounded-full bg-[#F5A8FF] shadow-[0_0_10px_#F5A8FF]"
                    aria-hidden="true"
                  ></span>
                  <span>{slide.badge}</span>
                </span>

                <!-- 2. Bold 2-Line Headline (White + Golden Yellow) -->
                <svelte:element
                  this={idx === 0 ? 'h1' : 'h2'}
                  class="mt-5 text-[42px] leading-[1.06] font-extrabold tracking-tight sm:text-5xl lg:text-[64px]"
                >
                  <span class="block text-white">{slide.titlePrimary}</span>
                  <span class="block text-[#FFD000]">{slide.titleSecondary}</span>
                </svelte:element>

                <!-- 3. Three Icon Highlight Bullet Rows -->
                {#if slide.highlights.length > 0}
                  <ul class="mt-6 flex w-full flex-col gap-3.5 sm:gap-4">
                    {#each slide.highlights as item, hIdx (hIdx)}
                      <li class="flex items-start gap-3.5">
                        <span
                          class="mt-0.5 inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-purple-300/40 bg-[#3B1970]/65 text-white shadow-[0_0_16px_rgba(139,92,246,0.28)] sm:h-11 sm:w-11"
                        >
                          <Icon name={item.icon} size={20} />
                        </span>
                        <p class="text-[15px] leading-snug font-semibold text-white sm:text-lg">
                          <span class="font-extrabold text-[#FFD000]">{item.highlight}</span>
                          <span> {item.text}</span>
                        </p>
                      </li>
                    {/each}
                  </ul>
                {/if}

                <!-- 4. Centered Glowing Purple Pill CTA -->
                <div class="mt-7 flex w-full flex-wrap items-center justify-center gap-4">
                  {#if isAuthenticated && userName}
                    <a
                      href={continueHref}
                      tabindex={isActive ? 0 : -1}
                      class="hero-btn-shine relative inline-flex min-h-13 items-center gap-3.5 overflow-hidden rounded-full bg-gradient-to-r from-[#8B3DFF] via-[#9C4DFF] to-[#A855F7] py-2 pr-7 pl-2.5 text-sm font-bold text-white no-underline shadow-[0_0_32px_rgba(168,85,247,0.68)] transition hover:scale-[1.02] hover:brightness-110 hover:no-underline sm:text-base"
                    >
                      <Avatar
                        name={userName}
                        src={userAvatarUrl}
                        size="md"
                        class="border-2 border-white/85"
                      />
                      <span>{userName} — Continue</span>
                      <Icon name="arrow-right" size={18} />
                    </a>
                  {:else}
                    <a
                      href={slide.ctaHref || '/signup'}
                      tabindex={isActive ? 0 : -1}
                      class="hero-btn-shine relative inline-flex min-h-13 items-center gap-3 overflow-hidden rounded-full bg-gradient-to-r from-[#8B3DFF] via-[#9C4DFF] to-[#A855F7] px-8 py-3 text-sm font-bold text-white no-underline shadow-[0_0_32px_rgba(168,85,247,0.68)] transition hover:scale-[1.02] hover:brightness-110 hover:no-underline sm:text-base"
                    >
                      <span>{slide.ctaLabel || `${signUpLabel} — It's Free`}</span>
                      <Icon name="arrow-right" size={18} />
                    </a>
                    <a
                      href="/login"
                      tabindex={isActive ? 0 : -1}
                      class="inline-flex min-h-11 items-center rounded-full border border-purple-300/35 bg-white/5 px-5 py-2 text-sm font-semibold text-purple-100 no-underline backdrop-blur-sm transition hover:border-purple-200/60 hover:bg-white/10 hover:text-white hover:no-underline"
                    >
                      <span>{signInLabel}</span>
                    </a>
                  {/if}
                </div>
              </div>

              <!-- 5. Four Slanted Parallelogram Category Showcase Cards Row -->
              {#if slide.showcaseCards.length > 0}
                <div class="mt-8 w-full px-2 sm:mt-9 sm:px-3">
                  <div class="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-4">
                    {#each slide.showcaseCards as card (card.id)}
                      <div
                        class="slider-slant-card group relative flex flex-col overflow-hidden rounded-[18px] border border-[#E879F9]/70 bg-[#1B0938] shadow-[0_10px_28px_rgba(124,58,237,0.38),0_0_16px_rgba(232,121,249,0.22)] transition duration-300 hover:-translate-y-1 hover:border-[#F5D0FE] hover:shadow-[0_14px_34px_rgba(217,70,239,0.5)]"
                      >
                        <!-- Slanted Top Photo Window (Inner Image Counter-Skewed Upright) -->
                        <div class="relative h-28 w-full overflow-hidden bg-[#120628] sm:h-34 lg:h-38">
                          <img
                            src={card.image}
                            alt={card.alt || card.title}
                            loading={idx === 0 ? 'eager' : 'lazy'}
                            class="slider-slant-unskew-img h-full w-full object-cover object-center transition duration-500 group-hover:scale-[1.28] select-none"
                          />
                          <div
                            class="pointer-events-none absolute inset-x-0 bottom-0 h-10 bg-gradient-to-t from-[#1B0938] via-[#1B0938]/35 to-transparent"
                          ></div>
                        </div>

                        <!-- Centered Overlapping Circular Icon Badge -->
                        <div class="relative z-10 -mt-5 flex justify-center">
                          <span
                            class="slider-slant-unskew inline-flex h-10 w-10 items-center justify-center rounded-full border border-purple-200/70 bg-[#2C1357] text-white shadow-[0_4px_14px_rgba(0,0,0,0.5)]"
                          >
                            <Icon name={card.icon} size={18} />
                          </span>
                        </div>

                        <!-- Bottom Dark Violet Label Footer -->
                        <div class="flex flex-1 items-center justify-center bg-gradient-to-b from-[#230E45]/95 to-[#16072E] px-2.5 pt-2 pb-3.5 text-center">
                          <span
                            class="slider-slant-unskew block text-xs leading-tight font-bold text-white sm:text-[13px]"
                          >
                            {card.title}
                          </span>
                        </div>
                      </div>
                    {/each}
                  </div>
                </div>
              {/if}

              <!-- 6. Slide Indicator / Pagination Dots -->
              <div class="mt-6 flex items-center justify-center gap-2.5">
                {#each slides as dotSlide, pageIndex (dotSlide.id)}
                  <button
                    type="button"
                    onclick={() => goToSlide(pageIndex)}
                    aria-label="Go to slide {pageIndex + 1}"
                    aria-current={activeIndex === pageIndex ? 'true' : undefined}
                    tabindex={isActive ? 0 : -1}
                    class="h-2.5 cursor-pointer rounded-full transition-all duration-300 {activeIndex ===
                    pageIndex
                      ? 'w-8 bg-gradient-to-r from-[#D946EF] to-[#F0ABFC] shadow-[0_0_14px_rgba(232,121,249,0.95)]'
                      : 'w-2.5 bg-white/35 hover:bg-white/65'}"
                  ></button>
                {/each}
              </div>

              <!-- 7. Bottom Glass 4-Column Stats Container -->
              {#if slide.stats.length > 0}
                <div
                  class="mt-5 w-full rounded-[20px] border border-purple-300/35 bg-[#240B4B]/55 px-2 py-4 shadow-[0_12px_36px_rgba(15,4,36,0.5)] backdrop-blur-md sm:px-4 sm:py-5"
                >
                  <div class="grid grid-cols-2 gap-y-4 divide-white/20 sm:grid-cols-4 sm:divide-x">
                    {#each slide.stats as stat, statIdx (statIdx)}
                      <div class="flex flex-col items-center justify-center px-2 text-center">
                        <strong
                          class="block text-2xl leading-none font-extrabold tracking-tight tabular-nums text-[#FFD000] sm:text-3xl"
                        >
                          {stat.value}
                        </strong>
                        <span class="mt-1.5 block text-xs font-semibold text-white/95 sm:text-sm">
                          {stat.label}
                        </span>
                      </div>
                    {/each}
                  </div>
                </div>
              {/if}
            </div>
          {/each}
        </div>
      </div>
    {/if}
  </div>

  <!-- Compact Bottom Platform Tagline & DPDP Bar -->
  {#if dpdpNote}
    <div class="relative z-10 border-t border-purple-400/20 bg-[#0D0622]/90 backdrop-blur-md">
      <div class="c47-container py-3">
        <p id="dpdp" class="text-center text-xs font-medium text-purple-100/80">
          {dpdpNote}
        </p>
      </div>
    </div>
  {/if}
</section>

<style>
  .hero-shell {
    contain: layout paint;
  }

  .hero-backdrop {
    transform: translateZ(0);
    will-change: transform;
    contain: strict;
  }

  .hero-orb {
    position: absolute;
    border-radius: 9999px;
  }

  .hero-orb-top {
    top: -160px;
    left: 20%;
    width: 680px;
    height: 620px;
    background: radial-gradient(circle, rgba(139, 92, 246, 0.36) 0%, rgba(139, 92, 246, 0) 70%);
  }

  .hero-orb-right {
    top: 8%;
    right: -120px;
    width: 620px;
    height: 620px;
    background: radial-gradient(circle, rgba(217, 70, 239, 0.38) 0%, rgba(217, 70, 239, 0) 68%);
  }

  .hero-orb-bottom {
    bottom: -240px;
    left: 15%;
    width: 780px;
    height: 460px;
    background: radial-gradient(circle, rgba(192, 38, 211, 0.34) 0%, rgba(192, 38, 211, 0) 72%);
  }

  /* Slanted Parallelogram Cards matching landing-slider.jpeg */
  .slider-slant-card {
    transform: skewX(-8deg);
  }

  .slider-slant-unskew {
    transform: skewX(8deg);
  }

  .slider-slant-unskew-img {
    transform: skewX(8deg) scale(1.22);
  }

  /* Stacked GPU-composited slide transitions (zero layout shift, zero flicker) */
  .hero-slide-stack {
    display: grid;
    align-items: center;
  }

  .hero-slide-item {
    grid-area: 1 / 1;
    opacity: 0;
    transform: translate3d(0, 10px, 0);
    visibility: hidden;
    pointer-events: none;
    z-index: 1;
    backface-visibility: hidden;
    will-change: opacity, transform;
    transition:
      opacity 560ms cubic-bezier(0.22, 1, 0.36, 1),
      transform 560ms cubic-bezier(0.22, 1, 0.36, 1),
      visibility 0s linear 560ms;
  }

  .hero-slide-item.hero-slide-active {
    opacity: 1;
    transform: translate3d(0, 0, 0);
    visibility: visible;
    pointer-events: auto;
    z-index: 2;
    transition:
      opacity 560ms cubic-bezier(0.22, 1, 0.36, 1),
      transform 560ms cubic-bezier(0.22, 1, 0.36, 1),
      visibility 0s linear 0s;
  }

  .hero-btn-shine::after {
    content: '';
    position: absolute;
    inset: 0;
    transform: translateX(-120%) skewX(-18deg);
    background: linear-gradient(
      90deg,
      transparent 0%,
      rgba(255, 255, 255, 0.32) 50%,
      transparent 100%
    );
    pointer-events: none;
  }

  .hero-slide-active .hero-btn-shine::after {
    animation: heroBtnSweep 3.8s ease-in-out infinite;
  }

  @keyframes heroBtnSweep {
    0%,
    55% {
      transform: translateX(-120%) skewX(-18deg);
    }
    100% {
      transform: translateX(140%) skewX(-18deg);
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .hero-slide-item,
    .hero-slide-item.hero-slide-active {
      transition: none !important;
      transform: none !important;
    }

    .hero-slide-active .hero-btn-shine::after {
      animation: none !important;
    }
  }
</style>
