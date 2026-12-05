import { NextResponse } from 'next/server'
import { getCampaignById, updateCampaign, deleteCampaign } from '@/lib/db/campaigns'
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
    const campaign = await getCampaignById(id)
    return NextResponse.json(campaign)
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to fetch campaign'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}

export async function PATCH(request: Request, props: RouteParams) {
  try {
    const auth = await requireAdminSession()
    if (!auth.success) return auth.response

    const { id } = await props.params
    const body = await request.json()

    const updated = await updateCampaign(id, body)
    await recordAuditEvent({
      actorId: auth.user.id,
      actorEmail: auth.user.email,
      entityType: 'campaign',
      entityId: id,
      action: 'UPDATE',
      changedFields: Object.keys(body || {}),
    })
    return NextResponse.json(updated)
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to update campaign'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}

export async function DELETE(_request: Request, props: RouteParams) {
  try {
    const auth = await requireAdminSession()
    if (!auth.success) return auth.response

    const { id } = await props.params
    await deleteCampaign(id)
    await recordAuditEvent({
      actorId: auth.user.id,
      actorEmail: auth.user.email,
      entityType: 'campaign',
      entityId: id,
      action: 'DELETE',
    })
    return NextResponse.json({ success: true })
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to delete campaign'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
