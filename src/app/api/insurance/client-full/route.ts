import { NextResponse } from 'next/server'
import { createInsuranceClientFull } from '@/lib/db/insurance'
import { requireAdminSession } from '@/lib/auth/admin-auth'
import { createClient as createServerClient } from '@/lib/supabase/server'
import { validateCnp } from '@/lib/utils/cnp'
import { recordAuditEvent } from '@/lib/db/audit'

export async function POST(request: Request) {
  try {
    const auth = await requireAdminSession()
    if (!auth.success) return auth.response

    const payload = await request.json()

    if (!payload?.client?.first_name && !payload?.client?.last_name) {
      return NextResponse.json(
        { error: 'Numele clientului este obligatoriu' },
        { status: 400 }
      )
    }

    if (!payload?.client?.phone && !payload?.client?.email) {
      return NextResponse.json(
        { error: 'Cel puțin un număr de telefon sau o adresă de email este obligatorie' },
        { status: 400 }
      )
    }

    let normalizedCnp: string | null = null
    if (typeof payload?.client?.cnp === 'string' && payload.client.cnp.trim() !== '') {
      const cnpCheck = validateCnp(payload.client.cnp)
      if (!cnpCheck.isValid) {
        return NextResponse.json(
          { error: cnpCheck.error || 'CNP invalid' },
          { status: 400 }
        )
      }
      normalizedCnp = cnpCheck.normalized || payload.client.cnp.replace(/\D/g, '')
    }

    // Policy validation if policy is provided
    if (payload?.policy?.product || payload?.policy?.insurer || payload?.policy?.policy_number) {
      if (!payload?.policy?.product) {
        return NextResponse.json(
          { error: 'Tipul asigurării este obligatoriu pentru poliță' },
          { status: 400 }
        )
      }
      if (!payload?.policy?.insurer) {
        return NextResponse.json(
          { error: 'Asigurătorul este obligatoriu pentru poliță' },
          { status: 400 }
        )
      }
      if (payload?.policy?.start_date && payload?.policy?.expiry_date) {
        const start = new Date(payload.policy.start_date)
        const expiry = new Date(payload.policy.expiry_date)
        if (expiry < start) {
          return NextResponse.json(
            { error: 'Data de expirare a poliței nu poate fi anterioară datei de emitere' },
            { status: 400 }
          )
        }
      }
      if (payload?.policy?.premium && Number(payload.policy.premium) < 0) {
        return NextResponse.json(
          { error: 'Prima de asigurare nu poate fi negativă' },
          { status: 400 }
        )
      }
      if (payload?.policy?.commission && Number(payload.policy.commission) < 0) {
        return NextResponse.json(
          { error: 'Comisionul nu poate fi negativ' },
          { status: 400 }
        )
      }
    }

    const result = await createInsuranceClientFull(payload)

    if (!result?.success || !result?.client_id) {
      return NextResponse.json(
        { error: 'Eroare la salvarea tranzacțională a clientului în baza de date' },
        { status: 500 }
      )
    }

    // Persist validated CNP on canonical public.clients row without overwriting non-null existing CNP
    if (normalizedCnp) {
      const supabase = await createServerClient()
      const { data: existingClient } = await supabase
        .from('clients')
        .select('id, cnp')
        .eq('id', result.client_id)
        .maybeSingle()

      let cnpWarning: string | null = null
      if (existingClient && !existingClient.cnp) {
        const { error: cnpUpdateError } = await supabase
          .from('clients')
          .update({ cnp: normalizedCnp, updated_at: new Date().toISOString() })
          .eq('id', result.client_id)
        if (cnpUpdateError) {
          console.error('[Insurance Client Full] Failed to persist CNP after RPC:', cnpUpdateError)
          cnpWarning = `Clientul a fost creat, însă CNP-ul nu a putut fi salvat (${cnpUpdateError.message}).`
        }
      }

      await recordAuditEvent({
        actorId: auth.user.id,
        actorEmail: auth.user.email,
        entityType: 'client',
        entityId: result.client_id,
        action: 'CREATE',
        changedFields: ['first_name', 'last_name', ...(normalizedCnp && !cnpWarning ? ['cnp'] : [])],
        metadata: cnpWarning ? { cnp_partial_failure: true } : undefined,
      })

      return NextResponse.json(
        cnpWarning ? { ...result, warnings: [cnpWarning] } : result,
        { status: 201 }
      )
    }

    await recordAuditEvent({
      actorId: auth.user.id,
      actorEmail: auth.user.email,
      entityType: 'client',
      entityId: result.client_id,
      action: 'CREATE',
      changedFields: ['first_name', 'last_name'],
    })

    return NextResponse.json(result, { status: 201 })
  } catch (error: unknown) {
    console.error('Error creating insurance client full:', error)
    const message = error instanceof Error ? error.message : 'Eroare neașteptată la crearea clientului'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
