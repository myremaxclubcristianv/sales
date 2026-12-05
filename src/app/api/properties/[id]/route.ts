import { createClient as createServerClient } from '@/lib/supabase/server'
import { requireAdminSession } from '@/lib/auth/admin-auth'
import { getPropertyById, updateProperty } from '@/lib/db/properties'
import { recordAuditEvent } from '@/lib/db/audit'
import { NextResponse } from 'next/server'

interface RouteParams {
  params: Promise<{ id: string }>
}

export async function GET(_request: Request, props: RouteParams) {
  try {
    const auth = await requireAdminSession()
    if (!auth.success) return auth.response

    const params = await props.params
    const property = await getPropertyById(params.id)
    return NextResponse.json({ property })
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to fetch property'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}

export async function PATCH(request: Request, props: RouteParams) {
  try {
    const auth = await requireAdminSession()
    if (!auth.success) return auth.response

    const params = await props.params
    const body = await request.json()

    const property = await updateProperty(params.id, body)
    return NextResponse.json({ property })
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to update property'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}

export async function DELETE(_request: Request, props: RouteParams) {
  try {
    const auth = await requireAdminSession()
    if (!auth.success) return auth.response

    const { id } = await props.params
    const supabase = await createServerClient()

    const [viewingsRes, offersRes, tasksRes] = await Promise.all([
      supabase.from('viewings').select('id', { count: 'exact', head: true }).eq('property_id', id),
      supabase.from('offers').select('id', { count: 'exact', head: true }).eq('property_id', id),
      supabase.from('tasks').select('id', { count: 'exact', head: true }).eq('property_id', id),
    ])

    const dependencies = {
      viewings: viewingsRes.count || 0,
      offers: offersRes.count || 0,
      tasks: tasksRes.count || 0,
    }
    if (Object.values(dependencies).some((c) => c > 0)) {
      return NextResponse.json(
        {
          error: 'Ștergerea proprietății este blocată: există vizionări, oferte sau sarcini asociate.',
          dependencies,
        },
        { status: 409 }
      )
    }

    const { error } = await supabase.from('properties').delete().eq('id', id)
    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 })
    }

    await recordAuditEvent({
      supabase,
      actorId: auth.user.id,
      actorEmail: auth.user.email,
      entityType: 'property',
      entityId: id,
      action: 'DELETE',
    })

    return NextResponse.json({ success: true })
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to delete property'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
