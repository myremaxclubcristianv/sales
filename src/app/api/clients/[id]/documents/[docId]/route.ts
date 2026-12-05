import { NextResponse } from 'next/server'
import { requireAdminSession } from '@/lib/auth/admin-auth'
import { verifyVaultSession } from '@/lib/security/vault'
import { deleteClientVaultDocument } from '@/lib/db/client-documents'

export const dynamic = 'force-dynamic'

interface Params {
  params: Promise<{ id: string; docId: string }>
}

export async function DELETE(request: Request, props: Params) {
  try {
    // 1. Authenticate single CRM admin
    const auth = await requireAdminSession()
    if (!auth.success) return auth.response
    const user = auth.user

    const { id, docId } = await props.params

    // 2. Verify Layer 2 Vault Session Token
    const vaultSessionToken = request.headers.get('x-vault-session')
    if (!verifyVaultSession(vaultSessionToken, id)) {
      return NextResponse.json(
        { error: 'Vault-ul este blocat. Introduceți parola pentru a șterge documente.' },
        { status: 403 }
      )
    }

    const result = await deleteClientVaultDocument(id, docId, user.id)

    if (!result.success) {
      return NextResponse.json({ error: result.error || 'Eroare la ștergerea documentului' }, { status: 400 })
    }

    return NextResponse.json({ success: true, message: 'Documentul a fost șters din vault.' })
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to delete document'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
