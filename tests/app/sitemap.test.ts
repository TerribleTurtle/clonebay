import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, it, expect } from 'vitest';
import { SITE_URL } from '../../src/config/constants';

describe('public/sitemap.xml & public/robots.txt', () => {
  it('lists canonical public routes and omits /auth/login', () => {
    const xml = readFileSync(path.join(process.cwd(), 'public', 'sitemap.xml'), 'utf8');
    const urls = Array.from(xml.matchAll(/<loc>([^<]+)<\/loc>/g), (match) => match[1]);

    expect(urls).toEqual([
      `${SITE_URL}/`,
      `${SITE_URL}/trust/`,
      `${SITE_URL}/privacy/`,
    ]);
    expect(urls).not.toContain(`${SITE_URL}/auth/login`);
    expect(urls).not.toContain(`${SITE_URL}/auth/login/`);
  });

  it('disallows /auth/callback, /settings, and /debug in public/robots.txt and points to sitemap.xml', () => {
    const robots = readFileSync(path.join(process.cwd(), 'public', 'robots.txt'), 'utf8');
    expect(robots).toContain('Disallow: /auth/callback');
    expect(robots).toContain('Disallow: /settings');
    expect(robots).toContain('Disallow: /debug');
    expect(robots).toContain(`Sitemap: ${SITE_URL}/sitemap.xml`);
  });
});
