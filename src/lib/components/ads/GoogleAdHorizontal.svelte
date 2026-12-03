<script lang="ts">
  import { page } from '$app/state';
  import { shouldShowAds, t } from '$lib/stores';
  import {
    GOOGLE_ADSENSE_CLIENT,
    isLocalhostOrigin,
    requestGoogleAdFill,
  } from './google-adsense';

  interface Props {
    label?: string;
    class?: string;
  }

  let { label, class: className = '' }: Props = $props();

  let insEl: HTMLElement | undefined = $state();
  let isLocalhost = $state(false);
  let adStatus: 'loading' | 'filled' | 'unfilled' = $state('loading');

  $effect(() => {
    const currentPath = page.url.pathname;
    const el = insEl;
    if (!currentPath || !el) return;

    isLocalhost = isLocalhostOrigin();
    adStatus = 'loading';

    const syncAdState = (): void => {
      const statusAttr = el.getAttribute('data-ad-status');
      const hasIframe = Boolean(el.querySelector('iframe'));
      const renderedHeight = el.getBoundingClientRect().height;

      if (statusAttr === 'filled' || (hasIframe && renderedHeight > 20)) {
        adStatus = 'filled';
      } else if (statusAttr === 'unfilled') {
        adStatus = 'unfilled';
      }
    };

    let observer: MutationObserver | null = null;
    if (typeof MutationObserver !== 'undefined') {
      observer = new MutationObserver(syncAdState);
      observer.observe(el, {
        attributes: true,
        attributeFilter: ['data-ad-status', 'style'],
        childList: true,
        subtree: true,
      });
    }

    requestGoogleAdFill();

    const timer = window.setTimeout(() => {
      syncAdState();
      if (adStatus === 'loading') {
        adStatus = 'unfilled';
      }
    }, 2000);

    return () => {
      window.clearTimeout(timer);
      observer?.disconnect();
    };
  });
</script>

{#if $shouldShowAds}
  <aside
    aria-label="Google Horizontal Advertisement"
    class="w-full overflow-hidden rounded-2xl border border-slate-200 bg-slate-50/90 px-5 py-4 {className}"
  >
    <div class="mb-2 flex items-center justify-between gap-2">
      <span class="text-[11px] font-bold tracking-wider uppercase text-slate-400">
        {label ?? $t.membership.sponsoredLabel}
      </span>
      <span class="text-[10px] font-semibold text-slate-400">Google Ad</span>
    </div>

    {#key page.url.pathname}
      <div class="relative w-full">
        <ins
          bind:this={insEl}
          class="adsbygoogle"
          style={adStatus === 'unfilled'
            ? 'display:block;width:100%;height:0;overflow:hidden'
            : 'display:block;width:100%;min-height:90px'}
          data-ad-client={GOOGLE_ADSENSE_CLIENT}
          data-ad-format="horizontal"
          data-full-width-responsive="true"
          data-adtest={isLocalhost ? 'on' : undefined}
        ></ins>

        {#if adStatus === 'unfilled'}
          <div class="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-purple-200/80 bg-gradient-to-r from-[#faf5ff] via-white to-[#f3e8ff]/70 px-5 py-3.5">
            <div class="min-w-0 flex-1 space-y-1">
              <span class="inline-flex items-center rounded-full bg-purple-100 px-2.5 py-0.5 text-[10px] font-bold tracking-wide uppercase text-purple-700">
                Collab47 Spotlight
              </span>
              <p class="text-sm font-bold text-slate-900">
                Publish your innovation projects &amp; connect with builders across India
              </p>
              <p class="text-xs leading-relaxed text-slate-600">
                Showcase verified proof of work, collaborate with peers &amp; mentors, and earn activity badges.
              </p>
            </div>
            <a
              href="/projects/new"
              class="inline-flex shrink-0 items-center justify-center rounded-full bg-[#7C3AED] px-4 py-2 text-xs font-semibold text-white no-underline shadow-sm transition hover:bg-[#6D28D9] hover:no-underline"
            >
              Launch a Project →
            </a>
          </div>
        {/if}
      </div>
    {/key}
  </aside>
{/if}
