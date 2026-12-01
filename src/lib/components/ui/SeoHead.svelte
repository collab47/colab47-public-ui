<script lang="ts">
  import { page } from '$app/stores';

  interface Props {
    title: string;
    description?: string;
    keywords?: string;
    canonicalPath?: string;
    image?: string;
    imageAlt?: string;
    type?: 'website' | 'article' | 'profile';
    noindex?: boolean;
    jsonLd?: Record<string, unknown> | ReadonlyArray<Record<string, unknown>>;
  }

  const DEFAULT_SITE_URL = 'https://collab47.com';
  const DEFAULT_DESCRIPTION =
    "Welcome to India's own Innovation Platform. Collab47 connects students, academic faculty, researchers, startups, and industry to showcase verified projects and prototypes towards Viksit Bharat 2047.";
  const DEFAULT_KEYWORDS =
    'Collab47, India innovation platform, STEM projects, student prototypes, academic faculty attestation, industry R&D collaboration, proof of work portfolio, Viksit Bharat 2047, engineering projects India';

  let {
    title,
    description = DEFAULT_DESCRIPTION,
    keywords = DEFAULT_KEYWORDS,
    canonicalPath,
    image = '/images/carasoul-bg.png',
    imageAlt = "Collab47 — India's Innovation Platform",
    type = 'website',
    noindex = false,
    jsonLd,
  }: Props = $props();

  const resolvedTitle = $derived(
    title.toLowerCase().includes('collab47') ? title : `${title} · Collab47`,
  );

  const origin = $derived.by(() => {
    const urlOrigin = $page.url?.origin;
    if (!urlOrigin || urlOrigin.includes('localhost') || urlOrigin.includes('127.0.0.1')) {
      return DEFAULT_SITE_URL;
    }
    return urlOrigin.replace(/\/+$/, '');
  });

  const canonicalUrl = $derived.by(() => {
    const rawPath = canonicalPath ?? $page.url?.pathname ?? '/';
    const normalizedPath = rawPath.startsWith('/') ? rawPath : `/${rawPath}`;
    return `${origin}${normalizedPath === '/' ? '' : normalizedPath}`;
  });

  const resolvedImage = $derived.by(() => {
    if (!image) return `${origin}/images/carasoul-bg.png`;
    if (/^https?:\/\//i.test(image)) return image;
    return `${origin}${image.startsWith('/') ? image : `/${image}`}`;
  });

  const robotsContent = $derived(
    noindex
      ? 'noindex, nofollow'
      : 'index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1',
  );

  const serializedJsonLd = $derived.by(() => {
    if (!jsonLd) return '';
    return JSON.stringify(jsonLd).replace(/</g, '\\u003c');
  });
</script>

<svelte:head>
  <title>{resolvedTitle}</title>
  <meta name="description" content={description} />
  {#if keywords}
    <meta name="keywords" content={keywords} />
  {/if}
  <meta name="robots" content={robotsContent} />
  <link rel="canonical" href={canonicalUrl} />

  <!-- Open Graph / Facebook / LinkedIn / WhatsApp -->
  <meta property="og:site_name" content="Collab47" />
  <meta property="og:locale" content="en_IN" />
  <meta property="og:type" content={type} />
  <meta property="og:title" content={resolvedTitle} />
  <meta property="og:description" content={description} />
  <meta property="og:url" content={canonicalUrl} />
  <meta property="og:image" content={resolvedImage} />
  <meta property="og:image:alt" content={imageAlt} />

  <!-- Twitter / X Card -->
  <meta name="twitter:card" content="summary_large_image" />
  <meta name="twitter:title" content={resolvedTitle} />
  <meta name="twitter:description" content={description} />
  <meta name="twitter:image" content={resolvedImage} />
  <meta name="twitter:image:alt" content={imageAlt} />

  {#if serializedJsonLd}
    {@html `<script type="application/ld+json">${serializedJsonLd}<\/script>`}
  {/if}
</svelte:head>
