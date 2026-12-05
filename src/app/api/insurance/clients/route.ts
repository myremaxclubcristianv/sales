import { NextRequest, NextResponse } from 'next/server'
import { requireAdminSession } from '@/lib/auth/admin-auth'
import { getInsuranceClients } from '@/lib/db/insurance-isolated'

export const dynamic = 'force-dynamic'

export async function GET(request: NextRequest) {
  try {
    const auth = await requireAdminSession()
    if (!auth.success) return auth.response

    const { searchParams } = new URL(request.url)
    const search = searchParams.get('search') || undefined
    const status = searchParams.get('status') || undefined
    const policyType = searchParams.get('policyType') || undefined
    const urgency = searchParams.get('urgency') || undefined

    const { clients, totalCount } = await getInsuranceClients({
      search,
      status,
      policyType,
      urgency,
    })

    return NextResponse.json({ clients, totalCount })
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Internal Server Error'
    return NextResponse.json(
      { error: msg },
      { status: 500 }
    )
  }
}
