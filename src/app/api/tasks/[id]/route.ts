import { getTaskById, updateTask, deleteTask } from '@/lib/db/tasks'
import { requireAdminSession } from '@/lib/auth/admin-auth'
import { recordAuditEvent } from '@/lib/db/audit'
import { NextResponse } from 'next/server'

interface RouteParams {
  params: Promise<{ id: string }>
}

const DATE_ONLY_RE = /^\d{4}-\d{2}-\d{2}$/
const ALLOWED_PRIORITIES = new Set(['LOW', 'NORMAL', 'HIGH', 'URGENT'])
const ALLOWED_STATUSES = new Set(['TODO', 'IN_PROGRESS', 'DONE', 'CANCELLED'])

export async function GET(_request: Request, props: RouteParams) {
  try {
    const auth = await requireAdminSession()
    if (!auth.success) return auth.response

    const { id } = await props.params
    const task = await getTaskById(id)

    if (!task) {
      return NextResponse.json({ error: 'Task not found' }, { status: 404 })
    }

    return NextResponse.json({ task })
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to fetch task'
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
    if (typeof body.title === 'string') {
      const trimmed = body.title.trim()
      if (!trimmed) {
        return NextResponse.json({ error: 'Titlul sarcinii este obligatoriu.' }, { status: 400 })
      }
      updates.title = trimmed
    }
    if (body.description !== undefined) {
      updates.description = typeof body.description === 'string' ? body.description : null
    }
    if (body.due_date !== undefined) {
      if (body.due_date === null || body.due_date === '') {
        updates.due_date = null
      } else if (typeof body.due_date === 'string' && DATE_ONLY_RE.test(body.due_date.trim())) {
        updates.due_date = body.due_date.trim()
      } else {
        return NextResponse.json({ error: 'Format dată invalid (YYYY-MM-DD).' }, { status: 400 })
      }
    }
    if (body.priority !== undefined) {
      if (typeof body.priority !== 'string' || !ALLOWED_PRIORITIES.has(body.priority)) {
        return NextResponse.json({ error: 'Prioritate invalidă.' }, { status: 400 })
      }
      updates.priority = body.priority
    }
    if (body.status !== undefined) {
      if (typeof body.status !== 'string' || !ALLOWED_STATUSES.has(body.status)) {
        return NextResponse.json({ error: 'Status invalid.' }, { status: 400 })
      }
      updates.status = body.status
    }
    if (body.client_id !== undefined) {
      updates.client_id = body.client_id || null
    }
    if (body.property_id !== undefined) {
      updates.property_id = body.property_id || null
    }

    if (Object.keys(updates).length === 0) {
      return NextResponse.json({ error: 'Nicio modificare specificată.' }, { status: 400 })
    }

    const task = await updateTask(id, updates)

    await recordAuditEvent({
      actorId: auth.user.id,
      actorEmail: auth.user.email,
      action: 'UPDATE',
      entityType: 'task',
      entityId: id,
      metadata: { updated_fields: Object.keys(updates), status: updates.status },
    })

    return NextResponse.json({ task })
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to update task'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}

export async function DELETE(_request: Request, props: RouteParams) {
  try {
    const auth = await requireAdminSession()
    if (!auth.success) return auth.response

    const { id } = await props.params
    await deleteTask(id)

    await recordAuditEvent({
      actorId: auth.user.id,
      actorEmail: auth.user.email,
      action: 'DELETE',
      entityType: 'task',
      entityId: id,
    })

    return NextResponse.json({ success: true })
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to delete task'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
