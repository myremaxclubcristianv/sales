import { NextResponse } from 'next/server'
import { requireAdminSession } from '@/lib/auth/admin-auth'
import { getClientVaultStatus } from '@/lib/db/client-vault'

export const dynamic = 'force-dynamic'

interface Params {
  params: Promise<{ id: string }>
}

export async function GET(_request: Request, props: Params) {
  try {
    const auth = await requireAdminSession()
    if (!auth.success) return auth.response

    const { id } = await props.params
    const status = await getClientVaultStatus(id)

    return NextResponse.json(status)
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to fetch vault status'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
