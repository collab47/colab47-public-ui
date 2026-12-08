import type { HeroCarouselConfig, HeroCarouselSlide } from '$ui';
import type { PageLoad } from './$types';

const FALLBACK_SLIDE: HeroCarouselSlide = {
  id: 'slide-1',
  badge: "India's Own Product Innovation Platform",
  titlePrimary: 'Your Innovation.',
  titleSecondary: 'Your Identity.',
  highlights: [
    {
      icon: 'handshake',
      highlight: 'Collaborate',
      text: 'across academia & industry',
    },
    {
      icon: 'boxes',
      highlight: 'Design, develop and build',
      text: 'real-world products, materials and technologies',
    },
    {
      icon: 'award',
      highlight: 'Showcase',
      text: 'what you have built — proof of work over resume',
    },
  ],
  showcaseCards: [
    {
      id: 'applied-sciences',
      title: 'Applied Sciences',
      icon: 'flask',
      image: '/images/slider/applied-sciences.jpg',
      alt: 'Applied Sciences — Chemistry flasks and molecular structure',
    },
    {
      id: 'manufacturing-prototyping',
      title: 'Manufacturing & Prototyping',
      icon: 'cog',
      image: '/images/slider/manufacturing-prototyping.jpg',
      alt: 'Manufacturing & Prototyping — 3D printing mechanical gear prototype',
    },
    {
      id: 'product-development',
      title: 'Product Development',
      icon: 'boxes',
      image: '/images/slider/product-development.jpg',
      alt: 'Product Development — CAD engineering and physical prototype',
    },
    {
      id: 'advanced-materials',
      title: 'Advanced Materials',
      icon: 'layers',
      image: '/images/slider/advanced-materials.jpg',
      alt: 'Advanced Materials — Cellular lattice compression testing',
    },
  ],
  stats: [
    { value: '8', label: 'Roles' },
    { value: '25', label: 'Domains' },
    { value: '86', label: 'STEM Fields' },
    { value: '100%', label: 'Proof of Work' },
  ],
};

export const load: PageLoad = async ({ fetch }) => {
  try {
    const res = await fetch('/data/landing-slides.json');
    if (!res.ok) {
      return {
        sliderConfig: {
          autoplayDuration: 6000,
          slides: [FALLBACK_SLIDE],
        } satisfies HeroCarouselConfig,
      };
    }
    const parsed = (await res.json()) as Partial<HeroCarouselConfig>;
    const slides = Array.isArray(parsed.slides) && parsed.slides.length > 0
      ? parsed.slides
      : [FALLBACK_SLIDE];
    return {
      sliderConfig: {
        autoplayDuration:
          typeof parsed.autoplayDuration === 'number' ? parsed.autoplayDuration : 6000,
        slides,
      } satisfies HeroCarouselConfig,
    };
  } catch {
    return {
      sliderConfig: {
        autoplayDuration: 6000,
        slides: [FALLBACK_SLIDE],
      } satisfies HeroCarouselConfig,
    };
  }
};
