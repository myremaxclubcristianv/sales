import { describe, it, expect, vi, beforeEach } from 'vitest'
import fs from 'fs'
import path from 'path'

const mockFrom = vi.fn()

vi.mock('@/lib/supabase/admin', () => ({
  createAdminClient: () => ({
    from: mockFrom,
  }),
}))

import {
  getExpenses,
  getIncomes,
  createExpense,
  updateExpense,
  deleteExpense,
  createIncome,
  normalizeFinancialDate,
  FinancialValidationError,
  FinancialPersistenceError,
} from '@/lib/db/insurance-financial'
import {
  computeFinancialOverview,
  type VerifiedExpenseRecord,
  type VerifiedIncomeRecord,
} from '@/lib/data/verified-insurance-financial-dataset'

function makeSelectChain(result: { data: unknown; count?: number | null; error: unknown }) {
  const chain: Record<string, unknown> = {}
  const self = () => chain
  chain.select = vi.fn(self)
  chain.eq = vi.fn(self)
  chain.ilike = vi.fn(self)
  chain.gte = vi.fn(self)
  chain.lte = vi.fn(self)
  chain.or = vi.fn(self)
  chain.order = vi.fn(self)
  chain.maybeSingle = vi.fn(() => Promise.resolve(result))
  chain.then = (resolve: (v: unknown) => void) => Promise.resolve(result).then(resolve)
  return chain
}

function makeMutationChain(result: { data: unknown; error: unknown }) {
  const chain: Record<string, unknown> = {}
  const self = () => chain
  chain.insert = vi.fn(self)
  chain.update = vi.fn(self)
  chain.delete = vi.fn(self)
  chain.eq = vi.fn(self)
  chain.select = vi.fn(self)
  chain.single = vi.fn(() => Promise.resolve(result))
  chain.then = (resolve: (v: unknown) => void) => Promise.resolve(result).then(resolve)
  return chain
}

describe('insurance-financial persistence & validation', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('returns empty database result without falling back to static dataset', async () => {
    mockFrom.mockReturnValue(makeSelectChain({ data: [], count: 0, error: null }))

    const expRes = await getExpenses()
    expect(expRes.source).toBe('database')
    expect(expRes.expenses).toEqual([])
    expect(expRes.total).toBe(0)

    const incRes = await getIncomes()
    expect(incRes.source).toBe('database')
    expect(incRes.incomes).toEqual([])
    expect(incRes.total).toBe(0)
  })

  it('returns populated database rows when present', async () => {
    const dbRow = { id: 'exp-1', description: 'motorina', total_amount: 160.08 }
    mockFrom.mockReturnValue(makeSelectChain({ data: [dbRow], count: 1, error: null }))

    const res = await getExpenses()
    expect(res.source).toBe('database')
    expect(res.expenses).toHaveLength(1)
    expect(res.expenses[0].id).toBe('exp-1')
  })

  it('activates explicit static fallback only on missing table (PGRST205)', async () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})
    mockFrom.mockReturnValue(
      makeSelectChain({
        data: null,
        error: { code: 'PGRST205', message: "Could not find the table 'public.insurance_financial_expenses' in the schema cache" },
      })
    )

    const res = await getExpenses()
    expect(res.source).toBe('static_fallback')
    expect(res.fallbackReason).toContain('PGRST205')
    expect(res.expenses.length).toBe(53)
    expect(warnSpy).toHaveBeenCalled()
  })

  it('throws FinancialPersistenceError on non-schema database errors', async () => {
    mockFrom.mockReturnValue(
      makeSelectChain({
        data: null,
        error: { code: '42501', message: 'permission denied for table insurance_financial_expenses' },
      })
    )

    await expect(getExpenses()).rejects.toThrow(FinancialPersistenceError)
  })

  it('never conceals failed writes in memory and forwards asset/expense_type fields', async () => {
    const mutChain = makeMutationChain({
      data: null,
      error: { code: 'PGRST205', message: 'table missing' },
    })
    mockFrom.mockReturnValue(mutChain)

    await expect(
      createExpense({
        expense_date: '2026-10-29',
        description: 'motorina',
        category: 'masina',
        expense_type: 'MOTORINĂ',
        supplier: 'OMV',
        net_amount: 160.08,
        total_amount: 160.08,
        observations: '50%',
      })
    ).rejects.toThrow(FinancialPersistenceError)

    await expect(
      createIncome({
        income_date: '2026-10-14',
        description: 'FLUTURAS OCTOMBRIE',
        commission_received: 787.42,
        tax_1_percent: 7.8742,
      })
    ).rejects.toThrow(FinancialPersistenceError)

    await expect(deleteExpense('id-1')).rejects.toThrow(FinancialPersistenceError)
  })

  it('forwards expense_type and asset fields on successful createExpense and updateExpense', async () => {
    const savedRow = {
      id: 'asset-1',
      expense_date: '2026-06-01',
      raw_date: '06/2026',
      description: 'MacBook',
      category: 'IT / ECHIPAMENTE',
      expense_type: 'LAPTOP',
      supplier: 'ALTEX',
      net_amount: 5498.99,
      total_amount: 5498.99,
      is_asset: true,
      asset_name: 'MacBook',
      purchase_value: 5498.99,
      depreciation_years: 3,
      annual_depreciation_rate: 33,
      annual_depreciation: 1814.67,
      monthly_depreciation: 151.22,
      depreciation_method: 'STRAIGHT_LINE',
      record_year: 2026,
      record_month: 6,
    }

    const createChain = makeMutationChain({ data: savedRow, error: null })
    mockFrom.mockReturnValue(createChain)

    const created = await createExpense({
      expense_date: '06/2026',
      description: 'MacBook',
      category: 'IT / ECHIPAMENTE',
      expense_type: 'LAPTOP',
      supplier: 'ALTEX',
      net_amount: 5498.99,
      total_amount: 5498.99,
      is_asset: true,
      depreciation_years: 3,
      annual_depreciation_rate: 33,
    })

    expect(created.is_asset).toBe(true)
    expect(created.expense_date).toBe('2026-06-01')
    expect(created.raw_date).toBe('06/2026')
    expect(createChain.insert).toHaveBeenCalledWith(
      expect.objectContaining({
        expense_date: '2026-06-01',
        raw_date: '06/2026',
        expense_type: 'LAPTOP',
        is_asset: true,
        depreciation_years: 3,
        annual_depreciation_rate: 33,
      })
    )

    mockFrom
      .mockReturnValueOnce(makeSelectChain({ data: savedRow, error: null }))
      .mockReturnValueOnce(makeMutationChain({ data: { ...savedRow, observations: '50%' }, error: null }))

    const updated = await updateExpense('asset-1', { observations: '50%', expense_type: 'LAPTOP' })
    expect(updated?.observations).toBe('50%')
  })

  it('validates dates strictly including month-only asset dates', () => {
    expect(normalizeFinancialDate('2026-10-29')).toEqual({
      isoDate: '2026-10-29',
      rawDate: '29/10/2026',
      recordYear: 2026,
      recordMonth: 10,
    })
    expect(normalizeFinancialDate('06/2026', { allowMonthOnly: true })).toEqual({
      isoDate: '2026-06-01',
      rawDate: '06/2026',
      recordYear: 2026,
      recordMonth: 6,
    })
    expect(normalizeFinancialDate('', { allowEmpty: true, fallbackYear: 2026 })).toEqual({
      isoDate: null,
      rawDate: 'NECOMPLETATĂ',
      recordYear: 2026,
      recordMonth: null,
    })
    expect(() => normalizeFinancialDate('')).toThrow(FinancialValidationError)
    expect(() => normalizeFinancialDate('2026-02-30')).toThrow(FinancialValidationError)
    expect(() => normalizeFinancialDate('not-a-date')).toThrow(FinancialValidationError)
  })

  it('reconciles manifest totals and keeps September 2026 income at 0 without a zero-value row', () => {
    const manifestPath = path.resolve(process.cwd(), 'scripts/financial_ledger_2026_manifest.json')
    const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8')) as {
      existing_expenses: VerifiedExpenseRecord[]
      new_expenses: VerifiedExpenseRecord[]
      existing_incomes: VerifiedIncomeRecord[]
      new_incomes: VerifiedIncomeRecord[]
    }

    const allExpenses = [...manifest.existing_expenses, ...manifest.new_expenses]
    const allIncomes = [...manifest.existing_incomes, ...manifest.new_incomes]
    const overview = computeFinancialOverview(allExpenses, allIncomes)

    expect(overview.expenseCount).toBe(60)
    expect(overview.totalExpenses).toBe(14189.73)
    expect(overview.incomeCount).toBe(7)
    expect(overview.totalIncome).toBe(2932.85)
    expect(overview.totalTax1Percent).toBe(29.3285)

    // 2026-09 contains only the pre-existing 15/09/2026 'fluturas august' (619.75 RON);
    // no fictitious zero-value 'septembrie' transaction is added.
    const sep = overview.monthlyBreakdown.find((m) => m.month === '2026-09')
    expect(sep).toBeDefined()
    expect(sep?.income).toBe(619.75)
    expect(allIncomes.some((i) => i.description.toLowerCase().includes('septembrie'))).toBe(false)
  })
})
