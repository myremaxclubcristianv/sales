import { createClient as createServerClient } from '@/lib/supabase/server'
import { requireAdminSession } from '@/lib/auth/admin-auth'
import { updateFollowUp, completeFollowUp } from '@/lib/db/follow-ups'
import { recordAuditEvent } from '@/lib/db/audit'
import { NextResponse } from 'next/server'

interface RouteParams {
  params: Promise<{ id: string }>
}

const ALLOWED_PRIORITIES = new Set(['LOW', 'NORMAL', 'HIGH', 'URGENT'])
const ALLOWED_STATUSES = new Set(['PENDING', 'COMPLETED', 'CANCELLED', 'SNOOZED'])

export async function GET(_request: Request, props: RouteParams) {
  try {
    const auth = await requireAdminSession()
    if (!auth.success) return auth.response

    const params = await props.params
    const supabase = await createServerClient()

    const { data, error } = await supabase
      .from('follow_ups')
      .select('*, clients(id, first_name, last_name, phone, email, category)')
      .eq('id', params.id)
      .single()

    if (error) throw error
    return NextResponse.json({ followUp: data }, { status: 200 })
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to fetch follow-up'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}

export async function PATCH(request: Request, props: RouteParams) {
  try {
    const auth = await requireAdminSession()
    if (!auth.success) return auth.response

    const params = await props.params
    const body = await request.json().catch(() => null)
    if (!body || typeof body !== 'object') {
      return NextResponse.json({ error: 'Invalid payload' }, { status: 400 })
    }

    if (body.status === 'COMPLETED') {
      const completed = await completeFollowUp(params.id)
      await recordAuditEvent({
        actorId: auth.user.id,
        actorEmail: auth.user.email,
        action: 'UPDATE',
        entityType: 'follow_up',
        entityId: params.id,
        metadata: { status: 'COMPLETED' },
      })
      return NextResponse.json({ followUp: completed }, { status: 200 })
    }

    const updates: Record<string, unknown> = {
      updated_at: new Date().toISOString(),
    }
    if (typeof body.reason === 'string' && body.reason.trim()) {
      updates.reason = body.reason.trim()
    }
    if (typeof body.due_date === 'string' && body.due_date.trim()) {
      updates.due_date = body.due_date.trim()
    }
    if (body.priority !== undefined) {
      if (!ALLOWED_PRIORITIES.has(body.priority)) {
        return NextResponse.json({ error: 'Prioritate invalidă.' }, { status: 400 })
      }
      updates.priority = body.priority
    }
    if (body.status !== undefined) {
      if (!ALLOWED_STATUSES.has(body.status)) {
        return NextResponse.json({ error: 'Status invalid.' }, { status: 400 })
      }
      updates.status = body.status
    }
    if (body.notes !== undefined) {
      updates.notes = typeof body.notes === 'string' ? body.notes : null
    }

    const updated = await updateFollowUp(params.id, updates)
    await recordAuditEvent({
      actorId: auth.user.id,
      actorEmail: auth.user.email,
      action: 'UPDATE',
      entityType: 'follow_up',
      entityId: params.id,
      metadata: { updated_fields: Object.keys(updates), status: updates.status },
    })
    return NextResponse.json({ followUp: updated }, { status: 200 })
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to update follow-up'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}

export async function DELETE(_request: Request, props: RouteParams) {
  try {
    const auth = await requireAdminSession()
    if (!auth.success) return auth.response

    const params = await props.params
    const supabase = await createServerClient()

    const { error } = await supabase
      .from('follow_ups')
      .delete()
      .eq('id', params.id)

    if (error) throw error
    await recordAuditEvent({
      actorId: auth.user.id,
      actorEmail: auth.user.email,
      action: 'DELETE',
      entityType: 'follow_up',
      entityId: params.id,
    })
    return NextResponse.json({ success: true }, { status: 200 })
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to delete follow-up'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
