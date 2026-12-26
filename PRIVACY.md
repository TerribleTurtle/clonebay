<!-- markdownlint-disable MD013 -->
# Privacy Policy

I built Clone Bay as an open-source, browser-only dashboard for EVE Online multiboxers. I do not run a backend server or collect user telemetry. This policy explains what data stays in your browser and how you can wipe or revoke it at any time.

## 1. Zero-Backend Architecture

I do not run an application backend or user database, and Clone Bay makes no API calls to project servers. Your browser exchanges authentication tokens and character game data directly with official CCP Games servers, and runs all status calculations (traffic lights, skill training thresholds, and industry timers) locally in JavaScript. Cloudflare Pages only serves static HTML, JavaScript, CSS, and font files; no user data, character data, or tokens are ever sent to me.

## 2. What Data Is Stored and Where

Persistent application data stays in your browser using standard web storage APIs:

### IndexedDB

- `eve_auth_tokens`: OAuth 2.0 access tokens, refresh tokens, granted `scopes`, and character names keyed by character ID.
  > [!NOTE]
  > Tokens are stored locally as plain JSON records in IndexedDB without application-level encryption. They are isolated to the Clone Bay origin by your browser's Same-Origin Policy.
- ESI response cache: Cached `GET` responses from CCP's ESI endpoints, keyed by the full request URL (`https://esi.evetech.net/...`), respecting HTTP cache headers to minimize network usage.
- `eve_name_cache`: Resolved entity names (character names, corporation names, solar systems, stations, and ship/item types) to avoid redundant lookups.
- SDE cache (`sde_system_*`): Static Data Export solar system names (fetched through the shared ESI client, which also caches `/universe/systems/*` responses in the ESI response cache).
- `eve_notifications_<characterId>`: Retrieved character notifications for alert calculations.
- `eve_wallet_journal_<characterId>`: Legacy wallet journal cache entries (no longer fetched; purged on pilot removal or wipe).

### LocalStorage

- `clonebay-storage`: Cached dashboard character state keyed by character ID (character names, status lights, wallet ISK, SP/skills/PI/industry/war/clone summaries, ship and location/station details, jump clones and fatigue, unread mail subjects in `mailContext`, corporation `structures`, and `lastPolled`).
- `clonebay-settings`: User preferences (wallet alert thresholds, fleet matrix sort/density preferences, and the mock-mode flag).
- `eve-character-config-storage`: Per-character visibility settings, alert threshold overrides, custom role tags, and pilot notes.
- `eve-log-store`: Local client diagnostic logs for in-browser debugging (Bearer tokens, JWTs, OAuth parameters, and sensitive keys are redacted automatically before storage, and native `console.*` output is suppressed in production builds).
- `eve_mock_mode`: Flag toggling local mock fixtures during offline development (Mock Mode runs offline without writing to live IndexedDB, suppresses live `clonebay-storage` and `eve-character-config-storage` writes, and restores live state in-place without reloading when toggled off).

### SessionStorage

- `oauth_state`: Cryptographically random string generated for Cross-Site Request Forgery (CSRF) protection during EVE SSO login, verified before inspecting callback query parameters.
- `code_verifier`: PKCE code verifier generated on your client for token exchange.
- `oauth_pending_target`: Short-lived target pilot metadata used during re-authentication and scope-pack updates to warn if a different EVE character was selected on CCP SSO.
- `oauth_auth_feedback`: One-shot login status message consumed once you return to the cockpit after authentication.
- Callback query parameters are scrubbed immediately from browser history via `history.replaceState`, PKCE `sessionStorage` values are cleared as soon as the login callback finishes (success or failure), and `sessionStorage` is discarded when the browser tab closes.

## 3. Network Requests & Third-Party Services

Clone Bay limits network connections via strict Content Security Policy (CSP) headers. Network requests originating from your browser only connect to:

| Domain | Purpose | Data Transmitted |
| --- | --- | --- |
| `login.eveonline.com` | Official EVE SSO authentication & token refresh | PKCE code exchange, refresh tokens |
| `esi.evetech.net` | Official EVE Swagger Interface (ESI) | Bearer access tokens, game data queries |
| `images.evetech.net` | Official EVE character portraits | Public character IDs |
| Cloudflare Pages | Hosting static web assets | Standard static asset requests (HTML/JS/CSS) |

## 4. Third-Party Hosting and Authentication Providers

Static assets are hosted on Cloudflare Pages; see the [Cloudflare Privacy Policy](https://www.cloudflare.com/privacypolicy/) for details on standard edge access logs. Authentication runs through CCP Games' official EVE SSO service; see the [CCP Games Privacy Policy](https://www.ccpgames.com/privacy-policy).

## 5. Cookies and Tracking

Clone Bay includes no Google Analytics, Sentry, Mixpanel, telemetry scripts, or advertising embeds. It sets no HTTP tracking or session cookies; browser storage (`IndexedDB`, `localStorage`, and `sessionStorage`) is used only to store your local dashboard state and caches.

## 6. How to Wipe Data and Revoke Access

You can clear your stored credentials and character data at any time:

1. Single-pilot removal: Open any pilot in the Pilot Inspector, switch to Config, and click `Remove Pilot` to stop polling, delete that pilot's IndexedDB credentials, notifications, wallet journal, character ESI caches, `eve_name_cache` entry, orphaned corporation structure caches (plus `eve_name_cache`, `/wars/*`, `/universe/systems/*`, `/universe/planets/*`, and `sde_system_*` caches when removing the last pilot), character config, and diagnostic log references (by character ID and name), and reconcile removal across open tabs.
2. Full local browser wipe: Open `/trust` or `/settings` in Clone Bay and click `Wipe All Local Browser Data`. This stops background polling and gates worker restarts while the wipe runs, cancels pending debounced persistence timers, resets all persisted in-memory Zustand stores (`useBoundStore`, `useCharacterConfigStore`, `useLogStore`, and `useSettingsStore`), serialization caches, and active toast/confirmation dialogs, clears `localStorage` and `sessionStorage` in isolated steps (propagating the wipe across open tabs), and clears all IndexedDB entries (including `eve_auth_tokens`, ESI/SDE/name caches, notifications, and wallet journal records).
3. Revoke EVE SSO grants: To invalidate refresh tokens on CCP's side so they cannot be used again, open [Manage Authorized Applications on developers.eveonline.com](https://developers.eveonline.com/authorized-apps), locate Clone Bay (or your personal developer application), and click Revoke.
