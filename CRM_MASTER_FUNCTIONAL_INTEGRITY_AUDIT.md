# CRM SALES — Master Functional Integrity Audit & Remediation Plan

**Date:** 2026-12-05  
**Repository:** `/Users/cristianvaduva/Projects/CRM SALES`  
**Supabase Production Project:** `mmktsdtuyejqpbvohmep`  
**Vercel Production:** `https://sales.cristianvaduva.com` (`origin/main` @ `8da28d4`)  
**Cloudflare Production:** `https://crm.cristianvaduva.com` (`origin/release/cloudflare-workers` @ `b980105`)  
**Audit Mode:** **READ-ONLY FORENSIC AUDIT** (zero production writes, zero migrations, zero commits/pushes/deployments)

---

## Companion Deliverables
- [CRM_DATA_INTEGRITY_BASELINE.md](file:///Users/cristianvaduva/Projects/CRM%20SALES/CRM_DATA_INTEGRITY_BASELINE.md)
- [CRM_CLIENT_IDENTITY_AND_SYNCHRONIZATION_MAP.md](file:///Users/cristianvaduva/Projects/CRM%20SALES/CRM_CLIENT_IDENTITY_AND_SYNCHRONIZATION_MAP.md)
- [CRM_GLOBAL_SEARCH_COVERAGE_MATRIX.md](file:///Users/cristianvaduva/Projects/CRM%20SALES/CRM_GLOBAL_SEARCH_COVERAGE_MATRIX.md)
- [CRM_MODULE_CRUD_CAPABILITY_MATRIX.md](file:///Users/cristianvaduva/Projects/CRM%20SALES/CRM_MODULE_CRUD_CAPABILITY_MATRIX.md)

---

## 1. Confirmed Defects & Root Causes

### Defect 1 — Split Client Identity & Missing CNP / Address in Insurance Views (`VERIFIED`, Risk: **HIGH**)
- **Affected Module:** Insurance (`Insurance → Clienți`, `Insurance → Polițe & Contracte`, `InsuranceClientDetailView`)
- **Affected API / Function:** `mergeCrmInsuranceClients()` in `src/lib/db/insurance-isolated.ts:387-557`; `create_insurance_client_full` RPC in `supabase/migrations/006_insurance_client_fields.sql:208-245` & `009_harden_security_definer_and_grants.sql:69-110`.
- **Affected DB Table & Relationship:** `public.clients` (`cnp`, `address`, `city`, `county`, `postal_code`, `whatsapp`, `date_of_birth`, `personal_notes`) vs nonexistent `public.insurance_clients`.
- **Evidence:** Read-only DB query confirmed Ghergu Celina (`046217c8-d0d5-42a0-88c0-f988ac375f85`) has `has_cnp = true` and `has_address = true` in `public.clients`. However, `mergeCrmInsuranceClients()` only selects `id, first_name, last_name, phone, email, status, lead_source, personal_notes, created_at` and hardcodes `cnp: null, address: null` (`L432-433`). Additionally, `create_insurance_client_full` discards submitted `client.cnp`.
- **Impact:** Updating CNP or address in `/admin/clients/[id]` is invisible in `/admin/insurance/clients/[id]`.
- **Proposed Minimal Repair:** Select `cnp`, `address`, `city`, `county`, `postal_code`, `whatsapp`, `date_of_birth` in `mergeCrmInsuranceClients()` and project them onto `InsuranceClientDetailItem` (keeping `maskCNP` in UI); update `create_insurance_client_full` only if authorized via controlled migration.
- **Regression Test:** Verify `getInsuranceClientById()` returns `cnp` and `address` from `public.clients` and masks CNP in `InsuranceClientDetailView` by default.

### Defect 2 — CNP Privacy & Authorization Leaks (`VERIFIED`, Risk: **CRITICAL**)
- **Affected Module:** Global Quick Search, Client Duplicate Check, Insurance Raw Inspector
- **Affected API / Function:** `GET /api/search` (`src/app/api/search/route.ts:88, 96, 107`), `POST /api/clients/quick` (`L86-96`), `POST /api/clients/check-duplicates` (`L18-19`), `InsuranceClientDetailView.tsx:469-495` (`showRawInspector`), `PATCH /api/clients/[id]` (missing `validateCnp`).
- **Evidence:** `/api/search` searches `cnp.ilike.%${t}%` using `createAdminClient()` and returns plaintext `CNP: ${c.cnp}` in `subtitle`. `checkDuplicateClients()` runs `select('*')` and returns unmasked `cnp` in `duplicates`.
- **Impact:** Violates CNP privacy rules (exposed in search index/responses/raw inspector).
- **Proposed Minimal Repair:** Remove `cnp` from `/api/search` filters, `select()`, and `subtitle`; mask/omit `cnp` in `checkDuplicateClients()` and `showRawInspector`; validate `cnp` in `PATCH /api/clients/[id]`.
- **Regression Test:** Assert `/api/search?q=<cnp>` returns 0 results and no response item contains `CNP:`.

### Defect 3 — Notes Do Not Persist in `InsuranceClientDetailView` (`VERIFIED`, Risk: **CRITICAL**)
- **Affected Module:** Insurance Client Profile (`/admin/insurance/clients/[id]`)
- **Affected API / Function:** `handleAddNote` in `src/app/admin/insurance/clients/[id]/InsuranceClientDetailView.tsx:36, 44-55`; `loadFallbackInsuranceClients()` in `src/lib/db/insurance-isolated.ts`.
- **Affected DB Table & Relationship:** `public.activities` (`type = 'NOTE'`, `client_id -> public.clients.id`); `public.insurance_client_notes` does not exist in production.
- **Evidence:** `handleAddNote` mutates only local React state (`setNotesList([note, ...notesList])`) with no `fetch()`, no `/api/insurance/clients/[id]/notes` route exists, and `mergeCrmInsuranceClients()` never queries `public.activities` (`type = 'NOTE'`) — whereas `/admin/clients/[id]` (`ClientWorkspaceTabs`) persists notes into `public.activities`. (In prod, Ghergu Celina has `4` rows in `public.activities`, while any note added via `InsuranceClientDetailView` was never sent to the server.)
- **Impact:** User-added notes appear temporarily and vanish on page reload.
- **Proposed Minimal Repair:** Load `public.activities` (`type = 'NOTE'`) in `mergeCrmInsuranceClients()` for `notes_list`, and wire `handleAddNote` in `InsuranceClientDetailView.tsx` to `POST /api/clients/${client.id}/notes` (with loading, disabled button, and error display; only append after HTTP 201 confirmation). For non-UUID static fallback IDs, either resolve canonical `public.clients.id` or show explicit read-only warning.
- **Regression Test:** Add note via mocked `/api/clients/[id]/notes`, verify `notesList` updates only on 201, and verify `getInsuranceClientById()` reloads persisted `activities` notes.

### Defect 4 — Zero-Policy Clients Appear in Insurance Active Clients (`VERIFIED`, Risk: **HIGH**)
- **Affected Module:** Insurance → Active Clients (`/admin/insurance/clients`, `/api/insurance/clients`, `/admin/insurance`)
- **Affected API / Function:** `getInsuranceClients()` / `mergeCrmInsuranceClients()` (`src/lib/db/insurance-isolated.ts:541-551`), `InsuranceClientsView.tsx`.
- **Affected DB Table:** `public.clients` (`80` total, `60` `GENERALI_CRM`, `77` with zero policies, only `3` with `public.insurance_policies`).
- **Evidence:** `mergeCrmInsuranceClients()` unconditionally loads all `clients` with `lead_source = 'GENERALI_CRM'` even when they have `policies.length === 0`. Meanwhile, `InsuranceClientsView.tsx` only filters out zero-policy clients when `productFilter !== 'ALL'` or `urgencyFilter !== 'ALL'`.
- **Impact:** ~57+ zero-policy `GENERALI_CRM` clients pollute the Insurance Active Clients list and inflate `totalClients` / `activeClients` metrics.
- **Proposed Minimal Repair:** Filter `getInsuranceClients()` (and `getInsuranceMetrics()`) to require `policies.length > 0` for the Insurance Active Clients view/API (while preserving expired policies and keeping zero-policy clients untouched in `/admin/clients`). Document exact eligibility rules for `EXPIRED` vs `CANCELLED`.
- **Regression Test:** Verify zero-policy `GENERALI_CRM` clients are excluded from `getInsuranceClients()` and `getInsuranceMetrics()` but remain in `getClients()`, and expired-policy clients (Ghergu Celina) remain included.

### Defect 5 — Global Quick Search Incomplete Coverage & `Cmd/Ctrl+K` Listener Bug (`VERIFIED`, Risk: **HIGH**)
- **Affected Module:** Global Quick Search (`CommandPalette.tsx`, `PrivateLayout.tsx`, `/api/search/route.ts`)
- **Evidence:**
  - `PrivateLayout.tsx` shows `<kbd>⌘K</kbd>` but has no `keydown` listener to open `CommandPalette`; `CommandPalette` only handles `Cmd/Ctrl+K` when `isOpen` is already `true`.
  - `/api/search` only searches 6 tables (`clients`, `insurance_policies`, `companies`, `chestertons_requests`, `leads`, `properties`), capped at `limit(6..8)`, with **no** `tasks`, `follow_ups`, `viewings`, `activities` (`NOTE` contents), `contacts`, `credit_cases`, `offers`, `opportunities`, or `requests`.
  - No relevance ranking (exact matches not boosted above partial matches), no pagination, unescaped PostgREST `.or(...)` interpolation, and diacritic normalization is one-directional.
- **Proposed Minimal Repair:** Add global `Cmd/Ctrl+K` listener in `PrivateLayout.tsx`; extend `/api/search` to search `activities` (`type = 'NOTE'`), `tasks`, `follow_ups`, `contacts`, `credit_cases`, `requests`, `offers`, `opportunities`, `viewings`; escape PostgREST filter characters; add exact/prefix/substring relevance ranking; support `limit`/`offset` or "show more" per group; remove `cnp`.
- **Regression Test:** Search customer name, note content sentence, policy number, task title, and verify authorization + CNP exclusion.

### Defect 6 — Calendar & Task Rescheduling Gaps + Timezone/UTC Bugs (`VERIFIED`, Risk: **HIGH**)
- **Affected Module:** Calendar (`/admin/calendar`), Tasks (`/admin/tasks`, `/admin/tasks/new`), Follow-ups (`/admin/follow-ups`)
- **Evidence:**
  - `/admin/tasks` (`TasksTable.tsx`) only supports toggle `TODO`/`DONE` and `DELETE`; **no edit/reschedule modal or date picker** exists.
  - `/admin/tasks/new/page.tsx:42` calls `fetch('/api/clients')`, which returns **`405 Method Not Allowed`** (`src/app/api/clients/route.ts` only exports `POST`).
  - `CalendarView.tsx` has **no drag-and-drop** and **no edit/reschedule modal** for tasks, follow-ups, or viewings; `week` view is declared in `ViewMode` (`L43`) but unimplemented.
  - **UTC/Timezone shift bugs:** Naive strings `${due_date}T${due_time}:00` (without `Europe/Bucharest` offset) are parsed by Postgres as UTC; `CalendarView.tsx:133-134, 161-162` uses `.toISOString().slice(0, 10)` on local midnight filler days (off-by-one day in `Europe/Bucharest`); `calendar.ts` uses `now.toISOString().slice(0, 10)` and `.toLocaleTimeString()` without `timeZone: 'Europe/Bucharest'`.
  - `PATCH /api/tasks/[id]`, `PATCH /api/follow-ups/[id]`, `PATCH /api/viewings/[id]` pass raw `body` without field allowlisting, and only check `auth.getUser()` instead of `requireAdminSession()`.
  - `getFollowUpsByView` (`follow-ups.ts:195-205`) marks birthday acknowledgments without filtering by year.
- **Proposed Minimal Repair:** Add explicit Edit/Reschedule modal (with `Europe/Bucharest` date + time) + optional drag-and-drop in `CalendarView.tsx` and `TasksTable.tsx`; fix `tasks/new` client selector; standardize `Europe/Bucharest` date/time conversion helpers; allowlist `PATCH` payloads and enforce `requireAdminSession()`.
- **Regression Test:** Reschedule task across days/months and verify `due_date` persists in DB without UTC off-by-one shift or altering other tasks.

---

## 2. Phase 8 & Phase 9 Findings (`VERIFIED` / `NOT VERIFIED`)

- **Performance:** `getInsuranceClients()` and `getMasterCalendarEvents()` load full tables into memory (acceptable at current scale: `80` clients, `8` policies, `1` task, `10` follow-ups; should add `.limit()` guards and avoid N+1).
- **Security:** `src/proxy.ts` enforces `AUTHORIZED_ADMIN_EMAIL` at the edge for `/admin/*` and most `/api/*`, and Supabase RLS restricts writes to `ADMIN`/`AGENT`, **but** 30+ `/api/**` handlers only call `supabase.auth.getUser()` instead of `requireAdminSession()`, and `/api/search` uses `createAdminClient()` (bypassing RLS).
- **Release Targets:** `origin/main` (Vercel `sales.cristianvaduva.com`) and `origin/release/cloudflare-workers` (Cloudflare `crm.cristianvaduva.com`) are independent branches requiring separate builds (`npx next build --webpack` / Vercel vs `npm run build:worker` with Node 22 + `opennextjs-cloudflare deploy`).
- **Live Authenticated Browser UI:** **NOT VERIFIED / BLOCKED** (no authenticated Chrome session in CLI).

---

## 3. Prioritized Implementation Plan (Independently Testable Phases)

| Priority | Phase | Scope | Key Files |
|---|---|---|---|
| **P0** | **1A** | Remove CNP from `/api/search`, mask `duplicates` & `showRawInspector`, project `cnp` & `address` in `mergeCrmInsuranceClients()` | `src/app/api/search/route.ts`, `src/lib/db/clients.ts`, `src/lib/db/insurance-isolated.ts`, `InsuranceClientDetailView.tsx` |
| **P0** | **1B** | Persist notes in `InsuranceClientDetailView` via `/api/clients/[id]/notes` + load `activities` (`type = 'NOTE'`) in `insurance-isolated.ts` | `InsuranceClientDetailView.tsx`, `src/lib/db/insurance-isolated.ts` |
| **P1** | **2** | Exclude zero-policy clients from Insurance Active Clients (`getInsuranceClients` & `getInsuranceMetrics`), keeping expired policies & general `/admin/clients` untouched | `src/lib/db/insurance-isolated.ts`, `src/app/admin/insurance/clients/InsuranceClientsView.tsx` |
| **P1** | **3** | Fix `Cmd/Ctrl+K` listener, expand `/api/search` across notes/tasks/follow-ups/contacts/credit/requests/offers/opportunities/viewings, add relevance ranking & PostgREST escaping | `PrivateLayout.tsx`, `CommandPalette.tsx`, `src/app/api/search/route.ts` |
| **P2** | **4** | Add Task/Calendar edit & reschedule modal + drag-and-drop, fix `tasks/new` `GET /api/clients` 405 bug, standardize `Europe/Bucharest` date/time handling, allowlist `PATCH` payloads | `CalendarView.tsx`, `TasksTable.tsx`, `tasks/new/page.tsx`, `src/lib/db/calendar.ts`, `src/lib/db/follow-ups.ts`, `src/app/api/tasks/[id]/route.ts` |
| **P2** | **5** | Harden remaining `/api/**` routes with `requireAdminSession()`, complete missing UI edit/delete controls per CRUD matrix, and run full regression suite across both Vercel & Cloudflare branches | `src/app/api/**`, `tests/*` |

---

## STOP GATE

Per Phase 10 instructions, **no code edits, production database writes, schema migrations, commits, pushes, or deployments were executed**. Review this audit and approve which implementation phase to start first.
