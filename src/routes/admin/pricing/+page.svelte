<script lang="ts">
  import { goto } from '$app/navigation';
  import { onMount } from 'svelte';
  import { ApiError, ensureFreshSession } from '$lib/api/client';
  import {
    membershipApi,
    type CountryPricingConfig,
    type SuggestCountryPricingResponse,
  } from '$lib/api/membership.api';
  import { authState, profileState, pushToast } from '$lib/stores';
  import { Alert, Badge, Button, Card, Icon, Spinner } from '$ui';

  const activeUser = $derived($profileState.profile ?? $authState.user);
  const isSuperAdmin = $derived(
    ['super_admin', 'admin'].includes(activeUser?.primaryRole ?? '') ||
      (activeUser?.roles ?? []).some((r) => ['super_admin', 'admin'].includes(r.roleCode)),
  );

  let loading = $state(true);
  let configs = $state<CountryPricingConfig[]>([]);
  let errorMessage = $state<string | null>(null);
  let saving = $state(false);
  let suggesting = $state(false);
  let lastSuggestion = $state<SuggestCountryPricingResponse | null>(null);

  // Editable form state aligned with CountryPricingConfig DTO
  let countryCode = $state('IN');
  let countryName = $state('India');
  let projectFormat = $state<'quick' | 'advanced'>('advanced');
  let currency = $state('INR');
  let currencySymbol = $state('₹');
  let incomeTier = $state<'low' | 'lower_middle' | 'upper_middle' | 'high'>('lower_middle');
  let freeLimit = $state(2);
  let packProjectCount = $state(2);
  let packValidityDays = $state(365);
  let standardPriceDisplay = $state(349);
  let inclusiveEnabled = $state(true);
  let inclusivePriceDisplay = $state<number>(249);
  let taxMode = $state<'exclusive' | 'inclusive' | 'none'>('exclusive');
  let taxRatePercent = $state(18);
  let taxLabel = $state('GST (18%)');
  let pppMultiplier = $state(1.0);
  let exchangeRateToInr = $state(1.0);
  let isLaunchEnabled = $state(true);
  let notes = $state('');

  const isIndiaRow = $derived(countryCode.trim().toUpperCase() === 'IN');

  async function loadConfigs(): Promise<void> {
    errorMessage = null;
    try {
      configs = await membershipApi.listAdminCountryPricing();
    } catch (err) {
      errorMessage =
        err instanceof ApiError
          ? err.message
          : 'Unable to load country pricing settings. Super Admin access is required.';
    }
  }

  onMount(async () => {
    const ok = await ensureFreshSession();
    if (!ok || !authState.get().accessToken) {
      await goto('/login?next=/admin/pricing');
      return;
    }
    await loadConfigs();
    loading = false;
  });

  function selectConfigForEdit(cfg: CountryPricingConfig): void {
    countryCode = cfg.countryCode;
    countryName = cfg.countryName;
    projectFormat = cfg.projectFormat;
    currency = cfg.currency;
    currencySymbol = cfg.currencySymbol;
    freeLimit = cfg.freeLimit;
    packProjectCount = cfg.packProjectCount;
    packValidityDays = cfg.packValidityDays;
    standardPriceDisplay = cfg.standardPriceDisplay;
    inclusiveEnabled = cfg.countryCode === 'IN' && cfg.inclusiveEnabled;
    inclusivePriceDisplay = cfg.inclusivePriceDisplay ?? 249;
    taxMode = cfg.taxMode;
    taxRatePercent = Number((cfg.taxRateBps / 100).toFixed(2));
    taxLabel = cfg.taxLabel;
    pppMultiplier = cfg.pppMultiplier;
    exchangeRateToInr = cfg.exchangeRateToInr;
    incomeTier = cfg.pppMultiplier >= 3 ? 'high' : cfg.pppMultiplier >= 2 ? 'upper_middle' : 'lower_middle';
    isLaunchEnabled = cfg.isLaunchEnabled;
    notes = cfg.notes ?? '';
    lastSuggestion = null;
  }

  async function handleSuggestPrice(): Promise<void> {
    errorMessage = null;
    suggesting = true;
    try {
      const suggestion = await membershipApi.suggestAdminCountryPricing({
        countryCode: countryCode.trim().toUpperCase(),
        currency: currency.trim().toUpperCase(),
        incomeTier,
      });
      lastSuggestion = suggestion;
      standardPriceDisplay = suggestion.suggestedStandardPriceDisplay;
      pppMultiplier = suggestion.pppMultiplier;
      exchangeRateToInr = suggestion.exchangeRateToInr;
      if (!isIndiaRow) {
        inclusiveEnabled = false;
        taxMode = suggestion.taxMode;
        taxRatePercent = Number((suggestion.taxRateBps / 100).toFixed(2));
        taxLabel = suggestion.taxLabel;
      }
      pushToast({
        tone: 'info',
        title: 'Suggested price calculated',
        message: suggestion.rationale,
      });
    } catch (err) {
      errorMessage =
        err instanceof ApiError ? err.message : 'Unable to fetch exchange-rate suggestion.';
    } finally {
      suggesting = false;
    }
  }

  async function handleSaveConfig(event: SubmitEvent): Promise<void> {
    event.preventDefault();
    errorMessage = null;
    saving = true;
    try {
      const code = countryCode.trim().toUpperCase();
      const isIN = code === 'IN';
      await membershipApi.upsertAdminCountryPricing({
        countryCode: code,
        countryName: countryName.trim() || code,
        projectFormat,
        currency: currency.trim().toUpperCase() || 'USD',
        currencySymbol: currencySymbol.trim() || '$',
        freeLimit: Number(freeLimit),
        packProjectCount: Number(packProjectCount),
        packValidityDays: Number(packValidityDays),
        standardPriceMinor: Math.round(Number(standardPriceDisplay) * 100),
        inclusiveEnabled: isIN ? Boolean(inclusiveEnabled) : false,
        inclusivePriceMinor: isIN && inclusiveEnabled ? Math.round(Number(inclusivePriceDisplay) * 100) : null,
        taxMode,
        taxRateBps: Math.round(Number(taxRatePercent) * 100),
        taxLabel: taxLabel.trim() || (isIN ? 'GST (18%)' : 'Tax-inclusive'),
        pppMultiplier: Number(pppMultiplier),
        exchangeRateToInr: Number(exchangeRateToInr),
        isLaunchEnabled: Boolean(isLaunchEnabled),
        notes: notes.trim() || null,
      });
      await loadConfigs();
      pushToast({
        tone: 'success',
        title: 'Pricing updated',
        message: `Saved ${code} (${projectFormat}) pricing configuration.`,
      });
    } catch (err) {
      errorMessage =
        err instanceof ApiError ? err.message : 'Unable to save country pricing configuration.';
    } finally {
      saving = false;
    }
  }
</script>

<svelte:head>
  <title>Super Admin Country Pricing · Collab47</title>
</svelte:head>

<div class="mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 py-8 sm:px-6 lg:px-8">
  <div class="flex flex-wrap items-center justify-between gap-3">
    <div>
      <Badge tone="saffron">Super Admin Panel</Badge>
      <h1 class="mt-2 text-2xl font-extrabold tracking-tight text-[#1E1B4B] sm:text-3xl">
        Configurable Country &amp; Annual Pack Pricing
      </h1>
      <p class="mt-1 text-xs text-slate-600">
        India launches first with ₹349 standard / ₹249 inclusive (+18% GST). Inclusive pricing is enforced for India only; other markets use one standard tax-inclusive price until foreign invoice taxation is automated.
      </p>
    </div>
    <Button variant="outline" href="/dashboard">
      <Icon name="arrow-left" size={15} />
      <span>Back to Dashboard</span>
    </Button>
  </div>

  {#if loading}
    <div class="flex min-h-[40vh] items-center justify-center">
      <Spinner size="lg" label="Loading pricing configurations..." />
    </div>
  {:else if !isSuperAdmin}
    <Alert tone="error" title="Restricted Access">
      Only Super Admin accounts can view or edit country pricing configurations.
    </Alert>
  {:else}
    {#if errorMessage}
      <Alert tone="error" title="Pricing Admin Error">{errorMessage}</Alert>
    {/if}

    <div class="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
      <!-- Existing Country Pricing Table -->
      <Card
        title="Active Country Pricing Rules ({configs.length})"
        subtitle="Click any row to edit its allowances, price, tax mode, or launch status."
      >
        <div class="overflow-x-auto">
          <table class="w-full text-left text-xs">
            <thead class="border-b border-slate-200 text-slate-500">
              <tr>
                <th class="py-2 pr-3 font-extrabold">Country</th>
                <th class="py-2 pr-3 font-extrabold">Format</th>
                <th class="py-2 pr-3 font-extrabold">Quota</th>
                <th class="py-2 pr-3 font-extrabold">Price</th>
                <th class="py-2 pr-3 font-extrabold">Tax</th>
                <th class="py-2 font-extrabold">Status</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-slate-100">
              {#each configs as cfg (`${cfg.countryCode}-${cfg.projectFormat}`)}
                <tr
                  onclick={() => selectConfigForEdit(cfg)}
                  class="cursor-pointer transition hover:bg-[#F5F3FF]"
                >
                  <td class="py-2.5 pr-3 font-bold text-[#1E1B4B]">
                    {cfg.countryCode} · {cfg.countryName}
                  </td>
                  <td class="py-2.5 pr-3 capitalize text-slate-700">{cfg.projectFormat}</td>
                  <td class="py-2.5 pr-3 text-slate-600">
                    {cfg.freeLimit} free / +{cfg.packProjectCount} yr
                  </td>
                  <td class="py-2.5 pr-3 font-bold text-[#5B3DF5]">
                    {cfg.currencySymbol}{cfg.standardPriceDisplay}
                    {#if cfg.countryCode === 'IN' && cfg.inclusiveEnabled && cfg.inclusivePriceDisplay !== null}
                      <span class="block text-[10px] font-semibold text-emerald-700">
                        Incl: {cfg.currencySymbol}{cfg.inclusivePriceDisplay}
                      </span>
                    {/if}
                  </td>
                  <td class="py-2.5 pr-3 text-slate-600">
                    {cfg.taxMode === 'exclusive' ? `+${(cfg.taxRateBps / 100).toFixed(0)}%` : 'Included'}
                  </td>
                  <td class="py-2.5">
                    <span class="rounded-full px-2 py-0.5 text-[10px] font-bold {cfg.isLaunchEnabled
                      ? 'bg-emerald-100 text-emerald-800'
                      : 'bg-slate-100 text-slate-600'}">
                      {cfg.isLaunchEnabled ? 'Launched' : 'Draft'}
                    </span>
                  </td>
                </tr>
              {/each}
            </tbody>
          </table>
        </div>
      </Card>

      <!-- Upsert / Suggest Form -->
      <Card
        title="Add or Edit Country Pricing"
        subtitle="Use live exchange rates + PPP tiers to suggest fair global prices (e.g. ≥ $10 for high-income markets)."
      >
        <form class="flex flex-col gap-3.5" onsubmit={handleSaveConfig}>
          <div class="grid grid-cols-2 gap-3">
            <label class="flex flex-col gap-1 text-xs font-bold text-slate-700">
              <span>Country Code (ISO-2)</span>
              <input
                type="text"
                bind:value={countryCode}
                maxlength="10"
                required
                class="rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold uppercase"
              />
            </label>
            <label class="flex flex-col gap-1 text-xs font-bold text-slate-700">
              <span>Country Name</span>
              <input
                type="text"
                bind:value={countryName}
                required
                class="rounded-xl border border-slate-200 px-3 py-2 text-xs"
              />
            </label>
          </div>

          <div class="grid grid-cols-3 gap-3">
            <label class="flex flex-col gap-1 text-xs font-bold text-slate-700">
              <span>Format</span>
              <select bind:value={projectFormat} class="rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-xs">
                <option value="quick">Quick</option>
                <option value="advanced">Advanced</option>
              </select>
            </label>
            <label class="flex flex-col gap-1 text-xs font-bold text-slate-700">
              <span>Currency</span>
              <input type="text" bind:value={currency} maxlength="8" required class="rounded-xl border border-slate-200 px-2.5 py-2 text-xs uppercase" />
            </label>
            <label class="flex flex-col gap-1 text-xs font-bold text-slate-700">
              <span>Symbol</span>
              <input type="text" bind:value={currencySymbol} maxlength="6" required class="rounded-xl border border-slate-200 px-2.5 py-2 text-xs" />
            </label>
          </div>

          <div class="grid grid-cols-1 gap-2 rounded-xl border border-[#DDD6FE] bg-[#FAF9FF] p-3">
            <label class="flex flex-col gap-1 text-xs font-bold text-slate-700">
              <span>World Bank Income Tier (PPP Multiplier)</span>
              <select bind:value={incomeTier} class="rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-xs">
                <option value="low">Low Income (1×)</option>
                <option value="lower_middle">Lower-Middle (1× — India baseline)</option>
                <option value="upper_middle">Upper-Middle (2×)</option>
                <option value="high">High-Income (3×, floor ≥ $10 USD)</option>
              </select>
            </label>
            <Button type="button" variant="outline" size="sm" loading={suggesting} onclick={handleSuggestPrice}>
              <Icon name="sparkles" size={14} />
              <span>Suggest Price via Exchange Rate &amp; PPP</span>
            </Button>
            {#if lastSuggestion}
              <p class="text-[11px] leading-relaxed text-[#4C1D95]">
                {lastSuggestion.rationale} (Rate source: {lastSuggestion.exchangeRateSource})
              </p>
            {/if}
          </div>

          <div class="grid grid-cols-3 gap-3">
            <label class="flex flex-col gap-1 text-xs font-bold text-slate-700">
              <span>Free Limit</span>
              <input type="number" min="0" bind:value={freeLimit} class="rounded-xl border border-slate-200 px-2.5 py-2 text-xs" />
            </label>
            <label class="flex flex-col gap-1 text-xs font-bold text-slate-700">
              <span>Pack Count</span>
              <input type="number" min="1" bind:value={packProjectCount} class="rounded-xl border border-slate-200 px-2.5 py-2 text-xs" />
            </label>
            <label class="flex flex-col gap-1 text-xs font-bold text-slate-700">
              <span>Validity (Days)</span>
              <input type="number" min="30" bind:value={packValidityDays} class="rounded-xl border border-slate-200 px-2.5 py-2 text-xs" />
            </label>
          </div>

          <div class="grid grid-cols-2 gap-3">
            <label class="flex flex-col gap-1 text-xs font-bold text-slate-700">
              <span>Standard Price ({currencySymbol})</span>
              <input type="number" step="0.01" min="0" bind:value={standardPriceDisplay} class="rounded-xl border border-slate-200 px-3 py-2 text-xs font-bold" />
            </label>
            {#if isIndiaRow}
              <label class="flex flex-col gap-1 text-xs font-bold text-emerald-800">
                <span>India Inclusive Price ({currencySymbol})</span>
                <input type="number" step="0.01" min="0" bind:value={inclusivePriceDisplay} disabled={!inclusiveEnabled} class="rounded-xl border border-emerald-200 px-3 py-2 text-xs font-bold disabled:opacity-50" />
              </label>
            {:else}
              <div class="flex items-center rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-[11px] text-slate-500">
                Inclusive pricing applies only in India (IN).
              </div>
            {/if}
          </div>

          {#if isIndiaRow}
            <label class="flex items-center gap-2 text-xs font-semibold text-emerald-900">
              <input type="checkbox" bind:checked={inclusiveEnabled} class="h-4 w-4 accent-emerald-600" />
              <span>Enable ₹100 off Inclusive tier (self-declared, no proof required)</span>
            </label>
          {/if}

          <div class="grid grid-cols-3 gap-3">
            <label class="flex flex-col gap-1 text-xs font-bold text-slate-700">
              <span>Tax Mode</span>
              <select bind:value={taxMode} class="rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-xs">
                <option value="exclusive">Exclusive (+Tax)</option>
                <option value="inclusive">Tax-Inclusive</option>
                <option value="none">Exempt / None</option>
              </select>
            </label>
            <label class="flex flex-col gap-1 text-xs font-bold text-slate-700">
              <span>Tax %</span>
              <input type="number" step="0.01" min="0" max="50" bind:value={taxRatePercent} class="rounded-xl border border-slate-200 px-2.5 py-2 text-xs" />
            </label>
            <label class="flex flex-col gap-1 text-xs font-bold text-slate-700">
              <span>Tax Label</span>
              <input type="text" bind:value={taxLabel} class="rounded-xl border border-slate-200 px-2.5 py-2 text-xs" />
            </label>
          </div>

          <label class="flex items-center gap-2 text-xs font-semibold text-slate-800">
            <input type="checkbox" bind:checked={isLaunchEnabled} class="h-4 w-4 accent-[#6D28D9]" />
            <span>Market launched (live for users in this country)</span>
          </label>

          <label class="flex flex-col gap-1 text-xs font-bold text-slate-700">
            <span>Admin Notes</span>
            <input type="text" bind:value={notes} placeholder="Optional pricing / tax rationale..." class="rounded-xl border border-slate-200 px-3 py-2 text-xs" />
          </label>

          <Button type="submit" variant="primary" loading={saving}>
            <Icon name="check-circle" size={15} />
            <span>Save Country Pricing</span>
          </Button>
        </form>
      </Card>
    </div>
  {/if}
</div>
