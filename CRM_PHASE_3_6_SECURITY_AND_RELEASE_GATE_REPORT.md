# CRM SALES — Phase 3.6 Security & Release Gate Report

**Date:** 2026-12-05  
**Repository:** `/Users/cristianvaduva/Projects/CRM SALES`  
**Supabase Reference:** `mmktsdtuyejqpbvohmep`  
**Cloudflare Worker:** `crm-platform` (`https://crm.cristianvaduva.com`)  
**Vercel Target:** `https://sales.cristianvaduva.com`

---

## A. Executive Verdict

**VERDICT: `READY WITH DOCUMENTED BLOCKERS`**

The Phase 3.5 high-severity build-artifact secret leak has been forensically diagnosed and eliminated from the clean Cloudflare Worker build (`0` secret values across all **893** scanned files in `.open-next/`, `.open-next/cloudflare/next-env.mjs` verified empty, and Wrangler static dry-run passed with exit code `0`).

Three documented non-secret-leak release blockers remain from prior phases:
1. **Authenticated Live Browser UI Walkthrough (`BLOCKED — AUTHENTICATED UI NOT VERIFIED`)**
2. **Legacy TypeScript Diagnostics (`105` pre-existing lines in untouched legacy files/scripts; `ignoreBuildErrors: true` in `next.config.ts`)**
3. **Linux CI Runner & Pending Migration `023` (`VERIFIED COMPATIBLE — NOT EXECUTED`)**

---

## B. Root Cause

Forensic inspection of `@opennextjs/cloudflare` (`1.20.6`) revealed the exact injection mechanism:
1. During `opennextjs-cloudflare build`, `compileEnvFiles()` (`node_modules/@opennextjs/cloudflare/dist/cli/build/open-next/compile-env-files.js`) invokes `extractProjectEnvVars(mode, buildOpts)` (`node_modules/@opennextjs/cloudflare/dist/cli/utils/extract-project-env-vars.js`).
2. `extractProjectEnvVars()` reads `[".env", ".env.{mode}", ".env.local", ".env.{mode}.local"]` from `appPath` and serializes **every variable** (including server-only private credentials like `SUPABASE_SERVICE_ROLE_KEY`, `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID`) as literal JSON exports in `.open-next/cloudflare/next-env.mjs` (`export const production = ...;`).
3. OpenNext's Worker bootstrap (`node_modules/@opennextjs/cloudflare/dist/cli/templates/init.js`) imports `* as nextEnvVars from "./next-env.mjs"`, bundling those values into the Worker output whenever `.env.local` is present in the build directory.

**Secret Classification Table:**
| Variable | Classification | Required at Build Time? | Runtime Injection |
|---|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Public build-time configuration | Yes | Build env + Cloudflare Var |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Public build-time configuration | Yes | Build env + Cloudflare Var |
| `SUPABASE_SERVICE_ROLE_KEY` | **Private runtime secret** | **No** | Cloudflare Worker Secret (`env`) |
| `TELEGRAM_BOT_TOKEN` | **Private runtime secret** | **No** | Cloudflare Worker Secret (`env`) |
| `TELEGRAM_CHAT_ID` | **Private runtime secret** | **No** | Cloudflare Worker Secret (`env`) |
| `CRON_SECRET` | **Private runtime secret** | **No** | Cloudflare Worker Secret (`env`) |

---

## C. Remediation

1. **Production `.env.local` Read Guard ([`src/lib/supabase/admin.ts`](file:///Users/cristianvaduva/Projects/CRM%20SALES/src/lib/supabase/admin.ts)):**
   - Restricted the `.env.local` filesystem fallback to `process.env.NODE_ENV !== 'production'` so production builds/runtimes never attempt to read developer-local `.env.local`.
   - Verified `createAdminClient()` reads `process.env.NEXT_PUBLIC_SUPABASE_URL` and `process.env.SUPABASE_SERVICE_ROLE_KEY` dynamically at call time.
2. **Lazy Per-Request Vault Secret Resolution ([`src/lib/security/vault.ts`](file:///Users/cristianvaduva/Projects/CRM%20SALES/src/lib/security/vault.ts)):**
   - Replaced module-level `const VAULT_SECRET = process.env.SUPABASE_SERVICE_ROLE_KEY || ...` (which froze at Worker startup before Cloudflare's first-request `populateProcessEnv()`) with lazy `getVaultSecret()` evaluated inside `signVaultSession()` and `verifyVaultSession()`.
3. **Wrangler Context Exclusion ([`.wranglerignore`](file:///Users/cristianvaduva/Projects/CRM%20SALES/.wranglerignore)):**
   - Added `.wranglerignore` excluding `.env*`, `.dev.vars*`, `.git/`, `node_modules/`, `tests/`, `scripts/`, `supabase/`, and `*.md` (keeping `!.env.example`).
4. **Regression & Hygiene Tests ([`tests/phase3-6-secret-hygiene.test.ts`](file:///Users/cristianvaduva/Projects/CRM%20SALES/tests/phase3-6-secret-hygiene.test.ts)):**
   - Added 4 automated tests verifying dynamic `createAdminClient()` resolution, production `.env.local` exclusion, lazy vault secret resolution, and `.gitignore`/`.wranglerignore`/client-component secret hygiene.

---

## D. Runtime Secret Architecture

In OpenNext's Cloudflare runtime (`init.js` → `runWithCloudflareRequestContext()` → `populateProcessEnv(url, env)`):
1. On the first incoming request, `populateProcessEnv(url, env)` copies every string binding and Cloudflare Worker Secret from `env` onto `process.env[key] = value` **before** falling back to `nextEnvVars[mode]`.
2. Both `createAdminClient()` and `getVaultSecret()` read `process.env.SUPABASE_SERVICE_ROLE_KEY` dynamically inside request execution (never at module load time in production).
3. **Required External Cloudflare Setup (not executed locally):** Ensure `SUPABASE_SERVICE_ROLE_KEY`, `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID`, and `CRON_SECRET` are configured as **Cloudflare Worker Secrets** on `crm-platform`, and `NEXT_PUBLIC_SUPABASE_URL` / `NEXT_PUBLIC_SUPABASE_ANON_KEY` are provided as build-time public variables without `.env.local` on disk.

---

## E. Build Environment

- Clean isolated build directory `/tmp/cf-phase36-verify` created from `git archive origin/release/cloudflare-workers` + current `src/`, `next.config.ts`, `package.json`, `package-lock.json`, `tsconfig.json`, `postcss.config.mjs`, `.wranglerignore`, and APFS-cloned `node_modules`.
- **Excluded files:** `.env.local`, `.env`, `.env.production`, `.env.production.local`, `.dev.vars` (none present in `/tmp/cf-phase36-verify`; only public `.env.example` existed).
- Build shell exported **only** `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` from `.env.example`.

---

## F. Artifact Scan

Performed an in-memory secret scanner across the complete `/tmp/cf-phase36-verify/.open-next` tree (`worker.js`, `cloudflare/**`, `assets/**`, `server-functions/**`, `middleware/**`, `cache/**`, `.build/**`, manifests, and `.map` files):

| Check | Scope | Result |
|---|---|---|
| Total files scanned | `.open-next/**/*.{js,mjs,cjs,json,html,css,txt,map}` | **`893` files scanned** |
| Private keys checked | `SUPABASE_SERVICE_ROLE_KEY`, `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID` | **`SECRET_VALUE_HITS: []` (0 matches)** |
| `.env*` files in output | Full `.open-next/**` tree | **`ENV_FILES_IN_OUTPUT: []` (0 files)** |
| Private var names in client assets | `.open-next/assets/**` | **`PRIVATE_VARNAME_HITS_IN_ASSETS: []` (0 matches)** |
| Generated env module | `.open-next/cloudflare/next-env.mjs` | `export const production = {}; export const development = {}; export const test = {};` |
| Tracked source JWT scan | `git grep -l "eyJ" src/ tests/ supabase/` | **`NO_JWT_LITERALS_TRACKED`** |

---

## G. Build Verification

- **Runtime:** macOS Darwin `arm64`, **Node.js `v22.23.2`**, `npm 10.9.8` (no local Linux container runtime installed).
- **Clean OpenNext Build (no `--skipNextBuild`, no `.env.local`):**
  - Command: `cd /tmp/cf-phase36-verify && set -a && . ./.env.example && set +a && PATH="/opt/homebrew/opt/node@22/bin:$PATH" HOME=/tmp/cf-phase36-verify npm run build:worker`
  - Exit Code: **`0`** (`13s`), `54/54` routes, `Worker saved in .open-next/worker.js`
- **Wrangler Static Dry-Run:**
  - Command: `npx wrangler deploy .open-next/worker.js --config wrangler.jsonc --dry-run --outdir /tmp/cf-phase36-verify/.wrangler-dry-run`
  - Exit Code: **`0`**, `88` assets, `17732.02 KiB` / `3632.07 KiB` gzipped, bindings `WORKER_SELF_REFERENCE`, `IMAGES`, `ASSETS` verified.
- Temporary `/tmp/cf-phase36-verify` directory was removed after verification.

---

## H. Regression Results

| Check | Result |
|---|---|
| `npm test` | **PASS** — `15/15` test files, **`88/88`** tests passed (`0` failed, `0` skipped) |
| `npx eslint` (Phase 3.6 files) | **PASS** — `0` errors (`1` pre-existing unused-param warning `_declaredMime` at `vault.ts:231`) |
| `npx tsc --noEmit` | **`105`** pre-existing lines in untouched legacy files/scripts; **`0` errors** in Phase 1–3.6 files |
| `npx next build --webpack` | **PASS** — Exit `0`, `54/54` routes |
| `npm run build:worker` (Node `v22.23.2`, clean env) | **PASS** — Exit `0`, `.open-next/worker.js` |
| `wrangler deploy .open-next/worker.js --dry-run` | **PASS** — Exit `0`, `88` assets |

---

## I. Secret Exposure Assessment

- **Finding:** The Phase 3.5 `SUPABASE_SERVICE_ROLE_KEY` occurrence in `.open-next/cloudflare/next-env.mjs` occurred **strictly in a temporary local directory (`/tmp/cf-phase35-verify`)** created during Phase 3.5 local verification and deleted at the end of Phase 3.5.
- **Git & Asset Evidence:** `.env.local` is ignored by `.gitignore` and `.wranglerignore`, has **0** tracked files (`git ls-files .env*` empty), and `0` occurrences in `.open-next/assets/`.
- **Rotation Recommendation:** Because the Phase 3.5 artifact was **local-only and never committed, pushed, uploaded, or deployed**, emergency rotation is **not triggered by Phase 3.5**. However, if any prior historical Cloudflare deployment was ever built from a directory containing `.env.local`, rotating `SUPABASE_SERVICE_ROLE_KEY` in Supabase and Cloudflare Worker Secrets is recommended as standard defense-in-depth upon separate user approval.

---

## J. Production Safety

Confirmed for Phase 3.6:
- **Zero** production deployments performed.
- **Zero** production database mutations performed.
- **Zero** migrations executed (`023_harden_create_insurance_client_full_cnp.sql` remains unexecuted).
- **Zero** production secret rotations or Cloudflare secret changes performed.
- **Zero** Git commits or pushes performed.

---

## K. Remaining Blockers

1. **Authenticated Live UI Acceptance (`BLOCKED — AUTHENTICATED UI NOT VERIFIED`):** Requires manual verification in an authenticated browser session on preview/staging.
2. **Legacy TypeScript Diagnostics (`105` lines, `ignoreBuildErrors: true`):** Pre-existing implicit-`any`/script errors in untouched legacy files remain outside Phase 1–3.6 scope.
3. **Linux CI Verification & Migration `023`:** Local machine lacks Docker/Linux container runtime (`npm run build:worker` verified on macOS Node `v22.23.2`); Migration `023` awaits separate approval.
