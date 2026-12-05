# CRM Client Identity & Synchronization Map

**Date:** 2026-12-05 (`VERIFIED` via code inspection & read-only DB queries)

---

## 1. Split Identity Architecture (Current State)

| Entry Point | Data Loader | Source Tables / Dataset | Canonical `public.clients.id` Used? | CNP Projected? | Persisted Notes Loaded? |
|---|---|---|---|---|---|
| `/admin/clients/[id]` (`ClientWorkspaceTabs`) | `getClientById()` (`src/lib/db/clients.ts`) | `public.clients` + `activities` + `insurance_policies` | **YES** | **YES** (masked toggle) | **YES** (`activities` + `personal_notes`) |
| `/admin/insurance/[id]` (`InsuranceClientWorkspace`) | `getClientById()` / `getInsurancePolicyById()` | `public.clients` + `insurance_policies` + `activities` | **YES** | **NO** (not rendered) | **YES** (`ActivityForm`) |
| `/admin/insurance/clients/[id]` (`InsuranceClientDetailView`) | `getInsuranceClientById()` (`src/lib/db/insurance-isolated.ts`) | `VERIFIED_INSURANCE_CLIENTS` + `mergeCrmInsuranceClients()` | **PARTIAL** (CRM rows use `public.clients.id`; static rows use `verified-INSURANCE-CLIENT-*`) | **NO** (`cnp: null` hardcoded in `mergeCrmInsuranceClients`) | **NO** (only `personal_notes`; `activities` `NOTE` rows ignored) |
| `/admin/insurance/policies` | `getAllInsurancePolicies()` (`insurance-isolated.ts`) | Same fallback/merge as `getInsuranceClients()` | **PARTIAL** | **N/A** | **N/A** |

---

## 2. Root Cause: Why CNP & Address Updated in `/admin/clients` Are Missing in Insurance

1. **Canonical Field (`VERIFIED`):** `public.clients.cnp` (`TEXT`) and `public.clients.address` (`TEXT`, plus `city`, `county`, `postal_code`, `whatsapp`, `date_of_birth`) are the canonical database columns.
2. **Projection Gap (`VERIFIED`):** In `src/lib/db/insurance-isolated.ts:425-452, 460-470, 541-546`, `mergeCrmInsuranceClients()` only selects `id, first_name, last_name, phone, email, status, lead_source, personal_notes, created_at` and hardcodes `cnp: null` and `address: null`.
3. **Additional CNP Defects (`VERIFIED`):**
   - `create_insurance_client_full` RPC (`006_insurance_client_fields.sql`, `009_harden_security_definer_and_grants.sql`) does not persist `client.cnp` submitted by `NewInsuranceClientForm.tsx`.
   - `PATCH /api/clients/[id]` does not call `validateCnp()` before updating.
   - `GET /api/search` returns plaintext `CNP: ${c.cnp}` in `subtitle` (`src/app/api/search/route.ts:107`).
   - `POST /api/clients/quick` (`L86-96`) and `POST /api/clients/check-duplicates` (`L18-19`) return unmasked `cnp` inside `duplicates` (`select('*')`).
   - `InsuranceClientDetailView.tsx:469-495` (`showRawInspector`) dumps `client.source_data` unmasked.

---

## 3. Root Cause: Why Notes Disappear on Reload in `InsuranceClientDetailView`

1. `InsuranceClientDetailView.tsx:44-55` (`handleAddNote`) only mutates local React state (`setNotesList([note, ...notesList])`) with a synthetic `manual-note-${Date.now()}` ID — **no `fetch()` call is ever made**.
2. No `/api/insurance/clients/[id]/notes` endpoint exists (`src/app/api/insurance/clients/` only has `GET` routes).
3. `public.insurance_client_notes` (Migration `011`) does not exist in production.
4. `loadFallbackInsuranceClients()` in `insurance-isolated.ts` never queries `public.activities` (`type = 'NOTE'`), unlike `listClientNotes()` (`src/lib/db/client-notes.ts`) used by `ClientQuickNotePopover` and `ClientWorkspaceTabs`.

---

## 4. Root Cause: Zero-Policy Clients in Insurance Active Clients

- `mergeCrmInsuranceClients()` (`src/lib/db/insurance-isolated.ts:541-551`) queries `public.clients` where `lead_source = 'GENERALI_CRM'` (`60` rows in production, `~57+` with zero policies) and adds them unconditionally with `policies: []`, `policies_count: 0`.
- `InsuranceClientsView.tsx` only filters out zero-policy clients when `productFilter !== 'ALL'` or `urgencyFilter !== 'ALL'`.
- **Target Rule:** Keep zero-policy clients in `/admin/clients` untouched; exclude `policies_count === 0` from `getInsuranceClients()` / `getInsuranceMetrics()` (while keeping `EXPIRED` policies visible).

---

## 5. Target Canonical Synchronization Strategy

1. **Single Source of Truth:** `public.clients.id` is the canonical client identifier across `/admin/clients`, `/admin/insurance`, and `/admin/insurance/clients`.
2. **Projection Rule:** `insurance-isolated.ts` must project `cnp`, `address`, `city`, `county`, `postal_code`, `whatsapp`, `date_of_birth`, and `activities` (`type = 'NOTE'`) directly from `public.clients` / `public.activities` rather than duplicating mutable client copies.
3. **Static Dataset Reconciliation:** For the 13 `VERIFIED_INSURANCE_CLIENTS` entries (`verified-INSURANCE-CLIENT-*`), map them to their canonical `public.clients.id` UUIDs when matching records exist in `public.clients`, so edits/notes in any profile route target the same `public.clients.id`.
