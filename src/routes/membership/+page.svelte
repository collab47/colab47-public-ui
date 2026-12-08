<script lang="ts">
  import { onMount } from 'svelte';
  import { goto } from '$app/navigation';
  import { ApiError, ensureFreshSession } from '$lib/api/client';
  import {
    membershipApi,
    type BillingSummaryResponse,
    type VerifyPaymentResponse,
  } from '$lib/api/membership.api';
  import ProjectPackPaywall from '$lib/components/membership/ProjectPackPaywall.svelte';
  import { authState, isAuthenticated, pushToast, t } from '$lib/stores';
  import { Alert, Badge, Button, Card, Icon, Spinner } from '$ui';

  let loading = $state(true);
  let billing = $state<BillingSummaryResponse | null>(null);
  let checkoutFormat = $state<'quick' | 'advanced' | null>(null);
  let errorMessage = $state<string | null>(null);

  const quickQuota = $derived(billing?.quickQuota ?? null);
  const advancedQuota = $derived(billing?.advancedQuota ?? billing?.quota ?? null);

  async function loadBilling(): Promise<void> {
    errorMessage = null;
    try {
      billing = await membershipApi.getBillingSummary();
    } catch (err) {
      errorMessage =
        err instanceof ApiError
          ? err.message
          : 'Unable to load usage summary and payment receipts.';
    }
  }

  onMount(async () => {
    const hasSession = await ensureFreshSession();
    if (!hasSession) {
      await goto('/login?next=/membership');
      return;
    }

    await loadBilling();
    loading = false;
  });

  async function handlePaymentSuccess(_result: VerifyPaymentResponse): Promise<void> {
    const unlockedLabel = checkoutFormat === 'quick' ? 'Quick Project' : 'Advanced Project';
    checkoutFormat = null;
    await loadBilling();
    pushToast({
      tone: 'success',
      title: `${unlockedLabel} Annual Pack Activated`,
      message: 'Your payment receipt has been recorded and your annual pack credits are ready.',
    });
  }
</script>

<svelte:head>
  <title>Usage, Packs &amp; Receipts · Collab47</title>
</svelte:head>

<main class="c47-container flex-1 py-10">
  {#if !$authState.isHydrated || loading}
    <div class="flex min-h-[55vh] items-center justify-center">
      <Spinner label="Loading usage summary &amp; receipts..." size="lg" />
    </div>
  {:else if $isAuthenticated}
    <div class="mx-auto flex max-w-4xl flex-col gap-6">
      <div class="flex flex-wrap items-center justify-between gap-4">
        <div>
          <Badge tone="saffron">Project Quotas &amp; Payment Receipts</Badge>
          <h1 class="mt-2 text-3xl font-extrabold tracking-tight text-[#1E1B4B]">
            {$t.membership.billingTitle}
          </h1>
          <p class="mt-1 text-sm font-medium text-slate-600">
            Track your free Quick &amp; Advanced project allowances, active annual packs, and receipts.
          </p>
        </div>
        <Button variant="outline" href="/dashboard">
          <Icon name="arrow-left" size={16} />
          <span>{$t.membership.backToDashboard}</span>
        </Button>
      </div>

      {#if errorMessage}
        <Alert tone="error" title="Billing Error">{errorMessage}</Alert>
      {/if}

      <!-- Dual Format Quota Overview (Prices shown ONLY when user clicks Unlock Annual Pack) -->
      <div class="grid grid-cols-1 gap-4 md:grid-cols-2">
        {#if quickQuota}
          <Card
            title="Quick Projects"
            subtitle="One-page completed work showcase (4 free per year, then 4 more for 1 year)."
          >
            <div class="flex flex-col gap-4">
              <div class="grid grid-cols-2 gap-3">
                <div class="rounded-xl border border-slate-200 bg-slate-50/70 p-3">
                  <span class="text-xs font-semibold text-slate-500">Free Used</span>
                  <strong class="mt-1 block text-xl font-extrabold text-slate-900">
                    {quickQuota.freeProjectsUsed} / {quickQuota.freeProjectLimit}
                  </strong>
                </div>
                <div class="rounded-xl border border-emerald-200 bg-emerald-50/60 p-3">
                  <span class="text-xs font-semibold text-emerald-700">Annual Pack Credits</span>
                  <strong class="mt-1 block text-xl font-extrabold text-emerald-800">
                    {quickQuota.availablePaidSlots}
                  </strong>
                </div>
              </div>
              <div class="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
                <Button variant="outline" size="sm" href="/projects/new?type=quick">
                  <Icon name="zap" size={14} />
                  <span>New Quick Project</span>
                </Button>
                <Button
                  variant="primary"
                  size="sm"
                  onclick={() => (checkoutFormat = 'quick')}
                >
                  <Icon name="shield-check" size={14} />
                  <span>Unlock Annual Pack</span>
                </Button>
              </div>
            </div>
          </Card>
        {/if}

        {#if advancedQuota}
          <Card
            title="Advanced Projects"
            subtitle="Full 8-step product development portfolio (2 free, then 2 more for 1 year)."
          >
            <div class="flex flex-col gap-4">
              <div class="grid grid-cols-2 gap-3">
                <div class="rounded-xl border border-slate-200 bg-slate-50/70 p-3">
                  <span class="text-xs font-semibold text-slate-500">Free Used</span>
                  <strong class="mt-1 block text-xl font-extrabold text-slate-900">
                    {advancedQuota.freeProjectsUsed} / {advancedQuota.freeProjectLimit}
                  </strong>
                </div>
                <div class="rounded-xl border border-[#DDD6FE] bg-[#F5F3FF] p-3">
                  <span class="text-xs font-semibold text-[#6D28D9]">Annual Pack Credits</span>
                  <strong class="mt-1 block text-xl font-extrabold text-[#4C1D95]">
                    {advancedQuota.availablePaidSlots}
                  </strong>
                </div>
              </div>
              <div class="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
                <Button variant="outline" size="sm" href="/projects/new?type=advanced">
                  <Icon name="rocket" size={14} />
                  <span>New Advanced Project</span>
                </Button>
                <Button
                  variant="primary"
                  size="sm"
                  onclick={() => (checkoutFormat = 'advanced')}
                >
                  <Icon name="shield-check" size={14} />
                  <span>Unlock Annual Pack</span>
                </Button>
              </div>
            </div>
          </Card>
        {/if}
      </div>

      <!-- On-Demand Paywall (Only revealed when user chooses to purchase) -->
      {#if checkoutFormat === 'quick' && quickQuota}
        <div class="flex flex-col gap-2">
          <div class="flex justify-end">
            <button
              type="button"
              onclick={() => (checkoutFormat = null)}
              class="cursor-pointer text-xs font-bold text-slate-500 hover:text-slate-800"
            >
              Close checkout
            </button>
          </div>
          <ProjectPackPaywall
            projectFormat="quick"
            quota={quickQuota}
            onUnlocked={handlePaymentSuccess}
            backHref="/membership"
          />
        </div>
      {:else if checkoutFormat === 'advanced' && advancedQuota}
        <div class="flex flex-col gap-2">
          <div class="flex justify-end">
            <button
              type="button"
              onclick={() => (checkoutFormat = null)}
              class="cursor-pointer text-xs font-bold text-slate-500 hover:text-slate-800"
            >
              Close checkout
            </button>
          </div>
          <ProjectPackPaywall
            projectFormat="advanced"
            quota={advancedQuota}
            onUnlocked={handlePaymentSuccess}
            backHref="/membership"
          />
        </div>
      {/if}

      <!-- Payment Receipts History -->
      <Card
        title={$t.membership.paymentHistoryTitle}
        subtitle={$t.membership.paymentHistorySubtitle}
      >
        {#if !billing?.recentPayments || billing.recentPayments.length === 0}
          <p class="text-sm text-slate-500">{$t.membership.noPaymentsYet}</p>
        {:else}
          <div class="flex flex-col gap-3">
            {#each billing.recentPayments as tx (tx.id)}
              <div
                class="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm"
              >
                <div class="flex flex-col gap-0.5">
                  <div class="flex flex-wrap items-center gap-2">
                    <strong class="text-slate-900">{tx.receiptNumber}</strong>
                    <Badge tone={tx.status === 'captured' ? 'moss' : tx.status === 'failed' ? 'ember' : 'saffron'}>
                      {tx.status}
                    </Badge>
                    {#if tx.projectFormat}
                      <Badge tone="neutral">
                        {tx.projectFormat === 'quick' ? 'Quick Pack' : 'Advanced Pack'}
                      </Badge>
                    {/if}
                    {#if tx.pricingTier === 'inclusive'}
                      <Badge tone="moss">Inclusive</Badge>
                    {/if}
                    {#if tx.paymentMethod}
                      <Badge tone="neutral">{tx.paymentMethod.replace('_', ' ').toUpperCase()}</Badge>
                    {/if}
                  </div>
                  <span class="text-xs text-slate-500">
                    Order: {tx.gatewayOrderId} · {new Date(tx.createdAt).toLocaleString('en-IN')}
                  </span>
                </div>
                <strong class="text-base font-extrabold text-[#1E1B4B]">
                  {tx.currency === 'INR' ? '₹' : `${tx.currency} `}{tx.amountInr}
                </strong>
              </div>
            {/each}
          </div>
        {/if}
      </Card>
    </div>
  {/if}
</main>
