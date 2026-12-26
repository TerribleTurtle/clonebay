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
    title: 'Zero backend',
    detail: 'Static files only with EVE SSO PKCE. No server, token database, or client secret.',
  },
  {
    title: 'Browser-only tokens',
    detail: 'Tokens stay in IndexedDB as plain JSON, isolated to this site by the Same-Origin Policy.',
  },
  {
    title: 'Direct to CCP',
    detail: 'Every login and ESI request goes straight from your browser to official CCP hosts.',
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
    <div className="w-full max-w-3xl mx-auto space-y-8 text-ink-primary font-sans">
      <header className="border-b border-line/70 pb-5 space-y-2">
        <h1 className="text-2xl font-semibold tracking-tight text-ink-primary">
          Trust &amp; Legal Protocol
        </h1>
        <p className="text-sm text-ink-secondary leading-relaxed text-pretty">
          Clone Bay runs entirely in your browser tab. You can verify every security claim below in
          browser DevTools before connecting a character.
        </p>
      </header>

      <section aria-label="Core security guarantees">
        <ul className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {OPSEC_PILLARS.map((pillar) => (
            <li
              key={pillar.title}
              className="bg-panel border border-line/70 p-4 rounded-none space-y-1.5"
            >
              <strong className="block text-sm font-semibold text-ink-primary">
                {pillar.title}
              </strong>
              <p className="text-xs text-ink-secondary leading-relaxed text-pretty">
                {pillar.detail}
              </p>
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="verify-heading" className="space-y-4 pt-6 border-t border-line/60">
        <div>
          <h2 id="verify-heading" className="text-base font-semibold text-ink-primary">
            Verify in 30 seconds
          </h2>
          <p className="mt-1 text-sm text-ink-secondary">
            Open browser DevTools (F12) and confirm three things yourself:
          </p>
        </div>

        <ol className="divide-y divide-line/50 border-t border-b border-line/60 text-sm">
          <li className="py-3.5 space-y-1">
            <strong className="block font-medium text-ink-primary">
              1. Network tab goes straight to CCP
            </strong>
            <p className="text-xs text-ink-secondary leading-relaxed text-pretty">
              Requests to <code className="font-mono text-ink-primary">{siteHost}</code> load static
              files and self-hosted fonts only. All EVE traffic talks directly to CCP servers.
            </p>
          </li>
          <li className="py-3.5 space-y-1">
            <strong className="block font-medium text-ink-primary">
              2. Browser-enforced static Content Security Policy
            </strong>
            <p className="text-xs text-ink-secondary leading-relaxed text-pretty">
              Every route sends strict security headers locking scripts to{' '}
              <code className="font-mono text-ink-primary">script-src &apos;self&apos;</code> and
              blocking outbound connections outside this site and CCP.
            </p>
          </li>
          <li className="py-3.5 space-y-1">
            <strong className="block font-medium text-ink-primary">
              3. Local storage and open-source code
            </strong>
            <p className="text-xs text-ink-secondary leading-relaxed text-pretty">
              Inspect every stored record in DevTools Application storage, or read the MIT-licensed
              source and CI checks on{' '}
              <a
                href={REPO_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="text-accent hover:text-accent-hover underline underline-offset-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent rounded-sm"
              >
                GitHub
              </a>
              .
            </p>
          </li>
        </ol>

        <details className="border border-line/70 bg-panel rounded-none">
          <summary className="px-4 py-3 text-xs font-medium text-ink-secondary hover:text-ink-primary cursor-pointer select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent">
            Inspect exact CCP endpoints and static CSP header
          </summary>
          <div className="border-t border-line/60 p-4 space-y-4">
            <ul className="space-y-1.5 text-xs font-mono text-ink-secondary">
              {CCP_ENDPOINTS.map((endpoint) => (
                <li key={endpoint.host}>
                  <span className="text-ink-primary">{endpoint.host}</span> — {endpoint.purpose}
                </li>
              ))}
            </ul>
            <pre className="bg-canvas p-3 border border-line/70 text-xs text-ink-secondary font-mono overflow-x-auto whitespace-pre-wrap">
              {CSP_SUMMARY}
            </pre>
          </div>
        </details>
      </section>

      <section aria-labelledby="scopes-heading" className="space-y-4 pt-6 border-t border-line/60">
        <div>
          <h2 id="scopes-heading" className="text-base font-semibold text-ink-primary">
            OAuth scope packs
          </h2>
          <p className="mt-1 text-sm text-ink-secondary">
            Starts with minimal read scopes by default. Optional packs are enabled only per pilot.
          </p>
        </div>

        <ul className="divide-y divide-line/50 border-t border-b border-line/60">
          {SCOPE_PACKS.map((pack) => (
            <li key={pack.id} className="py-3.5 space-y-1.5">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <span className="text-sm font-medium text-ink-primary">{pack.label}</span>
                <span className="font-mono text-xs text-ink-muted">
                  {pack.defaultEnabled ? 'Default' : 'Opt-in'} · {pack.scopes.length} scopes
                </span>
              </div>
              <p className="text-xs text-ink-secondary leading-relaxed text-pretty">
                {pack.description}
              </p>
              {pack.scopeNotes &&
                Object.entries(pack.scopeNotes).map(([scope, note]) => (
                  <p key={scope} className="text-xs text-ink-muted leading-relaxed text-pretty">
                    <code className="font-mono text-ink-secondary">{scope}</code>: {note}
                  </p>
                ))}
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="ai-transparency-heading" className="space-y-2.5 pt-6 border-t border-line/60">
        <h2 id="ai-transparency-heading" className="text-base font-semibold text-ink-primary">
          How Clone Bay is built (AI Transparency)
        </h2>
        <p className="text-sm text-ink-secondary max-w-[65ch] leading-relaxed text-pretty">
          AI coding tools write most of the implementation. I own the product design, EVE domain
          decisions, security boundaries, testing, and maintenance. Because no browser app is immune
          to bugs, the security surface stays small and auditable: no backend collecting tokens,
          strict CSP locking outbound calls to CCP, opt-in scopes, and public CI checks on GitHub.
        </p>
      </section>

      <section aria-labelledby="privacy-legal-heading" className="space-y-3 pt-6 border-t border-line/60">
        <h2 id="privacy-legal-heading" className="text-base font-semibold text-ink-primary">
          Privacy &amp; CCP Games notice
        </h2>
        <p className="text-sm text-ink-secondary leading-relaxed text-pretty">
          Clone Bay includes zero analytics, error trackers, or tracking cookies. Read the full
          local storage breakdown on the{' '}
          <Link
            href="/privacy"
            className="text-accent hover:text-accent-hover underline underline-offset-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent rounded-sm"
          >
            Privacy Protocol
          </Link>{' '}
          page.
        </p>

        <details className="border border-line/70 bg-panel rounded-none">
          <summary className="px-4 py-3 text-xs font-medium text-ink-secondary hover:text-ink-primary cursor-pointer select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent">
            CCP Games trademark and legal notice
          </summary>
          <p className="border-t border-line/60 p-4 text-xs font-mono text-ink-muted leading-relaxed">
            {CCP_LEGAL_NOTICE}
          </p>
        </details>
      </section>

      <section aria-labelledby="wipe-heading" className="space-y-3 pt-6 border-t border-status-red/40">
        <h2 id="wipe-heading" className="text-base font-semibold text-status-red">
          Wipe local data &amp; revoke tokens
        </h2>
        <p className="text-sm text-ink-secondary max-w-[65ch] leading-relaxed text-pretty">
          On a shared machine or finished using Clone Bay? Wipe clears local IndexedDB tokens, ESI
          caches, settings, and open-tab stores at once. You can also revoke Clone Bay on CCP&apos;s
          portal to invalidate refresh tokens permanently.
        </p>
        <div className="flex flex-wrap items-center gap-3 pt-1">
          <Button variant="destructive" onClick={() => void handleWipeData(WIPE_CONFIRM_MESSAGE)}>
            Wipe All Local Browser Data
          </Button>
          <a
            href="https://developers.eveonline.com/authorized-apps"
            target="_blank"
            rel="noopener noreferrer"
            className="min-h-[40px] px-4 inline-flex items-center justify-center border border-control bg-panel rounded-sm text-xs font-medium text-ink-primary hover:border-accent hover:text-accent transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          >
            Revoke on CCP Portal
          </a>
        </div>
      </section>
    </div>
  );
}
