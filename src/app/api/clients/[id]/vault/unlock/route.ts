import { NextResponse } from 'next/server'
import { requireAdminSession } from '@/lib/auth/admin-auth'
import { unlockClientVault } from '@/lib/db/client-vault'
import { createAdminClient } from '@/lib/supabase/admin'

export const dynamic = 'force-dynamic'

interface Params {
  params: Promise<{ id: string }>
}

export async function POST(request: Request, props: Params) {
  try {
    // 1. Authenticate single CRM admin
    const auth = await requireAdminSession()
    if (!auth.success) return auth.response
    const user = auth.user

    const { id } = await props.params
    const body = await request.json()

    if (!body.password || !body.password.trim()) {
      return NextResponse.json({ error: 'Parola este obligatorie.' }, { status: 400 })
    }

    const result = await unlockClientVault(id, body.password)

    if (result.success && result.sessionToken) {
      // Audit successful unlock
      try {
        const admin = createAdminClient()
        await admin.from('activities').insert({
          client_id: id,
          type: 'NOTE',
          title: `Vault deblocat (${user.email || 'Admin'})`,
          notes: 'Sesiune securizată deschisă pentru vizualizarea documentelor private.',
          date: new Date().toISOString(),
        })
      } catch {
        // Ignore audit error
      }

      return NextResponse.json({
        success: true,
        sessionToken: result.sessionToken,
      })
    } else {
      return NextResponse.json(
        {
          success: false,
          error: result.error || 'Parolă incorectă',
          remainingAttempts: result.remainingAttempts,
          lockedUntil: result.lockedUntil,
        },
        { status: 403 }
      )
    }
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to unlock vault'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
