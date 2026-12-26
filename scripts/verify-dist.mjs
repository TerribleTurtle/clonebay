// Post-build verification gate for the Vite static SPA output in dist/.
//
// Enforces Cloudflare Pages SPA routing and static CSP invariants:
// 1. dist/404.html MUST NOT exist (Cloudflare Pages disables SPA fallback to index.html
//    when 404.html is present, which breaks /auth/callback and client-routed deep links).
// 2. dist/_headers MUST exist, fit Cloudflare Pages limits, omit the old fail-closed
//    `default-src 'none'` sentinel, and ship the static `script-src 'self'` CSP alongside
//    COOP, HSTS, X-Frame-Options, X-Content-Type-Options, Referrer-Policy, and Permissions-Policy.
// 3. Every HTML file in dist/ MUST contain zero executable inline <script> blocks (only
//    same-origin external <script src="/..."> and valid JSON <script type="application/ld+json">
//    data blocks are permitted), zero inline on*= event handlers, and zero javascript: URLs.

import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const DEFAULT_DIST_DIR = path.join(process.cwd(), 'dist');

// Cloudflare Pages _headers limits (https://developers.cloudflare.com/pages/configuration/headers/)
const MAX_LINE_CHARS = 2000;
const ERROR_SNIPPET_CHARS = 80;
const HEX_RADIX = 16;
const DECIMAL_RADIX = 10;

export const EXPECTED_CSP_DIRECTIVES = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' https://images.evetech.net data:",
  "font-src 'self' data:",
  "connect-src 'self' https://esi.evetech.net https://login.eveonline.com",
  "worker-src 'self'",
  "object-src 'none'",
  "base-uri 'none'",
  "frame-ancestors 'none'",
  "form-action 'none'",
  'upgrade-insecure-requests',
];

export const EXPECTED_STATIC_CSP = EXPECTED_CSP_DIRECTIVES.join('; ');

const REQUIRED_SECURITY_HEADERS = [
  ['x-frame-options', 'DENY'],
  ['x-content-type-options', 'nosniff'],
  ['referrer-policy', 'no-referrer'],
  ['cross-origin-opener-policy', 'same-origin'],
  ['strict-transport-security', 'max-age=31536000; includeSubDomains'],
];

const REQUIRED_PUBLIC_FILES = ['robots.txt', 'sitemap.xml', 'icon.svg'];

/** @param {string} dir @returns {string[]} */
function findFiles(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    return entry.isDirectory() ? findFiles(full) : [full];
  });
}

/** @param {string} attrs */
function extractAttrValue(attrs, attrName) {
  const pattern = new RegExp(
    `(?:^|[\\s/])${attrName}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s"'=<>` + '`' + `]+))`,
    'i'
  );
  const match = pattern.exec(attrs);
  if (!match) return null;
  return match[1] ?? match[2] ?? match[3] ?? '';
}

const MAX_ASCII_CONTROL_OR_SPACE = 0x20;

/** @param {string} rawUrl */
function decodeHtmlEntitiesForSchemeCheck(rawUrl) {
  const decoded = rawUrl
    .replace(/&#x([0-9a-f]+);?/gi, (_, hex) => {
      const code = Number.parseInt(hex, HEX_RADIX);
      return Number.isFinite(code) ? String.fromCodePoint(code) : '';
    })
    .replace(/&#([0-9]+);?/g, (_, dec) => {
      const code = Number.parseInt(dec, DECIMAL_RADIX);
      return Number.isFinite(code) ? String.fromCodePoint(code) : '';
    })
    .replace(/&colon;?/gi, ':')
    .replace(/&(?:tab|newline);?/gi, '');
  return Array.from(decoded)
    .filter((ch) => ch.charCodeAt(0) > MAX_ASCII_CONTROL_OR_SPACE)
    .join('');
}

/** @param {string} html @param {string} rel */
export function assertCleanHtml(html, rel) {
  for (const tagMatch of html.matchAll(/<[a-z][a-z0-9-]*(?=[\s/>])((?:[^>"']|"[^"]*"|'[^']*')*)>/gi)) {
    const fullTag = tagMatch[0];
    const rawAttrs = tagMatch[1] ?? '';

    // Strip quoted attribute values first so paths like href="/onboarding=1" never false-positive,
    // while catching both whitespace- and slash-separated handlers (<button onclick=...>, <svg/onload=...>).
    const unquotedAttrs = rawAttrs.replace(/"[^"]*"|'[^']*'/g, '""');
    if (/(?:^|[\s/])on[a-z]+\s*=/i.test(unquotedAttrs)) {
      throw new Error(
        `${rel}: inline event handler found near "${fullTag.slice(0, ERROR_SNIPPET_CHARS)}"`
      );
    }

    for (const attrMatch of rawAttrs.matchAll(
      /(?:^|[\s/])(?:xlink:href|formaction|href|src|action)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+))/gi
    )) {
      const [, doubleQuoted, singleQuoted, unquoted] = attrMatch;
      const rawValue = doubleQuoted ?? singleQuoted ?? unquoted ?? '';
      if (/^javascript:/i.test(decodeHtmlEntitiesForSchemeCheck(rawValue))) {
        throw new Error(`${rel}: javascript: URL found`);
      }
    }
  }

  for (const scriptMatch of html.matchAll(/<script\b((?:[^>"']|"[^"]*"|'[^']*')*)>([\s\S]*?)<\/script>/gi)) {
    const [, attrs = '', body = ''] = scriptMatch;
    const src = extractAttrValue(attrs, 'src');

    if (src !== null) {
      if (src.startsWith('./') || src.startsWith('../')) {
        throw new Error(
          `${rel}: relative script src "${src}" is forbidden under base-uri 'none' (must be root-relative starting with "/")`
        );
      }
      const isRootRelativePath = src.startsWith('/') && !src.startsWith('//');
      if (!isRootRelativePath) {
        throw new Error(`${rel}: external non-same-origin script src "${src}" is forbidden`);
      }
      if (body.trim() !== '') {
        throw new Error(`${rel}: external <script src="${src}"> must not contain inline body code`);
      }
      continue;
    }

    const type = (extractAttrValue(attrs, 'type') ?? '').trim().toLowerCase();
    if (type !== 'application/ld+json') {
      throw new Error(
        `${rel}: inline <script> (type="${type || 'classic'}") is forbidden under script-src 'self'`
      );
    }

    try {
      JSON.parse(body.trim());
    } catch (err) {
      const detail = err instanceof Error ? err.message : String(err);
      throw new Error(`${rel}: invalid JSON in application/ld+json block (${detail})`);
    }
  }
}

/** @param {string} headersPath */
export function assertValidHeadersFile(headersPath) {
  if (!existsSync(headersPath)) {
    throw new Error(`dist verification failed: missing ${headersPath}`);
  }

  const raw = readFileSync(headersPath, 'utf8');
  const allLines = raw.replace(/\r\n/g, '\n').split('\n');

  const tooLong = allLines.find((line) => line.length > MAX_LINE_CHARS);
  if (tooLong) {
    throw new Error(
      `dist/_headers line is ${tooLong.length} chars (Cloudflare Pages limit ${MAX_LINE_CHARS})`
    );
  }

  const activeLines = allLines.filter((line) => !/^\s*#/.test(line) && line.trim() !== '');
  const activeText = activeLines.join('\n');

  if (/default-src\s+'none'/i.test(activeText)) {
    throw new Error("dist/_headers still contains fail-closed `default-src 'none'` sentinel");
  }

  const totalRules = activeLines.filter((line) => /^[^\s]/.test(line)).length;
  if (totalRules !== 1) {
    throw new Error(
      `dist/_headers must contain only a single \`/*\` rule block (found ${totalRules} rule blocks)`
    );
  }

  const starIdx = activeLines.findIndex((line) => line.trim() === '/*');
  if (starIdx === -1) {
    throw new Error('dist/_headers must define a `/*` rule block');
  }

  /** @type {Map<string, string[]>} */
  const starHeaders = new Map();
  for (let i = starIdx + 1; i < activeLines.length; i += 1) {
    const line = activeLines[i] ?? '';
    if (!/^\s+\S/.test(line)) break;
    const colonIdx = line.indexOf(':');
    if (colonIdx === -1) {
      throw new Error(`dist/_headers malformed header line inside /*: "${line.trim()}"`);
    }
    const name = line.slice(0, colonIdx).trim().toLowerCase();
    const value = line.slice(colonIdx + 1).trim();
    const existing = starHeaders.get(name) ?? [];
    existing.push(value);
    starHeaders.set(name, existing);
  }

  for (const [headerName, expectedValue] of REQUIRED_SECURITY_HEADERS) {
    const values = starHeaders.get(headerName);
    if (!values || values.length !== 1 || values[0] !== expectedValue) {
      throw new Error(
        `dist/_headers /* must define "${headerName}: ${expectedValue}" (found: ${JSON.stringify(values ?? [])})`
      );
    }
  }

  const permissionsPolicy = starHeaders.get('permissions-policy');
  if (!permissionsPolicy || permissionsPolicy.length !== 1 || !permissionsPolicy[0]) {
    throw new Error('dist/_headers /* must define a Permissions-Policy header');
  }

  const cspValues = starHeaders.get('content-security-policy');
  if (!cspValues || cspValues.length !== 1) {
    throw new Error('dist/_headers /* must define exactly one Content-Security-Policy header');
  }

  const directives = (cspValues[0] ?? '')
    .split(';')
    .map((part) => part.trim())
    .filter((part) => part.length > 0);

  const directiveSet = new Set(directives);
  for (const expectedDirective of EXPECTED_CSP_DIRECTIVES) {
    if (!directiveSet.has(expectedDirective)) {
      throw new Error(
        `dist/_headers Content-Security-Policy is missing exact directive "${expectedDirective}"`
      );
    }
  }

  if (directives.length !== EXPECTED_CSP_DIRECTIVES.length) {
    throw new Error(
      `dist/_headers Content-Security-Policy has unexpected extra directives: ${directives
        .filter((d) => !EXPECTED_CSP_DIRECTIVES.includes(d))
        .join('; ')}`
    );
  }
}

/**
 * @param {string} [distDir]
 * @param {{ checkPublicAssets?: boolean }} [options]
 */
export function verifyDist(distDir = DEFAULT_DIST_DIR, options = {}) {
  const { checkPublicAssets = true } = options;

  if (!existsSync(distDir)) {
    throw new Error(`dist directory not found at ${distDir}. Run \`npm run build\` first.`);
  }

  const indexHtmlPath = path.join(distDir, 'index.html');
  if (!existsSync(indexHtmlPath)) {
    throw new Error('dist/index.html is missing');
  }

  const allFiles = findFiles(distDir);
  const relFiles = allFiles.map((file) => path.relative(distDir, file).split(path.sep).join('/'));

  const forbidden404 = relFiles.find((rel) => rel === '404.html' || rel.endsWith('/404.html'));
  if (forbidden404) {
    throw new Error(
      `dist/${forbidden404} must not exist: Cloudflare Pages disables SPA fallback when 404.html is present`
    );
  }

  const htmlFiles = allFiles.filter((file) => file.endsWith('.html'));
  for (const htmlFile of htmlFiles) {
    const rel = path.relative(distDir, htmlFile).split(path.sep).join('/');
    const html = readFileSync(htmlFile, 'utf8');
    assertCleanHtml(html, rel);
  }

  assertValidHeadersFile(path.join(distDir, '_headers'));

  if (checkPublicAssets) {
    for (const asset of REQUIRED_PUBLIC_FILES) {
      if (!existsSync(path.join(distDir, asset))) {
        throw new Error(`dist/${asset} is missing (expected copy from public/${asset})`);
      }
    }
  }

  console.log(
    `[verify-dist] Verified ${htmlFiles.length} HTML file(s), static script-src 'self' CSP in _headers, zero 404.html, and zero inline scripts.`
  );
}

const isDirectRun =
  typeof process.argv[1] === 'string' &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isDirectRun) {
  verifyDist();
}
