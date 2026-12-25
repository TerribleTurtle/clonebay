import { CCP_LEGAL_NOTICE, SITE_URL } from '../config/constants';
import { useDataWipe } from '../hooks/useDataWipe';
import { type RouteMetadata, useDocumentMetadata } from '../lib/routeMetadata';

export const metadata: RouteMetadata = {
  title: 'Trust & Legal | Clone Bay (Unofficial)',
  description:
    "How to verify Clone Bay's browser-only architecture, PKCE EVE SSO flow, Content Security Policy, CCP legal notice, and local data wipe.",
  alternates: {
    canonical: '/trust/',
  },
};

const siteHost = new URL(SITE_URL).hostname;

export default function TrustPage() {
  useDocumentMetadata(metadata);
  const { handleWipeData } = useDataWipe();

  return (
    <div className="w-full flex-1 font-mono text-zinc-300 bg-eve-void p-4 md:p-8">
      <div className="flex flex-col mb-8 border-b border-eve-border pb-4">
        <h1 className="text-3xl font-bold tracking-widest uppercase text-eve-cryo drop-shadow-[0_0_8px_rgba(0,255,255,0.3)]">
          Trust & Legal Protocol
        </h1>
        <p className="text-zinc-500 mt-2 text-sm uppercase tracking-wider">
          OpSec Clearance: Public
        </p>
      </div>

      <div className="space-y-12 text-sm text-zinc-300 max-w-4xl">
        <section className="bg-eve-tactical border border-eve-border p-6 md:p-8 shadow-[inset_0_0_20px_rgba(0,0,0,0.5)] relative">
          <div className="absolute top-0 left-0 w-2 h-full bg-status-green/80" />
          <h2 className="text-xl font-bold text-status-green mb-4 uppercase tracking-wider flex items-center gap-3">
            <span className="w-2 h-2 bg-status-green animate-pulse" />
            Zero-Backend Architecture
          </h2>
          <p className="mb-6 text-zinc-400">
            I built Clone Bay with no backend server, user database, or
            tracking scripts. Everything stays in your browser.
          </p>
          <ul className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <li className="bg-eve-void border border-eve-border/50 p-4">
              <strong className="block text-eve-cryo mb-2 uppercase tracking-wide">
                No Secrets
              </strong>
              <span className="text-zinc-400 text-xs">
                Clone Bay uses the EVE SSO PKCE flow. No{' '}
                <code>client_secret</code> is ever required or stored.
              </span>
            </li>
            <li className="bg-eve-void border border-eve-border/50 p-4">
              <strong className="block text-eve-cryo mb-2 uppercase tracking-wide">
                Browser Only
              </strong>
              <span className="text-zinc-400 text-xs">
                Your access and refresh tokens live in this browser&apos;s
                IndexedDB as plain JSON, isolated to this site&apos;s origin.
              </span>
            </li>
            <li className="bg-eve-void border border-eve-border/50 p-4">
              <strong className="block text-eve-cryo mb-2 uppercase tracking-wide">
                Direct Fetch
              </strong>
              <span className="text-zinc-400 text-xs">
                All ESI requests go straight from your browser to CCP. I do not
                run an API proxy.
              </span>
            </li>
          </ul>
        </section>

        <section className="bg-eve-tactical border border-eve-border p-6 md:p-8 shadow-[inset_0_0_20px_rgba(0,0,0,0.5)] relative">
          <div className="absolute top-0 left-0 w-2 h-full bg-status-yellow/80" />
          <h2 className="text-xl font-bold text-status-yellow mb-4 uppercase tracking-wider flex items-center gap-3">
            <span className="w-2 h-2 bg-status-yellow animate-pulse" />
            How to Verify (Trust, but Verify)
          </h2>
          <p className="mb-6 text-zinc-400">
            You don&apos;t need to take my word for any of this. Here is how to
            verify it in your own browser:
          </p>
          <ol className="space-y-6 text-zinc-400">
            <li className="border-l border-eve-border pl-4">
              <strong className="text-eve-cryo uppercase">
                1. Network Tab
              </strong>
              <p className="mt-2 text-xs">
                Open Developer Tools (F12) &gt; Network. Requests to{' '}
                <code className="text-zinc-300">{siteHost}</code> only load
                static HTML, CSS, JS, and fonts. All game data comes directly
                from CCP:
              </p>
              <div className="bg-eve-void p-4 border border-eve-border mt-3 text-[11px] text-zinc-500 font-mono">
                <span className="text-status-cyan uppercase mb-2 block">
                  Connection Matrix:
                </span>
                <ul className="space-y-2">
                  <li>
                    <span className="text-zinc-300">login.eveonline.com</span>:
                    EVE SSO authentication
                  </li>
                  <li>
                    <span className="text-zinc-300">esi.evetech.net</span>: EVE
                    Swagger Interface (game data)
                  </li>
                  <li>
                    <span className="text-zinc-300">images.evetech.net</span>:
                    Character portraits
                  </li>
                </ul>
              </div>
            </li>
            <li className="border-l border-eve-border pl-4">
              <strong className="text-eve-cryo uppercase">
                2. Content Security Policy (CSP)
              </strong>
              <p className="mt-2 text-xs">
                Each exported page ships with Strict-Transport-Security,
                Cross-Origin-Opener-Policy, and a hash-based Content Security
                Policy header that restricts script execution, blocks form
                submissions, and prevents network requests outside this site and
                CCP.
              </p>
              <div className="bg-eve-void p-4 border border-eve-border mt-3 text-[11px] text-zinc-500 font-mono overflow-x-auto whitespace-pre-wrap">
                default-src &apos;self&apos;; connect-src &apos;self&apos;
                https://esi.evetech.net https://login.eveonline.com;
                frame-ancestors &apos;none&apos;; form-action &apos;none&apos;; ...
              </div>
            </li>
            <li className="border-l border-eve-border pl-4">
              <strong className="text-eve-cryo uppercase">
                3. Application Tab & Open Source
              </strong>
              <p className="mt-2 text-xs">
                Inspect Developer Tools &gt; Application &gt; IndexedDB to see
                what is stored locally, or audit the source code and build
                workflow on GitHub.
              </p>
            </li>
          </ol>
        </section>

        <section className="bg-eve-tactical border border-eve-border p-6 md:p-8 shadow-[inset_0_0_20px_rgba(0,0,0,0.5)]">
          <h2 className="text-xl font-bold text-eve-cryo mb-4 uppercase tracking-wider">
            Privacy & Legal
          </h2>
          <div className="space-y-4">
            <div className="bg-eve-void border border-eve-border/50 p-4">
              <strong className="block text-status-cyan mb-2 uppercase">
                Zero Tracking Policy
              </strong>
              <p className="text-xs text-zinc-400">
                No Google Analytics, Sentry, or telemetry, and no tracking or
                session cookies. Browser storage is only used to keep your
                dashboard state and caches on your machine.
              </p>
            </div>
            <div className="bg-eve-void border border-eve-border/50 p-4 border-l-4 border-l-zinc-700">
              <p className="text-[10px] text-zinc-500 italic uppercase leading-relaxed">
                {CCP_LEGAL_NOTICE}
              </p>
            </div>
          </div>
        </section>

        <section className="mt-12 p-6 md:p-8 border border-status-red/50 bg-status-red/5 relative overflow-hidden">
          <div className="absolute top-0 left-0 w-2 h-full bg-status-red" />
          <h2 className="text-xl font-bold text-status-red mb-2 uppercase tracking-wide flex items-center gap-3">
            <span className="w-3 h-3 bg-status-red border border-status-red/50 animate-pulse" />
            The Kill-Switch
          </h2>
          <p className="mb-6 text-zinc-400 text-sm">
            If you are on a shared machine or done using Clone Bay, use this
            button to stop background polling, cancel pending persistence
            writes, reset in-memory stores, and wipe all IndexedDB,
            localStorage, and sessionStorage data across open tabs in this
            browser.
          </p>
          <button
            onClick={() =>
              handleWipeData(
                'Are you sure? This will permanently wipe all stored EVE SSO tokens and character states from your browser.'
              )
            }
            className="w-full md:w-auto px-8 py-4 bg-transparent border border-status-red text-status-red hover:bg-status-red/20 transition-all uppercase tracking-[0.2em] font-bold text-sm shadow-[0_0_15px_rgba(255,0,0,0.2)] hover:shadow-[0_0_25px_rgba(255,0,0,0.4)] focus:outline-none focus:ring-1 focus:ring-status-red"
          >
            Execute Terminal Wipe
          </button>
        </section>
      </div>
    </div>
  );
}
