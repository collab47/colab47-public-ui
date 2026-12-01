import type { RequestHandler } from './$types';

/**
 * Serves a clean self-unregistering cleanup Service Worker for bare `/dev-sw.js`
 * requests (e.g. stale browser registrations left over from Vite PWA dev mode),
 * preventing repeated `[404] GET /dev-sw.js` errors in both dev and production.
 */
export const GET: RequestHandler = () => {
  const body = `self.addEventListener('install', () => {
  self.skipWaiting();
});
self.addEventListener('activate', (event) => {
  event.waitUntil(
    self.registration.unregister().then(() => self.clients.matchAll()).then((clients) => {
      for (const client of clients) {
        if ('navigate' in client && typeof client.navigate === 'function') {
          // Leave active tabs undisturbed; unregistered SW will not poll /dev-sw.js again
        }
      }
    }),
  );
});
`;

  return new Response(body, {
    status: 200,
    headers: {
      'content-type': 'application/javascript; charset=utf-8',
      'cache-control': 'no-cache, no-store, must-revalidate',
      'service-worker-allowed': '/',
    },
  });
};
