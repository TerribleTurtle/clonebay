import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  assertCspHeaders,
  buildPolicy,
  generateCspHeaders,
  hashInlineScripts,
  routeFor,
} from '../../scripts/csp-hashes.mjs';

const BASE_HEADERS = [
  '# Static security headers (Content-Security-Policy generated post-build)',
  '/*',
  '  X-Frame-Options: DENY',
  '  X-Content-Type-Options: nosniff',
  '',
].join('\n');

function sha256(body: string): string {
  return `sha256-${createHash('sha256').update(body, 'utf8').digest('base64')}`;
}

describe('scripts/csp-hashes.mjs', () => {
  let tmpDir: string;

  beforeEach(() => {
    tmpDir = mkdtempSync(path.join(os.tmpdir(), 'clonebay-csp-'));
    vi.spyOn(console, 'log').mockImplementation(() => {});
  });

  afterEach(() => {
    rmSync(tmpDir, { recursive: true, force: true });
  });

  it('hashes executable inline scripts and skips external and data scripts', () => {
    const htmlPath = path.join(tmpDir, 'index.html');
    writeFileSync(
      htmlPath,
      [
        '<html><head>',
        '<script src="/_next/static/app.js"></script>',
        '<script type="application/ld+json">{"@type":"WebApplication"}</script>',
        '<script>window.__boot = 1;</script>',
        '<script>window.__boot = 1;</script>',
        '<script type="module">console.log("mod");</script>',
        '</head></html>',
      ].join(''),
      'utf8',
    );

    const hashes = hashInlineScripts(htmlPath, tmpDir);
    const expected = [sha256('window.__boot = 1;'), sha256('console.log("mod");')].sort();
    expect(hashes).toEqual(expected);
  });

  it('rejects inline event handlers and javascript: URLs loudly', () => {
    const handlerHtml = path.join(tmpDir, 'handler.html');
    writeFileSync(handlerHtml, '<button onclick="alert(1)">Click</button>', 'utf8');
    expect(() => hashInlineScripts(handlerHtml, tmpDir)).toThrow(/inline event handler/i);

    const jsUrlHtml = path.join(tmpDir, 'jsurl.html');
    writeFileSync(jsUrlHtml, '<a href="javascript:void(0)">Link</a>', 'utf8');
    expect(() => hashInlineScripts(jsUrlHtml, tmpDir)).toThrow(/javascript: URL/i);
  });

  it('maps trailing-slash export HTML files to Cloudflare Pages routes', () => {
    expect(routeFor(path.join(tmpDir, 'index.html'), tmpDir)).toBe('/');
    expect(routeFor(path.join(tmpDir, 'settings', 'index.html'), tmpDir)).toBe('/settings/');
    expect(routeFor(path.join(tmpDir, '404.html'), tmpDir)).toBeNull();
    expect(() => routeFor(path.join(tmpDir, 'about.html'), tmpDir)).toThrow(/Unexpected HTML file layout/);
  });

  it('splices /* fallback CSP and appends per-route CSP rules to out/_headers', () => {
    writeFileSync(path.join(tmpDir, '_headers'), BASE_HEADERS, 'utf8');
    writeFileSync(path.join(tmpDir, '404.html'), '<script>notFound();</script>', 'utf8');
    writeFileSync(path.join(tmpDir, 'index.html'), '<script>home();</script>', 'utf8');
    mkdirSync(path.join(tmpDir, 'settings'), { recursive: true });
    writeFileSync(path.join(tmpDir, 'settings', 'index.html'), '<script>settings();</script>', 'utf8');

    generateCspHeaders(tmpDir);

    const written = readFileSync(path.join(tmpDir, '_headers'), 'utf8');
    const fallbackCsp = buildPolicy([sha256('notFound();')]);
    const homeCsp = buildPolicy([sha256('home();')]);
    const settingsCsp = buildPolicy([sha256('settings();')]);

    expect(written).toContain(`/*\n  X-Frame-Options: DENY\n  X-Content-Type-Options: nosniff\n  Content-Security-Policy: ${fallbackCsp}`);
    expect(written).toContain(`/\n  ! Content-Security-Policy\n  Content-Security-Policy: ${homeCsp}`);
    expect(written).toContain(`/settings/\n  ! Content-Security-Policy\n  Content-Security-Policy: ${settingsCsp}`);
  });

  it('refuses to run twice on an out/_headers that already has a CSP rule', () => {
    writeFileSync(path.join(tmpDir, '_headers'), BASE_HEADERS, 'utf8');
    writeFileSync(path.join(tmpDir, '404.html'), '<script>a();</script>', 'utf8');
    writeFileSync(path.join(tmpDir, 'index.html'), '<script>b();</script>', 'utf8');

    generateCspHeaders(tmpDir);
    expect(() => generateCspHeaders(tmpDir)).toThrow(/already contains a CSP rule/i);
  });

  it('fails loudly when 404.html, /* block, or Cloudflare 2000-char line limit is violated', () => {
    writeFileSync(path.join(tmpDir, '_headers'), BASE_HEADERS, 'utf8');
    writeFileSync(path.join(tmpDir, 'index.html'), '<script>a();</script>', 'utf8');
    expect(() => generateCspHeaders(tmpDir)).toThrow(/404\.html not found/);

    writeFileSync(path.join(tmpDir, '_headers'), '/only-root\n  X-Frame-Options: DENY\n', 'utf8');
    writeFileSync(path.join(tmpDir, '404.html'), '<script>a();</script>', 'utf8');
    expect(() => generateCspHeaders(tmpDir)).toThrow(/must contain a `\/\*` rule/);

    writeFileSync(path.join(tmpDir, '_headers'), BASE_HEADERS, 'utf8');
    const manyScripts = Array.from({ length: 40 }, (_, i) => `<script>chunk_${i}();</script>`).join('');
    writeFileSync(path.join(tmpDir, 'index.html'), manyScripts, 'utf8');
    expect(() => generateCspHeaders(tmpDir)).toThrow(/limit 2000/);
  });

  it("enforces form-action 'none', base-uri 'none', upgrade-insecure-requests, drops blob: from img-src, keeps unified style-src, and blocks slash-separated handlers and HTML-entity javascript: URLs", () => {
    const policy = buildPolicy([sha256('boot();')]);
    expect(policy).toContain("form-action 'none'");
    expect(policy).toContain("base-uri 'none'");
    expect(policy).not.toContain("base-uri 'self'");
    expect(policy).toContain('upgrade-insecure-requests');
    expect(policy).toContain("img-src 'self' https://images.evetech.net data:");
    expect(policy).not.toContain('blob:');
    expect(policy).toContain("style-src 'self' 'unsafe-inline'");
    expect(policy).not.toContain('style-src-elem');
    expect(policy).not.toContain('style-src-attr');

    const slashHandlerHtml = path.join(tmpDir, 'slash-handler.html');
    writeFileSync(slashHandlerHtml, '<div><svg/onload=alert(1)></svg></div>', 'utf8');
    expect(() => hashInlineScripts(slashHandlerHtml, tmpDir)).toThrow(/inline event handler/i);

    const entityJsHtml = path.join(tmpDir, 'entity-js.html');
    writeFileSync(entityJsHtml, '<a href="&#x6a;ava&#115;cript&colon;alert(1)">Evil</a>', 'utf8');
    expect(() => hashInlineScripts(entityJsHtml, tmpDir)).toThrow(/javascript: URL/i);

    // Safe URL containing "/onboarding=" inside quoted href must not false-positive
    const safeLinkHtml = path.join(tmpDir, 'safe-link.html');
    writeFileSync(safeLinkHtml, '<a href="/onboarding=true">Onboarding</a>', 'utf8');
    expect(hashInlineScripts(safeLinkHtml, tmpDir)).toEqual([]);
  });

  it('replaces the fail-closed public/_headers sentinel cleanly, preserves COOP/HSTS, rejects double-runs, and passes assertCspHeaders', () => {
    const realPublicHeaders = readFileSync(
      path.join(process.cwd(), 'public', '_headers'),
      'utf8'
    );
    expect(realPublicHeaders).toContain('Cross-Origin-Opener-Policy: same-origin');
    expect(realPublicHeaders).toContain(
      'Strict-Transport-Security: max-age=31536000; includeSubDomains'
    );
    expect(realPublicHeaders).toContain(
      "Content-Security-Policy: default-src 'none'; frame-ancestors 'none'"
    );

    writeFileSync(path.join(tmpDir, '_headers'), realPublicHeaders, 'utf8');
    writeFileSync(path.join(tmpDir, '404.html'), '<script>notFound();</script>', 'utf8');
    writeFileSync(path.join(tmpDir, 'index.html'), '<script>home();</script>', 'utf8');

    // Before CSP generation, assertCspHeaders fails loudly on the fail-closed sentinel
    expect(() => assertCspHeaders(tmpDir)).toThrow();

    generateCspHeaders(tmpDir);

    const generated = readFileSync(path.join(tmpDir, '_headers'), 'utf8');
    expect(generated).not.toContain("default-src 'none'");
    expect(generated).toContain('Cross-Origin-Opener-Policy: same-origin');
    expect(generated).toContain('Strict-Transport-Security: max-age=31536000; includeSubDomains');
    expect(() => assertCspHeaders(tmpDir)).not.toThrow();

    // Still refuses to run twice after replacing the sentinel
    expect(() => generateCspHeaders(tmpDir)).toThrow(/already contains a CSP rule/i);
  });
});
