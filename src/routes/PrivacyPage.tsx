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
    <div className="w-full flex-1 font-mono text-zinc-300 bg-eve-void p-4 md:p-8">
      <div className="flex flex-col mb-8 border-b border-eve-border pb-4">
        <h1 className="text-3xl font-bold tracking-widest uppercase text-eve-cryo drop-shadow-[0_0_8px_rgba(0,255,255,0.3)]">
          Privacy Protocol
        </h1>
        <p className="text-zinc-500 mt-2 text-sm uppercase tracking-wider">
          OpSec Clearance: Public // Zero-Telemetry Architecture
        </p>
      </div>

      <div className="space-y-10 text-sm text-zinc-300 max-w-4xl">
        {/* Section 1: Browser-Only Storage */}
        <section className="bg-eve-tactical border border-eve-border p-6 md:p-8 shadow-[inset_0_0_20px_rgba(0,0,0,0.5)] relative">
          <div className="absolute top-0 left-0 w-2 h-full bg-status-green/80" />
          <h2 className="text-xl font-bold text-status-green mb-4 uppercase tracking-wider flex items-center gap-3">
            <span className="w-2 h-2 bg-status-green animate-pulse" />
            1. Client-Only Storage Architecture
          </h2>
          <p className="mb-4 text-zinc-400">
            Clone Bay has no backend user database, no tracking or session cookies, no advertisements, and zero analytics (no Google Analytics, Sentry, or Mixpanel). All persistent data remains exclusively inside your browser:
          </p>
          <div className="space-y-4">
            <div className="bg-eve-void border border-eve-border/50 p-4 space-y-2">
              <strong className="block text-status-cyan uppercase">
                IndexedDB (Persistent Client Cache)
              </strong>
              <ul className="text-xs text-zinc-400 space-y-1 list-disc list-inside">
                <li><code className="text-zinc-300">eve_auth_tokens</code>: OAuth 2.0 access tokens, refresh tokens, and character names keyed by character ID</li>
                <li><strong className="text-zinc-300">ESI Response Cache:</strong> Cached CCP ESI <code className="text-zinc-300">GET</code> responses keyed by full request URL (<code className="text-zinc-300">https://esi.evetech.net/...</code>), respecting HTTP cache headers</li>
                <li><code className="text-zinc-300">eve_name_cache</code>: Resolved entity names (characters, corporations, solar systems, stations, and ship/item types)</li>
                <li><strong className="text-zinc-300">SDE Cache (<code className="text-zinc-300">sde_system_*</code>):</strong> Static data export solar system names (fetched through the shared ESI client alongside <code className="text-zinc-300">/universe/systems/*</code> response cache entries, both purged when removing the last pilot)</li>
                <li><code className="text-zinc-300">eve_notifications_&lt;characterId&gt;</code>: Cached character notifications for alert calculations</li>
                <li><code className="text-zinc-300">eve_wallet_journal_&lt;characterId&gt;</code>: Legacy wallet journal cache entries (no longer fetched; purged on pilot removal or wipe)</li>
              </ul>
              <p className="text-xs text-zinc-400 border-l-2 border-status-yellow/70 pl-3 pt-1">
                Tokens are stored locally as plain JSON records in IndexedDB without application-level encryption, isolated to the Clone Bay origin by your browser&apos;s Same-Origin Policy.
              </p>
            </div>

            <div className="bg-eve-void border border-eve-border/50 p-4">
              <strong className="block text-status-cyan uppercase mb-1">
                localStorage & sessionStorage
              </strong>
              <ul className="text-xs text-zinc-400 space-y-1 list-disc list-inside">
                <li>
                  <strong className="text-zinc-300">localStorage:</strong> Cached dashboard character state (<code className="text-zinc-300">clonebay-storage</code>: character names, status lights, ISK/SP/ship/location/clones/fatigue summaries, unread mail subjects in <code className="text-zinc-300">mailContext</code>, corporation <code className="text-zinc-300">structures</code>, and <code className="text-zinc-300">lastPolled</code>), user preferences such as wallet alert thresholds and mock mode (<code className="text-zinc-300">clonebay-settings</code>), per-character visibility and alert overrides (<code className="text-zinc-300">eve-character-config-storage</code>), token-redacted local diagnostic logs (<code className="text-zinc-300">eve-log-store</code>), and offline mock-mode flag (<code className="text-zinc-300">eve_mock_mode</code>; Mock Mode runs isolated from live IndexedDB writes and live portrait requests)
                </li>
                <li>
                  <strong className="text-zinc-300">sessionStorage:</strong> Short-lived CSRF token (<code className="text-zinc-300">oauth_state</code>, verified before inspecting callback errors) and PKCE verifier (<code className="text-zinc-300">code_verifier</code>), cleared alongside callback URL query parameters as soon as login completes or fails and discarded when the tab closes
                </li>
              </ul>
            </div>
          </div>
        </section>

        {/* Section 2: Direct-to-CCP Requests */}
        <section className="bg-eve-tactical border border-eve-border p-6 md:p-8 shadow-[inset_0_0_20px_rgba(0,0,0,0.5)] relative">
          <div className="absolute top-0 left-0 w-2 h-full bg-status-cyan/80" />
          <h2 className="text-xl font-bold text-status-cyan mb-4 uppercase tracking-wider flex items-center gap-3">
            <span className="w-2 h-2 bg-status-cyan animate-pulse" />
            2. Direct Network Requests to CCP
          </h2>
          <p className="mb-4 text-zinc-400">
            Your browser requests all character data, token exchanges, and portraits directly from official CCP servers:
          </p>
          <ul className="space-y-2 text-xs text-zinc-400 bg-eve-void p-4 border border-eve-border">
            <li><span className="text-zinc-200 font-bold">login.eveonline.com:</span> Official EVE SSO OAuth 2.0 PKCE authentication and token refresh.</li>
            <li><span className="text-zinc-200 font-bold">esi.evetech.net:</span> Direct EVE Swagger Interface calls for skills, industry, and planetary data.</li>
            <li><span className="text-zinc-200 font-bold">images.evetech.net:</span> Official character portraits.</li>
          </ul>
        </section>

        {/* Section 3: Cloudflare Hosting & Zero Server Requests */}
        <section className="bg-eve-tactical border border-eve-border p-6 md:p-8 shadow-[inset_0_0_20px_rgba(0,0,0,0.5)] relative">
          <div className="absolute top-0 left-0 w-2 h-full bg-status-yellow/80" />
          <h2 className="text-xl font-bold text-status-yellow mb-4 uppercase tracking-wider flex items-center gap-3">
            <span className="w-2 h-2 bg-status-yellow animate-pulse" />
            3. Hosting & Zero Project-Run Server Infrastructure
          </h2>
          <p className="mb-3 text-zinc-400">
            Clone Bay is hosted as a static single-page application on Cloudflare Pages.
          </p>
          <div className="bg-eve-void border border-eve-border/50 p-4 text-xs text-zinc-400 space-y-2">
            <strong className="block text-status-yellow uppercase">
              No Application Server Requests:
            </strong>
            <p>
              I do not run any application servers; the host only serves static HTML, JS, CSS, and fonts.
            </p>
            <p>
              All game data and authentication requests go directly to CCP (<code className="text-zinc-300">esi.evetech.net</code>, <code className="text-zinc-300">login.eveonline.com</code>, and <code className="text-zinc-300">images.evetech.net</code> per the CSP policy). Review the{' '}
              <a href="https://www.cloudflare.com/privacypolicy/" target="_blank" rel="noopener noreferrer" className="text-eve-cryo underline hover:text-status-cyan">Cloudflare Privacy Policy</a>{' '}
              and{' '}
              <a href="https://www.ccpgames.com/privacy-policy" target="_blank" rel="noopener noreferrer" className="text-eve-cryo underline hover:text-status-cyan">CCP Games Privacy Policy</a>.
            </p>
          </div>
        </section>

        {/* Section 4: Deletion & Revocation */}
        <section className="bg-eve-tactical border border-eve-border p-6 md:p-8 shadow-[inset_0_0_20px_rgba(0,0,0,0.5)] relative">
          <div className="absolute top-0 left-0 w-2 h-full bg-status-red/80" />
          <h2 className="text-xl font-bold text-status-red mb-4 uppercase tracking-wider flex items-center gap-3">
            <span className="w-2 h-2 bg-status-red animate-pulse" />
            4. Data Wipe &amp; Token Revocation
          </h2>
          <p className="mb-4 text-zinc-400">
            You can clear local browser data or revoke CCP access at any time:
          </p>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="bg-eve-void border border-eve-border/50 p-4 flex flex-col justify-between">
              <div>
                <strong className="block text-status-red uppercase mb-2">
                  Local Terminal Wipe
                </strong>
                <p className="text-xs text-zinc-400 mb-4">
                  Removing an individual pilot purges that pilot&apos;s IndexedDB tokens, caches, orphaned corporation structures, config, and diagnostic log entries across tabs. For a full reset, trigger <strong className="text-zinc-300">Execute Terminal Wipe</strong> on <code className="text-zinc-300">/trust</code> or <strong className="text-zinc-300">Initiate Total Local Data Wipe</strong> on <code className="text-zinc-300">/settings</code>. This stops background polling, cancels pending debounced persistence timers, resets all in-memory Zustand stores (<code className="text-zinc-300">useBoundStore</code>, <code className="text-zinc-300">useCharacterConfigStore</code>, <code className="text-zinc-300">useLogStore</code>, and <code className="text-zinc-300">useSettingsStore</code>) and serialization caches, clears localStorage and sessionStorage across open tabs, and clears all IndexedDB caches and tokens.
                </p>
              </div>
              <div className="flex flex-col sm:flex-row gap-2">
                <Link
                  href="/trust"
                  className="flex-1 text-center py-2 px-3 border border-status-red text-status-red hover:bg-status-red/10 uppercase text-xs tracking-wider transition-colors"
                >
                  Trust Kill-Switch
                </Link>
                <Link
                  href="/settings"
                  className="flex-1 text-center py-2 px-3 border border-status-red text-status-red hover:bg-status-red/10 uppercase text-xs tracking-wider transition-colors"
                >
                  Settings Wipe
                </Link>
              </div>
            </div>

            <div className="bg-eve-void border border-eve-border/50 p-4 flex flex-col justify-between">
              <div>
                <strong className="block text-status-yellow uppercase mb-2">
                  Revoke CCP SSO Authorization
                </strong>
                <p className="text-xs text-zinc-400 mb-4">
                  To permanently invalidate refresh tokens so they can never be used again, revoke <strong className="text-zinc-300">Clone Bay</strong> (or your personal developer application) on CCP Games&apos; official authorized applications portal.
                </p>
              </div>
              <a
                href="https://developers.eveonline.com/authorized-apps"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-block text-center py-2 px-4 border border-status-yellow text-status-yellow hover:bg-status-yellow/10 uppercase text-xs tracking-wider transition-colors"
              >
                CCP Authorized Applications &rarr;
              </a>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
