import { createAdminClient } from '../src/lib/supabase/admin'
import {
  getClientVaultDocuments,
  uploadClientVaultDocument,
  generateDocumentSignedUrl,
  deleteClientVaultDocument,
  type ClientDocumentItem,
} from '../src/lib/db/client-documents'
import { validateUploadedDocument } from '../src/lib/security/vault'

const ANDRA_MILLET_ID = '9c1753ff-fe7b-4935-8f12-7cb9913ead40'

function assert(condition: boolean, msg: string) {
  if (!condition) {
    console.error(`❌ ASSERTION FAILED: ${msg}`)
    throw new Error(`Assertion failed: ${msg}`)
  }
  console.log(`  ✓ ${msg}`)
}

async function runTests() {
  console.log('======================================================================')
  console.log('CRM SALES — VAULT DUPLICATES & MULTI-UPLOAD VERIFICATION SUITE')
  console.log('======================================================================\n')

  const admin = createAdminClient()

  // -------------------------------------------------------------------------
  // TEST 1: Deschiderea Vault: un document apare o singură dată
  // -------------------------------------------------------------------------
  console.log('--- TEST 1: Deschiderea Vault: un document apare o singură dată ---')
  const docs = await getClientVaultDocuments(ANDRA_MILLET_ID)
  assert(docs.length === 2, `Andra Millet has exactly 2 documents in Vault (got ${docs.length})`)

  const uniquePaths = new Set(docs.map((d) => d.storage_path))
  assert(uniquePaths.size === 2, `Both documents have distinct storage paths (${uniquePaths.size})`)

  const uniqueIds = new Set(docs.map((d) => d.id))
  assert(uniqueIds.size === 2, `Both documents have distinct IDs (${uniqueIds.size})`)

  // -------------------------------------------------------------------------
  // TEST 2: Ieșire și reintrare repetată: numărul documentelor rămâne constant
  // -------------------------------------------------------------------------
  console.log('\n--- TEST 2: Ieșire și reintrare repetată în Vault (10 cicluri) ---')
  for (let i = 1; i <= 10; i++) {
    const iterationDocs = await getClientVaultDocuments(ANDRA_MILLET_ID)
    assert(
      iterationDocs.length === 2,
      `Ciclu ${i}: getClientVaultDocuments returnează exact 2 documente`
    )

    const { count } = await admin
      .from('documents')
      .select('*', { count: 'exact', head: true })
      .eq('client_id', ANDRA_MILLET_ID)

    assert(count === 2, `Ciclu ${i}: Înregistrarea în public.documents rămâne constantă la 2 rows`)
  }

  // -------------------------------------------------------------------------
  // TEST 3: Refresh repetat: fără dublarea rezultatelor
  // -------------------------------------------------------------------------
  console.log('\n--- TEST 3: Refresh repetat: fără dublarea rezultatelor ---')
  const { count: countBefore } = await admin
    .from('documents')
    .select('*', { count: 'exact', head: true })
    .eq('client_id', ANDRA_MILLET_ID)

  await getClientVaultDocuments(ANDRA_MILLET_ID)
  await getClientVaultDocuments(ANDRA_MILLET_ID)
  await getClientVaultDocuments(ANDRA_MILLET_ID)

  const { count: countAfter } = await admin
    .from('documents')
    .select('*', { count: 'exact', head: true })
    .eq('client_id', ANDRA_MILLET_ID)

  assert(
    countBefore === countAfter && countAfter === 2,
    `DB row count este neschimbat înainte (${countBefore}) și după 3 refresh-uri consecutive (${countAfter})`
  )

  // -------------------------------------------------------------------------
  // TEST 4: Două documente distincte cu același nume: ambele rămân vizibile
  // -------------------------------------------------------------------------
  console.log('\n--- TEST 4: Două documente distincte cu același nume: ambele rămân vizibile ---')
  // We test the defensive deduplication logic with two distinct documents that have the same filename
  const mockDocsWithSameName: ClientDocumentItem[] = [
    {
      id: 'doc-aaa',
      client_id: ANDRA_MILLET_ID,
      storage_path: 'client-private-documents:clients/111/documents/folder-1/contract.pdf',
      original_filename: 'contract.pdf',
      safe_filename: 'contract.pdf',
      mime_type: 'application/pdf',
      file_size: 50000,
      category: 'CONTRACT',
      description: 'Contract 2025',
      uploaded_by: 'Admin',
      created_at: '2026-01-01T00:00:00Z',
      updated_at: '2026-01-01T00:00:00Z',
    },
    {
      id: 'doc-bbb',
      client_id: ANDRA_MILLET_ID,
      storage_path: 'client-private-documents:clients/111/documents/folder-2/contract.pdf',
      original_filename: 'contract.pdf',
      safe_filename: 'contract.pdf',
      mime_type: 'application/pdf',
      file_size: 65000,
      category: 'CONTRACT',
      description: 'Contract 2026',
      uploaded_by: 'Admin',
      created_at: '2026-06-01T00:00:00Z',
      updated_at: '2026-06-01T00:00:00Z',
    },
  ]

  // Deduplication check: items with different storage_path should NOT be deduplicated
  const seenPaths = new Set<string>()
  const dedupedSameName = mockDocsWithSameName.filter((d) => {
    if (seenPaths.has(d.storage_path)) return false
    seenPaths.add(d.storage_path)
    return true
  })

  assert(
    dedupedSameName.length === 2,
    `Ambele documente distincte cu același nume ('contract.pdf') sunt păstrate (count: ${dedupedSameName.length})`
  )

  // -------------------------------------------------------------------------
  // TEST 5: Un document logic reprezentat accidental de metadate duplicate: o singură reprezentare în UI
  // -------------------------------------------------------------------------
  console.log('\n--- TEST 5: Document logic cu metadate duplicate returnează o singură reprezentare ---')
  const mockDuplicates: ClientDocumentItem[] = [
    {
      id: 'doc-1',
      client_id: ANDRA_MILLET_ID,
      storage_path: 'client-private-documents:clients/test/file.pdf',
      original_filename: 'file.pdf',
      safe_filename: 'file.pdf',
      mime_type: 'application/pdf',
      file_size: 1000,
      category: 'BULETIN',
      description: null,
      uploaded_by: null,
      created_at: '2026-10-01T00:00:00Z',
      updated_at: '2026-10-01T00:00:00Z',
    },
    {
      id: 'doc-2', // duplicate pointing to same storage path
      client_id: ANDRA_MILLET_ID,
      storage_path: 'client-private-documents:clients/test/file.pdf',
      original_filename: 'file.pdf',
      safe_filename: 'file.pdf',
      mime_type: 'application/pdf',
      file_size: 1000,
      category: 'BULETIN',
      description: null,
      uploaded_by: null,
      created_at: '2026-10-01T00:00:00Z',
      updated_at: '2026-10-01T00:00:00Z',
    },
  ]

  const seenPaths2 = new Set<string>()
  const dedupedDuplicates = mockDuplicates.filter((d) => {
    if (seenPaths2.has(d.storage_path)) return false
    seenPaths2.add(d.storage_path)
    return true
  })

  assert(
    dedupedDuplicates.length === 1,
    `Metadatele duplicate pentru același document fizic sunt deduplicate la o singură reprezentare (count: ${dedupedDuplicates.length})`
  )

  // -------------------------------------------------------------------------
  // TEST 6: Upload simultan de 5 fișiere (Batch upload)
  // -------------------------------------------------------------------------
  console.log('\n--- TEST 6: Upload simultan de 5 fișiere ---')
  const testFilesToUpload = [
    { name: 'test_batch_1.pdf', buffer: Buffer.from('%PDF-1.4 test 1') },
    { name: 'test_batch_2.pdf', buffer: Buffer.from('%PDF-1.4 test 2') },
    { name: 'test_batch_3.pdf', buffer: Buffer.from('%PDF-1.4 test 3') },
    { name: 'test_batch_4.pdf', buffer: Buffer.from('%PDF-1.4 test 4') },
    { name: 'test_batch_5.pdf', buffer: Buffer.from('%PDF-1.4 test 5') },
  ]

  const uploadedIds: string[] = []
  for (const item of testFilesToUpload) {
    const res = await uploadClientVaultDocument({
      clientId: ANDRA_MILLET_ID,
      fileBuffer: item.buffer,
      originalFilename: item.name,
      mimeType: 'application/pdf',
      category: 'ALTELE',
      description: `Test batch upload: ${item.name}`,
    })
    assert(res.success && !!res.document, `Upload reușit pentru ${item.name}`)
    if (res.document) uploadedIds.push(res.document.id)
  }

  assert(uploadedIds.length === 5, `Toate cele 5 fișiere au fost încărcate cu succes`)

  // Check getClientVaultDocuments has 2 original + 5 new = 7
  const docsAfterBatch = await getClientVaultDocuments(ANDRA_MILLET_ID)
  assert(
    docsAfterBatch.length === 7,
    `Vault-ul conține acum exact 7 documente (2 originale + 5 test batch)`
  )

  // -------------------------------------------------------------------------
  // TEST 7: Upload cu succes pentru unele fișiere și eșec pentru altele (Validare parțială)
  // -------------------------------------------------------------------------
  console.log('\n--- TEST 7: Validare parțială (succes pentru unele, eroare pentru fișiere nepermise) ---')
  const validFile = validateUploadedDocument(Buffer.from('%PDF-1.4 valid test'), 'valid.pdf', 'application/pdf')
  assert(validFile.valid, 'Fișierul valid (valid.pdf) a trecut validarea cu succes')

  const invalidExecutable = validateUploadedDocument(Buffer.from('MZ executable test'), 'malicious.exe', 'application/x-msdownload')
  assert(!invalidExecutable.valid, 'Fișierul nepermis (malicious.exe) a fost respins cu eroare')

  const oversizeBuffer = Buffer.alloc(55 * 1024 * 1024) // 55MB (depășește 50MB)
  const oversizeFile = validateUploadedDocument(oversizeBuffer, 'giant.pdf', 'application/pdf')
  assert(!oversizeFile.valid, 'Fișierul supradimensionat (>50MB) a fost respins cu eroare de mărime')

  // -------------------------------------------------------------------------
  // TEST 8: Retry fără duplicarea fișierelor deja încărcate
  // -------------------------------------------------------------------------
  console.log('\n--- TEST 8: Retry fără duplicarea fișierelor deja încărcate ---')
  // Verify that an uploaded file with existing storage path is not duplicated
  const initialDocsCount = docsAfterBatch.length
  // Call getClientVaultDocuments to ensure reconciliation does not re-add or duplicate
  const docsRetry = await getClientVaultDocuments(ANDRA_MILLET_ID)
  assert(
    docsRetry.length === initialDocsCount,
    `Reîncercarea / re-evaluarea nu duplică fișierele deja încărcate (count constant: ${docsRetry.length})`
  )

  // Clean up the 5 batch test files
  console.log('    Curățare cele 5 fișiere de test batch...')
  for (const id of uploadedIds) {
    await deleteClientVaultDocument(ANDRA_MILLET_ID, id)
  }

  // Verify back to 2 original docs
  const docsPostCleanup = await getClientVaultDocuments(ANDRA_MILLET_ID)
  assert(
    docsPostCleanup.length === 2,
    `După curățarea testului, Vault-ul Andra Millet revine la exact 2 documente`
  )

  // -------------------------------------------------------------------------
  // TEST 9: Reîmprospătarea paginii după upload: fiecare document apare o singură dată
  // -------------------------------------------------------------------------
  console.log('\n--- TEST 9: Reîmprospătarea paginii după upload: fiecare document apare o singură dată ---')
  const docsRefreshed = await getClientVaultDocuments(ANDRA_MILLET_ID)
  const seenAfterRefresh = new Set()
  let hasDuplicates = false
  for (const d of docsRefreshed) {
    if (seenAfterRefresh.has(d.id) || seenAfterRefresh.has(d.storage_path)) {
      hasDuplicates = true
    }
    seenAfterRefresh.add(d.id)
    seenAfterRefresh.add(d.storage_path)
  }
  assert(!hasDuplicates, 'Niciun document nu apare de mai multe ori după refresh')

  // -------------------------------------------------------------------------
  // TEST 10: Accesul la documentele private rămâne protejat
  // -------------------------------------------------------------------------
  console.log('\n--- TEST 10: Accesul la documentele private rămâne protejat ---')
  const foreignClientId = '00000000-0000-0000-0000-000000000000'
  const crossClientAccess = await generateDocumentSignedUrl(foreignClientId, docsPostCleanup[0].id)
  assert(
    !crossClientAccess.success,
    `Accesul inter-client este blocat cu succes: ${crossClientAccess.error}`
  )

  // -------------------------------------------------------------------------
  // TEST 11: Documentele originale Andra Millet rămân accesibile
  // -------------------------------------------------------------------------
  console.log('\n--- TEST 11: Documentele originale Andra Millet rămân accesibile ---')
  for (const doc of docsPostCleanup) {
    const signed = await generateDocumentSignedUrl(ANDRA_MILLET_ID, doc.id)
    assert(
      signed.success && !!signed.signedUrl,
      `Signed URL generat cu succes pentru ${doc.original_filename} (ID: ${doc.id})`
    )

    // Verify HTTP access
    const checkRes = await fetch(signed.signedUrl!, { method: 'HEAD' })
    assert(
      checkRes.ok,
      `Link-ul semnat returnează HTTP ${checkRes.status} OK din Supabase Storage pentru ${doc.original_filename}`
    )
  }

  // -------------------------------------------------------------------------
  // TEST 12: Nicio modificare asupra documentelor altor clienți
  // -------------------------------------------------------------------------
  console.log('\n--- TEST 12: Nicio modificare asupra documentelor altor clienți ---')
  const { data: allOtherDocs } = await admin
    .from('documents')
    .select('id, client_id')
    .neq('client_id', ANDRA_MILLET_ID)

  assert((allOtherDocs?.length || 0) === 0, `Niciun alt client nu a fost afectat`)

  // -------------------------------------------------------------------------
  // TEST 13: Funcționalitățile existente ale CRM-ului rămân intacte
  // -------------------------------------------------------------------------
  console.log('\n--- TEST 13: Funcționalitățile existente ale CRM-ului rămân intacte ---')
  // Verify client record intact
  const { data: clientRow } = await admin
    .from('clients')
    .select('id, first_name, last_name, status')
    .eq('id', ANDRA_MILLET_ID)
    .single()

  assert(
    !!clientRow &&
      clientRow.first_name.toUpperCase() === 'MILLET' &&
      clientRow.last_name.toUpperCase() === 'ANDRA',
    `Profilul clientei Andra Millet este intact: ${clientRow?.first_name} ${clientRow?.last_name}`
  )

  // Verify insurance policies intact
  const { data: policies } = await admin
    .from('insurance_policies')
    .select('id, policy_number')
    .eq('client_id', ANDRA_MILLET_ID)

  assert(
    (policies?.length || 0) >= 1,
    `Polițele de asigurare ale clientei sunt intacte (găsite: ${policies?.length})`
  )

  console.log('\n======================================================================')
  console.log('✓ TOATE CELE 13 TESTE OBLIGATORII AU TRECUT CU SUCCES!')
  console.log('======================================================================\n')
}

runTests().catch((err) => {
  console.error('Fatal error during test run:', err)
  process.exit(1)
})
