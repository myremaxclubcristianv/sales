import { NextResponse } from 'next/server'
import { requireAdminSession } from '@/lib/auth/admin-auth'

export const dynamic = 'force-dynamic'

export async function POST() {
  try {
    const auth = await requireAdminSession()
    if (!auth.success) return auth.response

    return NextResponse.json({ success: true, message: 'Vault-ul a fost blocat cu succes.' })
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to lock vault'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
