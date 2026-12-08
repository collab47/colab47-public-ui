<script lang="ts">
  import { ApiError } from '$lib/api/client';
  import {
    membershipApi,
    type CreatePaymentOrderResponse,
    type ProjectPostingQuota,
    type VerifyPaymentResponse,
  } from '$lib/api/membership.api';
  import IndianPaymentCheckout from './IndianPaymentCheckout.svelte';
  import { Alert, Button, Icon } from '$ui';

  interface Props {
    projectFormat: 'quick' | 'advanced';
    quota: ProjectPostingQuota;
    onUnlocked: (result: VerifyPaymentResponse) => void;
    backHref?: string;
  }

  let { projectFormat, quota, onUnlocked, backHref = '/projects' }: Props = $props();

  let selectedTier = $state<'standard' | 'inclusive'>('standard');
  let inclusiveSelfDeclared = $state(false);
  let creatingOrder = $state(false);
  let activeOrder = $state<CreatePaymentOrderResponse | null>(null);
  let errorMessage = $state<string | null>(null);

  const isIndia = $derived((quota.countryCode ?? 'IN') === 'IN');
  const inclusiveAvailable = $derived(
    isIndia && Boolean(quota.inclusiveEnabled) && quota.inclusivePriceDisplay !== null && quota.inclusivePriceDisplay !== undefined,
  );
  const currencySymbol = $derived(quota.currencySymbol ?? (quota.currency === 'INR' ? '₹' : '$'));
  const formatName = $derived(projectFormat === 'quick' ? 'Quick Project' : 'Advanced Project');
  const packProjectCount = $derived(quota.packProjectCount ?? (projectFormat === 'quick' ? 4 : 2));
  const standardDisplay = $derived(quota.standardPriceDisplay ?? quota.pricePerProjectInr ?? 349);
  const inclusiveDisplay = $derived(quota.inclusivePriceDisplay ?? 249);
  const taxMode = $derived(quota.taxMode ?? (isIndia ? 'exclusive' : 'inclusive'));
  const taxLabel = $derived(quota.taxLabel ?? (isIndia ? 'GST (18%)' : 'Tax-inclusive'));

  const selectedSubtotalMinor = $derived(
    selectedTier === 'inclusive' && inclusiveAvailable
      ? (quota.inclusivePriceMinor ?? inclusiveDisplay * 100)
      : (quota.standardPriceMinor ?? standardDisplay * 100),
  );
  const selectedTaxMinor = $derived(
    selectedTier === 'inclusive' && inclusiveAvailable
      ? (quota.inclusiveTaxMinor ?? 0)
      : (quota.standardTaxMinor ?? 0),
  );
  const selectedTotalMinor = $derived(selectedSubtotalMinor + selectedTaxMinor);

  function formatMoney(minor: number): string {
    const val = minor / 100;
    return Number.isInteger(val) ? `${currencySymbol}${val}` : `${currencySymbol}${val.toFixed(2)}`;
  }

  async function startCheckout(): Promise<void> {
    errorMessage = null;
    if (selectedTier === 'inclusive' && !inclusiveSelfDeclared) {
      errorMessage =
        'Please confirm the good-faith inclusive pricing self-declaration below (no documentary proof is required).';
      return;
    }

    creatingOrder = true;
    try {
      activeOrder = await membershipApi.createProjectPostOrder({
        preferredMethod: 'upi',
        projectFormat,
        pricingTier: inclusiveAvailable ? selectedTier : 'standard',
        inclusiveSelfDeclared: selectedTier === 'inclusive' ? inclusiveSelfDeclared : false,
        countryCode: quota.countryCode,
      });
    } catch (err) {
      errorMessage =
        err instanceof ApiError ? err.message : 'Unable to start checkout. Please try again.';
    } finally {
      creatingOrder = false;
    }
  }
</script>

<div class="mx-auto flex w-full max-w-3xl flex-col gap-5 px-4 py-8 sm:px-6 lg:px-8">
  <div class="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-[0_14px_40px_rgba(15,23,42,0.08)]">
    <!-- Brand Header matching Project-pricing.jpeg -->
    <div class="bg-[#0F4C3A] px-6 py-5 text-white sm:px-8">
      <div class="flex flex-wrap items-center justify-between gap-3">
        <div>
          <span class="text-[11px] font-extrabold tracking-wider text-amber-300 uppercase">
            Annual Project Pack · {quota.countryName ?? 'India'}
          </span>
          <h1 class="mt-1 text-2xl font-extrabold tracking-tight">
            Unlock {packProjectCount} Additional {formatName}s
          </h1>
          <p class="mt-1 text-xs text-emerald-100">
            You have used your {quota.freeProjectLimit} free {formatName}s. Purchase a 1-year pack to continue publishing.
          </p>
        </div>
        <Button variant="outline" href={backHref}>
          <Icon name="arrow-left" size={15} />
          <span>Back</span>
        </Button>
      </div>
    </div>

    <div class="flex flex-col gap-5 p-6 sm:p-8">
      {#if errorMessage}
        <Alert tone="error" title="Checkout Notice">{errorMessage}</Alert>
      {/if}

      <!-- Pack Summary Card matching Project-pricing.jpeg -->
      <div class="overflow-hidden rounded-2xl border border-slate-200 bg-white">
        <div class="bg-[#0F4C3A] px-5 py-2.5 text-sm font-extrabold tracking-wide text-white uppercase">
          {formatName} — Annual Paid Pack
        </div>
        <div class="flex flex-col gap-4 p-5">
          <div class="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
            <span>
              {projectFormat === 'quick'
                ? 'For assignments, experiments, prototypes and smaller innovations.'
                : 'For substantial engineering, design and product-development projects.'}
            </span>
            <span class="rounded-full bg-emerald-50 px-2.5 py-0.5 font-bold text-emerald-800">
              {packProjectCount} additional {formatName}s · 1 year validity
            </span>
          </div>

          <div class="grid grid-cols-1 gap-3 {inclusiveAvailable ? 'sm:grid-cols-2' : ''}">
            {#if inclusiveAvailable}
              <button
                type="button"
                onclick={() => (selectedTier = 'inclusive')}
                class="flex cursor-pointer flex-col items-start gap-1 rounded-2xl border-2 p-4 text-left transition {selectedTier === 'inclusive'
                  ? 'border-[#0F4C3A] bg-emerald-50/80 ring-2 ring-[#0F4C3A]/15'
                  : 'border-emerald-200 bg-emerald-50/40 hover:border-[#0F4C3A]'}"
              >
                <div class="flex w-full items-center justify-between">
                  <strong class="text-3xl font-extrabold text-[#0F4C3A]">
                    {currencySymbol}{inclusiveDisplay}
                  </strong>
                  <span class="rounded-full bg-emerald-700 px-2.5 py-0.5 text-[10px] font-extrabold text-white">
                    ₹100 OFF
                  </span>
                </div>
                <span class="text-xs font-extrabold tracking-wide text-[#0F4C3A] uppercase">
                  Inclusive Pricing
                </span>
                <span class="text-[11px] text-slate-600">
                  For economically disadvantaged students, women students, and women innovators (good-faith self-declaration, no proof required).
                </span>
              </button>
            {/if}

            <button
              type="button"
              onclick={() => (selectedTier = 'standard')}
              class="flex cursor-pointer flex-col items-start gap-1 rounded-2xl border-2 p-4 text-left transition {selectedTier === 'standard' || !inclusiveAvailable
                ? 'border-orange-500 bg-orange-50/75 ring-2 ring-orange-500/15'
                : 'border-orange-200 bg-orange-50/35 hover:border-orange-400'}"
            >
              <strong class="text-3xl font-extrabold text-orange-600">
                {currencySymbol}{standardDisplay}
              </strong>
              <span class="text-xs font-extrabold tracking-wide text-orange-700 uppercase">
                Standard Pricing
              </span>
              <span class="text-[11px] text-slate-600">
                {packProjectCount} additional {formatName}s valid for 1 year.
                {taxMode === 'exclusive' ? ` Excludes ${taxLabel}.` : ` ${taxLabel}.`}
              </span>
            </button>
          </div>

          <div class="text-[11px] font-medium text-slate-600">
            {#if projectFormat === 'quick'}
              2 pictures (up to 5 MB each) + 1 video (up to 50 MB) per project · 4 additional Quick Projects per year.
            {:else}
              Six stages · fixed picture (up to 5 MB) &amp; video (up to 50 MB) slots · 2 additional Advanced Projects per year.
            {/if}
          </div>

          {#if inclusiveAvailable && selectedTier === 'inclusive'}
            <label class="flex cursor-pointer items-start gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50/70 p-3 text-xs font-semibold text-emerald-950">
              <input
                type="checkbox"
                bind:checked={inclusiveSelfDeclared}
                class="mt-0.5 h-4 w-4 accent-[#0F4C3A]"
              />
              <span>
                I confirm in good faith that I qualify for Collab47's Inclusive Pricing (economically disadvantaged student, woman student, or woman innovator). No documentary proof is required.
              </span>
            </label>
          {/if}

          <!-- Price & Automatic Tax Breakdown -->
          <div class="flex flex-col gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-xs">
            <div class="flex items-center justify-between text-slate-700">
              <span>{formatName} Annual Pack ({selectedTier === 'inclusive' && inclusiveAvailable ? 'Inclusive' : 'Standard'})</span>
              <strong class="tabular-nums">{formatMoney(selectedSubtotalMinor)}</strong>
            </div>
            {#if selectedTaxMinor > 0}
              <div class="flex items-center justify-between text-slate-600">
                <span>{taxLabel}</span>
                <span class="tabular-nums">{formatMoney(selectedTaxMinor)}</span>
              </div>
            {:else}
              <div class="flex items-center justify-between text-slate-500">
                <span>Tax</span>
                <span>{taxLabel}</span>
              </div>
            {/if}
            <div class="flex items-center justify-between border-t border-slate-200 pt-2 text-sm font-extrabold text-slate-900">
              <span>Total Payable</span>
              <span class="tabular-nums">{formatMoney(selectedTotalMinor)}</span>
            </div>
          </div>

          {#if !activeOrder}
            <div class="flex flex-wrap items-center justify-between gap-3 pt-1">
              <span class="text-[11px] text-slate-500">
                {isIndia
                  ? 'Supports UPI, Credit/Debit Card & NetBanking · All India prices are +18% GST.'
                  : 'International payments supported · Tax-inclusive pricing.'}
              </span>
              <Button variant="primary" size="lg" loading={creatingOrder} onclick={startCheckout}>
                <Icon name="shield-check" size={16} />
                <span>Pay {formatMoney(selectedTotalMinor)} &amp; Unlock Pack</span>
              </Button>
            </div>
          {/if}
        </div>
      </div>

      {#if activeOrder}
        <IndianPaymentCheckout
          order={activeOrder}
          onSuccess={onUnlocked}
          onCancel={() => (activeOrder = null)}
        />
      {/if}
    </div>
  </div>
</div>
