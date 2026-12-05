# CRM Global Search Coverage Matrix

**Date:** 2026-12-05 (`VERIFIED` via `src/components/CommandPalette.tsx`, `src/components/layout/private/PrivateLayout.tsx`, `src/app/api/search/route.ts`)

---

## 1. CommandPalette & UX Findings (`VERIFIED`)

- **Keyboard Shortcut Defect (`PrivateLayout.tsx:336, 455`, `CommandPalette.tsx:163-191`):** Buttons display `<kbd>⌘K</kbd>`, but `PrivateLayout` has no global `keydown` listener; `Cmd/Ctrl+K` only closes the palette when `isOpen` is already `true`.
- **Debounce & Navigation (`CommandPalette.tsx`):** `200ms` debounce with `AbortController`, `ArrowUp`/`ArrowDown`/`Enter`/`Escape` keyboard navigation works when open.
- **Auth & RLS (`src/app/api/search/route.ts:60, 70`):** Calls `requireAdminSession()`, then uses `createAdminClient()` (bypasses RLS) for 5 of 6 tables.
- **Filter Injection / Escaping:** Interpolates search terms directly into PostgREST `.or(...)` strings without escaping `,`, `(`, `)`, `%`, `_`.
- **Diacritics:** `stripDiacritics()` normalizes the search term (`[cleanQ, strippedQ]`), but DB columns are not unaccented, so an unaccented query (`"Ghergu"` / `"asigurari"`) won't match accented DB values (`"asigurări"`) unless Postgres `unaccent` or normalized column matching is used.
- **Ranking & Pagination:** Zero relevance ranking (returned in static category order); no pagination (`limit(6..8)` per table, max 42 results).
- **CNP Privacy Violation:** `/api/search` queries `cnp.ilike.%${t}%` and returns plaintext `CNP: ${c.cnp}` in `subtitle` (`L88, L96, L107`).

---

## 2. Entity Coverage Matrix

| Entity / Table | Currently Searched? | Searched Fields | Limit | Link Target | Gaps / Required Changes |
|---|---|---|---|---|---|
| `public.clients` | **YES** | `first_name`, `last_name`, `email`, `phone`, **`cnp`** | `8` | `/admin/clients/[id]` | **Remove `cnp` from search & `subtitle`**; add exact/prefix ranking |
| `public.insurance_policies` | **YES** | `policy_number`, `insurer`, `product`, `details` | `8` | `/admin/clients/[id]` | Also link/search `notes` if needed; rank exact `policy_number` first |
| `public.companies` | **YES** | `name`, `tax_id`, `registration_number`, `city`, `industry`, `email`, `phone` | `8` | `/admin/insurance/firme?search=...` | Deep-link to `/admin/insurance/firme/[id]` |
| `public.chestertons_requests` | **YES** | `cumparator`, `email`, `telefon`, `import_source_id`, `id_intern`, `agent`, `oras`, `sursa`, `titlu` | `6` | `/admin/requests/chestertons?search=...` | Pass `strippedQ` too; deep-link to `[id]` |
| `public.leads` | **YES** | `name`, `email`, `phone`, `message` | `6` | `/admin/leads` | Keep; add exact match ranking |
| `public.properties` | **YES** | `title`, `location`, `area`, `neighborhood`, `type` | `6` | `/admin/properties/[id]` | Keep |
| `public.activities` (`NOTE` content) | **NO** | — | — | — | **ADD**: search `title`, `notes` (joined to `client_id`) |
| `public.tasks` | **NO** | — | — | — | **ADD**: search `title`, `description` |
| `public.follow_ups` | **NO** | — | — | — | **ADD**: search `reason`, `notes` |
| `public.contacts` (5,532 rows) | **NO** | — | — | — | **ADD**: search `first_name`, `last_name`, `phone`, `email`, `company_name` (never `cnp`) |
| `public.credit_cases` | **NO** | — | — | — | **ADD**: search `bank`, `product_type`, `notes` |
| `public.requests` / `offers` / `opportunities` / `viewings` | **NO** | — | — | — | **ADD**: search titles/notes/feedback |
| Static Nav (`navigationItems`) | **YES** (client-side) | `title`, `category` | `30` | Static routes | Apply `stripDiacritics()` locally |
