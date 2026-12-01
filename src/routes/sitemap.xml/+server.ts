import type { RequestHandler } from './$types';

const STATIC_ROUTES: ReadonlyArray<{
  path: string;
  changefreq: 'daily' | 'weekly' | 'monthly';
  priority: string;
}> = [
  { path: '/', changefreq: 'daily', priority: '1.0' },
  { path: '/careers', changefreq: 'weekly', priority: '0.6' },
  { path: '/events', changefreq: 'weekly', priority: '0.7' },
];

export const GET: RequestHandler = ({ url }) => {
  const origin =
    url.origin && !url.origin.includes('localhost') && !url.origin.includes('127.0.0.1')
      ? url.origin.replace(/\/+$/, '')
      : 'https://collab47.com';
  const lastmod = new Date().toISOString().split('T')[0];

  const entries = STATIC_ROUTES.map(
    (route) => `  <url>
    <loc>${origin}${route.path === '/' ? '/' : route.path}</loc>
    <lastmod>${lastmod}</lastmod>
    <changefreq>${route.changefreq}</changefreq>
    <priority>${route.priority}</priority>
  </url>`,
  ).join('\n');

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${entries}
</urlset>
`;

  return new Response(xml, {
    status: 200,
    headers: {
      'content-type': 'application/xml; charset=utf-8',
      'cache-control': 'public, max-age=3600',
    },
  });
};
