<!-- markdownlint-disable MD013 -->
# Clone Bay

A web dashboard I built with Next.js and Tailwind CSS so I can check on several EVE Online characters without alt-tabbing between clients.

> [!NOTE]
> **Unofficial Fan Project Callout**: Clone Bay is an unofficial, community-created open-source fan project. It is not affiliated with, endorsed by, or sponsored by CCP Games. All EVE Online assets and intellectual property belong to CCP hf. See the [Legal Notice](#legal--ccp-games-notice) below.

---

## The Problem

Running multiple EVE Online accounts usually means cycling through client logins just to check skill queues, PI extractors, and industry jobs. Most existing tools are either desktop utilities or alliance web stacks that need their own server and database.

## The Solution

Clone Bay shows a read-only overview of all your characters on one page: skill queues, industry jobs, PI extractors and other timers. It reads this from ESI, so you don't need to be logged in to the game.

### Core Features

- Multi-character EVE SSO using OAuth 2.0 PKCE (state-first callback verification with immediate URL query scrubbing, plus shared JWT `iss`, `aud`/`azp`, `exp`, and `sub` claim validation across login and token refresh; no client secret stored or needed). Coordinates cross-tab rotating refresh tokens via Web Locks and surfaces per-character `OAuth Session Expired` re-authentication banners while keeping last-known cached telemetry visible.
- Traffic light dashboard with Green, Yellow, and Red status per character across queues, jobs, and alerts.
- Timers and character telemetry:
  - Skill queues: training progress, completion times, and empty queue warnings.
  - Planetary Interaction (PI): extractor cycle tracking and program expiration alerts.
  - Industry jobs: manufacturing, research, and invention job states and completion countdowns.
  - Character overview: jump fatigue, clone locations, current ship and location, wallet balance, notifications, and structure status.
- Static Single Page Application (SPA) that runs in your browser with no backend.

---

## Privacy Model & Architecture

Clone Bay has no central servers, no user accounts, and no database:

- All authentication and game data queries go directly from your browser to CCP Games' official endpoints:
  - `https://login.eveonline.com`: EVE SSO authentication and token refresh.
  - `https://esi.evetech.net`: EVE Swagger Interface (ESI) game data.
  - `https://images.evetech.net`: Character portraits.
- Client-side storage stays inside your browser:
  - `eve_auth_tokens` (IndexedDB): Access and refresh tokens stored locally as plain JSON and isolated by the browser's Same-Origin Policy (no application-level encryption).
  - ESI response cache (IndexedDB): Cached `GET` API responses keyed by the full request URL (`https://esi.evetech.net/...`) to respect CCP cache headers; non-`GET` requests such as `POST /latest/universe/names/` bypass URL caching and merge resolved names atomically into `eve_name_cache`.
  - Name, SDE, and character caches (IndexedDB): Entity names (`eve_name_cache`), Static Data Export solar system names (`sde_system_*`, fetched via the shared ESI client alongside `/universe/systems/*` response cache entries), notifications (`eve_notifications_<characterId>`), and wallet journal entries (`eve_wallet_journal_<characterId>`).
  - Local UI preferences & cached state (`localStorage`): User settings (`clonebay-settings`, `eve_mock_mode`), dashboard character state (`clonebay-storage`, holding character names, status lights, ISK/SP/ship/location/clones/fatigue summaries, `mailContext`, `structures`, and `lastPolled`), character config (`eve-character-config-storage`), and diagnostics (`eve-log-store`, with automatic redaction of Bearer tokens, JWTs, OAuth parameters, and sensitive keys). Persisted `localStorage` envelopes, IndexedDB records, and Web Worker `MessageEvent` payloads are validated against strict Zod schemas at runtime. Mock Mode runs isolated from live IndexedDB caches, live portrait requests, and live SDE lookups.
  - Ephemeral PKCE parameters (`sessionStorage`): `oauth_state` and `code_verifier`, verified before evaluating OAuth callback errors and purged along with callback URL query parameters as soon as login completes or fails.
- Static Security Headers & Content Security Policy: `public/_headers` ships `Cross-Origin-Opener-Policy: same-origin`, `Strict-Transport-Security`, and a fail-closed `default-src 'none'` CSP sentinel. During `npm run build`, `scripts/csp-hashes.mjs` replaces the sentinel with SHA-256 hashes for each inline Next.js bootstrap script per route (no `'unsafe-eval'`, no `'unsafe-inline'` for scripts, `base-uri 'none'`, `form-action 'none'`, and `upgrade-insecure-requests`), and `npm run deploy:prod` asserts the generated CSP rules and recursively flattens Windows `__next.*` static-export paths before deployment.
- Per-pilot removal & terminal wipe: Removing an individual character stops polling, deletes that character's IndexedDB credentials, notifications, wallet journal, character ESI caches, orphaned corporation structure caches (plus `eve_name_cache`, `/wars/*`, `/universe/systems/*`, and `sde_system_*` caches when removing the last pilot), character config, and diagnostic log entries across open tabs. A full wipe control (`/trust`, `/settings`, and the legacy domain notice) stops background polling, cancels pending debounced persistence writes, resets all in-memory Zustand stores and serialization caches, clears `localStorage` and `sessionStorage` in isolated steps (broadcasting a cross-tab clear event so sibling tabs also stop polling and re-clear IndexedDB), and clears stored IndexedDB tokens and caches.
- Zero telemetry: No Google Analytics, Sentry, tracking scripts, or tracking cookies are included.

For full details, see the [Privacy Policy](PRIVACY.md) and [Security Policy](SECURITY.md).

---

## Local Development Setup

### Prerequisites

- Node.js v22.12.0 or higher (enforced in `package.json` `engines`, matching CI and Vite 8)
- npm v10 or higher

### 1. Clone & Install Dependencies

```bash
git clone https://github.com/TerribleTurtle/clonebay.git
cd clonebay
npm install
```

### 2. Register an EVE Developer Application

To use EVE SSO locally, register an application on CCP's developer portal:

1. Visit [developers.eveonline.com](https://developers.eveonline.com/applications) and log in.
2. Click Create Application.
3. Set a name (e.g. `Clone Bay Local Dev`).
4. Set Connection Type to `Authentication & API Access`.
5. Set Callback URL to `http://localhost:3006/auth/callback`.
6. Enable PKCE (no `client_secret` is generated or needed).
7. Select the 15 OAuth scopes below:
   - `esi-skills.read_skillqueue.v1`
   - `esi-skills.read_skills.v1`
   - `esi-industry.read_character_jobs.v1`
   - `esi-planets.manage_planets.v1`
   - `esi-wallet.read_character_wallet.v1`
   - `esi-location.read_location.v1`
   - `esi-clones.read_clones.v1`
   - `esi-characters.read_fatigue.v1`
   - `esi-location.read_ship_type.v1`
   - `esi-mail.read_mail.v1`
   - `esi-contracts.read_character_contracts.v1`
   - `esi-markets.read_character_orders.v1`
   - `esi-characters.read_notifications.v1`
   - `esi-characters.read_corporation_roles.v1`
   - `esi-corporations.read_structures.v1`
8. Save the application and copy your Client ID.

### 3. Configure Environment Variables

Copy the example configuration file:

```bash
cp .env.example .env
```

Open `.env` and set your Client ID:

```env
NEXT_PUBLIC_EVE_CLIENT_ID=your_client_id_here
```

*(Optional)* If you use a non-default callback URL, set `NEXT_PUBLIC_EVE_CALLBACK_URL`.

### 4. Run Development Server

```bash
npm run dev
```

Open [http://localhost:3006](http://localhost:3006) in your browser.

---

## Quality & Verification Commands

Clone Bay enforces strict architectural standards, TypeScript type-checking, and mock fixture validation:

| Command | Description |
| --- | --- |
| `npm run verify` | Runs the full preflight suite (type-check, verify-mocks, lint, test:core, deps:check) |
| `npm run type-check` | TypeScript compiler check without emitting output (`tsc --noEmit`) |
| `npm run lint` | ESLint verification across `src`, `tests`, and `scripts` with strict architectural boundary rules |
| `npm run test:core` | Runs unit and core logic test suite via Vitest (`vitest run`) |
| `npm run test:coverage` | Runs unit and core tests with V8 coverage thresholds (`vitest run --coverage`, enforced in CI) |
| `npm run verify-mocks` | Validates all mock test fixtures against strict Zod schemas |
| `npm run deps:check` | Verifies architectural module boundaries via Dependency Cruiser |

Before opening a pull request, ensure `npm run verify` passes with exit code `0`. See [CONTRIBUTING.md](CONTRIBUTING.md) for contribution guidelines.

---

## Deployment

Clone Bay is built as a static Single Page Application (`output: 'export'`):

1. Build the static export:

   ```bash
   npm run build
   ```

   Static HTML, CSS, and JS assets are emitted into the `out/` directory.

2. Deploy to Cloudflare Pages:
   Pushes to `main` automatically build `out/` (including per-route CSP hashes in `out/_headers`) and deploy to Cloudflare Pages via GitHub Actions (`.github/workflows/deploy.yml`).

   For manual local deployments via Wrangler (including the Windows static-export path fix):

   ```bash
   npm run deploy:prod
   ```

   The live app is hosted at [https://clonebay.terribleturtles.dev](https://clonebay.terribleturtles.dev). During the domain transition, the legacy `clonebay.app` host shows a migration notice so returning users can wipe old browser data and move over cleanly.

---

## How this is built

AI writes the code; I handle the design, testing, and maintenance.

---

## License

Clone Bay is licensed under the [MIT License](LICENSE).

```text
Copyright (c) 2026 TerribleTurtles
```

---

## Legal & CCP Games Notice

EVE Online and the EVE logo are the registered trademarks of CCP hf. All rights are reserved worldwide. All other trademarks are the property of their respective owners. EVE Online, the EVE logo, EVE and all associated logos and designs are the intellectual property of CCP hf. All artwork, screenshots, characters, vehicles, storylines, world facts or other recognizable features of the intellectual property relating to these trademarks are likewise the intellectual property of CCP hf. CCP hf. has granted permission to Clone Bay to use EVE Online and all associated logos and designs for promotional and information purposes on its website but does not endorse, and is not in any way affiliated with, Clone Bay. CCP is in no way responsible for the content on or functioning of this website, nor can it be liable for any damage arising from the use of this website.
