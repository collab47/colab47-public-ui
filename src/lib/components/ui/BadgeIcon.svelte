<script module lang="ts">
  let nextSvgUid = 0;
</script>

<script lang="ts">
  import type { BadgeTier } from '$lib/api/badges.api';

  interface Props {
    badgeCode: string;
    tier?: BadgeTier;
    earned?: boolean;
    size?: number;
    title?: string;
    class?: string;
  }

  let {
    badgeCode,
    tier = 'bronze',
    earned = true,
    size = 40,
    title,
    class: className = '',
  }: Props = $props();

  const uid = `c47b-${++nextSvgUid}`;

  interface MultiColorTheme {
    bg1: string;
    bg2: string;
    bg3: string;
    glow: string;
  }

  const BADGE_THEMES: Record<string, MultiColorTheme> = {
    first_image_upload: { bg1: '#FF6B6B', bg2: '#FF9F43', bg3: '#FFD93D', glow: '#FFF3BF' },
    gallery_curator: { bg1: '#0EA5E9', bg2: '#14B8A6', bg3: '#34D399', glow: '#CCFBF1' },
    first_video_upload: { bg1: '#7C3AED', bg2: '#EC4899', bg3: '#FB7185', glow: '#FCE7F3' },
    video_innovator: { bg1: '#4338CA', bg2: '#9333EA', bg3: '#06B6D4', glow: '#E0E7FF' },
    first_post: { bg1: '#0284C7', bg2: '#06B6D4', bg3: '#2DD4BF', glow: '#CFFAFE' },
    feed_trailblazer: { bg1: '#F97316', bg2: '#EC4899', bg3: '#8B5CF6', glow: '#FFEDD5' },
    feed_catalyst: { bg1: '#E11D48', bg2: '#F43F5E', bg3: '#FB923C', glow: '#FFE4E6' },
    super_connector: { bg1: '#312E81', bg2: '#7C3AED', bg3: '#06B6D4', glow: '#DDD6FE' },
    first_project: { bg1: '#1E1B4B', bg2: '#4F46E5', bg3: '#A855F7', glow: '#C4B5FD' },
    serial_builder: { bg1: '#059669', bg2: '#0EA5E9', bg3: '#6366F1', glow: '#BAE6FD' },
    power_innovator: { bg1: '#5B21B6', bg2: '#C026D3', bg3: '#F59E0B', glow: '#FEF08A' },
    profile_architect: { bg1: '#0D9488', bg2: '#2563EB', bg3: '#4F46E5', glow: '#BFDBFE' },
    multi_persona_creator: { bg1: '#6366F1', bg2: '#EC4899', bg3: '#F59E0B', glow: '#FDE68A' },
    profile_allstar: { bg1: '#6D28D9', bg2: '#EC4899', bg3: '#06B6D4', glow: '#F5D0FE' },
  };

  const DEFAULT_THEME: MultiColorTheme = {
    bg1: '#6366F1',
    bg2: '#8B5CF6',
    bg3: '#EC4899',
    glow: '#EDE9FE',
  };

  interface TierRim {
    r1: string;
    r2: string;
    r3: string;
  }

  const TIER_RIMS: Record<BadgeTier, TierRim> = {
    bronze: { r1: '#FDE68A', r2: '#D97706', r3: '#92400E' },
    silver: { r1: '#F8FAFC', r2: '#94A3B8', r3: '#475569' },
    gold: { r1: '#FEF9C3', r2: '#FACC15', r3: '#B45309' },
    platinum: { r1: '#F5D0FE', r2: '#8B5CF6', r3: '#06B6D4' },
  };

  const LOCKED_THEME: MultiColorTheme = {
    bg1: '#E2E8F0',
    bg2: '#CBD5E1',
    bg3: '#94A3B8',
    glow: '#F8FAFC',
  };

  const LOCKED_RIM: TierRim = {
    r1: '#E2E8F0',
    r2: '#CBD5E1',
    r3: '#94A3B8',
  };

  const theme = $derived(earned ? (BADGE_THEMES[badgeCode] ?? DEFAULT_THEME) : LOCKED_THEME);
  const rim = $derived(earned ? (TIER_RIMS[tier] ?? TIER_RIMS.bronze) : LOCKED_RIM);
</script>

<svg
  xmlns="http://www.w3.org/2000/svg"
  width={size}
  height={size}
  viewBox="0 0 48 48"
  fill="none"
  data-badge-icon={badgeCode}
  role={title ? 'img' : undefined}
  aria-label={title}
  aria-hidden={title ? undefined : 'true'}
  class="inline-block shrink-0 select-none drop-shadow-[0_2px_4px_rgba(30,27,75,0.16)] {earned
    ? ''
    : 'opacity-70 grayscale'} {className}"
>
  <defs>
    <!-- Vibrant 3-stop multicolored medallion backdrop -->
    <linearGradient id="{uid}-bg" x1="4" y1="4" x2="44" y2="44" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color={theme.bg1} />
      <stop offset="52%" stop-color={theme.bg2} />
      <stop offset="100%" stop-color={theme.bg3} />
    </linearGradient>

    <!-- Metallic tier outer rim -->
    <linearGradient id="{uid}-rim" x1="2" y1="2" x2="46" y2="46" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color={rim.r1} />
      <stop offset="50%" stop-color={rim.r2} />
      <stop offset="100%" stop-color={rim.r3} />
    </linearGradient>

    <!-- Soft top glass gloss -->
    <linearGradient id="{uid}-gloss" x1="24" y1="4" x2="24" y2="26" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="#FFFFFF" stop-opacity="0.52" />
      <stop offset="100%" stop-color="#FFFFFF" stop-opacity="0" />
    </linearGradient>

    <!-- Gold accent gradient -->
    <linearGradient id="{uid}-gold" x1="12" y1="10" x2="36" y2="38" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="#FEF9C3" />
      <stop offset="45%" stop-color="#FACC15" />
      <stop offset="100%" stop-color="#EA580C" />
    </linearGradient>

    <!-- Iridescent cyan-violet gradient -->
    <linearGradient id="{uid}-cyan" x1="12" y1="12" x2="36" y2="36" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="#67E8F9" />
      <stop offset="55%" stop-color="#38BDF8" />
      <stop offset="100%" stop-color="#6366F1" />
    </linearGradient>

    <!-- Ruby-coral gradient -->
    <linearGradient id="{uid}-ruby" x1="12" y1="12" x2="36" y2="36" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="#FDA4AF" />
      <stop offset="50%" stop-color="#F43F5E" />
      <stop offset="100%" stop-color="#BE123C" />
    </linearGradient>

    <!-- Emerald-mint gradient -->
    <linearGradient id="{uid}-mint" x1="12" y1="12" x2="36" y2="36" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="#A7F3D0" />
      <stop offset="55%" stop-color="#10B981" />
      <stop offset="100%" stop-color="#047857" />
    </linearGradient>
  </defs>

  <!-- Outer Metallic Tier Medallion Base -->
  <rect x="2" y="2" width="44" height="44" rx="13" fill="url(#{uid}-rim)" />
  <rect x="4.5" y="4.5" width="39" height="39" rx="10.8" fill="url(#{uid}-bg)" />

  <!-- Subtle Radial Inner Ambient Glow -->
  <circle cx="16" cy="14" r="14" fill={theme.glow} fill-opacity="0.22" />

  <!-- Top Glass Specular Sheen -->
  <path
    d="M6.5 15C6.5 9.8 10.3 6 15.5 6H32.5C37.7 6 41.5 9.8 41.5 15V17.5C34.5 21 13.5 21 6.5 17.5V15Z"
    fill="url(#{uid}-gloss)"
  />

  <!-- Bespoke Rich Multicolored Vector Artwork for All 14 Badges -->
  {#if badgeCode === 'first_image_upload'}
    <!-- Visual Storyteller: Dark-Indigo Camera + Iridescent Cyan Lens + Golden Flash -->
    <path
      d="M17.5 16L19.5 12.8H28.5L30.5 16H17.5Z"
      fill="#334155"
      stroke="#FFFFFF"
      stroke-width="1.4"
      stroke-linejoin="round"
    />
    <rect
      x="10.5"
      y="15.8"
      width="27"
      height="19.2"
      rx="4.5"
      fill="#1E293B"
      stroke="#FFFFFF"
      stroke-width="1.6"
    />
    <rect x="10.5" y="21.5" width="27" height="3.2" fill="#EC4899" fill-opacity="0.85" />
    <circle cx="24" cy="25.4" r="6.4" fill="#F8FAFC" />
    <circle cx="24" cy="25.4" r="4.8" fill="url(#{uid}-cyan)" />
    <circle cx="24" cy="25.4" r="2.1" fill="#1E1B4B" />
    <circle cx="22.3" cy="23.6" r="1.2" fill="#FFFFFF" />
    <circle cx="33" cy="19.2" r="1.6" fill="#FACC15" />
    <!-- Top Sparkle -->
    <path d="M36 9.5L37 12L39.5 13L37 14L36 16.5L35 14L32.5 13L35 12L36 9.5Z" fill="#FEF08A" />

  {:else if badgeCode === 'gallery_curator'}
    <!-- Gallery Curator: Tilted Sunlit Photo Behind Crisp Mountain Polaroid -->
    <g transform="rotate(9 26 24)">
      <rect x="16" y="10.5" width="20.5" height="22.5" rx="3.2" fill="#FEF3C7" stroke="#FFFFFF" stroke-width="1.3" />
      <rect x="18.3" y="12.8" width="16" height="14" rx="1.6" fill="#FB7185" />
      <circle cx="29.5" cy="16.5" r="2.2" fill="#FDE047" />
    </g>
    <g transform="rotate(-5 21 25)">
      <rect x="10.5" y="13.5" width="21.5" height="23.5" rx="3.4" fill="#FFFFFF" />
      <rect x="12.8" y="15.8" width="16.9" height="14.2" rx="1.8" fill="url(#{uid}-cyan)" />
      <circle cx="25.5" cy="19.3" r="2.1" fill="#FACC15" />
      <path d="M12.8 30L18.2 22.8L22.5 27.2L25.8 24L29.7 30H12.8Z" fill="url(#{uid}-mint)" />
      <path d="M12.8 30L18.2 22.8L21 26L17.6 30H12.8Z" fill="#0F766E" fill-opacity="0.45" />
    </g>

  {:else if badgeCode === 'first_video_upload'}
    <!-- Demo Director: Clapperboard Cinema Frame + Glowing Gold-White Play -->
    <rect x="10" y="15" width="28" height="21" rx="4.2" fill="#1E1B4B" stroke="#FFFFFF" stroke-width="1.6" />
    <!-- Colorful Clapper Top Bar -->
    <path d="M10.8 18.2C10.8 16.4 12.2 15 14 15H34C35.8 15 37.2 16.4 37.2 18.2V20.2H10.8V18.2Z" fill="#FACC15" />
    <path d="M15 15H19L17 20.2H13L15 15Z" fill="#EC4899" />
    <path d="M23 15H27L25 20.2H21L23 15Z" fill="#06B6D4" />
    <path d="M31 15H35L33 20.2H29L31 15Z" fill="#F97316" />
    <!-- Glowing Play Triangle -->
    <path d="M20.5 23.2L30.2 28.2L20.5 33.2V23.2Z" fill="url(#{uid}-gold)" stroke="#FFFFFF" stroke-width="1.2" stroke-linejoin="round" />

  {:else if badgeCode === 'video_innovator'}
    <!-- Video Innovator: Golden Filmstrip + Electric Magenta Play + Twin Stars -->
    <rect x="9.5" y="13.5" width="29" height="22" rx="4" fill="#1E1B4B" stroke="#FEF08A" stroke-width="1.7" />
    <!-- Film sprocket strips -->
    <rect x="11.5" y="15.5" width="3.2" height="3.2" rx="0.8" fill="#38BDF8" />
    <rect x="11.5" y="22.9" width="3.2" height="3.2" rx="0.8" fill="#F472B6" />
    <rect x="11.5" y="30.3" width="3.2" height="3.2" rx="0.8" fill="#FACC15" />
    <rect x="33.3" y="15.5" width="3.2" height="3.2" rx="0.8" fill="#FACC15" />
    <rect x="33.3" y="22.9" width="3.2" height="3.2" rx="0.8" fill="#34D399" />
    <rect x="33.3" y="30.3" width="3.2" height="3.2" rx="0.8" fill="#38BDF8" />
    <!-- Center play disc -->
    <circle cx="24" cy="24.5" r="7" fill="url(#{uid}-ruby)" stroke="#FFFFFF" stroke-width="1.4" />
    <path d="M22 21L28 24.5L22 28V21Z" fill="#FFFFFF" />
    <!-- Star burst -->
    <path d="M36.5 8.5L37.8 11.4L40.8 12.6L37.8 13.8L36.5 16.8L35.2 13.8L32.2 12.6L35.2 11.4L36.5 8.5Z" fill="#FEF08A" />

  {:else if badgeCode === 'first_post'}
    <!-- Community Voice: Crisp Glossy Speech Bubble + Multicolor Chat Lines + Gold Spark -->
    <path
      d="M11 16C11 13.2 13.2 11 16 11H32C34.8 11 37 13.2 37 16V27C37 29.8 34.8 32 32 32H21.2L14.2 37.2V32C12.3 31.3 11 29.3 11 27V16Z"
      fill="#FFFFFF"
      stroke="#E0F2FE"
      stroke-width="1.2"
    />
    <rect x="16" y="16.5" width="16" height="3.2" rx="1.6" fill="#F97316" />
    <rect x="16" y="21.8" width="12.5" height="3.2" rx="1.6" fill="#6366F1" />
    <circle cx="31.5" cy="23.4" r="2" fill="#EC4899" />
    <path d="M36.5 9L37.4 11.2L39.6 12.1L37.4 13L36.5 15.2L35.6 13L33.4 12.1L35.6 11.2L36.5 9Z" fill="#FDE047" />

  {:else if badgeCode === 'feed_trailblazer'}
    <!-- Feed Trailblazer: Multicolor Broadcast Megaphone + Neon Sound Waves -->
    <path d="M16 28.5L18.2 36.2C18.5 37.2 19.7 37.6 20.6 37.1L22 36.2L19.6 28.5H16Z" fill="#1E1B4B" />
    <path
      d="M11.5 21C11.5 19.6 12.6 18.5 14 18.5H18.5L30.5 12.5V33.5L18.5 27.5H14C12.6 27.5 11.5 26.4 11.5 25V21Z"
      fill="#FFFFFF"
      stroke="#FEF3C7"
      stroke-width="1.2"
      stroke-linejoin="round"
    />
    <path d="M18.5 18.5L30.5 12.5V33.5L18.5 27.5V18.5Z" fill="url(#{uid}-gold)" />
    <rect x="11.5" y="18.5" width="7" height="9" rx="2" fill="#38BDF8" />
    <!-- Colorful Signal Arcs -->
    <path d="M34 18.2C36.4 20.4 36.4 25.6 34 27.8" stroke="#FEF08A" stroke-width="2.4" stroke-linecap="round" />
    <path d="M37.5 15C41 18.8 41 27.2 37.5 31" stroke="#67E8F9" stroke-width="2.2" stroke-linecap="round" />

  {:else if badgeCode === 'feed_catalyst'}
    <!-- Feed Catalyst: Plump Ruby-Pink Glossy Heart + Electric Gold Lightning Bolt -->
    <path
      d="M24 37.5C24 37.5 10.5 29.8 10.5 19.8C10.5 15.1 14.1 11.6 18.4 11.6C21.1 11.6 23 13 24 14.8C25 13 26.9 11.6 29.6 11.6C33.9 11.6 37.5 15.1 37.5 19.8C37.5 29.8 24 37.5 24 37.5Z"
      fill="#FFFFFF"
    />
    <path
      d="M24 35.4C24 35.4 12.4 28.5 12.4 19.9C12.4 16.2 15.2 13.5 18.6 13.5C21 13.5 22.9 14.9 24 16.8C25.1 14.9 27 13.5 29.4 13.5C32.8 13.5 35.6 16.2 35.6 19.9C35.6 28.5 24 35.4 24 35.4Z"
      fill="url(#{uid}-ruby)"
    />
    <!-- Specular heart highlight -->
    <ellipse cx="17.5" cy="17.8" rx="2.2" ry="1.3" transform="rotate(-28 17.5 17.8)" fill="#FFFFFF" fill-opacity="0.65" />
    <!-- Bright Gold Lightning Spark -->
    <path
      d="M25.6 16L20.5 24.4H24.6L22.2 32.2L29 22.5H24.8L25.6 16Z"
      fill="#FEF08A"
      stroke="#B45309"
      stroke-width="0.9"
      stroke-linejoin="round"
    />

  {:else if badgeCode === 'super_connector'}
    <!-- Super Connector: Luminous Constellation Hub Linking Coral, Gold & Mint Orbs -->
    <line x1="24" y1="14" x2="14.5" y2="32.5" stroke="#67E8F9" stroke-width="2.6" stroke-linecap="round" />
    <line x1="24" y1="14" x2="33.5" y2="32.5" stroke="#FDE047" stroke-width="2.6" stroke-linecap="round" />
    <line x1="14.5" y1="32.5" x2="33.5" y2="32.5" stroke="#F472B6" stroke-width="2.6" stroke-linecap="round" />
    <!-- Central glow star -->
    <circle cx="24" cy="25.5" r="3" fill="#FFFFFF" fill-opacity="0.9" />
    <!-- 3 vibrant nodes -->
    <circle cx="24" cy="13.8" r="5" fill="url(#{uid}-gold)" stroke="#FFFFFF" stroke-width="1.8" />
    <circle cx="14.2" cy="32.5" r="4.6" fill="url(#{uid}-ruby)" stroke="#FFFFFF" stroke-width="1.8" />
    <circle cx="33.8" cy="32.5" r="4.6" fill="url(#{uid}-mint)" stroke="#FFFFFF" stroke-width="1.8" />

  {:else if badgeCode === 'first_project'}
    <!-- Project Pioneer: Launching White-Cyan-Coral Rocket + Blazing Gold Flame -->
    <!-- Flame -->
    <path d="M20.2 33.2C20.2 33.2 21.8 40.2 24 40.2C26.2 40.2 27.8 33.2 27.8 33.2H20.2Z" fill="#F97316" />
    <path d="M22 33.2C22 33.2 23 37.6 24 37.6C25 37.6 26 33.2 26 33.2H22Z" fill="#FEF08A" />
    <!-- Fins -->
    <path d="M17.5 25.5L12 31.2V35.2L18.4 32L17.5 25.5Z" fill="#F43F5E" stroke="#FFFFFF" stroke-width="1" stroke-linejoin="round" />
    <path d="M30.5 25.5L36 31.2V35.2L29.6 32L30.5 25.5Z" fill="#F43F5E" stroke="#FFFFFF" stroke-width="1" stroke-linejoin="round" />
    <!-- Rocket Body -->
    <path
      d="M24 9C29.4 13.4 31.6 20 30.6 31.2L24 34L17.4 31.2C16.4 20 18.6 13.4 24 9Z"
      fill="#FFFFFF"
      stroke="#E0E7FF"
      stroke-width="1.2"
    />
    <!-- Red Nose Cone -->
    <path d="M24 9C26.7 11.2 28.4 13.8 29.3 16.5H18.7C19.6 13.8 21.3 11.2 24 9Z" fill="#F43F5E" />
    <!-- Porthole Window -->
    <circle cx="24" cy="22.8" r="3.8" fill="url(#{uid}-cyan)" stroke="#1E1B4B" stroke-width="1.3" />
    <circle cx="22.8" cy="21.6" r="1.1" fill="#FFFFFF" />
    <!-- Twinkling stars -->
    <circle cx="12.5" cy="14" r="1.4" fill="#FDE047" />
    <circle cx="35.5" cy="17" r="1.2" fill="#67E8F9" />

  {:else if badgeCode === 'serial_builder'}
    <!-- Serial Builder: 3 Vivid Stacked 3D Isometric Layers (Cyan, Coral-Pink, Gold) -->
    <!-- Bottom Cyan Layer -->
    <path
      d="M24 25.5L38 32L24 38.5L10 32L24 25.5Z"
      fill="url(#{uid}-cyan)"
      stroke="#FFFFFF"
      stroke-width="1.3"
      stroke-linejoin="round"
    />
    <!-- Middle Coral-Pink Layer -->
    <path
      d="M24 18.5L38 25L24 31.5L10 25L24 18.5Z"
      fill="url(#{uid}-ruby)"
      stroke="#FFFFFF"
      stroke-width="1.3"
      stroke-linejoin="round"
    />
    <!-- Top Sun-Gold Layer -->
    <path
      d="M24 11.2L38 17.7L24 24.2L10 17.7L24 11.2Z"
      fill="url(#{uid}-gold)"
      stroke="#FFFFFF"
      stroke-width="1.4"
      stroke-linejoin="round"
    />
    <!-- Center Sparkle Gem -->
    <path d="M24 14.6L25.4 17L28 17.7L25.4 18.4L24 20.8L22.6 18.4L20 17.7L22.6 17L24 14.6Z" fill="#FFFFFF" />

  {:else if badgeCode === 'power_innovator'}
    <!-- Power Innovator: Gleaming Golden Championship Trophy + Cyan Lightning Emblem -->
    <!-- Handles -->
    <path d="M15.5 15.5H11C11 20.5 13.2 23.2 16.8 23.2" stroke="#FDE047" stroke-width="2.6" stroke-linecap="round" />
    <path d="M32.5 15.5H37C37 20.5 34.8 23.2 31.2 23.2" stroke="#FDE047" stroke-width="2.6" stroke-linecap="round" />
    <!-- Stem & Pedestal -->
    <rect x="21.6" y="28" width="4.8" height="5.5" fill="#F59E0B" />
    <path d="M16.5 34.5C16.5 33.4 17.4 32.5 18.5 32.5H29.5C30.6 32.5 31.5 33.4 31.5 34.5V36.8H16.5V34.5Z" fill="#1E1B4B" stroke="#FEF08A" stroke-width="1.3" />
    <!-- Cup -->
    <path
      d="M15 12.5H33V20.5C33 25.5 29 29.2 24 29.2C19 29.2 15 25.5 15 20.5V12.5Z"
      fill="url(#{uid}-gold)"
      stroke="#FFFFFF"
      stroke-width="1.5"
      stroke-linejoin="round"
    />
    <!-- Cyan Electric Bolt inside Cup -->
    <path d="M25.2 15L20.8 21.2H24.2L22.5 26.5L27.8 19.6H24.4L25.2 15Z" fill="#38BDF8" stroke="#FFFFFF" stroke-width="0.9" stroke-linejoin="round" />
    <!-- Crown Sparkle -->
    <path d="M24 7.5L25 9.6L27.2 10.5L25 11.4L24 13.5L23 11.4L20.8 10.5L23 9.6L24 7.5Z" fill="#FFFFFF" />

  {:else if badgeCode === 'profile_architect'}
    <!-- Profile Architect: Glossy White Identity Card + Coral/Gold Avatar + Emerald Verified Check -->
    <rect x="9.5" y="13.5" width="29" height="21.5" rx="4.2" fill="#FFFFFF" stroke="#E0F2FE" stroke-width="1.2" />
    <!-- Left colorful avatar tile -->
    <rect x="12.5" y="17" width="10.5" height="14.5" rx="2.6" fill="url(#{uid}-gold)" />
    <circle cx="17.75" cy="21.5" r="2.6" fill="#FFFFFF" />
    <path d="M14.2 29.5C14.7 26.8 16.1 25.6 17.75 25.6C19.4 25.6 20.8 26.8 21.3 29.5" fill="#FFFFFF" />
    <!-- Profile info bars -->
    <rect x="25.5" y="18.2" width="9.8" height="2.6" rx="1.3" fill="#6366F1" />
    <rect x="25.5" y="22.8" width="7.2" height="2.4" rx="1.2" fill="#94A3B8" />
    <!-- Emerald Verified Medallion -->
    <circle cx="34.5" cy="31.5" r="6" fill="url(#{uid}-mint)" stroke="#FFFFFF" stroke-width="1.8" />
    <path d="M31.8 31.6L33.7 33.5L37.4 29.6" stroke="#FFFFFF" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" />

  {:else if badgeCode === 'multi_persona_creator'}
    <!-- Multi-Disciplinary: Interlocking Cyan, Gold & Coral Persona Rings + Radiant Star -->
    <circle cx="19" cy="26.5" r="8.2" fill="#38BDF8" fill-opacity="0.32" stroke="#67E8F9" stroke-width="2.6" />
    <circle cx="29" cy="26.5" r="8.2" fill="#FACC15" fill-opacity="0.32" stroke="#FEF08A" stroke-width="2.6" />
    <circle cx="24" cy="21" r="7.5" fill="#F472B6" fill-opacity="0.28" stroke="#FFFFFF" stroke-width="2.2" />
    <!-- Center glowing prism core -->
    <circle cx="24" cy="24.8" r="2.6" fill="#FFFFFF" />
    <!-- Top Crown Star -->
    <path d="M24 8L25.5 11.4L29 12.8L25.5 14.2L24 17.6L22.5 14.2L19 12.8L22.5 11.4L24 8Z" fill="#FEF08A" />

  {:else if badgeCode === 'profile_allstar'}
    <!-- All-Star Portfolio: Royal Gold-Rimmed Emerald/Indigo Shield + Multi-Faceted Radiant Star -->
    <path
      d="M24 9.5L36.5 14.5V24.2C36.5 31.4 31.3 36.6 24 39C16.7 36.6 11.5 31.4 11.5 24.2V14.5L24 9.5Z"
      fill="url(#{uid}-gold)"
      stroke="#FFFFFF"
      stroke-width="1.6"
      stroke-linejoin="round"
    />
    <path
      d="M24 12.2L33.8 16.1V24C33.8 29.8 29.7 34 24 36C18.3 34 14.2 29.8 14.2 24V16.1L24 12.2Z"
      fill="#1E1B4B"
    />
    <!-- Split holographic shield facet -->
    <path
      d="M24 12.2L33.8 16.1V24C33.8 29.8 29.7 34 24 36V12.2Z"
      fill="#38BDF8"
      fill-opacity="0.28"
    />
    <!-- Radiant Gold-White Star -->
    <path
      d="M24 16.2L26.2 21.8L31.8 24L26.2 26.2L24 31.8L21.8 26.2L16.2 24L21.8 21.8L24 16.2Z"
      fill="url(#{uid}-gold)"
      stroke="#FFFFFF"
      stroke-width="1.1"
      stroke-linejoin="round"
    />
    <circle cx="24" cy="24" r="2" fill="#FFFFFF" />

  {:else}
    <!-- Fallback Multicolored Star Medallion -->
    <circle cx="24" cy="24" r="12" fill="url(#{uid}-gold)" stroke="#FFFFFF" stroke-width="1.8" />
    <path
      d="M24 15.5L26.4 21.2L32.5 21.8L27.8 25.8L29.2 31.8L24 28.6L18.8 31.8L20.2 25.8L15.5 21.8L21.6 21.2L24 15.5Z"
      fill="#FFFFFF"
    />
  {/if}
</svg>
