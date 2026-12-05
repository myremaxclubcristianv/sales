import { requireAdminSession } from '@/lib/auth/admin-auth'
import { runBirthdayBackfill } from '@/lib/utils/birthday-backfill'
import { NextResponse } from 'next/server'

export async function POST() {
  try {
    const auth = await requireAdminSession()
    if (!auth.success) return auth.response

    const stats = await runBirthdayBackfill()
    return NextResponse.json({ success: true, stats }, { status: 200 })
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to run birthday backfill'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
