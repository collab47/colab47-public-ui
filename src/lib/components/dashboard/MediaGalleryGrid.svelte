<script lang="ts">
  import type { ProjectMediaItem } from '$lib/stores';
  import { Icon } from '$ui';

  interface Props {
    items: ProjectMediaItem[];
    sourceProjectTitle?: string;
    bleed?: boolean;
  }

  let { items, bleed = false }: Props = $props();
  let activeIndex = $state(0);
  let activeLightboxItem = $state<ProjectMediaItem | null>(null);

  $effect(() => {
    if (items.length > 0 && activeIndex >= items.length) {
      activeIndex = 0;
    }
  });

  const currentItem = $derived(items[activeIndex] ?? items[0] ?? null);

  function showPrev(): void {
    if (items.length <= 1) return;
    activeIndex = (activeIndex - 1 + items.length) % items.length;
  }

  function showNext(): void {
    if (items.length <= 1) return;
    activeIndex = (activeIndex + 1) % items.length;
  }
</script>

{#if currentItem}
  <div class="flex flex-col">
    <!-- YouTube 16:9 Cinema Stage × Carousel Matching Mockup -->
    <div
      class="group relative aspect-video w-full overflow-hidden bg-[#10131C] {bleed
        ? 'rounded-2xl border border-slate-200/80'
        : 'rounded-2xl border border-slate-200'}"
    >
      {#if currentItem.kind === 'video'}
        <!-- svelte-ignore a11y_media_has_caption -->
        <video
          src={currentItem.url}
          controls
          playsinline
          preload="metadata"
          class="h-full w-full bg-black object-contain"
        ></video>
      {:else}
        <button
          type="button"
          class="block h-full w-full cursor-pointer border-0 bg-[#F3F4F6] p-0"
          onclick={() => (activeLightboxItem = currentItem)}
          aria-label="Inspect photo: {currentItem.title}"
        >
          <img
            src={currentItem.url}
            alt={currentItem.title}
            loading="lazy"
            class="h-full w-full object-cover transition duration-500 group-hover:scale-[1.015]"
          />
        </button>
      {/if}

      <!-- Top-Left Media Type Pill (📷 COVER / VIDEO / PHOTO) -->
      <span
        class="pointer-events-none absolute top-3 left-3 inline-flex items-center gap-1.5 rounded-full bg-black/75 px-3 py-1 text-[10px] font-bold tracking-wider text-white uppercase backdrop-blur-md"
      >
        <Icon name={currentItem.kind === 'video' ? 'video' : 'camera'} size={12} />
        <span>
          {currentItem.kind === 'video'
            ? 'Video'
            : currentItem.isCover
              ? 'Cover'
              : 'Photo'}
        </span>
      </span>

      <!-- Top-Right Carousel Counter Pill (1 / 2) -->
      {#if items.length > 1}
        <span
          class="pointer-events-none absolute top-3 right-3 rounded-full bg-black/75 px-2.5 py-1 text-[11px] font-bold tabular-nums text-white backdrop-blur-md"
        >
          {activeIndex + 1} / {items.length}
        </span>

        <!-- Left / Right Circular Carousel Arrows -->
        <button
          type="button"
          onclick={showPrev}
          aria-label="Previous media"
          class="absolute top-1/2 left-3 inline-flex h-9 w-9 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full bg-black/55 text-white shadow-md backdrop-blur-xs transition hover:bg-black/80"
        >
          <Icon name="chevron-left" size={18} />
        </button>
        <button
          type="button"
          onclick={showNext}
          aria-label="Next media"
          class="absolute top-1/2 right-3 inline-flex h-9 w-9 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full bg-black/55 text-white shadow-md backdrop-blur-xs transition hover:bg-black/80"
        >
          <Icon name="chevron-right" size={18} />
        </button>
      {/if}
    </div>

    <!-- Instagram-Style Pagination Dots below Stage when Multiple Media Items -->
    {#if items.length > 1}
      <div class="flex items-center justify-center gap-1.5 pt-2.5">
        {#each items as item, idx (item.id)}
          <button
            type="button"
            onclick={() => (activeIndex = idx)}
            aria-label="View media {idx + 1}"
            class="h-1.5 cursor-pointer rounded-full transition-all {idx === activeIndex
              ? 'w-5 bg-[#7C3AED]'
              : 'w-1.5 bg-slate-300 hover:bg-slate-400'}"
          ></button>
        {/each}
      </div>
    {/if}
  </div>
{/if}

{#if activeLightboxItem}
  <div
    class="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/90 p-4 backdrop-blur-sm"
    role="dialog"
    aria-modal="true"
    aria-label={activeLightboxItem.title}
  >
    <div class="relative flex max-h-[90vh] max-w-4xl flex-col gap-3">
      <div class="flex items-center justify-between gap-4 text-white">
        <div class="flex items-center gap-2 text-sm font-semibold">
          <Icon name="image" size={16} />
          <span>{activeLightboxItem.title}</span>
        </div>
        <button
          type="button"
          class="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-full bg-white/15 text-white transition hover:bg-white/25"
          onclick={() => (activeLightboxItem = null)}
          aria-label="Close preview"
        >
          <Icon name="x" size={18} />
        </button>
      </div>
      <img
        src={activeLightboxItem.url}
        alt={activeLightboxItem.title}
        class="max-h-[80vh] w-auto rounded-2xl border border-white/20 object-contain shadow-2xl"
      />
    </div>
  </div>
{/if}
