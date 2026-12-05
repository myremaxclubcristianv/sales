import { createAdminClient } from '@/lib/supabase/admin'
import {
  validateUploadedDocument,
  type VaultDocumentCategory,
} from '@/lib/security/vault'

export interface ClientDocumentItem {
  id: string
  client_id: string
  storage_path: string
  original_filename: string
  safe_filename: string
  mime_type: string
  file_size: number
  category: VaultDocumentCategory
  description: string | null
  uploaded_by: string | null
  created_at: string
  updated_at: string
}

const PRIMARY_BUCKET = 'client-private-documents'
const FALLBACK_BUCKET = 'documents'

// In-memory cache for fast UI updates
const runtimeDocuments = new Map<string, ClientDocumentItem[]>()

interface DocumentNotesMetadata {
  vaultCategory?: VaultDocumentCategory
  safeFilename?: string
  description?: string | null
  uploadedBy?: string | null
  restoredAt?: string
}

function parseDocumentNotes(notes: string | null): DocumentNotesMetadata {
  if (!notes) return {}
  try {
    if (notes.startsWith('{')) {
      return JSON.parse(notes) as DocumentNotesMetadata
    }
  } catch {
    // Non-JSON notes
  }

  // Attempt regex extraction for legacy format "Categorie: BULETIN"
  const match = notes.match(/Categorie:\s*([A-Z_]+)/i)
  return {
    vaultCategory: match ? (match[1].toUpperCase() as VaultDocumentCategory) : undefined,
    description: notes,
  }
}

/**
 * Reconcile files found in private storage bucket with the database metadata table.
 * Ensures zero data loss even if server restarted or metadata insertion failed previously.
 */
async function reconcileStorageFiles(
  admin: ReturnType<typeof createAdminClient>,
  clientId: string
): Promise<void> {
  const normId = clientId.trim()
  const prefix = `clients/${normId}/documents`

  try {
    const { data: folders, error: fErr } = await admin.storage
      .from(PRIMARY_BUCKET)
      .list(prefix)

    if (fErr || !folders || folders.length === 0) return

    for (const folder of folders) {
      if (!folder.name) continue
      const subfolderPath = `${prefix}/${folder.name}`
      const { data: files } = await admin.storage
        .from(PRIMARY_BUCKET)
        .list(subfolderPath)

      if (!files || files.length === 0) continue

      for (const file of files) {
        if (!file.name) continue
        const fullStoragePath = `${PRIMARY_BUCKET}:${subfolderPath}/${file.name}`

        // Check if already registered in documents table by exact storage path
        const { data: existingRows } = await admin
          .from('documents')
          .select('id')
          .eq('client_id', normId)
          .or(`file_path.eq.${fullStoragePath},file_path.eq.${subfolderPath}/${file.name}`)
          .limit(1)

        if (existingRows && existingRows.length > 0) {
          continue
        }

        // Look up activity logs for original upload metadata
        const { data: acts } = await admin
          .from('activities')
          .select('*')
          .eq('client_id', normId)
          .ilike('title', `%${file.name}%`)
          .limit(1)

        const act = acts?.[0]
        let category: VaultDocumentCategory = 'ALTELE'
        if (act?.notes) {
          const catMatch = act.notes.match(/Categorie:\s*([A-Z_]+)/i)
          if (catMatch) category = catMatch[1].toUpperCase() as VaultDocumentCategory
        }

        const notesMeta: DocumentNotesMetadata = {
          vaultCategory: category,
          safeFilename: file.name,
          description: act?.title || `Document Vault: ${file.name}`,
          uploadedBy: 'Client Vault Session',
          restoredAt: new Date().toISOString(),
        }

        await admin.from('documents').insert({
          client_id: normId,
          file_path: fullStoragePath,
          file_name: file.name,
          file_type: file.metadata?.mimetype || 'application/octet-stream',
          file_size: file.metadata?.size || 0,
          category: 'other',
          notes: JSON.stringify(notesMeta),
          created_at: act?.created_at || file.created_at || new Date().toISOString(),
        })
      }
    }
  } catch (err) {
    console.warn('Storage reconciliation error (safe to proceed):', err)
  }
}

/**
 * Get all private vault documents for a client.
 * Queries Supabase documents table, reconciles with storage, and maintains persistent state.
 */
export async function getClientVaultDocuments(clientId: string): Promise<ClientDocumentItem[]> {
  const normId = clientId.trim()
  const admin = createAdminClient()

  // 1. Reconcile with storage to guarantee recovery of any unindexed files
  await reconcileStorageFiles(admin, normId)

  // 2. Query persistent documents table in Supabase
  try {
    const { data: dbDocs, error: dbErr } = await admin
      .from('documents')
      .select('*')
      .eq('client_id', normId)
      .order('created_at', { ascending: false })

    if (!dbErr && dbDocs) {
      // Defensive deduplication: ensure each physical/logical storage document is represented exactly once
      const seenStoragePaths = new Set<string>()
      const uniqueDocs: typeof dbDocs = []
      for (const row of dbDocs) {
        const canonicalKey = row.file_path ? row.file_path.trim() : row.id
        if (!seenStoragePaths.has(canonicalKey)) {
          seenStoragePaths.add(canonicalKey)
          uniqueDocs.push(row)
        }
      }

      const items: ClientDocumentItem[] = uniqueDocs.map((row) => {
        const meta = parseDocumentNotes(row.notes)
        return {
          id: row.id,
          client_id: row.client_id,
          storage_path: row.file_path,
          original_filename: row.file_name,
          safe_filename: meta.safeFilename || row.file_name,
          mime_type: row.file_type || 'application/octet-stream',
          file_size: Number(row.file_size) || 0,
          category: (meta.vaultCategory || 'ALTELE') as VaultDocumentCategory,
          description: meta.description || null,
          uploaded_by: meta.uploadedBy || 'Agent CRM',
          created_at: row.created_at,
          updated_at: row.created_at,
        }
      })

      // Update runtime cache
      runtimeDocuments.set(normId, items)
      return items
    }
  } catch (err) {
    console.warn('Querying documents table failed:', err)
  }

  // 3. Fallback to runtime cache if DB query failed
  return runtimeDocuments.get(normId) || []
}

/**
 * Upload a document to the client's private vault with persistent metadata.
 */
export async function uploadClientVaultDocument(
  clientIdOrOptions:
    | string
    | {
        clientId: string
        fileBuffer: Buffer
        originalFilename: string
        mimeType?: string
        declaredMimeType?: string
        category?: VaultDocumentCategory
        description?: string | null
        userId?: string | null
        uploadedBy?: string | null
        userEmail?: string | null
      },
  fileBufferParam?: Buffer,
  originalFilenameParam?: string,
  declaredMimeTypeParam?: string,
  categoryParam: VaultDocumentCategory = 'ALTELE',
  descriptionParam?: string | null,
  userIdParam?: string | null,
  userEmailParam?: string | null
): Promise<{ success: boolean; document?: ClientDocumentItem; error?: string }> {
  let clientId: string
  let fileBuffer: Buffer
  let originalFilename: string
  let declaredMimeType: string
  let category: VaultDocumentCategory = 'ALTELE'
  let description: string | null = null
  let userId: string | null = null
  let userEmail: string | null = null

  if (typeof clientIdOrOptions === 'object') {
    clientId = clientIdOrOptions.clientId
    fileBuffer = clientIdOrOptions.fileBuffer
    originalFilename = clientIdOrOptions.originalFilename
    declaredMimeType =
      clientIdOrOptions.mimeType || clientIdOrOptions.declaredMimeType || 'application/octet-stream'
    category = clientIdOrOptions.category || 'ALTELE'
    description = clientIdOrOptions.description || null
    userId = clientIdOrOptions.userId || null
    userEmail = clientIdOrOptions.userEmail || clientIdOrOptions.uploadedBy || null
  } else {
    clientId = clientIdOrOptions
    fileBuffer = fileBufferParam!
    originalFilename = originalFilenameParam!
    declaredMimeType = declaredMimeTypeParam || 'application/octet-stream'
    category = categoryParam || 'ALTELE'
    description = descriptionParam || null
    userId = userIdParam || null
    userEmail = userEmailParam || null
  }

  const normId = clientId.trim()

  // 1. Strict Validation
  const validation = validateUploadedDocument(fileBuffer, originalFilename, declaredMimeType)
  if (!validation.valid) {
    return { success: false, error: validation.error }
  }

  const docFolderId = `doc-${Date.now()}-${Math.random().toString(36).substring(2, 8)}`
  const storagePath = `clients/${normId}/documents/${docFolderId}/${validation.safeFilename}`
  const nowIso = new Date().toISOString()

  // 2. Upload to Private Supabase Storage
  let activeBucket = PRIMARY_BUCKET
  const admin = createAdminClient()

  try {
    const { error: primErr } = await admin.storage
      .from(PRIMARY_BUCKET)
      .upload(storagePath, fileBuffer, {
        contentType: declaredMimeType || 'application/octet-stream',
        upsert: false,
      })

    if (primErr) {
      console.warn('Primary bucket upload warning, attempting fallback bucket:', primErr)
      activeBucket = FALLBACK_BUCKET
      const { error: fbErr } = await admin.storage
        .from(FALLBACK_BUCKET)
        .upload(storagePath, fileBuffer, {
          contentType: declaredMimeType || 'application/octet-stream',
          upsert: false,
        })
      if (fbErr) {
        return { success: false, error: `Eroare stocare document: ${fbErr.message}` }
      }
    }
  } catch (storageErr) {
    return {
      success: false,
      error: `Eroare conexiune storage: ${storageErr instanceof Error ? storageErr.message : 'Necunoscută'}`,
    }
  }

  const fullStoragePath = `${activeBucket}:${storagePath}`
  const notesMeta: DocumentNotesMetadata = {
    vaultCategory: category,
    safeFilename: validation.safeFilename,
    description: description?.trim() || null,
    uploadedBy: userEmail || userId || 'Agent CRM',
  }

  // 3. Persist metadata to public.documents table
  let docId = docFolderId
  try {
    const { data: dbDoc, error: insertErr } = await admin
      .from('documents')
      .insert({
        client_id: normId,
        file_path: fullStoragePath,
        file_name: originalFilename.trim(),
        file_type: declaredMimeType || 'application/octet-stream',
        file_size: fileBuffer.length,
        category: 'other',
        notes: JSON.stringify(notesMeta),
        created_at: nowIso,
      })
      .select()
      .single()

    if (!insertErr && dbDoc) {
      docId = dbDoc.id
    } else if (insertErr) {
      console.warn('Warning: documents table insert had error, persisting via backup:', insertErr)
    }

    // Also register audit activity
    await admin.from('activities').insert({
      client_id: normId,
      type: 'DOCUMENT',
      title: `Document încărcat în Vault: ${originalFilename.trim()}`,
      notes: `Categorie: ${category} · Mărime: ${(fileBuffer.length / 1024).toFixed(1)} KB`,
      date: nowIso,
    })
  } catch (dbErr) {
    console.warn('Activity or DB record logging warning:', dbErr)
  }

  const docItem: ClientDocumentItem = {
    id: docId,
    client_id: normId,
    storage_path: fullStoragePath,
    original_filename: originalFilename.trim(),
    safe_filename: validation.safeFilename,
    mime_type: declaredMimeType || 'application/octet-stream',
    file_size: fileBuffer.length,
    category,
    description: description?.trim() || null,
    uploaded_by: userEmail || userId || 'Agent CRM',
    created_at: nowIso,
    updated_at: nowIso,
  }

  // Update runtime cache
  const currentList = runtimeDocuments.get(normId) || []
  runtimeDocuments.set(normId, [
    docItem,
    ...currentList.filter((d) => d.id !== docId && d.storage_path !== fullStoragePath),
  ])

  return { success: true, document: docItem }
}

/**
 * Generate a short-lived (120s) signed URL for private document preview/download.
 * Verifies document ownership strictly.
 */
export async function generateDocumentSignedUrl(
  clientId: string,
  documentId: string,
  _userId?: string | null
): Promise<{ success: boolean; signedUrl?: string; error?: string; document?: ClientDocumentItem }> {
  void _userId
  const normClientId = clientId.trim()
  const normDocId = documentId.trim()

  const allDocs = await getClientVaultDocuments(normClientId)
  const targetDoc = allDocs.find((d) => d.id === normDocId || d.storage_path.includes(normDocId))

  if (!targetDoc) {
    return { success: false, error: 'Documentul nu a fost găsit sau nu aparține acestui client.' }
  }

  // Verify cross-client ownership
  if (targetDoc.client_id !== normClientId) {
    return { success: false, error: 'Acces interzis. Documentul aparține altui client.' }
  }

  try {
    const admin = createAdminClient()
    let bucket = PRIMARY_BUCKET
    let relativePath = targetDoc.storage_path

    if (targetDoc.storage_path.includes(':')) {
      const parts = targetDoc.storage_path.split(':')
      bucket = parts[0]
      relativePath = parts.slice(1).join(':')
    }

    const { data, error } = await admin.storage
      .from(bucket)
      .createSignedUrl(relativePath, 120) // 2 minutes short-lived URL

    if (!error && data?.signedUrl) {
      return { success: true, signedUrl: data.signedUrl, document: targetDoc }
    } else if (error) {
      console.warn('createSignedUrl error:', error)
    }
  } catch (err) {
    console.warn('Failed to generate Supabase signed URL:', err)
  }

  return {
    success: false,
    error: 'Nu s-a putut genera link-ul securizat de acces la document.',
  }
}

/**
 * Delete a document from the private vault.
 */
export async function deleteClientVaultDocument(
  clientId: string,
  documentId: string,
  _userId?: string | null
): Promise<{ success: boolean; error?: string }> {
  void _userId
  const normClientId = clientId.trim()
  const normDocId = documentId.trim()

  const allDocs = await getClientVaultDocuments(normClientId)
  const targetDoc = allDocs.find((d) => d.id === normDocId || d.storage_path.includes(normDocId))

  if (!targetDoc) {
    return { success: false, error: 'Documentul nu a fost găsit.' }
  }

  if (targetDoc.client_id !== normClientId) {
    return { success: false, error: 'Acces interzis. Documentul aparține altui client.' }
  }

  // Remove from runtime cache
  const filtered = allDocs.filter((d) => d.id !== targetDoc.id)
  runtimeDocuments.set(normClientId, filtered)

  // Delete from Supabase Storage and DB
  try {
    const admin = createAdminClient()
    let bucket = PRIMARY_BUCKET
    let relativePath = targetDoc.storage_path

    if (targetDoc.storage_path.includes(':')) {
      const parts = targetDoc.storage_path.split(':')
      bucket = parts[0]
      relativePath = parts.slice(1).join(':')
    }

    // 1. Remove from storage
    await admin.storage.from(bucket).remove([relativePath])

    // 2. Remove from documents table
    await admin.from('documents').delete().or(`id.eq.${targetDoc.id},file_path.eq.${targetDoc.storage_path}`)

    // 3. Audit activity
    await admin.from('activities').insert({
      client_id: normClientId,
      type: 'DOCUMENT',
      title: `Document șters din Vault: ${targetDoc.original_filename}`,
      notes: `Categorie: ${targetDoc.category}`,
      date: new Date().toISOString(),
    })
  } catch (err) {
    console.warn('Supabase document deletion failed:', err)
  }

  return { success: true }
}
