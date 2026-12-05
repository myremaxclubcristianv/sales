import { createAdminClient } from '../src/lib/supabase/admin'
import {
  deriveClientVaultPassword,
  verifyDeterministicVaultPassword,
  signVaultSession,
  verifyVaultSession,
  validateUploadedDocument,
  sanitizeFilename,
} from '../src/lib/security/vault'
import {
  getClientVaultStatus,
  unlockClientVault,
} from '../src/lib/db/client-vault'
import {
  uploadClientVaultDocument,
  getClientVaultDocuments,
  generateDocumentSignedUrl,
  deleteClientVaultDocument,
} from '../src/lib/db/client-documents'
import { updateClient, getClientById, getClients } from '../src/lib/db/clients'
import { getChestertonsRequests } from '../src/lib/db/chestertons-requests'

const supabase = createAdminClient()

async function runForensicTests() {
  console.log('========================================================================')
  console.log('🏁 STARTING FORENSIC TEST SUITE: DETERMINISTIC VAULT PASSWORD & SECURITY')
  console.log('========================================================================\n')

  let passed = 0
  let failed = 0

  function assert(condition: boolean, testName: string, details?: string) {
    if (condition) {
      console.log(`  ✅ PASS: ${testName}`)
      passed++
    } else {
      console.error(`  ❌ FAIL: ${testName} ${details ? `(${details})` : ''}`)
      failed++
    }
  }

  // ---------------------------------------------------------------------------
  // 1. DETERMINISTIC PASSWORD ALGORITHM & CANONICAL EXAMPLES
  // ---------------------------------------------------------------------------
  console.log('--- 1. Canonical Deterministic Password Algorithm Tests ---')

  // Mandatory regression examples
  const pCristian = deriveClientVaultPassword('CRISTIAN')
  assert(pCristian === 'NARC87', 'CRISTIAN = NARC87 (Mandatory Canonical)', pCristian || 'null')

  const pMaria = deriveClientVaultPassword('MARIA')
  assert(pMaria === 'AIAM54', 'MARIA = AIAM54 (Regression)', pMaria || 'null')

  const pIon = deriveClientVaultPassword('ION')
  assert(pIon === 'NOOI32', 'ION = NOOI32 (Regression)', pIon || 'null')

  const pAlexandru = deriveClientVaultPassword('ALEXANDRU')
  assert(pAlexandru === 'URLA98', 'ALEXANDRU = URLA98 (Regression)', pAlexandru || 'null')

  // Normalization, whitespace, casing, and multi-word tests
  assert(deriveClientVaultPassword('cristian') === 'NARC87', 'Lowercase "cristian" -> NARC87')
  assert(deriveClientVaultPassword('CrIsTiAn') === 'NARC87', 'Mixed-case "CrIsTiAn" -> NARC87')
  assert(deriveClientVaultPassword('  Cristian   ') === 'NARC87', 'Whitespace-padded "  Cristian   " -> NARC87')
  assert(deriveClientVaultPassword('Cristián') === 'NARC87', 'Diacritic "Cristián" -> NARC87')

  // First name only extraction & Hyphenated compound names
  assert(deriveClientVaultPassword('Pop Gheorghe') === 'POOP32', '"Pop Gheorghe" derives strictly from "Pop" (POOP32)')
  assert(deriveClientVaultPassword('Cristian Ion Popescu') === 'NARC87', '"Cristian Ion Popescu" derives strictly from "Cristian" (NARC87)')
  assert(deriveClientVaultPassword('ROBERT-ORLANDO') === 'TROR65', 'ROBERT-ORLANDO = TROR65 (Hyphenated)')
  assert(deriveClientVaultPassword('ROBERT ORLANDO') === 'TROR65', 'ROBERT ORLANDO = TROR65 (Compound space)')
  assert(deriveClientVaultPassword('ROBERT-ORLANDO-DORU-DUMITRASCU') === 'TROR65', 'ROBERT-ORLANDO-DORU-DUMITRASCU = TROR65 (Multi-hyphen)')
  assert(deriveClientVaultPassword('MARIA-ELENA') === 'AIAM54', 'MARIA-ELENA = AIAM54 (Hyphenated)')
  assert(deriveClientVaultPassword('ALEXANDRU-NICOLAE') === 'URLA98', 'ALEXANDRU-NICOLAE = URLA98 (Hyphenated)')

  // Invalid / Empty first names
  assert(deriveClientVaultPassword('') === null, 'Empty first name returns null')
  assert(deriveClientVaultPassword(null) === null, 'Null first name returns null')
  assert(deriveClientVaultPassword('A') === null, 'Single-letter first name (<2 chars) returns null safely')

  // Timing-safe verification
  assert(verifyDeterministicVaultPassword('NARC87', 'CRISTIAN') === true, 'verifyDeterministicVaultPassword succeeds with exact match')
  assert(verifyDeterministicVaultPassword('narc87', 'CRISTIAN') === true, 'verifyDeterministicVaultPassword succeeds case-insensitively')
  assert(verifyDeterministicVaultPassword('WRONGPASS', 'CRISTIAN') === false, 'verifyDeterministicVaultPassword rejects wrong password')

  // ---------------------------------------------------------------------------
  // 2. BASELINE IMMUTABILITY CHECK
  // ---------------------------------------------------------------------------
  console.log('\n--- 2. Baseline Immutability Check ---')
  const { count: clientsCount } = await supabase.from('clients').select('*', { count: 'exact', head: true })
  const { count: leadsCount } = await supabase.from('leads').select('*', { count: 'exact', head: true })
  const { count: propsCount } = await supabase.from('properties').select('*', { count: 'exact', head: true })
  const { requests: chestertonsReqs } = await getChestertonsRequests({ pageSize: 300 })

  console.log(`  Current counts -> Clients: ${clientsCount}, Leads: ${leadsCount}, Properties: ${propsCount}, Chestertons: ${chestertonsReqs.length}`)
  assert(clientsCount === 66, 'Clients count matches 66 baseline')
  assert(leadsCount === 5, 'Leads count matches 5 baseline')
  assert(propsCount === 391, 'Properties count matches 391 baseline')
  assert(chestertonsReqs.length === 229, 'Chestertons count matches 229 baseline')

  // ---------------------------------------------------------------------------
  // 3. HMAC SESSIONS & STORAGE SECURITY
  // ---------------------------------------------------------------------------
  console.log('\n--- 3. HMAC Session Signing & Storage Bucket Check ---')
  const dummyClientId = '00000000-0000-0000-0000-000000000001'
  const sessionToken = signVaultSession(dummyClientId)
  assert(typeof sessionToken === 'string' && sessionToken.length > 30, 'HMAC session token signed successfully')
  assert(verifyVaultSession(sessionToken, dummyClientId) === true, 'Session token verified for matching client')
  assert(verifyVaultSession(sessionToken, '00000000-0000-0000-0000-000000000002') === false, 'Session token rejected for different client (cross-client isolation)')

  const { data: buckets } = await supabase.storage.listBuckets()
  const vaultBucket = buckets?.find((b) => b.name === 'client-private-documents')
  assert(Boolean(vaultBucket), 'client-private-documents bucket exists')
  assert(vaultBucket?.public === false, 'client-private-documents is strictly PRIVATE (public: false)')

  // ---------------------------------------------------------------------------
  // 4. UPLOAD SECURITY & MAGIC BYTES VALIDATION
  // ---------------------------------------------------------------------------
  console.log('\n--- 4. Upload Validation & Adversarial Tests ---')
  const validPdfBuffer = Buffer.from('%PDF-1.7\n%Test Document Content\n%%EOF')
  const validPdfRes = validateUploadedDocument(validPdfBuffer, 'buletin_scan.pdf', 'application/pdf')
  assert(validPdfRes.valid === true, 'Valid PDF passes validation')

  const validPngBuffer = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00])
  const validPngRes = validateUploadedDocument(validPngBuffer, 'buletin.png', 'image/png')
  assert(validPngRes.valid === true, 'Valid PNG passes validation')

  const fakePdfBuffer = Buffer.from('MZ\x90\x00\x03\x00\x00\x00This is an exe file disguised as pdf')
  const fakePdfRes = validateUploadedDocument(fakePdfBuffer, 'malicious.pdf', 'application/pdf')
  assert(fakePdfRes.valid === false, 'Fake PDF with non-PDF magic bytes is REJECTED', fakePdfRes.error)

  const exeBuffer = Buffer.from('MZ\x90\x00\x03\x00\x00\x00')
  const exeRes = validateUploadedDocument(exeBuffer, 'payload.exe', 'application/x-msdownload')
  assert(exeRes.valid === false, 'Executable .exe file is REJECTED', exeRes.error)

  const sanitized = sanitizeFilename('../../../etc/passwd')
  assert(!sanitized.includes('..') && !sanitized.includes('/'), 'Path traversal sanitized safely', sanitized)

  const doubleExtSanitized = sanitizeFilename('contract.pdf\x00.exe')
  assert(!doubleExtSanitized.includes('\x00'), 'Null bytes stripped from filename')

  // ---------------------------------------------------------------------------
  // 5. FIELD MUTABILITY & PASSWORD IMMUNITY TEST
  // ---------------------------------------------------------------------------
  console.log('\n--- 5. Field Mutability & Deterministic Password Independence ---')
  const clients = await getClients()
  const targetClient = clients[0]
  const originalClientBackup = { ...targetClient }
  console.log(`  Testing with client: ${targetClient.first_name} ${targetClient.last_name} (${targetClient.id})`)

  const initialPassword = deriveClientVaultPassword(targetClient.first_name)
  console.log(`  Initial deterministic password for "${targetClient.first_name}" is: ${initialPassword}`)

  // A. Change phone and email -> Password MUST NOT CHANGE
  await updateClient(targetClient.id, {
    first_name: targetClient.first_name,
    last_name: targetClient.last_name,
    phone_1: '+40 799 111 222',
    email_1: 'new.email.test@example.com',
  })

  const clientAfterPhoneEmailChange = await getClientById(targetClient.id)
  const passwordAfterPhoneEmailChange = deriveClientVaultPassword(clientAfterPhoneEmailChange?.first_name)
  assert(
    passwordAfterPhoneEmailChange === initialPassword,
    'Changing phone and email DOES NOT change the derived Vault password'
  )

  // B. Change surname (last_name) -> Password MUST NOT CHANGE
  await updateClient(targetClient.id, {
    first_name: targetClient.first_name,
    last_name: 'NumedeFamilieNouSchimbat',
  })

  const clientAfterSurnameChange = await getClientById(targetClient.id)
  const passwordAfterSurnameChange = deriveClientVaultPassword(clientAfterSurnameChange?.first_name)
  assert(
    passwordAfterSurnameChange === initialPassword,
    'Changing surname (last_name) DOES NOT change the derived Vault password'
  )

  // C. Change first_name -> Password MUST CHANGE to match new first name
  await updateClient(targetClient.id, {
    first_name: 'Alexandru',
    last_name: originalClientBackup.last_name,
  })

  const clientAfterFirstNameChange = await getClientById(targetClient.id)
  const passwordAfterFirstNameChange = deriveClientVaultPassword(clientAfterFirstNameChange?.first_name)
  assert(
    passwordAfterFirstNameChange === 'URLA98',
    'Changing first_name to "Alexandru" updates derived password to "URLA98"'
  )

  // Revert client back to original state
  await updateClient(targetClient.id, {
    first_name: originalClientBackup.first_name,
    last_name: originalClientBackup.last_name,
    phone_1: (originalClientBackup as any).phone_1 || originalClientBackup.phone || null,
    phone_2: (originalClientBackup as any).phone_2 || null,
    phone_3: (originalClientBackup as any).phone_3 || null,
    email_1: (originalClientBackup as any).email_1 || originalClientBackup.email || null,
    email_2: (originalClientBackup as any).email_2 || null,
    phone: originalClientBackup.phone || null,
    email: originalClientBackup.email || null,
    address: originalClientBackup.address || null,
    city: originalClientBackup.city || null,
    county: originalClientBackup.county || null,
  })
  console.log('  Restored client to original baseline state')

  // ---------------------------------------------------------------------------
  // 6. LIVE VAULT UNLOCK, DOCUMENT UPLOAD, SIGNED URL, AND BRUTE-FORCE TEST
  // ---------------------------------------------------------------------------
  console.log('\n--- 6. Live Vault Unlock, Document Upload, Signed URL, and Delete ---')
  const clientA = clients[0]
  const clientB = clients[1]

  const statusA = await getClientVaultStatus(clientA.id)
  assert(statusA.isConfigured === true, 'Vault is automatically configured for valid client')

  const clientAPassword = deriveClientVaultPassword(clientA.first_name)!

  // Test Brute Force Lockout
  console.log('  Testing Brute Force Protection (5 failed attempts)...')
  for (let i = 1; i <= 5; i++) {
    const failedAttempt = await unlockClientVault(clientA.id, 'WRONG_PASS')
    assert(failedAttempt.success === false, `Attempt ${i} with wrong password rejected`)
  }
  const lockedOutAttempt = await unlockClientVault(clientA.id, clientAPassword)
  assert(lockedOutAttempt.success === false, 'Vault locked out after 5 consecutive failures')

  // Unlock with correct password for Client B
  const clientBPassword = deriveClientVaultPassword(clientB.first_name)!
  const unlockB = await unlockClientVault(clientB.id, clientBPassword)
  assert(unlockB.success === true, 'Vault B unlocked with deterministic password', clientBPassword)
  assert(Boolean(unlockB.sessionToken), 'Session token received for Client B')

  // Upload test document to Client B vault
  const testDocBuffer = Buffer.from('%PDF-1.7\nForensic Audit Test Document for Client B\n%%EOF')
  const uploadRes = await uploadClientVaultDocument({
    clientId: clientB.id,
    originalFilename: 'CI_ClientB_Test.pdf',
    mimeType: 'application/pdf',
    fileBuffer: testDocBuffer,
    category: 'BULETIN',
    description: 'Document de test pentru auditul de securitate',
    uploadedBy: 'admin-tester',
  })

  assert(uploadRes.success === true, 'Document uploaded successfully to Client B vault')
  assert(Boolean(uploadRes.document?.id), 'Document metadata created')
  assert(uploadRes.document?.category === 'BULETIN', 'Category stored as BULETIN')

  const docId = uploadRes.document!.id

  // Verify document in list
  const docsList = await getClientVaultDocuments(clientB.id)
  assert(docsList.some((d) => d.id === docId), 'Document appears in Client B document list')

  // Test Signed URL generation (Zero public URLs)
  const signedUrlRes = await generateDocumentSignedUrl(clientB.id, docId, 'admin-tester')
  assert(signedUrlRes.success === true, 'Signed URL generated successfully')
  assert(Boolean(signedUrlRes.signedUrl), 'Signed URL exists')
  assert(signedUrlRes.signedUrl!.includes('token='), 'URL contains cryptographic token (strictly not public)')

  // CROSS-CLIENT ISOLATION TEST: Client A attempting to access Client B's document
  console.log('  Testing Cross-Client Isolation...')
  const crossClientSignedUrl = await generateDocumentSignedUrl(clientA.id, docId, 'admin-tester')
  assert(crossClientSignedUrl.success === false, 'Cross-client signed URL request REJECTED (Client A cannot access Client B doc)')

  const crossClientDelete = await deleteClientVaultDocument(clientA.id, docId, 'admin-tester')
  assert(crossClientDelete.success === false, 'Cross-client deletion REJECTED (Client A cannot delete Client B doc)')

  // Legitimate Delete from Client B
  const deleteRes = await deleteClientVaultDocument(clientB.id, docId, 'admin-tester')
  assert(deleteRes.success === true, 'Document deleted successfully from Client B vault')

  const docsListAfterDelete = await getClientVaultDocuments(clientB.id)
  assert(!docsListAfterDelete.some((d) => d.id === docId), 'Document removed from Client B list')

  // ---------------------------------------------------------------------------
  // 7. FINAL INTEGRITY CHECK
  // ---------------------------------------------------------------------------
  console.log('\n--- 7. Final Database Integrity Check ---')
  const { count: finalClientsCount } = await supabase.from('clients').select('*', { count: 'exact', head: true })
  const { count: finalLeadsCount } = await supabase.from('leads').select('*', { count: 'exact', head: true })
  const { count: finalPropsCount } = await supabase.from('properties').select('*', { count: 'exact', head: true })
  const { requests: finalChestertonsReqs } = await getChestertonsRequests({ pageSize: 300 })

  assert(finalClientsCount === 66, 'Clients count preserved at 66')
  assert(finalLeadsCount === 5, 'Leads count preserved at 5')
  assert(finalPropsCount === 391, 'Properties count preserved at 391')
  assert(finalChestertonsReqs.length === 229, 'Chestertons count preserved at 229')

  console.log('\n========================================================================')
  console.log(`SUMMARY: ${passed} PASSED, ${failed} FAILED`)
  console.log('========================================================================')

  if (failed > 0) {
    process.exit(1)
  }
}

runForensicTests().catch((err) => {
  console.error('Test runner encountered fatal error:', err)
  process.exit(1)
})
