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

async function runLiveProductionAudit() {
  console.log('======================================================================')
  console.log('CRM SALES — LIVE PRODUCTION VERIFICATION (HISTORICAL INSURANCE + VAULT)')
  console.log(`Production Target: ${PROD_URL}`)
  console.log('======================================================================\n')

  // 1. Verify production site responds
  console.log('--- 1. Checking Live Production Endpoint ---')
  const prodHome = await fetch(PROD_URL, { redirect: 'manual' })
  assert(prodHome.status === 200 || prodHome.status === 307 || prodHome.status === 308, `Production home returns HTTP ${prodHome.status}`)

  // 2. Unauthenticated protection on Monthly Intelligence endpoint
  console.log('\n--- 2. Checking Security & Route Protection on Production ---')
  const unauthRes = await fetch(`${PROD_URL}/api/insurance/monthly-intelligence?year=2026&month=10`, { redirect: 'manual' })
  assert(unauthRes.status === 401, `Unauthenticated request to /api/insurance/monthly-intelligence is rejected with 401 (got ${unauthRes.status})`)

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

  // Helper function to query Monthly Intelligence on production
  async function queryMonthlyIntelligence(year: number, month: number) {
    const res = await fetch(`${PROD_URL}/api/insurance/monthly-intelligence?year=${year}&month=${month}`, {
      headers: authHeaders,
    })
    assert(res.status === 200, `GET /api/insurance/monthly-intelligence?year=${year}&month=${month} returns 200 (got ${res.status})`)
    return await res.json()
  }

  // 4. Test Live Historical Months (Starting Policies)
  console.log('\n--- 4. Checking Live Starting Policies Across Historical Months ---')

  // Martie 2026: 2 policies (Tanasie Anica)
  console.log('\n* Testing Martie 2026 (Tanasie Anica)...')
  const mar26 = await queryMonthlyIntelligence(2026, 3)
  assert(mar26.counts.starting === 2, `Martie 2026 has exactly 2 starting policies (got ${mar26.counts.starting})`)
  assert(mar26.startingPolicies.length === 2, `Martie 2026 startingPolicies array length is 2 (got ${mar26.startingPolicies.length})`)
  const tanasiePad = mar26.startingPolicies.find((p: any) => p.product === 'PAD' || p.policy_number === '010000305881')
  const tanasieEuro = mar26.startingPolicies.find((p: any) => p.product === 'EUROCASA' || p.policy_number === '3000019230155')
  assert(!!tanasiePad, 'Tanasie Anica PAD policy found')
  assert(tanasiePad.client_name.includes('Tanasie'), `Client name is Tanasie Anica (got ${tanasiePad.client_name})`)
  assert(tanasiePad.start_date === '2026-03-26', `PAD start_date is 2026-03-26 (got ${tanasiePad.start_date})`)
  assert(tanasiePad.expiry_date === '2027-03-25', `PAD expiry_date is 2027-03-25 (got ${tanasiePad.expiry_date})`)
  assert(tanasiePad.start_date_formatted === '26.03.2026', `PAD formatted start is 26.03.2026`)
  assert(tanasiePad.start_month_year === 'Martie 2026', `PAD start_month_year is Martie 2026`)
  assert(!!tanasieEuro, 'Tanasie Anica EUROCASA policy found')
  assert(tanasieEuro.start_date === '2026-03-26', `EUROCASA start_date is 2026-03-26`)

  // Aprilie 2026: 2 policies (Petre Marin)
  console.log('\n* Testing Aprilie 2026 (Petre Marin)...')
  const apr26 = await queryMonthlyIntelligence(2026, 4)
  assert(apr26.counts.starting === 2, `Aprilie 2026 has exactly 2 starting policies (got ${apr26.counts.starting})`)
  const petrePad = apr26.startingPolicies.find((p: any) => p.product === 'PAD' || p.policy_number === '010000311754')
  const petreEuro = apr26.startingPolicies.find((p: any) => p.product === 'EUROCASA' || p.policy_number === '3000019278786')
  assert(!!petrePad, 'Petre Marin PAD found')
  assert(petrePad.client_name.includes('Petre'), `Client name is Petre Marin (got ${petrePad.client_name})`)
  assert(petrePad.start_date === '2026-04-27', `PAD start_date is 2026-04-27`)
  assert(!!petreEuro, 'Petre Marin EUROCASA found')

  // Mai 2026: 1 starting, 1 expiring (BACIU ADINA BRINDUSA)
  console.log('\n* Testing Mai 2026 (Baciu Adina Brindusa Travel)...')
  const may26 = await queryMonthlyIntelligence(2026, 5)
  assert(may26.counts.starting === 1, `Mai 2026 has exactly 1 starting policy (got ${may26.counts.starting})`)
  assert(may26.counts.expiring === 1, `Mai 2026 has exactly 1 expiring policy (got ${may26.counts.expiring})`)
  const baciu = may26.startingPolicies[0]
  assert(baciu.client_name.includes('BACIU'), `Client is Baciu Adina (got ${baciu.client_name})`)
  assert(baciu.start_date === '2026-05-06', `Travel start_date is 2026-05-06`)
  assert(baciu.expiry_date === '2026-05-15', `Travel expiry_date is 2026-05-15`)

  // Iunie 2026: 2 policies (Sebastian Popescu + Enache Mihaela)
  console.log('\n* Testing Iunie 2026 (Sebastian Popescu & Enache Mihaela)...')
  const jun26 = await queryMonthlyIntelligence(2026, 6)
  assert(jun26.counts.starting === 2, `Iunie 2026 has exactly 2 starting policies (got ${jun26.counts.starting})`)
  const popescu = jun26.startingPolicies.find((p: any) => p.client_name.includes('Popescu'))
  const enache = jun26.startingPolicies.find((p: any) => p.client_name.includes('Enache'))
  assert(!!popescu, 'Sebastian Popescu found')
  assert(popescu.start_date === '2026-06-08', `Popescu start_date is 2026-06-08`)
  assert(!!enache, 'Enache Mihaela found')
  assert(enache.start_date === '2026-06-10', `Enache start_date is 2026-06-10`)

  // August 2026: 3 policies (Streche, Marcu, Mutcu)
  console.log('\n* Testing August 2026 (Bogdan Streche, Mihai Sorin Marcu, Mutcu Laurentiu)...')
  const aug26 = await queryMonthlyIntelligence(2026, 8)
  assert(aug26.counts.starting === 3, `August 2026 has exactly 3 starting policies (got ${aug26.counts.starting})`)
  const streche = aug26.startingPolicies.find((p: any) => p.client_name.includes('STRECHE'))
  const marcu = aug26.startingPolicies.find((p: any) => p.client_name.includes('MARCU'))
  const mutcu = aug26.startingPolicies.find((p: any) => p.client_name.includes('Mutcu'))
  assert(!!streche, 'Bogdan Streche found')
  assert(streche.start_date === '2026-08-13', `Streche start is 2026-08-13`)
  assert(!!marcu, 'Mihai Sorin Marcu found')
  assert(marcu.start_date === '2026-08-20', `Marcu start is 2026-08-20`)
  assert(!!mutcu, 'Mutcu Laurentiu found')
  assert(mutcu.start_date === '2026-08-28', `Mutcu start is 2026-08-28`)

  // Septembrie 2026: 1 policy (Alexandru-Nicolae Chirca)
  console.log('\n* Testing Septembrie 2026 (Alexandru-Nicolae Chirca)...')
  const sep26 = await queryMonthlyIntelligence(2026, 9)
  assert(sep26.counts.starting === 1, `Septembrie 2026 has exactly 1 starting policy (got ${sep26.counts.starting})`)
  const chirca = sep26.startingPolicies[0]
  assert(chirca.client_name.includes('CHIRCA'), `Client is Chirca (got ${chirca.client_name})`)
  assert(chirca.start_date === '2026-09-29', `Chirca start_date is 2026-09-29`)

  // Octombrie 2026: 7 policies (6 Andra Millet + 1 Dumitrascu)
  console.log('\n* Testing Octombrie 2026 (6 Andra Millet + 1 Dumitrascu)...')
  const oct26 = await queryMonthlyIntelligence(2026, 10)
  assert(oct26.counts.starting === 7, `Octombrie 2026 has exactly 7 starting policies (got ${oct26.counts.starting})`)
  const andraPolicies = oct26.startingPolicies.filter((p: any) => p.client_name.toUpperCase().includes('MILLET'))
  const dumitrascu = oct26.startingPolicies.find((p: any) => p.client_name.toUpperCase().includes('DUMITRASCU'))
  assert(andraPolicies.length === 6, `Andra Millet has exactly 6 policies in Octombrie 2026 (got ${andraPolicies.length})`)
  assert(!!dumitrascu, 'Robert Dumitrascu found')
  assert(dumitrascu.start_date === '2026-10-09', `Dumitrascu start is 2026-10-09`)
  andraPolicies.forEach((p: any) => {
    assert(p.start_date === '2026-10-14', `Andra policy ${p.policy_number} starts on 2026-10-14`)
    assert(p.expiry_date === '2027-10-13', `Andra policy ${p.policy_number} expires on 2027-10-13`)
  })

  // Noiembrie 2026: 1 policy (Stoicescu Andrei)
  console.log('\n* Testing Noiembrie 2026 (Stoicescu Andrei)...')
  const nov26 = await queryMonthlyIntelligence(2026, 11)
  assert(nov26.counts.starting === 1, `Noiembrie 2026 has exactly 1 starting policy (got ${nov26.counts.starting})`)
  const stoicescu = nov26.startingPolicies[0]
  assert(stoicescu.client_name.includes('Stoicescu'), `Client is Stoicescu Andrei (got ${stoicescu.client_name})`)
  assert(stoicescu.policy_number === 'RO/05/M3/NP008861559', `Policy number is RO/05/M3/NP008861559`)
  assert(stoicescu.start_date === '2026-11-11', `Stoicescu start is 2026-11-11`)
  assert(stoicescu.expiry_date === '2027-11-10', `Stoicescu expiry is 2027-11-10`)

  // Aprilie 2025: 1 policy (Ungureanu Ionut)
  console.log('\n* Testing Aprilie 2025 (Ungureanu Ionut)...')
  const apr25 = await queryMonthlyIntelligence(2025, 4)
  assert(apr25.counts.starting === 1, `Aprilie 2025 has exactly 1 starting policy (got ${apr25.counts.starting})`)
  const ungureanu = apr25.startingPolicies[0]
  assert(ungureanu.client_name.includes('Ungureanu') || ungureanu.client_name.includes('Angheloiu'), `Client is Ungureanu`)
  assert(ungureanu.start_date === '2025-04-07', `Ungureanu start is 2025-04-07`)
  assert(ungureanu.expiry_date === '2027-04-06', `Ungureanu expiry is 2027-04-06`)

  // 5. Check Expirations Tab Across Months
  console.log('\n--- 5. Checking Live Expirations Tab Across Months ---')
  // Martie 2027: 2 expiring (Tanasie Anica)
  const expMar27 = await queryMonthlyIntelligence(2027, 3)
  assert(expMar27.counts.expiring === 2, `Martie 2027 has 2 expiring policies (got ${expMar27.counts.expiring})`)

  // Aprilie 2027: 3 expiring (Petre Marin 2 + Ungureanu 1)
  const expApr27 = await queryMonthlyIntelligence(2027, 4)
  assert(expApr27.counts.expiring === 3, `Aprilie 2027 has 3 expiring policies (got ${expApr27.counts.expiring})`)

  // Iunie 2027: 2 expiring (Popescu + Enache)
  const expJun27 = await queryMonthlyIntelligence(2027, 6)
  assert(expJun27.counts.expiring === 2, `Iunie 2027 has 2 expiring policies (got ${expJun27.counts.expiring})`)

  // August 2027: 3 expiring (Streche, Marcu, Mutcu)
  const expAug27 = await queryMonthlyIntelligence(2027, 8)
  assert(expAug27.counts.expiring === 3, `August 2027 has 3 expiring policies (got ${expAug27.counts.expiring})`)

  // Septembrie 2027: 1 expiring (Chirca)
  const expSep27 = await queryMonthlyIntelligence(2027, 9)
  assert(expSep27.counts.expiring === 1, `Septembrie 2027 has 1 expiring policy (got ${expSep27.counts.expiring})`)

  // Octombrie 2027: 7 expiring (6 Andra Millet + 1 Dumitrascu)
  const expOct27 = await queryMonthlyIntelligence(2027, 10)
  assert(expOct27.counts.expiring === 7, `Octombrie 2027 has 7 expiring policies (got ${expOct27.counts.expiring})`)

  // Noiembrie 2027: 1 expiring (Stoicescu Andrei)
  const expNov27 = await queryMonthlyIntelligence(2027, 11)
  assert(expNov27.counts.expiring === 1, `Noiembrie 2027 has 1 expiring policy (got ${expNov27.counts.expiring})`)

  // 6. Confirm Vault Persistence and Multi-Upload Integrity
  console.log('\n--- 6. Confirming Vault Health & Zero Duplicate Integrity on Production ---')
  const resUnlock = await fetch(`${PROD_URL}/api/clients/${ANDRA_MILLET_ID}/vault/unlock`, {
    method: 'POST',
    headers: { ...authHeaders, 'Content-Type': 'application/json' },
    body: JSON.stringify({ password: VAULT_PASS }),
  })
  assert(resUnlock.status === 200, 'Vault unlocks with 200 OK')
  const unlockBody = await resUnlock.json()
  const vaultToken = unlockBody.sessionToken
  assert(!!vaultToken, 'Vault session token received')

  const resDocs = await fetch(`${PROD_URL}/api/clients/${ANDRA_MILLET_ID}/documents`, {
    headers: { ...authHeaders, 'x-vault-session': vaultToken },
  })
  assert(resDocs.status === 200, 'GET /documents returns 200 OK')
  const liveDocs = await resDocs.json()
  assert(Array.isArray(liveDocs), 'Documents response is array')
  const initialCount = liveDocs.length
  console.log(`  ✓ Initial Vault document count for Andra Millet: ${initialCount}`)

  // Verify Exit & Re-entry stability: test that documents DO NOT multiply when exiting and re-entering
  console.log('  * Testing Exit & Re-entry cycles (5 cycles) for zero multiplication...')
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
    assert(
      cycleDocs.length === initialCount,
      `Cycle ${c}: Document count remains strictly ${initialCount} without any multiplication (got ${cycleDocs.length})`
    )
  }

  // Check DB count directly
  const { count: dbDocCount } = await admin
    .from('documents')
    .select('*', { count: 'exact', head: true })
    .eq('client_id', ANDRA_MILLET_ID)
  assert(dbDocCount === initialCount, `DB public.documents count remains strictly constant at ${initialCount} (got ${dbDocCount})`)

  // Check signed URL for first document
  if (liveDocs.length > 0) {
    const resSigned = await fetch(`${PROD_URL}/api/clients/${ANDRA_MILLET_ID}/documents/${liveDocs[0].id}/signed-url`, {
      headers: { ...authHeaders, 'x-vault-session': vaultToken },
    })
    assert(resSigned.status === 200, 'Signed URL endpoint returns 200 OK')
    const signedData = await resSigned.json()
    assert(signedData.success && !!signedData.signedUrl, 'Signed URL successfully generated')
    const checkHead = await fetch(signedData.signedUrl, { method: 'HEAD' })
    assert(checkHead.ok, `Signed URL file download returns HTTP ${checkHead.status} OK`)
  }

  console.log('\n======================================================================')
  console.log('ALL LIVE PRODUCTION CHECKS COMPLETED SUCCESSFULLY WITH 100% PASS RATE!')
  console.log('======================================================================')
}

runLiveProductionAudit().catch((err) => {
  console.error('\n❌ LIVE AUDIT ERROR:', err)
  process.exit(1)
})
