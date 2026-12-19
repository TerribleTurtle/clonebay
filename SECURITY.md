<!-- markdownlint-disable MD013 -->
# Security Policy

Clone Bay is a browser-only EVE Online dashboard I maintain as a solo developer. Because EVE SSO tokens live in your browser's IndexedDB rather than on a server, keeping client-side storage isolated and locked down is my top security priority.

## Supported Versions

Security updates and patches are applied to the active development branch and published releases.

| Version | Supported |
| --- | --- |
| Latest release (`main` branch) | :white_check_mark: |
| Older releases | :x: |

Please ensure you are using the most recent build or deployment of Clone Bay.

## Reporting a Vulnerability

If you discover a security vulnerability in Clone Bay, please report it privately rather than opening a public issue.

1. Navigate to the **Security** tab of the repository on GitHub.
2. Select **Report a vulnerability** to open a Private Vulnerability Advisory.
3. Provide a detailed summary of the vulnerability, including:
   - A description of the issue and potential impact.
   - Clear step-by-step instructions or Proof of Concept (PoC) to reproduce the vulnerability.
   - Affected browser(s) and environment details.

I aim to acknowledge reports within 48 hours and will coordinate a fix and disclosure directly on the advisory.

> [!IMPORTANT]
> Please do NOT file public GitHub issues for undisclosed security vulnerabilities.

## Scope

In-scope issues cover Clone Bay's client-side code and browser storage:

- Client-side token, storage, and worker boundary integrity: Storage, retrieval, and strict Zod runtime validation of EVE SSO tokens, persisted records across IndexedDB (`eve_auth_tokens`, caches, notifications, and wallet journals), `localStorage` envelopes, and Web Worker `MessageEvent` discriminated unions (`src/schemas/worker.ts`), including monotonic poll generation guards, Web Locks (`navigator.locks`) refresh coordination, cross-tab rotating `refresh_token` recovery, deletion-safe updates (`updateExistingCharacter`), trusted `https://esi.evetech.net/` origin enforcement, and defensive token redaction in `logger.ts`.
- PKCE flow integrity: OAuth 2.0 PKCE (`code_verifier`, `code_challenge`, state-first `oauth_state` verification prior to evaluating `?error` / `?error_description`, immediate callback query scrubbing via `history.replaceState` + `router.replace`, and shared JWT `iss`, `aud`/`azp`, `exp`, and `sub` claim validation on both authorization-code exchange and token refresh).
- XSS and Content Security Policy: Bypasses of static security headers (`Cross-Origin-Opener-Policy`, `Strict-Transport-Security`, fail-closed `public/_headers` CSP sentinel replacement, per-route SHA-256 script hashes, `form-action 'none'`, and deploy-time `--assert` checks) or injection bugs that could expose client-side storage.
- Data wipe and per-pilot deletion integrity: Failure of per-character removal (`CharacterService.removeAndReload` and cross-tab `storageReconciler`) to purge removed pilot logs, orphaned corporation structure caches, and raced IndexedDB writes; failure of Mock Mode isolation (`toggleMockMode`); or failure of the in-app wipe (`useDataWipe`, `BrowserStorageService`, and `StatePersistenceService`) to stop workers, cancel pending persistence writes, reset in-memory Zustand stores and serialization caches, isolate `localStorage` and `sessionStorage` clearing across open tabs, and purge IndexedDB credentials and cached state.
- Client-side data exfiltration: Any unexpected network requests leaking user credentials or character data to third-party endpoints.

## Out of Scope

External services and local host compromise are outside this repository's scope:

- CCP Games infrastructure and ESI: Bugs in CCP's EVE Swagger Interface, server downtime, or ESI data discrepancies. Report those via [developers.eveonline.com](https://developers.eveonline.com).
- CCP EVE SSO: Issues inside CCP's OAuth authorization servers (`login.eveonline.com`). Report those through CCP's [Vulnerability Disclosure Policy](https://developers.eveonline.com).
- Compromised host environment: Local machine malware, malicious browser extensions, or physical access to an unlocked machine.
- Third-party hosting provider: Infrastructure vulnerabilities in Cloudflare Pages or Cloudflare's edge network (report directly to Cloudflare).
