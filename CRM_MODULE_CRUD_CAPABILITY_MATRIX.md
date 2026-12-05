# CRM Module CRUD Capability Matrix & Calendar Audit

**Date:** 2026-12-05 (`VERIFIED` via inspection of `src/app/api/**`, `src/app/admin/**`, `src/lib/db/**`, `src/proxy.ts`)

---

## 1. Auth Architecture Summary

- **Edge Proxy (`src/proxy.ts:70-86`):** Enforces `user.email === AUTHORIZED_ADMIN_EMAIL` on `/admin/**` and `/api/**` (except whitelisted `/api/reminders/check`, `POST /api/leads`, `POST /api/analytics/track`).
- **In-Route Defense-in-Depth:** Financial, Chestertons, Client Vault, Client Notes, `POST/GET/PATCH /api/clients`, `POST/GET /api/insurance/policies`, and `/api/search` call `requireAdminSession()`. Most other `/api/**` routes only call `supabase.auth.getUser()` in-route (relying on `proxy.ts` + Supabase RLS `ADMIN`/`AGENT` role checks).

---

## 2. Module CRUD Capability Matrix

| Module / Entity | Create | View | Edit / Save | Delete / Archive | Validation & Auth | Status / Gaps |
|---|---|---|---|---|---|---|
| **Clients** (`public.clients`) | **YES** (`POST /api/clients`, `/quick`) | **YES** (`/admin/clients/[id]`) | **YES** (`PATCH /api/clients/[id]`) | **PARTIAL** (status `ARCHIVED`; no `DELETE`) | `requireAdminSession()` on `/clients` & `[id]`; `getUser()` on `/quick` | `PATCH /api/clients/[id]` skips `validateCnp()`; `checkDuplicateClients` leaks `cnp` |
| **Contacts** (`public.contacts`, 5,532) | **YES** (`POST /api/contacts`, `/import`) | **YES** (`/admin/contacts`) | **YES** (`PATCH /api/contacts/[id]`) | **YES** (`DELETE /api/contacts/[id]`) | `requireAdminSession()` on collection; `getUser()` on `[id]` & `/convert` | Functional; convert to client works |
| **Insurance Clients** (`insurance-isolated.ts`) | **PARTIAL** (`POST /api/insurance/client-full`) | **YES** (`/admin/insurance/clients/[id]`) | **NO** (read-only detail view) | **NO** | `requireAdminSession()` on `/api/insurance/clients`; `getUser()` on `[id]` | Missing `cnp`/`address` projection; zero-policy clients included; RPC drops `cnp` |
| **Insurance Policies** (`public.insurance_policies`) | **YES** (`POST /api/insurance/policies`) | **YES** (`/admin/insurance/policies`, client tabs) | **PARTIAL** (`PATCH /api/insurance/policies/[id]` exists; limited UI edit) | **PARTIAL** (`DELETE /api/insurance/policies/[id]` exists) | `requireAdminSession()` on collection; `getUser()` on `[id]` | Need full UI edit form for policy dates/status/premium/notes |
| **Notes** (`activities` `NOTE`) | **YES** in `Clients` (`POST /api/clients/[id]/notes`); **BROKEN** in `InsuranceClientDetailView` | **YES** in `Clients`; **NO** in `InsuranceClientDetailView` | **NO** (append-only) | **NO** (preserved) | `requireAdminSession()` on `/api/clients/[id]/notes` | `InsuranceClientDetailView.handleAddNote` only updates local React state |
| **Tasks** (`public.tasks`) | **BROKEN UI** (`/admin/tasks/new` calls `GET /api/clients` -> **405**) | **YES** (`/admin/tasks`, `/admin/calendar`) | **PARTIAL** (toggle `TODO`/`DONE` only; **NO edit/reschedule UI**) | **YES** (`DELETE /api/tasks/[id]`) | `getUser()` only; `PATCH /api/tasks/[id]` passes raw `body` | **Cannot reschedule or edit tasks in UI**; `tasks/new` client dropdown fails |
| **Follow-Ups** (`public.follow_ups`) | **YES** (`POST /api/follow-ups`, `ClientQuickScheduleModal`) | **YES** (`/admin/follow-ups`, `/admin/calendar`, Client 360) | **PARTIAL** (Client 360 has edit modal; `/admin/calendar` & `/admin/follow-ups` only complete/cancel) | **PARTIAL** (`DELETE /api/follow-ups/[id]`; UI cancels) | `getUser()` only; raw `PATCH` body | Naive `${due_date}T${due_time}:00` causes UTC shift; birthday ack ignores year |
| **Calendar** (`/admin/calendar`) | Follow-up modal only (raw UUID input) | Month & List views (`Week` stubbed) | **NO** (no drag-and-drop; no task/viewing/follow-up reschedule modal) | Cancel follow-up only | `getUser()` on `/api/calendar/events` | Filler days `.toISOString().slice(0,10)` off-by-one in `Europe/Bucharest` |
| **Viewings** (`public.viewings`) | **YES** (`POST /api/viewings`) | **YES** (`/admin/viewings`) | **PARTIAL** (status/feedback; no reschedule UI) | **PARTIAL** (`DELETE` API exists) | `getUser()` only; raw `PATCH` body | Missing reschedule date/time UI |
| **Leads** (`public.leads`) | **YES** (Public `POST /api/leads`) | **YES** (`/admin/leads`) | **YES** (`PATCH /api/leads/[id]`, `/convert`) | **YES** (`DELETE /api/leads/[id]`) | Rate-limited public `POST`; `getUser()` on `[id]` | Functional |
| **Properties** (`public.properties`) | **YES** (`POST /api/properties`) | **YES** (`/admin/properties/[id]`) | **YES** (`PATCH /api/properties/[id]`) | **NO** (`DELETE` not implemented) | `getUser()` only | Functional except no delete/archive UI |
| **Requests & Chestertons** | **YES** (`POST /api/requests`) | **YES** (`/admin/requests/**`) | **YES** (`PATCH /api/requests/[id]`, `chestertons/[id]`) | **NO** | `requireAdminSession()` | Functional (`1,567` Chestertons requests paginated) |
| **Credit Cases** (`public.credit_cases`) | **YES** (`POST /api/credit/cases`) | **YES** (`/admin/credit/[id]`) | **YES** (`PATCH /api/credit/cases/[id]`) | **YES** (`DELETE /api/credit/cases/[id]`) | `getUser()` only | Functional (`0` rows in prod) |
| **Companies B2B** (`public.companies`) | **NO** (seed/import) | **YES** (`/admin/insurance/firme/[id]`) | **YES** (`PATCH /api/insurance/companies/[id]`) | **NO** | `getUser()` only | Activities supported |
| **Documents & Vault** | **YES** (`POST /api/clients/[id]/documents`) | **YES** (signed URL + PIN unlock) | **NO** | **YES** (`DELETE /api/clients/[id]/documents/[docId]`) | `requireAdminSession()` + `verifyVaultSession()` | 2-layer vault auth verified |
| **Financial Ledger** | **YES** (`POST` expenses/income) | **YES** (`/admin/insurance/financial`) | **YES** (`PUT` expenses/income) | **YES** (`DELETE` expenses/income) | `requireAdminSession()` + RLS `ADMIN`/`AGENT` | `60` expenses, `7` income verified |
| **Offers / Opportunities / Campaigns** | **YES** (`POST`) | **YES** | **YES** (`PATCH`) | **YES** (`DELETE`) | `getUser()` only | `0` rows in prod |
