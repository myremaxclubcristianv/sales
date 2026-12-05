import { NextRequest, NextResponse } from 'next/server'
import { requireAdminSession } from '@/lib/auth/admin-auth'
import { getInsuranceClientById } from '@/lib/db/insurance-isolated'

export const dynamic = 'force-dynamic'

interface RouteParams {
  params: Promise<{ id: string }>
}

export async function GET(_request: NextRequest, props: RouteParams) {
  try {
    const auth = await requireAdminSession()
    if (!auth.success) return auth.response

    const { id } = await props.params
    const client = await getInsuranceClientById(id)
    if (!client) {
      return NextResponse.json({ error: 'Insurance client not found' }, { status: 404 })
    }

    return NextResponse.json(client)
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Internal Server Error'
    console.error('Error fetching insurance client by ID:', msg)
    return NextResponse.json({ error: msg }, { status: 500 })
  }
}
