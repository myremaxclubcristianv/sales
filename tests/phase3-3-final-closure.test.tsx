import React from 'react'
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'

let mockAuthorized = true
const mockAuditInsert = vi.fn(async () => ({ error: null }))

vi.mock('@/lib/auth/admin-auth', () => ({
  requireAdminSession: vi.fn(async () =>
    mockAuthorized
      ? { success: true, user: { id: '55555555-5555-4555-8555-555555555555', email: 'admin@example.test' } }
      : { success: false, response: new Response(JSON.stringify({ error: 'Forbidden' }), { status: 403 }) }
  ),
}))

vi.mock('@/lib/supabase/admin', () => ({
  createAdminClient: vi.fn(() => ({
    from: vi.fn((table: string) => {
      if (table === 'audit_logs') return { insert: mockAuditInsert }
      return {
        insert: vi.fn(() => ({
          select: vi.fn(() => ({ single: vi.fn(async () => ({ data: { id: 'lead-pub-1' }, error: null })) })),
        })),
      }
    }),
  })),
}))

vi.mock('@/lib/db/campaigns', () => ({
  getCampaignById: vi.fn(async () => null),
  updateCampaign: vi.fn(async () => ({})),
  deleteCampaign: vi.fn(async () => undefined),
}))
vi.mock('@/lib/db/credit', () => ({
  getCreditCaseById: vi.fn(async () => null),
  updateCreditCase: vi.fn(async () => ({})),
  deleteCreditCase: vi.fn(async () => undefined),
}))
vi.mock('@/lib/db/leads', () => ({
  getLeadById: vi.fn(async () => null),
  updateLead: vi.fn(async () => ({})),
  deleteLead: vi.fn(async () => undefined),
}))
vi.mock('@/lib/db/offers', () => ({
  getOfferById: vi.fn(async () => null),
  updateOffer: vi.fn(async () => ({})),
  deleteOffer: vi.fn(async () => undefined),
}))
vi.mock('@/lib/db/opportunities', () => ({
  getOpportunityById: vi.fn(async () => null),
  updateOpportunity: vi.fn(async () => ({})),
  deleteOpportunity: vi.fn(async () => undefined),
}))
vi.mock('@/lib/utils/birthday-backfill', () => ({
  runBirthdayBackfill: vi.fn(async () => ({ updated: 0 })),
}))
vi.mock('@/lib/db/insurance-isolated', () => ({
  seedVerifiedInsuranceClients: vi.fn(async () => ({ seeded: 0 })),
}))
vi.mock('@/lib/utils/rate-limit', () => ({
  checkRateLimit: vi.fn(() => ({ allowed: true, remaining: 9, resetAt: Date.now() + 60000 })),
  getClientIp: vi.fn(() => '127.0.0.1'),
}))
vi.mock('@/lib/telegram/telegram', () => ({
  notifyNewLead: vi.fn(async () => undefined),
}))

vi.mock('next/link', () => ({
  default: ({ children, href }: { children: React.ReactNode; href: string }) => <a href={href}>{children}</a>,
}))

vi.mock('@/components/InsuranceCompanyQuickNotePopover', () => ({
  InsuranceCompanyQuickNotePopover: () => null,
}))

import { PATCH as campaignPatch } from '@/app/api/campaigns/[id]/route'
import { PATCH as creditPatch } from '@/app/api/credit/cases/[id]/route'
import { PATCH as leadPatch } from '@/app/api/leads/[id]/route'
import { PATCH as offerPatch } from '@/app/api/offers/[id]/route'
import { PATCH as oppPatch } from '@/app/api/opportunities/[id]/route'
import { POST as backfillPost } from '@/app/api/admin/backfill-dob/route'
import { POST as importPost } from '@/app/api/insurance/import/route'
import { POST as publicLeadPost } from '@/app/api/leads/route'
import { FirmeMasterTable } from '@/app/admin/insurance/firme/FirmeMasterTable'

describe('Phase 3.3: Complete Authorization, Public Honeypot & Companies Create UI', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockAuthorized = true
  })

  it('rejects unauthorized requests across newly hardened admin endpoints with 403', async () => {
    mockAuthorized = false
    const params = { params: Promise.resolve({ id: '11111111-1111-4111-8111-111111111111' }) }

    const responses = await Promise.all([
      campaignPatch(new Request('http://localhost/api/campaigns/1', { method: 'PATCH', body: '{}' }), params),
      creditPatch(new Request('http://localhost/api/credit/cases/1', { method: 'PATCH', body: '{}' }), params),
      leadPatch(new Request('http://localhost/api/leads/1', { method: 'PATCH', body: '{}' }), params),
      offerPatch(new Request('http://localhost/api/offers/1', { method: 'PATCH', body: '{}' }), params),
      oppPatch(new Request('http://localhost/api/opportunities/1', { method: 'PATCH', body: '{}' }), params),
      backfillPost(),
      importPost(),
    ])

    for (const res of responses) {
      expect(res.status).toBe(403)
    }
  })

  it('preserves public lead intake honeypot protection without admin session', async () => {
    mockAuthorized = false
    const botReq = new Request('http://localhost/api/leads', {
      method: 'POST',
      body: JSON.stringify({ name: 'Bot', honeypot: 'http://spam.invalid' }),
    })
    const res = await publicLeadPost(botReq)
    expect(res.status).toBe(200)
    const json = await res.json()
    expect(json.success).toBe(true)
  })

  it('creates a new company via Firmă Nouă modal in FirmeMasterTable', async () => {
    const fetchMock = vi.fn(async () =>
      new Response(
        JSON.stringify({
          company: {
            id: 'co-new-1',
            name: 'Nova Logistic SRL',
            city: 'Brașov',
            phone: '0722000111',
            email: 'office@nova.test',
            industry: 'Transport',
            notes: '',
          },
          success: true,
        }),
        { status: 201 }
      )
    )
    vi.stubGlobal('fetch', fetchMock)

    render(
      <FirmeMasterTable
        initialCompanies={[]}
        initialMetrics={{
          totalCompanies: 0,
          tableBreakdown: {},
          statusBreakdown: {},
        } as never}
      />
    )

    fireEvent.click(screen.getByRole('button', { name: /Firmă Nouă/i }))
    const inputs = document.querySelectorAll('input[required]')
    fireEvent.change(inputs[0], { target: { value: 'Nova Logistic SRL' } })
    fireEvent.click(screen.getByRole('button', { name: 'Salvează Firma' }))

    await waitFor(() => {
      expect(screen.getByText('Nova Logistic SRL')).toBeTruthy()
    })
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/insurance/companies',
      expect.objectContaining({ method: 'POST' })
    )
  })
})
