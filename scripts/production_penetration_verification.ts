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

async function runPenetrationVerification() {
  console.log('========================================================================')
  console.log('🔒 FINAL PRODUCTION SECURITY & PENETRATION AUDIT VERIFICATION')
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
  // 1. SINGLE-ADMIN ENFORCEMENT & IDENTITY SPOOFING
  // ---------------------------------------------------------------------------
  console.log('--- 1. Single-Admin Enforcement & Identity Verification ---')
  assert(AUTHORIZED_ADMIN_EMAIL === 'cristianvaduva@duck.com', 'Single authorized admin is strictly cristianvaduva@duck.com')

  const validAdmin = { id: '9152fb46-6ff9-4496-9379-bbc432f3199c', email: 'cristianvaduva@duck.com' } as any
  const adminUpper = { id: '9152fb46-6ff9-4496-9379-bbc432f3199c', email: 'CRISTIANVADUVA@DUCK.COM' } as any
  const adminSpaces = { id: '9152fb46-6ff9-4496-9379-bbc432f3199c', email: '  cristianvaduva@duck.com  ' } as any
  const attackerUser = { id: '00000000-0000-0000-0000-000000000002', email: 'attacker@evil.com' } as any
  const staffUser = { id: '00000000-0000-0000-0000-000000000003', email: 'employee@sales.com' } as any

  assert(isAuthorizedAdmin(validAdmin) === true, 'Admin exact match: ALLOWED')
  assert(isAuthorizedAdmin(adminUpper) === true, 'Admin uppercase normalized: ALLOWED')
  assert(isAuthorizedAdmin(adminSpaces) === true, 'Admin whitespace trimmed: ALLOWED')
  assert(isAuthorizedAdmin(attackerUser) === false, 'Attacker identity: DENIED')
  assert(isAuthorizedAdmin(staffUser) === false, 'Non-admin staff identity: DENIED')
  assert(isAuthorizedAdmin(null) === false, 'Null user: DENIED')

  // ---------------------------------------------------------------------------
  // 2. DETERMINISTIC VAULT PASSWORD ENGINE (ZERO REGRESSION)
  // ---------------------------------------------------------------------------
  console.log('\n--- 2. Deterministic Vault Password Engine ---')
  assert(deriveClientVaultPassword('CRISTIAN') === 'NARC87', 'CRISTIAN -> NARC87 (Canonical mandatory)')
  assert(deriveClientVaultPassword('CRISTIAN-ION') === 'NARC87', 'CRISTIAN-ION -> NARC87 (Hyphenated)')
  assert(deriveClientVaultPassword('MARIA') === 'AIAM54', 'MARIA -> AIAM54 (Regression)')
  assert(deriveClientVaultPassword('MARIA-ELENA') === 'AIAM54', 'MARIA-ELENA -> AIAM54 (Hyphenated)')
  assert(deriveClientVaultPassword('ION') === 'NOOI32', 'ION -> NOOI32 (Regression)')
  assert(deriveClientVaultPassword('ALEXANDRU') === 'URLA98', 'ALEXANDRU -> URLA98 (Regression)')
  assert(deriveClientVaultPassword('ALEXANDRU-ION') === 'URLA98', 'ALEXANDRU-ION -> URLA98 (Hyphenated)')
  assert(deriveClientVaultPassword('Pop Gheorghe') === 'POOP32', 'First token only: Pop Gheorghe -> POOP32')
  assert(deriveClientVaultPassword('Cristian Ion Popescu') === 'NARC87', 'First token only: Cristian Ion Popescu -> NARC87')

  // Robert production test cases
  assert(deriveClientVaultPassword('ROBERT') === 'TROR65', 'ROBERT -> TROR65 (Canonical)')
  assert(deriveClientVaultPassword('ROBERT-ORLANDO') === 'TROR65', 'ROBERT-ORLANDO -> TROR65 (Hyphenated)')
  assert(deriveClientVaultPassword('ROBERT ORLANDO') === 'TROR65', 'ROBERT ORLANDO -> TROR65 (Compound space)')
  assert(deriveClientVaultPassword('ROBERT-ORLANDO-DORU') === 'TROR65', 'ROBERT-ORLANDO-DORU -> TROR65 (Multi-hyphen)')
  assert(deriveClientVaultPassword('ROBERT ORLANDO DORU') === 'TROR65', 'ROBERT ORLANDO DORU -> TROR65 (Multi-space)')
  assert(deriveClientVaultPassword('ROBERT - ORLANDO') === 'TROR65', 'ROBERT - ORLANDO -> TROR65 (Hyphen + spaces)')

  assert(verifyDeterministicVaultPassword('NARC87', 'CRISTIAN') === true, 'Timing-safe match: true for valid password')
  assert(verifyDeterministicVaultPassword('TROR65', 'ROBERT-ORLANDO') === true, 'Timing-safe match: true for TROR65 on ROBERT-ORLANDO')
  assert(verifyDeterministicVaultPassword('narc87', 'CRISTIAN') === true, 'Timing-safe match: true for case-insensitive attempt')
  assert(verifyDeterministicVaultPassword('CV-VLT-OLD-PASS-WORD', 'CRISTIAN') === false, 'Timing-safe match: false for old password format')

  // ---------------------------------------------------------------------------
  // 3. VAULT LAYER 2 HMAC SESSION SECURITY & TAMPER PROTECTION
  // ---------------------------------------------------------------------------
  console.log('\n--- 3. Vault Layer 2 HMAC Session Tokens & Tamper Protection ---')
  const clients = await getClients()
  const clientA = clients[0]
  const clientB = clients[1]

  const tokenA = signVaultSession(clientA.id, 30)
  assert(typeof tokenA === 'string' && tokenA.length > 30, 'HMAC token generated for Client A')
  assert(verifyVaultSession(tokenA, clientA.id) === true, 'Valid token verified for Client A')
  assert(verifyVaultSession(tokenA, clientB.id) === false, 'Token for Client A REJECTED for Client B (Cross-Client Isolation)')

  // Tamper tests
  const tamperedTokenPayload = tokenA.replace(clientA.id, clientB.id)
  assert(verifyVaultSession(tamperedTokenPayload, clientB.id) === false, 'Tampered token payload with forged client ID REJECTED')

  const parts = tokenA.split(':')
  const tamperedTimestamp = `${parts[0]}:${Date.now() + 99999999}:${parts[2]}`
  assert(verifyVaultSession(tamperedTimestamp, clientA.id) === false, 'Tampered token expiration REJECTED')

  const expiredToken = signVaultSession(clientA.id, -1) // expired 1 minute ago
  assert(verifyVaultSession(expiredToken, clientA.id) === false, 'Expired token REJECTED')

  // ---------------------------------------------------------------------------
  // 4. STORAGE BUCKET PERMISSIONS & DIRECT ANONYMOUS ACCESS BLOCK
  // ---------------------------------------------------------------------------
  console.log('\n--- 4. Supabase Storage Bucket Security ---')
  const { data: buckets } = await supabase.storage.listBuckets()
  const privateDocBucket = buckets?.find((b) => b.name === 'client-private-documents')
  const legacyDocBucket = buckets?.find((b) => b.name === 'documents')
  const mediaBucket = buckets?.find((b) => b.name === 'media')

  assert(Boolean(privateDocBucket), 'Bucket client-private-documents exists')
  assert(privateDocBucket?.public === false, 'client-private-documents is strictly PRIVATE (public: false)')
  assert(legacyDocBucket?.public === false, 'documents bucket is strictly PRIVATE (public: false)')
  assert(mediaBucket?.public === true, 'media bucket is public (for public property images)')

  // ---------------------------------------------------------------------------
  // 5. ADVERSARIAL UPLOAD & MALICIOUS PAYLOAD TESTS
  // ---------------------------------------------------------------------------
  console.log('\n--- 5. Adversarial Upload & File Type Validation ---')
  const validPdfBuffer = Buffer.from('%PDF-1.7\n%Test Clean Document\n%%EOF')
  assert(validateUploadedDocument(validPdfBuffer, 'document.pdf', 'application/pdf').valid === true, 'Clean PDF accepted')

  const fakePdfBuffer = Buffer.from('MZ\x90\x00\x03\x00\x00\x00malicious binary executable inside')
  assert(validateUploadedDocument(fakePdfBuffer, 'contract.pdf', 'application/pdf').valid === false, 'Fake PDF with executable PE header REJECTED')

  const phpPayload = Buffer.from('<?php echo "evil"; ?>')
  assert(validateUploadedDocument(phpPayload, 'shell.php', 'application/x-php').valid === false, 'PHP executable REJECTED')

  const htmlPayload = Buffer.from('<script>alert("xss")</script>')
  assert(validateUploadedDocument(htmlPayload, 'xss.html', 'text/html').valid === false, 'HTML/Script file REJECTED')

  const traversalPath = sanitizeFilename('../../../../../etc/shadow')
  assert(!traversalPath.includes('..') && !traversalPath.includes('/'), 'Path traversal sanitized safely')

  const nullByteFile = sanitizeFilename('invoice.pdf\x00.exe')
  assert(!nullByteFile.includes('\x00'), 'Null bytes stripped from filename')

  // ---------------------------------------------------------------------------
  // 6. IDOR & OBJECT-LEVEL ACCESS CONTROL
  // ---------------------------------------------------------------------------
  console.log('\n--- 6. IDOR & Object-Level Access Control ---')

  // Upload private document to Client A
  const uploadDocA = await uploadClientVaultDocument({
    clientId: clientA.id,
    originalFilename: 'Confidential_Audit_ClientA.pdf',
    mimeType: 'application/pdf',
    fileBuffer: validPdfBuffer,
    category: 'RAPORT',
    description: 'Document strict confidential Client A',
    uploadedBy: AUTHORIZED_ADMIN_EMAIL,
  })
  assert(uploadDocA.success === true, 'Document created for Client A')
  const docAId = uploadDocA.document!.id

  // Legitimate signed URL for Client A
  const legitimateSignedUrl = await generateDocumentSignedUrl(clientA.id, docAId, validAdmin.id)
  assert(legitimateSignedUrl.success === true, 'Legitimate signed URL generated for Client A')
  assert(legitimateSignedUrl.signedUrl!.includes('token='), 'Signed URL contains cryptographic signature token')

  // IDOR Attack: Client B attempting to access Client A document
  const idorSignedUrl = await generateDocumentSignedUrl(clientB.id, docAId, validAdmin.id)
  assert(idorSignedUrl.success === false, 'IDOR Attempt 1: Client B cannot generate signed URL for Client A doc')

  // IDOR Attack: Client B attempting to delete Client A document
  const idorDelete = await deleteClientVaultDocument(clientB.id, docAId, validAdmin.id)
  assert(idorDelete.success === false, 'IDOR Attempt 2: Client B cannot delete Client A doc')

  // IDOR Attack: Nonexistent UUID
  const fakeDocSignedUrl = await generateDocumentSignedUrl(clientA.id, '00000000-0000-0000-0000-000000000999', validAdmin.id)
  assert(fakeDocSignedUrl.success === false, 'Nonexistent document ID handled safely with rejection')

  // Clean up test document
  const cleanupRes = await deleteClientVaultDocument(clientA.id, docAId, validAdmin.id)
  assert(cleanupRes.success === true, 'Document deleted cleanly by owner Client A')

  // ---------------------------------------------------------------------------
  // 7. BRUTE-FORCE RATE-LIMITING & LOCKOUT
  // ---------------------------------------------------------------------------
  console.log('\n--- 7. Brute-Force Rate Limiting & Lockout Engine ---')
  const clientAPassword = deriveClientVaultPassword(clientA.first_name)!

  // 5 failed attempts
  for (let i = 1; i <= 5; i++) {
    const failRes = await unlockClientVault(clientA.id, 'WRONG_GUESS')
    assert(failRes.success === false, `Failed attempt ${i} rejected correctly`)
  }

  // Attempt 6 (even with correct password) during lockout
  const lockoutRes = await unlockClientVault(clientA.id, clientAPassword)
  assert(lockoutRes.success === false, '6th attempt during lockout blocked (Lockout enforced server-side)')
  assert(Boolean(lockoutRes.error?.includes('blocat')), 'Lockout error returned to user')

  console.log('\n========================================================================')
  console.log(`PENETRATION VERIFICATION SUMMARY: ${passed} PASSED, ${failed} FAILED`)
  console.log('========================================================================')

  if (failed > 0) {
    process.exit(1)
  }
}

runPenetrationVerification().catch((err) => {
  console.error('Penetration verification fatal error:', err)
  process.exit(1)
})
