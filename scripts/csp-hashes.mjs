// Post-build step: build a hash-based Content-Security-Policy for the static export.
//
// `output: 'export'` has no server, so per-request nonces are impossible. Next's static HTML
// contains inline bootstrap scripts (self.__next_f.push(...)) whose content is fixed at build
// time, so we hash each one (SHA-256) and allow exactly those hashes per page.
//
// Output: CSP rules written to out/_headers (Cloudflare Pages). Each HTML route gets its own
// rule because the inline scripts differ per page and one combined list would exceed the
// 2,000-character line limit. The `/*` rule gets the 404 page's hashes (Pages serves 404.html
// for unknown paths), replacing the fail-closed sentinel from public/_headers; route rules
// detach it with `! Content-Security-Policy` first.
//
// Fails loudly (non-zero exit) on anything unexpected.

import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const DEFAULT_OUT_DIR = path.join(process.cwd(), 'out');

// Cloudflare Pages limits (https://developers.cloudflare.com/pages/configuration/headers/)
const MAX_LINE_CHARS = 2000;
const MAX_RULES = 100;
const ERROR_SNIPPET_CHARS = 80;
const HEX_RADIX = 16;
const DECIMAL_RADIX = 10;

export const FAIL_CLOSED_CSP_SENTINEL = "default-src 'none'; frame-ancestors 'none'";

// Script types the browser executes. Anything else (e.g. application/ld+json) is a data block
// that CSP script-src doesn't govern, so it needs no hash.
const EXECUTABLE_TYPES = new Set(['', 'text/javascript', 'application/javascript', 'module']);

/** @param {string[]} scriptHashes */
export function buildPolicy(scriptHashes) {
  const scriptSrc = ["'self'", ...scriptHashes.map((h) => `'${h}'`)].join(' ');
  return [
    "default-src 'self'",
    `script-src ${scriptSrc}`,
    // Kept: Next/React emit inline style attributes and next/font inline <style>.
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
  ].join('; ');
}

/** @param {string} dir @returns {string[]} */
function findHtmlFiles(dir) {
  /** @type {string[]} */
  const found = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) found.push(...findHtmlFiles(full));
    else if (entry.name.endsWith('.html')) found.push(full);
  }
  return found;
}

/** @param {string} attrs */
function scriptType(attrs) {
  const m = /\stype\s*=\s*["']?([^"'\s>]+)/i.exec(attrs);
  return m ? m[1].toLowerCase() : '';
}

/** @param {string} rawUrl */
function decodeHtmlEntitiesForSchemeCheck(rawUrl) {
  return rawUrl
    .replace(/&#x([0-9a-f]+);?/gi, (_, hex) => {
      const code = Number.parseInt(hex, HEX_RADIX);
      return Number.isFinite(code) ? String.fromCodePoint(code) : '';
    })
    .replace(/&#([0-9]+);?/g, (_, dec) => {
      const code = Number.parseInt(dec, DECIMAL_RADIX);
      return Number.isFinite(code) ? String.fromCodePoint(code) : '';
    })
    .replace(/&colon;?/gi, ':')
    .replace(/&(?:tab|newline);?/gi, '')
    .replace(/[\u0000-\u0020]+/g, '');
}

/** @param {string} html @param {string} rel */
function assertNoDangerousHtmlConstructs(html, rel) {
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
}

/** @param {string} file @param {string} [outDir] @returns {string[]} unique sha256 hashes of executable inline scripts */
export function hashInlineScripts(file, outDir = DEFAULT_OUT_DIR) {
  const html = readFileSync(file, 'utf8');
  const rel = path.relative(outDir, file);

  // Hashes can't allow inline event handlers or javascript: URLs; refuse to ship them.
  assertNoDangerousHtmlConstructs(html, rel);

  const hashes = new Set();
  let skippedData = 0;
  for (const m of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)) {
    const [, attrs, body] = m;
    if (/\ssrc\s*=/i.test(attrs)) continue;
    if (!EXECUTABLE_TYPES.has(scriptType(attrs))) {
      skippedData += 1;
      continue;
    }
    const digest = createHash('sha256').update(body, 'utf8').digest('base64');
    hashes.add(`sha256-${digest}`);
  }
  console.log(`[csp] ${rel}: ${hashes.size} inline script hash(es), ${skippedData} data block(s) skipped`);
  return [...hashes].sort();
}

/** out/index.html -> "/", out/a/b/index.html -> "/a/b/", out/404.html -> null (fallback)
 * @param {string} file
 * @param {string} [outDir]
 */
export function routeFor(file, outDir = DEFAULT_OUT_DIR) {
  const rel = path.relative(outDir, file).split(path.sep).join('/');
  if (rel === '404.html') return null;
  if (rel === 'index.html') return '/';
  if (rel.endsWith('/index.html')) return `/${rel.slice(0, -'index.html'.length)}`;
  throw new Error(`Unexpected HTML file layout: ${rel} (trailingSlash export expected)`);
}

/** @param {string} line */
function isFailClosedSentinelLine(line) {
  const match = /^\s*content-security-policy\s*:\s*(.+?)\s*$/i.exec(line);
  return Boolean(match && match[1] === FAIL_CLOSED_CSP_SENTINEL);
}

/** @param {string} [outDir] */
export function generateCspHeaders(outDir = DEFAULT_OUT_DIR) {
  const headersFile = path.join(outDir, '_headers');
  if (!existsSync(outDir)) throw new Error('out/ not found. Run `next build` first.');
  if (!existsSync(headersFile)) throw new Error('out/_headers not found (expected copy of public/_headers).');

  const existing = readFileSync(headersFile, 'utf8');
  const baseLines = existing.replace(/\r\n/g, '\n').replace(/\n+$/, '').split('\n');

  const nonCommentCspIndices = [];
  for (let i = 0; i < baseLines.length; i += 1) {
    const line = baseLines[i] ?? '';
    if (!/^\s*#/.test(line) && /content-security-policy/i.test(line)) {
      nonCommentCspIndices.push(i);
    }
  }

  const hasSingleSentinel =
    nonCommentCspIndices.length === 1 &&
    isFailClosedSentinelLine(baseLines[nonCommentCspIndices[0]] ?? '');

  if (nonCommentCspIndices.length > 0 && !hasSingleSentinel) {
    throw new Error('out/_headers already contains a CSP rule. Rebuild from a clean out/.');
  }

  const htmlFiles = findHtmlFiles(outDir);
  if (htmlFiles.length === 0) throw new Error('No HTML files in out/.');

  const fallback = htmlFiles.find((f) => routeFor(f, outDir) === null);
  if (!fallback) throw new Error('out/404.html not found; cannot build the /* fallback CSP.');

  // A second `/*` rule replaces the first instead of merging with it, so the fallback CSP is
  // placed inside the existing `/*` block from public/_headers (replacing any sentinel line).
  const starIdx = baseLines.findIndex((l) => l.trim() === '/*');
  if (starIdx === -1) throw new Error('public/_headers must contain a `/*` rule.');
  let endOfStarBlock = starIdx + 1;
  while (endOfStarBlock < baseLines.length && /^\s+\S/.test(baseLines[endOfStarBlock] ?? '')) {
    endOfStarBlock += 1;
  }

  const fallbackCspLine = `  Content-Security-Policy: ${buildPolicy(hashInlineScripts(fallback, outDir))}`;
  if (hasSingleSentinel) {
    const sentinelIdx = nonCommentCspIndices[0] ?? -1;
    if (sentinelIdx <= starIdx || sentinelIdx >= endOfStarBlock) {
      throw new Error('Fail-closed CSP sentinel must reside inside the `/*` rule block.');
    }
    baseLines.splice(sentinelIdx, 1, fallbackCspLine);
  } else {
    baseLines.splice(endOfStarBlock, 0, fallbackCspLine);
  }

  const lines = ['', '# --- Per-route CSP generated by scripts/csp-hashes.mjs. Do not edit. ---'];

  let routeCount = 0;
  for (const file of htmlFiles.sort()) {
    const route = routeFor(file, outDir);
    if (route === null) continue;
    lines.push(route, '  ! Content-Security-Policy');
    lines.push(`  Content-Security-Policy: ${buildPolicy(hashInlineScripts(file, outDir))}`);
    routeCount += 1;
  }

  const allLines = [...baseLines, ...lines];
  const tooLong = allLines.find((l) => l.length > MAX_LINE_CHARS);
  if (tooLong) throw new Error(`Generated _headers line is ${tooLong.length} chars (limit ${MAX_LINE_CHARS}).`);

  const totalRules = allLines.filter((l) => /^[^\s#]/.test(l)).length;
  if (totalRules > MAX_RULES) throw new Error(`_headers would have ${totalRules} rules (limit ${MAX_RULES}).`);

  writeFileSync(headersFile, `${allLines.join('\n')}\n`, 'utf8');
  console.log(`[csp] Wrote CSP for ${routeCount} route(s) + /* fallback to out/_headers (${totalRules} rules). Skipped: 0.`);
}

/** @param {string} [outDir] */
export function assertCspHeaders(outDir = DEFAULT_OUT_DIR) {
  const headersFile = path.join(outDir, '_headers');
  if (!existsSync(headersFile)) {
    throw new Error('CSP assertion failed: out/_headers is missing.');
  }
  const contents = readFileSync(headersFile, 'utf8');
  const activeLines = contents
    .replace(/\r\n/g, '\n')
    .split('\n')
    .filter((line) => !/^\s*#/.test(line));
  const activeText = activeLines.join('\n');

  if (activeLines.some((line) => isFailClosedSentinelLine(line))) {
    throw new Error('CSP assertion failed: fail-closed sentinel CSP was not replaced in out/_headers.');
  }
  if (!/Content-Security-Policy:\s*default-src 'self'; script-src 'self' 'sha256-/.test(activeText)) {
    throw new Error('CSP assertion failed: generated sha256 script-src CSP rule missing in out/_headers.');
  }

  const htmlFiles = findHtmlFiles(outDir);
  for (const file of htmlFiles) {
    const route = routeFor(file, outDir);
    if (route !== null && !activeLines.some((line) => line.trim() === route)) {
      throw new Error(`CSP assertion failed: missing per-route CSP block for ${route} in out/_headers.`);
    }
  }
}

const isDirectRun =
  typeof process.argv[1] === 'string' &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isDirectRun) {
  if (process.argv.includes('--assert')) {
    assertCspHeaders();
  } else {
    generateCspHeaders();
  }
}
