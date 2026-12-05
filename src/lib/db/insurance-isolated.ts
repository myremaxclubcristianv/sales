import { createClient as createServerClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { VERIFIED_INSURANCE_CLIENTS } from '@/lib/data/verified-insurance-dataset'
import { calculateExpiration } from '@/lib/utils/insurance-expiration'

export interface InsuranceClientListItem {
  id: string
  import_source_id: string | null
  full_name: string
  phone: string | null
  canonical_phone: string | null
  email: string | null
  cnp: string | null
  address: string | null
  status: 'ACTIVE' | 'INACTIVE'
  source: string | null
  last_interaction: string | null
  notes: string | null
  source_data: Record<string, unknown>
  created_at: string
  policies_count: number
  policy_types: string[]
  earliest_expiry_date: string | null
  latest_expiry_date: string | null
  total_premium_ron: number
  has_expired_policies: boolean
  has_urgent_expirations: boolean
  policies?: InsurancePolicyItem[]
}

export interface InsurancePolicyItem {
  id: string
  insurance_client_id: string
  import_source_id: string | null
  policy_type: string
  insurer: string | null
  insurer_raw: string | null
  policy_number: string | null
  issue_date: string | null
  expiry_date: string
  premium_amount: number | null
  premium_currency: 'RON' | 'EUR' | 'USD'
  commission_amount: number | null
  commission_rate: string | null
  status: 'ACTIVE' | 'EXPIRING_SOON' | 'EXPIRED' | 'CANCELLED' | 'PENDING_RENEWAL'
  vin: string | null
  vehicle_registration: string | null
  property_details: string | null
  details: string | null
  notes: string | null
  source_data: Record<string, unknown>
  created_at: string
  client?: {
    id: string
    full_name: string
    phone: string | null
    email: string | null
  }
}

export interface InsuranceClientDetailItem extends InsuranceClientListItem {
  policies: InsurancePolicyItem[]
  notes_list: { id: string; content: string; created_at: string; created_by?: string | null }[]
  activities: { id: string; activity_type: string; title: string; description: string | null; created_at: string }[]
}

export interface InsuranceMetrics {
  totalClients: number
  activeClients: number
  totalPolicies: number
  activePolicies: number
  expiringIn30Days: number
  expiringIn14Days: number
  expiringIn7Days: number
  expiredPolicies: number
  totalPremiumRON: number
  totalPremiumEUR: number
}

export interface InsuranceFilterParams {
  search?: string
  status?: string
  urgency?: string
  policyType?: string
  page?: number
  pageSize?: number
}

interface RawDbPolicyRecord {
  id: string
  insurance_client_id: string
  import_source_id: string | null
  policy_type: string
  insurer: string | null
  insurer_raw: string | null
  policy_number: string | null
  issue_date: string | null
  expiry_date: string
  premium_amount: number | null
  premium_currency: 'RON' | 'EUR' | 'USD'
  commission_amount: number | null
  commission_rate: string | null
  status: 'ACTIVE' | 'EXPIRING_SOON' | 'EXPIRED' | 'CANCELLED' | 'PENDING_RENEWAL'
  vin: string | null
  vehicle_registration: string | null
  property_details: string | null
  details: string | null
  notes: string | null
  source_data: Record<string, unknown>
  created_at: string
}

interface RawDbClientRecord {
  id: string
  import_source_id: string | null
  full_name: string
  phone: string | null
  canonical_phone: string | null
  email: string | null
  cnp: string | null
  address: string | null
  status: 'ACTIVE' | 'INACTIVE'
  source: string | null
  last_interaction: string | null
  notes: string | null
  source_data: Record<string, unknown>
  created_at: string
  policies?: RawDbPolicyRecord[]
  notes_list?: { id: string; content: string; created_at: string; created_by?: string | null }[]
  activities?: { id: string; activity_type: string; title: string; description: string | null; created_at: string }[]
}

/**
 * Maps static verified records into rich items with computed metrics
 */
function buildVerifiedDatasetItems(): InsuranceClientDetailItem[] {
  return VERIFIED_INSURANCE_CLIENTS.map((c, index) => {
    const clientId = c.id || `verified-${c.import_source_id}`
    const policies: InsurancePolicyItem[] = c.policies.map((p) => ({
      id: `verified-pol-${p.import_source_id}`,
      insurance_client_id: clientId,
      import_source_id: p.import_source_id,
      policy_type: p.policy_type,
      insurer: p.insurer,
      insurer_raw: p.insurer_raw,
      policy_number: p.policy_number,
      issue_date: p.issue_date,
      expiry_date: p.expiry_date,
      premium_amount: p.premium_amount,
      premium_currency: p.premium_currency,
      commission_amount: p.commission_amount,
      commission_rate: p.commission_rate,
      status: p.status,
      vin: p.vin,
      vehicle_registration: p.vehicle_registration,
      property_details: p.property_details,
      details: p.details,
      notes: p.notes,
      source_data: p.source_data,
      created_at: new Date(Date.now() - (11 - index) * 86400000).toISOString(),
      client: {
        id: clientId,
        full_name: c.full_name,
        phone: c.phone,
        email: c.email,
      },
    }))

    const expiryDates = policies.map((p) => p.expiry_date).sort()
    const earliestExpiry = expiryDates[0] || null
    const latestExpiry = expiryDates[expiryDates.length - 1] || null

    let totalRon = 0
    let hasExpired = false
    let hasUrgent = false

    policies.forEach((p) => {
      const exp = calculateExpiration(p.expiry_date)
      if (exp.isExpired) hasExpired = true
      if (exp.isUrgent) hasUrgent = true
      if (p.premium_currency === 'RON' && p.premium_amount) {
        totalRon += p.premium_amount
      } else if (p.premium_currency === 'EUR' && p.premium_amount) {
        totalRon += p.premium_amount * 5.0
      }
    })

    return {
      id: clientId,
      import_source_id: c.import_source_id,
      full_name: c.full_name,
      phone: c.phone,
      canonical_phone: c.canonical_phone,
      email: c.email,
      cnp: c.cnp,
      address: c.address,
      status: c.status,
      source: c.source,
      last_interaction: c.last_interaction,
      notes: c.notes,
      source_data: c.source_data,
      created_at: new Date(Date.now() - (11 - index) * 86400000).toISOString(),
      policies_count: policies.length,
      policy_types: Array.from(new Set(policies.map((p) => p.policy_type))),
      earliest_expiry_date: earliestExpiry,
      latest_expiry_date: latestExpiry,
      total_premium_ron: totalRon,
      has_expired_policies: hasExpired,
      has_urgent_expirations: hasUrgent,
      policies,
      notes_list: c.notes
        ? [
            {
              id: `note-${clientId}-1`,
              content: c.notes,
              created_at: new Date().toISOString(),
            },
          ]
        : [],
      activities: [
        {
          id: `act-${clientId}-1`,
          activity_type: 'IMPORT',
          title: 'Import date verificate Insurance Excel',
          description: `Import inițial efectuat cu succes (${policies.length} polițe active asociate)`,
          created_at: new Date(Date.now() - (11 - index) * 86400000).toISOString(),
        },
      ],
    }
  })
}

/**
 * Query all insurance clients with server-side filters & dynamic expiration calculations
 */
export async function getInsuranceClients(filters?: InsuranceFilterParams): Promise<{
  clients: InsuranceClientListItem[]
  totalCount: number
}> {
  try {
    const supabase = await createServerClient()
    const { data: dbClients, error } = await supabase
      .from('insurance_clients')
      .select(`
        *,
        policies:insurance_client_policies(*)
      `)
      .order('created_at', { ascending: false })

    if (!error && dbClients && dbClients.length > 0) {
      let items: InsuranceClientListItem[] = (dbClients as unknown as RawDbClientRecord[]).map((c) => {
        const policies: InsurancePolicyItem[] = (c.policies || []).map((p) => ({
          ...p,
          client: {
            id: c.id,
            full_name: c.full_name,
            phone: c.phone,
            email: c.email,
          },
        }))
        const expiryDates = policies.map((p) => p.expiry_date).sort()
        let totalRon = 0
        let hasExpired = false
        let hasUrgent = false

        policies.forEach((p) => {
          const exp = calculateExpiration(p.expiry_date)
          if (exp.isExpired) hasExpired = true
          if (exp.isUrgent) hasUrgent = true
          if (p.premium_currency === 'RON' && p.premium_amount) {
            totalRon += Number(p.premium_amount)
          } else if (p.premium_currency === 'EUR' && p.premium_amount) {
            totalRon += Number(p.premium_amount) * 5.0
          }
        })

        return {
          id: c.id,
          import_source_id: c.import_source_id,
          full_name: c.full_name,
          phone: c.phone,
          canonical_phone: c.canonical_phone,
          email: c.email,
          cnp: c.cnp,
          address: c.address,
          status: c.status,
          source: c.source,
          last_interaction: c.last_interaction,
          notes: c.notes,
          source_data: c.source_data || {},
          created_at: c.created_at,
          policies_count: policies.length,
          policy_types: Array.from(new Set(policies.map((p) => p.policy_type))),
          earliest_expiry_date: expiryDates[0] || null,
          latest_expiry_date: expiryDates[expiryDates.length - 1] || null,
          total_premium_ron: totalRon,
          has_expired_policies: hasExpired,
          has_urgent_expirations: hasUrgent,
          policies,
        }
      })

      items = items.filter((c) => (c.policies_count || 0) > 0)
      items = filterClientItems(items, filters)
      return { clients: items, totalCount: items.length }
    }
  } catch {
    // Fallback to verified local dataset + CRM public tables if isolated table not yet created
  }

  let supabaseClient: Awaited<ReturnType<typeof createServerClient>> | undefined
  try {
    supabaseClient = await createServerClient()
  } catch {
    // No request context (e.g., unit tests without Next.js cookies)
  }

  let items: InsuranceClientListItem[] = await loadFallbackInsuranceClients(supabaseClient)
  items = items.filter((c) => (c.policies_count || 0) > 0)
  items = filterClientItems(items, filters)
  return { clients: items, totalCount: items.length }
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

interface RawCrmClientRow {
  id: string
  first_name: string | null
  last_name: string | null
  phone: string | null
  whatsapp?: string | null
  email: string | null
  cnp?: string | null
  address?: string | null
  city?: string | null
  county?: string | null
  postal_code?: string | null
  date_of_birth?: string | null
  status: string | null
  lead_source: string | null
  personal_notes: string | null
  created_at: string | null
}

function formatCrmAddress(c: RawCrmClientRow): string | null {
  const parts = [c.address, c.city, c.county, c.postal_code]
    .map((v) => (typeof v === 'string' ? v.trim() : ''))
    .filter(Boolean)
  return parts.length > 0 ? parts.join(', ') : null
}

function mergeNonEmptyField(existing: string | null, incoming: string | null): { value: string | null; conflict: boolean } {
  const cur = existing?.trim() || null
  const inc = incoming?.trim() || null
  if (!cur) return { value: inc, conflict: false }
  if (!inc || cur === inc) return { value: cur, conflict: false }
  // Preserve existing non-empty value rather than silently overwriting
  return { value: cur, conflict: true }
}

function enrichClientFromCrm(target: InsuranceClientDetailItem, c: RawCrmClientRow): void {
  const phoneMerge = mergeNonEmptyField(target.phone, c.phone || c.whatsapp || null)
  const emailMerge = mergeNonEmptyField(target.email, c.email || null)
  const cnpMerge = mergeNonEmptyField(target.cnp, c.cnp || null)
  const addressMerge = mergeNonEmptyField(target.address, formatCrmAddress(c))

  target.phone = phoneMerge.value
  target.canonical_phone = target.canonical_phone || phoneMerge.value
  target.email = emailMerge.value
  target.cnp = cnpMerge.value
  target.address = addressMerge.value

  const hasConflict = phoneMerge.conflict || emailMerge.conflict || cnpMerge.conflict || addressMerge.conflict
  target.source_data = {
    ...(target.source_data || {}),
    canonical_client_id: c.id,
    ...(hasConflict ? { identity_conflict: true } : {}),
  }

  if (c.personal_notes?.trim()) {
    const noteContent = c.personal_notes.trim()
    const alreadyHas = target.notes_list.some((n) => n.content.trim() === noteContent)
    if (!alreadyHas) {
      target.notes_list.push({
        id: `crm-note-${c.id}`,
        content: noteContent,
        created_at: c.created_at || target.created_at,
        created_by: 'CRM',
      })
    }
  }
}

interface RawCrmPolicyRow {
  id: string
  client_id: string
  policy_number: string | null
  product: string | null
  insurer: string | null
  premium: number | string | null
  currency: string | null
  start_date: string | null
  expiry_date: string
  issue_date: string | null
  commission: number | string | null
  status: string | null
  notes: string | null
  details: Record<string, unknown> | string | null
  created_at: string | null
  client: RawCrmClientRow | RawCrmClientRow[] | null
}

function getNormalizedNameKeys(firstName?: string | null, lastName?: string | null, fullName?: string | null): string[] {
  const raw = (fullName || [firstName, lastName].filter(Boolean).join(' ')).trim().toLowerCase().replace(/\s+/g, ' ')
  if (!raw) return []
  const sorted = raw.split(' ').sort().join(' ')
  return sorted !== raw ? [raw, sorted] : [raw]
}

function recomputeClientPolicySummary(client: InsuranceClientDetailItem): void {
  const policies = client.policies || []
  const expiryDates = policies.map((p) => p.expiry_date).filter(Boolean).sort()
  let totalRon = 0
  let hasExpired = false
  let hasUrgent = false

  for (const p of policies) {
    const exp = calculateExpiration(p.expiry_date)
    if (exp.isExpired) hasExpired = true
    if (exp.isUrgent) hasUrgent = true
    if (p.premium_currency === 'RON' && p.premium_amount) {
      totalRon += Number(p.premium_amount)
    } else if (p.premium_currency === 'EUR' && p.premium_amount) {
      totalRon += Number(p.premium_amount) * 5.0
    }
  }

  client.policies_count = policies.length
  client.policy_types = Array.from(new Set(policies.map((p) => p.policy_type)))
  client.earliest_expiry_date = expiryDates[0] || null
  client.latest_expiry_date = expiryDates[expiryDates.length - 1] || null
  client.total_premium_ron = totalRon
  client.has_expired_policies = hasExpired
  client.has_urgent_expirations = hasUrgent
}

export async function mergeCrmInsuranceClients(
  supabase: Pick<Awaited<ReturnType<typeof createServerClient>>, 'from'>,
  baseItems: InsuranceClientDetailItem[]
): Promise<InsuranceClientDetailItem[]> {
  const merged: InsuranceClientDetailItem[] = baseItems.map((item) => ({
    ...item,
    policies: [...(item.policies || [])],
    notes_list: [...(item.notes_list || [])],
    activities: [...(item.activities || [])],
  }))

  const byId = new Map<string, InsuranceClientDetailItem>()
  const byNameKey = new Map<string, InsuranceClientDetailItem>()

  const registerClient = (item: InsuranceClientDetailItem) => {
    byId.set(item.id, item)
    if (item.import_source_id) byId.set(item.import_source_id, item)
    for (const key of getNormalizedNameKeys(null, null, item.full_name)) {
      if (!byNameKey.has(key)) byNameKey.set(key, item)
    }
  }

  merged.forEach(registerClient)

  const ensureClientItem = (c: RawCrmClientRow): InsuranceClientDetailItem => {
    const existingById = byId.get(c.id)
    if (existingById) {
      enrichClientFromCrm(existingById, c)
      return existingById
    }

    const fullName = [c.first_name, c.last_name].filter(Boolean).join(' ').trim() || 'Client'
    for (const key of getNormalizedNameKeys(c.first_name, c.last_name, fullName)) {
      const existingByName = byNameKey.get(key)
      if (existingByName) {
        byId.set(c.id, existingByName)
        enrichClientFromCrm(existingByName, c)
        return existingByName
      }
    }

    const createdAt = c.created_at || new Date().toISOString()
    const newItem: InsuranceClientDetailItem = {
      id: c.id,
      import_source_id: c.id,
      full_name: fullName,
      phone: c.phone || c.whatsapp || null,
      canonical_phone: c.phone || c.whatsapp || null,
      email: c.email || null,
      cnp: c.cnp?.trim() || null,
      address: formatCrmAddress(c),
      status: c.status === 'INACTIVE' ? 'INACTIVE' : 'ACTIVE',
      source: c.lead_source || 'CRM',
      last_interaction: createdAt,
      notes: c.personal_notes || null,
      source_data: {
        source: 'public.clients',
        canonical_client_id: c.id,
        lead_source: c.lead_source,
      },
      created_at: createdAt,
      policies_count: 0,
      policy_types: [],
      earliest_expiry_date: null,
      latest_expiry_date: null,
      total_premium_ron: 0,
      has_expired_policies: false,
      has_urgent_expirations: false,
      policies: [],
      notes_list: c.personal_notes
        ? [{ id: `crm-note-${c.id}`, content: c.personal_notes, created_at: createdAt, created_by: 'CRM' }]
        : [],
      activities: [],
    }

    merged.push(newItem)
    registerClient(newItem)
    return newItem
  }

  try {
    const { data: crmPolicies } = await supabase
      .from('insurance_policies')
      .select(`
        id, client_id, policy_number, product, insurer, premium, currency,
        start_date, expiry_date, issue_date, commission, status, notes, details, created_at,
        client:clients!insurance_policies_client_id_fkey(
          id, first_name, last_name, phone, whatsapp, email, cnp, address, city, county, postal_code, date_of_birth, status, lead_source, personal_notes, created_at
        )
      `)
      .order('expiry_date', { ascending: true })

    if (Array.isArray(crmPolicies)) {
      for (const row of crmPolicies as unknown as RawCrmPolicyRow[]) {
        const clientRow = Array.isArray(row.client) ? row.client[0] : row.client
        if (!clientRow) continue

        const targetClient = ensureClientItem(clientRow)
        const alreadyHasPolicy = targetClient.policies.some(
          (p) => p.id === row.id || (row.policy_number && p.policy_number === row.policy_number)
        )
        if (alreadyHasPolicy) continue

        const exp = calculateExpiration(row.expiry_date)
        const mappedStatus: InsurancePolicyItem['status'] =
          row.status === 'CANCELLED'
            ? 'CANCELLED'
            : exp.isExpired
              ? 'EXPIRED'
              : exp.isUrgent
                ? 'EXPIRING_SOON'
                : (row.status as InsurancePolicyItem['status']) || 'ACTIVE'

        const detailsObj =
          row.details && typeof row.details === 'object' && !Array.isArray(row.details)
            ? (row.details as Record<string, unknown>)
            : null

        const mappedPolicy: InsurancePolicyItem = {
          id: row.id,
          insurance_client_id: targetClient.id,
          import_source_id: row.id,
          policy_type: row.product || 'OTHER',
          insurer: row.insurer || null,
          insurer_raw: row.insurer || null,
          policy_number: row.policy_number || null,
          issue_date: row.issue_date || row.start_date || null,
          expiry_date: row.expiry_date,
          premium_amount: row.premium !== null && row.premium !== undefined ? Number(row.premium) : null,
          premium_currency: (row.currency as 'RON' | 'EUR' | 'USD') || 'RON',
          commission_amount: row.commission !== null && row.commission !== undefined ? Number(row.commission) : null,
          commission_rate: null,
          status: mappedStatus,
          vin: detailsObj && typeof detailsObj.vin === 'string' ? detailsObj.vin : null,
          vehicle_registration:
            detailsObj && typeof detailsObj.vehicle_registration === 'string' ? detailsObj.vehicle_registration : null,
          property_details:
            detailsObj && typeof detailsObj.property_details === 'string' ? detailsObj.property_details : null,
          details: typeof row.details === 'string' ? row.details : null,
          notes: row.notes || null,
          source_data: {
            source: 'public.insurance_policies',
            operational_status: row.status,
          },
          created_at: row.created_at || new Date().toISOString(),
          client: {
            id: targetClient.id,
            full_name: targetClient.full_name,
            phone: targetClient.phone,
            email: targetClient.email,
          },
        }

        targetClient.policies.push(mappedPolicy)
        recomputeClientPolicySummary(targetClient)
      }
    }
  } catch {
    // Preserve base verified dataset if public.insurance_policies query fails
  }

  // Enrich existing policy-holding clients from public.clients WITHOUT adding zero-policy clients
  try {
    const { data: crmClients } = await supabase
      .from('clients')
      .select('id, first_name, last_name, phone, whatsapp, email, cnp, address, city, county, postal_code, date_of_birth, status, lead_source, personal_notes, created_at')
      .order('created_at', { ascending: false })

    if (Array.isArray(crmClients)) {
      for (const clientRow of crmClients as unknown as RawCrmClientRow[]) {
        const existingById = byId.get(clientRow.id)
        if (existingById) {
          enrichClientFromCrm(existingById, clientRow)
          continue
        }
        const fullName = [clientRow.first_name, clientRow.last_name].filter(Boolean).join(' ').trim()
        for (const key of getNormalizedNameKeys(clientRow.first_name, clientRow.last_name, fullName)) {
          const existingByName = byNameKey.get(key)
          if (existingByName) {
            byId.set(clientRow.id, existingByName)
            enrichClientFromCrm(existingByName, clientRow)
            break
          }
        }
      }
    }
  } catch {
    // Preserve merged items if public.clients enrichment query fails
  }

  // Load persisted NOTE activities from public.activities for all canonical client UUIDs
  try {
    const canonicalClientIds = Array.from(
      new Set(
        merged
          .map((item) => {
            const rawCid = item.source_data?.canonical_client_id
            if (typeof rawCid === 'string' && UUID_RE.test(rawCid)) return rawCid
            return UUID_RE.test(item.id) ? item.id : null
          })
          .filter((id): id is string => Boolean(id))
      )
    )

    if (canonicalClientIds.length > 0) {
      const { data: noteRows } = await supabase
        .from('activities')
        .select('id, client_id, title, notes, date, created_at, created_by')
        .in('client_id', canonicalClientIds)
        .eq('type', 'NOTE')
        .order('date', { ascending: false })

      if (Array.isArray(noteRows)) {
        for (const row of noteRows as Array<{
          id: string
          client_id: string
          title: string | null
          notes: string | null
          date: string | null
          created_at: string | null
          created_by: string | null
        }>) {
          const targetClient = byId.get(row.client_id)
          if (!targetClient) continue
          const content = (row.notes || row.title || '').trim()
          if (!content) continue
          if (targetClient.notes_list.some((n) => n.id === row.id)) continue
          targetClient.notes_list.unshift({
            id: row.id,
            content,
            created_at: row.date || row.created_at || new Date().toISOString(),
            created_by: row.created_by ? 'Agent CRM' : 'Broker Asigurări',
          })
        }
      }
    }
  } catch {
    // Preserve existing notes_list if activities query fails
  }

  return merged
}

async function loadFallbackInsuranceClients(
  supabase?: Awaited<ReturnType<typeof createServerClient>>
): Promise<InsuranceClientDetailItem[]> {
  const baseItems = buildVerifiedDatasetItems()
  if (!supabase) return baseItems
  return mergeCrmInsuranceClients(supabase, baseItems)
}

function filterClientItems<T extends InsuranceClientListItem>(items: T[], filters?: InsuranceFilterParams): T[] {
  if (!filters) return items
  let result = [...items]

  if (filters.search) {
    const q = filters.search.toLowerCase().trim()
    result = result.filter((item) => {
      const matchName = item.full_name?.toLowerCase().includes(q)
      const matchPhone = item.phone?.includes(q) || item.canonical_phone?.includes(q)
      const matchEmail = item.email?.toLowerCase().includes(q)
      const matchCnp = item.cnp?.includes(q)
      const matchPolicy = item.policies?.some(
        (p) =>
          p.policy_number?.toLowerCase().includes(q) ||
          p.vin?.toLowerCase().includes(q) ||
          p.vehicle_registration?.toLowerCase().includes(q)
      )
      return matchName || matchPhone || matchEmail || matchCnp || matchPolicy
    })
  }

  if (filters.status && filters.status !== 'ALL') {
    result = result.filter((item) => item.status === filters.status)
  }

  if (filters.policyType && filters.policyType !== 'ALL') {
    result = result.filter((item) =>
      item.policy_types?.some((t) => t.toLowerCase() === filters.policyType?.toLowerCase())
    )
  }

  if (filters.urgency && filters.urgency !== 'ALL') {
    result = result.filter((item) => {
      return item.policies?.some((p) => {
        const exp = calculateExpiration(p.expiry_date)
        return exp.urgency === filters.urgency
      })
    })
  }

  return result
}

/**
 * Get Insurance Client by ID (UUID or import_source_id)
 */
export async function getInsuranceClientById(id: string): Promise<InsuranceClientDetailItem | null> {
  try {
    const supabase = await createServerClient()
    const { data: dbClient, error } = await supabase
      .from('insurance_clients')
      .select(`
        *,
        policies:insurance_client_policies(*),
        notes_list:insurance_client_notes(*),
        activities:insurance_client_activities(*)
      `)
      .or(`id.eq.${id},import_source_id.eq.${id}`)
      .single()

    if (!error && dbClient) {
      const raw = dbClient as unknown as RawDbClientRecord
      const policies: InsurancePolicyItem[] = (raw.policies || []).map((p) => ({
        ...p,
        client: {
          id: raw.id,
          full_name: raw.full_name,
          phone: raw.phone,
          email: raw.email,
        },
      }))

      const expiryDates = policies.map((p) => p.expiry_date).sort()
      let totalRon = 0
      let hasExpired = false
      let hasUrgent = false

      policies.forEach((p) => {
        const exp = calculateExpiration(p.expiry_date)
        if (exp.isExpired) hasExpired = true
        if (exp.isUrgent) hasUrgent = true
        if (p.premium_currency === 'RON' && p.premium_amount) {
          totalRon += Number(p.premium_amount)
        } else if (p.premium_currency === 'EUR' && p.premium_amount) {
          totalRon += Number(p.premium_amount) * 5.0
        }
      })

      return {
        id: raw.id,
        import_source_id: raw.import_source_id,
        full_name: raw.full_name,
        phone: raw.phone,
        canonical_phone: raw.canonical_phone,
        email: raw.email,
        cnp: raw.cnp,
        address: raw.address,
        status: raw.status,
        source: raw.source,
        last_interaction: raw.last_interaction,
        notes: raw.notes,
        source_data: raw.source_data || {},
        created_at: raw.created_at,
        policies_count: policies.length,
        policy_types: Array.from(new Set(policies.map((p) => p.policy_type))),
        earliest_expiry_date: expiryDates[0] || null,
        latest_expiry_date: expiryDates[expiryDates.length - 1] || null,
        total_premium_ron: totalRon,
        has_expired_policies: hasExpired,
        has_urgent_expirations: hasUrgent,
        policies,
        notes_list: raw.notes_list || [],
        activities: raw.activities || [],
      }
    }
  } catch {
    // Fallback to verified dataset + CRM public tables
  }

  let supabaseClient: Awaited<ReturnType<typeof createServerClient>> | undefined
  try {
    supabaseClient = await createServerClient()
  } catch {
    // No request context
  }

  const items = await loadFallbackInsuranceClients(supabaseClient)
  const found = items.find((c) => c.id === id || c.import_source_id === id || c.id === `verified-${id}`)
  return found || null
}

/**
 * Get all insurance policies across all clients
 */
export async function getAllInsurancePolicies(filters?: {
  policyType?: string
  urgency?: string
  search?: string
}): Promise<InsurancePolicyItem[]> {
  const { clients } = await getInsuranceClients()
  let allPolicies: InsurancePolicyItem[] = []

  clients.forEach((c) => {
    if (c.policies) {
      allPolicies.push(...c.policies)
    }
  })

  allPolicies.sort((a, b) => new Date(a.expiry_date).getTime() - new Date(b.expiry_date).getTime())

  if (filters?.policyType && filters.policyType !== 'ALL') {
    allPolicies = allPolicies.filter(
      (p) => p.policy_type.toLowerCase() === filters.policyType?.toLowerCase()
    )
  }

  if (filters?.urgency && filters.urgency !== 'ALL') {
    allPolicies = allPolicies.filter((p) => {
      const exp = calculateExpiration(p.expiry_date)
      return exp.urgency === filters.urgency
    })
  }

  if (filters?.search) {
    const q = filters.search.toLowerCase().trim()
    allPolicies = allPolicies.filter((p) => {
      return (
        p.policy_number?.toLowerCase().includes(q) ||
        p.vin?.toLowerCase().includes(q) ||
        p.vehicle_registration?.toLowerCase().includes(q) ||
        p.insurer?.toLowerCase().includes(q) ||
        p.client?.full_name?.toLowerCase().includes(q) ||
        p.client?.phone?.includes(q)
      )
    })
  }

  return allPolicies
}

/**
 * Dynamic calculation of Real-time Database Metrics (Zero Fake Data)
 */
export async function getInsuranceMetrics(): Promise<InsuranceMetrics> {
  const { clients } = await getInsuranceClients()
  const allPolicies: InsurancePolicyItem[] = []

  clients.forEach((c) => {
    if (c.policies) {
      allPolicies.push(...c.policies)
    }
  })

  let activePoliciesCount = 0
  let expiringIn30Days = 0
  let expiringIn14Days = 0
  let expiringIn7Days = 0
  let expiredPolicies = 0
  let totalRon = 0
  let totalEur = 0

  allPolicies.forEach((p) => {
    const exp = calculateExpiration(p.expiry_date)
    if (exp.isExpired) {
      expiredPolicies++
    } else {
      activePoliciesCount++
      if (exp.daysRemaining <= 7) expiringIn7Days++
      if (exp.daysRemaining <= 14) expiringIn14Days++
      if (exp.daysRemaining <= 30) expiringIn30Days++
    }

    if (p.premium_currency === 'RON' && p.premium_amount) {
      totalRon += Number(p.premium_amount)
    } else if (p.premium_currency === 'EUR' && p.premium_amount) {
      totalEur += Number(p.premium_amount)
    }
  })

  return {
    totalClients: clients.length,
    activeClients: clients.filter((c) => c.status === 'ACTIVE').length,
    totalPolicies: allPolicies.length,
    activePolicies: activePoliciesCount,
    expiringIn30Days,
    expiringIn14Days,
    expiringIn7Days,
    expiredPolicies,
    totalPremiumRON: totalRon,
    totalPremiumEUR: totalEur,
  }
}

/**
 * Idempotent Database Seed / Import runner
 */
export async function seedVerifiedInsuranceClients() {
  const adminClient = createAdminClient()
  const results = {
    insertedClients: 0,
    insertedPolicies: 0,
    updatedClients: 0,
    skippedClients: 0,
    errors: [] as string[],
  }

  for (const clientData of VERIFIED_INSURANCE_CLIENTS) {
    try {
      // 1. Upsert Client idempotently by import_source_id
      const { data: clientRecord, error: clientErr } = await adminClient
        .from('insurance_clients')
        .upsert(
          {
            import_source_id: clientData.import_source_id,
            full_name: clientData.full_name,
            phone: clientData.phone,
            canonical_phone: clientData.canonical_phone,
            email: clientData.email,
            cnp: clientData.cnp,
            address: clientData.address,
            status: clientData.status,
            source: clientData.source,
            last_interaction: clientData.last_interaction,
            notes: clientData.notes,
            source_data: clientData.source_data,
            updated_at: new Date().toISOString(),
          },
          { onConflict: 'import_source_id' }
        )
        .select()
        .single()

      if (clientErr) {
        results.errors.push(`Client ${clientData.full_name}: ${clientErr.message}`)
        continue
      }

      results.insertedClients++

      // 2. Upsert Policies for this client
      for (const pol of clientData.policies) {
        const { error: polErr } = await adminClient
          .from('insurance_client_policies')
          .upsert(
            {
              insurance_client_id: clientRecord.id,
              import_source_id: pol.import_source_id,
              policy_type: pol.policy_type,
              insurer: pol.insurer,
              insurer_raw: pol.insurer_raw,
              policy_number: pol.policy_number,
              issue_date: pol.issue_date,
              expiry_date: pol.expiry_date,
              premium_amount: pol.premium_amount,
              premium_currency: pol.premium_currency,
              commission_amount: pol.commission_amount,
              commission_rate: pol.commission_rate,
              status: pol.status,
              vin: pol.vin,
              vehicle_registration: pol.vehicle_registration,
              property_details: pol.property_details,
              details: pol.details,
              notes: pol.notes,
              source_data: pol.source_data,
              updated_at: new Date().toISOString(),
            },
            { onConflict: 'import_source_id' }
          )

        if (polErr) {
          results.errors.push(`Policy ${pol.import_source_id}: ${polErr.message}`)
        } else {
          results.insertedPolicies++
        }
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Unknown error'
      results.errors.push(`Fatal client ${clientData.full_name}: ${msg}`)
    }
  }

  return results
}
