# CRM SALES — Production Release Report
## Ghergu Celina Client & Travel Policy Visibility Fix

**Date:** 2026-12-05  
**Repository:** `/Users/cristianvaduva/Projects/CRM SALES`  
**Supabase Production Project:** `mmktsdtuyejqpbvohmep`  
**Vercel Production:** `https://sales.cristianvaduva.com`  
**Cloudflare Production:** `https://crm.cristianvaduva.com`

---

## 1. Executive Release Status

**DEPLOYED TO BOTH PRODUCTION TARGETS (`sales.cristianvaduva.com` & `crm.cristianvaduva.com`); HTTP SMOKE CHECKS & SECURITY HEADERS VERIFIED; AUTHENTICATED BROWSER UI VERIFICATION BLOCKED**

---

## 2. Scoped Git Commits & Pushes

Only the two approved files were committed on each target branch (`2 files changed, 466 insertions(+), 6 deletions(-)`):
- `src/lib/db/insurance-isolated.ts`
- `tests/gherghu-celina-insurance-visibility.test.tsx`

| Target | Branch | Base Commit | Release Commit | Push Result |
|---|---|---|---|---|
| **Vercel** | `origin/main` | `b43be9a` | `8da28d4` | `b43be9a..8da28d4 HEAD -> main` (**VERIFIED**) |
| **Cloudflare Workers** | `origin/release/cloudflare-workers` | `2b78c2c` | `b980105` | `2b78c2c..b980105 HEAD -> release/cloudflare-workers` (**VERIFIED**) |

All pre-existing uncommitted local changes in `/Users/cristianvaduva/Projects/CRM SALES` were preserved untouched via isolated temporary worktrees (removed cleanly after deployment).

---

## 3. Production Build & Deployment Results

### Target 1 — Vercel (`https://sales.cristianvaduva.com`)
- **Pre-deploy local checks (documented & verified on identical worktree):** `npm test` (`44/44`), `npx eslint` (`0` errors), `npx tsc --noEmit` (`0` errors in scoped files), `npx next build --webpack` (`58/58` routes).
- **Deployment Command:** `npx vercel deploy --prod --yes` (linked to `cristian-vaduva/sales`).
- **Deployment ID / Inspect:** `6vMjGHHdzHE3RAkgV212Kb8STu7R` (`https://vercel.com/cristian-vaduva/sales/6vMjGHHdzHE3RAkgV212Kb8STu7R`)
- **Production URL:** `https://sales-5y5qxj3ss-cristian-vaduva.vercel.app`
- **Production Alias:** `https://sales.cristianvaduva.com` (`✓ Ready in 23s`) — **VERIFIED**
- *(Note: An initial deployment from the unlinked temp directory created `crm-vercel-release` before linking `.vercel` to `cristian-vaduva/sales` and deploying `6vMjGHHdzHE3RAkgV212Kb8STu7R` to `sales.cristianvaduva.com`.)*

### Target 2 — Cloudflare Workers (`https://crm.cristianvaduva.com`)
- **Build Command:** `PATH="/opt/homebrew/opt/node@22/bin:$PATH" npm run build:worker` (`opennextjs-cloudflare build`, Turbopack `58/58` routes, `Worker saved in .open-next/worker.js`) — **VERIFIED**
- **Deployment Command:** `PATH="/opt/homebrew/opt/node@22/bin:$PATH" npx opennextjs-cloudflare deploy`
- **Upload / Startup:** `17527.80 KiB` / gzip `3565.73 KiB`, Worker Startup Time `14 ms`
- **Worker Version ID:** `fe2df803-9839-4eae-abb5-cf4ffa04c358`
- **Workers URL / Custom Domain:** `https://crm-platform.myremaxclubcristianv.workers.dev` / `https://crm.cristianvaduva.com` — **VERIFIED**

---

## 4. Unauthenticated HTTP Smoke Tests & Security Headers

| Endpoint | `sales.cristianvaduva.com` | `crm.cristianvaduva.com` | Expected |
|---|---|---|---|
| `/` | `HTTP 200` | `HTTP 200` | `200` |
| `/login` | `HTTP 200` | `HTTP 200` | `200` |
| `/admin/insurance` | `HTTP 307` | `HTTP 307` | `307` (auth redirect) |
| `/admin/insurance/clients` | `HTTP 307` | `HTTP 307` | `307` (auth redirect) |
| `/admin/insurance/clients/046217c8-d0d5-42a0-88c0-f988ac375f85` | `HTTP 307` | `HTTP 307` | `307` (auth redirect) |
| `/admin/insurance/policies` | `HTTP 307` | `HTTP 307` | `307` (auth redirect) |
| `/api/insurance/clients` | `HTTP 401` | `HTTP 401` | `401` (unauthorized) |
| `/api/insurance/policies` | `HTTP 401` | `HTTP 401` | `401` (unauthorized) |

**Security Headers (`/login`):** Both domains returned `Strict-Transport-Security: max-age=31536000; includeSubDomains`, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy`, and `Content-Security-Policy` — **VERIFIED**.

---

## 5. Safety & Database Integrity

- Zero production database writes, migrations, re-imports, or client contact modifications performed.
- No duplicate client or policy records created.

---

## 6. Remaining Blockers & Manual Acceptance Checklist

- **Authenticated Browser UI Verification:** **BLOCKED** (no active authenticated Chrome DevTools / admin session available in CLI).

After signing in to both `https://sales.cristianvaduva.com` and `https://crm.cristianvaduva.com`, verify for client ID `046217c8-d0d5-42a0-88c0-f988ac375f85`:
1. `/admin/insurance/clients`: **Ghergu Celina** appears once as `ACTIVE` in the insurance client list.
2. `/admin/insurance/clients/046217c8-d0d5-42a0-88c0-f988ac375f85`: profile opens and displays Travel policy `3000019657555` (`Generali`, `TRAVEL`, `102 RON`, expiry `2026-11-03`, operational status `EXPIRED`, `—` for `NULL` commission, and preserved source note `Registru sursă: status sursă ACTIV; Observații: NR POLITA 3000019657555`).
3. `/admin/insurance/policies` (filter `TRAVEL`): policy `3000019657555` appears once under **Ghergu Celina** with no duplicates.
