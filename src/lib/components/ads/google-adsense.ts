export const GOOGLE_ADSENSE_CLIENT = 'ca-pub-8499865824729612';
export const GOOGLE_ADSENSE_SCRIPT_SRC = `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${GOOGLE_ADSENSE_CLIENT}`;

declare global {
  interface Window {
    adsbygoogle?: unknown[];
  }
}

/**
 * Ensures the direct Google AdSense script tag is loaded in `<head>` exactly once.
 */
export function ensureGoogleAdSenseScript(): void {
  if (typeof document === 'undefined') return;
  const existing = document.querySelector<HTMLScriptElement>(
    'script[src*="pagead2.googlesyndication.com/pagead/js/adsbygoogle.js"]',
  );
  if (existing) return;

  const script = document.createElement('script');
  script.async = true;
  script.src = GOOGLE_ADSENSE_SCRIPT_SRC;
  script.crossOrigin = 'anonymous';
  document.head.appendChild(script);
}

/**
 * Pushes a new ad slot request onto `window.adsbygoogle` safely.
 */
export function requestGoogleAdFill(): void {
  if (typeof window === 'undefined') return;
  try {
    ensureGoogleAdSenseScript();
    (window.adsbygoogle = window.adsbygoogle || []).push({});
  } catch (err) {
    console.warn('Google AdSense push failed or blocked:', err);
  }
}

export function isLocalhostOrigin(): boolean {
  if (typeof window === 'undefined') return false;
  const host = window.location.hostname;
  return (
    host === 'localhost' ||
    host === '127.0.0.1' ||
    host === '::1' ||
    host.startsWith('192.168.') ||
    host.startsWith('10.')
  );
}
