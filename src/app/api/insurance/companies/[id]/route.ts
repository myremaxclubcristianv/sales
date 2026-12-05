import { NextResponse } from 'next/server'
import {
  getInsuranceCompanyById,
  updateInsuranceCompany,
  getInsuranceCompanyActivities,
  addInsuranceCompanyActivity,
} from '@/lib/db/insurance-companies'
import { requireAdminSession } from '@/lib/auth/admin-auth'
import { createClient as createServerClient } from '@/lib/supabase/server'
import { recordAuditEvent } from '@/lib/db/audit'

export const dynamic = 'force-dynamic'

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const auth = await requireAdminSession()
    if (!auth.success) return auth.response

    const { id } = await params
    const company = await getInsuranceCompanyById(id)
    if (!company) {
      return NextResponse.json({ error: 'Firma nu a fost găsită' }, { status: 404 })
    }

    const activities = await getInsuranceCompanyActivities(id)

    return NextResponse.json({ company, activities })
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Eroare la preluarea detaliilor firmei'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const auth = await requireAdminSession()
    if (!auth.success) return auth.response

    const { id } = await params
    const body = await request.json()

    const updated = await updateInsuranceCompany(id, {
      prospect_status: body.prospect_status,
      last_contact_at: body.last_contact_at,
      next_follow_up_at: body.next_follow_up_at,
      crm_notes: body.crm_notes,
      additional_phones: body.additional_phones,
      additional_emails: body.additional_emails,
    })

    if (!updated) {
      return NextResponse.json({ error: 'Firma nu a fost găsită pentru actualizare' }, { status: 404 })
    }

    if (body.crm_notes !== undefined && typeof body.crm_notes === 'string' && body.crm_notes.trim()) {
      await addInsuranceCompanyActivity(id, {
        activity_type: 'NOTE',
        content: `Notiță: ${body.crm_notes.trim()}`,
        created_by: auth.user.email || 'Admin CRM',
      })
    }

    await recordAuditEvent({
      actorId: auth.user.id,
      actorEmail: auth.user.email,
      entityType: 'company',
      entityId: id,
      action: 'UPDATE',
      changedFields: Object.keys(body || {}),
    })

    const activities = await getInsuranceCompanyActivities(id)

    return NextResponse.json({ success: true, company: updated, activities })
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Eroare la actualizarea firmei'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const auth = await requireAdminSession()
    if (!auth.success) return auth.response

    const { id } = await params
    const supabase = await createServerClient()

    const { count: linkedClients } = await supabase
      .from('clients')
      .select('id', { count: 'exact', head: true })
      .eq('company_id', id)

    if ((linkedClients || 0) > 0) {
      return NextResponse.json(
        {
          error: 'Ștergerea firmei este blocată: există clienți asociați acestei companii.',
          dependencies: { clients: linkedClients },
        },
        { status: 409 }
      )
    }

    const { error } = await supabase.from('companies').delete().eq('id', id)
    if (error) {
      return NextResponse.json(
        {
          error: `Ștergerea firmei nu este permisă de politica bazei de date (${error.message}). Folosiți statusul de prospect pentru dezactivare.`,
        },
        { status: 409 }
      )
    }

    await recordAuditEvent({
      actorId: auth.user.id,
      actorEmail: auth.user.email,
      entityType: 'company',
      entityId: id,
      action: 'DELETE',
    })

    return NextResponse.json({ success: true })
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Eroare la ștergerea firmei'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
