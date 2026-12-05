// Mock global WebSocket for supabase-js in Node 20
;(global as any).WebSocket = class { constructor() {} }

import fs from 'fs'
import path from 'path'
import { createClient as createSupabaseClient } from '@supabase/supabase-js'
import { createServerClient } from '@supabase/ssr'

const envPath = path.join(process.cwd(), '.env.local')
const env = fs.readFileSync(envPath, 'utf8')
const url = env.match(/NEXT_PUBLIC_SUPABASE_URL=([^\r\n]+)/)![1].trim()
const anonKey = env.match(/NEXT_PUBLIC_SUPABASE_ANON_KEY=([^\r\n]+)/)![1].trim()
const serviceKey = (env.match(/SUPABASE_SERVICE_ROLE_KEY=([^\r\n]+)/) || env.match(/NEXT_PUBLIC_SUPABASE_ANON_KEY=([^\r\n]+)/))![1].trim()

const admin = createSupabaseClient(url, serviceKey, { auth: { persistSession: false } })

const PROD_URL = 'https://sales.cristianvaduva.com'
const ANDRA_MILLET_ID = '9c1753ff-fe7b-4935-8f12-7cb9913ead40'
const VAULT_PASS = 'TEIM65'

function assert(condition: boolean, msg: string, detail?: any) {
  if (!condition) {
    console.error(`❌ ASSERTION FAILED: ${msg}`)
    if (detail) console.error('Details:', detail)
    throw new Error(`Assertion failed: ${msg}`)
  }
  console.log(`  ✓ ${msg}`)
}

async function runLiveVerification() {
  console.log('======================================================================')
  console.log('CRM SALES — LIVE PRODUCTION VERIFICATION AFTER DEPLOY')
  console.log(`Production Target: ${PROD_URL}`)
  console.log('======================================================================\n')
  // 1. Verify production site responds
  console.log('--- 1. Checking Live Production Endpoint ---')
  const prodHome = await fetch(PROD_URL, { redirect: 'manual' })
  assert(prodHome.status === 200 || prodHome.status === 307 || prodHome.status === 308, `Production home returns valid HTTP status: ${prodHome.status}`)

  // 2. Unauthenticated protection
  console.log('\n--- 2. Checking Security & Route Protection on Production ---')
  const unauthVault = await fetch(`${PROD_URL}/api/clients/${ANDRA_MILLET_ID}/documents`, { redirect: 'manual' })
  assert(unauthVault.status === 401, `Unauthenticated request to /api/clients/[id]/documents is rejected with 401 (got ${unauthVault.status})`)

  // 3. Establish Admin Session
  console.log('\n--- 3. Establishing Authenticated Admin Session ---')
  const { data: linkData, error: linkErr } = await admin.auth.admin.generateLink({
    type: 'magiclink',
    email: 'cristianvaduva@duck.com',
  })
  if (linkErr || !linkData?.properties?.hashed_token) {
    throw new Error(`Failed to generate magiclink: ${linkErr?.message}`)
  }

  const client = createSupabaseClient(url, anonKey)
  const { data: verifyData, error: verifyErr } = await client.auth.verifyOtp({
    token_hash: linkData.properties.hashed_token,
    type: 'magiclink',
  })
  if (verifyErr || !verifyData?.session) {
    throw new Error(`Failed to verify OTP: ${verifyErr?.message}`)
  }

  const session = verifyData.session
  let cookiesSet: { name: string; value: string }[] = []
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
  const authHeaders = {
    Cookie: cookieHeader,
    Authorization: `Bearer ${session.access_token}`,
  }
  console.log('  ✓ Admin session established for cristianvaduva@duck.com')

  // 4. Live Vault Access: Without vault session token -> 403
  console.log('\n--- 4. Live Vault Layer 2 Protection on Production ---')
  const resNoVaultToken = await fetch(`${PROD_URL}/api/clients/${ANDRA_MILLET_ID}/documents`, {
    headers: authHeaders,
  })
  assert(resNoVaultToken.status === 403, `Accessing Vault without Layer 2 token returns 403 Forbidden (got ${resNoVaultToken.status})`)

  // 5. Unlock Vault on Production
  console.log('\n--- 5. Unlocking Vault via Production API ---')
  const resUnlock1 = await fetch(`${PROD_URL}/api/clients/${ANDRA_MILLET_ID}/vault/unlock`, {
    method: 'POST',
    headers: { ...authHeaders, 'Content-Type': 'application/json' },
    body: JSON.stringify({ password: VAULT_PASS }),
  })
  assert(resUnlock1.status === 200, `POST /vault/unlock returns 200 OK (got ${resUnlock1.status})`)
  const unlockBody1 = await resUnlock1.json()
  assert(unlockBody1.success && !!unlockBody1.sessionToken, 'Unlock response contains valid sessionToken')
  const vaultToken1 = unlockBody1.sessionToken

  // 6. Fetch Documents (1st entry)
  console.log('\n--- 6. First Vault Entry: Retrieving Documents from Production ---')
  const resDocs1 = await fetch(`${PROD_URL}/api/clients/${ANDRA_MILLET_ID}/documents`, {
    headers: { ...authHeaders, 'x-vault-session': vaultToken1 },
  })
  assert(resDocs1.status === 200, `GET /documents returns 200 OK (got ${resDocs1.status})`)
  const docs1 = await resDocs1.json()
  assert(Array.isArray(docs1), 'Response is array of documents')
  assert(docs1.length === 2, `Production Vault returns exactly 2 documents for Andra Millet (got ${docs1.length})`)

  const doc1 = docs1.find((d: any) => d.original_filename === 'PHOTO-2026-10-07-14-26-34.jpg')
  const doc2 = docs1.find((d: any) => d.original_filename === 'PHOTO-2026-10-07-14-35-08.jpg')
  assert(!!doc1, 'Original document 1 found: PHOTO-2026-10-07-14-26-34.jpg')
  assert(!!doc2, 'Original document 2 found: PHOTO-2026-10-07-14-35-08.jpg')

  // Check DB count directly
  const { count: dbCount1 } = await admin
    .from('documents')
    .select('*', { count: 'exact', head: true })
    .eq('client_id', ANDRA_MILLET_ID)
  assert(dbCount1 === 2, `Database public.documents count remains strictly 2 (got ${dbCount1})`)

  // 7. Simulate Exit and Re-entry (5 repeated cycles)
  console.log('\n--- 7. Exit and Re-entry Cycles on Production (5 cycles) ---')
  for (let c = 1; c <= 5; c++) {
    // Lock vault
    await fetch(`${PROD_URL}/api/clients/${ANDRA_MILLET_ID}/vault/lock`, {
      method: 'POST',
      headers: authHeaders,
    })

    // Re-unlock
    const resRelock = await fetch(`${PROD_URL}/api/clients/${ANDRA_MILLET_ID}/vault/unlock`, {
      method: 'POST',
      headers: { ...authHeaders, 'Content-Type': 'application/json' },
      body: JSON.stringify({ password: VAULT_PASS }),
    })
    const relockBody = await resRelock.json()
    const cycleToken = relockBody.sessionToken

    // Fetch documents
    const cycleRes = await fetch(`${PROD_URL}/api/clients/${ANDRA_MILLET_ID}/documents`, {
      headers: { ...authHeaders, 'x-vault-session': cycleToken },
    })
    const cycleDocs = await cycleRes.json()
    assert(cycleDocs.length === 2, `Cycle ${c}: Production Vault consistently returns 2 documents`)

    const { count: cycleDbCount } = await admin
      .from('documents')
      .select('*', { count: 'exact', head: true })
      .eq('client_id', ANDRA_MILLET_ID)
    assert(cycleDbCount === 2, `Cycle ${c}: DB row count remains strictly 2 without proliferation`)
  }

  // 8. Verify Signed URLs on Production
  console.log('\n--- 8. Verifying Live Signed URLs for Both Original Documents ---')
  for (const doc of docs1) {
    const resSigned = await fetch(`${PROD_URL}/api/clients/${ANDRA_MILLET_ID}/documents/${doc.id}/signed-url`, {
      headers: { ...authHeaders, 'x-vault-session': vaultToken1 },
    })
    assert(resSigned.status === 200, `Signed URL endpoint returns 200 for ${doc.original_filename}`)
    const signedData = await resSigned.json()
    assert(signedData.success && !!signedData.signedUrl, `Signed URL generated successfully for ${doc.original_filename}`)

    // Check storage download response
    const headCheck = await fetch(signedData.signedUrl, { method: 'HEAD' })
    assert(headCheck.ok, `Storage file HEAD returns ${headCheck.status} OK for ${doc.original_filename}`)
  }

  // 9. Verify Other CRM Modules Intact on Production
  console.log('\n--- 9. Verifying Other CRM Modules on Production ---')
  // Clients detail endpoint
  const resClients = await fetch(`${PROD_URL}/api/clients/${ANDRA_MILLET_ID}`, { headers: authHeaders })
  assert(resClients.status === 200, 'GET /api/clients/[id] returns 200 OK')
  const clientData = await resClients.json()
  assert(clientData.first_name === 'MILLET', `Client detail returns valid profile: ${clientData.first_name}`)

  // Insurance clients endpoint
  const resInsClients = await fetch(`${PROD_URL}/api/insurance/clients`, { headers: authHeaders })
  assert(resInsClients.status === 200, 'GET /api/insurance/clients returns 200 OK')

  // Insurance policies endpoint
  const resPolicies = await fetch(`${PROD_URL}/api/insurance/policies`, { headers: authHeaders })
  assert(resPolicies.status === 200, 'GET /api/insurance/policies returns 200 OK')

  // Monthly intelligence endpoint
  const resMonthly = await fetch(`${PROD_URL}/api/insurance/monthly-intelligence?year=2026&month=10`, { headers: authHeaders })
  assert(resMonthly.status === 200, 'GET /api/insurance/monthly-intelligence returns 200 OK')

  console.log('\n======================================================================')
  console.log('✓ ALL LIVE PRODUCTION VERIFICATIONS PASSED WITH 100% SUCCESS!')
  console.log('======================================================================\n')
}

runLiveVerification().catch((err) => {
  console.error('Fatal error during live production verification:', err)
  process.exit(1)
})
