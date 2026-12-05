# CRM SALES — Phase 2 P1 Global Search, Calendar & Task Implementation Report

**Date:** 2026-12-05  
**Repository:** `/Users/cristianvaduva/Projects/CRM SALES`  
**Supabase Production Project:** `mmktsdtuyejqpbvohmep`  
**Mode:** Local implementation + regression tests (**STOP GATE: zero commits, pushes, deployments, or production DB writes executed**)

---

## 1. Search Architecture, Coverage & Security (`VERIFIED`)

### P1.1 — True Global Search (`src/app/api/search/route.ts`, `CommandPalette.tsx`, `PrivateLayout.tsx`)
- **RLS & Authorization Enforcement:** Replaced `createAdminClient()` in `GET /api/search` with user-scoped `await createClient()` (`requireAdminSession()` + Supabase RLS enforced on every query).
- **CNP Security:** `cnp` is **never** indexed, queried, selected, or returned in search results across `clients` or `contacts`.
- **Expanded Entity Coverage (`Promise.allSettled` parallel execution):**
  1. `public.clients` (`first_name`, `last_name`, `email`, `phone`)
  2. `public.insurance_policies` (`policy_number`, `insurer`, `product`, `notes`)
  3. `public.activities` (`title`, `notes` — searches actual note contents)
  4. `public.tasks` (`title`, `description`)
  5. `public.follow_ups` (`reason`, `notes`)
  6. `public.contacts` (`first_name`, `last_name`, `email`, `phone`, `company_name`)
  7. `public.companies` (`name`, `tax_id`, `registration_number`, `city`, `industry`, `email`, `phone`)
  8. `public.chestertons_requests` (`getChestertonsRequests`)
  9. `public.leads` (`name`, `email`, `phone`, `message`)
  10. `public.properties` (`title`, `location`, `area`, `neighborhood`, `type`)
  11. `public.credit_cases`, `public.requests`, `public.opportunities`, `public.viewings`
- **Ranking, Deduplication, Escaping & Pagination:**
  - Escapes PostgREST filter metacharacters (`,`, `(`, `)`, `*`, `%`, `\`, `_`) via `escapePostgrestValue()`.
  - Scores matches (`100` exact title, `85` prefix, `75` word match, `60` substring, `40` subtitle match) and deduplicates by `id`.
  - Supports `page` and `pageSize` (1–50, default 25) returning `{ results, totalCount, page, pageSize, hasMore }`; `CommandPalette.tsx` renders an **"Încarcă mai multe rezultate"** button when `hasMore` is true.
- **`Cmd/Ctrl+K` Global Shortcut:** Added `window` `keydown` listener in `PrivateLayout.tsx` to toggle `commandPaletteOpen`; `CommandPalette.tsx` handles `Escape`, `ArrowDown`, `ArrowUp`, `Enter`, and diacritic-insensitive navigation filtering.

---

## 2. Calendar, Task Rescheduling & `Europe/Bucharest` Timezone Handling (`VERIFIED`)

### P1.2 — Task & Calendar Rescheduling
- **Fixed `/admin/tasks/new` `405` Bug:** Added `GET` handler to `src/app/api/clients/route.ts` (`requireAdminSession()`, returning lightweight `{ clients }` without `cnp`).
- **Hardened `PATCH /api/tasks/[id]`:** Added `requireAdminSession()`, allowlisted editable fields (`title`, `description`, `due_date`, `priority`, `status`, `client_id`, `property_id`), and validated `YYYY-MM-DD` `due_date`.
- **Task Edit & Reschedule Modal (`src/app/admin/tasks/TasksTable.tsx`):** Added Edit button + modal to modify `title`, `description`, `due_date`, `priority`, and `status` with saving/error states and `router.refresh()`.
- **Calendar Drag-and-Drop & Explicit Reschedule Form (`src/app/admin/calendar/CalendarView.tsx`):**
  - Month grid supports HTML5 drag-and-drop for `task` and `follow_up` events (`PATCH /api/tasks/[id]` / `PATCH /api/follow-ups/[id]`).
  - Event detail modal includes an explicit **Reprogramează** form (date + title for tasks; date + `Europe/Bucharest` time for follow-ups) with loading/error states.
  - *Schema Note:* `public.tasks.due_date` is SQL `DATE` (no time column); task rescheduling updates `due_date` (`YYYY-MM-DD`), while `follow_ups` (`TIMESTAMPTZ`) support both date and `Europe/Bucharest` time.

### P1.3 — `Europe/Bucharest` Timezone Correctness (`src/lib/utils/bucharest-time.ts`)
- Created `getBucharestTodayStr()`, `formatBucharestDate()`, `formatBucharestTime()`, `bucharestLocalToIso()`, `addDaysToDateStr()`, and `buildDateStr()`.
- Replaced UTC `.toISOString().slice(0, 10)` filler-day calculations and naive `${date}T${time}:00` concatenation in `CalendarView.tsx`, `ClientWorkspaceTabs.tsx`, `ClientQuickScheduleModal.tsx`, `TasksTable.tsx`, and `src/lib/db/calendar.ts`.
- Excluded `DONE`/`CANCELLED` tasks and `CANCELLED` viewings from upcoming panels in `calendar.ts`.
- Scoped birthday acknowledgment query in `src/lib/db/follow-ups.ts` to the current calendar year.

---

## 3. Files Changed (`14` files)

- Added: `src/lib/utils/bucharest-time.ts`
- Added: `tests/phase2-p1-search-calendar.test.tsx`
- Modified: `src/app/api/search/route.ts`
- Modified: `src/components/CommandPalette.tsx`
- Modified: `src/components/layout/private/PrivateLayout.tsx`
- Modified: `src/app/api/clients/route.ts`
- Modified: `src/app/api/tasks/[id]/route.ts`
- Modified: `src/lib/db/calendar.ts`
- Modified: `src/lib/db/follow-ups.ts`
- Modified: `src/app/admin/tasks/TasksTable.tsx`
- Modified: `src/app/admin/calendar/CalendarView.tsx`
- Modified: `src/app/admin/clients/[id]/ClientWorkspaceTabs.tsx`
- Modified: `src/components/ClientQuickScheduleModal.tsx`
- Modified: `tests/client-quick-schedule.test.tsx` (updated `due_date` assertion to accept UTC ISO-8601 `...Z`)

---

## 4. Validation & Performance Findings

| Check | Status | Exact Result |
|---|---|---|
| `npm test` | **VERIFIED** | **9/9** files, **57/57** tests passed (including 7 new tests in `tests/phase2-p1-search-calendar.test.tsx`) |
| `npx eslint` (14 Phase 2 files) | **VERIFIED** | Exit `0` (0 errors, 0 warnings) |
| `npx tsc --noEmit` (filtered to Phase 2 files) | **VERIFIED** | `0 TS errors in Phase 2 files` |
| `npx next build --webpack` | **VERIFIED** | Exit `0` (54/54 pages compiled) |
| Production DB counts (`mmktsdtuyejqpbvohmep`) | **VERIFIED** | `clients: 80`, `policies: 8`, `activities: 240`, `tasks: 1`, `follow_ups: 10` (0 mutations) |
| Performance | **VERIFIED** | `/api/search` executes entity queries concurrently via `Promise.allSettled` with per-table `.limit(5..12)` caps and `200ms` debounced `AbortController` cancellation |
| Proposed Schema Migrations | **NONE REQUIRED** | No schema migration needed (`public.tasks.due_date` remains `DATE`; optional future migration could add `due_time` or `pg_trgm` GIN indexes if dataset grows 100x) |
| Live authenticated browser UI verification | **BLOCKED** | Local implementation only; not yet deployed |

---

## STOP GATE

Phase 2 P1 implementation and regression tests are complete locally. **No commits, pushes, deployments, or production database writes were executed.** Ready for your review before Phase 3 or release.
