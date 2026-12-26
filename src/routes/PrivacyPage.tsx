import { Link } from '../lib/navigation';
import { type RouteMetadata, useDocumentMetadata } from '../lib/routeMetadata';

export const metadata: RouteMetadata = {
  title: 'Privacy Protocol | Clone Bay (Unofficial)',
  description:
    'Privacy protocol and zero-telemetry architecture for Clone Bay: local browser storage, direct CCP requests, and data wipe controls.',
  alternates: {
    canonical: '/privacy',
  },
};

export default function PrivacyPage() {
  useDocumentMetadata(metadata);

  return (
    <div className="w-full max-w-5xl mx-auto space-y-6 text-ink-primary font-sans">
      <header className="border-b border-line pb-4 space-y-2">
        <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-ink-primary">
          Privacy Protocol
        </h1>
        <p className="text-sm text-ink-secondary max-w-[56ch] text-pretty leading-relaxed">
          Clone Bay runs entirely in your browser with zero user database, zero analytics scripts,
          and zero tracking cookies.
        </p>
      </header>

      <section className="bg-panel border border-line p-5 md:p-6 space-y-4 rounded-none">
        <h2 className="font-mono text-xs font-semibold text-status-green uppercase tracking-wider">
          1. Client-Only Browser Storage
        </h2>
        <p className="text-sm text-ink-secondary max-w-[56ch] text-pretty leading-relaxed">
          All persistent data stays inside your own browser on this origin. Access and refresh
          tokens are stored in IndexedDB as plain JSON records without application-level encryption,
          isolated to the Clone Bay origin by your browser&apos;s Same-Origin Policy.
        </p>
        <p className="text-sm text-ink-secondary max-w-[56ch] text-pretty leading-relaxed">
          Short-lived PKCE login checks stay in sessionStorage and are cleared as soon as login
          completes or fails. Demo Mode runs offline without touching live IndexedDB tokens or
          requesting live portraits.
        </p>

        <details className="border border-line bg-canvas p-4 rounded-sm">
          <summary className="min-h-[36px] inline-flex items-center cursor-pointer font-mono text-xs uppercase tracking-wider text-accent hover:text-accent-hover select-none rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent">
            Technical Storage Reference (IndexedDB, localStorage, sessionStorage)
          </summary>
          <div className="mt-4 space-y-4 text-xs text-ink-secondary leading-relaxed">
            <div className="space-y-2">
              <strong className="block font-mono text-ink-primary uppercase tracking-wider">
                IndexedDB Keys
              </strong>
              <ul className="space-y-1.5 list-disc pl-5">
                <li>
                  <code className="font-mono text-ink-primary">eve_auth_tokens</code>: OAuth 2.0
                  access tokens, refresh tokens, and character names keyed by character ID.
                </li>
                <li>
                  <strong className="text-ink-primary">ESI Response Cache:</strong> Cached CCP ESI{' '}
                  <code className="font-mono text-ink-primary">GET</code> responses keyed by full
                  request URL, respecting HTTP cache headers.
                </li>
                <li>
                  <code className="font-mono text-ink-primary">eve_name_cache</code>: Resolved
                  entity names (characters, corporations, solar systems, stations, and ship types).
                </li>
                <li>
                  <strong className="text-ink-primary">
                    SDE Cache (<code className="font-mono text-ink-primary">sde_system_*</code>):
                  </strong>{' '}
                  Solar system names fetched alongside{' '}
                  <code className="font-mono text-ink-primary">/universe/systems/*</code> response
                  cache entries, both purged when removing the last pilot.
                </li>
                <li>
                  <code className="font-mono text-ink-primary">
                    eve_notifications_&lt;characterId&gt;
                  </code>
                  : Cached character notifications for war alert evaluation.
                </li>
                <li>
                  <code className="font-mono text-ink-primary">
                    eve_wallet_journal_&lt;characterId&gt;
                  </code>
                  : Legacy wallet journal cache entries (no longer fetched; purged on pilot removal
                  or wipe).
                </li>
              </ul>
            </div>

            <div className="space-y-2 border-t border-line pt-3">
              <strong className="block font-mono text-ink-primary uppercase tracking-wider">
                localStorage &amp; sessionStorage Keys
              </strong>
              <ul className="space-y-1.5 list-disc pl-5">
                <li>
                  <strong className="text-ink-primary">localStorage:</strong> Dashboard character
                  state (<code className="font-mono text-ink-primary">clonebay-storage</code>:
                  names, status lights, ISK/SP/ship/location/clones/fatigue summaries, unread mail
                  subjects in <code className="font-mono text-ink-primary">mailContext</code>,
                  corporation <code className="font-mono text-ink-primary">structures</code>, and{' '}
                  <code className="font-mono text-ink-primary">lastPolled</code>), user preferences
                  (<code className="font-mono text-ink-primary">clonebay-settings</code>),
                  per-character overrides (
                  <code className="font-mono text-ink-primary">eve-character-config-storage</code>),
                  token-redacted diagnostic logs (
                  <code className="font-mono text-ink-primary">eve-log-store</code>), and mock-mode
                  flag (<code className="font-mono text-ink-primary">eve_mock_mode</code>).
                </li>
                <li>
                  <strong className="text-ink-primary">sessionStorage:</strong> Short-lived CSRF
                  token (<code className="font-mono text-ink-primary">oauth_state</code>) and PKCE
                  verifier (<code className="font-mono text-ink-primary">code_verifier</code>),
                  cleared immediately after login completes or fails.
                </li>
              </ul>
            </div>

            <div className="space-y-1.5 border-t border-line pt-3">
              <strong className="block font-mono text-ink-primary uppercase tracking-wider">
                In-Memory Store Wipe Scope
              </strong>
              <p>
                Running Wipe All Local Browser Data stops background polling, cancels pending
                debounced persistence timers, resets all four in-memory Zustand stores (
                <code className="font-mono text-ink-primary">useBoundStore</code>,{' '}
                <code className="font-mono text-ink-primary">useCharacterConfigStore</code>,{' '}
                <code className="font-mono text-ink-primary">useLogStore</code>, and{' '}
                <code className="font-mono text-ink-primary">useSettingsStore</code>), clears
                localStorage and sessionStorage across open tabs, and purges IndexedDB caches and
                tokens.
              </p>
            </div>
          </div>
        </details>
      </section>

      <section className="bg-panel border border-line p-5 md:p-6 space-y-3 rounded-none">
        <h2 className="font-mono text-xs font-semibold text-accent uppercase tracking-wider">
          2. Direct Network Requests to CCP
        </h2>
        <p className="text-sm text-ink-secondary max-w-[56ch] text-pretty leading-relaxed">
          Your browser requests all character data, token exchanges, and portraits directly from
          official CCP endpoints:
        </p>
        <ul className="space-y-2 text-xs font-mono text-ink-secondary bg-canvas p-4 border border-line rounded-sm">
          <li>
            <span className="text-ink-primary font-semibold">login.eveonline.com:</span> Official
            EVE SSO OAuth 2.0 PKCE authentication and token refresh.
          </li>
          <li>
            <span className="text-ink-primary font-semibold">esi.evetech.net:</span> Direct EVE
            Swagger Interface calls for skills, industry, and planetary data.
          </li>
          <li>
            <span className="text-ink-primary font-semibold">images.evetech.net:</span> Official
            character portraits.
          </li>
        </ul>
      </section>

      <section className="bg-panel border border-line p-5 md:p-6 space-y-3 rounded-none">
        <h2 className="font-mono text-xs font-semibold text-status-yellow uppercase tracking-wider">
          3. Static Hosting &amp; Third-Party Policies
        </h2>
        <p className="text-sm text-ink-secondary max-w-[56ch] text-pretty leading-relaxed">
          Clone Bay is hosted as a static single-page application on Cloudflare Pages. Cloudflare
          serves only static HTML, JS, CSS, and font files. Review the{' '}
          <a
            href="https://www.cloudflare.com/privacypolicy/"
            target="_blank"
            rel="noopener noreferrer"
            className="text-accent underline hover:text-accent-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent rounded-sm"
          >
            Cloudflare Privacy Policy
          </a>{' '}
          and{' '}
          <a
            href="https://www.ccpgames.com/privacy-policy"
            target="_blank"
            rel="noopener noreferrer"
            className="text-accent underline hover:text-accent-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent rounded-sm"
          >
            CCP Games Privacy Policy
          </a>
          .
        </p>
      </section>

      <section className="bg-panel border border-line p-5 md:p-6 space-y-4 rounded-none">
        <h2 className="font-mono text-xs font-semibold text-status-red uppercase tracking-wider">
          4. Data Wipe &amp; Token Revocation
        </h2>
        <p className="text-sm text-ink-secondary max-w-[56ch] text-pretty leading-relaxed">
          Removing a single pilot from its Pilot Inspector clears that pilot&apos;s tokens, ESI cache,
          config, and logs. To purge all browser data at once, use{' '}
          <strong className="text-ink-primary font-semibold">Wipe All Local Browser Data</strong> on{' '}
          <code className="font-mono text-ink-primary">/trust</code> or{' '}
          <code className="font-mono text-ink-primary">/settings</code>, then revoke Clone Bay on
          CCP&apos;s portal to invalidate refresh tokens permanently.
        </p>

        <div className="flex flex-wrap items-center gap-3">
          <Link
            href="/trust"
            className="min-h-[44px] inline-flex items-center px-4 py-2 rounded-sm border border-status-red/60 text-status-red hover:bg-status-red/15 font-mono text-xs uppercase tracking-wider transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          >
            Trust &amp; Wipe Page
          </Link>
          <Link
            href="/settings"
            className="min-h-[44px] inline-flex items-center px-4 py-2 rounded-sm border border-control bg-canvas text-ink-primary hover:border-accent hover:text-accent font-mono text-xs uppercase tracking-wider transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          >
            Settings Wipe
          </Link>
          <a
            href="https://developers.eveonline.com/authorized-apps"
            target="_blank"
            rel="noopener noreferrer"
            className="min-h-[44px] inline-flex items-center px-4 py-2 rounded-sm border border-control bg-canvas text-ink-primary hover:border-accent hover:text-accent font-mono text-xs uppercase tracking-wider transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          >
            CCP Authorized Applications
          </a>
        </div>
      </section>
    </div>
  );
}
