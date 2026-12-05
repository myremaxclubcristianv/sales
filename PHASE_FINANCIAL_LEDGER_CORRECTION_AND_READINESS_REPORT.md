# CRM SALES — Financial Ledger Correction & Execution Readiness Report

**Date:** 2026-12-05  
**Target Supabase Project:** `mmktsdtuyejqpbvohmep`  
**Git Branch:** `main`  
**Execution Mode:** Preparation & Validation Only (**ZERO production writes, ZERO migrations applied, ZERO commits/pushes/deployments**)

---

## 1. Original Finding → Correction → Validation Evidence

| # | Original Finding | Correction Implemented | Validation Evidence | Status |
|---|---|---|---|---|
| 1 | `013`: Unrestricted `TO authenticated USING (true)` RLS policies on financial tables | Replaced with explicit `anon` deny + `ADMIN`/`AGENT` role check on `public.profiles` + explicit `service_role` policy | Verified `profiles.role` values (`ADMIN`, `AGENT`, `ASSISTANT`, `VIEWER` in `001`; live `ADMIN` profile in production) | **VERIFIED** |
| 2 | `013`: `update_financial_timestamp()` lacked `SET search_path = ''` and explicit grants | Hardened with `SECURITY DEFINER SET search_path = ''`, `pg_catalog.now()`, `REVOKE ALL ... FROM PUBLIC, anon`, `GRANT EXECUTE ... TO authenticated, service_role` | Matches `009_harden_security_definer_and_grants.sql` pattern | **VERIFIED** |
| 3 | `013`: `expense_date DATE NOT NULL` incompatible with assets lacking a full day | Changed `expense_date` to nullable `DATE`; `raw_date` preserves exact source string | Allows technical date `2026-06-01` or `NULL` for assets without day | **VERIFIED** |
| 4 | `015`: `WHERE expense_date != ''` and `income_date != ''` on `DATE` columns | Replaced with `WHERE expense_date IS NOT NULL` / `WHERE income_date IS NOT NULL` | Valid PostgreSQL `DATE` comparison | **VERIFIED** |
| 5 | `015`: `INSERT` referenced nonexistent `raw_description` column | Removed `raw_description` from `015` `INSERT` statements | Matches `013` + `015` column definitions | **VERIFIED** |
| 6 | `015`: `'2026-06'` inserted into `DATE` column + unsafe `DELETE` before `INSERT` | Used technical `expense_date = '2026-06-01'` with `raw_date = '06/2026'` (day not source-verified); removed `DELETE`, replaced with `ON CONFLICT (fingerprint) DO NOTHING` | Fingerprints match `verified-insurance-financial-dataset.ts` (`dfa3ace7...`, `264c8de3...`) | **VERIFIED** |
| 7 | `015`: Row 47 (`Cooler`) had `is_asset = false` and lacked `50%` observation | Aligned Row 47 (`Cooler Laptop Myria`, `2026-06-21`, `is_asset = true`, `observations = '50%'`) with TS dataset | Matches `verified-insurance-financial-dataset.ts` | **VERIFIED** |
| 8 | `insurance-financial.ts`: Empty DB (`[]`) fell back to static dataset; failed writes concealed in RAM | Empty DB returns `source: 'database'` with `[]`; static fallback activates **only** on missing schema (`PGRST205`/`42P01`) with `source: 'static_fallback'` + warning; failed writes throw `FinancialPersistenceError` | Tested in `tests/insurance-financial-persistence.test.ts` (8/8 passed) | **VERIFIED** |
| 9 | `expenses/route.ts` & `expenses/[id]/route.ts`: `POST`/`PUT` dropped `expense_type` and asset/amortization fields; no date validation | Forwarded all `expense_type` & asset/amortization fields; added `normalizeFinancialDate` strict calendar & month-only validation | Tested in `tests/insurance-financial-persistence.test.ts`; `npm run lint` (0 errors); `npx next build --webpack` (passed) | **VERIFIED** |

---

## 2. Complete Corrected Migration Files

- **013:** `supabase/migrations/013_insurance_financial_ledger.sql`
- **014:** `supabase/migrations/014_normalize_financial_ledger_2026.sql`
- **015:** `supabase/migrations/015_add_expense_type_and_assets.sql`

*(Full SQL contents are stored directly in those three workspace files; no migrations have been executed against production.)*

---

## 3. Exact SQL Changes & Security Rationale

- **`013_insurance_financial_ledger.sql`**:
  - `expense_date DATE` (nullable) so assets with incomplete/month-only source dates can be stored safely while `raw_date` preserves the exact source string.
  - Explicit `anon` deny (`FOR ALL TO anon USING (false) WITH CHECK (false)`).
  - Least-privilege `SELECT`/`INSERT`/`UPDATE`/`DELETE` policies for `authenticated` restricted to `EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND role IN ('ADMIN', 'AGENT'))`.
  - Explicit `service_role` policy (`FOR ALL TO service_role USING (true) WITH CHECK (true)`).
  - Trigger function `public.update_financial_timestamp()` hardened with `SECURITY DEFINER SET search_path = ''` and `pg_catalog.now()`.
- **`014_normalize_financial_ledger_2026.sql`**:
  - Preserves original values in `raw_category` / `raw_supplier` before canonicalizing `category` (`MASINA`, `TRANSPORT`) and `supplier` (`OMV`, `MOL`, `PETROM`, `METROREX`, `AUTONOM`), only updating rows where values differ (`IS DISTINCT FROM`).
- **`015_add_expense_type_and_assets.sql`**:
  - Removed invalid `!= ''` on `DATE` columns.
  - Removed nonexistent `raw_description`.
  - Removed `DELETE FROM public.insurance_financial_expenses` statements.
  - MacBook (Row 46): `expense_date = '2026-06-01'` (technical date; `raw_date = '06/2026'` preserved; day `01` is **not source-verified**).
  - Cooler Laptop Myria (Row 47): `expense_date = '2026-06-21'`, `raw_date = '21/06/2026'`, `is_asset = true`, `observations = '50%'`.
  - Both use `ON CONFLICT (fingerprint) DO NOTHING`.

---

## 4. RLS Policy Matrix (By Operation & Role)

| Table | Role | SELECT | INSERT | UPDATE | DELETE |
|---|---|---|---|---|---|
| `public.insurance_financial_expenses` | `anon` | **DENY** (`false`) | **DENY** (`false`) | **DENY** (`false`) | **DENY** (`false`) |
| `public.insurance_financial_expenses` | `authenticated` (`ADMIN`/`AGENT`) | **ALLOW** | **ALLOW** | **ALLOW** | **ALLOW** |
| `public.insurance_financial_expenses` | `authenticated` (`ASSISTANT`/`VIEWER`/no profile) | **DENY** | **DENY** | **DENY** | **DENY** |
| `public.insurance_financial_expenses` | `service_role` | **ALLOW** | **ALLOW** | **ALLOW** | **ALLOW** |
| `public.insurance_financial_income` | `anon` | **DENY** (`false`) | **DENY** (`false`) | **DENY** (`false`) | **DENY** (`false`) |
| `public.insurance_financial_income` | `authenticated` (`ADMIN`/`AGENT`) | **ALLOW** | **ALLOW** | **ALLOW** | **ALLOW** |
| `public.insurance_financial_income` | `authenticated` (`ASSISTANT`/`VIEWER`/no profile) | **DENY** | **DENY** | **DENY** | **DENY** |
| `public.insurance_financial_income` | `service_role` | **ALLOW** | **ALLOW** | **ALLOW** | **ALLOW** |

**Status:** **VERIFIED** against `001_initial_schema.sql` (`role IN ('ADMIN', 'AGENT', 'ASSISTANT', 'VIEWER')`) and production `public.profiles`.

---

## 5. Trigger Function Hardening Details

- Function: `public.update_financial_timestamp()`
- Attributes: `RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''`
- Body: `NEW.updated_at = pg_catalog.now(); RETURN NEW;`
- Grants: `REVOKE ALL ON FUNCTION public.update_financial_timestamp() FROM PUBLIC, anon;` and `GRANT EXECUTE ON FUNCTION public.update_financial_timestamp() TO authenticated, service_role;`
- **Status:** **VERIFIED**

---

## 6. Data Reconciliation Report

| Dataset / Scope | Count | Total Amount (RON) | Tax 1% (RON) | Status |
|---|---:|---:|---:|---|
| Existing static expenses (`VERIFIED_FINANCIAL_EXPENSES`) | 53 | 12,969.20 | — | **VERIFIED** |
| New fuel expenses (`29/10/2026` – `01/12/2026`) | 7 | 1,220.53 | — | **VERIFIED** |
| **Combined Expenses (Post-Execution)** | **60** | **14,189.73** | — | **VERIFIED** |
| Existing static income (`VERIFIED_FINANCIAL_INCOMES`) | 6 | 2,145.43 | 21.4543 | **VERIFIED** |
| New October income (`14/10/2026 FLUTURAS OCTOMBRIE`) | 1 | 787.42 | 7.8742 | **VERIFIED** |
| **Combined Income (Post-Execution)** | **7** | **2,932.85** | **29.3285** | **VERIFIED** |

**September 2026 Note — VERIFIED:**
- `VERIFIED_FINANCIAL_INCOMES` Row 6 is `15/09/2026` (`fluturas august`, `619.75` RON, `6.1975` tax — paid in September for August).
- No `fluturas septembrie` transaction exists because September 2026 commission was `0`. The manifest adds **0** zero-value rows for September 2026.

---

## 7. Import Manifest & Fingerprint Strategy

- Manifest file: `scripts/financial_ledger_2026_manifest.json`
- Fingerprints: Deterministic SHA-256 (`exp|{row}|{fpDate}|{doc}|{desc}|{SUPPLIER}|{total.toFixed(2)}` and `inc|{row}|{fpDate}|{desc}|{received.toFixed(4)}|{tax.toFixed(4)}`).
- Uniqueness verified: **60/60** unique expense fingerprints, **7/7** unique income fingerprints, **0** collisions.
- Conflict rule for future execution: check existing `fingerprint` rows in DB before insert; if a fingerprint exists with identical material values → skip; if material values differ → **STOP and report conflict** without overwriting.

---

## 8. API Changes & Regression Test Results

- Modified files:
  - `src/lib/db/insurance-financial.ts`
  - `src/app/api/admin/insurance/financial/expenses/route.ts`
  - `src/app/api/admin/insurance/financial/expenses/[id]/route.ts`
  - `src/app/api/admin/insurance/financial/income/route.ts`
- Added test suite: `tests/insurance-financial-persistence.test.ts`
- Validation results:
  - `npm test` (Vitest): **5/5 files, 34/34 tests PASSED** (including 8 new financial persistence/validation/manifest tests).
  - `npm run lint` (ESLint): **0 errors**, 2 pre-existing warnings in unrelated vault files.
  - `npm run typecheck` (`tsc --noEmit`): **0 errors** in all financial/migration/test files touched (112 pre-existing errors in unrelated legacy files).
  - `npx next build --webpack`: **PASSED** (54/54 pages & all API routes compiled cleanly). *(Note: `npm run build` with Turbopack hit a local Turbopack PostCSS child-process panic on `globals.css`; webpack build verified full compilation).*

---

## 9. Vercel / Cloudflare Parity Results

- Both Vercel (`https://sales.cristianvaduva.com`) and Cloudflare (`https://crm.cristianvaduva.com` via `@opennextjs/cloudflare` + `nodejs_compat`) execute the exact same `src/lib/db/insurance-financial.ts` and `createAdminClient()` (`@supabase/supabase-js` over HTTPS REST) against `mmktsdtuyejqpbvohmep`.
- **Status:** **VERIFIED** (zero code divergence required).

---

## 10. Rollback Plan

Because `public.insurance_financial_expenses` and `public.insurance_financial_income` have no incoming foreign keys from any other table (only outgoing `REFERENCES public.profiles(id) ON DELETE SET NULL`), rollback before or after testing is isolated and safe:

```sql
DROP TRIGGER IF EXISTS trg_update_financial_expenses ON public.insurance_financial_expenses;
DROP TRIGGER IF EXISTS trg_update_financial_income ON public.insurance_financial_income;
DROP TABLE IF EXISTS public.insurance_financial_expenses;
DROP TABLE IF EXISTS public.insurance_financial_income;
DROP FUNCTION IF EXISTS public.update_financial_timestamp();
```

---

## 11. Remaining Risks & Unresolved Assumptions

- **ASSUMPTION (MacBook Technical Date):** Row 46 (`MacBook`, `raw_date = '06/2026'`) uses `expense_date = '2026-06-01'` for PostgreSQL `DATE` compatibility; the day (`01`) is **not** source-verified.
- **NOT VERIFIED (Live RLS Execution):** RLS policies on `013` were verified against `001`/`002`/`011` and production `profiles`, but cannot be live-tested against PostgreSQL until migrations are applied.
- **REQUIRES OWNER APPROVAL:**
  1. Applying migrations `013` → `014` → `015` to production Supabase `mmktsdtuyejqpbvohmep`.
  2. Backfilling the 53 existing expenses + 6 existing incomes from `scripts/financial_ledger_2026_manifest.json`.
  3. Inserting the 7 new fuel expenses + 1 October income from `scripts/financial_ledger_2026_manifest.json`.
  4. Deploying updated API routes (`insurance-financial.ts`, `expenses/route.ts`, `expenses/[id]/route.ts`, `income/route.ts`) to Vercel and Cloudflare.

---

## 12. Exact Future Approved Production Run Operations

1. Execute `013_insurance_financial_ledger.sql` on `mmktsdtuyejqpbvohmep`.
2. Execute `014_normalize_financial_ledger_2026.sql` on `mmktsdtuyejqpbvohmep`.
3. Execute `015_add_expense_type_and_assets.sql` on `mmktsdtuyejqpbvohmep`.
4. Run idempotent backfill/import of `scripts/financial_ledger_2026_manifest.json` (`53 + 7 = 60` expenses, `6 + 1 = 7` incomes) with fingerprint conflict verification.
5. Run post-import reconciliation check (`60` expenses / `14,189.73 RON`; `7` incomes / `2,932.85 RON` / `29.3285 RON` tax; no zero-value September row).
6. Deploy application changes to Vercel and Cloudflare (only after explicit deployment approval).
