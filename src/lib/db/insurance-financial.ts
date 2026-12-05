import { createAdminClient } from '@/lib/supabase/admin'
import {
  VERIFIED_FINANCIAL_EXPENSES,
  VERIFIED_FINANCIAL_INCOMES,
  VerifiedExpenseRecord,
  VerifiedIncomeRecord,
  FinancialOverviewSummary,
  computeFinancialOverview,
  normalizeExpenseCategory,
  inferExpenseType,
  normalizeExpenseSupplier,
  generateExpenseFingerprint,
  generateIncomeFingerprint,
} from '@/lib/data/verified-insurance-financial-dataset'
import crypto from 'crypto'

export interface ExpenseFilters {
  search?: string
  category?: string
  expenseType?: string
  supplier?: string
  isAsset?: boolean | string
  year?: number | string
  startDate?: string
  endDate?: string
  minAmount?: number
  maxAmount?: number
}

export interface IncomeFilters {
  search?: string
  insurer?: string
  insuranceType?: string
  year?: number | string
  startDate?: string
  endDate?: string
}

export class FinancialValidationError extends Error {
  status = 400
  constructor(message: string) {
    super(message)
    this.name = 'FinancialValidationError'
  }
}

export class FinancialPersistenceError extends Error {
  status: number
  code?: string
  constructor(message: string, status = 500, code?: string) {
    super(message)
    this.name = 'FinancialPersistenceError'
    this.status = status
    this.code = code
  }
}

function isSchemaMissingError(err: { code?: string; message?: string } | null | undefined): boolean {
  if (!err) return false
  const msg = (err.message || '').toLowerCase()
  return (
    err.code === 'PGRST205' ||
    err.code === '42P01' ||
    msg.includes('schema cache') ||
    msg.includes('does not exist')
  )
}

function isValidCalendarDate(year: number, month: number, day: number): boolean {
  if (month < 1 || month > 12 || day < 1 || day > 31) return false
  const d = new Date(Date.UTC(year, month - 1, day))
  return d.getUTCFullYear() === year && d.getUTCMonth() === month - 1 && d.getUTCDate() === day
}

/**
 * Normalize and validate an expense date for PostgreSQL DATE storage.
 * - Full dates (YYYY-MM-DD or DD/MM/YYYY or DD.MM.YYYY) -> exact ISO YYYY-MM-DD
 * - Month-only asset dates (YYYY-MM or MM/YYYY) -> technical YYYY-MM-01 with raw_date = MM/YYYY
 * - Empty/null -> allowed only when isAsset is true (isoDate: null, raw_date: 'NECOMPLETATĂ')
 */
export function normalizeFinancialDate(
  input: string | null | undefined,
  options: { allowEmpty?: boolean; allowMonthOnly?: boolean; fallbackYear?: number } = {}
): { isoDate: string | null; rawDate: string; recordYear: number; recordMonth: number | null } {
  const trimmed = (input || '').trim()
  if (!trimmed || trimmed.toUpperCase() === 'NECOMPLETATĂ') {
    if (options.allowEmpty) {
      return {
        isoDate: null,
        rawDate: 'NECOMPLETATĂ',
        recordYear: options.fallbackYear ?? new Date().getUTCFullYear(),
        recordMonth: null,
      }
    }
    throw new FinancialValidationError('Data tranzacției este obligatorie.')
  }

  // YYYY-MM-DD
  let m = trimmed.match(/^(\d{4})-(\d{2})-(\d{2})$/)
  if (m) {
    const y = Number(m[1]), mo = Number(m[2]), d = Number(m[3])
    if (!isValidCalendarDate(y, mo, d)) {
      throw new FinancialValidationError(`Dată calendaristică invalidă: ${trimmed}`)
    }
    return {
      isoDate: trimmed,
      rawDate: `${String(d).padStart(2, '0')}/${String(mo).padStart(2, '0')}/${y}`,
      recordYear: y,
      recordMonth: mo,
    }
  }

  // DD/MM/YYYY or DD.MM.YYYY
  m = trimmed.match(/^(\d{1,2})[./](\d{1,2})[./](\d{4})$/)
  if (m) {
    const d = Number(m[1]), mo = Number(m[2]), y = Number(m[3])
    if (!isValidCalendarDate(y, mo, d)) {
      throw new FinancialValidationError(`Dată calendaristică invalidă: ${trimmed}`)
    }
    const iso = `${y}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`
    return {
      isoDate: iso,
      rawDate: `${String(d).padStart(2, '0')}/${String(mo).padStart(2, '0')}/${y}`,
      recordYear: y,
      recordMonth: mo,
    }
  }

  // Month-only: YYYY-MM or MM/YYYY
  if (options.allowMonthOnly) {
    m = trimmed.match(/^(\d{4})-(\d{2})$/)
    if (m) {
      const y = Number(m[1]), mo = Number(m[2])
      if (mo >= 1 && mo <= 12) {
        return {
          isoDate: `${y}-${String(mo).padStart(2, '0')}-01`,
          rawDate: `${String(mo).padStart(2, '0')}/${y}`,
          recordYear: y,
          recordMonth: mo,
        }
      }
    }
    m = trimmed.match(/^(\d{1,2})[./](\d{4})$/)
    if (m) {
      const mo = Number(m[1]), y = Number(m[2])
      if (mo >= 1 && mo <= 12) {
        return {
          isoDate: `${y}-${String(mo).padStart(2, '0')}-01`,
          rawDate: `${String(mo).padStart(2, '0')}/${y}`,
          recordYear: y,
          recordMonth: mo,
        }
      }
    }
  }

  throw new FinancialValidationError(`Format dată invalid: "${trimmed}". Folosește YYYY-MM-DD.`)
}

// Static read-only fallback dataset (used ONLY when financial tables are missing in Supabase)
const staticExpensesFallback: VerifiedExpenseRecord[] = [...VERIFIED_FINANCIAL_EXPENSES]
const staticIncomesFallback: VerifiedIncomeRecord[] = [...VERIFIED_FINANCIAL_INCOMES]

export async function getExpenses(
  filters?: ExpenseFilters
): Promise<{ expenses: VerifiedExpenseRecord[]; total: number; source: 'database' | 'static_fallback'; fallbackReason?: string }> {
  const admin = createAdminClient()
  let query = admin.from('insurance_financial_expenses').select('*', { count: 'exact' })

  if (filters?.category && filters.category !== 'ALL') {
    const canonCat = normalizeExpenseCategory(filters.category)
    query = query.eq('category', canonCat)
  }
  if (filters?.expenseType && filters.expenseType !== 'ALL') {
    query = query.eq('expense_type', filters.expenseType)
  }
  if (filters?.supplier && filters.supplier !== 'ALL') {
    const canonSup = normalizeExpenseSupplier(filters.supplier)
    query = query.eq('supplier', canonSup)
  }
  if (filters?.isAsset !== undefined && filters.isAsset !== 'ALL') {
    query = query.eq('is_asset', String(filters.isAsset) === 'true')
  }
  if (filters?.year && filters.year !== 'ALL') {
    query = query.eq('record_year', Number(filters.year))
  }
  if (filters?.startDate) {
    query = query.gte('expense_date', filters.startDate)
  }
  if (filters?.endDate) {
    query = query.lte('expense_date', filters.endDate)
  }
  if (filters?.minAmount !== undefined) {
    query = query.gte('total_amount', filters.minAmount)
  }
  if (filters?.maxAmount !== undefined) {
    query = query.lte('total_amount', filters.maxAmount)
  }
  if (filters?.search) {
    const term = `%${filters.search.trim()}%`
    query = query.or(`description.ilike.${term},supplier.ilike.${term},category.ilike.${term},expense_type.ilike.${term},document_number.ilike.${term},observations.ilike.${term}`)
  }

  const { data, count, error } = await query.order('expense_date', { ascending: false }).order('source_row', { ascending: true })

  if (!error) {
    // Legitimate database result (including empty array []) — never mask with static dataset
    return {
      expenses: (data || []) as VerifiedExpenseRecord[],
      total: count ?? (data ? data.length : 0),
      source: 'database',
    }
  }

  if (!isSchemaMissingError(error)) {
    throw new FinancialPersistenceError(`Citirea cheltuielilor din baza de date a eșuat: ${error.message}`, 500, error.code)
  }

  const reason = `Explicit static fallback active (insurance_financial_expenses unavailable: ${error.code || error.message})`
  console.warn(`[insurance-financial] ${reason}`)

  // Explicit static read-only fallback when schema/table is missing
  let result = [...staticExpensesFallback]

  if (filters?.category && filters.category !== 'ALL') {
    const canonCat = normalizeExpenseCategory(filters.category)
    result = result.filter((e) => normalizeExpenseCategory(e.category) === canonCat)
  }
  if (filters?.expenseType && filters.expenseType !== 'ALL') {
    const targetType = filters.expenseType.trim().toUpperCase()
    result = result.filter((e) => (e.expense_type || inferExpenseType(e.description, e.category)).toUpperCase() === targetType)
  }
  if (filters?.supplier && filters.supplier !== 'ALL') {
    const canonSup = normalizeExpenseSupplier(filters.supplier)
    result = result.filter((e) => normalizeExpenseSupplier(e.supplier) === canonSup)
  }
  if (filters?.isAsset !== undefined && filters.isAsset !== 'ALL') {
    const isAssetBool = String(filters.isAsset) === 'true'
    result = result.filter((e) => Boolean(e.is_asset) === isAssetBool)
  }
  if (filters?.year && filters.year !== 'ALL') {
    result = result.filter((e) => e.record_year === Number(filters.year))
  }
  if (filters?.startDate) {
    result = result.filter((e) => e.expense_date && e.expense_date >= filters.startDate!)
  }
  if (filters?.endDate) {
    result = result.filter((e) => e.expense_date && e.expense_date <= filters.endDate!)
  }
  if (filters?.minAmount !== undefined) {
    result = result.filter((e) => Number(e.total_amount) >= filters.minAmount!)
  }
  if (filters?.maxAmount !== undefined) {
    result = result.filter((e) => Number(e.total_amount) <= filters.maxAmount!)
  }
  if (filters?.search) {
    const term = filters.search.trim().toLowerCase()
    result = result.filter(
      (e) =>
        e.description.toLowerCase().includes(term) ||
        e.supplier.toLowerCase().includes(term) ||
        e.category.toLowerCase().includes(term) ||
        (e.expense_type && e.expense_type.toLowerCase().includes(term)) ||
        (e.document_number && e.document_number.toLowerCase().includes(term)) ||
        (e.observations && e.observations.toLowerCase().includes(term))
    )
  }

  // Sort descending by date (handling empty dates by sorting last or by source_row)
  result.sort((a, b) => {
    if (a.expense_date && b.expense_date) {
      const c = b.expense_date.localeCompare(a.expense_date)
      if (c !== 0) return c
    } else if (a.expense_date && !b.expense_date) {
      return -1
    } else if (!a.expense_date && b.expense_date) {
      return 1
    }
    return a.source_row - b.source_row
  })

  return { expenses: result, total: result.length, source: 'static_fallback', fallbackReason: reason }
}

export async function getExpenseById(id: string): Promise<VerifiedExpenseRecord | null> {
  const admin = createAdminClient()
  const { data, error } = await admin.from('insurance_financial_expenses').select('*').eq('id', id).maybeSingle()
  if (!error) {
    return (data as VerifiedExpenseRecord) || null
  }
  if (!isSchemaMissingError(error)) {
    throw new FinancialPersistenceError(`Citirea cheltuielii a eșuat: ${error.message}`, 500, error.code)
  }
  console.warn(`[insurance-financial] Explicit static fallback active in getExpenseById: ${error.code || error.message}`)
  return staticExpensesFallback.find((e) => e.id === id) || null
}

export async function createExpense(data: {
  expense_date?: string | null
  document_number?: string | null
  description: string
  category: string
  expense_type?: string | null
  supplier: string
  net_amount: number
  vat_amount?: number | null
  total_amount: number
  observations?: string | null
  is_asset?: boolean
  asset_name?: string | null
  purchase_value?: number | null
  depreciation_years?: number | null
  annual_depreciation_rate?: number | null
  annual_depreciation?: number | null
  monthly_depreciation?: number | null
  depreciation_method?: string | null
}): Promise<VerifiedExpenseRecord> {
  const canonCat = normalizeExpenseCategory(data.category)
  const canonSup = normalizeExpenseSupplier(data.supplier)
  const expenseType = (data.expense_type && data.expense_type.trim()) || inferExpenseType(data.description, canonCat)
  const isAsset = data.is_asset ?? (canonCat === 'IT / ECHIPAMENTE' || expenseType === 'LAPTOP')

  const parsedDate = normalizeFinancialDate(data.expense_date, {
    allowEmpty: isAsset,
    allowMonthOnly: isAsset,
  })

  const row = staticExpensesFallback.length + 1
  const fingerprint = generateExpenseFingerprint(
    row,
    parsedDate.isoDate || 'no-date',
    data.document_number || null,
    data.description,
    canonSup,
    data.total_amount
  )
  const idHash = crypto.createHash('md5').update(`exp-${fingerprint}-${Date.now()}`).digest('hex')
  const uuid = `${idHash.slice(0, 8)}-${idHash.slice(8, 12)}-4${idHash.slice(13, 16)}-a${idHash.slice(17, 20)}-${idHash.slice(20, 32)}`

  const annualDep =
    data.annual_depreciation ??
    (isAsset && data.annual_depreciation_rate
      ? Math.round(data.total_amount * (data.annual_depreciation_rate / 100) * 100) / 100
      : expenseType === 'LAPTOP'
      ? Math.round(data.total_amount * 0.33 * 100) / 100
      : null)
  const monthlyDep =
    data.monthly_depreciation ?? (annualDep !== null ? Math.round((annualDep / 12) * 100) / 100 : null)

  const insertPayload = {
    id: uuid,
    expense_date: parsedDate.isoDate,
    raw_date: parsedDate.rawDate,
    document_number: data.document_number || null,
    description: data.description,
    category: canonCat,
    raw_category: data.category,
    expense_type: expenseType,
    supplier: canonSup,
    raw_supplier: data.supplier,
    net_amount: data.net_amount,
    vat_amount: data.vat_amount ?? null,
    total_amount: data.total_amount,
    observations: data.observations || null,
    is_asset: isAsset,
    asset_name: data.asset_name || (isAsset ? data.description : null),
    purchase_value: data.purchase_value ?? (isAsset ? data.total_amount : null),
    depreciation_years: data.depreciation_years ?? (expenseType === 'LAPTOP' ? 3 : null),
    annual_depreciation_rate: data.annual_depreciation_rate ?? (expenseType === 'LAPTOP' ? 33 : null),
    annual_depreciation: annualDep,
    monthly_depreciation: monthlyDep,
    depreciation_method: data.depreciation_method ?? (isAsset && expenseType === 'LAPTOP' ? 'STRAIGHT_LINE' : null),
    source: 'manual' as const,
    source_row: row,
    source_file: isAsset ? 'ACHIZIȚII ACTIVE – CIF ASIGURĂRI 2026' : 'Manual Entry',
    source_year_label: parsedDate.recordYear,
    record_year: parsedDate.recordYear,
    record_month: parsedDate.recordMonth,
    year_discrepancy_flag: false,
    fingerprint,
  }

  const admin = createAdminClient()
  const { data: dbData, error } = await admin.from('insurance_financial_expenses').insert(insertPayload).select().single()
  if (error || !dbData) {
    const status = isSchemaMissingError(error) ? 503 : 500
    throw new FinancialPersistenceError(
      `Salvarea cheltuielii în baza de date a eșuat: ${error?.message || 'eroare necunoscută'}`,
      status,
      error?.code
    )
  }

  return dbData as VerifiedExpenseRecord
}

export async function updateExpense(
  id: string,
  data: Partial<{
    expense_date: string
    document_number: string | null
    description: string
    category: string
    expense_type: string
    supplier: string
    net_amount: number
    vat_amount: number | null
    total_amount: number
    observations: string | null
    is_asset: boolean
    asset_name: string | null
    purchase_value: number | null
    depreciation_years: number | null
    annual_depreciation_rate: number | null
    annual_depreciation: number | null
    monthly_depreciation: number | null
    depreciation_method: string | null
  }>
): Promise<VerifiedExpenseRecord | null> {
  const existing = await getExpenseById(id)
  if (!existing) return null

  const canonCat = data.category ? normalizeExpenseCategory(data.category) : existing.category
  const canonSup = data.supplier ? normalizeExpenseSupplier(data.supplier) : existing.supplier
  const expenseType = data.expense_type || (data.description ? inferExpenseType(data.description, canonCat) : existing.expense_type)
  const isAsset = data.is_asset ?? existing.is_asset ?? false

  const dateUpdate: Record<string, unknown> = {}
  if (data.expense_date !== undefined) {
    const parsedDate = normalizeFinancialDate(data.expense_date, {
      allowEmpty: isAsset,
      allowMonthOnly: isAsset,
      fallbackYear: existing.record_year,
    })
    dateUpdate.expense_date = parsedDate.isoDate
    dateUpdate.raw_date = parsedDate.rawDate
    dateUpdate.record_year = parsedDate.recordYear
    dateUpdate.record_month = parsedDate.recordMonth
  }

  const updatePayload = {
    ...data,
    ...dateUpdate,
    category: canonCat,
    raw_category: data.category || existing.raw_category,
    expense_type: expenseType,
    supplier: canonSup,
    raw_supplier: data.supplier || existing.raw_supplier,
    updated_at: new Date().toISOString(),
  }

  const admin = createAdminClient()
  const { data: dbData, error } = await admin
    .from('insurance_financial_expenses')
    .update(updatePayload)
    .eq('id', id)
    .select()
    .single()

  if (error || !dbData) {
    const status = isSchemaMissingError(error) ? 503 : 500
    throw new FinancialPersistenceError(
      `Actualizarea cheltuielii în baza de date a eșuat: ${error?.message || 'eroare necunoscută'}`,
      status,
      error?.code
    )
  }

  return dbData as VerifiedExpenseRecord
}

export async function deleteExpense(id: string): Promise<boolean> {
  const admin = createAdminClient()
  const { error } = await admin.from('insurance_financial_expenses').delete().eq('id', id)
  if (error) {
    const status = isSchemaMissingError(error) ? 503 : 500
    throw new FinancialPersistenceError(
      `Ștergerea cheltuielii din baza de date a eșuat: ${error.message}`,
      status,
      error.code
    )
  }
  return true
}

export async function getIncomes(
  filters?: IncomeFilters
): Promise<{ incomes: VerifiedIncomeRecord[]; total: number; source: 'database' | 'static_fallback'; fallbackReason?: string }> {
  const admin = createAdminClient()
  let query = admin.from('insurance_financial_income').select('*', { count: 'exact' })

  if (filters?.insurer && filters.insurer !== 'ALL') {
    query = query.ilike('insurer', filters.insurer)
  }
  if (filters?.insuranceType && filters.insuranceType !== 'ALL') {
    query = query.ilike('insurance_type', filters.insuranceType)
  }
  if (filters?.year && filters.year !== 'ALL') {
    query = query.eq('record_year', Number(filters.year))
  }
  if (filters?.startDate) {
    query = query.gte('income_date', filters.startDate)
  }
  if (filters?.endDate) {
    query = query.lte('income_date', filters.endDate)
  }
  if (filters?.search) {
    const term = `%${filters.search.trim()}%`
    query = query.or(`description.ilike.${term},insurer.ilike.${term},insurance_type.ilike.${term},document_number.ilike.${term},observations.ilike.${term}`)
  }

  const { data, count, error } = await query.order('income_date', { ascending: false }).order('source_row', { ascending: true })

  if (!error) {
    // Legitimate database result (including empty array []) — never mask with static dataset
    return {
      incomes: (data || []) as VerifiedIncomeRecord[],
      total: count ?? (data ? data.length : 0),
      source: 'database',
    }
  }

  if (!isSchemaMissingError(error)) {
    throw new FinancialPersistenceError(`Citirea încasărilor din baza de date a eșuat: ${error.message}`, 500, error.code)
  }

  const reason = `Explicit static fallback active (insurance_financial_income unavailable: ${error.code || error.message})`
  console.warn(`[insurance-financial] ${reason}`)

  // Explicit static read-only fallback when schema/table is missing
  let result = [...staticIncomesFallback]

  if (filters?.insurer && filters.insurer !== 'ALL') {
    result = result.filter((i) => i.insurer && i.insurer.toLowerCase() === filters.insurer!.toLowerCase())
  }
  if (filters?.insuranceType && filters.insuranceType !== 'ALL') {
    result = result.filter((i) => i.insurance_type && i.insurance_type.toLowerCase() === filters.insuranceType!.toLowerCase())
  }
  if (filters?.year && filters.year !== 'ALL') {
    result = result.filter((i) => i.record_year === Number(filters.year))
  }
  if (filters?.startDate) {
    result = result.filter((i) => i.income_date >= filters.startDate!)
  }
  if (filters?.endDate) {
    result = result.filter((i) => i.income_date <= filters.endDate!)
  }
  if (filters?.search) {
    const term = filters.search.trim().toLowerCase()
    result = result.filter(
      (i) =>
        i.description.toLowerCase().includes(term) ||
        (i.insurer && i.insurer.toLowerCase().includes(term)) ||
        (i.insurance_type && i.insurance_type.toLowerCase().includes(term)) ||
        (i.document_number && i.document_number.toLowerCase().includes(term)) ||
        (i.observations && i.observations.toLowerCase().includes(term))
    )
  }

  result.sort((a, b) => b.income_date.localeCompare(a.income_date) || (a.source_row - b.source_row))

  return { incomes: result, total: result.length, source: 'static_fallback', fallbackReason: reason }
}

export async function getIncomeById(id: string): Promise<VerifiedIncomeRecord | null> {
  const admin = createAdminClient()
  const { data, error } = await admin.from('insurance_financial_income').select('*').eq('id', id).maybeSingle()
  if (!error) {
    return (data as VerifiedIncomeRecord) || null
  }
  if (!isSchemaMissingError(error)) {
    throw new FinancialPersistenceError(`Citirea încasării a eșuat: ${error.message}`, 500, error.code)
  }
  console.warn(`[insurance-financial] Explicit static fallback active in getIncomeById: ${error.code || error.message}`)
  return staticIncomesFallback.find((i) => i.id === id) || null
}

export async function createIncome(data: {
  income_date: string
  document_number?: string | null
  description: string
  insurance_type?: string | null
  insurer?: string | null
  policy_value?: number | null
  commission_percent?: number | null
  commission_received: number
  tax_1_percent?: number | null
  observations?: string | null
}): Promise<VerifiedIncomeRecord> {
  const parsedDate = normalizeFinancialDate(data.income_date, {
    allowEmpty: false,
    allowMonthOnly: false,
  })
  const row = staticIncomesFallback.length + 1
  const tax = data.tax_1_percent !== undefined && data.tax_1_percent !== null ? data.tax_1_percent : Number((data.commission_received * 0.01).toFixed(4))
  const fingerprint = generateIncomeFingerprint(row, parsedDate.isoDate!, data.description, data.commission_received, tax)
  const idHash = crypto.createHash('md5').update(`inc-${fingerprint}-${Date.now()}`).digest('hex')
  const uuid = `${idHash.slice(0, 8)}-${idHash.slice(8, 12)}-4${idHash.slice(13, 16)}-a${idHash.slice(17, 20)}-${idHash.slice(20, 32)}`

  const insertPayload = {
    id: uuid,
    income_date: parsedDate.isoDate!,
    raw_date: parsedDate.rawDate,
    document_number: data.document_number || null,
    description: data.description,
    insurance_type: data.insurance_type || null,
    insurer: data.insurer || null,
    policy_value: data.policy_value ?? null,
    commission_percent: data.commission_percent ?? null,
    commission_received: data.commission_received,
    tax_1_percent: tax,
    observations: data.observations || null,
    source: 'manual' as const,
    source_row: row,
    source_file: 'Manual Entry',
    source_year_label: parsedDate.recordYear,
    record_year: parsedDate.recordYear,
    record_month: parsedDate.recordMonth,
    year_discrepancy_flag: false,
    fingerprint,
  }

  const admin = createAdminClient()
  const { data: dbData, error } = await admin.from('insurance_financial_income').insert(insertPayload).select().single()
  if (error || !dbData) {
    const status = isSchemaMissingError(error) ? 503 : 500
    throw new FinancialPersistenceError(
      `Salvarea încasării în baza de date a eșuat: ${error?.message || 'eroare necunoscută'}`,
      status,
      error?.code
    )
  }

  return dbData as VerifiedIncomeRecord
}

export async function updateIncome(
  id: string,
  data: Partial<{
    income_date: string
    document_number: string | null
    description: string
    insurance_type: string | null
    insurer: string | null
    policy_value: number | null
    commission_percent: number | null
    commission_received: number
    tax_1_percent: number | null
    observations: string | null
  }>
): Promise<VerifiedIncomeRecord | null> {
  const existing = await getIncomeById(id)
  if (!existing) return null

  const dateUpdate: Record<string, unknown> = {}
  if (data.income_date !== undefined) {
    const parsedDate = normalizeFinancialDate(data.income_date, {
      allowEmpty: false,
      allowMonthOnly: false,
    })
    dateUpdate.income_date = parsedDate.isoDate!
    dateUpdate.raw_date = parsedDate.rawDate
    dateUpdate.record_year = parsedDate.recordYear
    dateUpdate.record_month = parsedDate.recordMonth
  }

  const updatePayload = {
    ...data,
    ...dateUpdate,
    tax_1_percent:
      data.tax_1_percent !== undefined && data.tax_1_percent !== null
        ? data.tax_1_percent
        : data.commission_received !== undefined
        ? Number((data.commission_received * 0.01).toFixed(4))
        : existing.tax_1_percent,
    updated_at: new Date().toISOString(),
  }

  const admin = createAdminClient()
  const { data: dbData, error } = await admin
    .from('insurance_financial_income')
    .update(updatePayload)
    .eq('id', id)
    .select()
    .single()

  if (error || !dbData) {
    const status = isSchemaMissingError(error) ? 503 : 500
    throw new FinancialPersistenceError(
      `Actualizarea încasării în baza de date a eșuat: ${error?.message || 'eroare necunoscută'}`,
      status,
      error?.code
    )
  }

  return dbData as VerifiedIncomeRecord
}

export async function deleteIncome(id: string): Promise<boolean> {
  const admin = createAdminClient()
  const { error } = await admin.from('insurance_financial_income').delete().eq('id', id)
  if (error) {
    const status = isSchemaMissingError(error) ? 503 : 500
    throw new FinancialPersistenceError(
      `Ștergerea încasării din baza de date a eșuat: ${error.message}`,
      status,
      error.code
    )
  }
  return true
}

export async function getFinancialOverview(year?: number | string): Promise<FinancialOverviewSummary> {
  const { expenses } = await getExpenses(year && year !== 'ALL' ? { year } : undefined)
  const { incomes } = await getIncomes(year && year !== 'ALL' ? { year } : undefined)
  return computeFinancialOverview(expenses, incomes)
}
