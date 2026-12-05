import { NextResponse } from 'next/server'
import { requireAdminSession } from '@/lib/auth/admin-auth'
import { verifyVaultSession } from '@/lib/security/vault'
import { generateDocumentSignedUrl } from '@/lib/db/client-documents'

export const dynamic = 'force-dynamic'

interface Params {
  params: Promise<{ id: string; docId: string }>
}

export async function GET(request: Request, props: Params) {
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
        { error: 'Vault-ul este blocat. Introduceți parola pentru a accesa acest document.' },
        { status: 403 }
      )
    }

    // 3. Generate short-lived signed URL with ownership validation
    const result = await generateDocumentSignedUrl(id, docId, user.id)

    if (!result.success || !result.signedUrl) {
      return NextResponse.json(
        { error: result.error || 'Nu s-a putut genera link-ul securizat.' },
        { status: 403 }
      )
    }

    return NextResponse.json({
      success: true,
      signedUrl: result.signedUrl,
      document: result.document,
    })
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to generate signed url'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
