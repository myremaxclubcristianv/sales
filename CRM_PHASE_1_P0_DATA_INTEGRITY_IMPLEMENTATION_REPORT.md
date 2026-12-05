# CRM SALES — Phase 1 P0 Data Integrity Implementation Report

**Date:** 2026-12-05  
**Repository:** `/Users/cristianvaduva/Projects/CRM SALES`  
**Supabase Production Project:** `mmktsdtuyejqpbvohmep`  
**Mode:** Local implementation + regression tests (**STOP GATE: zero commits, pushes, deployments, or production DB writes executed**)

---

## 1. Confirmed Root Causes (`VERIFIED`)

1. **P0.1 (Canonical Identity & CNP Projection):** `mergeCrmInsuranceClients()` in `src/lib/db/insurance-isolated.ts` omitted `cnp`, `address`, `city`, `county`, `postal_code`, `whatsapp`, and `date_of_birth` from `public.clients` queries and hardcoded `cnp: null, address: null`. Separately, `GET /api/search` searched and exposed plaintext `CNP: ...` in `subtitle`; `POST /api/clients/quick` and `POST /api/clients/check-duplicates` returned unmasked `cnp` in `duplicates`; `PATCH /api/clients/[id]` did not validate `cnp`; and `InsuranceClientDetailView` raw inspector dumped `source_data` without redacting `cnp`.
2. **P0.2 (Insurance Profile Notes Persistence):** `handleAddNote()` in `InsuranceClientDetailView.tsx` only appended a synthetic object (`manual-note-${Date.now()}`) to local React state without calling any API, and `mergeCrmInsuranceClients()` never loaded `type = 'NOTE'` rows from `public.activities`.
3. **P0.3 (Zero-Policy Clients in Insurance Active Clients):** `mergeCrmInsuranceClients()` unconditionally added all `60` `public.clients` rows with `lead_source = 'GENERALI_CRM'` even though `~57+` had zero policies.

---

## 2. Implementation Details (`VERIFIED`)

### P0.1 — Canonical Client Identity & CNP Security
- **`src/lib/db/insurance-isolated.ts`:**
  - Extended `RawCrmClientRow` and `public.clients` / `insurance_policies` joins to select `cnp, address, city, county, postal_code, whatsapp, date_of_birth`.
  - Added `formatCrmAddress()`, `mergeNonEmptyField()`, and `enrichClientFromCrm()`: projects non-empty `cnp`, `address`, `phone`, `email` onto Insurance client records, records `source_data.canonical_client_id = c.id`, **never** overwrites non-empty fields with `NULL`, and flags `source_data.identity_conflict = true` instead of silently overwriting conflicting values.
- **`src/app/api/search/route.ts`:** Removed `cnp.ilike` filter, removed `cnp` from `.select()`, and removed `CNP: ...` from result `subtitle`.
- **`src/app/api/clients/quick/route.ts` & `src/app/api/clients/check-duplicates/route.ts`:** Masked `cnp` as `'•••••••••••••'` inside `duplicates` responses.
- **`src/app/api/clients/[id]/route.ts`:** Added `validateCnp()` validation on `PATCH` when non-empty `cnp` is provided (`400` on invalid CNP; normalizes valid CNP).
- **`src/app/admin/insurance/clients/[id]/InsuranceClientDetailView.tsx`:** Redacted any `cnp` key in `showRawInspector` JSON output; keeps `maskCNP` default masking with explicit reveal toggle.

### P0.2 — Notes Persistence via `public.activities`
- **`src/lib/db/insurance-isolated.ts`:** `mergeCrmInsuranceClients()` queries `public.activities` (`type = 'NOTE'`, ordered by `date DESC`) for all canonical `public.clients.id` UUIDs and merges them into `notes_list` without duplicating or overwriting `personal_notes`.
- **`src/app/admin/insurance/clients/[id]/InsuranceClientDetailView.tsx`:** Wired `handleAddNote()` to `POST /api/clients/${canonicalClientId}/notes` (reusing existing `addClientNote()` + RLS + `requireAdminSession()`). Added `isSavingNote` (prevents duplicate submissions), `noteError`, and `noteSuccess` states; only updates `notesList` and clears input after HTTP 201 confirmation; preserves input and shows explicit error on failure or missing canonical UUID.

### P0.3 — Insurance Active Client Zero-Policy Filter
- **`src/lib/db/insurance-isolated.ts`:**
  - Removed unconditional insertion of zero-policy `GENERALI_CRM` clients into `merged`; `public.clients` is used only to enrich policy-holding clients.
  - Added `.filter((c) => (c.policies_count || 0) > 0)` in `getInsuranceClients()` (both primary DB and fallback paths) before `filterClientItems()`, ensuring `/admin/insurance`, `/admin/insurance/clients`, `/api/insurance/clients`, search, pagination, and `getInsuranceMetrics()` share the exact same rule.
  - Clients with `EXPIRED` policies (`policies_count > 0`, e.g., Ghergu Celina's `TRAVEL` policy `3000019657555`) remain visible; all `77` zero-policy clients remain untouched in `/admin/clients`.

---

## 3. Files Changed (`7` files)

- Modified: `src/lib/db/insurance-isolated.ts`
- Modified: `src/app/admin/insurance/clients/[id]/InsuranceClientDetailView.tsx`
- Modified: `src/app/api/search/route.ts`
- Modified: `src/app/api/clients/quick/route.ts`
- Modified: `src/app/api/clients/check-duplicates/route.ts`
- Modified: `src/app/api/clients/[id]/route.ts`
- Added: `tests/phase1-p0-data-integrity.test.tsx`

---

## 4. Verification & Baseline Comparison

| Check | Status | Exact Result |
|---|---|---|
| `npm test` | **VERIFIED** | **8/8** files, **50/50** tests passed (`tests/phase1-p0-data-integrity.test.tsx`: 6/6) |
| `npx eslint` (7 Phase 1 files) | **VERIFIED** | Exit `0` (0 errors, 0 warnings) |
| `npx tsc --noEmit` (filtered to Phase 1 files) | **VERIFIED** | `0 TS errors in Phase 1 files` |
| `npx next build --webpack` | **VERIFIED** | Exit `0` (54/54 pages compiled) |
| Post-implementation DB inventory (`mmktsdtuyejqpbvohmep`) | **VERIFIED** | `clients: 80`, `insurance_policies: 8`, `activities: 240`, `expenses: 60`, `income: 7` (0 mutations) |
| Live authenticated browser UI verification | **BLOCKED** | Not yet deployed; awaiting Phase 1 review |
| Proposed Schema Migrations | **NONE REQUIRED** | No schema migration needed for Phase 1 P0 fixes (`create_insurance_client_full` RPC CNP gap remains documented for optional later phase) |

---

## STOP GATE

Phase 1 P0 implementation and regression tests are complete locally. **No commits, pushes, deployments, or production database writes were executed.** Ready for your review before Phase 2 or release.
