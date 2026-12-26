import { Button } from '../components/ui/Button';
import { CCP_LEGAL_NOTICE, REPO_URL, SITE_URL } from '../config/constants';
import { SCOPE_PACKS } from '../config/scopePacks';
import { useDataWipe } from '../hooks/useDataWipe';
import { Link } from '../lib/navigation';
import { type RouteMetadata, useDocumentMetadata } from '../lib/routeMetadata';

export const metadata: RouteMetadata = {
  title: 'Trust & Legal | Clone Bay (Unofficial)',
  description:
    "How to verify Clone Bay's browser-only OpSec model, progressive EVE SSO scopes, static Content Security Policy, candid AI authorship disclosure, and local data wipe.",
  alternates: {
    canonical: '/trust',
  },
};

const siteHost = new URL(SITE_URL).hostname;

const OPSEC_PILLARS = [
  {
    title: 'Zero Backend or Secrets',
    detail:
      'Clone Bay ships static files with EVE SSO PKCE. There is no application server, central token database, or client_secret.',
  },
  {
    title: 'Browser-Only Storage',
    detail:
      'Access and refresh tokens stay inside browser IndexedDB as plain JSON, isolated to this site origin by the Same-Origin Policy.',
  },
  {
    title: 'Direct-to-CCP Traffic',
    detail:
      'Every token exchange and ESI request goes directly from your browser tab to official CCP endpoints with no proxy.',
  },
] as const;

const CCP_ENDPOINTS = [
  { host: 'login.eveonline.com', purpose: 'EVE SSO PKCE login and token refresh' },
  { host: 'esi.evetech.net', purpose: 'EVE Swagger Interface character telemetry' },
  { host: 'images.evetech.net', purpose: 'Character portraits' },
] as const;

const CSP_SUMMARY =
  "default-src 'self'; script-src 'self'; connect-src 'self' https://esi.evetech.net https://login.eveonline.com; worker-src 'self'; frame-ancestors 'none'; form-action 'none';";

const WIPE_CONFIRM_MESSAGE =
  'Are you sure? This will permanently wipe all stored EVE SSO tokens and character states from your browser.';

export default function TrustPage() {
  useDocumentMetadata(metadata);
  const { handleWipeData } = useDataWipe();

  return (
    <div className="w-full max-w-5xl mx-auto space-y-6 text-ink-primary font-sans">
      <header className="border-b border-line pb-4 space-y-2">
        <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-ink-primary">
          Trust &amp; Legal Protocol
        </h1>
        <p className="text-sm text-ink-secondary max-w-[56ch] text-pretty leading-relaxed">
          Clone Bay runs inside your browser tab. Every security boundary below can be checked
          directly in browser DevTools before you connect a character.
        </p>
      </header>

      <section className="bg-panel border border-line p-5 md:p-6 space-y-5 rounded-none">
        <div className="space-y-2">
          <h2 className="font-mono text-xs font-semibold text-status-green uppercase tracking-wider">
            Zero-Backend OpSec Architecture
          </h2>
          <p className="text-sm text-ink-secondary max-w-[56ch] text-pretty leading-relaxed">
            Clone Bay has no user accounts, no backend database, and no server-side relays. If this
            static host goes offline, your credentials remain stored only on your own device.
          </p>
        </div>

        <ul className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {OPSEC_PILLARS.map((pillar) => (
            <li key={pillar.title} className="bg-canvas border border-line p-4 rounded-sm space-y-1.5">
              <strong className="block font-mono text-xs uppercase tracking-wider text-ink-primary">
                {pillar.title}
              </strong>
              <p className="text-sm text-ink-secondary leading-relaxed">{pillar.detail}</p>
            </li>
          ))}
        </ul>

        <div className="bg-canvas border border-line p-4 space-y-3 rounded-sm">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <strong className="font-mono text-xs uppercase tracking-wider text-accent">
              Progressive Opt-In OAuth Scope Packs
            </strong>
            <span className="font-mono text-xs text-ink-secondary">
              Minimal default, expandable per pilot
            </span>
          </div>
          <ul className="space-y-3">
            {SCOPE_PACKS.map((pack) => (
              <li
                key={pack.id}
                className="border-t border-line pt-3 first:border-t-0 first:pt-0 space-y-1.5"
              >
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-xs font-semibold text-ink-primary">
                    {pack.label}
                  </span>
                  <span className="font-mono text-[11px] uppercase px-1.5 py-0.5 border border-line rounded-sm text-ink-secondary">
                    {pack.defaultEnabled ? 'Default' : 'Opt-in'} ({pack.scopes.length} scopes)
                  </span>
                </div>
                <p className="text-sm text-ink-secondary max-w-[56ch] text-pretty leading-relaxed">
                  {pack.description}
                </p>
                {pack.scopeNotes &&
                  Object.entries(pack.scopeNotes).map(([scope, note]) => (
                    <p
                      key={scope}
                      className="border-l-2 border-status-yellow/70 pl-2.5 text-xs text-ink-secondary max-w-[56ch]"
                    >
                      <code className="font-mono text-ink-primary">{scope}</code>: {note}
                    </p>
                  ))}
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section className="bg-panel border border-line p-5 md:p-6 space-y-4 rounded-none">
        <h2 className="font-mono text-xs font-semibold text-status-yellow uppercase tracking-wider">
          How to Verify in 30 Seconds
        </h2>
        <ol className="space-y-5 text-sm text-ink-secondary">
          <li className="border-l border-control pl-4 space-y-2">
            <strong className="font-mono text-xs text-ink-primary uppercase tracking-wider">
              1. Network Tab (Direct-to-CCP Only)
            </strong>
            <p className="max-w-[56ch] text-pretty leading-relaxed">
              Open DevTools (F12) and check the Network tab. Requests to{' '}
              <code className="font-mono text-ink-primary">{siteHost}</code> load static HTML, CSS,
              JS, and self-hosted fonts only. EVE traffic goes straight to CCP:
            </p>
            <ul className="bg-canvas p-3.5 border border-line rounded-sm space-y-1.5 text-xs font-mono text-ink-secondary">
              {CCP_ENDPOINTS.map((endpoint) => (
                <li key={endpoint.host}>
                  <span className="text-ink-primary">{endpoint.host}</span>: {endpoint.purpose}
                </li>
              ))}
            </ul>
          </li>
          <li className="border-l border-control pl-4 space-y-2">
            <strong className="font-mono text-xs text-ink-primary uppercase tracking-wider">
              2. Browser-Enforced Static CSP Header
            </strong>
            <p className="max-w-[56ch] text-pretty leading-relaxed">
              Every route sends Strict-Transport-Security, Cross-Origin-Opener-Policy, and a static{' '}
              <code className="font-mono text-ink-primary">script-src &apos;self&apos;</code>{' '}
              Content Security Policy that blocks inline scripts, form submissions, and outbound
              connections outside this site and CCP.
            </p>
            <div className="bg-canvas p-3.5 border border-line rounded-sm text-xs text-ink-secondary font-mono overflow-x-auto whitespace-pre-wrap">
              {CSP_SUMMARY}
            </div>
          </li>
          <li className="border-l border-control pl-4 space-y-2">
            <strong className="font-mono text-xs text-ink-primary uppercase tracking-wider">
              3. Application Tab &amp; Open Source
            </strong>
            <p className="max-w-[56ch] text-pretty leading-relaxed">
              Inspect DevTools Application storage (IndexedDB and localStorage) to view every saved
              record, or audit the MIT-licensed source code and CI workflow on{' '}
              <a
                href={REPO_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="text-accent underline hover:text-accent-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent rounded-sm"
              >
                GitHub
              </a>
              .
            </p>
          </li>
        </ol>
      </section>

      <section className="bg-panel border border-line p-5 md:p-6 space-y-3 rounded-none">
        <h2 className="font-mono text-xs font-semibold text-accent uppercase tracking-wider">
          How Clone Bay Is Built (AI Transparency)
        </h2>
        <p className="text-sm text-ink-secondary max-w-[56ch] text-pretty leading-relaxed">
          AI coding tools write most of the implementation. I own the product design, EVE domain
          decisions, security boundaries, testing, and ongoing maintenance.
        </p>
        <p className="text-sm text-ink-secondary max-w-[56ch] text-pretty leading-relaxed">
          No browser application is immune to bugs or a compromised local machine, so the security
          model stays small and inspectable: zero backend server collecting tokens, a static CSP
          locking outbound traffic to CCP, opt-in OAuth scopes, public source on GitHub, and
          automated type, schema, boundary, and unit checks in CI.
        </p>
      </section>

      <section className="bg-panel border border-line p-5 md:p-6 space-y-4 rounded-none">
        <h2 className="font-mono text-xs font-semibold text-ink-primary uppercase tracking-wider">
          Privacy &amp; CCP Games Legal Notice
        </h2>
        <p className="text-sm text-ink-secondary max-w-[56ch] text-pretty leading-relaxed">
          Clone Bay includes zero analytics, error trackers, ad scripts, or tracking cookies.
          Browser storage holds only your local dashboard state, ESI caches, and SSO tokens. Read
          the full storage breakdown on the{' '}
          <Link
            href="/privacy"
            className="text-accent underline hover:text-accent-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent rounded-sm"
          >
            Privacy Protocol
          </Link>{' '}
          page.
        </p>
        <div className="bg-canvas border border-line border-l-2 border-l-control p-4 rounded-none">
          <p className="text-xs font-mono text-ink-muted leading-relaxed max-w-[75ch]">
            {CCP_LEGAL_NOTICE}
          </p>
        </div>
      </section>

      <section className="p-5 md:p-6 border border-status-red/50 bg-status-red/5 space-y-4 rounded-none">
        <h2 className="font-mono text-xs font-semibold text-status-red uppercase tracking-wider">
          Local Data Wipe &amp; Token Revocation
        </h2>
        <p className="text-sm text-ink-secondary max-w-[56ch] text-pretty leading-relaxed">
          Using a shared machine or finished with Clone Bay? Wiping local browser data stops
          background polling, cancels pending persistence timers, resets in-memory stores, and clears
          IndexedDB, localStorage, and sessionStorage across open tabs.
        </p>
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
          <Button variant="destructive" onClick={() => void handleWipeData(WIPE_CONFIRM_MESSAGE)}>
            Wipe All Local Browser Data
          </Button>
          <a
            href="https://developers.eveonline.com/authorized-apps"
            target="_blank"
            rel="noopener noreferrer"
            className="px-4 py-2 min-h-[44px] inline-flex items-center justify-center border border-control bg-panel rounded-sm text-ink-primary hover:border-accent hover:text-accent transition-colors duration-150 font-mono uppercase tracking-wider text-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          >
            Revoke on CCP Portal
          </a>
        </div>
      </section>
    </div>
  );
}
