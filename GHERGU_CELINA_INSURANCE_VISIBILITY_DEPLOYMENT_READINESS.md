# CRM SALES — Final Production Deployment Gate
## Ghergu Celina Insurance Visibility Repair

**Date:** 2026-12-05  
**Repository:** `/Users/cristianvaduva/Projects/CRM SALES`  
**Supabase Production Project:** `mmktsdtuyejqpbvohmep`  
**Production URLs:**
- Vercel: `https://sales.cristianvaduva.com`
- Cloudflare Workers: `https://crm.cristianvaduva.com`

---

## Final Verdict

**READY WITH DOCUMENTED BLOCKERS**

The local visibility repair (`src/lib/db/insurance-isolated.ts` + `tests/gherghu-celina-insurance-visibility.test.tsx`) is verified, passes all 44 unit/integration tests, passes ESLint and scoped TypeScript checks, and compiles cleanly with `npx next build --webpack`. Three operational blockers must be handled during execution of the release plan:
1. **Clean worktree isolation required:** The local `main` working tree has 60+ unrelated pre-existing modified/untracked files and local commit `fdcb9cb` diverged from `origin/main` (`b43be9a`); deployment must use clean isolated temporary worktrees (cherry-picking only the 2 scoped files) to avoid leaking unrelated changes.
2. **Cloudflare/OpenNext local build blocker on `main`:** `npx opennextjs-cloudflare build` failed on `main` locally (Turbopack PostCSS panic on `src/app/globals.css`, and `--skipNextBuild` on `main`'s `.next` lacks `.next/server/middleware-manifest.json`). Cloudflare must be built and deployed from the dedicated `origin/release/cloudflare-workers` branch (`2b78c2c` + cherry-pick), where the Cloudflare middleware/proxy configuration resides.
3. **Authenticated browser UI check:** Remains **BLOCKED** until deployed and verified in an authenticated browser session.

---

## Phase 1 — Git & Change-Scope Audit

### Branch & Remote State
- Local `main`: `fdcb9cb` (`fix(crm): finalize financial ledger and Chestertons production integration`)
- `origin/main`: `b43be9a` (`fix(crm): finalize financial ledger and Chestertons production integration`)
- `origin/release/cloudflare-workers`: `2b78c2c` (`fix(crm): finalize financial ledger and Chestertons production integration`, branched from `ab1f0bc`)
- Linked worktree: `release/cloudflare-workers` at `ab1f0bc` (prunable)

### Scoped Files Verified
1. `src/lib/db/insurance-isolated.ts` (**MODIFIED**, `+268/-10` lines): adds `mergeCrmInsuranceClients()` and `loadFallbackInsuranceClients()`, wired into `getInsuranceClients()` and `getInsuranceClientById()` (and transitively `getAllInsurancePolicies()` and `getInsuranceMetrics()`).
2. `tests/gherghu-celina-insurance-visibility.test.tsx` (**UNTRACKED / NEW**): 6 regression tests covering `getInsuranceClients`, search queries, deduplication, `getInsuranceClientById`, `getAllInsurancePolicies`, `getInsuranceMetrics`, and `InsuranceClientDetailView`.
3. `src/app/admin/insurance/clients/[id]/InsuranceClientDetailView.tsx` (**UNMODIFIED**): `git diff` confirmed 0 changes needed; existing UI already renders `TRAVEL`, `Generali`, `Nr: 3000019657555`, `102 RON`, `EXPIRED` badge, `—` for `NULL` commission, and `Observații asociate`.

### Unrelated Pre-Existing Changes
All 34 other modified files and 30+ untracked files/directories in `git status --short` (financial ledger, Chestertons, vault, quick notes, deployment scripts, audit reports) remain **100% preserved and untouched**.

---

## Phase 2 — Data Integrity & Compatibility Audit

Verified against `src/lib/db/insurance-isolated.ts`:
- **`public.clients` (`lead_source = 'GENERALI_CRM'`):** Queried explicitly (`id, first_name, last_name, phone, email, status, lead_source, personal_notes, created_at`).
- **`public.insurance_policies`:** Queried and joined with `client:clients!insurance_policies_client_id_fkey(...)`.
- **No dependency on `public.insurance_clients`:** When `insurance_clients` returns `PGRST205` (nonexistent in production) or is empty, both `getInsuranceClients()` and `getInsuranceClientById()` fall through to `loadFallbackInsuranceClients(supabaseClient)`.
- **Client deduplication:** Matches by `id`, `import_source_id`, and `getNormalizedNameKeys()` (standard + token-sorted lowercase). *Note:* Token-sorted name matching intentionally prevents duplicating `VERIFIED_INSURANCE_CLIENTS` entries (whose IDs are `verified-*` rather than CRM UUIDs). As a minor edge case, two distinct CRM clients with identical full names would share the first entry; acceptable for the current dataset and `GENERALI_CRM` scope.
- **Policy deduplication:** Checks `p.id === row.id || (row.policy_number && p.policy_number === row.policy_number)` so policies without `policy_number` are deduplicated strictly by `id`.
- **Missing joins & `NULL` commission:** Rows with missing `client` join are skipped safely (`if (!clientRow) continue`). `commission_amount` preserves `null` (`row.commission !== null && row.commission !== undefined ? Number(row.commission) : null`), never coercing to `0`.
- **Static fallback & error handling:** Preserves `buildVerifiedDatasetItems()` if `supabase` is unavailable (e.g., unit tests without request cookies) or if queries fail, avoiding misleading empty `[]` results.
- **Immutability of record fields:** `issue_date`, `expiry_date`, `premium_amount`, `notes` (`Registru sursă: status sursă ACTIV; Observații: NR POLITA 3000019657555`), and `EXPIRED` status (via `calculateExpiration(row.expiry_date)`) are preserved verbatim without altering unrelated clients or metrics.
- **Query limits / performance:** `insurance_policies` and `clients` (`GENERALI_CRM`) queries are currently unbounded (no `.limit()`), matching the in-memory filtering design of `insurance-isolated.ts` and appropriate for current CRM volume; adding `.limit(1000)` is a future hardening option.

---

## Phase 3 — Regression & Production Build Results

| Command | Exit Code | Result |
|---|---|---|
| `npm test` | `0` | **7/7** test files passed, **44/44** tests passed (`tests/gherghu-celina-insurance-visibility.test.tsx`: 6/6) |
| `npx eslint src/lib/db/insurance-isolated.ts tests/gherghu-celina-insurance-visibility.test.tsx` | `0` | 0 errors, 0 warnings |
| `npx tsc --noEmit` (filtered to scoped files) | `0` | `0 TS errors in modified files` (pre-existing errors exist in unrelated legacy files) |
| `npx next build --webpack` | `0` | Compiled successfully in 3.1s; 54 static/dynamic pages generated |
| `PATH="/opt/homebrew/opt/node@22/bin:$PATH" npx opennextjs-cloudflare build` | `1` | **BLOCKED on local `main`:** `next build` (Turbopack) panicked on `src/app/globals.css` (`PostCssTransformedAsset` child process exit) |
| `PATH="/opt/homebrew/opt/node@22/bin:$PATH" npx opennextjs-cloudflare build --skipNextBuild` | `1` | **BLOCKED on local `main`:** `ENOENT: .next/server/middleware-manifest.json` (`main` uses `src/proxy.ts`; Cloudflare middleware config is on `release/cloudflare-workers`) |

---

## Phase 4 — Exact Release Plan (Pending Owner Approval)

Deploying Vercel does **not** update Cloudflare, and vice versa. Both platforms must be released sequentially from clean isolated worktrees:

1. **Commit Scope (exact 2 files only):**
   - `src/lib/db/insurance-isolated.ts`
   - `tests/gherghu-celina-insurance-visibility.test.tsx`

2. **Target 1 — Vercel (`https://sales.cristianvaduva.com`) via `origin/main`:**
   - Create clean worktree from `origin/main` (`b43be9a`).
   - Copy the 2 scoped files into the worktree, run `npm test`, `npx eslint ...`, `npx next build --webpack`.
   - Commit (e.g., `fix(insurance): merge public CRM clients and policies into insurance visibility layer`) and push to `origin/main`.
   - Deploy: `npx vercel deploy --prod --yes`.
   - Verify HTTP smoke checks on `https://sales.cristianvaduva.com/login` (`200`) and `/admin/insurance` (`307`).

3. **Target 2 — Cloudflare Workers (`https://crm.cristianvaduva.com`) via `origin/release/cloudflare-workers`:**
   - Create clean worktree from `origin/release/cloudflare-workers` (`2b78c2c`).
   - Cherry-pick the scoped commit from step 2.
   - Build & deploy with Node 22:
     - `PATH="/opt/homebrew/opt/node@22/bin:$PATH" npx opennextjs-cloudflare build`
     - Verify `.open-next/worker.js` exists.
     - `PATH="/opt/homebrew/opt/node@22/bin:$PATH" npx opennextjs-cloudflare deploy`
   - Push to `origin/release/cloudflare-workers`.
   - Verify HTTP smoke checks on `https://crm.cristianvaduva.com/login` (`200`) and `/admin/insurance` (`307`).

4. **Cleanup & Post-Deployment Authenticated Checks:**
   - Remove both temporary worktrees (`git worktree remove ...`) while preserving all local uncommitted work in `/Users/cristianvaduva/Projects/CRM SALES`.
   - In an authenticated browser on both `https://sales.cristianvaduva.com` and `https://crm.cristianvaduva.com`:
     - `/admin/insurance/clients` → confirm single `ACTIVE` entry for **Ghergu Celina** (`1` policy, `TRAVEL`, `102 RON`).
     - `/admin/insurance/clients/046217c8-d0d5-42a0-88c0-f988ac375f85` → confirm Travel policy `3000019657555`, `Generali`, `102 RON`, `28.10.2026` → `03.11.2026`, `EXPIRED`, `—` commission, and source `ACTIV` note.
     - `/admin/insurance/policies` (filtered `TRAVEL`) → confirm single row for `3000019657555`.
