import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { ESLint } from 'eslint';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  assertCleanHtml,
  assertValidHeadersFile,
  EXPECTED_STATIC_CSP,
  verifyDist,
} from '../../scripts/verify-dist.mjs';
import viteConfig from '../../vite.config';

const VALID_HEADERS = [
  '# Static security headers for Cloudflare Pages.',
  '/*',
  '  X-Frame-Options: DENY',
  '  X-Content-Type-Options: nosniff',
  '  Referrer-Policy: no-referrer',
  '  Cross-Origin-Opener-Policy: same-origin',
  '  Strict-Transport-Security: max-age=31536000; includeSubDomains',
  '  Permissions-Policy: accelerometer=(), camera=(), display-capture=(), geolocation=(), gyroscope=(), magnetometer=(), microphone=(), midi=(), payment=(), usb=()',
  `  Content-Security-Policy: ${EXPECTED_STATIC_CSP}`,
  '',
].join('\n');

const VALID_INDEX_HTML = [
  '<!doctype html>',
  '<html lang="en">',
  '<head>',
  '<meta charset="UTF-8" />',
  '<link rel="stylesheet" crossorigin href="/assets/index-abc123.css" />',
  '<script type="application/ld+json">{"@context":"https://schema.org","@type":"WebApplication","name":"Clone Bay"}</script>',
  '<script type="module" crossorigin src="/assets/index-abc123.js"></script>',
  '</head>',
  '<body><div id="root"></div></body>',
  '</html>',
].join('\n');

describe('scripts/verify-dist.mjs', () => {
  let tmpDir: string;

  beforeEach(() => {
    tmpDir = mkdtempSync(path.join(os.tmpdir(), 'clonebay-verify-dist-'));
    vi.spyOn(console, 'log').mockImplementation(() => {});
  });

  afterEach(() => {
    rmSync(tmpDir, { recursive: true, force: true });
    vi.restoreAllMocks();
  });

  function seedCleanDist(dir: string) {
    writeFileSync(path.join(dir, '_headers'), VALID_HEADERS, 'utf8');
    writeFileSync(path.join(dir, 'index.html'), VALID_INDEX_HTML, 'utf8');
    writeFileSync(path.join(dir, 'robots.txt'), 'User-agent: *\nAllow: /\n', 'utf8');
    writeFileSync(path.join(dir, 'sitemap.xml'), '<urlset></urlset>\n', 'utf8');
    writeFileSync(path.join(dir, 'icon.svg'), '<svg></svg>\n', 'utf8');
  }

  it('passes on a clean Vite SPA dist directory with external scripts, JSON-LD, static CSP, and no 404.html', () => {
    seedCleanDist(tmpDir);
    expect(() => verifyDist(tmpDir)).not.toThrow();
  });

  it('fails loudly if dist/404.html or nested 404.html exists (preserving Cloudflare Pages SPA fallback)', () => {
    seedCleanDist(tmpDir);
    writeFileSync(path.join(tmpDir, '404.html'), VALID_INDEX_HTML, 'utf8');
    expect(() => verifyDist(tmpDir)).toThrow(/404\.html must not exist/i);

    rmSync(path.join(tmpDir, '404.html'));
    mkdirSync(path.join(tmpDir, 'nested'), { recursive: true });
    writeFileSync(path.join(tmpDir, 'nested', '404.html'), VALID_INDEX_HTML, 'utf8');
    expect(() => verifyDist(tmpDir)).toThrow(/404\.html must not exist/i);
  });

  it('rejects any executable inline <script>, inline module, inline importmap, invalid JSON-LD, or third-party script src', () => {
    expect(() =>
      assertCleanHtml('<html><head><script>window.__boot = 1;</script></head></html>', 'index.html')
    ).toThrow(/inline <script>/i);

    expect(() =>
      assertCleanHtml(
        '<html><head><script type="module">import "./app.js";</script></head></html>',
        'index.html'
      )
    ).toThrow(/inline <script>/i);

    expect(() =>
      assertCleanHtml(
        '<html><head><script type="importmap">{"imports":{}}</script></head></html>',
        'index.html'
      )
    ).toThrow(/inline <script>/i);

    expect(() =>
      assertCleanHtml(
        '<html><head><script type="application/ld+json">{bad json}</script></head></html>',
        'index.html'
      )
    ).toThrow(/invalid JSON in application\/ld\+json/i);

    expect(() =>
      assertCleanHtml(
        '<html><head><script src="https://cdn.example.com/evil.js"></script></head></html>',
        'index.html'
      )
    ).toThrow(/non-same-origin script src/i);

    expect(() =>
      assertCleanHtml(
        '<html><head><script src="//cdn.example.com/evil.js"></script></head></html>',
        'index.html'
      )
    ).toThrow(/non-same-origin script src/i);
  });

  it('rejects inline event handlers, slash-separated handlers, and HTML-entity javascript: URLs while allowing safe quoted paths', () => {
    expect(() =>
      assertCleanHtml('<button onclick="alert(1)">Click</button>', 'index.html')
    ).toThrow(/inline event handler/i);

    expect(() =>
      assertCleanHtml('<div><svg/onload=alert(1)></svg></div>', 'index.html')
    ).toThrow(/inline event handler/i);

    expect(() =>
      assertCleanHtml('<a href="javascript:void(0)">Bad</a>', 'index.html')
    ).toThrow(/javascript: URL/i);

    expect(() =>
      assertCleanHtml('<a href="&#x6a;ava&#115;cript&colon;alert(1)">Evil</a>', 'index.html')
    ).toThrow(/javascript: URL/i);

    expect(() =>
      assertCleanHtml('<a href="/onboarding=true">Safe</a>', 'index.html')
    ).not.toThrow();
  });

  it("rejects fail-closed default-src 'none' sentinel, weakened CSP directives, missing security headers, and >2000-char lines", () => {
    const headersPath = path.join(tmpDir, '_headers');

    // Fail-closed sentinel left behind
    writeFileSync(
      headersPath,
      VALID_HEADERS.replace(
        `Content-Security-Policy: ${EXPECTED_STATIC_CSP}`,
        "Content-Security-Policy: default-src 'none'; frame-ancestors 'none'"
      ),
      'utf8'
    );
    expect(() => assertValidHeadersFile(headersPath)).toThrow(/default-src 'none'/i);

    // Weakened script-src ('unsafe-inline' or sha256-)
    writeFileSync(
      headersPath,
      VALID_HEADERS.replace("script-src 'self'", "script-src 'self' 'unsafe-inline'"),
      'utf8'
    );
    expect(() => assertValidHeadersFile(headersPath)).toThrow(/script-src 'self'/);

    // Missing COOP
    writeFileSync(
      headersPath,
      VALID_HEADERS.replace('  Cross-Origin-Opener-Policy: same-origin\n', ''),
      'utf8'
    );
    expect(() => assertValidHeadersFile(headersPath)).toThrow(/cross-origin-opener-policy/i);

    // Over 2000-character Cloudflare Pages line limit
    writeFileSync(headersPath, `${VALID_HEADERS}# ${'x'.repeat(2005)}\n`, 'utf8');
    expect(() => assertValidHeadersFile(headersPath)).toThrow(/limit 2000/);

    // Secondary route rule block attempting to detach or override /* CSP
    writeFileSync(
      headersPath,
      `${VALID_HEADERS}/auth/callback\n  ! Content-Security-Policy\n`,
      'utf8'
    );
    expect(() => assertValidHeadersFile(headersPath)).toThrow(/single `\/\*` rule/i);
  });

  it('fails loudly when required public static assets (robots.txt, sitemap.xml, icon.svg) are missing from dist', () => {
    seedCleanDist(tmpDir);
    rmSync(path.join(tmpDir, 'sitemap.xml'));
    expect(() => verifyDist(tmpDir)).toThrow(/dist\/sitemap\.xml is missing/);
  });

  it('validates the checked-in public/_headers file directly against static CSP invariants', () => {
    expect(() => assertValidHeadersFile(path.join(process.cwd(), 'public', '_headers'))).not.toThrow();
  });

  it('rejects relative ./, ../, and bare script src paths while allowing root-relative / paths', () => {
    expect(() =>
      assertCleanHtml('<html><head><script src="./assets/index.js"></script></head></html>', 'index.html')
    ).toThrow(/relative script src/i);

    expect(() =>
      assertCleanHtml('<html><head><script src="../assets/index.js"></script></head></html>', 'index.html')
    ).toThrow(/relative script src/i);

    expect(() =>
      assertCleanHtml('<html><head><script src="assets/index.js"></script></head></html>', 'index.html')
    ).toThrow(/script src/i);

    expect(() =>
      assertCleanHtml('<html><head><script src="/assets/index.js"></script></head></html>', 'index.html')
    ).not.toThrow();
  });

  it('loads public/_headers /* security headers into vite.config.ts preview.headers', () => {
    const headers = viteConfig.preview?.headers;

    expect(headers).toBeDefined();
    expect(headers).toMatchObject({
      'X-Frame-Options': 'DENY',
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'no-referrer',
      'Cross-Origin-Opener-Policy': 'same-origin',
      'Strict-Transport-Security': 'max-age=31536000; includeSubDomains',
      'Content-Security-Policy': EXPECTED_STATIC_CSP,
    });
  });

  it('enforces pure-store/hooks I/O bans and tightened NeoCom token rules in eslint.config.mjs', async () => {
    const eslint = new ESLint({ cwd: process.cwd() });

    const storeCheck = await eslint.lintText(
      'export function bad() { localStorage.setItem("a", "b"); sessionStorage.clear(); return window.location.href + String(window.localStorage.length) + String(window.sessionStorage.length); }\n',
      { filePath: path.join(process.cwd(), 'src', 'store', 'probeStore.ts') }
    );
    const storeMsgs = storeCheck[0]?.messages.map((m) => m.message) ?? [];
    expect(storeMsgs.some((m) => /localStorage/i.test(m))).toBe(true);
    expect(storeMsgs.some((m) => /sessionStorage/i.test(m))).toBe(true);
    expect(storeMsgs.some((m) => /window\.location/i.test(m))).toBe(true);
    expect(storeMsgs.some((m) => /window\.localStorage/i.test(m))).toBe(true);
    expect(storeMsgs.some((m) => /window\.sessionStorage/i.test(m))).toBe(true);

    const hookCheck = await eslint.lintText(
      'export function useBadHook() { return window.localStorage.getItem("k"); }\n',
      { filePath: path.join(process.cwd(), 'src', 'hooks', 'useProbe.ts') }
    );
    expect(hookCheck[0]?.messages.some((m) => /window\.localStorage/i.test(m.message))).toBe(true);

    const routeHelperCheck = await eslint.lintText(
      'export function readRouteHost() { return window.location.pathname; }\n',
      { filePath: path.join(process.cwd(), 'src', 'routes', 'probeHelper.ts') }
    );
    expect(routeHelperCheck[0]?.messages.some((m) => /window\.location/i.test(m.message))).toBe(true);

    const neocomCheck = await eslint.lintText(
      [
        'export const a = "rounded-full";',
        'export const b = "rounded-[12px]";',
        'export const c = "bg-black/50 text-white/80";',
        'export const d = "bg-gray-900/50";',
        'export const e = (x: string) => `bg-gradient-to-r ${x}`;',
        '',
      ].join('\n'),
      { filePath: path.join(process.cwd(), 'src', 'components', 'probeUi.ts') }
    );
    const neocomErrors = (neocomCheck[0]?.messages ?? []).filter((m) => m.severity === 2);
    expect(neocomErrors.length).toBeGreaterThanOrEqual(5);
  }, 20_000);
});
