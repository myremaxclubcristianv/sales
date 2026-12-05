import { createClient as createServerClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import type { Database } from '@/types'

type InsurancePolicyInsert = Database['public']['Tables']['insurance_policies']['Insert']
type InsurancePolicyUpdate = Database['public']['Tables']['insurance_policies']['Update']
type InsuranceOpportunityInsert = Database['public']['Tables']['insurance_opportunities']['Insert']
type InsuranceOpportunityUpdate = Database['public']['Tables']['insurance_opportunities']['Update']
type InsuranceClaimInsert = Database['public']['Tables']['insurance_claims']['Insert']
type InsuranceClaimUpdate = Database['public']['Tables']['insurance_claims']['Update']

export interface PolicyFilterParams {
  clientId?: string
  status?: string
  product?: string
  insurer?: string
  source?: string
  expiringInDays?: number
}

import { getAllInsurancePolicies } from '@/lib/db/insurance-isolated'
import { normalizeDateToISO } from '@/lib/utils/insurance-dates'

export interface UnifiedInsurancePolicyRow {
  id: string
  client_id: string
  policy_number: string | null
  product: string
  insurer: string
  premium: number | null
  currency: string
  start_date: string | null
  expiry_date: string
  issue_date: string | null
  status: string
  documents?: Record<string, unknown> | null
  notes: string | null
  renewal_follow_up_id?: string | null
  created_at: string
  updated_at?: string
  vehicle_id?: string | null
  client_property_id?: string | null
  commission?: number | null
  details?: string | null
  client?: {
    id?: string
    first_name?: string | null
    last_name?: string | null
    phone?: string | null
    email?: string | null
    preferred_communication?: string | null
    lead_source?: string | null
  } | null
  vehicle?: {
    id: string
    vin: string
    make: string
    model: string
    year: number | null
    plate_number: string | null
  } | null
  property?: {
    id: string
    property_type: string
    address: string
    city: string | null
    county: string | null
  } | null
}

interface CrmClientRecord {
  id: string
  first_name: string | null
  last_name: string | null
  phone: string | null
  email: string | null
  preferred_communication?: string | null
  lead_source?: string | null
}

export async function getInsurancePolicies(filters?: PolicyFilterParams): Promise<UnifiedInsurancePolicyRow[]> {
  const supabase = await createServerClient()
  const query = supabase
    .from('insurance_policies')
    .select(`
      *,
      client:clients!insurance_policies_client_id_fkey (
        id,
        first_name,
        last_name,
        phone,
        email,
        preferred_communication,
        lead_source
      ),
      vehicle:client_vehicles (
        id,
        vin,
        make,
        model,
        year,
        plate_number
      ),
      property:client_properties (
        id,
        property_type,
        address,
        city,
        county
      )
    `)
    .order('expiry_date', { ascending: true })

  let dbPolicies: UnifiedInsurancePolicyRow[] = []
  try {
    const { data: dbData } = await query
    dbPolicies = (dbData || []) as unknown as UnifiedInsurancePolicyRow[]
  } catch {
    dbPolicies = []
  }

  // Fetch isolated verified policies
  const isolatedPolicies = await getAllInsurancePolicies().catch(() => [])

  // Fetch CRM clients for accurate client_id association
  let allClients: CrmClientRecord[] = []
  try {
    const { data: clientsData } = await supabase
      .from('clients')
      .select('id, first_name, last_name, phone, email, preferred_communication, lead_source')
    allClients = (clientsData || []) as unknown as CrmClientRecord[]
  } catch {
    allClients = []
  }

  const dbPolicyNumbers = new Set(
    dbPolicies.map((p) => p.policy_number).filter(Boolean)
  )

  const unified: UnifiedInsurancePolicyRow[] = [...dbPolicies]


  isolatedPolicies.forEach((p) => {
    if (p.policy_number && dbPolicyNumbers.has(p.policy_number)) {
      return
    }

    const isAndraOrStoicescu =
      p.client?.full_name?.toLowerCase().includes('millet') ||
      p.client?.full_name?.toLowerCase().includes('stoicescu')
    if (isAndraOrStoicescu) {
      return
    }

    const pFullName = (p.client?.full_name || '').toLowerCase().trim()
    const matchingClient = (allClients || []).find((c) => {
      const cFullName = `${c.first_name || ''} ${c.last_name || ''}`.toLowerCase().trim()
      return (
        cFullName === pFullName ||
        cFullName.includes(pFullName) ||
        pFullName.includes(cFullName)
      )
    })

    let rawStart: string | null = null
    if (p.source_data && (p.source_data as Record<string, unknown>).start_date) {
      rawStart = (p.source_data as Record<string, unknown>).start_date as string
    }
    if (!rawStart) {
      rawStart = p.issue_date || null
    }

    const startDate = normalizeDateToISO(rawStart)
    const expiryDate = normalizeDateToISO(p.expiry_date) || p.expiry_date
    const issueDate = normalizeDateToISO(p.issue_date || rawStart) || startDate
    const clientId = matchingClient?.id || p.insurance_client_id || ''

    const normProduct =
      p.policy_type === 'PAD' || p.policy_type === 'EUROCASA'
        ? 'HOME'
        : p.policy_type === 'Travel'
        ? 'OTHER'
        : p.policy_type

    unified.push({
      id: p.id,
      client_id: clientId,
      policy_number: p.policy_number,
      product: normProduct,
      insurer: p.insurer || 'Generali',
      premium: p.premium_amount,
      currency: p.premium_currency || 'RON',
      start_date: startDate,
      expiry_date: expiryDate,
      issue_date: issueDate,
      status: p.status || 'ACTIVE',
      documents: null,
      notes: p.notes,
      renewal_follow_up_id: null,
      created_at: p.created_at,
      updated_at: p.created_at,
      vehicle_id: null,
      client_property_id: null,
      commission: p.commission_amount || 0,
      details:
        p.details ||
        (p.property_details
          ? `${p.policy_type} - ${p.property_details}`
          : p.vehicle_registration
          ? `${p.policy_type} - ${p.vehicle_registration}`
          : p.policy_type),
      client: matchingClient
        ? {
            id: matchingClient.id,
            first_name: matchingClient.first_name,
            last_name: matchingClient.last_name,
            phone: matchingClient.phone,
            email: matchingClient.email,
            preferred_communication: matchingClient.preferred_communication,
            lead_source: matchingClient.lead_source,
          }
        : p.client
        ? {
            id: p.insurance_client_id,
            first_name: p.client.full_name,
            last_name: '',
            phone: p.client.phone,
            email: p.client.email,
            preferred_communication: 'whatsapp',
            lead_source: 'GENERALI_CRM',
          }
        : null,
      vehicle: p.vin
        ? {
            id: `veh-${p.id}`,
            vin: p.vin,
            make: '',
            model: '',
            year: null,
            plate_number: p.vehicle_registration,
          }
        : null,
      property: p.property_details
        ? {
            id: `prop-${p.id}`,
            property_type: 'apartment',
            address: p.property_details,
            city: 'Bucuresti',
            county: null,
          }
        : null,
    })
  })

  // Apply filters
  let filtered = unified

  if (filters?.clientId) {
    filtered = filtered.filter((p) => p.client_id === filters.clientId)
  }
  if (filters?.status) {
    filtered = filtered.filter((p) => p.status === filters.status)
  }
  if (filters?.product) {
    filtered = filtered.filter(
      (p) => p.product?.toLowerCase() === filters.product?.toLowerCase()
    )
  }
  if (filters?.insurer) {
    filtered = filtered.filter(
      (p) => p.insurer?.toLowerCase() === filters.insurer?.toLowerCase()
    )
  }
  if (filters?.expiringInDays !== undefined) {
    const todayStr = new Date().toISOString().split('T')[0]
    const target = new Date()
    target.setDate(target.getDate() + filters.expiringInDays)
    const targetStr = target.toISOString().split('T')[0]

    filtered = filtered.filter(
      (p) => p.expiry_date >= todayStr && p.expiry_date <= targetStr
    )
  }

  filtered.sort((a, b) =>
    (a.expiry_date || '').localeCompare(b.expiry_date || '')
  )

  return filtered
}


export async function getInsurancePolicyById(id: string) {
  const supabase = await createServerClient()
  const { data, error } = await supabase
    .from('insurance_policies')
    .select(`
      *,
      client:clients!insurance_policies_client_id_fkey (
        id,
        first_name,
        last_name,
        phone,
        email,
        preferred_communication,
        lead_source
      ),
      vehicle:client_vehicles (
        id,
        vin,
        make,
        model,
        year,
        plate_number,
        fuel_type,
        engine_capacity,
        power_hp,
        value,
        details
      ),
      property:client_properties (
        id,
        property_type,
        address,
        city,
        county,
        surface_sqm,
        property_value,
        insured_value,
        construction_year,
        details
      )
    `)
    .eq('id', id)
    .single()

  if (error) throw error
  return data
}

export async function createInsurancePolicy(policy: InsurancePolicyInsert) {
  try {
    const admin = createAdminClient()
    const { data, error } = await admin
      .from('insurance_policies')
      .insert(policy)
      .select()
      .single()

    if (!error && data) return data
    if (error) throw error
  } catch (adminErr) {
    console.warn('[createInsurancePolicy] Admin client insert fallback:', adminErr)
  }

  const supabase = await createServerClient()
  const { data, error } = await supabase
    .from('insurance_policies')
    .insert(policy)
    .select()
    .single()

  if (error) throw error
  return data
}

export async function updateInsurancePolicy(id: string, policy: InsurancePolicyUpdate) {
  const supabase = await createServerClient()
  const { data, error } = await supabase
    .from('insurance_policies')
    .update(policy)
    .eq('id', id)
    .select()
    .single()

  if (error) throw error
  return data
}

export async function deleteInsurancePolicy(id: string) {
  const supabase = await createServerClient()
  const { error } = await supabase
    .from('insurance_policies')
    .delete()
    .eq('id', id)

  if (error) throw error
  return true
}

// Client Vehicles
export async function getClientVehicles(clientId: string) {
  const supabase = await createServerClient()
  const { data, error } = await supabase
    .from('client_vehicles')
    .select('*')
    .eq('client_id', clientId)
    .order('created_at', { ascending: false })

  if (error) throw error
  return data || []
}

// Client Properties
export async function getClientProperties(clientId: string) {
  const supabase = await createServerClient()
  const { data, error } = await supabase
    .from('client_properties')
    .select('*')
    .eq('client_id', clientId)
    .order('created_at', { ascending: false })

  if (error) throw error
  return data || []
}

// Claims
export async function getInsuranceClaims(clientId?: string) {
  const supabase = await createServerClient()
  let query = supabase
    .from('insurance_claims')
    .select(`
      *,
      policy:insurance_policies (
        id,
        policy_number,
        product,
        insurer
      ),
      client:clients (
        id,
        first_name,
        last_name
      )
    `)
    .order('incident_date', { ascending: false })

  if (clientId) {
    query = query.eq('client_id', clientId)
  }

  const { data, error } = await query
  if (error) throw error
  return data || []
}

export async function createInsuranceClaim(claim: InsuranceClaimInsert) {
  const supabase = await createServerClient()
  const { data, error } = await supabase
    .from('insurance_claims')
    .insert(claim)
    .select()
    .single()

  if (error) throw error
  return data
}

export async function updateInsuranceClaim(id: string, claim: InsuranceClaimUpdate) {
  const supabase = await createServerClient()
  const { data, error } = await supabase
    .from('insurance_claims')
    .update(claim)
    .eq('id', id)
    .select()
    .single()

  if (error) throw error
  return data
}

// Opportunities
export async function getInsuranceOpportunities(clientId?: string) {
  const supabase = await createServerClient()
  let query = supabase
    .from('insurance_opportunities')
    .select(`
      *,
      client:clients!insurance_opportunities_client_id_fkey (
        id,
        first_name,
        last_name,
        phone,
        email
      )
    `)
    .order('created_at', { ascending: false })

  if (clientId) {
    query = query.eq('client_id', clientId)
  }

  const { data, error } = await query
  if (error) throw error
  return data || []
}

export async function createInsuranceOpportunity(opp: InsuranceOpportunityInsert) {
  const supabase = await createServerClient()
  const { data, error } = await supabase
    .from('insurance_opportunities')
    .insert(opp)
    .select()
    .single()

  if (error) throw error
  return data
}

export async function updateInsuranceOpportunity(id: string, opp: InsuranceOpportunityUpdate) {
  const supabase = await createServerClient()
  const { data, error } = await supabase
    .from('insurance_opportunities')
    .update(opp)
    .eq('id', id)
    .select()
    .single()

  if (error) throw error
  return data
}

// Full Atomic Creation
export async function createInsuranceClientFull(payload: Record<string, unknown>) {
  const supabase = createAdminClient()
  const { data, error } = await supabase.rpc('create_insurance_client_full', { payload })

  if (error) throw error
  return data as {
    success: boolean
    client_id: string
    policy_id: string | null
    vehicle_id: string | null
    property_id: string | null
    opportunity_id: string | null
    activity_id: string | null
    follow_up_id: string | null
    claim_id: string | null
  }
}
