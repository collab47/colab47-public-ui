<script lang="ts">
  import { ApiError } from '$lib/api/client';
  import {
    projectsApi,
    type ApiProjectVerification,
    type ProjectVerificationStatus,
    type SupervisorCandidate,
    type SupervisorType,
  } from '$lib/api/projects.api';
  import { pushToast } from '$lib/stores';
  import { Avatar, Icon, Spinner } from '$ui';

  interface Props {
    projectId: string;
    verificationStatus?: ProjectVerificationStatus;
    verifiedByName?: string | null;
    verifiedByHandle?: string | null;
    verifiedSupervisorType?: SupervisorType | null;
    verifiedAt?: string | null;
    verifications?: ApiProjectVerification[];
    onRequested?: (verification: ApiProjectVerification) => void;
  }

  let {
    projectId,
    verificationStatus = 'unverified',
    verifiedByName = null,
    verifiedByHandle = null,
    verifiedSupervisorType = null,
    verifiedAt = null,
    verifications = [],
    onRequested,
  }: Props = $props();

  let supervisorType = $state<SupervisorType>('academic');
  let searchQuery = $state('');
  let candidates = $state<SupervisorCandidate[]>([]);
  let searching = $state(false);
  let selectedSupervisor = $state<SupervisorCandidate | null>(null);
  let supervisorEmail = $state('');
  let requestNote = $state('');
  let submitting = $state(false);
  let errorMessage = $state<string | null>(null);

  let searchTimeout: ReturnType<typeof setTimeout> | null = null;

  function handleSearchInput(val: string): void {
    searchQuery = val;
    selectedSupervisor = null;
    if (searchTimeout) clearTimeout(searchTimeout);
    if (val.trim().length < 2) {
      candidates = [];
      return;
    }
    searchTimeout = setTimeout(() => {
      void runSearch(val.trim());
    }, 260);
  }

  async function runSearch(q: string): Promise<void> {
    searching = true;
    try {
      candidates = await projectsApi.searchSupervisors(q);
    } catch {
      candidates = [];
    } finally {
      searching = false;
    }
  }

  async function handleSendRequest(): Promise<void> {
    errorMessage = null;
    if (!selectedSupervisor && !supervisorEmail.trim()) {
      errorMessage =
        'Select a Collab47 supervisor from the search list or enter their registered Collab47 email.';
      return;
    }

    submitting = true;
    try {
      const created = await projectsApi.requestSupervisorVerification(projectId, {
        supervisorUserId: selectedSupervisor?.id,
        supervisorEmail: !selectedSupervisor ? supervisorEmail.trim() : undefined,
        supervisorType,
        requestNote: requestNote.trim() || undefined,
      });
      pushToast({
        tone: 'success',
        title: 'Verification request sent!',
        message: `Sent to ${created.supervisorName} (${created.supervisorType} supervisor).`,
      });
      selectedSupervisor = null;
      searchQuery = '';
      supervisorEmail = '';
      requestNote = '';
      candidates = [];
      onRequested?.(created);
    } catch (err) {
      errorMessage =
        err instanceof ApiError
          ? err.message
          : 'Unable to send verification request. Make sure the supervisor has a Collab47 account.';
    } finally {
      submitting = false;
    }
  }
</script>

<div class="flex flex-col gap-4 rounded-2xl border border-[#C4B5FD] bg-white p-5 sm:p-6">
  <div class="flex flex-wrap items-start justify-between gap-3">
    <div class="flex items-start gap-3">
      <span class="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
        <Icon name="shield-check" size={22} />
      </span>
      <div>
        <div class="flex flex-wrap items-center gap-2">
          <h3 class="text-base font-extrabold text-[#1E1B4B]">Supervisor Verification</h3>
          <span class="rounded-full border border-[#A78BFA] bg-[#F5F3FF] px-2.5 py-0.5 text-[10px] font-bold text-[#5B3DF5]">
            Optional · Not Required to Upload
          </span>
        </div>
        <p class="mt-0.5 text-xs text-slate-600">
          Send this portfolio to an academic or industry supervisor on Collab47 to earn a
          <strong>Verified</strong> badge trusted by investors and industry partners.
        </p>
      </div>
    </div>

    {#if verificationStatus === 'verified'}
      <span class="inline-flex items-center gap-1.5 rounded-full border border-emerald-300 bg-emerald-50 px-3 py-1 text-xs font-extrabold text-emerald-800">
        <Icon name="check-circle" size={14} class="text-emerald-600" />
        <span>Verified Portfolio</span>
      </span>
    {:else if verificationStatus === 'pending'}
      <span class="inline-flex items-center gap-1.5 rounded-full border border-amber-300 bg-amber-50 px-3 py-1 text-xs font-extrabold text-amber-800">
        <Icon name="clock" size={14} class="text-amber-600" />
        <span>Verification Pending</span>
      </span>
    {/if}
  </div>

  {#if verificationStatus === 'verified' && verifiedByName}
    <div class="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50/70 px-4 py-3 text-xs text-emerald-950">
      <div class="flex items-center gap-2">
        <Icon name="check-circle" size={16} class="shrink-0 text-emerald-600" />
        <span>
          Verified by <strong>{verifiedByName}</strong>
          {#if verifiedByHandle}(@{verifiedByHandle}){/if}
          {#if verifiedSupervisorType} · {verifiedSupervisorType === 'academic' ? 'Academic' : 'Industry'} Supervisor{/if}
        </span>
      </div>
      {#if verifiedAt}
        <span class="text-[11px] font-semibold text-emerald-700">
          {new Date(verifiedAt).toLocaleDateString('en-IN', { year: 'numeric', month: 'short', day: 'numeric' })}
        </span>
      {/if}
    </div>
  {/if}

  {#if verifications.length > 0}
    <div class="flex flex-col gap-2">
      <span class="text-[11px] font-bold text-slate-500 uppercase">Verification History</span>
      {#each verifications as v (v.id)}
        <div class="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#ECEAF9] bg-[#FAF9FF] px-3.5 py-2.5 text-xs">
          <div class="min-w-0">
            <strong class="text-[#1E1B4B]">{v.supervisorName}</strong>
            <span class="text-slate-500">
              (@{v.supervisorHandle} · {v.supervisorType === 'academic' ? 'Academic' : 'Industry'})
            </span>
            {#if v.reviewerRemarks}
              <p class="mt-0.5 text-[11px] text-slate-600">Remarks: {v.reviewerRemarks}</p>
            {/if}
          </div>
          <span
            class="rounded-full px-2.5 py-0.5 text-[10px] font-extrabold capitalize {v.status === 'verified'
              ? 'bg-emerald-100 text-emerald-800'
              : v.status === 'rejected'
                ? 'bg-rose-100 text-rose-700'
                : 'bg-amber-100 text-amber-800'}"
          >
            {v.status}
          </span>
        </div>
      {/each}
    </div>
  {/if}

  {#if errorMessage}
    <p class="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs font-semibold text-rose-700" role="alert">
      {errorMessage}
    </p>
  {/if}

  <div class="flex flex-col gap-3 rounded-xl border border-[#E8EAF6] bg-[#FAF9FF]/70 p-4">
    <!-- Supervisor Type Toggle -->
    <div class="flex flex-col gap-1.5">
      <span class="text-xs font-extrabold text-[#1E1B4B]">Supervisor Type</span>
      <div class="flex flex-wrap gap-2">
        <button
          type="button"
          onclick={() => (supervisorType = 'academic')}
          class="cursor-pointer rounded-full border px-4 py-1.5 text-xs font-bold transition {supervisorType === 'academic'
            ? 'border-[#5B3DF5] bg-[#EDE9FE] text-[#4C1D95]'
            : 'border-slate-200 bg-white text-slate-600 hover:border-[#C4B5FD]'}"
        >
          Academic Supervisor (Faculty / Guide)
        </button>
        <button
          type="button"
          onclick={() => (supervisorType = 'industry')}
          class="cursor-pointer rounded-full border px-4 py-1.5 text-xs font-bold transition {supervisorType === 'industry'
            ? 'border-[#5B3DF5] bg-[#EDE9FE] text-[#4C1D95]'
            : 'border-slate-200 bg-white text-slate-600 hover:border-[#C4B5FD]'}"
        >
          Industry Supervisor / Mentor
        </button>
      </div>
    </div>

    <!-- Search Registered Collab47 Supervisor -->
    <div class="flex flex-col gap-1.5">
      <label for="sup-search" class="text-xs font-extrabold text-[#1E1B4B]">
        Find Supervisor on Collab47
      </label>
      <p class="text-[11px] text-slate-500">
        Your supervisor must have an active Collab47 account to verify your portfolio.
      </p>
      <div class="relative">
        <input
          id="sup-search"
          type="text"
          value={searchQuery}
          oninput={(e) => handleSearchInput(e.currentTarget.value)}
          placeholder="Search supervisor by name, @handle, or institution..."
          class="w-full rounded-xl border border-[#C4B5FD] bg-white px-3.5 py-2 text-xs font-medium text-[#1E1B4B] placeholder:text-slate-400 focus:border-[#6D4AFF] focus:outline-none"
        />
        {#if searching}
          <span class="absolute top-1/2 right-3 -translate-y-1/2">
            <Spinner size="sm" />
          </span>
        {/if}
      </div>

      {#if selectedSupervisor}
        <div class="flex items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs">
          <div class="flex items-center gap-2">
            <Avatar name={selectedSupervisor.name} src={selectedSupervisor.avatarUrl} size="xs" />
            <div>
              <strong class="text-emerald-950">{selectedSupervisor.name}</strong>
              <span class="text-emerald-700">
                (@{selectedSupervisor.handle} · {selectedSupervisor.accountType})
              </span>
            </div>
          </div>
          <button
            type="button"
            onclick={() => (selectedSupervisor = null)}
            class="cursor-pointer text-[11px] font-bold text-rose-600 hover:underline"
          >
            Change
          </button>
        </div>
      {:else if candidates.length > 0}
        <div class="max-h-44 overflow-y-auto rounded-xl border border-[#C4B5FD] bg-white p-1.5 shadow-sm">
          {#each candidates as c (c.id)}
            <button
              type="button"
              onclick={() => {
                selectedSupervisor = c;
                searchQuery = c.name;
                candidates = [];
              }}
              class="flex w-full cursor-pointer items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-xs transition hover:bg-[#F5F3FF]"
            >
              <Avatar name={c.name} src={c.avatarUrl} size="xs" />
              <div class="min-w-0 flex-1">
                <strong class="block truncate text-[#1E1B4B]">{c.name}</strong>
                <span class="block truncate text-[11px] text-slate-500">
                  @{c.handle} · {c.accountType}{c.college ? ` · ${c.college}` : ''}
                </span>
              </div>
            </button>
          {/each}
        </div>
      {/if}
    </div>

    {#if !selectedSupervisor}
      <div class="flex flex-col gap-1">
        <label for="sup-email" class="text-xs font-extrabold text-[#1E1B4B]">
          Or Enter Supervisor's Registered Collab47 Email
        </label>
        <input
          id="sup-email"
          type="email"
          bind:value={supervisorEmail}
          placeholder="supervisor@institution.edu"
          class="w-full rounded-xl border border-[#C4B5FD] bg-white px-3.5 py-2 text-xs font-medium text-[#1E1B4B] placeholder:text-slate-400 focus:border-[#6D4AFF] focus:outline-none"
        />
      </div>
    {/if}

    <div class="flex flex-col gap-1">
      <div class="flex items-center justify-between">
        <label for="sup-note" class="text-xs font-extrabold text-[#1E1B4B]">
          Note for Supervisor (Optional)
        </label>
        <span class="rounded bg-[#EDE9FE] px-1.5 py-0.5 text-[10px] font-bold tabular-nums text-[#4C1D95]">
          {requestNote.length}/300
        </span>
      </div>
      <textarea
        id="sup-note"
        rows={2}
        maxlength={300}
        bind:value={requestNote}
        placeholder="e.g., Course capstone project completed in Lab 3 under your supervision..."
        class="w-full rounded-xl border border-[#C4B5FD] bg-white px-3.5 py-2 text-xs font-medium text-[#1E1B4B] placeholder:text-slate-400 focus:border-[#6D4AFF] focus:outline-none"
      ></textarea>
    </div>

    <div class="flex justify-end">
      <button
        type="button"
        disabled={submitting}
        onclick={() => void handleSendRequest()}
        class="inline-flex cursor-pointer items-center gap-2 rounded-full bg-gradient-to-r from-emerald-600 to-teal-600 px-5 py-2 text-xs font-extrabold text-white shadow-xs transition hover:brightness-105 disabled:opacity-60"
      >
        <Icon name="shield-check" size={14} />
        <span>{submitting ? 'Sending...' : 'Send for Verification'}</span>
      </button>
    </div>
  </div>
</div>
