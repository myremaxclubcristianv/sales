import { NextResponse } from 'next/server'
import { markNotificationAsRead } from '@/lib/db/notifications'
import { requireAdminSession } from '@/lib/auth/admin-auth'

interface RouteParams {
  params: Promise<{ id: string }>
}

export async function PATCH(_request: Request, props: RouteParams) {
  try {
    const auth = await requireAdminSession()
    if (!auth.success) return auth.response

    const { id } = await props.params
    const updated = await markNotificationAsRead(id)
    return NextResponse.json(updated)
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Internal Server Error'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
