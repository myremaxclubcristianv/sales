import { NextResponse } from 'next/server'
import {
  getExpenseById,
  updateExpense,
  deleteExpense,
  FinancialValidationError,
  FinancialPersistenceError,
} from '@/lib/db/insurance-financial'
import { requireAdminSession } from '@/lib/auth/admin-auth'
import { recordAuditEvent } from '@/lib/db/audit'

function toErrorResponse(error: unknown, fallback: string) {
  if (error instanceof FinancialValidationError || error instanceof FinancialPersistenceError) {
    return NextResponse.json({ error: error.message }, { status: error.status })
  }
  const message = error instanceof Error ? error.message : fallback
  return NextResponse.json({ error: message }, { status: 500 })
}

interface RouteContext {
  params: Promise<{ id: string }>
}

export async function GET(request: Request, context: RouteContext) {
  try {
    const auth = await requireAdminSession()
    if (!auth.success) return auth.response

    const { id } = await context.params
    const expense = await getExpenseById(id)
    if (!expense) {
      return NextResponse.json({ error: 'Expense not found' }, { status: 404 })
    }

    return NextResponse.json(expense)
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to fetch expense'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}

export async function PUT(request: Request, context: RouteContext) {
  try {
    const auth = await requireAdminSession()
    if (!auth.success) return auth.response

    const { id } = await context.params
    const body = await request.json()

    const updateData: Record<string, unknown> = {}
    if (body.expense_date !== undefined) updateData.expense_date = body.expense_date
    if (body.document_number !== undefined) updateData.document_number = body.document_number
    if (body.description !== undefined) updateData.description = body.description
    if (body.category !== undefined) updateData.category = body.category
    if (body.expense_type !== undefined) updateData.expense_type = body.expense_type
    if (body.supplier !== undefined) updateData.supplier = body.supplier
    if (body.net_amount !== undefined) updateData.net_amount = parseFloat(body.net_amount)
    if (body.vat_amount !== undefined) updateData.vat_amount = body.vat_amount !== null ? parseFloat(body.vat_amount) : null
    if (body.total_amount !== undefined) updateData.total_amount = parseFloat(body.total_amount)
    if (body.observations !== undefined) updateData.observations = body.observations
    if (body.is_asset !== undefined) updateData.is_asset = Boolean(body.is_asset)
    if (body.asset_name !== undefined) updateData.asset_name = body.asset_name
    if (body.purchase_value !== undefined) updateData.purchase_value = body.purchase_value !== null ? parseFloat(body.purchase_value) : null
    if (body.depreciation_years !== undefined) updateData.depreciation_years = body.depreciation_years !== null ? parseInt(body.depreciation_years, 10) : null
    if (body.annual_depreciation_rate !== undefined) updateData.annual_depreciation_rate = body.annual_depreciation_rate !== null ? parseFloat(body.annual_depreciation_rate) : null
    if (body.annual_depreciation !== undefined) updateData.annual_depreciation = body.annual_depreciation !== null ? parseFloat(body.annual_depreciation) : null
    if (body.monthly_depreciation !== undefined) updateData.monthly_depreciation = body.monthly_depreciation !== null ? parseFloat(body.monthly_depreciation) : null
    if (body.depreciation_method !== undefined) updateData.depreciation_method = body.depreciation_method

    const updated = await updateExpense(id, updateData)
    if (!updated) {
      return NextResponse.json({ error: 'Expense not found or update failed' }, { status: 404 })
    }

    await recordAuditEvent({
      actorId: auth.user.id,
      actorEmail: auth.user.email,
      entityType: 'insurance_financial_expense',
      entityId: id,
      action: 'UPDATE',
      changedFields: Object.keys(updateData),
    })

    return NextResponse.json(updated)
  } catch (error: unknown) {
    return toErrorResponse(error, 'Failed to update expense')
  }
}

export async function DELETE(request: Request, context: RouteContext) {
  try {
    const auth = await requireAdminSession()
    if (!auth.success) return auth.response

    const { id } = await context.params
    const success = await deleteExpense(id)
    if (success) {
      await recordAuditEvent({
        actorId: auth.user.id,
        actorEmail: auth.user.email,
        entityType: 'insurance_financial_expense',
        entityId: id,
        action: 'DELETE',
      })
    }
    return NextResponse.json({ success })
  } catch (error: unknown) {
    return toErrorResponse(error, 'Failed to delete expense')
  }
}
