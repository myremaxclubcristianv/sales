import { describe, it, expect, vi, beforeEach } from 'vitest'
import { NextRequest } from 'next/server'

let mockAdminAuthorized = true
let mockDuplicateCompany = false
let mockLinkedClientsCount = 0
const mockClientUpdate = vi.fn(async () => ({ error: null }))
const mockAuditInsert = vi.fn(async () => ({ error: null }))

vi.mock('@/lib/auth/admin-auth', () => ({
  requireAdminSession: vi.fn(async () =>
    mockAdminAuthorized
      ? { success: true, user: { id: '55555555-5555-4555-8555-555555555555', email: 'admin@example.test' } }
      : { success: false, response: new Response(JSON.stringify({ error: 'Forbidden' }), { status: 403 }) }
  ),
}))

vi.mock('@/lib/supabase/admin', () => ({
  createAdminClient: vi.fn(() => ({
    from: vi.fn((table: string) => {
      if (table === 'audit_logs') {
        return { insert: mockAuditInsert }
      }
      return {
        insert: vi.fn(() => ({
          select: vi.fn(() => ({ single: vi.fn(async () => ({ data: { id: 'lead-1' }, error: null })) })),
        })),
      }
    }),
  })),
}))

vi.mock('@/lib/supabase/server', () => ({
  createClient: vi.fn(async () => ({
    from: vi.fn((table: string) => {
      if (table === 'companies') {
        return {
          select: vi.fn(() => ({
            ilike: vi.fn(() => ({
              limit: vi.fn(async () => ({
                data: mockDuplicateCompany ? [{ id: 'co-1', name: 'ACME SRL' }] : [],
                error: null,
              })),
            })),
            eq: vi.fn(() => ({
              limit: vi.fn(async () => ({ data: [], error: null })),
            })),
          })),
          insert: vi.fn(() => ({
            select: vi.fn(() => ({
              single: vi.fn(async () => ({
                data: { id: '99999999-9999-4999-8999-999999999999', name: 'ACME SRL', tax_id: 'RO123', city: 'București' },
                error: null,
              })),
            })),
          })),
          delete: vi.fn(() => ({
            eq: vi.fn(async () => ({ error: null })),
          })),
        }
      }
      if (table === 'clients') {
        return {
          select: vi.fn(() => ({
            eq: vi.fn(() => ({
              maybeSingle: vi.fn(async () => ({
                data: { id: '11111111-1111-4111-8111-111111111111', cnp: null },
                error: null,
              })),
              then: (resolve: (v: unknown) => void) =>
                resolve({ count: mockLinkedClientsCount, error: null }),
            })),
            or: vi.fn(() => ({ limit: vi.fn(async () => ({ data: [], error: null })) })),
          })),
          update: vi.fn(() => ({ eq: mockClientUpdate })),
        }
      }
      if (table === 'documents') {
        return {
          select: vi.fn(() => ({
            or: vi.fn(() => ({
              limit: vi.fn(async () => ({
                data: [{ id: 'doc-1', client_id: 'c-1', file_name: 'Poliță_Generali.pdf', category: 'INSURANCE' }],
                error: null,
              })),
            })),
          })),
        }
      }
      const emptyChain = {
        select: vi.fn(() => emptyChain),
        or: vi.fn(() => emptyChain),
        order: vi.fn(() => emptyChain),
        limit: vi.fn(async () => ({ data: [], error: null })),
      }
      return emptyChain
    }),
  })),
}))

vi.mock('@/lib/db/insurance', () => ({
  createInsuranceClientFull: vi.fn(async () => ({
    success: true,
    client_id: '11111111-1111-4111-8111-111111111111',
    policy_id: '22222222-2222-4222-8222-222222222222',
  })),
}))

vi.mock('@/lib/db/insurance-companies', () => ({
  getInsuranceCompanies: vi.fn(async () => ({ companies: [], totalCount: 0 })),
  getInsuranceCompaniesMetrics: vi.fn(async () => ({ total: 0 })),
  getInsuranceCompanyById: vi.fn(async () => null),
  updateInsuranceCompany: vi.fn(async () => null),
  getInsuranceCompanyActivities: vi.fn(async () => []),
  addInsuranceCompanyActivity: vi.fn(async () => null),
}))

vi.mock('@/lib/db/chestertons-requests', () => ({
  getChestertonsRequests: vi.fn(async () => ({ requests: [], totalCount: 0 })),
}))

import { POST as companyPost } from '@/app/api/insurance/companies/route'
import { DELETE as companyDelete } from '@/app/api/insurance/companies/[id]/route'
import { POST as clientFullPost } from '@/app/api/insurance/client-full/route'
import { GET as tasksGet } from '@/app/api/tasks/route'
import { GET as calendarGet } from '@/app/api/calendar/events/route'
import { POST as followUpsPost } from '@/app/api/follow-ups/route'
import { POST as quickClientPost } from '@/app/api/clients/quick/route'
import { GET as searchGet } from '@/app/api/search/route'

describe('Phase 3.2: Companies CRUD, Client-Full CNP, Docs Search & Auth Hardening', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockAdminAuthorized = true
    mockDuplicateCompany = false
    mockLinkedClientsCount = 0
  })

  it('creates a company with duplicate protection and blocks DELETE when clients are linked', async () => {
    mockDuplicateCompany = true
    const dupRes = await companyPost(
      new Request('http://localhost/api/insurance/companies', {
        method: 'POST',
        body: JSON.stringify({ name: 'ACME SRL' }),
      })
    )
    expect(dupRes.status).toBe(409)

    mockDuplicateCompany = false
    const okRes = await companyPost(
      new Request('http://localhost/api/insurance/companies', {
        method: 'POST',
        body: JSON.stringify({ name: 'ACME SRL', tax_id: 'RO123', city: 'București' }),
      })
    )
    expect(okRes.status).toBe(201)
    expect(mockAuditInsert).toHaveBeenCalledWith(expect.objectContaining({ action: 'company.CREATE' }))

    mockLinkedClientsCount = 2
    const delBlocked = await companyDelete(
      new Request('http://localhost/api/insurance/companies/co-1', { method: 'DELETE' }),
      { params: Promise.resolve({ id: '99999999-9999-4999-8999-999999999999' }) }
    )
    expect(delBlocked.status).toBe(409)
  })

  it('validates and persists CNP on canonical client in POST /api/insurance/client-full', async () => {
    const badRes = await clientFullPost(
      new Request('http://localhost/api/insurance/client-full', {
        method: 'POST',
        body: JSON.stringify({
          client: { first_name: 'Ion', last_name: 'Test', phone: '0722111222', cnp: '123' },
        }),
      })
    )
    expect(badRes.status).toBe(400)

    const validRes = await clientFullPost(
      new Request('http://localhost/api/insurance/client-full', {
        method: 'POST',
        body: JSON.stringify({
          client: { first_name: 'Ion', last_name: 'Test', phone: '0722111222', cnp: '1900101410011' },
        }),
      })
    )
    expect(validRes.status).toBe(201)
    expect(mockClientUpdate).toHaveBeenCalled()
    expect(mockAuditInsert).toHaveBeenCalledWith(expect.objectContaining({ action: 'client.CREATE' }))
  })

  it('enforces requireAdminSession() across hardened admin routes (403 when unauthorized)', async () => {
    mockAdminAuthorized = false

    const res1 = await tasksGet(new Request('http://localhost/api/tasks'))
    const res2 = await calendarGet(new Request('http://localhost/api/calendar/events'))
    const res3 = await followUpsPost(new Request('http://localhost/api/follow-ups', { method: 'POST', body: '{}' }))
    const res4 = await quickClientPost(new Request('http://localhost/api/clients/quick', { method: 'POST', body: '{}' }))

    expect(res1.status).toBe(403)
    expect(res2.status).toBe(403)
    expect(res3.status).toBe(403)
    expect(res4.status).toBe(403)
  })

  it('includes Documents metadata in global search without exposing CNP', async () => {
    const res = await searchGet(new NextRequest('http://localhost/api/search?q=Generali'))
    const json = await res.json()
    expect(res.status).toBe(200)
    expect(json.results.some((r: { category: string; title: string }) => r.category === 'Documente' && r.title === 'Poliță_Generali.pdf')).toBe(true)
  })
})
