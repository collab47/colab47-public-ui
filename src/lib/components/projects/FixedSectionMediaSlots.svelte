<script lang="ts">
  import { ApiError } from '$lib/api/client';
  import type { ProjectSectionMediaItem } from '$lib/api/projects.api';
  import { uploadsApi } from '$lib/api/uploads.api';
  import { pushToast } from '$lib/stores';
  import { Icon } from '$ui';

  interface Props {
    sectionLabel: string;
    imageSlots: 1 | 2;
    videoSlots: 1 | 2;
    items: ProjectSectionMediaItem[];
    requiredFirstImage?: boolean;
    onChange: (nextItems: ProjectSectionMediaItem[]) => void;
    onShareToFeed?: (item: ProjectSectionMediaItem, sectionLabel: string) => Promise<boolean> | boolean;
  }

  let {
    sectionLabel,
    imageSlots,
    videoSlots,
    items,
    requiredFirstImage = false,
    onChange,
    onShareToFeed,
  }: Props = $props();

  const MAX_IMAGE_BYTES = 5 * 1024 * 1024; // 5 MB
  const MAX_VIDEO_BYTES = 50 * 1024 * 1024; // 50 MB
  const MAX_CAPTION_CHARS = 50;

  interface SlotState {
    uploading: boolean;
    progress: number;
    error: string | null;
    sharing?: boolean;
  }

  let slotStates = $state<Record<string, SlotState>>({});
  let fileInputs = $state<Record<string, HTMLInputElement | null>>({});

  // Partition existing items strictly by kind so fixed slots preserve order & backward compatibility
  const imageItems = $derived(items.filter((m) => m.kind === 'image').slice(0, imageSlots));
  const videoItems = $derived(items.filter((m) => m.kind === 'video').slice(0, videoSlots));

  interface FixedSlotDef {
    key: string;
    kind: 'image' | 'video';
    index: number;
    label: string;
    required: boolean;
    accept: string;
    formatsHint: string;
    maxMb: number;
    item: ProjectSectionMediaItem | null;
  }

  const slots = $derived.by<FixedSlotDef[]>(() => {
    const defs: FixedSlotDef[] = [];
    for (let i = 0; i < imageSlots; i += 1) {
      defs.push({
        key: `image-${i}`,
        kind: 'image',
        index: i,
        label: imageSlots > 1 ? `Picture ${i + 1}` : 'Picture',
        required: requiredFirstImage && i === 0,
        accept: 'image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp',
        formatsHint: 'JPG, PNG, WebP · Max 5 MB',
        maxMb: 5,
        item: imageItems[i] ?? null,
      });
    }
    for (let i = 0; i < videoSlots; i += 1) {
      defs.push({
        key: `video-${i}`,
        kind: 'video',
        index: i,
        label: videoSlots > 1 ? `Video ${i + 1}` : 'Video',
        required: false,
        accept: 'video/mp4,video/webm,video/quicktime,.mp4,.webm,.mov',
        formatsHint: 'MP4, WebM, MOV · Max 50 MB',
        maxMb: 50,
        item: videoItems[i] ?? null,
      });
    }
    return defs;
  });

  function setSlotState(key: string, next: SlotState): void {
    slotStates = { ...slotStates, [key]: next };
  }

  function commitLists(
    nextImages: ProjectSectionMediaItem[],
    nextVideos: ProjectSectionMediaItem[],
  ): void {
    onChange([...nextImages, ...nextVideos]);
  }

  function triggerPicker(key: string): void {
    fileInputs[key]?.click();
  }

  async function handleFileSelect(slot: FixedSlotDef, event: Event): Promise<void> {
    const input = event.currentTarget as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;

    const mime = (file.type || '').toLowerCase();
    const isImageFile = mime.startsWith('image/') || /\.(jpe?g|png|webp)$/i.test(file.name);
    const isVideoFile = mime.startsWith('video/') || /\.(mp4|webm|mov)$/i.test(file.name);

    if (slot.kind === 'image') {
      if (!isImageFile || isVideoFile) {
        const msg =
          'Picture slots only accept JPG, PNG, or WebP images. Videos are not allowed here.';
        setSlotState(slot.key, { uploading: false, progress: 0, error: msg });
        pushToast({ tone: 'error', title: 'Invalid file type', message: msg });
        return;
      }
      if (file.size > MAX_IMAGE_BYTES) {
        const msg = 'Picture exceeds the 5 MB maximum size limit.';
        setSlotState(slot.key, { uploading: false, progress: 0, error: msg });
        pushToast({ tone: 'error', title: 'Picture too large', message: msg });
        return;
      }
    } else {
      if (!isVideoFile || isImageFile) {
        const msg =
          'Video slots only accept MP4, WebM, or MOV videos. Pictures are not allowed here.';
        setSlotState(slot.key, { uploading: false, progress: 0, error: msg });
        pushToast({ tone: 'error', title: 'Invalid file type', message: msg });
        return;
      }
      if (file.size > MAX_VIDEO_BYTES) {
        const msg = 'Video exceeds the 50 MB maximum size limit.';
        setSlotState(slot.key, { uploading: false, progress: 0, error: msg });
        pushToast({ tone: 'error', title: 'Video too large', message: msg });
        return;
      }
    }

    setSlotState(slot.key, { uploading: true, progress: 5, error: null });
    try {
      const uploaded = await uploadsApi.uploadFileWithProgress(file, 'projects', {
        expectedKind: slot.kind,
        onProgress: (percent) => {
          setSlotState(slot.key, { uploading: true, progress: percent, error: null });
        },
      });

      const newItem: ProjectSectionMediaItem = {
        id:
          slot.item?.id ??
          `slot-${slot.kind}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        kind: slot.kind,
        url: uploaded.url,
        caption: slot.item?.caption ?? '',
        mimeType: uploaded.contentType,
        fileSizeBytes: uploaded.sizeBytes,
        sharedToFeed: false,
      };

      if (slot.kind === 'image') {
        const nextImages = [...imageItems];
        if (slot.index < nextImages.length) {
          nextImages[slot.index] = newItem;
        } else {
          nextImages.push(newItem);
        }
        commitLists(nextImages.slice(0, imageSlots), videoItems);
      } else {
        const nextVideos = [...videoItems];
        if (slot.index < nextVideos.length) {
          nextVideos[slot.index] = newItem;
        } else {
          nextVideos.push(newItem);
        }
        commitLists(imageItems, nextVideos.slice(0, videoSlots));
      }

      setSlotState(slot.key, { uploading: false, progress: 100, error: null });
    } catch (err) {
      const message =
        err instanceof ApiError
          ? err.message
          : `Unable to upload ${slot.kind}. Please try again.`;
      setSlotState(slot.key, { uploading: false, progress: 0, error: message });
      pushToast({ tone: 'error', title: 'Upload failed', message });
    }
  }

  function removeSlot(slot: FixedSlotDef): void {
    if (!slot.item) return;
    if (slot.kind === 'image') {
      commitLists(
        imageItems.filter((m) => m.id !== slot.item?.id),
        videoItems,
      );
    } else {
      commitLists(
        imageItems,
        videoItems.filter((m) => m.id !== slot.item?.id),
      );
    }
    setSlotState(slot.key, { uploading: false, progress: 0, error: null });
  }

  function updateCaption(slot: FixedSlotDef, value: string): void {
    if (!slot.item) return;
    const clipped = value.slice(0, MAX_CAPTION_CHARS);
    if (slot.kind === 'image') {
      commitLists(
        imageItems.map((m) => (m.id === slot.item?.id ? { ...m, caption: clipped } : m)),
        videoItems,
      );
    } else {
      commitLists(
        imageItems,
        videoItems.map((m) => (m.id === slot.item?.id ? { ...m, caption: clipped } : m)),
      );
    }
  }

  function markSharedToFeed(slot: FixedSlotDef, shared: boolean): void {
    if (!slot.item) return;
    if (slot.kind === 'image') {
      commitLists(
        imageItems.map((m) => (m.id === slot.item?.id ? { ...m, sharedToFeed: shared } : m)),
        videoItems,
      );
    } else {
      commitLists(
        imageItems,
        videoItems.map((m) => (m.id === slot.item?.id ? { ...m, sharedToFeed: shared } : m)),
      );
    }
  }

  async function handleShareSlot(slot: FixedSlotDef): Promise<void> {
    if (!slot.item) return;
    if (!onShareToFeed) {
      markSharedToFeed(slot, !slot.item.sharedToFeed);
      return;
    }
    const prevState = slotStates[slot.key] ?? { uploading: false, progress: 100, error: null };
    setSlotState(slot.key, { ...prevState, sharing: true, error: null });
    try {
      const ok = await onShareToFeed(slot.item, sectionLabel);
      if (ok) {
        markSharedToFeed(slot, true);
      }
    } finally {
      setSlotState(slot.key, { ...prevState, sharing: false });
    }
  }
</script>

<div class="flex flex-col gap-3">
  <div class="flex flex-wrap items-center justify-between gap-2">
    <span class="text-xs font-extrabold text-[#1E1B4B]">
      {sectionLabel} Media ({imageSlots} {imageSlots === 1 ? 'Picture' : 'Pictures'} · {videoSlots} {videoSlots === 1 ? 'Video' : 'Videos'})
    </span>
    <span class="text-[11px] font-medium text-slate-500">
      Pictures: max 5 MB · Videos: max 50 MB
    </span>
  </div>

  <!-- Strictly Vertical Stacked Media Upload Slots -->
  <div class="flex flex-col gap-3">
    {#each slots as slot (slot.key)}
      {@const st = slotStates[slot.key] ?? { uploading: false, progress: 0, error: null, sharing: false }}
      <div class="rounded-xl border border-[#DDD6FE] bg-[#FAF9FF]/60 p-3.5">
        <div class="mb-2 flex flex-wrap items-center justify-between gap-2">
          <div class="flex flex-wrap items-center gap-2">
            <span class="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-[#EDE9FE] text-[#5B3DF5]">
              <Icon name={slot.kind === 'image' ? 'image' : 'video'} size={15} />
            </span>
            <strong class="text-xs font-extrabold text-[#1E1B4B]">{slot.label}</strong>
            {#if slot.required}
              <span class="rounded-full border border-rose-300 bg-rose-50 px-2 py-0.5 text-[10px] font-bold text-rose-600">
                Required
              </span>
            {:else}
              <span class="rounded-full border border-[#C4B5FD] bg-[#F5F3FF] px-2 py-0.5 text-[10px] font-bold text-[#5B3DF5]">
                Optional
              </span>
            {/if}
            <span class="rounded-full bg-white px-2 py-0.5 text-[10px] font-semibold text-slate-600 ring-1 ring-slate-200">
              {slot.formatsHint}
            </span>
          </div>

          {#if slot.item}
            <div class="flex flex-wrap items-center gap-1.5">
              <span class="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-700">
                <Icon name="check-circle" size={11} />
                <span>Uploaded</span>
              </span>
              <button
                type="button"
                disabled={st.uploading}
                onclick={() => triggerPicker(slot.key)}
                class="cursor-pointer rounded-lg border border-[#C4B5FD] bg-white px-2.5 py-1 text-[11px] font-bold text-[#5B3DF5] hover:bg-[#F5F3FF] disabled:opacity-50"
              >
                Replace
              </button>
              <button
                type="button"
                disabled={st.uploading}
                onclick={() => removeSlot(slot)}
                class="cursor-pointer rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1 text-[11px] font-bold text-rose-600 hover:bg-rose-100 disabled:opacity-50"
              >
                Remove
              </button>
            </div>
          {/if}
        </div>

        <input
          bind:this={fileInputs[slot.key]}
          type="file"
          accept={slot.accept}
          class="hidden"
          onchange={(e) => void handleFileSelect(slot, e)}
        />

        {#if st.uploading}
          <div class="flex flex-col gap-2 rounded-xl border border-[#C4B5FD] bg-white p-4">
            <div class="flex items-center justify-between text-xs font-bold text-[#5B3DF5]">
              <span>Uploading {slot.label}...</span>
              <span class="tabular-nums">{st.progress}%</span>
            </div>
            <div class="h-2 w-full overflow-hidden rounded-full bg-[#EDE9FE]">
              <div
                class="h-full rounded-full bg-gradient-to-r from-[#5B3DF5] to-[#8B5CF6] transition-all duration-200"
                style="width: {st.progress}%;"
              ></div>
            </div>
          </div>
        {:else if slot.item}
          <div class="flex flex-col gap-2.5 rounded-xl border border-[#E8EAF6] bg-white p-3">
            <div class="overflow-hidden rounded-lg bg-slate-900">
              {#if slot.kind === 'video'}
                <!-- svelte-ignore a11y_media_has_caption -->
                <video src={slot.item.url} controls playsinline preload="metadata" class="max-h-60 w-full object-contain"></video>
              {:else}
                <img src={slot.item.url} alt={slot.item.caption || slot.label} class="max-h-60 w-full object-cover" />
              {/if}
            </div>

            <div class="flex flex-col gap-1">
              <div class="flex items-center justify-between">
                <label for={`cap-${sectionLabel}-${slot.key}`} class="text-[11px] font-semibold text-slate-600">
                  Caption (Optional)
                </label>
                <span class="rounded bg-[#EDE9FE] px-1.5 py-0.5 text-[10px] font-bold tabular-nums text-[#4C1D95]">
                  {slot.item.caption.length}/{MAX_CAPTION_CHARS}
                </span>
              </div>
              <input
                id={`cap-${sectionLabel}-${slot.key}`}
                type="text"
                maxlength={MAX_CAPTION_CHARS}
                value={slot.item.caption}
                oninput={(e) => updateCaption(slot, e.currentTarget.value)}
                placeholder={`Add a short caption for ${slot.label.toLowerCase()}...`}
                class="w-full rounded-lg border border-slate-200 bg-[#FAF9FF] px-3 py-1.5 text-xs text-slate-800 focus:border-[#6D4AFF] focus:bg-white focus:outline-none"
              />
            </div>

            <!-- Share to My Feed Option on Every Uploaded Picture & Video -->
            <div class="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2.5">
              <span class="text-[11px] font-medium text-slate-500">
                Drive discovery by sharing this {slot.kind === 'image' ? 'picture' : 'video'} directly to your Collab47 feed.
              </span>
              {#if slot.item.sharedToFeed}
                <span class="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-[11px] font-bold text-emerald-700">
                  <Icon name="check-circle" size={13} />
                  <span>{onShareToFeed ? 'Shared to My Feed' : 'Queued for My Feed'}</span>
                </span>
              {:else}
                <button
                  type="button"
                  disabled={st.sharing}
                  onclick={() => void handleShareSlot(slot)}
                  class="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-[#C4B5FD] bg-[#F5F3FF] px-3 py-1 text-[11px] font-bold text-[#5B3DF5] transition hover:bg-[#EDE9FE] disabled:opacity-60"
                >
                  <Icon name="send" size={12} />
                  <span>{st.sharing ? 'Sharing...' : 'Share to my feed'}</span>
                </button>
              {/if}
            </div>
          </div>
        {:else}
          <button
            type="button"
            onclick={() => triggerPicker(slot.key)}
            class="flex w-full cursor-pointer flex-col items-center justify-center gap-1.5 rounded-xl border-2 border-dashed border-[#C4B5FD] bg-white px-4 py-5 text-center transition hover:border-[#6D4AFF] hover:bg-[#F5F3FF]/60"
          >
            <span class="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-[#EDE9FE] text-[#5B3DF5]">
              <Icon name={slot.kind === 'image' ? 'image' : 'video'} size={20} />
            </span>
            <span class="text-xs font-extrabold text-[#1E1B4B]">
              Click to upload {slot.label}
            </span>
            <span class="text-[11px] font-medium text-slate-500">
              {slot.formatsHint}
            </span>
          </button>
        {/if}

        {#if st.error}
          <p class="mt-2 text-xs font-semibold text-rose-600" role="alert">{st.error}</p>
        {/if}
      </div>
    {/each}
  </div>
</div>
