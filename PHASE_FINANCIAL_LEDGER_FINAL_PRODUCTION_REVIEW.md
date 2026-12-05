# CRM SALES — Final Production Execution Review & Runbook

**Date:** 2026-12-05  
**Production Supabase Project:** `mmktsdtuyejqpbvohmep`  
**Scope:** Independent Read-Only Review & Controlled Production Execution Plan  
**Status:** Strictly Read-Only (No migrations, writes, commits, pushes, or deployments executed)

---

## 1. Artifact Review Summary

| Artifact | Reviewed | Status |
|---|---|---|
| `PHASE_FINANCIAL_LEDGER_CORRECTION_AND_READINESS_REPORT.md` | Yes | **VERIFIED** |
| `supabase/migrations/013_insurance_financial_ledger.sql` | Yes | **VERIFIED** |
| `supabase/migrations/014_normalize_financial_ledger_2026.sql` | Yes | **VERIFIED** |
| `supabase/migrations/015_add_expense_type_and_assets.sql` | Yes | **VERIFIED** |
| `scripts/financial_ledger_2026_manifest.json` | Yes | **VERIFIED** |
| `src/lib/db/insurance-financial.ts` | Yes | **VERIFIED** |
| `src/app/api/admin/insurance/financial/{expenses,income}/**` | Yes | **VERIFIED** |
| `tests/insurance-financial-persistence.test.ts` | Yes | **VERIFIED** |

---

## 2. Security Review

- **RLS Policies (`013_insurance_financial_ledger.sql`) — VERIFIED:**
  - `anon`: Explicit `FOR ALL TO anon USING (false) WITH CHECK (false)` on both tables.
  - `authenticated`: `SELECT`, `INSERT`, `UPDATE`, `DELETE` restricted to `EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND role IN ('ADMIN', 'AGENT'))`.
  - `service_role`: Explicit `FOR ALL TO service_role USING (true) WITH CHECK (true)` (note: `service_role` inherently bypasses RLS in PostgreSQL).
- **Authorization Source (`public.profiles`) — VERIFIED:**
  - `001_initial_schema.sql` constrains `profiles.role` to `('ADMIN', 'AGENT', 'ASSISTANT', 'VIEWER')`.
  - Production `public.profiles` currently contains `1` row (`role = 'ADMIN'`).
- **Service-Role Credential Exposure — VERIFIED:**
  - `grep -rn "SUPABASE_SERVICE_ROLE_KEY" src/` confirms usage is strictly server-side in `src/lib/supabase/admin.ts` and `src/lib/security/vault.ts`. Zero client-side (`'use client'`) or `NEXT_PUBLIC_` exposure.
- **Trigger Function Hardening (`public.update_financial_timestamp()`) — VERIFIED:**
  - `SECURITY DEFINER SET search_path = ''`, fully qualified `pg_catalog.now()`, `REVOKE ALL ... FROM PUBLIC, anon`, `GRANT EXECUTE ... TO authenticated, service_role`.
- **API Route Defense-in-Depth Note — VERIFIED (Non-blocking today; follow-up recommended):**
  - `src/app/api/admin/insurance/financial/{expenses,income,overview}/route.ts` currently gate on `supabase.auth.getUser()` (`401` if unauthenticated) and then call `createAdminClient()` (`service_role`, which bypasses RLS). Because production `profiles` currently has only the single `ADMIN` user, no privilege escalation exists today; however, if `ASSISTANT`/`VIEWER` users are added in the future, those routes should be upgraded to `requireAdminSession()` (from `src/lib/auth/admin-auth.ts`) to enforce role checks at the API layer as well.
- **Vercel & Cloudflare Parity — VERIFIED:**
  - Both deployments share the exact same Next.js API routes and `createAdminClient()` over HTTPS REST.

---

## 3. Data Model Review

- **Nullable `expense_date` — VERIFIED:** Necessary and safe. `ExpenseModal` allows omitting `expense_date` for assets (`!isAsset` required), and `normalizeFinancialDate` returns `isoDate: null` (`raw_date: 'NECOMPLETATĂ'`) only when `is_asset` is `true`, while rejecting missing/invalid dates for all non-asset expenses (`FinancialValidationError` HTTP `400`).
- **Date-less Assets in Reports & Filters — VERIFIED:** `computeFinancialOverview` includes date-less assets in `totalExpenses`, `totalAssetPurchases`, `assetCount`, `categoriesBreakdown`, `expenseTypesBreakdown`, `suppliersBreakdown`, and `totalAnnualDepreciation`, while safely skipping `!exp.expense_date` in `monthlyBreakdown`.
- **Month-only MacBook Date (`06/2026`) — VERIFIED:** Stored in `015` and manifest as `expense_date = '2026-06-01'` (technical date for PostgreSQL `DATE` sorting and June 2026 monthly aggregation) with `raw_date = '06/2026'` preserved; documented explicitly that day `01` is not source-verified.
- **Asset Depreciation Consistency — VERIFIED:** MacBook (`5,498.99 RON`, `3` years, `33.00%`, `1,814.67 RON/year`, `151.22 RON/month`, `STRAIGHT_LINE`) matches identically across `015`, `verified-insurance-financial-dataset.ts`, `FinancialOverviewTab.tsx`, and `financial_ledger_2026_manifest.json`.
- **50% Deductibility Representation — VERIFIED:** Stored verbatim in `observations = '50%'` with `net_amount = total_amount` and `vat_amount = null`, matching all 45+ existing fuel records without inventing tax adjustments.

---

## 4. Import Manifest Reconciliation (Independent Verification)

Independent integer-cent / 4-decimal verification of `scripts/financial_ledger_2026_manifest.json`:

- **Existing static expenses:** **53** records (12,969.20 RON) — **VERIFIED**
- **New fuel expenses (`29/10/2026` – `01/12/2026`):** **7** records (1,220.53 RON) — **VERIFIED**
  - `29/10/2026` OMW `160.08`, `07/11/2026` OMW `200.04`, `12/11/2026` OMW `200.08`, `16/11/2026` MOL `100.11`, `22/11/2026` OMW `200.09`, `26/11/2026` OMW `200.07`, `01/12/2026` MOL `160.06` (`motorina`, `MOTORINĂ`, `MASINA`/`masina`, `observations = '50%'`).
- **Combined expenses:** **60** records, **14,189.73 RON** — **VERIFIED**
- **Existing static incomes:** **6** records (2,145.43 RON commission, 21.4543 RON tax) — **VERIFIED**
- **New October income (`14/10/2026`, `FLUTURAS OCTOMBRIE`):** **1** record (787.42 RON commission, 7.8742 RON tax) — **VERIFIED**
- **Combined incomes:** **7** records, **2,932.85 RON** commission, **29.3285 RON** tax — **VERIFIED**
- **Fingerprints:** 60/60 unique expense SHA-256 fingerprints, 7/7 unique income SHA-256 fingerprints — **VERIFIED**
- **September 2026:** Contains only pre-existing `15/09/2026` `fluturas august` (`619.75 RON` paid in September for August). Zero `septembrie` / zero-value transaction is fabricated — **VERIFIED**

---

## 5. Production Pre-Flight (Read-Only)

Checked live against `mmktsdtuyejqpbvohmep`:
- `public.insurance_financial_expenses`: **DOES NOT EXIST** (`PGRST205`) — **VERIFIED**
- `public.insurance_financial_income`: **DOES NOT EXIST** (`PGRST205`) — **VERIFIED**
- `public.insurance_financial_ledger`: **DOES NOT EXIST** (`PGRST205`) — **VERIFIED**
- `public.profiles`: **EXISTS** (`count = 1`, `role = 'ADMIN'`) — **VERIFIED**
- Conflicting objects / partial migration data: **NONE** — **VERIFIED**

---

## 6. Controlled Production Execution Runbook (13 Steps)

### Step 1: Pre-execution Backup / Recovery Checkpoint
- **Action:** Verify Supabase Dashboard Point-in-Time / Daily Backup status for `mmktsdtuyejqpbvohmep` and confirm `git status` is clean of unintended edits.
- **Expected Result:** Backup checkpoint confirmed; no financial tables exist yet.
- **Verification Query:** `SELECT to_regclass('public.insurance_financial_expenses'), to_regclass('public.insurance_financial_income');` → both `NULL`.
- **Failure Condition:** Either table already exists unexpectedly → **STOP** and inspect existing rows before proceeding.
- **Recovery:** No changes made; safe to abort.

### Step 2: Apply Corrected Migration `013`
- **Action:** Execute `supabase/migrations/013_insurance_financial_ledger.sql` in Supabase SQL Editor on `mmktsdtuyejqpbvohmep`.
- **Expected Result:** Creates `insurance_financial_expenses`, `insurance_financial_income`, 10 indexes, 10 RLS policies, `update_financial_timestamp()`, and 2 triggers.
- **Verification (Step 3):**
  ```sql
  SELECT tablename, rowsecurity FROM pg_tables
  WHERE schemaname = 'public' AND tablename IN ('insurance_financial_expenses', 'insurance_financial_income');
  SELECT policyname, tablename, cmd, roles FROM pg_policies
  WHERE schemaname = 'public' AND tablename IN ('insurance_financial_expenses', 'insurance_financial_income');
  ```
- **Failure Condition:** Any SQL error or `rowsecurity = false`.
- **Recovery:** Fix SQL error; if partial objects created before any data write, drop only the newly created financial tables/function.

### Step 4: Apply Corrected Migration `014`
- **Action:** Execute `supabase/migrations/014_normalize_financial_ledger_2026.sql` in Supabase SQL Editor.
- **Expected Result:** Succeeds idempotently (`0` rows updated on empty tables).
- **Verification (Step 5):** `SELECT column_name FROM information_schema.columns WHERE table_schema='public' AND table_name='insurance_financial_expenses' AND column_name IN ('raw_category','raw_supplier');` → 2 rows.
- **Failure Condition:** SQL error.
- **Recovery:** Inspect error; `014` is idempotent and non-destructive.

### Step 6: Apply Corrected Migration `015`
- **Action:** Execute `supabase/migrations/015_add_expense_type_and_assets.sql` in Supabase SQL Editor.
- **Expected Result:** Adds 10 columns to expenses + `record_month` to income; inserts Row 46 (`MacBook`, `2026-06-01`, `raw_date = '06/2026'`) and Row 47 (`Cooler Laptop Myria`, `2026-06-21`).
- **Verification (Step 7):**
  ```sql
  SELECT source_row, description, expense_date, raw_date, is_asset, total_amount, fingerprint
  FROM public.insurance_financial_expenses ORDER BY source_row;
  ```
  → Expect exactly 2 rows (rows 46 & 47).
- **Failure Condition:** SQL error or unexpected row count (`!= 2`).
- **Recovery:** Do not run `DELETE` blindly; inspect `source_row` / `fingerprint` and resolve.

### Step 8: Seed 53 Static Expenses & 6 Static Incomes
- **Action:** Run controlled Node seed script reading `existing_expenses` (53) and `existing_incomes` (6) from `scripts/financial_ledger_2026_manifest.json` using `ON CONFLICT (fingerprint) DO NOTHING` (rows 46 & 47 from `015` will be skipped idempotently, leaving 53 expenses + 6 incomes).
- **Expected Result:** `53` expenses (`12,969.20 RON`), `6` incomes (`2,145.43 RON`, `21.4543 RON` tax).
- **Verification Query:**
  ```sql
  SELECT COUNT(*), SUM(total_amount) FROM public.insurance_financial_expenses;
  SELECT COUNT(*), SUM(commission_received), SUM(tax_1_percent) FROM public.insurance_financial_income;
  ```
- **Failure Condition:** Count/sum mismatch or fingerprint conflict with differing values → **STOP** and report conflict.
- **Recovery:** Preserve all inserted rows; inspect conflicting fingerprint only.

### Step 9: Insert 7 New Fuel Expenses & 1 October Income
- **Action:** Run controlled Node insert script reading `new_expenses` (7) and `new_incomes` (1) from `scripts/financial_ledger_2026_manifest.json` using `ON CONFLICT (fingerprint) DO NOTHING`.
- **Expected Result:** 7 new expenses (`1,220.53 RON`) + 1 new income (`787.42 RON` / `7.8742 RON` tax) inserted.
- **Verification (Steps 10 & 11):**
  ```sql
  SELECT COUNT(*) AS exp_count, SUM(total_amount) AS exp_total FROM public.insurance_financial_expenses;
  -- Expected: 60, 14189.73
  SELECT COUNT(*) AS inc_count, SUM(commission_received) AS comm_total, SUM(tax_1_percent) AS tax_total
  FROM public.insurance_financial_income;
  -- Expected: 7, 2932.85, 29.3285
  SELECT COUNT(*) FROM public.insurance_financial_income WHERE LOWER(description) LIKE '%septembrie%';
  -- Expected: 0
  ```
- **Failure Condition:** Any count or decimal sum mismatch.
- **Recovery:** Preserve existing rows; inspect specific `source_row` / `fingerprint` discrepancy.

### Step 12: Verify Application Reads & Writes Persist
- **Action:** Verify `GET /api/admin/insurance/financial/expenses`, `income`, `overview` return `source: 'database'` with `60` expenses and `7` incomes; verify a test read/write cycle (only if authorized).
- **Expected Result:** `source: 'database'`, exact totals displayed.
- **Failure Condition:** `source: 'static_fallback'` or `503` error.
- **Recovery:** Check `PostgREST` schema cache (`NOTIFY pgrst, 'reload schema';`) if tables were just created.

### Step 13: Verify Vercel & Cloudflare Behavior
- **Action:** After explicit deployment approval, deploy updated code to Vercel (`https://sales.cristianvaduva.com`) and Cloudflare (`https://crm.cristianvaduva.com`) and verify `/admin/insurance/financial` renders `60` expenses (`14.189,73 RON`) and `7` incomes (`2.932,85 RON`) identically on both platforms.
- **Expected Result:** Identical persistent data on both Vercel and Cloudflare.
- **Failure Condition:** Platform discrepancy or `500`/`503` error.
- **Recovery:** Inspect server logs on the failing platform; database remains intact.

---

## 7. Final Verdict

**READY FOR OWNER APPROVAL**
