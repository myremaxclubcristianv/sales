import { convertContactToClient } from '@/lib/db/contacts'
import { requireAdminSession } from '@/lib/auth/admin-auth'
import { recordAuditEvent } from '@/lib/db/audit'
import { NextResponse } from 'next/server'

export async function POST(request: Request) {
  try {
    const auth = await requireAdminSession()
    if (!auth.success) return auth.response

    const body = await request.json()
    const { contactId, category, source, interest_summary } = body

    if (!contactId) {
      return NextResponse.json({ error: 'contactId este obligatoriu' }, { status: 400 })
    }

    const result = await convertContactToClient(contactId, {
      category: category || 'REAL_ESTATE',
      source: source || 'DIRECT_CONTACT',
      interest_summary: interest_summary || undefined,
    })

    await recordAuditEvent({
      actorId: auth.user.id,
      actorEmail: auth.user.email,
      action: 'UPDATE',
      entityType: 'contact',
      entityId: contactId,
      metadata: { converted_to_client: true, category: category || 'REAL_ESTATE', source: source || 'DIRECT_CONTACT' },
    })

    return NextResponse.json({ success: true, ...result }, { status: 200 })
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to convert contact to client'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
