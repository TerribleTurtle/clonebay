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
      'Clone Bay ships static files only with EVE SSO PKCE. There is no application server, no central token database to breach, and no client_secret.',
  },
  {
    title: 'Browser-Only Storage',
    detail:
      'Access and refresh tokens stay inside your browser IndexedDB as plain JSON, isolated to this site origin by the Same-Origin Policy.',
  },
  {
    title: 'Direct-to-CCP Traffic',
    detail:
      'Every token exchange and ESI request goes straight from your browser to official CCP endpoints with no proxy in the middle.',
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
    <div className="w-full flex-1 bg-eve-void p-4 md:p-8 text-zinc-300 font-sans">
      <div className="max-w-4xl mx-auto space-y-8">
        <header className="border-b border-eve-border pb-4">
          <p className="font-mono text-[11px] uppercase tracking-widest text-status-cyan mb-2">
            Verify, Don&apos;t Trust // Browser-Only OpSec
          </p>
          <h2 className="text-2xl sm:text-3xl font-semibold tracking-tight text-zinc-100">
            Trust &amp; Legal Protocol
          </h2>
          <p className="text-sm text-zinc-400 mt-2 max-w-2xl leading-relaxed">
            Clone Bay runs entirely in your browser tab. Instead of asking you to trust a hosted
            backend or a developer&apos;s promise, every security boundary below can be inspected in
            your own browser.
          </p>
        </header>

        <section className="bg-eve-panel border border-eve-border p-5 md:p-7 relative">
          <div className="absolute top-0 left-0 w-1 h-full bg-status-green" aria-hidden="true" />
          <h3 className="font-mono text-sm font-semibold text-status-green uppercase tracking-wider mb-3">
            Zero-Backend OpSec Architecture
          </h3>
          <p className="text-sm text-zinc-400 mb-5 leading-relaxed">
            There are no user accounts, no backend database, and no server-side relays. If this
            static host goes offline, your credentials were never stored on a server to begin with.
          </p>
          <ul className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
            {OPSEC_PILLARS.map((pillar) => (
              <li key={pillar.title} className="bg-eve-void border border-eve-border p-4">
                <strong className="block font-mono text-xs uppercase tracking-wider text-zinc-100 mb-2">
                  {pillar.title}
                </strong>
                <p className="text-xs text-zinc-400 leading-relaxed">{pillar.detail}</p>
              </li>
            ))}
          </ul>

          <div className="bg-eve-void border border-eve-border p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <strong className="font-mono text-xs uppercase tracking-wider text-status-cyan">
                Progressive Opt-In OAuth Scope Packs
              </strong>
              <span className="font-mono text-[11px] text-zinc-400">
                Minimal default, expandable per pilot
              </span>
            </div>
            <ul className="space-y-3">
              {SCOPE_PACKS.map((pack) => (
                <li key={pack.id} className="border-t border-eve-border/70 pt-3 first:border-t-0 first:pt-0">
                  <div className="flex flex-wrap items-center gap-2 mb-1">
                    <span className="font-mono text-xs font-semibold text-zinc-100">{pack.label}</span>
                    <span className="font-mono text-[11px] uppercase px-1.5 py-0.5 border border-eve-border text-zinc-400">
                      {pack.defaultEnabled ? 'Default' : 'Opt-in'} ({pack.scopes.length} scopes)
                    </span>
                  </div>
                  <p className="text-xs text-zinc-400 leading-relaxed">{pack.description}</p>
                  {pack.scopeNotes &&
                    Object.entries(pack.scopeNotes).map(([scope, note]) => (
                      <p key={scope} className="mt-1.5 border-l-2 border-status-yellow/70 pl-2.5 text-[11px] text-zinc-400">
                        <code className="font-mono text-zinc-300">{scope}</code>: {note}
                      </p>
                    ))}
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section className="bg-eve-panel border border-eve-border p-5 md:p-7 relative">
          <div className="absolute top-0 left-0 w-1 h-full bg-status-yellow" aria-hidden="true" />
          <h3 className="font-mono text-sm font-semibold text-status-yellow uppercase tracking-wider mb-3">
            How to Verify in 30 Seconds
          </h3>
          <ol className="space-y-5 text-sm text-zinc-400">
            <li className="border-l border-eve-border pl-4">
              <strong className="font-mono text-xs text-zinc-100 uppercase tracking-wider">
                1. Network Tab (Direct-to-CCP Only)
              </strong>
              <p className="mt-1.5 text-xs leading-relaxed">
                Open DevTools (F12) &gt; Network. Requests to{' '}
                <code className="font-mono text-zinc-200">{siteHost}</code> only load static HTML,
                CSS, JS, and self-hosted fonts. All EVE data goes directly to CCP:
              </p>
              <ul className="bg-eve-void p-3.5 border border-eve-border mt-2.5 space-y-1.5 text-xs font-mono text-zinc-400">
                {CCP_ENDPOINTS.map((endpoint) => (
                  <li key={endpoint.host}>
                    <span className="text-zinc-200">{endpoint.host}</span>: {endpoint.purpose}
                  </li>
                ))}
              </ul>
            </li>
            <li className="border-l border-eve-border pl-4">
              <strong className="font-mono text-xs text-zinc-100 uppercase tracking-wider">
                2. Browser-Enforced Static CSP Header
              </strong>
              <p className="mt-1.5 text-xs leading-relaxed">
                Every route ships Strict-Transport-Security, Cross-Origin-Opener-Policy, and a
                static <code className="font-mono text-zinc-200">script-src &apos;self&apos;</code>{' '}
                Content Security Policy that blocks inline scripts, form submissions, and outbound
                connections to any origin outside this site and CCP.
              </p>
              <div className="bg-eve-void p-3.5 border border-eve-border mt-2.5 text-[11px] text-zinc-400 font-mono overflow-x-auto whitespace-pre-wrap">
                {CSP_SUMMARY}
              </div>
            </li>
            <li className="border-l border-eve-border pl-4">
              <strong className="font-mono text-xs text-zinc-100 uppercase tracking-wider">
                3. Application Tab &amp; Open Source
              </strong>
              <p className="mt-1.5 text-xs leading-relaxed">
                Inspect DevTools &gt; Application &gt; IndexedDB and localStorage to see every
                stored record, or audit the MIT-licensed source code and CI verification workflow on{' '}
                <a href={REPO_URL} target="_blank" rel="noopener noreferrer" className="text-status-cyan underline hover:text-zinc-100 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-status-cyan">
                  GitHub
                </a>
                .
              </p>
            </li>
          </ol>
        </section>

        <section className="bg-eve-panel border border-eve-border p-5 md:p-7 relative">
          <div className="absolute top-0 left-0 w-1 h-full bg-status-cyan" aria-hidden="true" />
          <h3 className="font-mono text-sm font-semibold text-status-cyan uppercase tracking-wider mb-3">
            How Clone Bay Is Built (AI Transparency)
          </h3>
          <p className="text-xs text-zinc-400 leading-relaxed mb-3">
            AI coding tools write most of the implementation; I own the product design, EVE domain
            decisions, security boundaries, testing, and ongoing maintenance.
          </p>
          <p className="text-xs text-zinc-400 leading-relaxed">
            No browser app is immune to bugs or a compromised local machine, so the goal is keeping
            the security model small and auditable: zero backend server to collect tokens, a static
            CSP locking outbound traffic to CCP only, opt-in OAuth scopes, full source on GitHub,
            and automated type, schema, boundary, and unit test gates running in CI on every change.
          </p>
        </section>

        <section className="bg-eve-panel border border-eve-border p-5 md:p-7 space-y-4">
          <h3 className="font-mono text-sm font-semibold text-zinc-100 uppercase tracking-wider">
            Privacy &amp; CCP Games Legal Notice
          </h3>
          <div className="bg-eve-void border border-eve-border p-4 text-xs text-zinc-400 leading-relaxed">
            No Google Analytics, Sentry, ad scripts, or tracking cookies are included. Browser
            storage is used solely for your local dashboard state, ESI caches, and SSO tokens. Read
            the full breakdown on the{' '}
            <Link href="/privacy" className="text-status-cyan underline hover:text-zinc-100 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-status-cyan">
              Privacy Protocol
            </Link>{' '}
            page.
          </div>
          <div className="bg-eve-void border border-eve-border border-l-2 border-l-zinc-600 p-4">
            <p className="text-[11px] font-mono text-zinc-500 leading-relaxed">{CCP_LEGAL_NOTICE}</p>
          </div>
        </section>

        <section className="p-5 md:p-7 border border-status-red/50 bg-status-red/5 relative">
          <div className="absolute top-0 left-0 w-1 h-full bg-status-red" aria-hidden="true" />
          <h3 className="font-mono text-sm font-semibold text-status-red uppercase tracking-wider mb-2">
            Local Kill-Switch &amp; Token Revocation
          </h3>
          <p className="mb-5 text-xs text-zinc-400 leading-relaxed">
            On a shared machine or finished using Clone Bay? Execute Terminal Wipe stops background
            polling, cancels pending persistence writes, resets all in-memory stores, and clears
            IndexedDB, localStorage, and sessionStorage across open tabs in this browser.
          </p>
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
            <button
              type="button"
              onClick={() => handleWipeData(WIPE_CONFIRM_MESSAGE)}
              className="px-6 py-3 min-h-[44px] bg-transparent border border-status-red text-status-red hover:bg-status-red/20 transition-colors font-mono uppercase tracking-widest font-semibold text-xs focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-status-red"
            >
              Execute Terminal Wipe
            </button>
            <a
              href="https://developers.eveonline.com/authorized-apps"
              target="_blank"
              rel="noopener noreferrer"
              className="px-5 py-3 min-h-[44px] inline-flex items-center justify-center border border-eve-border bg-eve-void text-zinc-300 hover:border-status-yellow/60 hover:text-status-yellow transition-colors font-mono uppercase tracking-wider text-xs focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-status-yellow"
            >
              Revoke on CCP Portal
            </a>
          </div>
        </section>
      </div>
    </div>
  );
}
