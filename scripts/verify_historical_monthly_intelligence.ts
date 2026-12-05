/**
 * SALES CRM — Comprehensive Historical Insurance Monthly Intelligence Verification
 * Validates:
 * 1. Read-only audit across all sources: DB (7 rows), Isolated (20 rows), Total Canonical (20 rows)
 * 2. Monthly intelligence route returns real historical policies for ANY selected past month
 * 3. Exact monthly distribution by start date and expiry date
 * 4. Romanian date formatting: DD.MM.YYYY, Romanian month-year string, validity interval
 * 5. Preservation of Andra Millet (6 policies in Oct 2026) & Stoicescu Andrei (1 policy in Nov 2026)
 * 6. Detailed comparison for at least 3 historical months (e.g. Martie 2026, Aprilie 2026, August 2026, Septembrie 2026)
 */

import { GET } from '../src/app/api/insurance/monthly-intelligence/route'
import { NextRequest } from 'next/server'
import { createAdminClient } from '../src/lib/supabase/admin'
import { getAllInsurancePolicies } from '../src/lib/db/insurance-isolated'
import { getInsurancePolicies } from '../src/lib/db/insurance'

// Set test admin bypass for route testing
process.env.CRM_TEST_ADMIN_BYPASS = 'true'


async function simulateMonthlyRequest(year: number, month: number) {
  const url = `http://localhost:3000/api/insurance/monthly-intelligence?year=${year}&month=${month}`
  // Mock request with admin session header or cookie
  const req = new NextRequest(url, {
    headers: {
      cookie: 'admin_session=active_admin_token'
    }
  })
  const response = await GET(req)
  const json = await response.json()
  return { status: response.status, data: json }
}

async function runTestSuite() {
  console.log('========================================================================')
  console.log('=== CRM SALES: COMPLETE HISTORICAL INSURANCE INTELLIGENCE AUDIT & TEST ===')
  console.log('========================================================================\n')

  let passedGates = 0
  let totalGates = 0

  function assert(condition: boolean, testName: string, details = '') {
    totalGates++
    if (condition) {
      passedGates++
      console.log(`[PASS] ${testName}`)
    } else {
      console.error(`[FAIL] ${testName} -> ${details}`)
    }
  }

  // --- GATE 1: Sources Audit ---
  console.log('--- GATE 1: Sources Audit & Count Reconciliations ---')
  const admin = createAdminClient()
  const { data: dbPolicies } = await admin.from('insurance_policies').select('*')
  const isolatedPolicies = await getAllInsurancePolicies()
  const dbUnifiedPolicies = await getInsurancePolicies()

  assert(dbPolicies?.length === 7, 'Supabase table insurance_policies contains 7 imported rows', `Got ${dbPolicies?.length}`)
  assert(isolatedPolicies.length === 20, 'Authoritative isolated dataset contains exactly 20 policies', `Got ${isolatedPolicies.length}`)
  assert(dbUnifiedPolicies.length === 20, 'Harmonized getInsurancePolicies() returns all 20 policies', `Got ${dbUnifiedPolicies.length}`)

  // --- GATE 2: Test Historical Month 1: Martie 2026 ---
  console.log('\n--- GATE 2: Test Historical Month: Martie 2026 (Tanasie Anica) ---')
  const resMar2026 = await simulateMonthlyRequest(2026, 3)
  assert(resMar2026.status === 200, 'API returns 200 OK for Martie 2026')
  const startingMar26 = resMar2026.data.startingPolicies || []
  assert(startingMar26.length === 2, 'Martie 2026 has exactly 2 starting policies (PAD & EUROCASA for Tanasie Anica)', `Got ${startingMar26.length}`)
  
  const tanasiePad = startingMar26.find((p: any) => p.product === 'PAD' && p.client_name.includes('Tanasie'))
  const tanasieEurocasa = startingMar26.find((p: any) => p.product === 'EUROCASA' && p.client_name.includes('Tanasie'))
  assert(!!tanasiePad, 'Tanasie Anica PAD policy present in Martie 2026')
  assert(tanasiePad?.start_date_formatted === '26.03.2026', `PAD start formatted: 26.03.2026 (Got ${tanasiePad?.start_date_formatted})`)
  assert(tanasiePad?.expiry_date_formatted === '25.03.2027', `PAD expiry formatted: 25.03.2027 (Got ${tanasiePad?.expiry_date_formatted})`)
  assert(tanasiePad?.validity_interval === 'În vigoare: 26.03.2026 → 25.03.2027', `PAD interval: În vigoare: 26.03.2026 → 25.03.2027 (Got ${tanasiePad?.validity_interval})`)
  assert(tanasiePad?.premium === 130 && tanasiePad?.currency === 'RON', 'PAD premium is 130 RON')

  assert(!!tanasieEurocasa, 'Tanasie Anica EUROCASA policy present in Martie 2026')
  assert(tanasieEurocasa?.start_date_formatted === '26.03.2026', 'EUROCASA start formatted: 26.03.2026')
  assert(tanasieEurocasa?.premium === 153 && tanasieEurocasa?.currency === 'EUR', 'EUROCASA premium is 153 EUR')

  // --- GATE 3: Test Historical Month 2: Aprilie 2026 ---
  console.log('\n--- GATE 3: Test Historical Month: Aprilie 2026 (Petre Marin) ---')
  const resApr2026 = await simulateMonthlyRequest(2026, 4)
  assert(resApr2026.status === 200, 'API returns 200 OK for Aprilie 2026')
  const startingApr26 = resApr2026.data.startingPolicies || []
  assert(startingApr26.length === 2, 'Aprilie 2026 has exactly 2 starting policies (Petre Marin: PAD + EUROCASA)', `Got ${startingApr26.length}`)
  const petrePad = startingApr26.find((p: any) => p.product === 'PAD' && p.client_name.includes('Petre'))
  const petreEurocasa = startingApr26.find((p: any) => p.product === 'EUROCASA' && p.client_name.includes('Petre'))
  assert(!!petrePad && petrePad.start_date_formatted === '27.04.2026', 'Petre Marin PAD starts on 27.04.2026')
  assert(!!petreEurocasa && petreEurocasa.start_date_formatted === '27.04.2026', 'Petre Marin EUROCASA starts on 27.04.2026')

  // --- GATE 4: Test Historical Month 3: August 2026 ---
  console.log('\n--- GATE 4: Test Historical Month: August 2026 (Streche, Marcu, Mutcu) ---')
  const resAug2026 = await simulateMonthlyRequest(2026, 8)
  assert(resAug2026.status === 200, 'API returns 200 OK for August 2026')
  const startingAug26 = resAug2026.data.startingPolicies || []
  assert(startingAug26.length === 3, 'August 2026 has exactly 3 starting policies (Bogdan Streche, Mihai Sorin Marcu, Mutcu Laurentiu)', `Got ${startingAug26.length}`)
  assert(startingAug26.some((p: any) => p.client_name.includes('STRECHE') && p.policy_number === 'RO/05/M3/NP008749690'), 'Bogdan Streche RCA found with policy number')
  assert(startingAug26.some((p: any) => p.client_name.includes('MARCU') && p.policy_number === 'RO/05/M3/NP008762159'), 'Mihai Sorin Marcu RCA found with policy number')
  assert(startingAug26.some((p: any) => p.client_name.includes('Mutcu') && p.policy_number === 'RO/05/M3/NP008770112'), 'Mutcu Laurentiu RCA found with policy number')

  // --- GATE 5: Test Historical Month 4: Septembrie 2026 ---
  console.log('\n--- GATE 5: Test Historical Month: Septembrie 2026 (Chirca) ---')
  const resSep2026 = await simulateMonthlyRequest(2026, 9)
  const startingSep26 = resSep2026.data.startingPolicies || []
  assert(startingSep26.length === 1, 'Septembrie 2026 has exactly 1 starting policy (Alexandru-Nicolae Chirca)', `Got ${startingSep26.length}`)
  assert(startingSep26[0]?.policy_number === 'RO/05/M3/NP008830312' && startingSep26[0]?.start_date_formatted === '29.09.2026', 'Chirca policy start: 29.09.2026')

  // --- GATE 6: Test Historical Month 5: Mai 2026 (Travel starts & expires) ---
  console.log('\n--- GATE 6: Test Historical Month: Mai 2026 (Baciu Adina Travel) ---')
  const resMai2026 = await simulateMonthlyRequest(2026, 5)
  const startingMai26 = resMai2026.data.startingPolicies || []
  const expiringMai26 = resMai2026.data.expiringPolicies || []
  assert(startingMai26.length === 1, 'Mai 2026 has 1 starting policy (Baciu Adina Brindusa Travel)', `Got ${startingMai26.length}`)
  assert(expiringMai26.length === 1, 'Mai 2026 has 1 expiring policy (Baciu Adina Brindusa Travel)', `Got ${expiringMai26.length}`)
  assert(startingMai26[0]?.start_date_formatted === '06.05.2026', 'Travel starts 06.05.2026')
  assert(expiringMai26[0]?.expiry_date_formatted === '15.05.2026', 'Travel expires 15.05.2026')

  // --- GATE 7: Test Baseline Preservation: Octombrie 2026 (Andra Millet & Dumitrascu) ---
  console.log('\n--- GATE 7: Baseline Preservation: Octombrie 2026 ---')
  const resOct2026 = await simulateMonthlyRequest(2026, 10)
  const startingOct26 = resOct2026.data.startingPolicies || []
  assert(startingOct26.length === 7, 'Octombrie 2026 has 7 starting policies (6 Andra Millet + 1 Dumitrascu)', `Got ${startingOct26.length}`)
  const andraPolicies = startingOct26.filter((p: any) => p.client_name.includes('ANDRA') || p.client_name.includes('Millet'))
  assert(andraPolicies.length === 6, 'Andra Millet has exactly 6 policies in Octombrie 2026', `Got ${andraPolicies.length}`)
  assert(andraPolicies.every((p: any) => p.start_date_formatted === '14.10.2026' && p.expiry_date_formatted === '13.10.2027'), 'All Andra Millet policies have 14.10.2026 -> 13.10.2027')

  // --- GATE 8: Baseline Preservation: Noiembrie 2026 (Stoicescu Andrei) ---
  console.log('\n--- GATE 8: Baseline Preservation: Noiembrie 2026 ---')
  const resNov2026 = await simulateMonthlyRequest(2026, 11)
  const startingNov26 = resNov2026.data.startingPolicies || []
  assert(startingNov26.length === 1, 'Noiembrie 2026 has exactly 1 starting policy (Stoicescu Andrei)', `Got ${startingNov26.length}`)
  const stoicescu = startingNov26[0]
  assert(stoicescu?.client_name.includes('Stoicescu'), 'Stoicescu Andrei is the starting client in Noiembrie 2026')
  assert(stoicescu?.policy_number === 'RO/05/M3/NP008861559', 'Stoicescu Andrei policy number is RO/05/M3/NP008861559')
  assert(stoicescu?.start_date_formatted === '11.11.2026', 'Stoicescu Andrei start date is 11.11.2026')
  assert(stoicescu?.expiry_date_formatted === '10.11.2027', 'Stoicescu Andrei expiry date is 10.11.2027')

  // --- GATE 9: Test Past Year Month: Aprilie 2025 (Ungureanu Ionut) ---
  console.log('\n--- GATE 9: Test Past Year Month: Aprilie 2025 ---')
  const resApr2025 = await simulateMonthlyRequest(2025, 4)
  const startingApr25 = resApr2025.data.startingPolicies || []
  assert(startingApr25.length === 1, 'Aprilie 2025 has exactly 1 starting policy (Ungureanu Ionut/ Angheloiu Cristian)', `Got ${startingApr25.length}`)
  assert(startingApr25[0]?.start_date_formatted === '07.04.2025', 'Ungureanu start date is 07.04.2025')
  assert(startingApr25[0]?.expiry_date_formatted === '06.04.2027', 'Ungureanu expiry date is 06.04.2027 (2-year validity)')

  // --- GATE 10: Test Expiration Navigation (Martie 2027) ---
  console.log('\n--- GATE 10: Test Expiration Navigation: Martie 2027 ---')
  const resMar2027 = await simulateMonthlyRequest(2027, 3)
  const expiringMar27 = resMar2027.data.expiringPolicies || []
  assert(expiringMar27.length === 2, 'Martie 2027 has 2 expiring policies (Tanasie Anica PAD & EUROCASA)', `Got ${expiringMar27.length}`)

  console.log('\n========================================================================')
  console.log(`AUDIT & VERIFICATION SUITE COMPLETE: ${passedGates}/${totalGates} GATES PASSED`)
  console.log('========================================================================\n')

  if (passedGates !== totalGates) {
    process.exit(1)
  }
}

runTestSuite()
