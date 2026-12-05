import { getOpportunityById, updateOpportunity, deleteOpportunity } from '@/lib/db/opportunities'
import { requireAdminSession } from '@/lib/auth/admin-auth'
import { recordAuditEvent } from '@/lib/db/audit'
import { NextResponse } from 'next/server'

interface RouteParams {
  params: Promise<{ id: string }>
}

export async function GET(_request: Request, props: RouteParams) {
  try {
    const auth = await requireAdminSession()
    if (!auth.success) return auth.response

    const { id } = await props.params
    const opportunity = await getOpportunityById(id)

    if (!opportunity) {
      return NextResponse.json({ error: 'Opportunity not found' }, { status: 404 })
    }

    return NextResponse.json({ opportunity })
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to fetch opportunity'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}

export async function PATCH(request: Request, props: RouteParams) {
  try {
    const auth = await requireAdminSession()
    if (!auth.success) return auth.response

    const { id } = await props.params
    const body = await request.json()

    const opportunity = await updateOpportunity(id, body)
    await recordAuditEvent({
      actorId: auth.user.id,
      actorEmail: auth.user.email,
      entityType: 'opportunity',
      entityId: id,
      action: 'UPDATE',
      changedFields: Object.keys(body || {}),
    })
    return NextResponse.json({ opportunity })
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to update opportunity'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}

export async function DELETE(_request: Request, props: RouteParams) {
  try {
    const auth = await requireAdminSession()
    if (!auth.success) return auth.response

    const { id } = await props.params
    await deleteOpportunity(id)
    await recordAuditEvent({
      actorId: auth.user.id,
      actorEmail: auth.user.email,
      entityType: 'opportunity',
      entityId: id,
      action: 'DELETE',
    })
    return NextResponse.json({ success: true })
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to delete opportunity'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
