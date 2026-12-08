<script lang="ts">
  interface Props {
    name?: string | null;
    src?: string | null;
    size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl' | 'full';
    ring?: boolean;
    class?: string;
  }

  let {
    name = '',
    src = null,
    size = 'md',
    ring = false,
    class: className = '',
  }: Props = $props();

  let imageFailed = $state(false);

  const normalizedName = $derived((name ?? '').trim() || 'User');

  const normalizedSrc = $derived.by(() => {
    const raw = (src ?? '').trim();
    return raw.length > 0 ? raw : null;
  });

  $effect(() => {
    // Reset error state whenever the avatar source URL changes
    void normalizedSrc;
    imageFailed = false;
  });

  const initials = $derived(
    normalizedName
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase() ?? '')
      .join('') || 'C47',
  );

  const sizeClasses: Record<'xs' | 'sm' | 'md' | 'lg' | 'xl' | 'full', string> = {
    xs: 'h-6 w-6 text-[10px]',
    sm: 'h-8 w-8 text-xs',
    md: 'h-10 w-10 text-sm',
    lg: 'h-16 w-16 text-lg',
    xl: 'h-24 w-24 text-2xl',
    full: 'h-full w-full text-2xl',
  };
</script>

{#if ring}
  <div
    class="inline-flex shrink-0 items-center justify-center rounded-full bg-gradient-to-tr from-[#7C3AED] via-[#A855F7] to-[#EC4899] p-[2px] leading-none select-none {className}"
    aria-label={normalizedName}
  >
    <div class="flex items-center justify-center rounded-full bg-white p-[2px]">
      <div
        class="flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-indigo-50 font-bold text-indigo-700 {sizeClasses[size]}"
      >
        {#if normalizedSrc && !imageFailed}
          <img
            src={normalizedSrc}
            alt={normalizedName}
            loading="lazy"
            onerror={() => (imageFailed = true)}
            class="block h-full w-full rounded-full object-cover"
          />
        {:else}
          <span class="leading-none">{initials}</span>
        {/if}
      </div>
    </div>
  </div>
{:else}
  <div
    class="inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full border border-indigo-200 bg-indigo-50 font-bold text-indigo-700 leading-none select-none {sizeClasses[size]} {className}"
    aria-label={normalizedName}
  >
    {#if normalizedSrc && !imageFailed}
      <img
        src={normalizedSrc}
        alt={normalizedName}
        loading="lazy"
        onerror={() => (imageFailed = true)}
        class="block h-full w-full rounded-full object-cover"
      />
    {:else}
      <span class="leading-none">{initials}</span>
    {/if}
  </div>
{/if}
