import React from 'react'
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'

const mockFrom = vi.fn()

vi.mock('@/lib/supabase/server', () => ({
  createClient: async () => ({
    from: mockFrom,
  }),
}))

vi.mock('@/lib/supabase/admin', () => ({
  createAdminClient: () => ({
    from: mockFrom,
  }),
}))

vi.mock('next/link', () => ({
  default: ({ children, href, ...props }: { children: React.ReactNode; href: string }) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
}))

import { getChestertonsRequests, getChestertonsMetrics, type ChestertonsRequest } from '@/lib/db/chestertons-requests'
import { ChestertonsRequestsView } from '@/app/admin/requests/chestertons/ChestertonsRequestsView'

function makeChestertonsChain(resolver: (state: { rangeArgs?: [number, number]; orderArgs: Array<[string, unknown]> }) => unknown) {
  const state: { rangeArgs?: [number, number]; orderArgs: Array<[string, unknown]> } = { orderArgs: [] }
  const chain: Record<string, unknown> = {}
  const self = () => chain
  chain.select = vi.fn(self)
  chain.eq = vi.fn(self)
  chain.is = vi.fn(self)
  chain.gte = vi.fn(self)
  chain.lte = vi.fn(self)
  chain.or = vi.fn(self)
  chain.in = vi.fn(self)
  chain.limit = vi.fn(self)
  chain.order = vi.fn((col: string, opts: unknown) => {
    state.orderArgs.push([col, opts])
    return chain
  })
  chain.range = vi.fn((from: number, to: number) => {
    state.rangeArgs = [from, to]
    return chain
  })
  chain.then = (resolve: (v: unknown) => void) => Promise.resolve(resolver(state)).then(resolve)
  return chain
}

function makeSampleRequest(id: string, crmStatus = 'NESUNAT'): ChestertonsRequest {
  return {
    id,
    import_source_id: id,
    source_group: 'REAL_ESTATE_CHESTERTONS_REQUESTS',
    source_group_label: 'Cereri Chestertons',
    source_file: 'exportcereri17643982620261241533203338.csv',
    source_row_index: 1,
    data_adaugare: '1/1/2026 10:00:00 AM',
    date_modificare: null,
    agent: 'Ionut Ungureanu',
    titlu: 'Cumparare apartament Bucuresti',
    cumparator: 'Test Cumparator',
    email: null,
    telefon: '0700000000',
    tip_lead: 'Apartament',
    tip_cerere: 'Cumparare',
    judet: 'Bucuresti Ilfov',
    oras: 'Bucuresti',
    cartier: null,
    zona: null,
    sursa: 'Imobiliare.ro',
    observatii: null,
    tip_teren: null,
    destinatie: null,
    suprafata_teren: null,
    buget1: '100000',
    buget2: '150000',
    tva: null,
    suprafata_construita: null,
    suprafata_utila: null,
    expunere: null,
    vitrina: null,
    inaltime: null,
    suprafata_depozit: null,
    suprafata_birouri: null,
    suprafata_productie: null,
    locuri_de_parcare: null,
    an_constructie: null,
    nr_camere: '3',
    buget_credit: null,
    pierdut: null,
    data_limita: null,
    id_intern: null,
    status_cerere: 'Activa',
    parsed_buget1: 100000,
    parsed_buget2: 150000,
    parsed_nr_camere: 3,
    parsed_status: 'Activa',
    crm_status: crmStatus,
    source_data: {},
  }
}

describe('Chestertons DB-backed pagination & live metrics', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('paginates beyond 300 records and passes server-side sorting', async () => {
    const reqChain = makeChestertonsChain(() => ({
      data: [makeSampleRequest('CC9999')],
      count: 1567,
      error: null,
    }))
    const notesChain = makeChestertonsChain(() => ({ data: [], error: null }))
    mockFrom.mockReturnValueOnce(reqChain).mockReturnValueOnce(notesChain)

    const res = await getChestertonsRequests({
      page: 14,
      pageSize: 25,
      sortBy: 'buget',
      sortOrder: 'desc',
    })

    expect(reqChain.range).toHaveBeenCalledWith(325, 349)
    expect(reqChain.order).toHaveBeenCalledWith('parsed_buget2', { ascending: false, nullsFirst: false })
    expect(res.total).toBe(1567)
    expect(res.totalPages).toBe(63)
    expect(res.requests).toHaveLength(1)
  })

  it('returns empty filtered results without falling back to static dataset', async () => {
    const reqChain = makeChestertonsChain(() => ({ data: [], count: 0, error: null }))
    mockFrom.mockReturnValueOnce(reqChain)

    const res = await getChestertonsRequests({ search: 'nonexistent-xyz', page: 1, pageSize: 25 })
    expect(res.requests).toEqual([])
    expect(res.total).toBe(0)
    expect(res.persistence.available).toBe(true)
  })

  it('aggregates getChestertonsMetrics across >1000 rows in chunks without truncation', async () => {
    const chunk1 = Array.from({ length: 1000 }, (_, i) => ({
      import_source_id: `CC${1000 + i}`,
      crm_status: i === 0 ? 'INTERESAT' : 'NESUNAT',
      parsed_status: 'Activa',
      tip_lead: i % 2 === 0 ? 'Apartament' : 'Casa',
      sursa: 'Imobiliare.ro',
      agent: 'Agent A',
    }))
    const chunk2 = Array.from({ length: 567 }, (_, i) => ({
      import_source_id: `CC${2000 + i}`,
      crm_status: i < 2 ? 'AM_VORBIT' : 'NESUNAT',
      parsed_status: 'Activa',
      tip_lead: 'Apartament',
      sursa: 'Storia.ro',
      agent: 'Agent B',
    }))

    mockFrom
      .mockReturnValueOnce(makeChestertonsChain(() => ({ data: chunk1, error: null })))
      .mockReturnValueOnce(makeChestertonsChain(() => ({ data: chunk2, error: null })))

    const metrics = await getChestertonsMetrics()
    expect(metrics.totalRequests).toBe(1567)
    expect(metrics.crmStatusBreakdown['AM_VORBIT']).toBe(2)
    expect(metrics.crmStatusBreakdown['INTERESAT']).toBe(1)
    expect(metrics.crmStatusBreakdown['NESUNAT']).toBe(1564)
    expect(metrics.apartments).toBe(1067)
    expect(metrics.houses).toBe(500)
  })

  it('renders live DB totals and triggers server fetch on filter + pagination', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        requests: [makeSampleRequest('CC30958', 'AM_VORBIT')],
        total: 2,
        page: 1,
        pageSize: 25,
        totalPages: 1,
        metrics: {
          totalRequests: 1567,
          activeRequests: 1515,
          retractedRequests: 51,
          blankStatusRequests: 1,
          apartments: 1000,
          houses: 567,
          totalSources: 5,
          sourceBreakdown: { 'Imobiliare.ro': 500 },
          agentBreakdown: { 'Ionut Ungureanu': 300 },
          crmStatusBreakdown: { NESUNAT: 1546, AM_VORBIT: 2, INTERESAT: 3 },
        },
        persistence: { available: true },
      }),
    })
    vi.stubGlobal('fetch', fetchMock)

    render(
      <ChestertonsRequestsView
        initialRequests={[makeSampleRequest('CC10032')]}
        initialTotal={1567}
        initialPage={1}
        initialPageSize={25}
        initialTotalPages={63}
        metrics={{
          totalRequests: 1567,
          activeRequests: 1515,
          retractedRequests: 51,
          blankStatusRequests: 1,
          apartments: 1000,
          houses: 567,
          totalSources: 5,
          sourceBreakdown: { 'Imobiliare.ro': 500 },
          agentBreakdown: { 'Ionut Ungureanu': 300 },
          crmStatusBreakdown: { NESUNAT: 1546, AM_VORBIT: 2, INTERESAT: 3 },
        }}
      />
    )

    expect(screen.getByText('1567 cereri')).toBeInTheDocument()
    expect(screen.queryByText('229 cereri')).not.toBeInTheDocument()
    expect(screen.getByText(/Total DB: 1567/)).toBeInTheDocument()

    // Click "Am vorbit" card (shows 2 across entire DB)
    fireEvent.click(screen.getByText('Am vorbit'))

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        expect.stringContaining('crm_status=AM_VORBIT'),
        expect.any(Object)
      )
    })

    await waitFor(() => {
      expect(screen.getByText('CC30958')).toBeInTheDocument()
    })
  })
})
