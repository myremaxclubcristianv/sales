# CRM SALES — Ghergu Celina Travel Policy Recovery Report

**Date:** 2026-12-05  
**Target Supabase Project:** `mmktsdtuyejqpbvohmep`  
**Scope:** Single historical Travel policy recovery for existing client `Ghergu Celina`

---

## 1. Source Values & Origin

Recovered from the owner's insurance register:
- **Client Name:** `Ghergu Celina` (`046217c8-d0d5-42a0-88c0-f988ac375f85`) — **VERIFIED**
- **Product:** `TRAVEL` — **VERIFIED**
- **Insurer:** `Generali` — **VERIFIED**
- **Issue / Start Date:** `2026-10-28` — **VERIFIED**
- **Expiry Date:** `2026-11-03` — **VERIFIED**
- **Policy Number:** `3000019657555` (extracted from `Observații`: `NR POLITA 3000019657555`; adjacent CNP ignored and never stored/logged) — **VERIFIED**
- **Premium / Currency:** `102 RON` — **VERIFIED**
- **Commission:** Unspecified (`NULL`) — **VERIFIED**
- **Source Register Status:** `ACTIV` (preserved in `notes`) — **VERIFIED**

---

## 2. Client Identity Verification (`public.clients`)

- **Client ID:** `046217c8-d0d5-42a0-88c0-f988ac375f85` — **VERIFIED**
- **Name:** `first_name = "Ghergu"`, `last_name = "Celina"` — **VERIFIED**
- **Phone Comparison:** Existing DB `0770255146` vs. register `770255146` (same number with leading `0`; preserved unmodified) — **VERIFIED**
- **Email Comparison:** Existing DB `celinaghergu@gmail.com` vs. register `celina_pochiu@yahoo.com` (discrepancy noted; existing CRM email preserved unmodified per rules) — **VERIFIED**
- **Lead Source / Status:** `GENERALI_CRM` / `ACTIVE` — **VERIFIED**

---

## 3. Duplicate Search Results (Pre-Write)

Queried `public.insurance_policies` for `policy_number ILIKE '%3000019657555%'`, `client_id = '046217c8-d0d5-42a0-88c0-f988ac375f85'`, and `insurer ILIKE '%generali%' AND start_date = '2026-10-28'`:
- **Result:** `0` existing rows (`7` total policies in table before insert). No duplicate existed — **VERIFIED**.

---

## 4. Database Operation Performed

Executed a single idempotent transactional `INSERT` into `public.insurance_policies` (`BEGIN; ... ON CONFLICT (policy_number) DO NOTHING; COMMIT;`) on `mmktsdtuyejqpbvohmep`:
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
- `commission`: `NULL`
- `status`: `EXPIRED`
- `notes`: `Registru sursă: status sursă ACTIV; Observații: NR POLITA 3000019657555`

---

## 5. Before / After Verification

| Check | Before | After | Status |
|---|---:|---:|---|
| `public.insurance_policies` total | 7 | **8** | **VERIFIED** |
| Policies for `046217c8-d0d5-42a0-88c0-f988ac375f85` | 0 | **1** (`f5a94a89-b15d-4b99-8285-2283ed2dff0e`) | **VERIFIED** |
| `public.clients` total | 80 | **80** (contact details unmodified) | **VERIFIED** |
| Joined REST read (`clients!insurance_policies_client_id_fkey`) | N/A | Returned `Ghergu Celina` + `TRAVEL` `3000019657555` | **VERIFIED** |

---

## 6. Policy Status Interpretation

- Register status `ACTIV` is preserved in `notes`.
- Operational CRM status is set to **`EXPIRED`** because `expiry_date = 2026-11-03` is 32 days prior to `2026-12-05`, matching `calculateExpiration('2026-11-03')` in `src/lib/utils/insurance-expiration.ts` (`urgency: 'EXPIRED'`, `isExpired: true`) — **VERIFIED**.

---

## 7. Tests, Limitations & Boundaries

- **Tests:** `npm test` (**6/6 files, 38/38 tests PASSED**), `npm run lint` (**0 errors**) — **VERIFIED**.
- **Application code changes:** **NOT APPLICABLE** (no code changes needed; existing schema and `insurance.ts` / `insurance-expiration.ts` handle `TRAVEL`, `RON`, `NULL` commission, and `EXPIRED` status natively).
- **Authenticated live browser UI check:** **BLOCKED** (Chrome remote debugging unavailable; DB & joined REST read verified directly).
- **Execution boundaries:** Zero commits, zero pushes, zero deployments, zero unrelated DB or code modifications — **VERIFIED**.
