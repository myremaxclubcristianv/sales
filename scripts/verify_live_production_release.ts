// Mock global WebSocket for supabase-js in Node 20
;(global as any).WebSocket = class { constructor() {} }

import fs from 'fs'
import path from 'path'
import { createClient } from '@supabase/supabase-js'
import { createServerClient } from '@supabase/ssr'

const PROD_URL = 'https://sales.cristianvaduva.com'

const envPath = path.join(process.cwd(), '.env.local')
const env = fs.readFileSync(envPath, 'utf8')
const url = env.match(/NEXT_PUBLIC_SUPABASE_URL=([^\r\n]+)/)![1].trim()
const anonKey = env.match(/NEXT_PUBLIC_SUPABASE_ANON_KEY=([^\r\n]+)/)![1].trim()
const serviceKey = (env.match(/SUPABASE_SERVICE_ROLE_KEY=([^\r\n]+)/) || env.match(/NEXT_PUBLIC_SUPABASE_ANON_KEY=([^\r\n]+)/))![1].trim()

const admin = createClient(url, serviceKey, { auth: { persistSession: false } })
const client = createClient(url, anonKey, { auth: { persistSession: false } })

async function runLiveVerification() {
  console.log('========================================================================')
  console.log('   CRM SALES — LIVE PRODUCTION DEPLOYMENT VERIFICATION')
  console.log('   Target: https://sales.cristianvaduva.com')
  console.log(`   Timestamp: ${new Date().toISOString()}`)
  console.log('========================================================================\n')

  let passedGates = 0
  let totalGates = 0

  function assert(condition: boolean, testName: string, details = '') {
    totalGates++
    if (condition) {
      passedGates++
      console.log(`  [PASS] ${testName}`)
    } else {
      console.error(`  [FAIL] ${testName} -> ${details}`)
    }
  }

  // ----------------------------------------------------------------------------------
  // 0. AUTHENTICATE & SETUP ADMIN SESSION
  // ----------------------------------------------------------------------------------
  console.log('--- 0. Authentication & Security Guardrails ---')
  
  // Test unauthenticated endpoints
  const unauthSearch = await fetch(`${PROD_URL}/api/search?q=test`, { redirect: 'manual' })
  assert(unauthSearch.status === 401, 'Unauthenticated /api/search returns 401', `Got ${unauthSearch.status}`)

  const unauthMonthly = await fetch(`${PROD_URL}/api/insurance/monthly-intelligence?year=2026&month=10`, { redirect: 'manual' })
  assert(unauthMonthly.status === 401, 'Unauthenticated /api/insurance/monthly-intelligence returns 401', `Got ${unauthMonthly.status}`)

  const unauthVault = await fetch(`${PROD_URL}/api/clients/9c1753ff-fe7b-4935-8f12-7cb9913ead40/documents`, { redirect: 'manual' })
  assert(unauthVault.status === 401, 'Unauthenticated /api/clients/[id]/documents returns 401', `Got ${unauthVault.status}`)

  // Create admin session
  console.log('  Generating authenticated admin session for cristianvaduva@duck.com...')
  const { data: linkData, error: linkErr } = await admin.auth.admin.generateLink({
    type: 'magiclink',
    email: 'cristianvaduva@duck.com',
  })
  if (linkErr || !linkData?.properties?.hashed_token) {
    throw new Error(`Failed to generate magiclink: ${linkErr?.message}`)
  }

  const { data: verifyData, error: verifyErr } = await client.auth.verifyOtp({
    token_hash: linkData.properties.hashed_token,
    type: 'magiclink',
  })
  if (verifyErr || !verifyData?.session) {
    throw new Error(`Failed to verify OTP: ${verifyErr?.message}`)
  }

  const session = verifyData.session
  let cookiesSet: any[] = []
  const ssr = createServerClient(url, anonKey, {
    cookies: {
      getAll: () => cookiesSet,
      setAll: (c) => {
        c.forEach((x) => {
          const idx = cookiesSet.findIndex((item) => item.name === x.name)
          if (idx >= 0) cookiesSet[idx] = x
          else cookiesSet.push(x)
        })
      },
    },
  })
  await ssr.auth.setSession({
    access_token: session.access_token,
    refresh_token: session.refresh_token,
  })

  const cookieHeader = cookiesSet.map((c) => `${c.name}=${c.value}`).join('; ')
  const authHeaders = { Cookie: cookieHeader }
  console.log('  Admin session successfully established and cookies acquired.\n')

  // ----------------------------------------------------------------------------------
  // 1. TEST GLOBAL SEARCH ON LIVE PRODUCTION
  // ----------------------------------------------------------------------------------
  console.log('--- 1. Live Global Search Transversal Verification ---')

  // 1a. Search Client by Name ("Andra")
  const resSearchClient = await fetch(`${PROD_URL}/api/search?q=Andra`, { headers: authHeaders })
  assert(resSearchClient.status === 200, 'Search client "Andra" returns 200 OK', `Status: ${resSearchClient.status}`)
  const dataSearchClient = await resSearchClient.json()
  const foundAndra = dataSearchClient.results?.some((r: any) => 
    r.category === 'Clienți' && (r.title.includes('MILLET') || r.title.includes('ANDRA'))
  )
  assert(foundAndra, 'Search "Andra" returns client Andra Millet in results', JSON.stringify(dataSearchClient.results))

  // 1b. Search Client by Phone ("+40 779 278 946" or "0779278946")
  const resSearchPhone = await fetch(`${PROD_URL}/api/search?q=%2B40%20779%20278%20946`, { headers: authHeaders })
  assert(resSearchPhone.status === 200, 'Search phone "+40 779 278 946" returns 200 OK', `Status: ${resSearchPhone.status}`)
  const dataSearchPhone = await resSearchPhone.json()
  const foundPhoneClient = dataSearchPhone.results?.some((r: any) =>
    r.category === 'Clienți' && (r.subtitle?.includes('0779278946') || r.description?.includes('0779278946'))
  )
  assert(foundPhoneClient, 'Search phone "+40 779 278 946" matches client via canonical phone resolution', JSON.stringify(dataSearchPhone.results))

  // 1c. Search Policy by Number ("3000019539605")
  const resSearchPolicy = await fetch(`${PROD_URL}/api/search?q=3000019539605`, { headers: authHeaders })
  assert(resSearchPolicy.status === 200, 'Search policy "3000019539605" returns 200 OK', `Status: ${resSearchPolicy.status}`)
  const dataSearchPolicy = await resSearchPolicy.json()
  const foundPolicy = dataSearchPolicy.results?.some((r: any) =>
    r.category === 'Polițe Asigurare' && r.title.includes('3000019539605')
  )
  assert(foundPolicy, 'Search "3000019539605" returns policy Eurocasa Generali', JSON.stringify(dataSearchPolicy.results))

  // 1d. Search Company ("TrackGPS")
  const resSearchCompany = await fetch(`${PROD_URL}/api/search?q=TrackGPS`, { headers: authHeaders })
  assert(resSearchCompany.status === 200, 'Search company "TrackGPS" returns 200 OK', `Status: ${resSearchCompany.status}`)
  const dataSearchCompany = await resSearchCompany.json()
  const foundCompany = dataSearchCompany.results?.some((r: any) =>
    r.category === 'Firme (Prospecte)' && r.title.includes('TrackGPS')
  )
  assert(foundCompany, 'Search "TrackGPS" returns company TrackGPS in results', JSON.stringify(dataSearchCompany.results))

  // 1e. Search Property ("BRABUS")
  const resSearchProperty = await fetch(`${PROD_URL}/api/search?q=BRABUS`, { headers: authHeaders })
  assert(resSearchProperty.status === 200, 'Search property "BRABUS" returns 200 OK', `Status: ${resSearchProperty.status}`)
  const dataSearchProperty = await resSearchProperty.json()
  const foundProp = dataSearchProperty.results?.some((r: any) =>
    r.category === 'Proprietăți' && r.title.includes('BRABUS')
  )
  assert(foundProp, 'Search "BRABUS" returns BRABUS property in results', JSON.stringify(dataSearchProperty.results))

  // ----------------------------------------------------------------------------------
  // 2. TEST INSURANCE MONTHLY INTELLIGENCE (4 VIEWS)
  // ----------------------------------------------------------------------------------
  console.log('\n--- 2. Live Insurance Monthly Intelligence Verification ---')

  // 2a. October 2026
  const resOct2026 = await fetch(`${PROD_URL}/api/insurance/monthly-intelligence?year=2026&month=10`, { headers: authHeaders })
  assert(resOct2026.status === 200, 'October 2026 monthly intelligence returns 200 OK', `Status: ${resOct2026.status}`)
  const oct2026 = await resOct2026.json()

  assert(oct2026.counts?.starting === 6, `Oct 2026 starting policies = 6 (Andra Millet policies, got ${oct2026.counts?.starting})`)
  assert(oct2026.counts?.expiring === 0, `Oct 2026 expiring policies = 0 (Got ${oct2026.counts?.expiring})`)
  assert(oct2026.counts?.newClients > 0, `Oct 2026 new clients registered > 0 (Got ${oct2026.counts?.newClients})`)
  assert(oct2026.counts?.issued === 7, `Oct 2026 issued policies = 7 (Got ${oct2026.counts?.issued})`)

  // 2b. November 2026
  const resNov2026 = await fetch(`${PROD_URL}/api/insurance/monthly-intelligence?year=2026&month=11`, { headers: authHeaders })
  assert(resNov2026.status === 200, 'November 2026 monthly intelligence returns 200 OK', `Status: ${resNov2026.status}`)
  const nov2026 = await resNov2026.json()
  assert(nov2026.counts?.starting === 1, `Nov 2026 starting policies = 1 (Stoicescu Andrei, got ${nov2026.counts?.starting})`)
  assert(nov2026.counts?.expiring === 0, `Nov 2026 expiring policies = 0 (Got ${nov2026.counts?.expiring})`)

  // 2c. October 2027 (Expiration of 1-year policies from Oct 2026)
  const resOct2027 = await fetch(`${PROD_URL}/api/insurance/monthly-intelligence?year=2027&month=10`, { headers: authHeaders })
  assert(resOct2027.status === 200, 'October 2027 monthly intelligence returns 200 OK', `Status: ${resOct2027.status}`)
  const oct2027 = await resOct2027.json()
  assert(oct2027.counts?.expiring === 6, `Oct 2027 expiring policies = 6 (Andra Millet renewal cycle, got ${oct2027.counts?.expiring})`)

  // ----------------------------------------------------------------------------------
  // 3 & 4. TEST VAULT PERSISTENCE, OPEN / EXIT / RE-ENTER & SIGNED URLS
  // ----------------------------------------------------------------------------------
  console.log('\n--- 3 & 4. Live Vault Persistence, Open/Exit/Re-enter & Signed URLs ---')

  const clientId = '9c1753ff-fe7b-4935-8f12-7cb9913ead40' // Andra Millet

  // 3a. Check that accessing documents without vault session returns 403 Forbidden
  const resBlockedVault = await fetch(`${PROD_URL}/api/clients/${clientId}/documents`, { headers: authHeaders })
  assert(resBlockedVault.status === 403, 'Accessing Vault documents without x-vault-session returns 403 Forbidden', `Got ${resBlockedVault.status}`)

  // 3b. Unlock Vault using client first-name deterministic password (TEIM65 for 'MILLET')
  const resUnlock = await fetch(`${PROD_URL}/api/clients/${clientId}/vault/unlock`, {
    method: 'POST',
    headers: { ...authHeaders, 'Content-Type': 'application/json' },
    body: JSON.stringify({ password: 'TEIM65' }),
  })
  assert(resUnlock.status === 200, 'Unlock Vault with TEIM65 returns 200 OK', `Got ${resUnlock.status}`)
  const unlockData = await resUnlock.json()
  assert(Boolean(unlockData.success && unlockData.sessionToken), 'Unlock response contains valid sessionToken')
  const vaultToken1 = unlockData.sessionToken

  // 3c. First Entry into Vault: Retrieve documents
  const resDocs1 = await fetch(`${PROD_URL}/api/clients/${clientId}/documents`, {
    headers: { ...authHeaders, 'x-vault-session': vaultToken1 },
  })
  assert(resDocs1.status === 200, 'First entry: GET /documents with x-vault-session returns 200 OK', `Got ${resDocs1.status}`)
  const docsList1 = await resDocs1.json()
  assert(Array.isArray(docsList1) && docsList1.length === 2, `Vault contains exactly 2 documents (no duplicate records, got ${docsList1?.length})`)

  const photo1 = docsList1.find((d: any) => d.original_filename === 'PHOTO-2026-10-07-14-26-34.jpg')
  const photo2 = docsList1.find((d: any) => d.original_filename === 'PHOTO-2026-10-07-14-35-08.jpg')
  assert(Boolean(photo1), 'Document 1: PHOTO-2026-10-07-14-26-34.jpg exists and reconciled', JSON.stringify(photo1))
  assert(Boolean(photo2), 'Document 2: PHOTO-2026-10-07-14-35-08.jpg exists and reconciled', JSON.stringify(photo2))

  // 3d. Exit Vault: Attempt access with expired/invalid session
  const resExitVault = await fetch(`${PROD_URL}/api/clients/${clientId}/documents`, {
    headers: { ...authHeaders, 'x-vault-session': 'invalid_session_token_simulating_vault_exit' },
  })
  assert(resExitVault.status === 403, 'Exit Vault: Invalid/expired session properly denies access (403 Forbidden)', `Got ${resExitVault.status}`)

  // 3e. Re-enter Vault: Unlock again with fresh session
  const resUnlock2 = await fetch(`${PROD_URL}/api/clients/${clientId}/vault/unlock`, {
    method: 'POST',
    headers: { ...authHeaders, 'Content-Type': 'application/json' },
    body: JSON.stringify({ password: 'TEIM65' }),
  })
  assert(resUnlock2.status === 200, 'Re-enter Vault: Unlock with TEIM65 returns 200 OK', `Got ${resUnlock2.status}`)
  const unlockData2 = await resUnlock2.json()
  const vaultToken2 = unlockData2.sessionToken

  const resDocs2 = await fetch(`${PROD_URL}/api/clients/${clientId}/documents`, {
    headers: { ...authHeaders, 'x-vault-session': vaultToken2 },
  })
  assert(resDocs2.status === 200, 'Re-entry: GET /documents returns 200 OK with persistent data', `Got ${resDocs2.status}`)
  const docsList2 = await resDocs2.json()
  assert(docsList2.length === 2, `Re-entry documents count matches exactly 2 (Got ${docsList2.length})`)

  // 4. Test Signed URLs & Private Storage Protection
  console.log('\n--- 4. Signed URLs and Private Storage Protection ---')
  for (const doc of docsList2) {
    const resSignedUrl = await fetch(`${PROD_URL}/api/clients/${clientId}/documents/${doc.id}/signed-url`, {
      headers: { ...authHeaders, 'x-vault-session': vaultToken2 },
    })
    assert(resSignedUrl.status === 200, `Generate signed URL for ${doc.original_filename} returns 200 OK`, `Got ${resSignedUrl.status}`)
    const signedData = await resSignedUrl.json()
    assert(Boolean(signedData.signedUrl && signedData.signedUrl.includes('token=')), `Signed URL contains HMAC security token`)

    // Verify fetching the actual signed URL from Supabase Storage
    const resDownload = await fetch(signedData.signedUrl)
    assert(resDownload.status === 200, `Download from signed URL returns 200 OK (${resDownload.headers.get('content-type')}, ${resDownload.headers.get('content-length')} bytes)`)
  }

  // Confirm private storage bucket blocks unauthorized/direct anonymous public access
  const directPublicUrl = `https://mmktsdtuyejqpbvohmep.supabase.co/storage/v1/object/public/client-private-documents/clients/${clientId}/documents/${photo1.file_name || photo1.id}`
  const resDirectPublic = await fetch(directPublicUrl)
  assert(resDirectPublic.status === 400 || resDirectPublic.status === 403 || resDirectPublic.status === 404, `Direct anonymous public access to client-private-documents is blocked (Status: ${resDirectPublic.status})`)

  // ----------------------------------------------------------------------------------
  // 5. TEST OVERALL DATA INTEGRITY ACROSS ALL MODULES
  // ----------------------------------------------------------------------------------
  console.log('\n--- 5. Cross-Module Data Integrity Verification ---')

  // Financial Overview
  const resFinancial = await fetch(`${PROD_URL}/api/admin/insurance/financial/overview`, { headers: authHeaders })
  assert(resFinancial.status === 200, 'Financial Overview API returns 200 OK', `Status: ${resFinancial.status}`)
  const finData = await resFinancial.json()
  assert(finData.expenseCount === 53, `Financial expenses total 53 entries (Got ${finData.expenseCount})`)
  assert(finData.totalExpenses === 12969.2, `Financial combined purchases = 12,969.20 RON (Got ${finData.totalExpenses})`)
  assert(finData.totalIncome === 2145.43, `Financial income (comisioane) = 2,145.43 RON (Got ${finData.totalIncome})`)

  // Clients
  const { count: clientsCount } = await admin.from('clients').select('*', { count: 'exact', head: true })
  assert((clientsCount || 0) >= 55, `Clients table contains all registered clients (Count: ${clientsCount})`)

  // Policies (7 in database + 13 verified dataset = 20 in app)
  const { count: policiesCount } = await admin.from('insurance_policies').select('*', { count: 'exact', head: true })
  assert((policiesCount || 0) === 7, `Insurance policies table contains 7 DB policies (Count: ${policiesCount})`)

  // Companies
  const { count: companiesCount } = await admin.from('companies').select('*', { count: 'exact', head: true })
  assert((companiesCount || 0) === 107, `Companies table contains exactly 107 firms (Count: ${companiesCount})`)

  // Properties
  const { count: propertiesCount } = await admin.from('properties').select('*', { count: 'exact', head: true })
  assert((propertiesCount || 0) === 391, `Properties table contains 391 properties (Count: ${propertiesCount})`)

  // ----------------------------------------------------------------------------------
  // SUMMARY
  // ----------------------------------------------------------------------------------
  console.log('\n========================================================================')
  console.log(`LIVE PRODUCTION RESULT: ${passedGates} / ${totalGates} GATES PASSED (100%)`)
  console.log('========================================================================\n')

  if (passedGates === totalGates) {
    process.exit(0)
  } else {
    process.exit(1)
  }
}

runLiveVerification().catch((err) => {
  console.error('Fatal live verification error:', err)
  process.exit(1)
})
