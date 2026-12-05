import { requireAdminSession } from '@/lib/auth/admin-auth'
import { createDocumentFolder } from '@/lib/db/documents'
import { NextResponse } from 'next/server'

export async function POST(request: Request) {
  try {
    const auth = await requireAdminSession()
    if (!auth.success) return auth.response
    const body = await request.json()

    const folder = await createDocumentFolder(body)
    return NextResponse.json({ folder }, { status: 201 })
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to create document folder'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
