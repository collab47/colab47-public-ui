<script lang="ts">
  import { ApiError } from '$lib/api/client';
  import type { ProjectSectionMediaItem } from '$lib/api/projects.api';
  import { uploadsApi } from '$lib/api/uploads.api';
  import { pushToast } from '$lib/stores';
  import { Icon, Spinner } from '$ui';

  interface Props {
    maxSlots: 2 | 4;
    items: ProjectSectionMediaItem[];
    headerTitle?: string;
    showHeaderIcons?: boolean;
    numberedSlots?: boolean;
    guidelineVariant?: 'details' | 'manufacturing' | 'prototype';
    onChange: (nextItems: ProjectSectionMediaItem[]) => void;
  }

  let {
    maxSlots,
    items,
    headerTitle,
    showHeaderIcons = false,
    numberedSlots = false,
    guidelineVariant = 'details',
    onChange,
  }: Props = $props();

  const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
  const MAX_VIDEO_BYTES = 10 * 1024 * 1024;

  let uploadingSlotIndex = $state<number | null>(null);
  let slotError = $state('');
  let fileInputs = $state<Array<HTMLInputElement | null>>([]);

  const resolvedHeaderTitle = $derived(
    headerTitle ?? `Upload Picture / Video (Maximum ${maxSlots})`,
  );

  const slotIndices = $derived(Array.from({ length: maxSlots }, (_, idx) => idx));

  function openSlotPicker(slotIdx: number): void {
    slotError = '';
    fileInputs[slotIdx]?.click();
  }

  async function handleFileSelected(slotIdx: number, event: Event): Promise<void> {
    const input = event.currentTarget as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;

    slotError = '';
    const isVideo = file.type.startsWith('video/') || file.name.toLowerCase().endsWith('.mp4');
    const isImage =
      file.type.startsWith('image/') ||
      /\.(jpe?g|png|webp)$/i.test(file.name);

    if (!isImage && !isVideo) {
      slotError = 'Only JPG, PNG, WebP images or MP4 videos are supported.';
      return;
    }

    if (isImage && file.size > MAX_IMAGE_BYTES) {
      slotError = 'Picture size must be 5 MB or less.';
      return;
    }

    if (isVideo && file.size > MAX_VIDEO_BYTES) {
      slotError = 'Video size must be 10 MB or less.';
      return;
    }

    uploadingSlotIndex = slotIdx;
    try {
      const uploadedList = await uploadsApi.uploadFiles([file], 'projects');
      const uploaded = uploadedList[0];
      if (!uploaded) {
        throw new Error('Upload completed without a media URL.');
      }

      const nextEntry: ProjectSectionMediaItem = {
        id: `sec-media-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        kind: uploaded.kind,
        url: uploaded.url,
        caption: '',
        mimeType: uploaded.contentType,
        fileSizeBytes: uploaded.sizeBytes,
      };

      const next = [...items];
      if (slotIdx < next.length) {
        next[slotIdx] = nextEntry;
      } else {
        next.push(nextEntry);
      }
      onChange(next.slice(0, maxSlots));
    } catch (err) {
      slotError =
        err instanceof ApiError
          ? err.message
          : err instanceof Error
            ? err.message
            : 'Unable to upload file. Please try again.';
      pushToast({
        tone: 'error',
        title: 'Upload failed',
        message: slotError,
      });
    } finally {
      uploadingSlotIndex = null;
    }
  }

  function updateCaption(slotIdx: number, value: string): void {
    const clipped = value.slice(0, 50);
    const next = items.map((item, idx) =>
      idx === slotIdx ? { ...item, caption: clipped } : item,
    );
    onChange(next);
  }

  function removeItem(slotIdx: number): void {
    onChange(items.filter((_, idx) => idx !== slotIdx));
  }
</script>

<div class="overflow-hidden rounded-xl border border-[#DDD6FE] bg-[#FAF9FF]/80">
  <!-- Soft Lavender Section Media Bar -->
  <div class="flex items-center gap-2 bg-[#EDE9FE] px-3.5 py-2 text-xs font-extrabold text-[#1E1B4B] sm:text-sm">
    {#if showHeaderIcons}
      <span class="inline-flex items-center gap-1 text-[#5B3DF5]">
        <Icon name="image" size={16} />
        <Icon name="video" size={16} />
      </span>
    {/if}
    <span>{resolvedHeaderTitle}</span>
  </div>

  <div class="flex flex-col gap-3 p-3.5">
    <!-- Dashed Upload Slots Grid -->
    <div
      class="grid gap-3 {maxSlots === 2
        ? 'grid-cols-1 sm:grid-cols-2'
        : 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-4'}"
    >
      {#each slotIndices as slotIdx (slotIdx)}
        {@const media = items[slotIdx]}
        {@const isUploading = uploadingSlotIndex === slotIdx}
        <div class="flex flex-col gap-1.5">
          <input
            bind:this={fileInputs[slotIdx]}
            type="file"
            accept={guidelineVariant === 'prototype'
              ? 'image/jpeg,image/png,image/webp,video/mp4'
              : 'image/jpeg,image/png,video/mp4'}
            class="hidden"
            onchange={(e) => handleFileSelected(slotIdx, e)}
          />

          {#if media}
            <div class="relative overflow-hidden rounded-xl border border-[#C4B5FD] bg-white shadow-2xs">
              <div class="relative aspect-[16/10] w-full bg-[#1E1B4B]/5">
                {#if media.kind === 'video'}
                  <video
                    src={media.url}
                    controls
                    preload="metadata"
                    class="h-full w-full object-cover"
                  >
                    <track kind="captions" />
                  </video>
                {:else}
                  <img
                    src={media.url}
                    alt={media.caption || `Uploaded media ${slotIdx + 1}`}
                    class="h-full w-full object-cover"
                  />
                {/if}
                <button
                  type="button"
                  onclick={() => removeItem(slotIdx)}
                  title="Remove file"
                  aria-label="Remove uploaded file"
                  class="absolute top-1.5 right-1.5 inline-flex h-6 w-6 cursor-pointer items-center justify-center rounded-full bg-[#1E1B4B]/80 text-white shadow-sm transition hover:bg-rose-600"
                >
                  <Icon name="x" size={13} />
                </button>
              </div>
              <div class="border-t border-[#ECEAF9] p-2">
                <input
                  type="text"
                  maxlength={50}
                  value={media.caption}
                  oninput={(e) => updateCaption(slotIdx, (e.currentTarget as HTMLInputElement).value)}
                  placeholder="Add caption (max 50 chars)"
                  class="w-full rounded-lg border border-[#E2E5F5] bg-[#FAF9FF] px-2.5 py-1 text-[11px] font-medium text-[#1E1B4B] placeholder:text-slate-400 focus:border-[#6D4AFF] focus:bg-white focus:outline-none"
                />
                <div class="mt-0.5 text-right text-[10px] font-semibold text-slate-400">
                  {media.caption.length} / 50 characters
                </div>
              </div>
            </div>
          {:else}
            <button
              type="button"
              disabled={isUploading}
              onclick={() => openSlotPicker(slotIdx)}
              class="flex min-h-[108px] w-full cursor-pointer flex-col items-center justify-center gap-1 rounded-xl border-2 border-dashed border-[#A78BFA] bg-white px-3 py-4 text-center transition hover:border-[#6D4AFF] hover:bg-[#F5F3FF] disabled:cursor-wait disabled:opacity-70"
            >
              {#if isUploading}
                <Spinner size="sm" />
                <span class="text-xs font-bold text-[#5B3DF5]">Uploading...</span>
              {:else}
                <Icon name="upload" size={20} class="text-[#1E1B4B]" />
                <span class="text-xs font-extrabold text-[#1E1B4B]">Upload</span>
                <span class="text-[11px] font-medium text-slate-600">
                  {#if numberedSlots}
                    Picture or Video {slotIdx + 1}
                  {:else}
                    Picture / Video
                  {/if}
                </span>
              {/if}
            </button>
          {/if}
        </div>
      {/each}
    </div>

    {#if slotError}
      <p class="text-xs font-semibold text-rose-600">{slotError}</p>
    {/if}

    <!-- Guideline Strips matching pc3 / pc4 / pc5 -->
    {#if guidelineVariant === 'manufacturing'}
      <div class="flex flex-col gap-1.5">
        <div
          class="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 rounded-lg border border-amber-200 bg-[#FEF3C7]/85 px-3 py-1.5 text-[11px] font-semibold text-[#1E1B4B]"
        >
          <span class="inline-flex items-center gap-1.5">
            <Icon name="image" size={14} class="text-[#5B3DF5]" />
            <span><strong>Pictures:</strong> JPG, PNG | Max. size: <strong>5 MB</strong> each</span>
          </span>
          <span class="hidden text-amber-500 sm:inline">|</span>
          <span class="inline-flex items-center gap-1.5">
            <Icon name="video" size={14} class="text-[#5B3DF5]" />
            <span><strong>Videos:</strong> MP4 | Max. size: <strong>10 MB</strong> each</span>
          </span>
        </div>
        <div
          class="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 rounded-lg border border-amber-200 bg-[#FEF3C7]/85 px-3 py-1.5 text-[11px] font-semibold text-[#1E1B4B]"
        >
          <span class="inline-flex items-center gap-1.5">
            <Icon name="image" size={14} class="text-[#5B3DF5]" />
            <span><strong>Maximum {maxSlots} pictures or {maxSlots} videos</strong></span>
          </span>
          <span class="hidden text-amber-500 sm:inline">|</span>
          <span><strong>Caption:</strong> Maximum 50 characters (per file)</span>
        </div>
      </div>
    {:else if guidelineVariant === 'prototype'}
      <div
        class="flex flex-wrap items-center justify-center gap-x-3 gap-y-1.5 rounded-lg border border-amber-200 bg-[#FEF3C7]/85 px-3 py-2 text-[11px] font-semibold text-[#1E1B4B]"
      >
        <span class="inline-flex items-center gap-1 font-extrabold">
          <Icon name="info" size={14} class="text-[#5B3DF5]" />
          <span>File Guidelines:</span>
        </span>
        <span class="hidden text-amber-500 sm:inline">|</span>
        <span class="inline-flex items-center gap-1">
          <Icon name="image" size={14} class="text-[#5B3DF5]" />
          <span><strong>Pictures:</strong> JPG, PNG, WebP (Max size: <strong>5 MB</strong> each)</span>
        </span>
        <span class="hidden text-amber-500 sm:inline">|</span>
        <span class="inline-flex items-center gap-1">
          <Icon name="video" size={14} class="text-[#5B3DF5]" />
          <span><strong>Videos:</strong> MP4 (Max size: <strong>10 MB</strong> each)</span>
        </span>
        <span class="hidden text-amber-500 sm:inline">|</span>
        <span class="inline-flex items-center gap-1">
          <Icon name="message-square" size={13} class="text-[#5B3DF5]" />
          <span><strong>Caption:</strong> Max 50 characters (per file)</span>
        </span>
      </div>
    {:else}
      <div class="flex flex-col gap-1">
        <div
          class="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 rounded-lg border border-amber-200 bg-[#FEF3C7]/85 px-3 py-1.5 text-[11px] font-semibold text-[#1E1B4B]"
        >
          <span class="inline-flex items-center gap-1.5">
            <Icon name="image" size={14} class="text-[#5B3DF5]" />
            <span><strong>Maximum {maxSlots} pictures or {maxSlots} videos</strong></span>
          </span>
          <span class="hidden text-amber-500 sm:inline">|</span>
          <span><strong>Caption:</strong> Maximum 50 characters (per file)</span>
        </div>
        <p class="text-center text-[11px] font-semibold text-slate-600">
          <strong class="text-[#1E1B4B]">File Details:</strong> Picture: Max 5 MB (JPG, JPEG, PNG) | Video: Max 10 MB (MP4)
        </p>
      </div>
    {/if}
  </div>
</div>
