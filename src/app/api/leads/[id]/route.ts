import { NextResponse } from 'next/server'
import { getLeadById, updateLead, deleteLead } from '@/lib/db/leads'
import { requireAdminSession } from '@/lib/auth/admin-auth'
import { recordAuditEvent } from '@/lib/db/audit'

interface RouteParams {
  params: Promise<{ id: string }>
}

export async function GET(_request: Request, props: RouteParams) {
  try {
    const auth = await requireAdminSession()
    if (!auth.success) return auth.response

    const { id } = await props.params
    const lead = await getLeadById(id)
    return NextResponse.json(lead)
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to fetch lead'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}

export async function PATCH(request: Request, props: RouteParams) {
  try {
    const auth = await requireAdminSession()
    if (!auth.success) return auth.response

    const { id } = await props.params
    const body = await request.json()

    const updated = await updateLead(id, body)
    await recordAuditEvent({
      actorId: auth.user.id,
      actorEmail: auth.user.email,
      entityType: 'lead',
      entityId: id,
      action: 'UPDATE',
      changedFields: Object.keys(body || {}),
    })
    return NextResponse.json(updated)
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to update lead'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}

export async function DELETE(_request: Request, props: RouteParams) {
  try {
    const auth = await requireAdminSession()
    if (!auth.success) return auth.response

    const { id } = await props.params
    await deleteLead(id)
    await recordAuditEvent({
      actorId: auth.user.id,
      actorEmail: auth.user.email,
      entityType: 'lead',
      entityId: id,
      action: 'DELETE',
    })
    return NextResponse.json({ success: true })
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to delete lead'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
