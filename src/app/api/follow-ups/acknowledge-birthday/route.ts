import { requireAdminSession } from '@/lib/auth/admin-auth'
import { acknowledgeBirthday } from '@/lib/db/follow-ups'
import { NextResponse } from 'next/server'

export async function POST(request: Request) {
  try {
    const auth = await requireAdminSession()
    if (!auth.success) return auth.response

    const body = await request.json()
    const { clientId, year, notes } = body

    if (!clientId) {
      return NextResponse.json({ error: 'Client ID is required' }, { status: 400 })
    }

    const result = await acknowledgeBirthday(clientId, year, notes)
    return NextResponse.json(result, { status: 200 })
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to acknowledge birthday'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
