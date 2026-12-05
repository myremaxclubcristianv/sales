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

function assert(condition: boolean, msg: string, detail?: any) {
  if (!condition) {
    console.error(`❌ ASSERTION FAILED: ${msg}`)
    if (detail) console.error('Details:', detail)
    throw new Error(`Assertion failed: ${msg}`)
  }
  console.log(`  ✓ ${msg}`)
}

async function runLiveAudit() {
  console.log('======================================================================')
  console.log('CRM SALES — LIVE PRODUCTION END-TO-END VERIFICATION')
  console.log(`Target: ${PROD_URL}`)
  console.log('======================================================================\n')

  // 1. Verify live site responds
  console.log('--- 1. Live Production Deployment Status ---')
  const homeRes = await fetch(PROD_URL, { redirect: 'manual' })
  assert(homeRes.status === 200 || homeRes.status === 307 || homeRes.status === 308, `Production URL is reachable (status ${homeRes.status})`)

  // 2. Route security check (Unauthorized rejected)
  console.log('\n--- 2. Security & RLS Protection on Live Endpoints ---')
  const dummyUuid = '00000000-0000-0000-0000-000000000000'
  const unauthNotes = await fetch(`${PROD_URL}/api/clients/${dummyUuid}/notes`, { redirect: 'manual' })
  assert(unauthNotes.status === 401, `Unauthenticated GET /api/clients/:id/notes is rejected with 401 (got ${unauthNotes.status})`)

  const unauthChestertons = await fetch(`${PROD_URL}/api/requests/chestertons/${dummyUuid}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ crm_status: 'AM_VORBIT' }),
    redirect: 'manual'
  })
  assert(unauthChestertons.status === 401, `Unauthenticated PATCH /api/requests/chestertons/:id is rejected with 401 (got ${unauthChestertons.status})`)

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
    'Content-Type': 'application/json',
  }
  console.log('  ✓ Admin session successfully authenticated on production')

  // 4. Test Insurance Quick Notes Live Flow
  console.log('\n--- 4. Insurance Quick Notes Live Verification ---')
  // Create an isolated test client
  const { data: testClient, error: clientCreateErr } = await admin.from('clients').insert({
    first_name: 'TestClient',
    last_name: 'QuickNotesInsurance',
    category: 'INSURANCE',
    interest_summary: 'Asigurare CASCO test automat live',
    phone: '0700000001',
    status: 'NOT_CONTACTED'
  }).select().single()
  if (clientCreateErr) throw clientCreateErr
  assert(Boolean(testClient?.id), `Created isolated test insurance client: ${testClient.id}`)

  try {
    // 4a. Post quick note via live production API
    const noteText = 'Nota rapida test productie live: clientul doreste oferta detaliata'
    const postNoteRes = await fetch(`${PROD_URL}/api/clients/${testClient.id}/notes`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({ note: noteText })
    })
    assert(postNoteRes.status === 201, `Live API POST /api/clients/:id/notes returned 201 Created (got ${postNoteRes.status})`)
    const postNoteData = await postNoteRes.json()
    assert(postNoteData?.note?.notes === noteText, 'Returned note payload matches exact text submitted')
    assert(postNoteData?.note?.type === 'NOTE', 'Activity type is confirmed as NOTE')

    // 4b. Re-read notes via live production API (simulating popup reopen/refresh)
    const getNotesRes = await fetch(`${PROD_URL}/api/clients/${testClient.id}/notes`, {
      headers: authHeaders
    })
    assert(getNotesRes.status === 200, `Live API GET /api/clients/:id/notes returned 200 OK`)
    const getNotesData = await getNotesRes.json()
    assert(Array.isArray(getNotesData?.notes), 'Notes returned as array')
    assert(getNotesData.notes.length === 1, `Exact single note found in history for client (got ${getNotesData.notes.length})`)
    assert(getNotesData.notes[0].notes === noteText, 'Persisted note content matches on re-read')

    // 4c. Verify direct database row in activities table
    const { data: dbActivities, error: dbActErr } = await admin.from('activities')
      .select('*')
      .eq('client_id', testClient.id)
      .eq('type', 'NOTE')
    if (dbActErr) throw dbActErr
    assert(dbActivities.length === 1, 'Exactly one row persisted in activities table')
    assert(dbActivities[0].notes === noteText, 'Direct Postgres row contains exact note text')

    // 4d. Post second note and verify history order
    const secondNoteText = 'A doua nota test: clientul a confirmat oferta'
    await fetch(`${PROD_URL}/api/clients/${testClient.id}/notes`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({ note: secondNoteText })
    })
    const getNotesRes2 = await fetch(`${PROD_URL}/api/clients/${testClient.id}/notes`, {
      headers: authHeaders
    })
    const getNotesData2 = await getNotesRes2.json()
    assert(getNotesData2.notes.length === 2, `History now has 2 notes (got ${getNotesData2.notes.length})`)
    assert(getNotesData2.notes[0].notes === secondNoteText, 'Newest note is returned first in order')
  } finally {
    // Clean up test notes and test client
    await admin.from('activities').delete().eq('client_id', testClient.id)
    await admin.from('clients').delete().eq('id', testClient.id)
    console.log('  ✓ Cleaned up isolated Insurance test client and activities from production database')
  }

  // 5. Test Chestertons Persistence Live Flow
  console.log('\n--- 5. Chestertons Requests Persistence Live Verification ---')
  // 5a. Call live production endpoint to list Chestertons requests
  const listChestertonsRes = await fetch(`${PROD_URL}/api/requests/chestertons`, {
    headers: authHeaders
  })
  assert(listChestertonsRes.status === 200, `Live API GET /api/requests/chestertons returned 200 OK`)
  const listChestertonsData = await listChestertonsRes.json()
  assert(listChestertonsData?.persistence?.available === true, 'Live API reports persistence.available === true (DB tables active)')
  assert(typeof listChestertonsData?.total === 'number' && listChestertonsData.total >= 229, `Total Chestertons records in DB: ${listChestertonsData.total}`)

  // 5b. Insert isolated controlled test request
  const testReqId = 'LIVE_TEST_REQ_' + Date.now()
  const { data: insertedReq, error: insertReqErr } = await admin.from('chestertons_requests').insert({
    import_source_id: testReqId,
    cumparator: 'Chestertons Live Test Subject',
    tip_lead: 'Cumparator',
    parsed_status: 'Activa',
    crm_status: 'NESUNAT'
  }).select().single()
  if (insertReqErr) throw insertReqErr
  assert(Boolean(insertedReq?.id), `Created isolated test Chestertons request: ${testReqId}`)

  try {
    // 5c. Update status and note via live production PATCH API
    const patchRes = await fetch(`${PROD_URL}/api/requests/chestertons/${testReqId}`, {
      method: 'PATCH',
      headers: authHeaders,
      body: JSON.stringify({
        crm_status: 'AM_VORBIT',
        note: 'Notita test persistenta live Chestertons: apel telefonic reusit'
      })
    })
    assert(patchRes.status === 200, `Live API PATCH /api/requests/chestertons/:id returned 200 OK (got ${patchRes.status})`)
    const patchData = await patchRes.json()
    assert(patchData?.success === true, 'Server confirmed successful persistence')
    assert(patchData?.crm_status === 'AM_VORBIT', 'Returned payload has crm_status === AM_VORBIT')

    // 5d. Query back single request via live production GET API
    const getSingleRes = await fetch(`${PROD_URL}/api/requests/chestertons/${testReqId}`, {
      headers: authHeaders
    })
    assert(getSingleRes.status === 200, `Live API GET /api/requests/chestertons/:id returned 200 OK`)
    const getSingleData = await getSingleRes.json()
    assert(getSingleData?.crm_status === 'AM_VORBIT', 'Live API re-read verifies crm_status is persistent: AM_VORBIT')
    assert(getSingleData?.activities?.length === 1, `Live API verifies 1 activity saved for request`)
    assert(getSingleData.activities[0].note.includes('apel telefonic reusit'), 'Persisted activity note matches')

    // 5e. Verify in direct Postgres query
    const { data: dbCheckReq } = await admin.from('chestertons_requests').select('*').eq('import_source_id', testReqId).single()
    assert(dbCheckReq?.crm_status === 'AM_VORBIT', 'Direct Postgres verification: crm_status === AM_VORBIT')
    assert(Boolean(dbCheckReq?.last_contact_at), 'Direct Postgres verification: last_contact_at is updated')

    const { data: dbCheckActs } = await admin.from('chestertons_request_activities').select('*').eq('request_id', testReqId)
    assert(dbCheckActs?.length === 1, 'Direct Postgres verification: 1 activity row in chestertons_request_activities')

    // 5f. Verify isolated update didn't touch other records
    const { count: countTotal } = await admin.from('chestertons_requests').select('*', { count: 'exact', head: true })
    assert(countTotal === 230, `Total records count in DB is exactly 230 (229 real + 1 test)`)

    // 5g. Test controlled error: invalid ID returns 404
    const errRes = await fetch(`${PROD_URL}/api/requests/chestertons/NON_EXISTENT_ID_999999`, {
      method: 'PATCH',
      headers: authHeaders,
      body: JSON.stringify({ crm_status: 'AM_VORBIT' })
    })
    assert(errRes.status === 404, `Controlled error check: Non-existent ID returns 404 (got ${errRes.status})`)
  } finally {
    // Clean up test Chestertons request and activity
    await admin.from('chestertons_request_activities').delete().eq('request_id', testReqId)
    await admin.from('chestertons_requests').delete().eq('import_source_id', testReqId)
    console.log('  ✓ Cleaned up isolated Chestertons test record from production database')
  }

  // 6. Verify existing data integrity
  console.log('\n--- 6. Verifying Production Data Integrity ---')
  const { count: finalReqCount } = await admin.from('chestertons_requests').select('*', { count: 'exact', head: true })
  assert(finalReqCount === 229, `Final production chestertons_requests count is exactly 229 (unaltered, pristine)`)

  const { count: clientsCount } = await admin.from('clients').select('*', { count: 'exact', head: true })
  assert(clientsCount !== null && clientsCount > 0, `Clients table is active and populated (${clientsCount} records)`)

  const { count: policiesCount } = await admin.from('insurance_policies').select('*', { count: 'exact', head: true })
  assert(policiesCount !== null && policiesCount > 0, `Insurance policies table is active and populated (${policiesCount} records)`)

  console.log('\n======================================================================')
  console.log('🎉 ALL LIVE PRODUCTION END-TO-END VERIFICATION CHECKS PASSED!')
  console.log('======================================================================')
}

runLiveAudit().catch((err) => {
  console.error('\n❌ LIVE AUDIT ERROR:', err)
  process.exit(1)
})
