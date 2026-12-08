<script lang="ts">
  import type { ProjectDeclaration } from '$lib/api/projects.api';
  import { Icon } from '$ui';

  interface Props {
    declaration: ProjectDeclaration;
    accepted: boolean;
    previouslyAcceptedVersion?: string | null;
    error?: string | null;
    onAcceptedChange: (accepted: boolean, version: string) => void;
  }

  let {
    declaration,
    accepted = false,
    previouslyAcceptedVersion = null,
    error = null,
    onAcceptedChange,
  }: Props = $props();

  let scrollBoxEl = $state<HTMLDivElement | null>(null);
  let hasReachedBottom = $state(false);
  let scrollPercent = $state(0);

  const versionMismatch = $derived(
    Boolean(
      previouslyAcceptedVersion &&
        declaration.version &&
        previouslyAcceptedVersion !== declaration.version,
    ),
  );

  // If the user already agreed to THIS exact version previously, keep agreement enabled.
  // If the declaration version changed, force re-scroll to the bottom and re-agreement.
  const canAgree = $derived(
    hasReachedBottom ||
      (accepted &&
        (!previouslyAcceptedVersion || previouslyAcceptedVersion === declaration.version)),
  );

  // Parse structured sections from the declaration text for crisp readability matching project-declarations.jpeg
  interface ParsedBlock {
    heading: string | null;
    lines: string[];
  }

  const parsedBlocks = $derived.by<ParsedBlock[]>(() => {
    const raw = (declaration.content || '').trim();
    if (!raw) return [];
    return raw.split(/\n\s*\n/).map((chunk) => {
      const rows = chunk
        .split('\n')
        .map((l) => l.trim())
        .filter(Boolean);
      const first = rows[0] ?? '';
      const isHeading =
        /^(WELCOME TO COLLAB47|MY CONFIRMATION|\d+\.\s+[A-Z0-9\s,'&-]+)$/.test(first);
      if (isHeading) {
        return { heading: first, lines: rows.slice(1) };
      }
      return { heading: null, lines: rows };
    });
  });

  function evaluateScrollPosition(): void {
    if (!scrollBoxEl) return;
    const { scrollTop, clientHeight, scrollHeight } = scrollBoxEl;
    const maxScroll = Math.max(0, scrollHeight - clientHeight);
    if (maxScroll <= 8) {
      scrollPercent = 100;
      hasReachedBottom = true;
      return;
    }
    const pct = Math.min(100, Math.round((scrollTop / maxScroll) * 100));
    scrollPercent = Math.max(scrollPercent, pct);
    if (scrollTop + clientHeight >= scrollHeight - 10) {
      scrollPercent = 100;
      hasReachedBottom = true;
    }
  }

  $effect(() => {
    void declaration.version;
    void declaration.content;
    if (versionMismatch) {
      hasReachedBottom = false;
      scrollPercent = 0;
      if (accepted) {
        onAcceptedChange(false, declaration.version);
      }
    }
    if (!scrollBoxEl) return;
    evaluateScrollPosition();

    if (typeof ResizeObserver !== 'undefined') {
      const observer = new ResizeObserver(() => evaluateScrollPosition());
      observer.observe(scrollBoxEl);
      return () => observer.disconnect();
    }
  });

  function handleCheckboxChange(event: Event): void {
    if (!canAgree) return;
    const checked = (event.currentTarget as HTMLInputElement).checked;
    onAcceptedChange(checked, declaration.version);
  }
</script>

<div class="flex flex-col gap-3">
  {#if versionMismatch}
    <div class="flex items-start gap-2 rounded-xl border border-[#C4B5FD] bg-[#F5F3FF] px-3.5 py-2.5 text-xs font-semibold text-[#3B0764]">
      <Icon name="alert-triangle" size={15} class="mt-0.5 shrink-0 text-[#6D28D9]" />
      <span>
        The project declaration was updated to version <strong>{declaration.version}</strong>. Please scroll to the bottom and agree to the current version before submitting.
      </span>
    </div>
  {/if}

  <!-- Scrollable Declaration Container (Enables Agreement ONLY After Scrolling to End) -->
  <div class="overflow-hidden rounded-xl border border-[#C4B5FD] bg-white shadow-2xs">
    <div class="flex flex-wrap items-center justify-between gap-2 border-b border-white/15 bg-gradient-to-r from-[#1E1B4B] via-[#4C1D95] to-[#6D28D9] px-4 py-2.5 text-white">
      <div class="min-w-0">
        <p class="text-[11px] font-extrabold tracking-wide uppercase">
          MY WORK. MY CONTRIBUTION. MY RESPONSIBILITY.
        </p>
        <p class="text-[10px] font-bold tracking-wider text-[#DDD6FE] uppercase">
          PROJECT INTEGRITY &amp; AUTHENTICITY DECLARATION
        </p>
      </div>
      <div class="flex items-center gap-2">
        <span class="rounded-full bg-white/15 px-2.5 py-0.5 font-mono text-[10px] font-bold text-white">
          v{declaration.version}
        </span>
        <span class="rounded-full bg-white/15 px-2 py-0.5 text-[10px] font-bold tabular-nums text-[#EDE9FE]">
          {canAgree ? '100%' : `${scrollPercent}%`} read
        </span>
      </div>
    </div>

    <!-- Scroll Progress Bar -->
    <div class="h-1 w-full bg-[#EDE9FE]">
      <div
        class="h-full transition-all duration-150 {canAgree ? 'bg-[#5B3DF5]' : 'bg-[#8B5CF6]'}"
        style="width: {canAgree ? 100 : scrollPercent}%;"
      ></div>
    </div>

    <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
    <div
      bind:this={scrollBoxEl}
      onscroll={evaluateScrollPosition}
      tabindex="0"
      role="region"
      aria-label="Project integrity and authenticity declaration. Scroll to the bottom to enable agreement."
      class="h-60 overflow-y-auto bg-[#FAF9FF]/50 px-4 py-3.5 text-xs leading-relaxed text-[#1E1B4B] focus:ring-2 focus:ring-[#6D4AFF]/40 focus:outline-none focus:ring-inset sm:h-64"
    >
      <div class="flex flex-col gap-3.5">
        {#each parsedBlocks as block, bIdx (bIdx)}
          <div class="rounded-xl border border-[#E8EAF6] bg-white p-3">
            {#if block.heading}
              <h4 class="mb-1.5 text-[11px] font-extrabold tracking-wide text-[#4C1D95] uppercase">
                {block.heading}
              </h4>
            {/if}
            <div class="flex flex-col gap-1.5 text-xs leading-relaxed text-slate-700">
              {#each block.lines as line, lIdx (lIdx)}
                {#if line.startsWith('•')}
                  <p class="flex items-start gap-2">
                    <span class="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#7C3AED]"></span>
                    <span>{line.replace(/^•\s*/, '')}</span>
                  </p>
                {:else}
                  <p>{line}</p>
                {/if}
              {/each}
            </div>
          </div>
        {/each}
      </div>

      <div class="mt-4 border-t border-dashed border-[#C4B5FD] pt-2.5 text-center text-[11px] font-bold text-slate-500">
        — End of Project Integrity &amp; Authenticity Declaration (Version {declaration.version}) —
      </div>
    </div>

    <div class="flex flex-wrap items-center justify-between gap-2 border-t border-[#E8EAF6] bg-white px-4 py-2 text-[11px]">
      {#if canAgree}
        <span class="inline-flex items-center gap-1.5 font-bold text-[#5B3DF5]">
          <Icon name="check-circle" size={14} class="text-[#6D28D9]" />
          <span>Full declaration reviewed — you may now agree below.</span>
        </span>
      {:else}
        <span class="inline-flex items-center gap-1.5 font-semibold text-[#6D28D9]">
          <Icon name="info" size={14} class="text-[#7C3AED]" />
          <span>Scroll to the end of the declaration box to enable the agree button.</span>
        </span>
      {/if}
    </div>
  </div>

  <!-- Explicit Agreement Control (Disabled Until Scrolled to End) -->
  <div class="flex flex-wrap items-center justify-between gap-3">
    <label
      class="inline-flex flex-1 items-center gap-2.5 rounded-xl border px-3.5 py-2.5 text-xs font-bold transition {canAgree
        ? accepted
          ? 'cursor-pointer border-[#6D4AFF] bg-[#F5F3FF] text-[#1E1B4B]'
          : 'cursor-pointer border-[#C4B5FD] bg-white text-[#1E1B4B] hover:border-[#6D4AFF]'
        : 'cursor-not-allowed border-slate-200 bg-slate-50 text-slate-400'}"
    >
      <input
        type="checkbox"
        checked={accepted}
        disabled={!canAgree}
        onchange={handleCheckboxChange}
        class="h-4 w-4 accent-[#5B3DF5] disabled:cursor-not-allowed"
      />
      <span>I/We have read and agree to the Project Integrity &amp; Authenticity Declaration (v{declaration.version}).</span>
    </label>

    <button
      type="button"
      disabled={!canAgree}
      onclick={() => onAcceptedChange(!accepted, declaration.version)}
      class="inline-flex shrink-0 items-center gap-1.5 rounded-xl px-4 py-2.5 text-xs font-extrabold transition {canAgree
        ? accepted
          ? 'cursor-pointer bg-[#4C1D95] text-white hover:bg-[#3B0764]'
          : 'cursor-pointer bg-[#5B3DF5] text-white hover:bg-[#4F46E5]'
        : 'cursor-not-allowed bg-slate-200 text-slate-400'}"
    >
      <Icon name="check-circle" size={14} />
      <span>{accepted ? 'Agreed' : 'I Agree'}</span>
    </button>
  </div>

  {#if error}
    <p class="text-xs font-semibold text-rose-600" role="alert">{error}</p>
  {/if}
</div>
