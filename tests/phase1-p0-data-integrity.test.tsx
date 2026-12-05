import React from 'react'
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { NextRequest } from 'next/server'

const CLIENT_WITH_POLICY_ID = '11111111-1111-4111-8111-111111111111'
const ZERO_POLICY_CLIENT_ID = '22222222-2222-4222-8222-222222222222'
const EXPIRED_POLICY_ID = '33333333-3333-4333-8333-333333333333'
const NOTE_ID = '44444444-4444-4444-8444-444444444444'
const SYNTHETIC_CNP = '2900101123456'

const clientWithPolicyRow = {
  id: CLIENT_WITH_POLICY_ID,
  first_name: 'Test',
  last_name: 'ClientPolicy',
  phone: '0700111222',
  whatsapp: null,
  email: 'policy.client@example.test',
  cnp: SYNTHETIC_CNP,
  address: 'Str. Test 10',
  city: 'București',
  county: 'Sector 1',
  postal_code: '010101',
  date_of_birth: '1990-01-01',
  status: 'ACTIVE',
  lead_source: 'GENERALI_CRM',
  personal_notes: 'Notă inițială CRM',
  created_at: '2026-11-01T10:00:00.000Z',
}

const zeroPolicyClientRow = {
  id: ZERO_POLICY_CLIENT_ID,
  first_name: 'Zero',
  last_name: 'Policy',
  phone: '0700333444',
  whatsapp: null,
  email: 'zero.policy@example.test',
  cnp: null,
  address: null,
  city: null,
  county: null,
  postal_code: null,
  date_of_birth: null,
  status: 'ACTIVE',
  lead_source: 'GENERALI_CRM',
  personal_notes: null,
  created_at: '2026-11-02T10:00:00.000Z',
}

const expiredPolicyRow = {
  id: EXPIRED_POLICY_ID,
  client_id: CLIENT_WITH_POLICY_ID,
  policy_number: 'POL-TEST-001',
  product: 'TRAVEL',
  insurer: 'Generali',
  premium: '102.00',
  currency: 'RON',
  start_date: '2026-10-28',
  expiry_date: '2026-11-03',
  issue_date: '2026-10-28',
  commission: null,
  status: 'EXPIRED',
  notes: 'Registru sursă: status sursă ACTIV',
  details: null,
  created_at: '2026-11-01T10:00:00.000Z',
  client: clientWithPolicyRow,
}

const persistedActivityNoteRow = {
  id: NOTE_ID,
  client_id: CLIENT_WITH_POLICY_ID,
  title: 'Notiță rapidă',
  notes: 'Notă persistentă verificată din activities',
  date: '2026-12-05T12:00:00.000Z',
  created_at: '2026-12-05T12:00:00.000Z',
  created_by: '55555555-5555-4555-8555-555555555555',
}

function createMockSupabase() {
  return {
    auth: {
      getUser: vi.fn(async () => ({
        data: { user: { id: 'admin-1', email: 'admin@example.test' } },
        error: null,
      })),
    },
    from: vi.fn((table: string) => {
      if (table === 'insurance_clients') {
        const chain = {
          select: vi.fn(() => chain),
          order: vi.fn(async () => ({
            data: null,
            error: { code: 'PGRST205', message: 'Missing table' },
          })),
          eq: vi.fn(() => chain),
          single: vi.fn(async () => ({
            data: null,
            error: { code: 'PGRST205', message: 'Missing table' },
          })),
        }
        return chain
      }
      if (table === 'insurance_policies') {
        const chain = {
          select: vi.fn(() => chain),
          order: vi.fn(async () => ({ data: [expiredPolicyRow], error: null })),
        }
        return chain
      }
      if (table === 'clients') {
        const chain = {
          select: vi.fn(() => chain),
          order: vi.fn(async () => ({
            data: [clientWithPolicyRow, zeroPolicyClientRow],
            error: null,
          })),
        }
        return chain
      }
      if (table === 'activities') {
        const chain = {
          select: vi.fn(() => chain),
          in: vi.fn(() => chain),
          eq: vi.fn(() => chain),
          order: vi.fn(async () => ({ data: [persistedActivityNoteRow], error: null })),
        }
        return chain
      }
      return {
        select: vi.fn(() => ({
          order: vi.fn(async () => ({ data: [], error: null })),
          or: vi.fn(() => ({ limit: vi.fn(async () => ({ data: [], error: null })) })),
        })),
      }
    }),
  }
}

vi.mock('@/lib/supabase/server', () => ({
  createClient: vi.fn(async () => createMockSupabase()),
}))

vi.mock('@/lib/auth/admin-auth', () => ({
  requireAdminSession: vi.fn(async () => ({
    success: true,
    user: { id: '55555555-5555-4555-8555-555555555555', email: 'admin@example.test' },
  })),
}))

vi.mock('@/lib/supabase/admin', () => ({
  createAdminClient: vi.fn(() => ({
    from: vi.fn((table: string) => {
      if (table === 'clients') {
        return {
          select: vi.fn(() => ({
            or: vi.fn(() => ({
              limit: vi.fn(async () => ({
                data: [clientWithPolicyRow],
                error: null,
              })),
            })),
          })),
        }
      }
      return {
        select: vi.fn(() => ({
          or: vi.fn(() => ({ limit: vi.fn(async () => ({ data: [], error: null })) })),
        })),
      }
    }),
  })),
}))

vi.mock('@/lib/db/chestertons-requests', () => ({
  getChestertonsRequests: vi.fn(async () => ({ requests: [], totalCount: 0 })),
}))

vi.mock('@/lib/db/clients', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/db/clients')>()
  return {
    ...actual,
    checkDuplicateClients: vi.fn(async () => [clientWithPolicyRow]),
  }
})

vi.mock('next/link', () => ({
  default: ({ children, href }: { children: React.ReactNode; href: string }) => (
    <a href={href}>{children}</a>
  ),
}))

import {
  getInsuranceClients,
  getInsuranceClientById,
  getInsuranceMetrics,
  mergeCrmInsuranceClients,
  type InsuranceClientDetailItem,
} from '@/lib/db/insurance-isolated'
import { InsuranceClientDetailView } from '@/app/admin/insurance/clients/[id]/InsuranceClientDetailView'
import { GET as searchGet } from '@/app/api/search/route'
import { POST as checkDuplicatesPost } from '@/app/api/clients/check-duplicates/route'

describe('Phase 1 P0 Data Integrity & Functional Verification', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.restoreAllMocks()
  })

  it('P0.1: projects canonical CNP and formatted address into Insurance client profile', async () => {
    const client = await getInsuranceClientById(CLIENT_WITH_POLICY_ID)
    expect(client).not.toBeNull()
    expect(client?.cnp).toBe(SYNTHETIC_CNP)
    expect(client?.address).toContain('Str. Test 10')
    expect(client?.address).toContain('București')
    expect(client?.source_data?.canonical_client_id).toBe(CLIENT_WITH_POLICY_ID)
  })

  it('P0.1: NULL projections never overwrite non-empty fields and conflicts are flagged without silent overwrite', async () => {
    const base: InsuranceClientDetailItem[] = [
      {
        id: 'verified-custom-1',
        import_source_id: 'verified-custom-1',
        full_name: 'Test ClientPolicy',
        phone: '0799888777',
        canonical_phone: '0799888777',
        email: 'existing@example.test',
        cnp: null,
        address: 'Adresă Existenta',
        status: 'ACTIVE',
        source: 'EXCEL',
        last_interaction: '2026-01-01T00:00:00.000Z',
        notes: null,
        source_data: {},
        created_at: '2026-01-01T00:00:00.000Z',
        policies_count: 1,
        policy_types: ['TRAVEL'],
        earliest_expiry_date: '2026-11-03',
        latest_expiry_date: '2026-11-03',
        total_premium_ron: 102,
        has_expired_policies: true,
        has_urgent_expirations: false,
        policies: [],
        notes_list: [],
        activities: [],
      },
    ]

    const merged = await mergeCrmInsuranceClients(createMockSupabase(), base)
    const item = merged.find((c) => c.id === 'verified-custom-1')
    expect(item?.cnp).toBe(SYNTHETIC_CNP)
    expect(item?.address).toBe('Adresă Existenta')
    expect(item?.phone).toBe('0799888777')
    expect(item?.source_data?.identity_conflict).toBe(true)
  })

  it('P0.1: protects CNP in /api/search and masks CNP in /api/clients/check-duplicates', async () => {
    const searchReq = new NextRequest('http://localhost/api/search?q=ClientPolicy')
    const searchRes = await searchGet(searchReq)
    const searchJson = await searchRes.json()
    expect(searchRes.status).toBe(200)
    expect(JSON.stringify(searchJson)).not.toContain(SYNTHETIC_CNP)
    expect(JSON.stringify(searchJson)).not.toContain('CNP:')

    const dupReq = new Request('http://localhost/api/clients/check-duplicates', {
      method: 'POST',
      body: JSON.stringify({ name: 'Test ClientPolicy' }),
    })
    const dupRes = await checkDuplicatesPost(dupReq)
    const dupJson = await dupRes.json()
    expect(dupRes.status).toBe(200)
    expect(dupJson.duplicates[0].cnp).toBe('•••••••••••••')
  })

  it('P0.2: loads persisted NOTE rows from public.activities and persists new notes via /api/clients/[id]/notes', async () => {
    const client = await getInsuranceClientById(CLIENT_WITH_POLICY_ID)
    expect(client?.notes_list.some((n) => n.id === NOTE_ID)).toBe(true)
    expect(client?.notes_list.some((n) => n.content === 'Notă inițială CRM')).toBe(true)

    const fetchMock = vi.fn(async () =>
      new Response(
        JSON.stringify({
          note: {
            id: '66666666-6666-4666-8666-666666666666',
            notes: 'Notă nouă salvată în DB',
            date: '2026-12-05T14:00:00.000Z',
            created_by: '55555555-5555-4555-8555-555555555555',
          },
        }),
        { status: 201 }
      )
    )
    vi.stubGlobal('fetch', fetchMock)

    render(<InsuranceClientDetailView client={client!} />)
    fireEvent.click(screen.getByText(/Note & Observații/))

    const textarea = screen.getByPlaceholderText(/Scrie o notă/)
    fireEvent.change(textarea, { target: { value: 'Notă nouă salvată în DB' } })
    fireEvent.click(screen.getByRole('button', { name: 'Salvează Nota' }))

    await waitFor(() => {
      expect(screen.getByText('Notă nouă salvată în DB')).toBeTruthy()
      expect(screen.getByText('Notița a fost salvată în baza de date.')).toBeTruthy()
    })
    expect(fetchMock).toHaveBeenCalledWith(
      `/api/clients/${CLIENT_WITH_POLICY_ID}/notes`,
      expect.objectContaining({ method: 'POST' })
    )
  })

  it('P0.2: shows explicit error and preserves textarea when note persistence fails', async () => {
    const client = await getInsuranceClientById(CLIENT_WITH_POLICY_ID)
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response(JSON.stringify({ error: 'Eroare RLS' }), { status: 500 }))
    )

    render(<InsuranceClientDetailView client={client!} />)
    fireEvent.click(screen.getByText(/Note & Observații/))

    const textarea = screen.getByPlaceholderText(/Scrie o notă/) as HTMLTextAreaElement
    fireEvent.change(textarea, { target: { value: 'Notă care nu trebuie pierdută' } })
    fireEvent.click(screen.getByRole('button', { name: 'Salvează Nota' }))

    await waitFor(() => {
      expect(screen.getByRole('alert').textContent).toContain('Eroare RLS')
    })
    expect(textarea.value).toBe('Notă care nu trebuie pierdută')
  })

  it('P0.3: excludes zero-policy GENERALI_CRM clients from Insurance Active Clients and metrics while keeping expired policies visible', async () => {
    const { clients, totalCount } = await getInsuranceClients()
    expect(clients.some((c) => c.id === ZERO_POLICY_CLIENT_ID)).toBe(false)
    expect(clients.some((c) => c.id === CLIENT_WITH_POLICY_ID)).toBe(true)
    expect(clients.every((c) => c.policies_count > 0)).toBe(true)
    expect(totalCount).toBe(clients.length)

    const metrics = await getInsuranceMetrics()
    expect(metrics.totalClients).toBe(clients.length)
  })
})
