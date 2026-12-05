# CRM Data Integrity Baseline (`mmktsdtuyejqpbvohmep`)

**Captured:** 2026-12-05 (Read-Only Queries)  
**Privacy Guarantee:** Zero CNP values, passwords, tokens, or personal document contents are included in this baseline.

---

## 1. Git & Deployment Baseline (`VERIFIED`)

| Target | Branch | Commit | Working Tree |
|---|---|---|---|
| **Vercel (`sales.cristianvaduva.com`)** | `origin/main` | `8da28d4` | Clean on remote |
| **Cloudflare (`crm.cristianvaduva.com`)** | `origin/release/cloudflare-workers` | `b980105` | Clean on remote |
| **Local Workspace** | `main` | `fdcb9cb` | `73` modified/untracked files preserved untouched |

---

## 2. Production Table Row Counts (`VERIFIED`)

| Table | Row Count | Notes |
|---|---|---|
| `public.clients` | `80` | Canonical client table |
| `public.insurance_policies` | `8` | Linked to `3` distinct `client_id`s |
| `public.activities` | `240` | `154` `NOTE`, `70` `DOCUMENT`, `10` `CALL`, `6` `FOLLOW_UP` |
| `public.tasks` | `1` | Calendar/CRM tasks |
| `public.follow_ups` | `10` | Scheduled follow-ups |
| `public.personal_events` | `45` | Birthdays/anniversaries |
| `public.leads` | `5` | Inbound leads |
| `public.contacts` | `5,532` | Imported contacts (`idx_contacts_cnp` indexed) |
| `public.companies` | `107` | B2B insurance prospects |
| `public.chestertons_requests` | `1,567` | Imported buyer requests |
| `public.chestertons_request_activities` | `48` | Request activity log |
| `public.properties` | `391` | Real estate listings |
| `public.documents` | `3` | Vault/client documents |
| `public.credit_cases` | `0` | Credit cases |
| `public.insurance_claims` | `0` | Claims |
| `public.insurance_opportunities` | `0` | Insurance opportunities |
| `public.requests` | `0` | Personal buyer requests |
| `public.offers` | `0` | Offers |
| `public.opportunities` | `0` | Opportunities |
| `public.viewings` | `0` | Property viewings |
| `public.campaigns` | `0` | Marketing campaigns |
| `public.insurance_financial_expenses` | `60` | Financial ledger expenses |
| `public.insurance_financial_income` | `7` | Financial ledger income |
| `public.insurance_clients` | **DOES NOT EXIST** | Migration `011` not applied in production (`PGRST205`) |
| `public.insurance_client_policies` | **DOES NOT EXIST** | Migration `011` not applied in production |
| `public.insurance_client_notes` | **DOES NOT EXIST** | Migration `011` not applied in production |

---

## 3. Client, Policy & CNP Metadata Baseline (`VERIFIED`)

- **Clients with `>= 1` `public.insurance_policies` row:** `3`
- **Clients with `0` `public.insurance_policies` rows:** `77`
- **Clients with `lead_source = 'GENERALI_CRM'`:** `60`
- **Clients with non-empty `cnp`:** `46` (count only; values omitted)
- **Ghergu Celina (`046217c8-d0d5-42a0-88c0-f988ac375f85`):** `status = 'ACTIVE'`, `lead_source = 'GENERALI_CRM'`, `has_cnp = true`, `has_address = true`, `activities` count = `4`, `insurance_policies` count = `1` (`TRAVEL`, `Generali`, `3000019657555`, `102.00 RON`, `2026-10-28` → `2026-11-03`, `EXPIRED`, `commission = null`).

### Client Status Distribution (`public.clients`)
`CONTACTED` (30), `NO_RESPONSE` (15), `ACTIVE` (14), `CALL_BACK` (6), `INACTIVE` (4), `ARCHIVED` (3), `IN_PROGRESS` (2), `FOLLOW_UP` (2), `LOST` (1), `IN_DISCUSSION` (1), `REFUSED` (1), `WAITING_CLIENT` (1).

### Policy Distribution (`public.insurance_policies`)
`HOME` / `ACTIVE` (6), `RCA` / `ACTIVE` (1), `TRAVEL` / `EXPIRED` (1).

---

## 4. Financial Ledger Baseline (`VERIFIED`)

- **Expenses (`public.insurance_financial_expenses`):** `60` records, total `14,189.73 RON`
- **Income (`public.insurance_financial_income`):** `7` records, total `commission_received = 2,932.8500 RON`, `tax_1_percent = 29.3285 RON`

---

## 5. RLS Policy Summary (`VERIFIED`)

- `clients`, `insurance_policies`, `activities`, `tasks`, `documents`: `SELECT` for `authenticated` (`auth.role() = 'authenticated'`), `ALL` (writes) restricted to `profiles.role IN ('ADMIN', 'AGENT')`, anonymous `SELECT` denied (`USING (false)`).
- `insurance_financial_expenses`, `insurance_financial_income`: `anon` denied, `authenticated` restricted to `ADMIN`/`AGENT`, `service_role` full access.
- `chestertons_requests`: `anon` denied, `authenticated` `SELECT`/`INSERT`/`UPDATE`.
