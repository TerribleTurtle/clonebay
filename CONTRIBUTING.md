<!-- markdownlint-disable MD013 -->
# Contributing to Clone Bay

Thanks for checking out Clone Bay. I built this as an open-source, browser-only dashboard to keep track of multiple EVE Online characters without cycling game clients.

Bug fixes, docs cleanups, and focused feature PRs are welcome. Please read through the setup and guardrails below before opening a pull request.

## Development Setup

### 1. Prerequisites

- Node.js v22.12.0 or higher (enforced via `package.json` `engines`, matching CI and Vite 8).
- npm v10 or higher.

### 2. Installation

Clone the repository and install dependencies:

```bash
git clone https://github.com/TerribleTurtle/clonebay.git
cd clonebay
npm install
```

### 3. Environment Configuration

Copy the example environment file:

```bash
cp .env.example .env
```

To authenticate against the live ESI API during local development, register a free application at [developers.eveonline.com](https://developers.eveonline.com/applications):

- Application type: Web or Native (PKCE)
- Callback URL: `http://localhost:3006/auth/callback`
- Scopes: Select the required scopes listed in `src/auth/esiAuth.ts` (or see [README.md](README.md#local-development-setup))

Set your Client ID in `.env`:

```env
NEXT_PUBLIC_EVE_CLIENT_ID=your_client_id_here
```

### 4. Running the Dev Server

Start the Vite development server:

```bash
npm run dev
```

Open [http://localhost:3006](http://localhost:3006) in your browser.

## Quality Gates & Verification

All checks must pass before opening a PR. Run the full preflight script locally:

```bash
npm run verify
```

`npm run verify` runs five checks in order, and each must exit `0`:

1. `npm run type-check` (`tsc --noEmit`)
2. `npm run verify-mocks` (`tsx scripts/verify-mocks.ts`)
3. `npm run lint` (`eslint src tests scripts`)
4. `npm run test:core` (`vitest run`; CI runs `npm run test:coverage` to enforce threshold coverage)
5. `npm run deps:check` (`depcruise src`)

## Architecture & Code Conventions

- Static Vite SPA: Built as a client-only Vite + React 19 Single Page Application (`dist/`). Components and workers make direct CORS `fetch` calls to ESI. Server-side features (`src/api/`, `"use server"`, server proxies) are banned.
- PKCE only, zero secrets: EVE SSO access and refresh tokens live exclusively in client-side IndexedDB (`eve_auth_tokens`). `EVE_CLIENT_SECRET` is banned.
- Strict TypeScript: `any` and unsafe `as` type assertions (except `as const`) are prohibited.
- Fail loudly: Never swallow exceptions in empty `catch` blocks. Log failures with `logger.error` or re-throw so the UI displays the error state rather than silently stale data.
- Zod as single source of truth: All ESI, environment, configuration, persisted storage/cache, and Web Worker message schemas enforce `z.object({...}).strict()`, and TypeScript types are derived via `z.infer<typeof Schema>`. Persisted `localStorage` envelopes, IndexedDB reads, and Worker `MessageEvent` payloads are validated at runtime.
- Pure Zustand stores: Stores hold state only. Mixing I/O operations (`IndexedDB`/`idb-keyval`, `localStorage`, `sessionStorage`) or DOM/browser mutations (`window.location`) inside `src/store/`, `src/hooks/`, `src/routes/`, or `src/components/` is blocked by ESLint; keep side effects in repositories or services.
- EVE NeoCom aesthetic: Sharp corners (`rounded-none` / `rounded-sm`), deep blacks (`bg-zinc-950`), amber/cyan status accents, and technical typography. Generic soft Tailwind tokens (`rounded-full`, `rounded-[...]`, soft shadows, generic grays/opacity variants, and unmanaged gradients) are blocked by ESLint.

## Testing & The Real-Fixture Rule

I use test-driven development for core domain logic (such as threshold math and skill queue calculations).

- Real mock data only: Never invent synthetic mock objects. Copy mock payloads from live ESI API responses, official CCP documentation, or the SDE.
- Clone hydrated fixtures: Never construct partial ESI objects inline in tests. Import a base fixture from `tests/fixtures/` (such as `mockSkillQueue[0]`) and merge specific property overrides.
- Fixture validation: Every JSON fixture in `tests/fixtures/` must validate against its Zod schema via `npm run verify-mocks`.
- Exact zero boundary: Time-based status calculations must test `finish_date === nowMs` explicitly to prevent off-by-one bugs.

## Pull Request Guidelines

1. Use descriptive branch names (`feat/industry-timer`, `fix/skill-sp-calc`, `docs/readme-update`).
2. Follow conventional commit subjects (`feat: ...`, `fix: ...`, `docs: ...`, `test: ...`).
3. Confirm `npm run verify` and `npm run build && node scripts/verify-dist.mjs` exit `0` locally before pushing.
4. Fill out [`.github/PULL_REQUEST_TEMPLATE.md`](.github/PULL_REQUEST_TEMPLATE.md) when opening your pull request.
