<script lang="ts">
  /**
   * Top-right engineering team collaboration illustration matching pc1–pc7 mockups,
   * styled with the Dashboard violet/indigo/lavender palette instead of blue.
   */
  interface Props {
    class?: string;
  }

  let { class: className = '' }: Props = $props();
</script>

<svg
  viewBox="0 0 220 74"
  fill="none"
  xmlns="http://www.w3.org/2000/svg"
  class="h-14 w-auto shrink-0 select-none sm:h-16 {className}"
  aria-hidden="true"
>
  <!-- Baseline -->
  <line x1="6" y1="68" x2="214" y2="68" stroke="#6D4AFF" stroke-width="2" stroke-linecap="round" />

  <!-- Left engineer (woman leaning in) -->
  <circle cx="38" cy="30" r="8.5" fill="#EDE9FE" stroke="#5B3DF5" stroke-width="2" />
  <path
    d="M31 28C32 22 43 21 46 27C41 26 36 26 31 28Z"
    fill="#5B3DF5"
  />
  <path
    d="M31 32C26 35 24 41 26 48"
    stroke="#5B3DF5"
    stroke-width="2"
    stroke-linecap="round"
  />
  <path
    d="M20 68C20 53 28 44 39 44C47 44 53 49 56 58L68 62"
    fill="#F5F3FF"
    stroke="#5B3DF5"
    stroke-width="2"
    stroke-linecap="round"
    stroke-linejoin="round"
  />

  <!-- Center-left engineer -->
  <circle cx="76" cy="24" r="9" fill="#EDE9FE" stroke="#5B3DF5" stroke-width="2" />
  <path
    d="M68 22C70 15 82 14 85 21C81 19 74 19 68 22Z"
    fill="#5B3DF5"
  />
  <path
    d="M57 68C58 50 65 40 76 40C87 40 94 49 95 68"
    fill="#FAF9FF"
    stroke="#5B3DF5"
    stroke-width="2"
    stroke-linecap="round"
  />
  <path d="M76 40L72 52L76 62L80 52L76 40Z" fill="#DDD6FE" stroke="#5B3DF5" stroke-width="1.4" />

  <!-- Laptop on table -->
  <path
    d="M84 68L92 49H130L122 68H84Z"
    fill="url(#c47-laptop-grad)"
    stroke="#4C1D95"
    stroke-width="2"
    stroke-linejoin="round"
  />
  <circle cx="107" cy="58.5" r="2.2" fill="#FFFFFF" />

  <!-- Right engineer -->
  <circle cx="146" cy="25" r="9" fill="#EDE9FE" stroke="#5B3DF5" stroke-width="2" />
  <path
    d="M138 22C140 15 152 15 155 22C151 20 144 20 138 22Z"
    fill="#5B3DF5"
  />
  <path
    d="M126 68C128 50 135 41 146 41C158 41 165 50 167 68"
    fill="#FAF9FF"
    stroke="#5B3DF5"
    stroke-width="2"
    stroke-linecap="round"
  />
  <path d="M126 60L140 53" stroke="#5B3DF5" stroke-width="2" stroke-linecap="round" />

  <!-- Floating Idea Lightbulb (Center Top) -->
  <g transform="translate(97, 4)">
    <path
      d="M13 10C13 6.13 9.87 3 6 3C2.13 3 -1 6.13 -1 10C-1 12.6 0.45 14.85 2.6 16.05L3 19H9L9.4 16.05C11.55 14.85 13 12.6 13 10Z"
      transform="translate(8, 5)"
      fill="#EDE9FE"
      stroke="#6D4AFF"
      stroke-width="1.9"
      stroke-linejoin="round"
    />
    <line x1="11.5" y1="26.5" x2="16.5" y2="26.5" stroke="#6D4AFF" stroke-width="1.9" stroke-linecap="round" />
    <line x1="12.5" y1="29" x2="15.5" y2="29" stroke="#6D4AFF" stroke-width="1.9" stroke-linecap="round" />
    <!-- Bulb rays -->
    <line x1="14" y1="0" x2="14" y2="3.5" stroke="#7C3AED" stroke-width="1.7" stroke-linecap="round" />
    <line x1="3" y1="4.5" x2="5.5" y2="7" stroke="#7C3AED" stroke-width="1.7" stroke-linecap="round" />
    <line x1="25" y1="4.5" x2="22.5" y2="7" stroke="#7C3AED" stroke-width="1.7" stroke-linecap="round" />
    <line x1="0" y1="14" x2="3.5" y2="14" stroke="#7C3AED" stroke-width="1.7" stroke-linecap="round" />
    <line x1="24.5" y1="14" x2="28" y2="14" stroke="#7C3AED" stroke-width="1.7" stroke-linecap="round" />
  </g>

  <!-- Engineering Gears (Top Right) -->
  <g transform="translate(174, 8)" stroke="#6D4AFF" stroke-width="1.8" fill="#F5F3FF">
    <circle cx="11" cy="11" r="6.2" />
    <circle cx="11" cy="11" r="2.3" fill="#EDE9FE" />
    <path d="M11 2V4.5M11 17.5V20M2 11H4.5M17.5 11H20M4.6 4.6L6.4 6.4M15.6 15.6L17.4 17.4M17.4 4.6L15.6 6.4M6.4 15.6L4.6 17.4" stroke-linecap="round" />
  </g>
  <g transform="translate(186, 28)" stroke="#7C3AED" stroke-width="1.8" fill="#EDE9FE">
    <circle cx="12" cy="12" r="7.2" />
    <circle cx="12" cy="12" r="2.8" fill="#FFFFFF" />
    <path d="M12 1.8V4.6M12 19.4V22.2M1.8 12H4.6M19.4 12H22.2M4.8 4.8L6.8 6.8M17.2 17.2L19.2 19.2M19.2 4.8L17.2 6.8M6.8 17.2L4.8 19.2" stroke-linecap="round" />
  </g>

  <defs>
    <linearGradient id="c47-laptop-grad" x1="84" y1="49" x2="130" y2="68" gradientUnits="userSpaceOnUse">
      <stop stop-color="#6366F1" />
      <stop offset="0.55" stop-color="#6D4AFF" />
      <stop offset="1" stop-color="#7C3AED" />
    </linearGradient>
  </defs>
</svg>
