import { NextResponse } from 'next/server'
import { requireAdminSession } from '@/lib/auth/admin-auth'
import { seedVerifiedInsuranceClients } from '@/lib/db/insurance-isolated'

export const dynamic = 'force-dynamic'

export async function POST() {
  try {
    const auth = await requireAdminSession()
    if (!auth.success) return auth.response

    const result = await seedVerifiedInsuranceClients()
    return NextResponse.json({
      success: true,
      message: 'Idempotent insurance import processed',
      result,
    })
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Internal Server Error'
    console.error('Import error:', msg)
    return NextResponse.json(
      { error: msg },
      { status: 500 }
    )
  }
}
