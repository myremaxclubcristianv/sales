import { NextRequest, NextResponse } from 'next/server'
import { requireAdminSession } from '@/lib/auth/admin-auth'
import { createAdminClient } from '@/lib/supabase/admin'

export const dynamic = 'force-dynamic'

export interface MonthlyIntelligencePolicyItem {
  id: string
  client_id: string
  client_name: string
  client_phone: string | null
  client_email: string | null
  policy_number: string | null
  product: string | null
  insurer: string | null
  start_date: string | null
  expiry_date: string | null
  issue_date: string | null
  created_at: string
  premium: number | null
  currency: string
  status: string
  href: string
  start_date_formatted: string | null
  expiry_date_formatted: string | null
  issue_date_formatted: string | null
  start_month_year: string | null
  expiry_month_year: string | null
  validity_interval: string
}

export interface MonthlyIntelligenceClientItem {
  id: string
  full_name: string
  phone: string | null
  email: string | null
  created_at: string
  policies_count: number
  status: string
  href: string
}

export interface MonthlyIntelligenceResponse {
  year: number
  month: number
  monthName: string
  counts: {
    starting: number
    expiring: number
    newClients: number
    issued: number
  }
  startingPolicies: MonthlyIntelligencePolicyItem[]
  expiringPolicies: MonthlyIntelligencePolicyItem[]
  newClients: MonthlyIntelligenceClientItem[]
  issuedPolicies: MonthlyIntelligencePolicyItem[]
}

import {
  MONTH_NAMES_RO,
  formatDateDDMMYYYY,
  formatMonthYearRO,
  formatValidityInterval,
  normalizeDateToISO,
} from '@/lib/utils/insurance-dates'
import { getAllInsurancePolicies } from '@/lib/db/insurance-isolated'

export async function GET(request: NextRequest) {
  try {
    const auth = await requireAdminSession()
    if (!auth.success) return auth.response

    const { searchParams } = new URL(request.url)
    const now = new Date()
    const yearParam = searchParams.get('year')
    const monthParam = searchParams.get('month')

    const year = yearParam ? parseInt(yearParam, 10) : now.getFullYear()
    const month = monthParam ? parseInt(monthParam, 10) : now.getMonth() + 1

    if (isNaN(year) || isNaN(month) || month < 1 || month > 12) {
      return NextResponse.json({ error: 'Parametri lună sau an invalizi' }, { status: 400 })
    }

    const pad = (n: number) => n.toString().padStart(2, '0')
    const startDateStr = `${year}-${pad(month)}-01`
    const lastDay = new Date(year, month, 0).getDate()
    const endDateStr = `${year}-${pad(month)}-${pad(lastDay)}`
    const startIso = `${startDateStr}T00:00:00.000Z`
    const endIso = `${endDateStr}T23:59:59.999Z`

    const admin = createAdminClient()

    // 1. Fetch DB policies with client info
    const { data: dbPolicies, error: polErr } = await admin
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

    if (polErr) {
      console.warn('Error fetching insurance policies:', polErr)
    }

    // 2. Fetch authoritative isolated verified insurance portfolio
    const isolatedPolicies = await getAllInsurancePolicies().catch(() => [])

    // 3. Fetch all CRM clients to ensure accurate client_id matching for verified policies
    const { data: allClients } = await admin
      .from('clients')
      .select('id, first_name, last_name, phone, email')

    const dbPolicyNumbers = new Set(
      (dbPolicies || []).map((p) => p.policy_number).filter(Boolean)
    )

    const allPolicies: MonthlyIntelligencePolicyItem[] = []

    // Add policies from DB
    ;(dbPolicies || []).forEach((p) => {
      const clientObj = p.client as { id?: string; first_name?: string; last_name?: string; phone?: string; email?: string } | null
      const clientName = clientObj
        ? `${clientObj.first_name || ''} ${clientObj.last_name || ''}`.trim()
        : 'Client nespecificat'
      const startDate = normalizeDateToISO(p.start_date || p.issue_date)
      const expiryDate = normalizeDateToISO(p.expiry_date)
      const issueDate = normalizeDateToISO(p.issue_date || p.start_date)

      allPolicies.push({
        id: p.id,
        client_id: p.client_id || clientObj?.id || '',
        client_name: clientName,
        client_phone: clientObj?.phone || null,
        client_email: clientObj?.email || null,
        policy_number: p.policy_number,
        product: p.product || 'ASIGURARE',
        insurer: p.insurer,
        start_date: startDate,
        expiry_date: expiryDate,
        issue_date: issueDate,
        created_at: p.created_at,
        premium: p.premium,
        currency: p.currency || 'EUR',
        status: p.status || 'ACTIVE',
        href: p.client_id ? `/admin/clients/${p.client_id}` : '/admin/insurance',
        start_date_formatted: formatDateDDMMYYYY(startDate),
        expiry_date_formatted: formatDateDDMMYYYY(expiryDate),
        issue_date_formatted: formatDateDDMMYYYY(issueDate),
        start_month_year: formatMonthYearRO(startDate),
        expiry_month_year: formatMonthYearRO(expiryDate),
        validity_interval: formatValidityInterval(startDate, expiryDate),
      })
    })

    // Reconcile and add verified isolated policies that are not already in DB
    isolatedPolicies.forEach((p) => {
      // If this policy number already exists in DB, skip duplicate
      if (p.policy_number && dbPolicyNumbers.has(p.policy_number)) {
        return
      }

      // Check if this policy belongs to Andra Millet or Stoicescu Andrei (already in DB)
      const isAndraOrStoicescu =
        p.client?.full_name?.toLowerCase().includes('millet') ||
        p.client?.full_name?.toLowerCase().includes('stoicescu')
      if (isAndraOrStoicescu) {
        return
      }

      // Match client with CRM clients table
      const pFullName = (p.client?.full_name || '').toLowerCase().trim()
      const matchingClient = (allClients || []).find((c) => {
        const cFullName = `${c.first_name || ''} ${c.last_name || ''}`.toLowerCase().trim()
        return (
          cFullName === pFullName ||
          cFullName.includes(pFullName) ||
          pFullName.includes(cFullName)
        )
      })

      // Resolve start_date (from source_data start_date if present, or issue_date)
      let rawStart: string | null = null
      if (p.source_data && (p.source_data as Record<string, unknown>).start_date) {
        rawStart = (p.source_data as Record<string, unknown>).start_date as string
      }
      if (!rawStart) {
        rawStart = p.issue_date || null
      }

      const startDate = normalizeDateToISO(rawStart)
      const expiryDate = normalizeDateToISO(p.expiry_date)
      const issueDate = normalizeDateToISO(p.issue_date || rawStart)
      const clientId = matchingClient?.id || p.insurance_client_id || ''

      allPolicies.push({
        id: p.id,
        client_id: clientId,
        client_name:
          p.client?.full_name ||
          (matchingClient
            ? `${matchingClient.first_name || ''} ${matchingClient.last_name || ''}`.trim()
            : 'Client nespecificat'),
        client_phone: matchingClient?.phone || p.client?.phone || null,
        client_email: matchingClient?.email || p.client?.email || null,
        policy_number: p.policy_number,
        product: p.policy_type || 'ASIGURARE',
        insurer: p.insurer || 'Generali',
        start_date: startDate,
        expiry_date: expiryDate,
        issue_date: issueDate,
        created_at: p.created_at,
        premium: p.premium_amount,
        currency: p.premium_currency || 'RON',
        status: p.status || 'ACTIVE',
        href: clientId ? `/admin/clients/${clientId}` : '/admin/insurance',
        start_date_formatted: formatDateDDMMYYYY(startDate),
        expiry_date_formatted: formatDateDDMMYYYY(expiryDate),
        issue_date_formatted: formatDateDDMMYYYY(issueDate),
        start_month_year: formatMonthYearRO(startDate),
        expiry_month_year: formatMonthYearRO(expiryDate),
        validity_interval: formatValidityInterval(startDate, expiryDate),
      })
    })

    // Filter 1: Policies starting in selected month
    const startingPolicies = allPolicies.filter((p) => {
      if (!p.start_date) return false
      return p.start_date >= startDateStr && p.start_date <= endDateStr
    })
    startingPolicies.sort((a, b) => (a.start_date || '').localeCompare(b.start_date || '') || a.client_name.localeCompare(b.client_name))

    // Filter 2: Policies expiring in selected month
    const expiringPolicies = allPolicies.filter((p) => {
      if (!p.expiry_date) return false
      return p.expiry_date >= startDateStr && p.expiry_date <= endDateStr
    })
    expiringPolicies.sort((a, b) => (a.expiry_date || '').localeCompare(b.expiry_date || '') || a.client_name.localeCompare(b.client_name))

    // Filter 4: Policies issued/registered in selected month
    const issuedPolicies = allPolicies.filter((p) => {
      if (p.issue_date) {
        return p.issue_date >= startDateStr && p.issue_date <= endDateStr
      }
      return p.created_at >= startIso && p.created_at <= endIso
    })
    issuedPolicies.sort((a, b) => (a.issue_date || '').localeCompare(b.issue_date || '') || a.client_name.localeCompare(b.client_name))

    // 2. Fetch clients created in selected month
    const { data: dbClients, error: cliErr } = await admin
      .from('clients')
      .select('id, first_name, last_name, phone, email, created_at, status')
      .gte('created_at', startIso)
      .lte('created_at', endIso)
      .order('created_at', { ascending: false })

    if (cliErr) {
      console.warn('Error fetching clients for month:', cliErr)
    }

    const newClients: MonthlyIntelligenceClientItem[] = (dbClients || []).map((c) => {
      const clientPolicies = allPolicies.filter((p) => p.client_id === c.id)
      return {
        id: c.id,
        full_name: `${c.first_name || ''} ${c.last_name || ''}`.trim() || 'Client fără nume',
        phone: c.phone || null,
        email: c.email || null,
        created_at: c.created_at,
        policies_count: clientPolicies.length,
        status: c.status || 'ACTIVE',
        href: `/admin/clients/${c.id}`,
      }
    })

    const responseData: MonthlyIntelligenceResponse = {
      year,
      month,
      monthName: MONTH_NAMES_RO[month - 1] || `Luna ${month}`,
      counts: {
        starting: startingPolicies.length,
        expiring: expiringPolicies.length,
        newClients: newClients.length,
        issued: issuedPolicies.length,
      },
      startingPolicies,
      expiringPolicies,
      newClients,
      issuedPolicies,
    }

    return NextResponse.json(responseData)
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Eroare la calculul inteligenței de date'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}

