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
import { getClients } from '../src/lib/db/clients'
import { isAuthorizedAdmin, AUTHORIZED_ADMIN_EMAIL } from '../src/lib/auth/admin-auth'

const supabase = createAdminClient()

async function runSecurityAuditTests() {
  console.log('========================================================================')
  console.log('🛡️  STARTING COMPREHENSIVE SECURITY HARDENING & VAULT ISOLATION AUDIT')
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
  // 1. SINGLE-ADMIN IDENTITY & AUTHORIZATION
  // ---------------------------------------------------------------------------
  console.log('--- 1. Single-Admin Identity Verification ---')
  assert(AUTHORIZED_ADMIN_EMAIL === 'cristianvaduva@duck.com', 'Authorized admin email is strictly cristianvaduva@duck.com')
  
  const validAdminUser = { id: '9152fb46-6ff9-4496-9379-bbc432f3199c', email: 'cristianvaduva@duck.com' } as any
  const unauthorizedUser = { id: '00000000-0000-0000-0000-000000000002', email: 'attacker@evil.com' } as any
  const emptyUser = null

  assert(isAuthorizedAdmin(validAdminUser) === true, 'Valid admin user authorized')
  assert(isAuthorizedAdmin(unauthorizedUser) === false, 'Non-admin user REJECTED (isAuthorizedAdmin = false)')
  assert(isAuthorizedAdmin(emptyUser) === false, 'Null user REJECTED')

  // Verify Supabase Auth only has authorized admin
  const { data: userList } = await supabase.auth.admin.listUsers()
  const users = userList?.users || []
  assert(users.length === 1 && users[0].email === 'cristianvaduva@duck.com', 'Supabase auth contains exclusively single admin user')

  // ---------------------------------------------------------------------------
  // 2. DETERMINISTIC VAULT PASSWORD ALGORITHM & CANONICAL REGRESSIONS
  // ---------------------------------------------------------------------------
  console.log('\n--- 2. Deterministic Vault Password Algorithm Tests ---')
  assert(deriveClientVaultPassword('CRISTIAN') === 'NARC87', 'CRISTIAN = NARC87 (Canonical example)')
  assert(deriveClientVaultPassword('CRISTIAN-ION') === 'NARC87', 'CRISTIAN-ION = NARC87 (Hyphenated)')
  assert(deriveClientVaultPassword('CRISTIAN ION') === 'NARC87', 'CRISTIAN ION = NARC87 (Compound space)')
  assert(deriveClientVaultPassword('MARIA') === 'AIAM54', 'MARIA = AIAM54 (Canonical example)')
  assert(deriveClientVaultPassword('MARIA-ELENA') === 'AIAM54', 'MARIA-ELENA = AIAM54 (Hyphenated)')
  assert(deriveClientVaultPassword('MARIA ELENA') === 'AIAM54', 'MARIA ELENA = AIAM54 (Compound space)')
  assert(deriveClientVaultPassword('ION') === 'NOOI32', 'ION = NOOI32 (Canonical example)')
  assert(deriveClientVaultPassword('ALEXANDRU') === 'URLA98', 'ALEXANDRU = URLA98 (Canonical example)')
  assert(deriveClientVaultPassword('ALEXANDRU-ION') === 'URLA98', 'ALEXANDRU-ION = URLA98 (Hyphenated)')
  assert(deriveClientVaultPassword('ALEXANDRU ION') === 'URLA98', 'ALEXANDRU ION = URLA98 (Compound space)')
  
  // Robert compound & hyphen test cases
  assert(deriveClientVaultPassword('ROBERT') === 'TROR65', 'ROBERT = TROR65 (Canonical)')
  assert(deriveClientVaultPassword('ROBERT-ORLANDO') === 'TROR65', 'ROBERT-ORLANDO = TROR65 (Hyphenated)')
  assert(deriveClientVaultPassword('ROBERT ORLANDO') === 'TROR65', 'ROBERT ORLANDO = TROR65 (Compound space)')
  assert(deriveClientVaultPassword('ROBERT-ORLANDO-DORU') === 'TROR65', 'ROBERT-ORLANDO-DORU = TROR65 (Multi-hyphen)')
  assert(deriveClientVaultPassword('ROBERT ORLANDO DORU') === 'TROR65', 'ROBERT ORLANDO DORU = TROR65 (Multi-space)')
  assert(deriveClientVaultPassword('ROBERT - ORLANDO') === 'TROR65', 'ROBERT - ORLANDO = TROR65 (Hyphen + spaces)')

  assert(deriveClientVaultPassword('Pop Gheorghe') === 'POOP32', '"Pop Gheorghe" derives strictly from first name "Pop"')
  assert(deriveClientVaultPassword('Cristian Ion Popescu') === 'NARC87', '"Cristian Ion Popescu" derives strictly from "Cristian"')
  assert(deriveClientVaultPassword('') === null, 'Empty first name returns null safely')
  assert(deriveClientVaultPassword(null) === null, 'Null first name returns null safely')

  // Timing safe verification
  assert(verifyDeterministicVaultPassword('NARC87', 'CRISTIAN') === true, 'Timing-safe match succeeds for NARC87')
  assert(verifyDeterministicVaultPassword('TROR65', 'ROBERT-ORLANDO') === true, 'Timing-safe match succeeds for TROR65 on ROBERT-ORLANDO')
  assert(verifyDeterministicVaultPassword('WRONGPASS', 'CRISTIAN') === false, 'Timing-safe match rejects incorrect password')

  // ---------------------------------------------------------------------------
  // 3. VAULT DEFENSE-IN-DEPTH: LAYER 2 HMAC SESSION ISOLATION
  // ---------------------------------------------------------------------------
  console.log('\n--- 3. Vault Layer 2 Defense-in-Depth & HMAC Session Tokens ---')
  const clients = await getClients()
  const clientA = clients[0]
  const clientB = clients[1]

  const sessionTokenA = signVaultSession(clientA.id, 30)
  assert(typeof sessionTokenA === 'string' && sessionTokenA.length > 30, 'HMAC session token generated for Client A')
  assert(verifyVaultSession(sessionTokenA, clientA.id) === true, 'Session token valid for Client A')
  assert(verifyVaultSession(sessionTokenA, clientB.id) === false, 'Session token for Client A REJECTED for Client B (Cross-Client Isolation)')
  assert(verifyVaultSession('invalid-tampered-token', clientA.id) === false, 'Tampered token REJECTED')
  assert(verifyVaultSession(null, clientA.id) === false, 'Null token REJECTED')

  // ---------------------------------------------------------------------------
  // 4. STORAGE BUCKET ISOLATION & PRIVATE POLICIES
  // ---------------------------------------------------------------------------
  console.log('\n--- 4. Storage Bucket Security Check ---')
  const { data: buckets } = await supabase.storage.listBuckets()
  const privateDocBucket = buckets?.find((b) => b.name === 'client-private-documents')
  const generalDocBucket = buckets?.find((b) => b.name === 'documents')

  assert(Boolean(privateDocBucket), 'client-private-documents bucket exists')
  assert(privateDocBucket?.public === false, 'client-private-documents is strictly PRIVATE (public: false)')
  assert(generalDocBucket?.public === false, 'documents bucket is strictly PRIVATE (public: false)')

  // ---------------------------------------------------------------------------
  // 5. UPLOAD INTEGRITY & MAGIC BYTES VALIDATION
  // ---------------------------------------------------------------------------
  console.log('\n--- 5. Upload File Validation & Adversarial Tests ---')
  const validPdf = Buffer.from('%PDF-1.7\n%Test Secure Document Content\n%%EOF')
  const validRes = validateUploadedDocument(validPdf, 'buletin.pdf', 'application/pdf')
  assert(validRes.valid === true, 'Valid PDF passes validation')

  const fakePdf = Buffer.from('MZ\x90\x00\x03\x00\x00\x00Disguised executable')
  const fakeRes = validateUploadedDocument(fakePdf, 'fake.pdf', 'application/pdf')
  assert(fakeRes.valid === false, 'Fake PDF with executable header REJECTED')

  const exeFile = Buffer.from('MZ\x90\x00\x03\x00\x00\x00')
  const exeRes = validateUploadedDocument(exeFile, 'payload.exe', 'application/x-msdownload')
  assert(exeRes.valid === false, 'Executable file REJECTED')

  const pathTraversal = sanitizeFilename('../../../etc/passwd')
  assert(!pathTraversal.includes('..') && !pathTraversal.includes('/'), 'Path traversal sanitized safely')

  // ---------------------------------------------------------------------------
  // 6. LIVE VAULT WORKFLOW: UNLOCK, UPLOAD, SIGNED URL, CROSS-CLIENT ISOLATION
  // ---------------------------------------------------------------------------
  console.log('\n--- 6. Live Vault Workflow & Cross-Client Access Control ---')
  
  // Status check
  const statusA = await getClientVaultStatus(clientA.id)
  assert(statusA.isConfigured === true, 'Client A vault status is configured')

  // Brute Force Lockout Test
  console.log('  Testing Brute-force protection (5 failed attempts)...')
  for (let i = 1; i <= 5; i++) {
    const res = await unlockClientVault(clientA.id, 'INCORRECT_PASSWORD')
    assert(res.success === false, `Failed attempt ${i} rejected`)
  }
  const lockedOutRes = await unlockClientVault(clientA.id, deriveClientVaultPassword(clientA.first_name)!)
  assert(lockedOutRes.success === false, 'Vault locked out after 5 consecutive failures')

  // Unlock Client B with correct password
  const clientBPass = deriveClientVaultPassword(clientB.first_name)!
  const unlockB = await unlockClientVault(clientB.id, clientBPass)
  assert(unlockB.success === true, 'Vault B unlocked with deterministic password')
  assert(Boolean(unlockB.sessionToken), 'Session token received for Client B')

  // SPECIFIC ROBERT PRODUCTION CASE: ROBERT-ORLANDO-DORU-DUMITRASCU
  const robertClient = clients.find((c) => c.first_name && c.first_name.includes('ROBERT-ORLANDO'))
  if (robertClient) {
    const robertPass = deriveClientVaultPassword(robertClient.first_name)
    assert(robertPass === 'TROR65', 'Robert client derives TROR65 from ROBERT-ORLANDO')
    const unlockRobert = await unlockClientVault(robertClient.id, 'TROR65')
    assert(unlockRobert.success === true, 'Robert Vault unlocked successfully with TROR65')
    assert(Boolean(unlockRobert.sessionToken), 'Robert session token issued')
  }

  // Upload private document to Client B
  const uploadDocRes = await uploadClientVaultDocument({
    clientId: clientB.id,
    originalFilename: 'Contract_Confidential_ClientB.pdf',
    mimeType: 'application/pdf',
    fileBuffer: validPdf,
    category: 'CONTRACT',
    description: 'Contract privat securizat',
    uploadedBy: AUTHORIZED_ADMIN_EMAIL,
  })
  assert(uploadDocRes.success === true, 'Document uploaded to Client B vault')
  const docId = uploadDocRes.document!.id

  // Generate signed URL for Client B (legitimate)
  const signedUrlB = await generateDocumentSignedUrl(clientB.id, docId, validAdminUser.id)
  assert(signedUrlB.success === true, 'Signed URL generated for Client B')
  assert(signedUrlB.signedUrl!.includes('token='), 'Signed URL contains short-lived cryptographic token')

  // IDOR / Cross-Client Access Attempt: Client A attempting to access Client B doc
  const crossClientSignedUrl = await generateDocumentSignedUrl(clientA.id, docId, validAdminUser.id)
  assert(crossClientSignedUrl.success === false, 'IDOR Attempt Blocked: Client A cannot generate signed URL for Client B doc')

  const crossClientDelete = await deleteClientVaultDocument(clientA.id, docId, validAdminUser.id)
  assert(crossClientDelete.success === false, 'IDOR Attempt Blocked: Client A cannot delete Client B doc')

  // Legitimate delete from Client B
  const deleteB = await deleteClientVaultDocument(clientB.id, docId, validAdminUser.id)
  assert(deleteB.success === true, 'Document deleted successfully by owner client')

  // Verify document removed
  const docsListB = await getClientVaultDocuments(clientB.id)
  assert(!docsListB.some((d) => d.id === docId), 'Document no longer in Client B vault')

  console.log('\n========================================================================')
  console.log(`SUMMARY: ${passed} PASSED, ${failed} FAILED`)
  console.log('========================================================================')

  if (failed > 0) {
    process.exit(1)
  }
}

runSecurityAuditTests().catch((err) => {
  console.error('Security test runner error:', err)
  process.exit(1)
})
