import { NextResponse } from 'next/server'
import {
  getExpenses,
  createExpense,
  FinancialValidationError,
  FinancialPersistenceError,
} from '@/lib/db/insurance-financial'
import { requireAdminSession } from '@/lib/auth/admin-auth'

function toErrorResponse(error: unknown, fallback: string) {
  if (error instanceof FinancialValidationError || error instanceof FinancialPersistenceError) {
    return NextResponse.json({ error: error.message }, { status: error.status })
  }
  const message = error instanceof Error ? error.message : fallback
  return NextResponse.json({ error: message }, { status: 500 })
}

export async function GET(request: Request) {
  try {
    const auth = await requireAdminSession()
    if (!auth.success) return auth.response

    const { searchParams } = new URL(request.url)
    const category = searchParams.get('category') || undefined
    const supplier = searchParams.get('supplier') || undefined
    const year = searchParams.get('year') || undefined
    const startDate = searchParams.get('startDate') || undefined
    const endDate = searchParams.get('endDate') || undefined
    const search = searchParams.get('search') || undefined
    const minAmount = searchParams.get('minAmount') ? parseFloat(searchParams.get('minAmount')!) : undefined
    const maxAmount = searchParams.get('maxAmount') ? parseFloat(searchParams.get('maxAmount')!) : undefined

    const result = await getExpenses({
      category,
      supplier,
      year,
      startDate,
      endDate,
      search,
      minAmount,
      maxAmount,
    })

    return NextResponse.json(result)
  } catch (error: unknown) {
    return toErrorResponse(error, 'Failed to fetch financial expenses')
  }
}

export async function POST(request: Request) {
  try {
    const auth = await requireAdminSession()
    if (!auth.success) return auth.response

    const body = await request.json()
    const isAsset = Boolean(body.is_asset)

    if ((!isAsset && !body.expense_date) || !body.description || !body.category || !body.supplier || body.total_amount === undefined) {
      return NextResponse.json(
        { error: 'Missing required fields: expense_date (for non-assets), description, category, supplier, and total_amount are required' },
        { status: 400 }
      )
    }

    const totalAmount = parseFloat(body.total_amount)
    const netAmount = body.net_amount !== undefined && body.net_amount !== null ? parseFloat(body.net_amount) : totalAmount
    const vatAmount = body.vat_amount !== undefined && body.vat_amount !== null ? parseFloat(body.vat_amount) : null

    if (isNaN(totalAmount) || isNaN(netAmount)) {
      return NextResponse.json({ error: 'Invalid numeric amount for net_amount or total_amount' }, { status: 400 })
    }

    const record = await createExpense({
      expense_date: body.expense_date || null,
      document_number: body.document_number || null,
      description: body.description,
      category: body.category,
      expense_type: body.expense_type || null,
      supplier: body.supplier,
      net_amount: netAmount,
      vat_amount: vatAmount,
      total_amount: totalAmount,
      observations: body.observations || null,
      is_asset: isAsset,
      asset_name: body.asset_name || null,
      purchase_value: body.purchase_value !== undefined && body.purchase_value !== null ? parseFloat(body.purchase_value) : null,
      depreciation_years: body.depreciation_years !== undefined && body.depreciation_years !== null ? parseInt(body.depreciation_years, 10) : null,
      annual_depreciation_rate: body.annual_depreciation_rate !== undefined && body.annual_depreciation_rate !== null ? parseFloat(body.annual_depreciation_rate) : null,
      annual_depreciation: body.annual_depreciation !== undefined && body.annual_depreciation !== null ? parseFloat(body.annual_depreciation) : null,
      monthly_depreciation: body.monthly_depreciation !== undefined && body.monthly_depreciation !== null ? parseFloat(body.monthly_depreciation) : null,
      depreciation_method: body.depreciation_method || null,
    })

    return NextResponse.json(record, { status: 201 })
  } catch (error: unknown) {
    return toErrorResponse(error, 'Failed to create financial expense')
  }
}
