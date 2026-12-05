import { NextResponse } from 'next/server'
import { getNotifications, createNotification, markAllNotificationsAsRead } from '@/lib/db/notifications'
import { requireAdminSession } from '@/lib/auth/admin-auth'

export async function GET(request: Request) {
  try {
    const auth = await requireAdminSession()
    if (!auth.success) return auth.response

    const { searchParams } = new URL(request.url)
    const unreadOnly = searchParams.get('unread') === 'true'
    const limit = searchParams.get('limit') ? parseInt(searchParams.get('limit')!, 10) : undefined

    const notifications = await getNotifications({ unreadOnly, limit })
    return NextResponse.json(notifications)
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Internal Server Error'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}

export async function POST(request: Request) {
  try {
    const auth = await requireAdminSession()
    if (!auth.success) return auth.response
    const user = auth.user

    const body = await request.json()
    const notification = await createNotification({
      ...body,
      user_id: user.id,
    })
    return NextResponse.json(notification, { status: 201 })
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Internal Server Error'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}

export async function PUT() {
  try {
    const auth = await requireAdminSession()
    if (!auth.success) return auth.response

    await markAllNotificationsAsRead()
    return NextResponse.json({ success: true })
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Internal Server Error'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
