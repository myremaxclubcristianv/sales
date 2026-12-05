import { NextResponse } from 'next/server'
import { getInsuranceCompanies, getInsuranceCompaniesMetrics } from '@/lib/db/insurance-companies'
import { requireAdminSession } from '@/lib/auth/admin-auth'
import { createClient as createServerClient } from '@/lib/supabase/server'
import { recordAuditEvent } from '@/lib/db/audit'

export const dynamic = 'force-dynamic'

export async function GET(request: Request) {
  try {
    const auth = await requireAdminSession()
    if (!auth.success) return auth.response

    const { searchParams } = new URL(request.url)
    const search = searchParams.get('search') || undefined
    const status = searchParams.get('status') || undefined
    const tableParam = searchParams.get('table')
    const tableNumber = tableParam ? parseInt(tableParam, 10) : undefined
    const city = searchParams.get('city') || undefined
    const page = searchParams.get('page') ? parseInt(searchParams.get('page')!, 10) : 1
    const pageSize = searchParams.get('pageSize') ? parseInt(searchParams.get('pageSize')!, 10) : 50

    const result = await getInsuranceCompanies({
      search,
      status,
      tableNumber,
      city,
      page,
      pageSize,
    })

    const metrics = await getInsuranceCompaniesMetrics()

    return NextResponse.json({
      ...result,
      metrics,
    })
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Eroare la preluarea firmelor'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}

export async function POST(request: Request) {
  try {
    const auth = await requireAdminSession()
    if (!auth.success) return auth.response

    const body = await request.json().catch(() => null)
    const name = typeof body?.name === 'string' ? body.name.trim() : ''
    if (!name) {
      return NextResponse.json({ error: 'Numele firmei este obligatoriu.' }, { status: 400 })
    }

    const supabase = await createServerClient()
    const taxId = typeof body.tax_id === 'string' ? body.tax_id.trim() || null : null

    // Duplicate prevention by exact name or CUI (tax_id)
    const { data: existingByName } = await supabase
      .from('companies')
      .select('id, name')
      .ilike('name', name)
      .limit(1)
    if (existingByName && existingByName.length > 0) {
      return NextResponse.json(
        { error: 'Există deja o firmă cu acest nume.', existing: existingByName[0] },
        { status: 409 }
      )
    }
    if (taxId) {
      const { data: existingByTax } = await supabase
        .from('companies')
        .select('id, name, tax_id')
        .eq('tax_id', taxId)
        .limit(1)
      if (existingByTax && existingByTax.length > 0) {
        return NextResponse.json(
          { error: 'Există deja o firmă cu acest CUI.', existing: existingByTax[0] },
          { status: 409 }
        )
      }
    }

    const { data, error } = await supabase
      .from('companies')
      .insert({
        name,
        legal_name: typeof body.legal_name === 'string' ? body.legal_name.trim() || null : null,
        registration_number:
          typeof body.registration_number === 'string' ? body.registration_number.trim() || null : null,
        tax_id: taxId,
        phone: typeof body.phone === 'string' ? body.phone.trim() || null : null,
        email: typeof body.email === 'string' ? body.email.trim() || null : null,
        website: typeof body.website === 'string' ? body.website.trim() || null : null,
        address: typeof body.address === 'string' ? body.address.trim() || null : null,
        city: typeof body.city === 'string' ? body.city.trim() || null : null,
        country: typeof body.country === 'string' ? body.country.trim() || 'Romania' : 'Romania',
        industry: typeof body.industry === 'string' ? body.industry.trim() || null : null,
        notes: typeof body.notes === 'string' ? body.notes.trim() || null : null,
      })
      .select()
      .single()

    if (error || !data) {
      return NextResponse.json({ error: error?.message || 'Eroare la crearea firmei.' }, { status: 500 })
    }

    await recordAuditEvent({
      actorId: auth.user.id,
      actorEmail: auth.user.email,
      entityType: 'company',
      entityId: data.id,
      action: 'CREATE',
      newValues: { name: data.name, tax_id: data.tax_id, city: data.city },
    })

    return NextResponse.json({ company: data, success: true }, { status: 201 })
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Eroare la crearea firmei'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
