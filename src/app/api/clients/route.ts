import { requireAdminSession } from '@/lib/auth/admin-auth'
import { createClientRecord } from '@/lib/db/clients'
import { createClient } from '@/lib/supabase/server'
import { NextResponse } from 'next/server'

export const dynamic = 'force-dynamic'

export async function GET(request: Request) {
  try {
    const auth = await requireAdminSession()
    if (!auth.success) return auth.response

    const searchParams = request?.url ? new URL(request.url).searchParams : new URLSearchParams()
    const rawPage = searchParams.get('page')
    const rawPageSize = searchParams.get('pageSize')
    const isPaginated = rawPage !== null || rawPageSize !== null

    const supabase = await createClient()

    if (isPaginated) {
      const page = Math.max(1, Number.parseInt(rawPage || '1', 10) || 1)
      const pageSize = Math.min(100, Math.max(1, Number.parseInt(rawPageSize || '50', 10) || 50))
      const from = (page - 1) * pageSize
      const to = from + pageSize - 1

      const { data, error, count } = await supabase
        .from('clients')
        .select('id, first_name, last_name, phone, email, status', { count: 'exact' })
        .order('first_name', { ascending: true })
        .range(from, to)

      if (error) {
        return NextResponse.json({ error: error.message }, { status: 500 })
      }

      const rows = data || []
      const totalCount = count ?? rows.length
      return NextResponse.json({
        clients: rows,
        totalCount,
        page,
        pageSize,
        hasMore: from + rows.length < totalCount,
      })
    }

    const { data, error, count } = await supabase
      .from('clients')
      .select('id, first_name, last_name, phone, email, status', { count: 'exact' })
      .order('first_name', { ascending: true })
      .limit(500)

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 })
    }

    const rows = data || []
    return NextResponse.json({
      clients: rows,
      totalCount: count ?? rows.length,
    })
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to fetch clients'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}

export async function POST(request: Request) {
  try {
    const auth = await requireAdminSession()
    if (!auth.success) return auth.response

    const body = await request.json()
    const client = await createClientRecord(body)
    return NextResponse.json({ client }, { status: 201 })
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to create client'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
