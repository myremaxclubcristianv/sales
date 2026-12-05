# CRM SALES — Forensic Data Integrity Audit

**Date:** 2026-12-05  
**Target Supabase Project:** `mmktsdtuyejqpbvohmep`  
**Mode:** Strictly Read-Only Forensic Investigation (**NO repairs, NO imports, NO code edits, NO deployments executed**)

---

## A. Executive Verdict

**`DISCREPANCIES FOUND`**

The Chestertons database import (`1,338` new rows) succeeded cleanly with **zero data loss, zero duplicates, and zero overwrites of the `229` pre-existing rows**. However, **three real discrepancies** were identified:
1. **UI Truncation (~300 visible vs. 1,567 in DB):** `src/app/admin/requests/chestertons/page.tsx` fetches only `{ pageSize: 300 }` (alphabetically first 300 `import_source_id`s), hiding **1,267** valid database rows and distorting status counters (e.g., `AM_VORBIT` drops from `2` in DB to `0` in UI; `NEINTERESAT` drops from `1` to `0`; `REZERVAT` drops from `11` to `4`; `NUMAR_INCORECT` drops from `3` to `2`), while the header still hardcodes `"229 cereri"` and `getChestertonsMetrics()` reads the static 229-item TS array.
2. **Ghergu Celina Travel Policy Missing:** Client **Ghergu Celina** (`id: 046217c8-d0d5-42a0-88c0-f988ac375f85`) **already exists** in `public.clients` (`ACTIVE`, `GENERALI_CRM`), but has **0** policies in `public.insurance_policies` (no Travel policy starting `2026-10-28` exists in DB or `~/Downloads`).
3. **Authenticated Browser UI/API Audit:** **BLOCKED** (`DevToolsActivePort` stale from Nov 28; Chrome remote debugging not active).

---

## B. Chestertons Reconciliation

- **Source File:** `~/Downloads/exportcereri17643982620261241533203338.csv`
  - **Size:** `528,234` bytes | **SHA-256:** `70166214ba216068e010c92e398a3a0f189a941dd021f7fc4c412efaf9bf808c`
  - **Headers:** `38` columns | **Physical lines:** `3,371` | **Valid data rows:** `1,412` | **Invalid/empty/missing-ID rows:** `0` | **Duplicate source IDs:** `0`

| Category | Count | Evidence | Status |
|---|---:|---|---|
| `EXISTING_BEFORE_IMPORT` | **229** | `created_at::date < '2026-12-05'` (`2026-10-19`) in `public.chestertons_requests` | **VERIFIED** |
| `NEWLY_IMPORTED` | **1,338** | `created_at::date = '2026-12-05'` in `public.chestertons_requests` | **VERIFIED** |
| `DUPLICATE_SKIPPED` | **74** | CSV IDs already present in DB; skipped without modification | **VERIFIED** |
| `MATCHED_EXISTING` | **74** | `72` exact matches + `2` differing (`CC13195` agent, `CC61412` email) kept as DB values | **VERIFIED** |
| `UPDATED_EXISTING` | **0** | `old_updated_today = 0` (`COUNT(*) FILTER (WHERE created_at::date < '2026-12-05' AND updated_at::date = '2026-12-05')`) | **VERIFIED** |
| `MISSING_FROM_PRODUCTION` | **0** | All `1,412` CSV IDs present in `1,567` DB rows | **VERIFIED** |
| `REJECTED_OR_INVALID` | **0** | All `1,338` new rows inserted cleanly (`9` with empty `Cumparator` stored as `''`) | **VERIFIED** |
| `AMBIGUOUS_MATCH` | **0** | Deterministic `import_source_id` unique key | **VERIFIED** |
| **Total DB Rows / Distinct IDs** | **1,567 / 1,567** | `0` duplicates (`1,515` `Activa`, `51` `Retrasa`, `1` `Blank`) | **VERIFIED** |
| **Current UI Rows Loaded** | **300** | `page.tsx` line 13: `getChestertonsRequests({ pageSize: 300 })` | **VERIFIED (DISCREPANCY)** |

---

## C. Existing Request Preservation (208 vs. 229)

- **Why 229 instead of 208?** The actual pre-import database baseline on `2026-12-05` was **229** rows (created `2026-10-19 17:41:23..24+00`), matching `src/lib/data/verified-chestertons-requests-dataset.ts` (`Total records: 229 (File 1: 120, File 2: 109)`). The `208` figure referenced an earlier count prior to the second file/additions.
- **Preservation Proof:** `old_updated_today = 0` in `public.chestertons_requests`; `0` of the `229` pre-existing rows had `updated_at` touched on `2026-12-05`, and `0` fields differed against the pre-import snapshot (`db_chestertons.json`). **VERIFIED**.

---

## D. Status Integrity (`Sunat` Investigation)

1. **Literal `Sunat` status (`public.clients`):** Defined in `src/lib/types/crm.ts` (`id: 'CONTACTED', label: 'Sunat'`). In `public.clients`, `CONTACTED` currently has **30** rows (`0` deleted or altered). **VERIFIED**.
2. **Chestertons workflow statuses (`public.chestertons_requests`):** Uses `CHESTERTONS_CRM_STATUSES` (`NESUNAT`, `AM_VORBIT`, `INTERESAT`, `NUMAR_INCORECT`, `REZERVAT`, etc. — there is no `Sunat` status in Chestertons).
   - **Why counters dropped to `0` in Chestertons UI:** `ChestertonsRequestsView.tsx` computes `crmStatusCounts` only from `requestsList` (the **300** alphabetically-first rows). After importing `1,338` new IDs (`CC10032`..`CC2xxxx`), previously visible non-`NESUNAT` rows (`CC30958`, `CC3636` = `AM_VORBIT`; `CC29188` = `NEINTERESAT`; 7 of 11 `REZERVAT` rows; 1 of 3 `NUMAR_INCORECT` rows) were pushed past alphabetical position 300!

| Status (`chestertons_requests.crm_status`) | Full DB Count (`1,567`) | Top-300 UI Count | Explanation |
|---|---:|---:|---|
| `NESUNAT` | 1,546 | 290 | `1,256` rows hidden past `pageSize: 300` |
| `REZERVAT` | 11 | 4 | `7` rows (`CC22465`..`CC9299`) pushed past row 300 |
| `INTERESAT` | 3 | 3 | All 3 (`CC10179`, `CC17168`, `CC20296`) within top 300 |
| `NUMAR_INCORECT` | 3 | 2 | `CC29540` pushed past row 300 |
| `AM_VORBIT` | **2** | **0** | Both (`CC30958`, `CC3636`) pushed past row 300 |
| `NEINTERESAT` | **1** | **0** | `CC29188` pushed past row 300 |
| `NU_RASPUNDE` | 1 | 1 | `CC2178` within top 300 |

---

## E. Ghergu Celina & Travel Insurance (`28.10.2026`)

- **Exists in `public.clients`:** **YES** (`id: 046217c8-d0d5-42a0-88c0-f988ac375f85`, `first_name: "Ghergu"`, `last_name: "Celina"`, `status: "ACTIVE"`, `lead_source: "GENERALI_CRM"`, `has_phone: true`, `has_email: true`, `created_at: 2026-10-06`). **VERIFIED**.
- **Exists in `chestertons_requests` / `leads`:** **NO** (only unrelated `CC15166` `Victoria Gherghines Dinu`). **VERIFIED**.
- **Travel Policy Linked:** **NO** (`public.insurance_policies` has `7` rows total: `1` RCA + `6` HOME; `0` linked to `046217c8-d0d5-42a0-88c0-f988ac375f85`, `0` Travel policies, `0` policies starting `2026-10-28`). Her 2 `activities` (`2026-10-19`, `2026-10-21`) do not mention `Travel` or `28.10.2026`, and `~/Downloads` has no policy file for her. **VERIFIED**.
- **Missing fields required to create policy:** `insurer`, `expiry_date` (and optionally `policy_number`, `premium`, `currency`). **REQUIRES OWNER ACTION**.

---

## F. Financial Ledger Verification

- `public.insurance_financial_expenses`: **60** records, **14,189.73 RON** (including 7 fuel expenses & 3 assets: MacBook, Cooler Laptop Myria, Tableta Honor) — **VERIFIED**.
- `public.insurance_financial_income`: **7** records, **2,932.8500 RON** commission, **29.3285 RON** 1% tax (including October `787.42` / `7.8742` and 0 zero-value September rows) — **VERIFIED**.

---

## G. Vercel & Cloudflare Status

- Unauthenticated checks (`https://sales.cristianvaduva.com` & `https://crm.cristianvaduva.com`): `/admin/insurance/financial` → `307`, `/api/admin/insurance/financial/expenses` → `401` — **VERIFIED**.
- Authenticated UI/API checks: **BLOCKED** (Chrome `DevToolsActivePort` stale from Nov 28).
- **Manual Verification Checklist (for Owner):**
  1. Log in as admin on both `https://sales.cristianvaduva.com` and `https://crm.cristianvaduva.com`.
  2. Open `/admin/insurance/financial` → confirm `60` expenses (`14.189,73 RON`), `7` incomes (`2.932,85 RON` / `29,3285 RON` tax), and October `787,42 RON`.
  3. Open `/admin/requests/chestertons` → confirm UI currently shows `300` rows due to `pageSize: 300` (until remediated).
  4. Open `/admin/clients` → search `Ghergu Celina` (`046217c8-d0d5-42a0-88c0-f988ac375f85`) and confirm `CONTACTED` (`Sunat`) shows `30` clients.

---

## I. Proposed Remediation Plan — NO EXECUTION

1. **Chestertons UI Pagination & Metrics Fix (Code-only, 0 DB changes):**
   - **Affected files:** `src/app/admin/requests/chestertons/page.tsx`, `src/app/admin/requests/chestertons/ChestertonsRequestsView.tsx`, `src/lib/db/chestertons-requests.ts`.
   - **Operation:** Update `getChestertonsRequests` / `page.tsx` to load all `1,567` rows (or wire server-side pagination/API filtering), update `getChestertonsMetrics()` to aggregate from `public.chestertons_requests` (paginated >1000 rows) instead of `VERIFIED_CHESTERTONS_REQUESTS`, and replace the hardcoded `"229 cereri"` label with `metrics.totalRequests`.
   - **Risk:** Low (read-only UI/query change; zero DB mutation).
   - **Rollback:** Revert the 3 TS/TSX files and redeploy.
2. **Ghergu Celina Travel Policy (Data addition, 0 schema changes):**
   - **Target:** `public.insurance_policies` linked to existing `client_id = '046217c8-d0d5-42a0-88c0-f988ac375f85'` (`product = 'Travel'`, `start_date = '2026-10-28'`).
   - **Required Owner Input:** `insurer`, `expiry_date` (and optionally `policy_number`, `premium`, `currency`).
   - **Rollback:** Delete only the newly inserted policy UUID if needed.

**Requires explicit owner approval before any code change, deployment, or policy creation.**
