import { describe, it, expect } from 'vitest';
import sitemap from '../../src/app/sitemap';
import { SITE_URL } from '../../src/config/constants';

describe('sitemap', () => {
  it('lists canonical public routes and omits /auth/login', () => {
    const entries = sitemap();
    const urls = entries.map((entry) => entry.url);

    expect(urls).toEqual([
      `${SITE_URL}/`,
      `${SITE_URL}/trust/`,
      `${SITE_URL}/privacy/`,
    ]);
    expect(urls).not.toContain(`${SITE_URL}/auth/login`);
    expect(urls).not.toContain(`${SITE_URL}/auth/login/`);
  });
});
