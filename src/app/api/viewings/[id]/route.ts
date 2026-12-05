import { NextResponse } from 'next/server'
import { getViewingById, updateViewing, deleteViewing } from '@/lib/db/viewings'
import { requireAdminSession } from '@/lib/auth/admin-auth'
import { recordAuditEvent } from '@/lib/db/audit'

interface RouteParams {
  params: Promise<{ id: string }>
}

const ALLOWED_STATUSES = new Set(['SCHEDULED', 'COMPLETED', 'CANCELLED', 'NO_SHOW'])

export async function GET(_request: Request, props: RouteParams) {
  try {
    const auth = await requireAdminSession()
    if (!auth.success) return auth.response

    const { id } = await props.params
    const viewing = await getViewingById(id)
    return NextResponse.json(viewing)
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to fetch viewing'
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
    if (typeof body.date === 'string' && body.date.trim()) updates.date = body.date.trim()
    if (body.status !== undefined) {
      if (!ALLOWED_STATUSES.has(body.status)) {
        return NextResponse.json({ error: 'Status invalid.' }, { status: 400 })
      }
      updates.status = body.status
    }
    if (body.notes !== undefined) updates.notes = typeof body.notes === 'string' ? body.notes : null
    if (body.feedback !== undefined) updates.feedback = typeof body.feedback === 'string' ? body.feedback : null

    const updated = await updateViewing(id, updates)
    await recordAuditEvent({
      actorId: auth.user.id,
      actorEmail: auth.user.email,
      action: 'UPDATE',
      entityType: 'viewing',
      entityId: id,
      metadata: { updated_fields: Object.keys(updates), status: updates.status },
    })
    return NextResponse.json(updated)
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to update viewing'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}

export async function DELETE(_request: Request, props: RouteParams) {
  try {
    const auth = await requireAdminSession()
    if (!auth.success) return auth.response

    const { id } = await props.params
    await deleteViewing(id)
    await recordAuditEvent({
      actorId: auth.user.id,
      actorEmail: auth.user.email,
      action: 'DELETE',
      entityType: 'viewing',
      entityId: id,
    })
    return NextResponse.json({ success: true })
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to delete viewing'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
