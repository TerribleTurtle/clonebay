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
    <div className="w-full max-w-3xl mx-auto space-y-8 text-ink-primary font-sans">
      <header className="border-b border-line/70 pb-5 space-y-2">
        <h1 className="text-2xl font-semibold tracking-tight text-ink-primary">
          Privacy Protocol
        </h1>
        <p className="text-sm text-ink-secondary leading-relaxed text-pretty">
          Clone Bay runs entirely in your browser with zero user database, zero analytics scripts,
          and zero tracking cookies.
        </p>
      </header>

      <section aria-labelledby="storage-heading" className="space-y-3">
        <h2 id="storage-heading" className="text-base font-semibold text-ink-primary">
          Client-only browser storage
        </h2>
        <p className="text-sm text-ink-secondary max-w-[56ch] leading-relaxed text-pretty">
          All persistent data stays inside your own browser on this origin. Access and refresh
          tokens are stored in IndexedDB as plain JSON records without application-level encryption,
          isolated to Clone Bay by your browser&apos;s Same-Origin Policy.
        </p>
        <p className="text-sm text-ink-secondary max-w-[56ch] leading-relaxed text-pretty">
          Short-lived PKCE login checks stay in sessionStorage and are cleared as soon as login
          completes or fails. Demo Mode runs offline without touching live IndexedDB tokens or
          requesting live portraits.
        </p>

        <details className="border border-line/70 bg-panel rounded-none">
          <summary className="px-4 py-3 text-xs font-medium text-ink-secondary hover:text-ink-primary cursor-pointer select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent">
            Technical storage reference (IndexedDB, localStorage, sessionStorage)
          </summary>
          <div className="border-t border-line/60 p-4 space-y-4 text-xs text-ink-secondary leading-relaxed">
            <div className="space-y-2">
              <strong className="block font-medium text-ink-primary">IndexedDB keys</strong>
              <ul className="space-y-1.5 list-disc pl-5">
                <li>
                  <code className="font-mono text-ink-primary">eve_auth_tokens</code>: OAuth 2.0
                  access tokens, refresh tokens, granted{' '}
                  <code className="font-mono text-ink-primary">scopes</code>, and character names
                  keyed by character ID.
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

            <div className="space-y-2 border-t border-line/60 pt-3">
              <strong className="block font-medium text-ink-primary">
                localStorage &amp; sessionStorage keys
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
                  token (<code className="font-mono text-ink-primary">oauth_state</code>), PKCE
                  verifier (<code className="font-mono text-ink-primary">code_verifier</code>),
                  re-auth target metadata (
                  <code className="font-mono text-ink-primary">oauth_pending_target</code>), and
                  one-shot login feedback (
                  <code className="font-mono text-ink-primary">oauth_auth_feedback</code>), cleared
                  immediately after login completes or fails.
                </li>
              </ul>
            </div>

            <div className="space-y-1.5 border-t border-line/60 pt-3">
              <strong className="block font-medium text-ink-primary">
                In-memory store wipe scope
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

      <section aria-labelledby="network-heading" className="space-y-3 pt-6 border-t border-line/60">
        <h2 id="network-heading" className="text-base font-semibold text-ink-primary">
          Direct network requests to CCP
        </h2>
        <p className="text-sm text-ink-secondary leading-relaxed text-pretty">
          Your browser requests all character data, token exchanges, and portraits directly from
          official CCP endpoints:
        </p>
        <ul className="divide-y divide-line/50 border-t border-b border-line/60 text-xs font-mono text-ink-secondary">
          <li className="py-2.5">
            <span className="text-ink-primary font-medium">login.eveonline.com</span> — Official EVE
            SSO OAuth 2.0 PKCE authentication and token refresh.
          </li>
          <li className="py-2.5">
            <span className="text-ink-primary font-medium">esi.evetech.net</span> — Direct EVE
            Swagger Interface calls for skills, industry, and planetary data.
          </li>
          <li className="py-2.5">
            <span className="text-ink-primary font-medium">images.evetech.net</span> — Official
            character portraits.
          </li>
        </ul>
      </section>

      <section aria-labelledby="hosting-heading" className="space-y-2.5 pt-6 border-t border-line/60">
        <h2 id="hosting-heading" className="text-base font-semibold text-ink-primary">
          Static hosting &amp; third-party policies
        </h2>
        <p className="text-sm text-ink-secondary leading-relaxed text-pretty">
          Clone Bay is hosted as static files on Cloudflare Pages. Review the{' '}
          <a
            href="https://www.cloudflare.com/privacypolicy/"
            target="_blank"
            rel="noopener noreferrer"
            className="text-accent hover:text-accent-hover underline underline-offset-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent rounded-sm"
          >
            Cloudflare Privacy Policy
          </a>{' '}
          and{' '}
          <a
            href="https://www.ccpgames.com/privacy-policy"
            target="_blank"
            rel="noopener noreferrer"
            className="text-accent hover:text-accent-hover underline underline-offset-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent rounded-sm"
          >
            CCP Games Privacy Policy
          </a>
          .
        </p>
      </section>

      <section aria-labelledby="wipe-revoke-heading" className="space-y-3 pt-6 border-t border-status-red/40">
        <h2 id="wipe-revoke-heading" className="text-base font-semibold text-status-red">
          Data wipe &amp; token revocation
        </h2>
        <p className="text-sm text-ink-secondary leading-relaxed text-pretty">
          Remove a single pilot from its slide-over Config tab or Settings, or purge all browser
          data at once via <strong className="text-ink-primary font-medium">Wipe All Local Browser Data</strong>.
        </p>

        <div className="flex flex-wrap items-center gap-3 pt-1 text-xs font-medium">
          <Link
            href="/trust"
            className="h-9 px-3.5 inline-flex items-center rounded-sm border border-status-red/50 text-status-red hover:bg-status-red/10 transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          >
            Trust &amp; Wipe Page
          </Link>
          <Link
            href="/settings"
            className="h-9 px-3.5 inline-flex items-center rounded-sm border border-control bg-panel text-ink-primary hover:border-accent transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          >
            Settings Wipe
          </Link>
          <a
            href="https://developers.eveonline.com/authorized-apps"
            target="_blank"
            rel="noopener noreferrer"
            className="h-9 px-3.5 inline-flex items-center rounded-sm border border-control bg-panel text-ink-primary hover:border-accent transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          >
            CCP Authorized Applications
          </a>
        </div>
      </section>
    </div>
  );
}
