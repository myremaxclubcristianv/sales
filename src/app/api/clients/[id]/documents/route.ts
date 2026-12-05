import { NextResponse } from 'next/server'
import { requireAdminSession } from '@/lib/auth/admin-auth'
import { verifyVaultSession } from '@/lib/security/vault'
import {
  getClientVaultDocuments,
  uploadClientVaultDocument,
} from '@/lib/db/client-documents'
import type { VaultDocumentCategory } from '@/lib/security/vault'

export const dynamic = 'force-dynamic'

interface Params {
  params: Promise<{ id: string }>
}

export async function GET(request: Request, props: Params) {
  try {
    // 1. Authenticate single CRM admin
    const auth = await requireAdminSession()
    if (!auth.success) return auth.response

    const { id } = await props.params

    // 2. Verify Layer 2 Vault Session Token
    const vaultSessionToken = request.headers.get('x-vault-session')
    if (!verifyVaultSession(vaultSessionToken, id)) {
      return NextResponse.json(
        { error: 'Vault-ul este blocat. Introduceți parola pentru a accesa documentele private.' },
        { status: 403 }
      )
    }

    const docs = await getClientVaultDocuments(id)
    return NextResponse.json(docs)
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to fetch client documents'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}

export async function POST(request: Request, props: Params) {
  try {
    // 1. Authenticate single CRM admin
    const auth = await requireAdminSession()
    if (!auth.success) return auth.response
    const user = auth.user

    const { id } = await props.params

    // 2. Verify Layer 2 Vault Session Token
    const vaultSessionToken = request.headers.get('x-vault-session')
    if (!verifyVaultSession(vaultSessionToken, id)) {
      return NextResponse.json(
        { error: 'Vault-ul este blocat. Introduceți parola pentru a încărca documente.' },
        { status: 403 }
      )
    }

    const formData = await request.formData()
    const file = formData.get('file') as File | null
    const category = (formData.get('category') as VaultDocumentCategory) || 'ALTELE'
    const description = (formData.get('description') as string) || null

    if (!file) {
      return NextResponse.json({ error: 'Niciun fișier nu a fost selectat.' }, { status: 400 })
    }

    const arrayBuffer = await file.arrayBuffer()
    const buffer = Buffer.from(arrayBuffer)

    const result = await uploadClientVaultDocument(
      id,
      buffer,
      file.name,
      file.type,
      category,
      description,
      user.id,
      user.email
    )

    if (!result.success || !result.document) {
      return NextResponse.json({ error: result.error || 'Eroare la încărcarea documentului' }, { status: 400 })
    }

    return NextResponse.json({ success: true, document: result.document }, { status: 201 })
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to upload document'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
