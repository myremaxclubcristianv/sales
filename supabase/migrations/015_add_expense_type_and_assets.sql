-- ==============================================================================
-- Migration 015: Add Expense Type & Asset Tracking in June 2026 (CIF Asigurări)
-- Safe, Idempotent, Non-Destructive:
-- 1. Adds expense_type, is_asset, asset_name, purchase_value, depreciation_years,
--    annual_depreciation_rate, annual_depreciation, monthly_depreciation, depreciation_method, record_month
-- 2. Safely backfills record_month from valid DATE values (no invalid DATE != '' comparisons)
-- 3. Safely backfills expense_type only where NULL
-- 4. Idempotently inserts Row 46 (MacBook, technical date 2026-06-01 with raw_date '06/2026' —
--    day 01 is a technical date for PostgreSQL DATE compatibility and is NOT source-verified)
--    and Row 47 (Cooler Laptop Myria, 2026-06-21) using ON CONFLICT (fingerprint) DO NOTHING
--    without any DELETE-before-reinsert.
-- ==============================================================================

-- 1. Add asset, expense_type, and record_month columns
ALTER TABLE public.insurance_financial_expenses
  ADD COLUMN IF NOT EXISTS expense_type TEXT,
  ADD COLUMN IF NOT EXISTS is_asset BOOLEAN DEFAULT false,
  ADD COLUMN IF NOT EXISTS asset_name TEXT,
  ADD COLUMN IF NOT EXISTS purchase_value NUMERIC(12, 2),
  ADD COLUMN IF NOT EXISTS depreciation_years INTEGER,
  ADD COLUMN IF NOT EXISTS annual_depreciation_rate NUMERIC(6, 2),
  ADD COLUMN IF NOT EXISTS annual_depreciation NUMERIC(12, 2),
  ADD COLUMN IF NOT EXISTS monthly_depreciation NUMERIC(12, 2),
  ADD COLUMN IF NOT EXISTS depreciation_method TEXT,
  ADD COLUMN IF NOT EXISTS record_month INTEGER;

ALTER TABLE public.insurance_financial_income
  ADD COLUMN IF NOT EXISTS record_month INTEGER;

-- 2. Backfill record_month on existing records (DATE columns checked via IS NOT NULL)
UPDATE public.insurance_financial_expenses
SET record_month = EXTRACT(MONTH FROM expense_date)::INTEGER
WHERE expense_date IS NOT NULL AND record_month IS NULL;

UPDATE public.insurance_financial_income
SET record_month = EXTRACT(MONTH FROM income_date)::INTEGER
WHERE income_date IS NOT NULL AND record_month IS NULL;

-- 3. Backfill expense_type for existing records where NULL
UPDATE public.insurance_financial_expenses
SET
  expense_type = 'MOTORINĂ',
  category = 'MASINA'
WHERE LOWER(description) LIKE '%motorina%' AND expense_type IS NULL;

UPDATE public.insurance_financial_expenses
SET
  expense_type = 'SPĂLĂTORIE MAȘINĂ',
  category = 'MASINA'
WHERE LOWER(description) LIKE '%spalatorie%' AND expense_type IS NULL;

UPDATE public.insurance_financial_expenses
SET
  expense_type = 'TRECERE FETEȘTI',
  category = 'MASINA'
WHERE (LOWER(description) LIKE '%fetesti%' OR LOWER(description) LIKE '%fetești%') AND expense_type IS NULL;

UPDATE public.insurance_financial_expenses
SET
  expense_type = 'ABONAMENT ASISTENȚĂ RUTIERĂ',
  category = 'MASINA'
WHERE (LOWER(description) LIKE '%asistenta rutiera%' OR LOWER(description) LIKE '%asistență rutieră%') AND expense_type IS NULL;

UPDATE public.insurance_financial_expenses
SET
  expense_type = 'METROREX ABONAMENT',
  category = 'TRANSPORT'
WHERE LOWER(description) LIKE '%metrorex%' AND expense_type IS NULL;

-- 4. Idempotent insert of Row 46: MacBook (June 2026)
-- Technical expense_date '2026-06-01' used for PostgreSQL DATE column; raw_date '06/2026' preserves exact month-only source (day is not source-verified).
INSERT INTO public.insurance_financial_expenses (
  source,
  source_file,
  source_year_label,
  source_row,
  raw_date,
  expense_date,
  document_number,
  description,
  expense_type,
  raw_category,
  category,
  raw_supplier,
  supplier,
  net_amount,
  vat_amount,
  total_amount,
  observations,
  is_asset,
  asset_name,
  purchase_value,
  depreciation_years,
  annual_depreciation_rate,
  annual_depreciation,
  monthly_depreciation,
  depreciation_method,
  record_year,
  record_month,
  year_discrepancy_flag,
  fingerprint
)
VALUES (
  'import',
  'ACHIZIȚII ACTIVE – CIF ASIGURĂRI 2026',
  2026,
  46,
  '06/2026',
  '2026-06-01',
  NULL,
  'MacBook',
  'LAPTOP',
  'IT / Echipamente',
  'IT / ECHIPAMENTE',
  'ALTEX',
  'ALTEX',
  5498.99,
  NULL,
  5498.99,
  NULL,
  true,
  'MacBook',
  5498.99,
  3,
  33.00,
  1814.67,
  151.22,
  'STRAIGHT_LINE',
  2026,
  6,
  false,
  'dfa3ace7e1f3606569690395a9a86a592e8d6ed66aaeb05851b993351a7230c1'
)
ON CONFLICT (fingerprint) DO NOTHING;

-- 5. Idempotent insert of Row 47: Cooler Laptop Myria (21/06/2026)
INSERT INTO public.insurance_financial_expenses (
  source,
  source_file,
  source_year_label,
  source_row,
  raw_date,
  expense_date,
  document_number,
  description,
  expense_type,
  raw_category,
  category,
  raw_supplier,
  supplier,
  net_amount,
  vat_amount,
  total_amount,
  observations,
  is_asset,
  asset_name,
  purchase_value,
  depreciation_years,
  annual_depreciation_rate,
  annual_depreciation,
  monthly_depreciation,
  depreciation_method,
  record_year,
  record_month,
  year_discrepancy_flag,
  fingerprint
)
VALUES (
  'import',
  'ACHIZIȚII ACTIVE – CIF ASIGURĂRI 2026',
  2026,
  47,
  '21/06/2026',
  '2026-06-21',
  NULL,
  'Cooler Laptop Myria',
  'ACCESORIU IT',
  'IT / Accesorii',
  'IT / ACCESORII',
  'ALTEX',
  'ALTEX',
  109.90,
  NULL,
  109.90,
  '50%',
  true,
  'Cooler Laptop Myria',
  109.90,
  NULL,
  NULL,
  NULL,
  NULL,
  NULL,
  2026,
  6,
  false,
  '264c8de30310a25ad1fa7f78ba627eea281c0f05e6aa7221e5e9b040852c0bd6'
)
ON CONFLICT (fingerprint) DO NOTHING;
