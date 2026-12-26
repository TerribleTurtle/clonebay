<!-- markdownlint-disable MD013 -->
# Clone Bay

A zero-install, browser-only "chore radar" for EVE Online multiboxers (3-15+ alts). Check skill queues, planetary extraction timers, industry jobs, and wallet alerts across all your characters in one tab without alt-tabbing between clients or handing tokens to a third-party server.

Live App: [clonebay.terribleturtles.dev](https://clonebay.terribleturtles.dev) (opens directly into an interactive 6-pilot cockpit preview with zero login)

> [!NOTE]
> **Unofficial Fan Project Callout**: Clone Bay is an unofficial, community-created open-source fan project. It is not affiliated with, endorsed by, or sponsored by CCP Games. All EVE Online assets and intellectual property belong to CCP hf. See the [Legal Notice](#legal--ccp-games-notice) below.

---

## Visual Preview (Live Cockpit Preview)

### Ops Desk (24h/72h Expiry Timeline, Action Queue & Docked Inspector)

Edge-to-edge EVE NeoCom cockpit with a vertical left NeoCom rail, top fleet telemetry strip (severity filters, search, Total ISK, Total SP, clickable Next Expiry), interactive 24H/72H expiry timeline, grouped action queue, and persistent split-pane Pilot Inspector with inline role tags and notes.

![Clone Bay Ops Desk showing 24h expiry timeline, grouped action queue, and docked pilot inspector](docs/screenshots/demo-ops.png)

### PI Colonies Board

Cross-alt Planetary Interaction board with Expired / under-4h / under-24h / Healthy KPI filters, urgency or pilot grouping, and live extractor depletion bars.

![Clone Bay PI Colonies board showing cross-alt extractor depletion bars and urgency buckets](docs/screenshots/demo-pi.png)

### Fleet Matrix

Dense full-viewport multibox matrix with custom role tags, active ship and system, skill/PI/industry telemetry lights, jump clones, fatigue timers, wallet balances, and next-expiry countdowns.

![Clone Bay Fleet Matrix showing multibox pilots, role tags, telemetry lights, and docked inspector](docs/screenshots/demo-matrix.png)

---

## Why Clone Bay (and What It Is Not)

Running multiple EVE accounts usually means cycling through clients just to see which PI extractor went dormant, whose skill queue ran dry, or which industry slot finished. Most existing tools are either desktop utilities or alliance web stacks that require their own server and database.

Clone Bay is built to answer one question in five seconds from any browser tab: which alt needs attention right now?

### Core Features

- Full-viewport EVE NeoCom Cockpit: Top workbench navigation with `1`-`3` keyboard switching on workbench routes, top fleet telemetry strip (Red/Yellow/Green filters, `/` search, Total ISK, Total SP, clickable Next Expiry), and a `(N!) Clone Bay` browser tab alert badge.
- Dedicated cross-alt workbenches: Ops Desk (24H/72H expiry timeline and grouped Action Needed Now / Next 4 Hours / Next 24 Hours / Nominal queue), Fleet Matrix (dense sortable table with role tags, ship/system, clones, fatigue, wallet, and timers), PI Colonies (urgency KPIs, urgency/pilot grouping, and extractor depletion bars), and Industry & Skills (active jobs, idle-slot alerts, and fleet skill queues with SP/hr).
- Docked Pilot Inspector: Persistent right split-pane on desktop (`>=1024px`) and native `<dialog>` sheet on mobile, with inline editable Role Tags and Notes, `J`/`K` pilot stepping, live 1-second countdowns, per-pilot visibility and wallet overrides, confirmed pilot removal, and scope-pack controls.
- Instant live-cockpit preview: First-time visitors land directly inside the interactive cockpit using a pure in-memory 6-pilot Demo Fleet snapshot with zero writes to `localStorage` or `IndexedDB`. Click Run Live Demo Worker for polling demo mode, or Connect with EVE SSO to replace the preview with live pilots.
- Progressive OAuth scopes (per pilot): Start small and add scopes per character only if you want them:
  - Core Chores (Default, 7 scopes): Skill queue, skills, industry jobs, planetary interaction (`esi-planets.manage_planets.v1` - CCP does not offer a `read_planets` scope name; ESI PI endpoints are strictly read-only), wallet balance, jump clones, and jump fatigue.
  - Intel & Comms (Opt-in, 5 scopes): Current location, active ship, unread mail, contracts, and market orders.
  - Corp Director (Opt-in, 3 scopes): Corporation roles, structure fuel/vulnerability timers, and war notifications.
  - Background polling checks each pilot's granted JWT `scp` claim before issuing authenticated ESI calls so locked optional panels never trigger 403 error-limit cascades. Re-authenticating an expired pilot opens a scope-pack picker so you can keep current packs or downgrade to Core Chores only.
- Off-thread ESI polling & multi-tab PKCE: OAuth 2.0 PKCE (state-first callback verification, URL query scrubbing, shared JWT claim validation, Web Locks cross-tab refresh token coordination) plus a dedicated ES module Web Worker that respects ETag/`Expires` caches, `X-ESI-Error-Limit-Remain`, 429/5xx backoff, and EVE's daily downtime (11:00-11:15 UTC).

### Explicit Non-Goals

Clone Bay stays intentionally focused and does not try to replace:

- Multi-year skill-plan optimizers (use EVEMon).
- Full asset, inventory, or net-worth accounting suites (use jEveAssets).
- Server-backed offline Discord or mobile push alerts (those require storing your tokens on a remote server, which Clone Bay refuses to do).

---

## OpSec & Privacy Model ("Verify, Don't Trust")

Clone Bay has no backend server, user accounts, central token database, or analytics:

- Direct-to-CCP traffic only: Every auth flow and game data request goes straight from your browser to CCP Games' official endpoints:
  - `https://login.eveonline.com`: EVE SSO PKCE authentication and token refresh.
  - `https://esi.evetech.net`: EVE Swagger Interface (ESI) game data.
  - `https://images.evetech.net`: Character portraits.
- Browser-enforced static CSP: `public/_headers` ships `Cross-Origin-Opener-Policy: same-origin`, `Strict-Transport-Security`, and a static `script-src 'self'` Content Security Policy (no `'unsafe-eval'`, no `'unsafe-inline'` for scripts, `connect-src 'self' https://esi.evetech.net https://login.eveonline.com`, `worker-src 'self'`, `base-uri 'none'`, `form-action 'none'`, and self-hosted `@fontsource` fonts). `vite preview` loads the same `public/_headers` block locally, and `node scripts/verify-dist.mjs` checks every build in CI to confirm root-relative `/...` script paths, zero inline scripts, valid `_headers`, and no `dist/404.html`.
- Client-side storage stays in your browser:
  - `eve_auth_tokens` (IndexedDB): Access and refresh tokens plus granted scope lists stored locally as plain JSON and isolated by the browser's Same-Origin Policy (no application-level encryption).
  - ESI, name, SDE, and notification caches (IndexedDB): Cached `GET` ESI responses keyed by full URL, `eve_name_cache`, `sde_system_*`, and `eve_notifications_<characterId>` (legacy `eve_wallet_journal_<characterId>` entries are no longer fetched and are purged on pilot removal or wipe).
  - Local preferences & cached dashboard state (`localStorage`): `clonebay-settings`, `clonebay-storage`, `eve-character-config-storage` (per-pilot visibility, overrides, role tags, and notes), `eve-log-store` (with automatic token/JWT redaction), and `eve_mock_mode`. Persisted envelopes, IndexedDB records, and Web Worker messages are validated with strict Zod schemas at runtime. Preview mode writes nothing to browser storage, and Demo Worker mode suppresses live `clonebay-storage` and `eve-character-config-storage` writes while isolating IndexedDB and name/ESI lookups.
  - Ephemeral PKCE parameters (`sessionStorage`): `oauth_state`, `code_verifier`, `oauth_pending_target`, and one-shot `oauth_auth_feedback`, purged alongside callback URL query parameters as soon as login completes or fails.
- Per-pilot removal & full local kill-switch: Removing a pilot purges that character's tokens, caches, orphaned structure caches, config, and logs across open tabs. Full local wipes on `/trust` and `/settings` stop polling, cancel pending persistence writes, reset all in-memory stores, and clear `IndexedDB`, `localStorage`, and `sessionStorage` across open tabs. You can also revoke tokens on CCP's side anytime via [developers.eveonline.com/authorized-apps](https://developers.eveonline.com/authorized-apps).
- Zero telemetry: No Google Analytics, Sentry, tracking scripts, or tracking cookies.

You can verify all of this in 30 seconds on [/trust](https://clonebay.terribleturtles.dev/trust) or in your browser's DevTools Network and Application tabs. For full details, see [PRIVACY.md](PRIVACY.md) and [SECURITY.md](SECURITY.md).

---

## How This Is Built (AI Transparency)

AI coding tools write most of the code; I own the product design, EVE domain choices, security boundaries, testing, and ongoing maintenance.

Rather than asking anyone to take that on faith, the architecture is designed to keep the trust surface small and verifiable: no backend server to store or leak tokens, a browser-enforced `script-src 'self'` CSP locking network egress to CCP only, minimal opt-in OAuth scopes, MIT-licensed source code in this repository, and 540+ automated tests plus dist/CSP verification running in CI.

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
3. Set a name (for example, `Clone Bay Local Dev`).
4. Set Connection Type to `Authentication & API Access`.
5. Set Callback URL to `http://localhost:3006/auth/callback`.
6. Enable PKCE (no `client_secret` is generated or needed).
7. Select the 15 scopes supported across the three scope packs (Clone Bay requests only the packs you enable per character):
   - Core Chores (Default, 7 scopes):
     - `esi-skills.read_skillqueue.v1`
     - `esi-skills.read_skills.v1`
     - `esi-industry.read_character_jobs.v1`
     - `esi-planets.manage_planets.v1` *(CCP does not offer a `read_planets` scope name; ESI PI endpoints are strictly read-only)*
     - `esi-wallet.read_character_wallet.v1`
     - `esi-clones.read_clones.v1`
     - `esi-characters.read_fatigue.v1`
   - Intel & Comms (Opt-in, 5 scopes):
     - `esi-location.read_location.v1`
     - `esi-location.read_ship_type.v1`
     - `esi-mail.read_mail.v1`
     - `esi-contracts.read_character_contracts.v1`
     - `esi-markets.read_character_orders.v1`
   - Corp Director (Opt-in, 3 scopes):
     - `esi-characters.read_corporation_roles.v1`
     - `esi-corporations.read_structures.v1`
     - `esi-characters.read_notifications.v1`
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

Clone Bay is built as a static Vite Single Page Application:

1. Build and verify the static bundle:

   ```bash
   npm run build && node scripts/verify-dist.mjs
   ```

   Static HTML, CSS, JS, and self-hosted font assets are emitted into the `dist/` directory.

2. Deploy to Cloudflare Pages:
   Pushes to `main` automatically build and verify `dist/` and deploy to Cloudflare Pages via GitHub Actions (`.github/workflows/deploy.yml`).

   For manual local deployments via Wrangler:

   ```bash
   npm run deploy:prod
   ```

   The live app is hosted at [https://clonebay.terribleturtles.dev](https://clonebay.terribleturtles.dev). During the domain transition, the legacy `clonebay.app` host shows a migration notice so returning users can wipe old browser data and move over cleanly.

---

## License

Clone Bay is licensed under the [MIT License](LICENSE).

```text
Copyright (c) 2026 TerribleTurtles
```

---

## Legal & CCP Games Notice

EVE Online and the EVE logo are the registered trademarks of CCP hf. All rights are reserved worldwide. All other trademarks are the property of their respective owners. EVE Online, the EVE logo, EVE and all associated logos and designs are the intellectual property of CCP hf. All artwork, screenshots, characters, vehicles, storylines, world facts or other recognizable features of the intellectual property relating to these trademarks are likewise the intellectual property of CCP hf. CCP hf. has granted permission to Clone Bay to use EVE Online and all associated logos and designs for promotional and information purposes on its website but does not endorse, and is not in any way affiliated with, Clone Bay. CCP is in no way responsible for the content on or functioning of this website, nor can it be liable for any damage arising from the use of this website.
