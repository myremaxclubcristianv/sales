import { createTask, getTasks, getTasksPaginated } from '@/lib/db/tasks'
import { requireAdminSession } from '@/lib/auth/admin-auth'
import { recordAuditEvent } from '@/lib/db/audit'
import { NextResponse } from 'next/server'

export async function GET(request: Request) {
  try {
    const auth = await requireAdminSession()
    if (!auth.success) return auth.response

    const { searchParams } = new URL(request.url)
    const status = searchParams.get('status') || undefined
    const priority = searchParams.get('priority') || undefined
    const clientId = searchParams.get('clientId') || undefined
    const propertyId = searchParams.get('propertyId') || undefined
    const rawPage = searchParams.get('page')
    const rawPageSize = searchParams.get('pageSize')

    if (rawPage !== null || rawPageSize !== null) {
      const page = Math.max(1, Number.parseInt(rawPage || '1', 10) || 1)
      const pageSize = Math.min(100, Math.max(1, Number.parseInt(rawPageSize || '50', 10) || 50))
      const result = await getTasksPaginated({ status, priority, clientId, propertyId, page, pageSize })
      return NextResponse.json(result)
    }

    const tasks = await getTasks({ status, priority, clientId, propertyId })
    return NextResponse.json({ tasks })
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to fetch tasks'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}

export async function POST(request: Request) {
  try {
    const auth = await requireAdminSession()
    if (!auth.success) return auth.response
    const user = auth.user

    const body = await request.json()
    const { title, description, due_date, priority, status, client_id, property_id, opportunity_id } = body

    if (!title || typeof title !== 'string' || title.trim() === '') {
      return NextResponse.json({ error: 'Title is required' }, { status: 400 })
    }

    const task = await createTask({
      title: title.trim(),
      description: description ? description.trim() : null,
      due_date: due_date || null,
      priority: priority || 'NORMAL',
      status: status || 'TODO',
      client_id: client_id || null,
      property_id: property_id || null,
      opportunity_id: opportunity_id || null,
      created_by: user.id,
    })

    await recordAuditEvent({
      actorId: user.id,
      actorEmail: user.email,
      action: 'CREATE',
      entityType: 'task',
      entityId: task?.id,
      metadata: { title: task?.title, priority: task?.priority, status: task?.status },
    })

    return NextResponse.json({ task }, { status: 201 })
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to create task'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
