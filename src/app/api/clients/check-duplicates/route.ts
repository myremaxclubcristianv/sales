import { checkDuplicateClients } from '@/lib/db/clients'
import { requireAdminSession } from '@/lib/auth/admin-auth'
import { NextResponse } from 'next/server'

export async function POST(request: Request) {
  try {
    const auth = await requireAdminSession()
    if (!auth.success) return auth.response

    const body = await request.json()
    const { phone, email, name } = body

    const duplicates = await checkDuplicateClients(phone, email, name)
    const sanitizedDuplicates = duplicates.map((d) => ({
      ...d,
      cnp: d.cnp ? '•••••••••••••' : null,
    }))
    return NextResponse.json({ duplicates: sanitizedDuplicates })
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to check duplicate clients'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
