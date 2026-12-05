import { createAdminClient } from '../src/lib/supabase/admin'
import { generateDocumentSignedUrl } from '../src/lib/db/client-documents'

interface DocRow {
  id: string
  client_id: string
  file_path: string
  file_name: string
  file_type: string
  file_size: number
  category: string
  notes: string
  created_at: string
}

async function safeCleanup() {
  console.log('=== SAFE CLEANUP: ANDRA MILLET VAULT DOCUMENTS ===\n')
  const admin = createAdminClient()
  const clientId = '9c1753ff-fe7b-4935-8f12-7cb9913ead40'

  // Step 1: Read all documents for Andra Millet
  const { data: rawDocs, error: readErr } = await admin
    .from('documents')
    .select('*')
    .eq('client_id', clientId)
    .order('created_at', { ascending: true })

  if (readErr || !rawDocs) {
    console.error('Failed to read documents:', readErr)
    process.exit(1)
  }

  const docs = rawDocs as DocRow[]
  console.log(`[1] Total records found in public.documents for Andra Millet: ${docs.length}`)

  // Step 2: Inspect storage bucket client-private-documents
  const prefix = `clients/${clientId}/documents`
  const { data: folders, error: fErr } = await admin.storage
    .from('client-private-documents')
    .list(prefix)

  if (fErr || !folders) {
    console.error('Failed to list storage folders:', fErr)
    process.exit(1)
  }

  console.log(`[2] Storage folders in bucket "client-private-documents": ${folders.length}`)
  const storageFiles: { subfolder: string; name: string; size: number }[] = []
  for (const f of folders) {
    const { data: files } = await admin.storage
      .from('client-private-documents')
      .list(`${prefix}/${f.name}`)
    if (files) {
      for (const item of files) {
        storageFiles.push({
          subfolder: f.name,
          name: item.name,
          size: item.metadata?.size || 0,
        })
      }
    }
  }

  console.log('    Physical storage files present:')
  storageFiles.forEach((sf) => {
    console.log(`    - Folder: ${sf.subfolder} | File: ${sf.name} | Size: ${sf.size} bytes`)
  })

  // Step 3: Classify records
  console.log('\n[3] Pre-Cleanup Audit Report:')
  console.log('---------------------------------------------------------------------------------------------------')
  console.log('ID                                   | File Name                  | Action | Reason')
  console.log('---------------------------------------------------------------------------------------------------')

  // Group by file_path
  const byPath = new Map<string, DocRow[]>()
  for (const d of docs) {
    const existing = byPath.get(d.file_path) || []
    existing.push(d)
    byPath.set(d.file_path, existing)
  }

  const toKeep: DocRow[] = []
  const toDelete: DocRow[] = []

  for (const [path, group] of byPath.entries()) {
    // Keep the earliest record in the group
    const canonical = group[0]
    toKeep.push(canonical)
    console.log(
      `${canonical.id} | ${canonical.file_name.padEnd(26)} | KEEP   | Canonical original record (${group.length === 1 ? 'unique' : 'earliest of ' + group.length})`
    )

    for (let i = 1; i < group.length; i++) {
      const dup = group[i]
      toDelete.push(dup)
      console.log(
        `${dup.id} | ${dup.file_name.padEnd(26)} | DELETE | Exact duplicate metadata row (same storage path: ${path})`
      )
    }
  }

  console.log('---------------------------------------------------------------------------------------------------')
  console.log(`Summary: Total: ${docs.length} | Keeping: ${toKeep.length} | Deleting duplicates: ${toDelete.length}\n`)

  if (toKeep.length !== 2) {
    console.error(`FATAL: Expected to keep exactly 2 documents (one per physical file), but got ${toKeep.length}. Aborting!`)
    process.exit(1)
  }

  if (toDelete.length !== 14) {
    console.error(`FATAL: Expected to delete exactly 14 duplicates, but got ${toDelete.length}. Aborting!`)
    process.exit(1)
  }

  // Step 4: Execute safe deletion of confirmed duplicate records only
  console.log('[4] Executing safe deletion of confirmed duplicate records from public.documents...')
  const deleteIds = toDelete.map((d) => d.id)

  const { error: delErr } = await admin
    .from('documents')
    .delete()
    .in('id', deleteIds)

  if (delErr) {
    console.error('Error during deletion:', delErr)
    process.exit(1)
  }

  console.log(`    Successfully deleted ${deleteIds.length} duplicate records from public.documents.\n`)

  // Step 5: Post-cleanup verification
  console.log('[5] Post-cleanup verification:')
  const { data: postDocs, error: postErr } = await admin
    .from('documents')
    .select('*')
    .eq('client_id', clientId)
    .order('created_at', { ascending: true })

  if (postErr || !postDocs) {
    console.error('Failed to verify post-cleanup state:', postErr)
    process.exit(1)
  }

  console.log(`    Records remaining for Andra Millet in public.documents: ${postDocs.length}`)
  postDocs.forEach((d, idx) => {
    console.log(`    ${idx + 1}. ID: ${d.id} | File: ${d.file_name} | Path: ${d.file_path}`)
  })

  // Verify that other clients (if any) are untouched
  const { count: totalDocsCount } = await admin
    .from('documents')
    .select('*', { count: 'exact', head: true })
  console.log(`    Total documents across entire database: ${totalDocsCount}`)

  // Verify signed URLs for both remaining documents
  console.log('\n[6] Verifying accessibility via signed URLs:')
  for (const doc of postDocs) {
    const signedRes = await generateDocumentSignedUrl(clientId, doc.id)
    if (!signedRes.success || !signedRes.signedUrl) {
      console.error(`    FAILED to generate signed URL for ${doc.file_name}:`, signedRes.error)
      process.exit(1)
    }
    console.log(`    ✓ ${doc.file_name} (ID: ${doc.id}) -> Signed URL generated successfully!`)
  }

  console.log('\n=== SAFE CLEANUP COMPLETED SUCCESSFULLY ===')
}

safeCleanup().catch((err) => {
  console.error('Unhandled error in safeCleanup:', err)
  process.exit(1)
})
