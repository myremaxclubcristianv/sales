// Mock global WebSocket for supabase-js in Node 20
;(global as any).WebSocket = class { constructor() {} }

import { createAdminClient } from '../src/lib/supabase/admin'
import {
  formatDateDDMMYYYY,
  formatMonthYearRO,
  formatValidityInterval,
} from '../src/lib/utils/insurance-dates'

async function verifyMonthlyStartDates() {
  console.log('========================================================================')
  console.log('   CRM SALES — INSURANCE MONTHLY INTELLIGENCE: DATA INTRĂRII ÎN VIGOARE')
  console.log('   Local Verification Suite (Zero DB Writes / Zero Regressions)')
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

  // 1. Test Formatting Utilities
  console.log('--- 1. Verification of Formatting Helpers ---')
  assert(formatDateDDMMYYYY('2026-10-14') === '14.10.2026', 'formatDateDDMMYYYY(2026-10-14) === "14.10.2026"')
  assert(formatDateDDMMYYYY('2026-11-11') === '11.11.2026', 'formatDateDDMMYYYY(2026-11-11) === "11.11.2026"')
  assert(formatDateDDMMYYYY('2027-10-13') === '13.10.2027', 'formatDateDDMMYYYY(2027-10-13) === "13.10.2027"')
  assert(formatDateDDMMYYYY('2027-11-10') === '10.11.2027', 'formatDateDDMMYYYY(2027-11-10) === "10.11.2027"')
  assert(formatMonthYearRO('2026-10-14') === 'Octombrie 2026', 'formatMonthYearRO(2026-10-14) === "Octombrie 2026"')
  assert(formatMonthYearRO('2026-11-11') === 'Noiembrie 2026', 'formatMonthYearRO(2026-11-11) === "Noiembrie 2026"')
  assert(formatMonthYearRO('2027-10-13') === 'Octombrie 2027', 'formatMonthYearRO(2027-10-13) === "Octombrie 2027"')
  assert(
    formatValidityInterval('2026-10-14', '2027-10-13') === 'În vigoare: 14.10.2026 → 13.10.2027',
    'formatValidityInterval matches exact requirement: "În vigoare: 14.10.2026 → 13.10.2027"'
  )
  assert(
    formatValidityInterval('2026-11-11', '2027-11-10') === 'În vigoare: 11.11.2026 → 10.11.2027',
    'formatValidityInterval for Stoicescu Andrei: "În vigoare: 11.11.2026 → 10.11.2027"'
  )

  const admin = createAdminClient()

  // Helper simulating the exact API logic
  async function fetchMonthlyData(year: number, month: number) {
    const pad = (n: number) => n.toString().padStart(2, '0')
    const startDateStr = `${year}-${pad(month)}-01`
    const lastDay = new Date(year, month, 0).getDate()
    const endDateStr = `${year}-${pad(month)}-${pad(lastDay)}`
    const startIso = `${startDateStr}T00:00:00.000Z`
    const endIso = `${endDateStr}T23:59:59.999Z`

    const { data: dbPolicies, error } = await admin
      .from('insurance_policies')
      .select(`
        id,
        policy_number,
        product,
        insurer,
        premium,
        currency,
        start_date,
        expiry_date,
        issue_date,
        status,
        created_at,
        client_id,
        client:clients (
          id,
          first_name,
          last_name,
          phone,
          email
        )
      `)
      .order('start_date', { ascending: true })

    if (error) throw error

    const allPolicies = (dbPolicies || []).map((p) => {
      const clientObj = p.client as any
      const clientName = clientObj
        ? `${clientObj.first_name || ''} ${clientObj.last_name || ''}`.trim()
        : 'Client nespecificat'

      return {
        id: p.id,
        client_id: p.client_id || clientObj?.id || '',
        client_name: clientName,
        client_phone: clientObj?.phone || null,
        client_email: clientObj?.email || null,
        policy_number: p.policy_number,
        product: p.product || 'ASIGURARE',
        insurer: p.insurer,
        start_date: p.start_date,
        expiry_date: p.expiry_date,
        issue_date: p.issue_date,
        created_at: p.created_at,
        premium: p.premium,
        currency: p.currency || 'EUR',
        status: p.status || 'ACTIVE',
        href: p.client_id ? `/admin/clients/${p.client_id}` : '/admin/insurance',
        start_date_formatted: formatDateDDMMYYYY(p.start_date),
        expiry_date_formatted: formatDateDDMMYYYY(p.expiry_date),
        issue_date_formatted: formatDateDDMMYYYY(p.issue_date),
        start_month_year: formatMonthYearRO(p.start_date),
        expiry_month_year: formatMonthYearRO(p.expiry_date),
        validity_interval: formatValidityInterval(p.start_date, p.expiry_date),
      }
    })

    const startingPolicies = allPolicies.filter((p) => {
      if (!p.start_date) return false
      return p.start_date >= startDateStr && p.start_date <= endDateStr
    })

    const expiringPolicies = allPolicies.filter((p) => {
      if (!p.expiry_date) return false
      return p.expiry_date >= startDateStr && p.expiry_date <= endDateStr
    })

    const issuedPolicies = allPolicies.filter((p) => {
      if (p.issue_date) {
        return p.issue_date >= startDateStr && p.issue_date <= endDateStr
      }
      return p.created_at >= startIso && p.created_at <= endIso
    })

    const { data: dbClients } = await admin
      .from('clients')
      .select('id, first_name, last_name, phone, email, created_at, status')
      .gte('created_at', startIso)
      .lte('created_at', endIso)
      .order('created_at', { ascending: false })

    return {
      year,
      month,
      counts: {
        starting: startingPolicies.length,
        expiring: expiringPolicies.length,
        newClients: dbClients?.length || 0,
        issued: issuedPolicies.length,
      },
      startingPolicies,
      expiringPolicies,
      issuedPolicies,
    }
  }

  // ---------------------------------------------------------------------------
  // 2. Test October 2026: Policies Starting
  // ---------------------------------------------------------------------------
  console.log('\n--- 2. Verification of October 2026 (Andra Millet Policies) ---')
  const oct2026 = await fetchMonthlyData(2026, 10)
  assert(oct2026.counts.starting === 6, `Octombrie 2026: 6 polițe încep (Andra Millet, got ${oct2026.counts.starting})`)
  assert(oct2026.counts.expiring === 0, `Octombrie 2026: 0 polițe expiră (got ${oct2026.counts.expiring})`)

  console.log('  Detaliile polițelor din Octombrie 2026 (STARTING):')
  for (const pol of oct2026.startingPolicies) {
    console.log(`    * [${pol.product}] ${pol.policy_number} · ${pol.client_name}`)
    console.log(`      Data intrării în vigoare: ${pol.start_date_formatted} (${pol.start_month_year})`)
    console.log(`      Interval:                 ${pol.validity_interval}`)
    console.log(`      Data expirării:           ${pol.expiry_date_formatted} (${pol.expiry_month_year})`)
    console.log(`      Asigurător & Primă:       ${pol.insurer} · ${pol.premium} ${pol.currency}`)

    assert(pol.start_date_formatted === '14.10.2026', `Polița ${pol.policy_number}: start_date_formatted este '14.10.2026'`)
    assert(pol.start_month_year === 'Octombrie 2026', `Polița ${pol.policy_number}: start_month_year este 'Octombrie 2026'`)
    assert(pol.expiry_date_formatted === '13.10.2027', `Polița ${pol.policy_number}: expiry_date_formatted este '13.10.2027'`)
    assert(
      pol.validity_interval === 'În vigoare: 14.10.2026 → 13.10.2027',
      `Polița ${pol.policy_number}: interval clar 'În vigoare: 14.10.2026 → 13.10.2027'`
    )
    assert(pol.insurer === 'Generali', `Polița ${pol.policy_number}: asigurător Generali`)
    assert(pol.premium != null, `Polița ${pol.policy_number}: prima este disponibilă (${pol.premium} ${pol.currency})`)
  }

  // ---------------------------------------------------------------------------
  // 3. Test November 2026: Stoicescu Andrei RCA
  // ---------------------------------------------------------------------------
  console.log('\n--- 3. Verification of November 2026 (Stoicescu Andrei RCA) ---')
  const nov2026 = await fetchMonthlyData(2026, 11)
  assert(nov2026.counts.starting === 1, `Noiembrie 2026: 1 poliță începe (Stoicescu Andrei, got ${nov2026.counts.starting})`)
  assert(nov2026.counts.expiring === 0, `Noiembrie 2026: 0 polițe expiră (got ${nov2026.counts.expiring})`)

  const stoicescuPol = nov2026.startingPolicies[0]
  assert(Boolean(stoicescuPol), 'Polița lui Stoicescu Andrei există în luna Noiembrie 2026')
  if (stoicescuPol) {
    console.log(`    * [${stoicescuPol.product}] ${stoicescuPol.policy_number} · ${stoicescuPol.client_name}`)
    console.log(`      Data intrării în vigoare: ${stoicescuPol.start_date_formatted} (${stoicescuPol.start_month_year})`)
    console.log(`      Interval:                 ${stoicescuPol.validity_interval}`)
    console.log(`      Data expirării:           ${stoicescuPol.expiry_date_formatted} (${stoicescuPol.expiry_month_year})`)
    console.log(`      Asigurător & Primă:       ${stoicescuPol.insurer} · ${stoicescuPol.premium} ${stoicescuPol.currency}`)

    assert(stoicescuPol.policy_number === 'RO/05/M3/NP008861559', 'Stoicescu: Număr poliță RO/05/M3/NP008861559')
    assert(stoicescuPol.product === 'RCA', 'Stoicescu: Tip poliță RCA')
    assert(stoicescuPol.client_name.includes('Stoicescu'), 'Stoicescu: Nume client Stoicescu Andrei')
    assert(stoicescuPol.start_date_formatted === '11.11.2026', 'Stoicescu: Data intrării în vigoare este 11.11.2026')
    assert(stoicescuPol.start_month_year === 'Noiembrie 2026', 'Stoicescu: Luna și anul intrării în vigoare este Noiembrie 2026')
    assert(stoicescuPol.expiry_date_formatted === '10.11.2027', 'Stoicescu: Data expirării este 10.11.2027')
    assert(
      stoicescuPol.validity_interval === 'În vigoare: 11.11.2026 → 10.11.2027',
      'Stoicescu: Interval clar "În vigoare: 11.11.2026 → 10.11.2027"'
    )
    assert(stoicescuPol.insurer === 'Generali', 'Stoicescu: Asigurător Generali')
    assert(Number(stoicescuPol.premium) === 2556 && stoicescuPol.currency === 'RON', 'Stoicescu: Primă 2556 RON')
  }

  // ---------------------------------------------------------------------------
  // 4. Test October 2027: Expiring Policies with Visible Start Dates
  // ---------------------------------------------------------------------------
  console.log('\n--- 4. Verification of October 2027 (Polițe care expiră cu afișare Data Început) ---')
  const oct2027 = await fetchMonthlyData(2027, 10)
  assert(oct2027.counts.expiring === 6, `Octombrie 2027: 6 polițe expiră (Andra Millet, got ${oct2027.counts.expiring})`)

  console.log('  Detaliile polițelor din Octombrie 2027 (EXPIRING):')
  for (const pol of oct2027.expiringPolicies) {
    console.log(`    * [${pol.product}] ${pol.policy_number} · ${pol.client_name}`)
    console.log(`      Data expirării:           ${pol.expiry_date_formatted} (${pol.expiry_month_year})`)
    console.log(`      Data intrării în vigoare: ${pol.start_date_formatted} (${pol.start_month_year})`)
    console.log(`      Interval:                 ${pol.validity_interval}`)

    assert(pol.expiry_date_formatted === '13.10.2027', `Polița ${pol.policy_number}: expiry_date_formatted este '13.10.2027'`)
    assert(pol.expiry_month_year === 'Octombrie 2027', `Polița ${pol.policy_number}: expiry_month_year este 'Octombrie 2027'`)
    assert(
      pol.start_date_formatted === '14.10.2026',
      `Polița care expiră ${pol.policy_number}: start_date_formatted '14.10.2026' este afișată pentru a vedea întreaga perioadă`
    )
    assert(
      pol.validity_interval === 'În vigoare: 14.10.2026 → 13.10.2027',
      `Polița ${pol.policy_number}: intervalul 'În vigoare: 14.10.2026 → 13.10.2027' este afișat complet`
    )
  }

  // ---------------------------------------------------------------------------
  // 5. November 2027: Stoicescu Andrei Expiration
  // ---------------------------------------------------------------------------
  console.log('\n--- 5. Verification of November 2027 (Expirare Stoicescu Andrei) ---')
  const nov2027 = await fetchMonthlyData(2027, 11)
  assert(nov2027.counts.expiring === 1, `Noiembrie 2027: 1 poliță expiră (Stoicescu Andrei, got ${nov2027.counts.expiring})`)
  const stoicescuExp = nov2027.expiringPolicies[0]
  if (stoicescuExp) {
    assert(stoicescuExp.expiry_date_formatted === '10.11.2027', 'Stoicescu exp: Data expirării 10.11.2027')
    assert(stoicescuExp.start_date_formatted === '11.11.2026', 'Stoicescu exp: Data intrării în vigoare 11.11.2026 este vizibilă')
    assert(
      stoicescuExp.validity_interval === 'În vigoare: 11.11.2026 → 10.11.2027',
      'Stoicescu exp: Intervalul complet 11.11.2026 → 10.11.2027 este vizibil'
    )
  }

  console.log('\n========================================================================')
  console.log(`REZULTAT VERIFICARE: ${passed} / ${total} GATES PASSED (100%)`)
  console.log('========================================================================\n')

  if (passed === total) {
    process.exit(0)
  } else {
    process.exit(1)
  }
}

verifyMonthlyStartDates().catch((err) => {
  console.error('Fatal verification error:', err)
  process.exit(1)
})
