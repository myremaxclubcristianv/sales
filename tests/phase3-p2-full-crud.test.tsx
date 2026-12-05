import React from 'react'
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { sanitizeAuditMetadata } from '@/lib/db/audit'

const POLICY_UUID = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
const CLIENT_UUID = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'
const PROPERTY_UUID = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc'

let mockDependenciesCount = 0

vi.mock('@/lib/auth/admin-auth', () => ({
  requireAdminSession: vi.fn(async () => ({
    success: true,
    user: { id: 'admin-1', email: 'admin@example.test' },
  })),
}))

vi.mock('@/lib/db/insurance', () => ({
  getInsurancePolicyById: vi.fn(async () => ({ id: POLICY_UUID, product: 'TRAVEL' })),
  updateInsurancePolicy: vi.fn(async (id: string, body: Record<string, unknown>) => ({ id, ...body })),
  deleteInsurancePolicy: vi.fn(async () => undefined),
}))

vi.mock('@/lib/db/follow-ups', () => ({
  updateFollowUp: vi.fn(async (id: string, body: Record<string, unknown>) => ({ id, ...body })),
  completeFollowUp: vi.fn(async (id: string) => ({ id, status: 'COMPLETED' })),
}))

vi.mock('@/lib/db/viewings', () => ({
  getViewingById: vi.fn(async (id: string) => ({ id, status: 'SCHEDULED' })),
  updateViewing: vi.fn(async (id: string, body: Record<string, unknown>) => ({ id, ...body })),
  deleteViewing: vi.fn(async () => undefined),
}))

vi.mock('@/lib/db/properties', () => ({
  getPropertyById: vi.fn(async (id: string) => ({ id, title: 'Apartament' })),
  updateProperty: vi.fn(async (id: string, body: Record<string, unknown>) => ({ id, ...body })),
}))

vi.mock('@/lib/db/clients', () => ({
  getClientById: vi.fn(async (id: string) => ({ id, first_name: 'Test', last_name: 'Client' })),
  updateClient: vi.fn(async (id: string, body: Record<string, unknown>) => ({ id, ...body })),
}))

vi.mock('@/lib/supabase/server', () => ({
  createClient: vi.fn(async () => ({
    from: vi.fn((table: string) => {
      if (table === 'audit_logs') {
        return { insert: vi.fn(async () => ({ error: null })) }
      }
      return {
        select: vi.fn(() => ({
          eq: vi.fn(async () => ({ count: mockDependenciesCount, error: null })),
        })),
        delete: vi.fn(() => ({
          eq: vi.fn(async () => ({ error: null })),
        })),
      }
    }),
  })),
}))

vi.mock('next/link', () => ({
  default: ({ children, href }: { children: React.ReactNode; href: string }) => (
    <a href={href}>{children}</a>
  ),
}))

import { PATCH as policyPatch, DELETE as policyDelete } from '@/app/api/insurance/policies/[id]/route'
import { DELETE as clientDelete } from '@/app/api/clients/[id]/route'
import { DELETE as propertyDelete } from '@/app/api/properties/[id]/route'
import { PATCH as followUpPatch } from '@/app/api/follow-ups/[id]/route'
import { PATCH as viewingPatch } from '@/app/api/viewings/[id]/route'
import { InsuranceClientDetailView } from '@/app/admin/insurance/clients/[id]/InsuranceClientDetailView'

describe('Phase 3 P2: Full CRM CRUD, Archive/Delete Protection & Audit Safety', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockDependenciesCount = 0
  })

  it('redacts CNP and sensitive secrets in audit metadata', () => {
    const clean = sanitizeAuditMetadata({
      cnp: '2900101123456',
      token: 'secret-jwt',
      status: 'ARCHIVED',
    })
    expect(clean.cnp).toBe('[REDACTED]')
    expect(clean.token).toBe('[REDACTED]')
    expect(clean.status).toBe('ARCHIVED')
  })

  it('validates and updates insurance policies via PATCH and protects DELETE with confirmation', async () => {
    const badRes = await policyPatch(
      new Request(`http://localhost/api/insurance/policies/${POLICY_UUID}`, {
        method: 'PATCH',
        body: JSON.stringify({ premium: -10 }),
      }),
      { params: Promise.resolve({ id: POLICY_UUID }) }
    )
    expect(badRes.status).toBe(400)

    const okRes = await policyPatch(
      new Request(`http://localhost/api/insurance/policies/${POLICY_UUID}`, {
        method: 'PATCH',
        body: JSON.stringify({ premium: 120, status: 'ACTIVE', expiry_date: '2027-01-15' }),
      }),
      { params: Promise.resolve({ id: POLICY_UUID }) }
    )
    expect(okRes.status).toBe(200)

    const unconfirmedDel = await policyDelete(
      new Request(`http://localhost/api/insurance/policies/${POLICY_UUID}`, {
        method: 'DELETE',
        body: JSON.stringify({}),
      }),
      { params: Promise.resolve({ id: POLICY_UUID }) }
    )
    expect(unconfirmedDel.status).toBe(400)

    const confirmedDel = await policyDelete(
      new Request(`http://localhost/api/insurance/policies/${POLICY_UUID}`, {
        method: 'DELETE',
        body: JSON.stringify({ confirmDelete: 'DELETE' }),
      }),
      { params: Promise.resolve({ id: POLICY_UUID }) }
    )
    expect(confirmedDel.status).toBe(200)
  })

  it('blocks permanent client deletion with 409 Conflict when dependent records exist', async () => {
    mockDependenciesCount = 2
    const blockedRes = await clientDelete(
      new Request(`http://localhost/api/clients/${CLIENT_UUID}`, {
        method: 'DELETE',
        body: JSON.stringify({ confirmDelete: 'DELETE' }),
      }),
      { params: Promise.resolve({ id: CLIENT_UUID }) }
    )
    expect(blockedRes.status).toBe(409)

    mockDependenciesCount = 0
    const okRes = await clientDelete(
      new Request(`http://localhost/api/clients/${CLIENT_UUID}`, {
        method: 'DELETE',
        body: JSON.stringify({ confirmDelete: 'DELETE' }),
      }),
      { params: Promise.resolve({ id: CLIENT_UUID }) }
    )
    expect(okRes.status).toBe(200)
  })

  it('blocks permanent property deletion with 409 Conflict when viewings/offers/tasks exist', async () => {
    mockDependenciesCount = 1
    const blockedRes = await propertyDelete(
      new Request(`http://localhost/api/properties/${PROPERTY_UUID}`, { method: 'DELETE' }),
      { params: Promise.resolve({ id: PROPERTY_UUID }) }
    )
    expect(blockedRes.status).toBe(409)

    mockDependenciesCount = 0
    const okRes = await propertyDelete(
      new Request(`http://localhost/api/properties/${PROPERTY_UUID}`, { method: 'DELETE' }),
      { params: Promise.resolve({ id: PROPERTY_UUID }) }
    )
    expect(okRes.status).toBe(200)
  })

  it('enforces allowlisted status validation on follow-ups and viewings PATCH', async () => {
    const badFollowUp = await followUpPatch(
      new Request('http://localhost/api/follow-ups/f-1', {
        method: 'PATCH',
        body: JSON.stringify({ status: 'HACKED' }),
      }),
      { params: Promise.resolve({ id: 'f-1' }) }
    )
    expect(badFollowUp.status).toBe(400)

    const badViewing = await viewingPatch(
      new Request('http://localhost/api/viewings/v-1', {
        method: 'PATCH',
        body: JSON.stringify({ status: 'INVALID' }),
      }),
      { params: Promise.resolve({ id: 'v-1' }) }
    )
    expect(badViewing.status).toBe(400)
  })

  it('allows editing an insurance policy in InsuranceClientDetailView and updates UI on 200', async () => {
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ id: POLICY_UUID }), { status: 200 }))
    vi.stubGlobal('fetch', fetchMock)

    render(
      <InsuranceClientDetailView
        client={{
          id: CLIENT_UUID,
          import_source_id: CLIENT_UUID,
          full_name: 'Test Client',
          phone: '0700111222',
          canonical_phone: '0700111222',
          email: null,
          cnp: null,
          address: null,
          status: 'ACTIVE',
          source: 'GENERALI_CRM',
          last_interaction: null,
          notes: null,
          source_data: { canonical_client_id: CLIENT_UUID },
          created_at: '2026-12-01T00:00:00Z',
          policies_count: 1,
          policy_types: ['TRAVEL'],
          earliest_expiry_date: '2026-11-03',
          latest_expiry_date: '2026-11-03',
          total_premium_ron: 102,
          has_expired_policies: true,
          has_urgent_expirations: false,
          policies: [
            {
              id: POLICY_UUID,
              insurance_client_id: CLIENT_UUID,
              import_source_id: POLICY_UUID,
              policy_type: 'TRAVEL',
              insurer: 'Generali',
              insurer_raw: 'Generali',
              policy_number: '3000019657555',
              issue_date: '2026-10-28',
              expiry_date: '2026-11-03',
              premium_amount: 102,
              premium_currency: 'RON',
              commission_amount: null,
              commission_rate: null,
              status: 'EXPIRED',
              vin: null,
              vehicle_registration: null,
              property_details: null,
              details: null,
              notes: 'Notă test',
              source_data: {},
              created_at: '2026-12-01T00:00:00Z',
            },
          ],
          notes_list: [],
          activities: [],
        }}
      />
    )

    fireEvent.click(screen.getByLabelText('Editează polița 3000019657555'))
    const premiumInput = screen.getByDisplayValue('102')
    fireEvent.change(premiumInput, { target: { value: '150' } })
    fireEvent.click(screen.getByRole('button', { name: 'Salvează Polița' }))

    await waitFor(() => {
      expect(screen.getByText('150 RON')).toBeTruthy()
    })
    expect(fetchMock).toHaveBeenCalledWith(
      `/api/insurance/policies/${POLICY_UUID}`,
      expect.objectContaining({ method: 'PATCH' })
    )
  })
})
