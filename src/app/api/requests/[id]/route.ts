import { NextResponse } from 'next/server'
import { getRequestById, updateRequest } from '@/lib/db/requests'
import { requireAdminSession } from '@/lib/auth/admin-auth'

export const dynamic = 'force-dynamic'

interface RouteParams {
  params: Promise<{ id: string }>
}

export async function GET(_request: Request, props: RouteParams) {
  try {
    const auth = await requireAdminSession()
    if (!auth.success) return auth.response

    const { id } = await props.params
    const requestData = await getRequestById(id)
    return NextResponse.json(requestData)
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to fetch request'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}

export async function PATCH(request: Request, props: RouteParams) {
  try {
    const auth = await requireAdminSession()
    if (!auth.success) return auth.response

    const { id } = await props.params
    const body = await request.json()

    const updated = await updateRequest(id, body)
    return NextResponse.json(updated)
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to update request'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
