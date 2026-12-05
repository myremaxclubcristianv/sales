# URGENT PRODUCTION INCIDENT REPORT — Ghergu Celina & Travel Policy Visibility

**Date:** 2026-12-05  
**Repository:** `/Users/cristianvaduva/Projects/CRM SALES`  
**Supabase Project:** `mmktsdtuyejqpbvohmep`  
**Status Classification:**
- Database persistence (`public.clients` + `public.insurance_policies`): **VERIFIED**
- Root cause in Insurance UI data layer (`src/lib/db/insurance-isolated.ts`): **VERIFIED**
- Local code repair, Vitest regression suite, ESLint, TypeScript check, Webpack production build: **VERIFIED**
- Live authenticated browser UI check on production (`sales.cristianvaduva.com` / `crm.cristianvaduva.com`): **BLOCKED** (local Chrome DevTools port unavailable; code fix is local and not yet deployed)

---

## 1. Read-Only Production Database Verification (`VERIFIED`)

Read-only queries against linked Supabase project `mmktsdtuyejqpbvohmep` confirmed:

1. **Client Record (`public.clients`):**
   - `id`: `046217c8-d0d5-42a0-88c0-f988ac375f85`
   - `first_name`: `Ghergu`
   - `last_name`: `Celina`
   - `status`: `ACTIVE`
   - `lead_source`: `GENERALI_CRM`
   - `role`: `null`
   - `public.client_relationships`: `0` rows

2. **Travel Policy Record (`public.insurance_policies`):**
   - `id`: `f5a94a89-b15d-4b99-8285-2283ed2dff0e`
   - `client_id`: `046217c8-d0d5-42a0-88c0-f988ac375f85`
   - `policy_number`: `3000019657555`
   - `product`: `TRAVEL`
   - `insurer`: `Generali`
   - `premium`: `102.00`
   - `currency`: `RON`
   - `start_date`: `2026-10-28`
   - `expiry_date`: `2026-11-03`
   - `issue_date`: `2026-10-28`
   - `commission`: `null`
   - `status`: `EXPIRED`
   - `notes`: `Registru sursă: status sursă ACTIV; Observații: NR POLITA 3000019657555`

3. **Isolated Insurance Tables (`public.insurance_clients`, `public.insurance_client_policies`):**
   - Both tables do **not** exist in production `mmktsdtuyejqpbvohmep` (`PGRST205`).

---

## 2. Root Cause (`VERIFIED`)

- General CRM pages (`/admin/clients` and `/admin/clients/[id]`) read `public.clients` and `public.insurance_policies` via `src/lib/db/clients.ts` and `src/lib/db/insurance.ts`, where Ghergu Celina and her Travel policy already exist.
- However, the Insurance module (`/admin/insurance`, `/admin/insurance/clients`, `/admin/insurance/clients/[id]`, `/admin/insurance/policies`, and `/api/insurance/clients`) reads exclusively through `src/lib/db/insurance-isolated.ts` (`getInsuranceClients`, `getInsuranceClientById`, `getAllInsurancePolicies`, `getInsuranceMetrics`).
- When `public.insurance_clients` returned `PGRST205` in production, `getInsuranceClients()` and `getInsuranceClientById()` fell back exclusively to the static `VERIFIED_INSURANCE_CLIENTS` array (`src/lib/data/verified-insurance-dataset.ts`) and never queried or merged `public.clients` or `public.insurance_policies`.
- As a result, Ghergu Celina and her Travel policy (`3000019657555`) were completely invisible across the Insurance module UI.

---

## 3. Code Repair Implemented (`VERIFIED`)

- **Modified:** `src/lib/db/insurance-isolated.ts`
  - Added `mergeCrmInsuranceClients()` and `loadFallbackInsuranceClients()`, used by both `getInsuranceClients()` and `getInsuranceClientById()` (and transitively by `getAllInsurancePolicies()` and `getInsuranceMetrics()`).
  - Queries `public.insurance_policies` (joined with `public.clients`) and `public.clients` (`lead_source = 'GENERALI_CRM'`), and merges them with `VERIFIED_INSURANCE_CLIENTS`.
  - Deduplicates clients by `id` / `import_source_id` / normalized name keys and deduplicates policies by `id` / `policy_number`, preventing duplicate records for existing verified clients.
  - Preserves `commission_amount: null` (never coerced to `0`), operational `EXPIRED` status, `102 RON` premium, `TRAVEL` product type, and `notes` (`Registru sursă: status sursă ACTIV; Observații: NR POLITA 3000019657555`).
- **UI Rendering Verified:** `src/app/admin/insurance/clients/[id]/InsuranceClientDetailView.tsx` renders `TRAVEL`, `Generali`, `Nr: 3000019657555`, `102 RON`, `—` for `null` commission, expiration badge, and `Observații asociate`.
- **Added Regression Tests:** `tests/gherghu-celina-insurance-visibility.test.tsx` (6 tests).

---

## 4. Verification Results

| Check | Status | Details |
|---|---|---|
| `npm test` | **VERIFIED** | 7 test files passed, 44 / 44 tests passed (including 6 new tests in `tests/gherghu-celina-insurance-visibility.test.tsx`) |
| `npx eslint src/lib/db/insurance-isolated.ts tests/gherghu-celina-insurance-visibility.test.tsx` | **VERIFIED** | Exit code 0, no warnings or errors |
| `npx tsc --noEmit` (changed files filter) | **VERIFIED** | `0 TS errors in modified files` (note: unrelated legacy files in the repo have pre-existing `tsc` errors) |
| `npx next build --webpack` | **VERIFIED** | Exit code 0; compiled and generated static/dynamic route manifest |
| Production DB mutations | **VERIFIED (NONE)** | Zero writes, inserts, updates, or schema changes performed |
| Git commit / push / deploy | **VERIFIED (NONE)** | Not committed, pushed, or deployed; awaiting owner approval |
| Authenticated live browser UI audit | **BLOCKED** | Local Chrome DevTools active port inaccessible (`Operation not permitted` / stale session) and repair is not yet deployed to production |

---

## 5. Manual Production Verification Checklist (Post-Deployment)

Once approved, committed, and deployed to Vercel (`sales.cristianvaduva.com`) and Cloudflare (`crm.cristianvaduva.com`), verify in an authenticated session:
1. Open `/admin/insurance/clients` and search `Ghergu` / `Celina` / `770255146` — confirm 1 `ACTIVE` client entry (`Ghergu Celina`, `1` policy, `TRAVEL`, `102 RON`).
2. Open `/admin/insurance/clients/046217c8-d0d5-42a0-88c0-f988ac375f85` — confirm `TRAVEL`, `Generali`, `Nr: 3000019657555`, `28.10.2026` -> `03.11.2026`, `EXPIRED` badge, `102 RON`, `—` commission, and `Registru sursă: status sursă ACTIV` in `Observații asociate`.
3. Open `/admin/insurance/policies` and filter `TRAVEL` — confirm policy `3000019657555` is listed once with client `Ghergu Celina`.
