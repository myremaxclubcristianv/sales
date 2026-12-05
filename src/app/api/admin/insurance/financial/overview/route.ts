import { NextResponse } from 'next/server'
import { getFinancialOverview } from '@/lib/db/insurance-financial'
import { requireAdminSession } from '@/lib/auth/admin-auth'

export async function GET(request: Request) {
  try {
    const auth = await requireAdminSession()
    if (!auth.success) return auth.response

    const { searchParams } = new URL(request.url)
    const year = searchParams.get('year') || undefined

    const overview = await getFinancialOverview(year)
    return NextResponse.json(overview)
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to fetch financial overview'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
