import { NextResponse } from 'next/server'
import { getInsurancePolicyById, updateInsurancePolicy, deleteInsurancePolicy } from '@/lib/db/insurance'
import { requireAdminSession } from '@/lib/auth/admin-auth'
import { createClient } from '@/lib/supabase/server'
import { recordAuditEvent } from '@/lib/db/audit'

interface RouteParams {
  params: Promise<{ id: string }>
}

const DATE_ONLY_RE = /^\d{4}-\d{2}-\d{2}$/
const ALLOWED_STATUSES = new Set(['ACTIVE', 'EXPIRING_SOON', 'EXPIRED', 'CANCELLED', 'PENDING_RENEWAL'])

export async function GET(_request: Request, props: RouteParams) {
  try {
    const auth = await requireAdminSession()
    if (!auth.success) return auth.response

    const { id } = await props.params
    const policy = await getInsurancePolicyById(id)
    if (!policy) {
      return NextResponse.json({ error: 'Policy not found' }, { status: 404 })
    }
    return NextResponse.json(policy)
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to fetch policy'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}

export async function PATCH(request: Request, props: RouteParams) {
  try {
    const auth = await requireAdminSession()
    if (!auth.success) return auth.response

    const { id } = await props.params
    const body = await request.json().catch(() => null)
    if (!body || typeof body !== 'object') {
      return NextResponse.json({ error: 'Invalid payload' }, { status: 400 })
    }

    const updates: Record<string, unknown> = {}
    if (body.policy_number !== undefined) {
      updates.policy_number = typeof body.policy_number === 'string' ? body.policy_number.trim() || null : null
    }
    if (typeof body.product === 'string' && body.product.trim()) {
      updates.product = body.product.trim()
    }
    if (typeof body.insurer === 'string' && body.insurer.trim()) {
      updates.insurer = body.insurer.trim()
    }
    if (body.premium !== undefined) {
      if (body.premium === null || body.premium === '') {
        updates.premium = null
      } else {
        const num = Number(body.premium)
        if (!Number.isFinite(num) || num < 0) {
          return NextResponse.json({ error: 'Prima trebuie să fie un număr pozitiv.' }, { status: 400 })
        }
        updates.premium = num
      }
    }
    if (typeof body.currency === 'string' && ['RON', 'EUR', 'USD'].includes(body.currency)) {
      updates.currency = body.currency
    }
    if (body.commission !== undefined) {
      if (body.commission === null || body.commission === '') {
        updates.commission = null
      } else {
        const comm = Number(body.commission)
        if (!Number.isFinite(comm) || comm < 0) {
          return NextResponse.json({ error: 'Comisionul trebuie să fie un număr pozitiv.' }, { status: 400 })
        }
        updates.commission = comm
      }
    }
    for (const dateField of ['start_date', 'expiry_date', 'issue_date'] as const) {
      if (body[dateField] !== undefined) {
        if (body[dateField] === null || body[dateField] === '') {
          if (dateField === 'expiry_date') {
            return NextResponse.json({ error: 'Data expirării este obligatorie.' }, { status: 400 })
          }
          updates[dateField] = null
        } else if (typeof body[dateField] === 'string' && DATE_ONLY_RE.test(body[dateField].trim())) {
          updates[dateField] = body[dateField].trim()
        } else {
          return NextResponse.json({ error: `Format dată invalid pentru ${dateField} (YYYY-MM-DD).` }, { status: 400 })
        }
      }
    }
    if (body.status !== undefined) {
      if (typeof body.status !== 'string' || !ALLOWED_STATUSES.has(body.status)) {
        return NextResponse.json({ error: 'Status poliță invalid.' }, { status: 400 })
      }
      updates.status = body.status
    }
    if (body.notes !== undefined) {
      updates.notes = typeof body.notes === 'string' ? body.notes : null
    }
    if (body.details !== undefined) {
      updates.details = body.details
    }

    if (Object.keys(updates).length === 0) {
      return NextResponse.json({ error: 'Nicio modificare specificată.' }, { status: 400 })
    }

    const updated = await updateInsurancePolicy(id, updates)
    const supabase = await createClient()
    await recordAuditEvent({
      supabase,
      actorId: auth.user.id,
      actorEmail: auth.user.email,
      entityType: 'insurance_policy',
      entityId: id,
      action: 'UPDATE',
      changedFields: Object.keys(updates),
    })

    return NextResponse.json(updated)
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to update policy'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}

export async function DELETE(request: Request, props: RouteParams) {
  try {
    const auth = await requireAdminSession()
    if (!auth.success) return auth.response

    const { id } = await props.params
    const body = await request.json().catch(() => ({}))
    if (body?.confirmDelete !== 'DELETE') {
      return NextResponse.json(
        { error: 'Confirmarea explicită confirmDelete="DELETE" este obligatorie pentru ștergerea poliței.' },
        { status: 400 }
      )
    }

    await deleteInsurancePolicy(id)
    const supabase = await createClient()
    await recordAuditEvent({
      supabase,
      actorId: auth.user.id,
      actorEmail: auth.user.email,
      entityType: 'insurance_policy',
      entityId: id,
      action: 'DELETE',
    })

    return NextResponse.json({ success: true })
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to delete policy'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
