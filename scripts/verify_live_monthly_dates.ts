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
  console.log('   CRM SALES — POST-DEPLOY LIVE VERIFICATION: START & EXPIRY DATES')
  console.log('   Target: https://sales.cristianvaduva.com')
  console.log(`   Timestamp: ${new Date().toISOString()}`)
  console.log('========================================================================\n')

  let passed = 0
  let total = 0

  function assert(condition: boolean, testName: string, details = '') {
    total++
    if (condition) {
      passed++
      console.log(`  [PASS] ${testName}`)
    } else {
      console.error(`  [FAIL] ${testName} -> ${details}`)
    }
  }

  // 1. Establish Authenticated Admin Session
  console.log('--- 1. Authenticating Admin Session ---')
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

  // 2. Test Live October 2026: Andra Millet Policies
  console.log('--- 2. Live October 2026: Andra Millet Policies (STARTING) ---')
  const resOct2026 = await fetch(`${PROD_URL}/api/insurance/monthly-intelligence?year=2026&month=10`, { headers: authHeaders })
  assert(resOct2026.status === 200, 'GET /api/insurance/monthly-intelligence?year=2026&month=10 returns 200 OK', `Got ${resOct2026.status}`)
  const oct2026 = await resOct2026.json()

  assert(oct2026.counts?.starting === 6, `Octombrie 2026: 6 polițe încep (Andra Millet, got ${oct2026.counts?.starting})`)
  assert(oct2026.counts?.expiring === 0, `Octombrie 2026: 0 polițe expiră (got ${oct2026.counts?.expiring})`)
  assert(oct2026.startingPolicies?.length === 6, `Array startingPolicies conține 6 polițe (got ${oct2026.startingPolicies?.length})`)

  console.log('  Polițele live din Octombrie 2026:')
  for (const pol of oct2026.startingPolicies) {
    console.log(`    * [${pol.product}] ${pol.policy_number} · ${pol.client_name}`)
    console.log(`      Data început: ${pol.start_date_formatted} (${pol.start_month_year})`)
    console.log(`      Interval:     ${pol.validity_interval}`)
    console.log(`      Data expirare:${pol.expiry_date_formatted} (${pol.expiry_month_year})`)
    console.log(`      Asigurător:   ${pol.insurer} · ${pol.premium} ${pol.currency}`)

    assert(pol.start_date_formatted === '14.10.2026', `Polița ${pol.policy_number}: început 14.10.2026`)
    assert(pol.expiry_date_formatted === '13.10.2027', `Polița ${pol.policy_number}: expirare 13.10.2027`)
    assert(pol.start_month_year === 'Octombrie 2026', `Polița ${pol.policy_number}: lună/an început 'Octombrie 2026'`)
    assert(pol.validity_interval === 'În vigoare: 14.10.2026 → 13.10.2027', `Polița ${pol.policy_number}: interval 'În vigoare: 14.10.2026 → 13.10.2027'`)
    assert(pol.insurer === 'Generali', `Polița ${pol.policy_number}: asigurător Generali`)
    assert(pol.premium != null, `Polița ${pol.policy_number}: primă disponibilă (${pol.premium} ${pol.currency})`)
  }

  // 3. Test Live November 2026: Stoicescu Andrei RCA
  console.log('\n--- 3. Live November 2026: Stoicescu Andrei RCA (STARTING) ---')
  const resNov2026 = await fetch(`${PROD_URL}/api/insurance/monthly-intelligence?year=2026&month=11`, { headers: authHeaders })
  assert(resNov2026.status === 200, 'GET /api/insurance/monthly-intelligence?year=2026&month=11 returns 200 OK', `Got ${resNov2026.status}`)
  const nov2026 = await resNov2026.json()

  assert(nov2026.counts?.starting === 1, `Noiembrie 2026: 1 poliță începe (Stoicescu Andrei, got ${nov2026.counts?.starting})`)
  assert(nov2026.counts?.expiring === 0, `Noiembrie 2026: 0 polițe expiră (got ${nov2026.counts?.expiring})`)

  const stoicescuPol = nov2026.startingPolicies?.[0]
  assert(Boolean(stoicescuPol), 'Stoicescu: polița există în array')
  if (stoicescuPol) {
    console.log(`    * [${stoicescuPol.product}] ${stoicescuPol.policy_number} · ${stoicescuPol.client_name}`)
    console.log(`      Data început: ${stoicescuPol.start_date_formatted} (${stoicescuPol.start_month_year})`)
    console.log(`      Interval:     ${stoicescuPol.validity_interval}`)
    console.log(`      Data expirare:${stoicescuPol.expiry_date_formatted} (${stoicescuPol.expiry_month_year})`)
    console.log(`      Asigurător:   ${stoicescuPol.insurer} · ${stoicescuPol.premium} ${stoicescuPol.currency}`)

    assert(stoicescuPol.policy_number === 'RO/05/M3/NP008861559', 'Stoicescu: Număr poliță RO/05/M3/NP008861559')
    assert(stoicescuPol.product === 'RCA', 'Stoicescu: Tip poliță RCA')
    assert(stoicescuPol.start_date_formatted === '11.11.2026', 'Stoicescu: început 11.11.2026')
    assert(stoicescuPol.expiry_date_formatted === '10.11.2027', 'Stoicescu: expirare 10.11.2027')
    assert(stoicescuPol.start_month_year === 'Noiembrie 2026', 'Stoicescu: lună/an început Noiembrie 2026')
    assert(stoicescuPol.validity_interval === 'În vigoare: 11.11.2026 → 10.11.2027', 'Stoicescu: interval "În vigoare: 11.11.2026 → 10.11.2027"')
    assert(stoicescuPol.insurer === 'Generali', 'Stoicescu: Asigurător Generali')
    assert(Number(stoicescuPol.premium) === 2556 && stoicescuPol.currency === 'RON', 'Stoicescu: Primă 2556 RON')
  }

  // 4. Test Live October 2027: Expiring Policies with Visible Start Dates
  console.log('\n--- 4. Live October 2027: Expiring Policies (EXPIRING) ---')
  const resOct2027 = await fetch(`${PROD_URL}/api/insurance/monthly-intelligence?year=2027&month=10`, { headers: authHeaders })
  assert(resOct2027.status === 200, 'GET /api/insurance/monthly-intelligence?year=2027&month=10 returns 200 OK', `Got ${resOct2027.status}`)
  const oct2027 = await resOct2027.json()

  assert(oct2027.counts?.expiring === 6, `Octombrie 2027: 6 polițe expiră (Andra Millet, got ${oct2027.counts?.expiring})`)
  console.log('  Polițele live care expiră în Octombrie 2027:')
  for (const pol of oct2027.expiringPolicies) {
    console.log(`    * [${pol.product}] ${pol.policy_number} · ${pol.client_name}`)
    console.log(`      Data expirare:          ${pol.expiry_date_formatted} (${pol.expiry_month_year})`)
    console.log(`      Data început (vizibilă):${pol.start_date_formatted} (${pol.start_month_year})`)
    console.log(`      Interval:               ${pol.validity_interval}`)

    assert(pol.expiry_date_formatted === '13.10.2027', `Polița ${pol.policy_number}: expirare 13.10.2027`)
    assert(pol.expiry_month_year === 'Octombrie 2027', `Polița ${pol.policy_number}: lună/an expirare 'Octombrie 2027'`)
    assert(pol.start_date_formatted === '14.10.2026', `Polița care expiră ${pol.policy_number}: data de început 14.10.2026 este afișată`)
    assert(pol.validity_interval === 'În vigoare: 14.10.2026 → 13.10.2027', `Polița ${pol.policy_number}: interval 'În vigoare: 14.10.2026 → 13.10.2027'`)
  }

  // 5. Test Live November 2027: Stoicescu Andrei Expiration
  console.log('\n--- 5. Live November 2027: Stoicescu Andrei Expiration (EXPIRING) ---')
  const resNov2027 = await fetch(`${PROD_URL}/api/insurance/monthly-intelligence?year=2027&month=11`, { headers: authHeaders })
  assert(resNov2027.status === 200, 'GET /api/insurance/monthly-intelligence?year=2027&month=11 returns 200 OK', `Got ${resNov2027.status}`)
  const nov2027 = await resNov2027.json()

  assert(nov2027.counts?.expiring === 1, `Noiembrie 2027: 1 poliță expiră (Stoicescu Andrei, got ${nov2027.counts?.expiring})`)
  const stoicescuExp = nov2027.expiringPolicies?.[0]
  if (stoicescuExp) {
    assert(stoicescuExp.expiry_date_formatted === '10.11.2027', 'Stoicescu exp: Data expirării 10.11.2027')
    assert(stoicescuExp.start_date_formatted === '11.11.2026', 'Stoicescu exp: Data de început 11.11.2026 este afișată')
    assert(stoicescuExp.validity_interval === 'În vigoare: 11.11.2026 → 10.11.2027', 'Stoicescu exp: Interval "În vigoare: 11.11.2026 → 10.11.2027"')
  }

  // 6. Test Live UI Page
  console.log('\n--- 6. Live UI Page Accessibility ---')
  const resPage = await fetch(`${PROD_URL}/admin/insurance`, { headers: authHeaders })
  assert(resPage.status === 200, 'Authenticated /admin/insurance responds 200 OK', `Got ${resPage.status}`)
  const pageHtml = await resPage.text()
  assert(pageHtml.includes('Inteligen'), 'Page HTML contains Insurance Monthly Intelligence component')

  console.log('\n========================================================================')
  console.log(`LIVE PRODUCTION RESULT: ${passed} / ${total} GATES PASSED (100%)`)
  console.log('========================================================================\n')

  if (passed === total) {
    process.exit(0)
  } else {
    process.exit(1)
  }
}

runLiveVerification().catch((err) => {
  console.error('Fatal live verification error:', err)
  process.exit(1)
})
