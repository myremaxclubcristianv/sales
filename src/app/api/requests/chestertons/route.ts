import { NextResponse } from 'next/server'
import { getChestertonsRequests, getChestertonsMetrics } from '@/lib/db/chestertons-requests'
import { requireAdminSession } from '@/lib/auth/admin-auth'

export const dynamic = 'force-dynamic'

export async function GET(request: Request) {
  try {
    const auth = await requireAdminSession()
    if (!auth.success) return auth.response

    const { searchParams } = new URL(request.url)
    const search = searchParams.get('search') || undefined
    const status = searchParams.get('status') || undefined
    const crmStatus = searchParams.get('crm_status') || undefined
    const tipLead = searchParams.get('tip_lead') || undefined
    const sursa = searchParams.get('sursa') || undefined
    const agent = searchParams.get('agent') || undefined
    const minBudget = searchParams.get('min_budget') ? Number(searchParams.get('min_budget')) : undefined
    const maxBudget = searchParams.get('max_budget') ? Number(searchParams.get('max_budget')) : undefined
    const rawSortBy = searchParams.get('sort_by')
    const sortBy = rawSortBy === 'buget' || rawSortBy === 'date' || rawSortBy === 'status' ? rawSortBy : 'id'
    const sortOrder = searchParams.get('sort_order') === 'desc' ? 'desc' : 'asc'
    const page = Math.max(1, searchParams.get('page') ? parseInt(searchParams.get('page')!, 10) || 1 : 1)
    const pageSize = Math.max(1, Math.min(100, searchParams.get('pageSize') ? parseInt(searchParams.get('pageSize')!, 10) || 25 : 25))

    const result = await getChestertonsRequests({
      search,
      status,
      crmStatus,
      tipLead,
      sursa,
      agent,
      minBudget,
      maxBudget,
      sortBy,
      sortOrder,
      page,
      pageSize,
    })

    const metrics = await getChestertonsMetrics()

    return NextResponse.json({
      ...result,
      metrics,
    })
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to fetch Chestertons requests'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
