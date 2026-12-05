import React from 'react'
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen } from '@testing-library/react'

const CLIENT_ID = '046217c8-d0d5-42a0-88c0-f988ac375f85'
const POLICY_ID = 'f5a94a89-b15d-4b99-8285-2283ed2dff0e'

const mockGherguClientRow = {
  id: CLIENT_ID,
  first_name: 'Ghergu',
  last_name: 'Celina',
  phone: '770255146',
  email: 'celinaghergu@gmail.com',
  status: 'ACTIVE',
  lead_source: 'GENERALI_CRM',
  personal_notes: null,
  created_at: '2026-11-29T10:00:00.000Z',
}

const mockGherguPolicyRow = {
  id: POLICY_ID,
  client_id: CLIENT_ID,
  policy_number: '3000019657555',
  product: 'TRAVEL',
  insurer: 'Generali',
  premium: '102.00',
  currency: 'RON',
  start_date: '2026-10-28',
  expiry_date: '2026-11-03',
  issue_date: '2026-10-28',
  commission: null,
  status: 'EXPIRED',
  notes: 'Registru sursă: status sursă ACTIV; Observații: NR POLITA 3000019657555',
  details: null,
  created_at: '2026-12-05T10:00:00.000Z',
  client: mockGherguClientRow,
}

const mockDuplicateVerifiedClientRow = {
  id: 'existing-andra-uuid',
  first_name: 'Andra',
  last_name: 'Millet',
  phone: '0700000000',
  email: null,
  status: 'ACTIVE',
  lead_source: 'GENERALI_CRM',
  personal_notes: null,
  created_at: '2026-11-01T10:00:00.000Z',
}

function createMockSupabase() {
  return {
    from: vi.fn((table: string) => {
      if (table === 'insurance_clients') {
        const chain = {
          select: vi.fn(() => chain),
          order: vi.fn(async () => ({
            data: null,
            error: { code: 'PGRST205', message: 'Could not find the table public.insurance_clients' },
          })),
          eq: vi.fn(() => chain),
          single: vi.fn(async () => ({
            data: null,
            error: { code: 'PGRST205', message: 'Could not find the table public.insurance_clients' },
          })),
        }
        return chain
      }

      if (table === 'insurance_policies') {
        const chain = {
          select: vi.fn(() => chain),
          order: vi.fn(async () => ({
            data: [mockGherguPolicyRow],
            error: null,
          })),
        }
        return chain
      }

      if (table === 'clients') {
        const chain = {
          select: vi.fn(() => chain),
          eq: vi.fn(() => chain),
          order: vi.fn(async () => ({
            data: [mockGherguClientRow, mockDuplicateVerifiedClientRow],
            error: null,
          })),
        }
        return chain
      }

      return {
        select: vi.fn(() => ({
          order: vi.fn(async () => ({ data: [], error: null })),
        })),
      }
    }),
  }
}

vi.mock('@/lib/supabase/server', () => ({
  createClient: vi.fn(async () => createMockSupabase()),
}))

vi.mock('next/link', () => ({
  default: ({ children, href }: { children: React.ReactNode; href: string }) => (
    <a href={href}>{children}</a>
  ),
}))

import {
  getInsuranceClients,
  getInsuranceClientById,
  getAllInsurancePolicies,
  getInsuranceMetrics,
} from '@/lib/db/insurance-isolated'
import { InsuranceClientDetailView } from '@/app/admin/insurance/clients/[id]/InsuranceClientDetailView'

describe('Ghergu Celina Insurance UI visibility regression', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('includes Ghergu Celina as ACTIVE in getInsuranceClients when insurance_clients table is missing', async () => {
    const result = await getInsuranceClients()
    const ghergu = result.clients.find((c) => c.id === CLIENT_ID)

    expect(ghergu).toBeDefined()
    expect(ghergu?.full_name).toBe('Ghergu Celina')
    expect(ghergu?.status).toBe('ACTIVE')
    expect(ghergu?.policies_count).toBe(1)
    expect(ghergu?.policy_types).toEqual(['TRAVEL'])
    expect(ghergu?.total_premium_ron).toBe(102)
  })

  it('finds Ghergu Celina via search queries by name, phone, and email', async () => {
    for (const query of ['Ghergu', 'Celina', '770255146', 'celinaghergu']) {
      const { clients } = await getInsuranceClients({ search: query })
      expect(clients.some((c) => c.id === CLIENT_ID)).toBe(true)
    }
  })

  it('does not create duplicate client entries for existing verified clients', async () => {
    const { clients } = await getInsuranceClients()
    const gherguMatches = clients.filter((c) => c.id === CLIENT_ID || c.full_name.toLowerCase() === 'ghergu celina')
    const andraMatches = clients.filter((c) => c.full_name.toLowerCase() === 'andra millet')

    expect(gherguMatches).toHaveLength(1)
    expect(andraMatches).toHaveLength(1)
    expect(clients.length).toBeGreaterThan(1)
  })

  it('resolves Ghergu Celina and her Travel policy in getInsuranceClientById', async () => {
    const client = await getInsuranceClientById(CLIENT_ID)

    expect(client).not.toBeNull()
    expect(client?.id).toBe(CLIENT_ID)
    expect(client?.policies).toHaveLength(1)

    const policy = client!.policies[0]
    expect(policy.id).toBe(POLICY_ID)
    expect(policy.policy_type).toBe('TRAVEL')
    expect(policy.insurer).toBe('Generali')
    expect(policy.policy_number).toBe('3000019657555')
    expect(policy.premium_amount).toBe(102)
    expect(policy.premium_currency).toBe('RON')
    expect(policy.commission_amount).toBeNull()
    expect(policy.status).toBe('EXPIRED')
    expect(policy.notes).toContain('status sursă ACTIV')
  })

  it('exposes Travel policy 3000019657555 in getAllInsurancePolicies and insurance metrics', async () => {
    const policies = await getAllInsurancePolicies({ policyType: 'TRAVEL' })
    const travelPolicy = policies.find((p) => p.policy_number === '3000019657555')

    expect(travelPolicy).toBeDefined()
    expect(travelPolicy?.client?.full_name).toBe('Ghergu Celina')
    expect(travelPolicy?.status).toBe('EXPIRED')
    expect(travelPolicy?.commission_amount).toBeNull()

    const metrics = await getInsuranceMetrics()
    expect(metrics.totalClients).toBeGreaterThanOrEqual(2)
    expect(metrics.totalPolicies).toBeGreaterThanOrEqual(2)
  })

  it('renders Ghergu Celina and her Travel policy cleanly in InsuranceClientDetailView', async () => {
    const client = await getInsuranceClientById(CLIENT_ID)
    expect(client).not.toBeNull()

    render(<InsuranceClientDetailView client={client!} />)

    expect(screen.getByText('Ghergu Celina')).toBeTruthy()
    expect(screen.getByText('TRAVEL')).toBeTruthy()
    expect(screen.getByText('Generali')).toBeTruthy()
    expect(screen.getByText('Nr: 3000019657555')).toBeTruthy()
    expect(screen.getByText('102 RON')).toBeTruthy()
    expect(screen.getByText(/Registru sursă: status sursă ACTIV/)).toBeTruthy()
    // NULL commission must render as '—', not '0 RON'
    expect(screen.queryByText('0 RON')).toBeNull()
  })
})
