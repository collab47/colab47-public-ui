<script lang="ts">
  interface Props {
    size?: 'sm' | 'md' | 'lg';
    tone?: 'dark' | 'light';
    href?: string;
    showText?: boolean;
  }

  let { size = 'md', tone = 'dark', href = '/', showText = true }: Props = $props();

  const sizeStyles: Record<'sm' | 'md' | 'lg', { iconClass: string; textClass: string }> = {
    sm: { iconClass: 'h-7 w-10', textClass: 'text-base' },
    md: { iconClass: 'h-8 w-12 sm:h-9 sm:w-13', textClass: 'text-lg sm:text-xl' },
    lg: { iconClass: 'h-10 w-14 sm:h-11 sm:w-16', textClass: 'text-xl sm:text-2xl' },
  };
</script>

<a
  {href}
  class="inline-flex shrink-0 items-center gap-2 bg-transparent no-underline transition-opacity hover:opacity-90 hover:no-underline"
  aria-label="Collab47 Home"
>
  <img
    src={tone === 'light'
      ? '/images/logo/collab47-mark-light.png'
      : '/images/logo/collab47-mark.png'}
    alt="Collab47 logo"
    class="block shrink-0 object-contain {sizeStyles[size].iconClass}"
  />
  {#if showText}
    <span
      class="font-extrabold tracking-wider leading-none uppercase {sizeStyles[size].textClass} {tone ===
      'light'
        ? 'text-white'
        : 'text-[#0D244F]'}"
    >
      COLLAB47
    </span>
  {/if}
</a>
