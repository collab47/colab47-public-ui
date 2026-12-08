<script lang="ts">
  import { goto } from '$app/navigation';
  import { page } from '$app/stores';
  import { onMount } from 'svelte';
  import { ApiError, ensureFreshSession } from '$lib/api/client';
  import type { ProjectPostingQuota, VerifyPaymentResponse } from '$lib/api/membership.api';
  import { projectsApi, type ProjectFormat } from '$lib/api/projects.api';
  import ProjectPackPaywall from '$lib/components/membership/ProjectPackPaywall.svelte';
  import ProjectEditorForm from '$lib/components/projects/ProjectEditorForm.svelte';
  import QuickProjectForm from '$lib/components/projects/QuickProjectForm.svelte';
  import { authState, pushToast, t } from '$lib/stores';
  import { Alert, Icon, Spinner } from '$ui';

  let ready = $state(false);
  let selectedFormat = $state<ProjectFormat>('advanced');
  let loadingQuota = $state(true);
  let quota = $state<ProjectPostingQuota | null>(null);
  let quotaError = $state<string | null>(null);

  function resolveInitialFormat(): ProjectFormat {
    const param = ($page.url.searchParams.get('type') ?? '').toLowerCase();
    return param === 'quick' ? 'quick' : 'advanced';
  }

  async function refreshQuota(format: ProjectFormat = selectedFormat): Promise<void> {
    loadingQuota = true;
    quotaError = null;
    try {
      quota = await projectsApi.getPostingQuota(format);
    } catch (err) {
      quotaError =
        err instanceof ApiError
          ? err.message
          : 'Unable to check your project posting eligibility. Please try again.';
    } finally {
      loadingQuota = false;
    }
  }

  async function switchFormat(nextFormat: ProjectFormat): Promise<void> {
    if (nextFormat === selectedFormat) return;
    selectedFormat = nextFormat;
    if (typeof window !== 'undefined') {
      const nextUrl = new URL(window.location.href);
      nextUrl.searchParams.set('type', nextFormat);
      window.history.replaceState({}, '', nextUrl.toString());
    }
    await refreshQuota(nextFormat);
  }

  onMount(async () => {
    const ok = await ensureFreshSession();
    if (!ok || !authState.get().accessToken) {
      const nextTarget = encodeURIComponent($page.url.pathname + $page.url.search);
      await goto(`/login?next=${nextTarget}`);
      return;
    }
    selectedFormat = resolveInitialFormat();
    ready = true;
    await refreshQuota(selectedFormat);
  });

  async function handlePaymentSuccess(result: VerifyPaymentResponse): Promise<void> {
    if (result.quota && result.quota.projectFormat === selectedFormat) {
      quota = result.quota;
    } else {
      await refreshQuota(selectedFormat);
    }
    pushToast({
      tone: 'success',
      title: 'Annual Pack Unlocked!',
      message: `Your payment is verified. You can now publish your ${selectedFormat === 'quick' ? 'Quick' : 'Advanced'} Project.`,
    });
  }
</script>

<svelte:head>
  <title>{selectedFormat === 'quick' ? 'Quick Project' : $t.forms.createNewProject} · Collab47</title>
</svelte:head>

{#if !ready}
  <div class="flex min-h-[60vh] flex-col items-center justify-center gap-3">
    <Spinner size="lg" />
    <p class="text-sm font-medium text-slate-600">Checking your workspace session...</p>
  </div>
{:else}
  <!-- Format Selector Banner (Quick Project vs Advanced Project) -->
  <div class="mx-auto max-w-5xl px-4 pt-5 sm:px-6 lg:px-8">
    <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
      <button
        type="button"
        onclick={() => void switchFormat('quick')}
        class="flex cursor-pointer items-start gap-3.5 rounded-2xl border p-4 text-left transition {selectedFormat === 'quick'
          ? 'border-[#6D28D9] bg-[#F5F3FF] ring-2 ring-[#7C3AED]/20'
          : 'border-slate-200 bg-white hover:border-[#C4B5FD] hover:bg-[#FAF9FF]'}"
      >
        <span
          class="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl {selectedFormat === 'quick'
            ? 'bg-[#6D28D9] text-white'
            : 'bg-slate-100 text-slate-600'}"
        >
          <Icon name="zap" size={18} />
        </span>
        <div class="min-w-0 flex-1">
          <div class="flex flex-wrap items-center gap-2">
            <strong class="text-sm font-extrabold text-slate-900">Quick Project</strong>
            <span class="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800">
              4 Free · 1-Page Form
            </span>
          </div>
          <p class="mt-1 text-xs leading-relaxed text-slate-600">
            Fast showcase for already completed work — title, team, problem, solution, and evidence (2 pictures + 1 video).
          </p>
        </div>
      </button>

      <button
        type="button"
        onclick={() => void switchFormat('advanced')}
        class="flex cursor-pointer items-start gap-3.5 rounded-2xl border p-4 text-left transition {selectedFormat === 'advanced'
          ? 'border-[#6D28D9] bg-[#F5F3FF] ring-2 ring-[#7C3AED]/20'
          : 'border-slate-200 bg-white hover:border-[#C4B5FD] hover:bg-[#FAF9FF]'}"
      >
        <span
          class="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl {selectedFormat === 'advanced'
            ? 'bg-[#6D28D9] text-white'
            : 'bg-slate-100 text-slate-600'}"
        >
          <Icon name="rocket" size={18} />
        </span>
        <div class="min-w-0 flex-1">
          <div class="flex flex-wrap items-center gap-2">
            <strong class="text-sm font-extrabold text-slate-900">Advanced Project</strong>
            <span class="rounded-full bg-[#EDE9FE] px-2 py-0.5 text-[10px] font-bold text-[#6D28D9]">
              2 Free · 8-Step Engineering
            </span>
          </div>
          <p class="mt-1 text-xs leading-relaxed text-slate-600">
            Full product development portfolio — need, design, manufacturing, testing, prototype showcase, IP &amp; TRL 1–9.
          </p>
        </div>
      </button>
    </div>
  </div>

  {#if loadingQuota}
    <div class="flex min-h-[40vh] flex-col items-center justify-center gap-3">
      <Spinner size="lg" />
      <p class="text-sm font-medium text-slate-600">
        Checking your {selectedFormat === 'quick' ? 'Quick' : 'Advanced'} Project eligibility...
      </p>
    </div>
  {:else if quota && quota.requiresPaymentForNextProject}
    <div class="mx-auto max-w-4xl px-4 py-6 sm:px-6 lg:px-8">
      <ProjectPackPaywall
        projectFormat={selectedFormat}
        {quota}
        onUnlocked={handlePaymentSuccess}
        backHref="/projects"
      />
    </div>
  {:else}
    {#if quotaError}
      <div class="mx-auto max-w-5xl px-4 pt-5 sm:px-6 lg:px-8">
        <Alert tone="warning" title="Eligibility notice">
          {quotaError}
        </Alert>
      </div>
    {:else if quota}
      <!-- Clean Quota Indicator ONLY (No premature pricing displayed before paywall) -->
      <div class="mx-auto max-w-5xl px-4 pt-4 sm:px-6 lg:px-8">
        <div
          class="flex flex-wrap items-center justify-between gap-2 rounded-2xl border px-4 py-2.5 text-xs font-semibold {quota.freeProjectsRemaining > 0
            ? 'border-[#DDD6FE] bg-[#F5F3FF] text-[#2E1065]'
            : 'border-emerald-200 bg-emerald-50/70 text-emerald-800'}"
        >
          <div class="flex items-center gap-2">
            <Icon
              name={quota.freeProjectsRemaining > 0 ? 'sparkles' : 'check-circle'}
              size={15}
              class={quota.freeProjectsRemaining > 0 ? 'text-[#7C3AED]' : 'text-emerald-600'}
            />
            {#if quota.freeProjectsRemaining > 0}
              <span>
                {selectedFormat === 'quick' ? 'Quick Project' : 'Advanced Project'}
                {quota.freeProjectsUsed + 1} of {quota.freeProjectLimit} Free ·
                {quota.freeProjectsRemaining} free {quota.freeProjectsRemaining === 1 ? 'slot' : 'slots'} remaining.
              </span>
            {:else}
              <span>
                Annual Pack Credit Active ({quota.availablePaidSlots} {selectedFormat === 'quick' ? 'Quick' : 'Advanced'} project {quota.availablePaidSlots === 1 ? 'credit' : 'credits'} remaining).
              </span>
            {/if}
          </div>
          <a
            href="/membership"
            class="font-bold underline-offset-2 hover:underline {quota.freeProjectsRemaining > 0
              ? 'text-[#6D4AFF]'
              : 'text-emerald-700'}"
          >
            Usage &amp; Receipts
          </a>
        </div>
      </div>
    {/if}

    {#if selectedFormat === 'quick'}
      <QuickProjectForm mode="create" />
    {:else}
      <ProjectEditorForm mode="create" />
    {/if}
  {/if}
{/if}
