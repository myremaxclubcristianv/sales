import { NextResponse } from 'next/server'
import { requireAdminSession } from '@/lib/auth/admin-auth'
import { getClientById, updateClient } from '@/lib/db/clients'
import { recordAuditEvent } from '@/lib/db/audit'
import { createClient } from '@/lib/supabase/server'
import { validateCnp } from '@/lib/utils/cnp'

export const dynamic = 'force-dynamic'

interface Params {
  params: Promise<{ id: string }>
}

export async function GET(_request: Request, props: Params) {
  try {
    const auth = await requireAdminSession()
    if (!auth.success) return auth.response

    const { id } = await props.params
    const client = await getClientById(id)

    if (!client) {
      return NextResponse.json({ error: 'Client not found' }, { status: 404 })
    }

    return NextResponse.json(client)
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to fetch client'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}

export async function PATCH(request: Request, props: Params) {
  try {
    const auth = await requireAdminSession()
    if (!auth.success) return auth.response
    const user = auth.user

    const { id } = await props.params
    const body = await request.json()

    if (body.first_name !== undefined && !body.first_name.trim()) {
      return NextResponse.json({ error: 'Prenumele este obligatoriu' }, { status: 400 })
    }
    if (body.last_name !== undefined && !body.last_name.trim()) {
      return NextResponse.json({ error: 'Numele este obligatoriu' }, { status: 400 })
    }
    if (typeof body.cnp === 'string' && body.cnp.trim() !== '') {
      const cnpCheck = validateCnp(body.cnp)
      if (!cnpCheck.isValid) {
        return NextResponse.json({ error: cnpCheck.error || 'CNP invalid' }, { status: 400 })
      }
      body.cnp = cnpCheck.normalized || body.cnp.replace(/\D/g, '')
    }

    const updated = await updateClient(
      id,
      body,
      undefined,
      user.email || 'Agent CRM'
    )

    const supabase = await createClient()
    const action =
      body.status === 'ARCHIVED' ? 'ARCHIVE' : body.status === 'ACTIVE' ? 'RESTORE' : 'UPDATE'
    await recordAuditEvent({
      supabase,
      actorId: user.id,
      actorEmail: user.email,
      entityType: 'client',
      entityId: id,
      action,
      changedFields: Object.keys(body || {}),
    })

    return NextResponse.json(updated)
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to update client'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}

export async function DELETE(request: Request, props: Params) {
  try {
    const auth = await requireAdminSession()
    if (!auth.success) return auth.response

    const { id } = await props.params
    const body = await request.json().catch(() => ({}))
    const supabase = await createClient()

    const [policiesRes, activitiesRes, docsRes, creditRes, followUpsRes, tasksRes] = await Promise.all([
      supabase.from('insurance_policies').select('id', { count: 'exact', head: true }).eq('client_id', id),
      supabase.from('activities').select('id', { count: 'exact', head: true }).eq('client_id', id),
      supabase.from('documents').select('id', { count: 'exact', head: true }).eq('client_id', id),
      supabase.from('credit_cases').select('id', { count: 'exact', head: true }).eq('client_id', id),
      supabase.from('follow_ups').select('id', { count: 'exact', head: true }).eq('client_id', id),
      supabase.from('tasks').select('id', { count: 'exact', head: true }).eq('client_id', id),
    ])

    const dependencies = {
      insurance_policies: policiesRes.count || 0,
      activities: activitiesRes.count || 0,
      documents: docsRes.count || 0,
      credit_cases: creditRes.count || 0,
      follow_ups: followUpsRes.count || 0,
      tasks: tasksRes.count || 0,
    }

    const totalDeps = Object.values(dependencies).reduce((sum, n) => sum + n, 0)
    if (totalDeps > 0) {
      return NextResponse.json(
        {
          error: 'Ștergerea permanentă este blocată: clientul are înregistrări asociate (polițe, activități, documente sau sarcini). Folosiți Arhivare.',
          dependencies,
        },
        { status: 409 }
      )
    }

    if (body?.confirmDelete !== 'DELETE') {
      return NextResponse.json(
        { error: 'Confirmarea explicită confirmDelete="DELETE" este obligatorie pentru ștergere permanentă.' },
        { status: 400 }
      )
    }

    const { error } = await supabase.from('clients').delete().eq('id', id)
    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 })
    }

    await recordAuditEvent({
      supabase,
      actorId: auth.user.id,
      actorEmail: auth.user.email,
      entityType: 'client',
      entityId: id,
      action: 'DELETE',
    })

    return NextResponse.json({ success: true })
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to delete client'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
