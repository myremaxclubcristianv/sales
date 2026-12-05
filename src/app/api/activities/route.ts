import { requireAdminSession } from '@/lib/auth/admin-auth'
import { createActivity } from '@/lib/db/activities'
import { NextResponse } from 'next/server'

export const dynamic = 'force-dynamic'

export async function POST(request: Request) {
  try {
    const auth = await requireAdminSession()
    if (!auth.success) return auth.response
    const user = auth.user

    const body = await request.json()
    const activity = await createActivity({
      ...body,
      created_by: user.id,
    })
    return NextResponse.json({ activity }, { status: 201 })
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to create activity'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
