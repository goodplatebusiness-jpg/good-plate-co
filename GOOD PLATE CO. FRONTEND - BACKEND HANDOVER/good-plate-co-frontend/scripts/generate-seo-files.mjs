import fs from 'node:fs';
import path from 'node:path';

const publicDir = path.resolve(process.cwd(), 'public');

function resolveSiteOrigin() {
  const explicit = process.env.VITE_SITE_URL?.trim();
  if (explicit) {
    return explicit.replace(/\/+$/, '');
  }
  const vercelHost =
    process.env.VERCEL_PROJECT_PRODUCTION_URL?.trim() ||
    process.env.VERCEL_URL?.trim();
  if (vercelHost) {
    const clean = vercelHost.replace(/^https?:\/\//, '').replace(/\/+$/, '');
    return `https://${clean}`;
  }
  return '';
}

const origin = resolveSiteOrigin();

const privateDisallows = [
  'Disallow: /assessment',
  'Disallow: /interest',
  'Disallow: /nutrition-profile',
  'Disallow: /confirmation',
  'Disallow: /profile',
  'Disallow: /analysis',
  'Disallow: /thank-you',
  'Disallow: /api/',
];

const robotsLines = [
  'User-agent: *',
  'Allow: /',
  ...privateDisallows,
  '',
  'User-agent: Googlebot',
  'Allow: /',
  ...privateDisallows,
  '',
  'User-agent: Bingbot',
  'Allow: /',
  ...privateDisallows,
  '',
  'User-agent: OAI-SearchBot',
  'Allow: /',
  ...privateDisallows,
  '',
  'User-agent: PerplexityBot',
  'Allow: /',
  ...privateDisallows,
  '',
  'User-agent: GPTBot',
  'Disallow: /',
];

if (origin) {
  robotsLines.push('', `Sitemap: ${origin}/sitemap.xml`);
}

fs.writeFileSync(path.join(publicDir, 'robots.txt'), robotsLines.join('\n') + '\n');

if (origin) {
  const sitemapXml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <url>
    <loc>${origin}/</loc>
    <changefreq>weekly</changefreq>
    <priority>1.0</priority>
  </url>
</urlset>
`;
  fs.writeFileSync(path.join(publicDir, 'sitemap.xml'), sitemapXml);
}
