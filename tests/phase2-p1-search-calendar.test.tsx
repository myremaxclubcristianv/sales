import React from 'react'
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { NextRequest } from 'next/server'
import {
  addDaysToDateStr,
  bucharestLocalToIso,
  buildDateStr,
  formatBucharestDate,
  formatBucharestTime,
} from '@/lib/utils/bucharest-time'

const mockTaskUpdate = vi.fn(async (id: string, updates: Record<string, unknown>) => ({
  id,
  title: (updates.title as string) || 'Task Actualizat',
  due_date: (updates.due_date as string) || '2026-12-20',
  status: (updates.status as string) || 'TODO',
  priority: (updates.priority as string) || 'NORMAL',
}))

vi.mock('@/lib/db/tasks', () => ({
  getTaskById: vi.fn(async () => null),
  updateTask: (id: string, updates: Record<string, unknown>) => mockTaskUpdate(id, updates),
  deleteTask: vi.fn(async () => undefined),
}))

vi.mock('@/lib/auth/admin-auth', () => ({
  requireAdminSession: vi.fn(async () => ({
    success: true,
    user: { id: 'admin-1', email: 'admin@example.test' },
  })),
}))

vi.mock('@/lib/db/chestertons-requests', () => ({
  getChestertonsRequests: vi.fn(async () => ({ requests: [], totalCount: 0 })),
}))

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
  usePathname: () => '/admin/calendar',
}))

vi.mock('next/link', () => ({
  default: ({ children, href }: { children: React.ReactNode; href: string }) => (
    <a href={href}>{children}</a>
  ),
}))

vi.mock('@/lib/supabase/client', () => ({
  createBrowserClient: () => ({
    auth: { signOut: vi.fn(async () => ({})) },
  }),
}))

vi.mock('@/components/NotificationCenterPopover', () => ({
  NotificationCenterPopover: () => <div data-testid="notifications-stub" />,
}))

vi.mock('@/components/QuickAddModal', () => ({
  QuickAddModal: () => null,
}))

function createSearchMockSupabase() {
  const tableData: Record<string, unknown[]> = {
    clients: [
      {
        id: 'c-1',
        first_name: 'Maria',
        last_name: 'Popescu',
        phone: '0722111222',
        email: 'maria@example.test',
        city: 'București',
        status: 'ACTIVE',
      },
      {
        id: 'c-2',
        first_name: 'Ana',
        last_name: 'Ionescu',
        phone: '0733111222',
        email: 'ana@example.test',
        city: 'Cluj',
        status: 'ACTIVE',
      },
    ],
    insurance_policies: [
      {
        id: 'p-1',
        policy_number: 'POL-998877',
        insurer: 'Generali',
        product: 'TRAVEL',
        client_id: 'c-1',
        expiry_date: '2026-12-30',
        premium: 150,
        currency: 'RON',
        client: { id: 'c-1', first_name: 'Maria', last_name: 'Popescu' },
      },
    ],
    activities: [
      {
        id: 'a-1',
        client_id: 'c-1',
        type: 'NOTE',
        title: 'Notiță rapidă',
        notes: 'Clientul solicită ofertă RCA reînnoire urgentă',
        date: '2026-12-05T10:00:00Z',
        client: { first_name: 'Maria', last_name: 'Popescu' },
      },
    ],
    tasks: [
      {
        id: 't-1',
        title: 'Verifică polița',
        description: 'Contactează Generali pentru confirmare',
        due_date: '2026-12-10',
        status: 'TODO',
        priority: 'HIGH',
        client: { first_name: 'Maria', last_name: 'Popescu' },
      },
    ],
    follow_ups: [
      {
        id: 'f-1',
        client_id: 'c-1',
        reason: 'Reînnoire RCA',
        notes: 'Sună dimineața',
        due_date: '2026-12-12T08:00:00Z',
        status: 'PENDING',
        client: { first_name: 'Maria', last_name: 'Popescu' },
      },
    ],
    contacts: [
      {
        id: 'ct-1',
        first_name: 'Ion',
        last_name: 'Vasile',
        phone: '0744555666',
        email: 'ion@example.test',
        company_name: 'ACME SRL',
      },
    ],
    companies: [],
    leads: [],
    properties: [],
    credit_cases: [],
    requests: [],
    opportunities: [],
    viewings: [],
  }

  return {
    from: vi.fn((table: string) => {
      const rows = tableData[table] || []
      const chain = {
        select: vi.fn(() => chain),
        or: vi.fn(() => chain),
        order: vi.fn(() => chain),
        limit: vi.fn(async () => ({ data: rows, error: null })),
      }
      return chain
    }),
  }
}

vi.mock('@/lib/supabase/server', () => ({
  createClient: vi.fn(async () => createSearchMockSupabase()),
}))

import { GET as searchGet } from '@/app/api/search/route'
import { GET as clientsGet } from '@/app/api/clients/route'
import { PATCH as taskPatch } from '@/app/api/tasks/[id]/route'
import { PrivateLayout } from '@/components/layout/private/PrivateLayout'
import { TasksTable } from '@/app/admin/tasks/TasksTable'
import { CalendarView } from '@/app/admin/calendar/CalendarView'

describe('Phase 2 P1: Global Search, Timezone & Calendar/Task Rescheduling', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('P1.3: converts Europe/Bucharest local dates/times accurately across winter, summer, midnight, DST, and year boundaries', () => {
    // Winter EET (+02:00)
    const winterIso = bucharestLocalToIso('2026-01-15', '09:00')
    expect(winterIso).toBe('2026-01-15T07:00:00.000Z')
    expect(formatBucharestDate(winterIso)).toBe('2026-01-15')
    expect(formatBucharestTime(winterIso)).toBe('09:00')

    // Summer EEST (+03:00)
    const summerIso = bucharestLocalToIso('2026-07-15', '09:00')
    expect(summerIso).toBe('2026-07-15T06:00:00.000Z')
    expect(formatBucharestDate(summerIso)).toBe('2026-07-15')
    expect(formatBucharestTime(summerIso)).toBe('09:00')

    // Midnight transition in summer: 2026-06-01 00:15 Bucharest === 2026-05-31 21:15 UTC
    const midnightIso = bucharestLocalToIso('2026-06-01', '00:15')
    expect(midnightIso).toBe('2026-05-31T21:15:00.000Z')
    expect(formatBucharestDate(midnightIso)).toBe('2026-06-01')
    expect(formatBucharestTime(midnightIso)).toBe('00:15')

    // DST spring forward (2026-03-29) and fall back (2026-10-25)
    expect(bucharestLocalToIso('2026-03-29', '10:00')).toBe('2026-03-29T07:00:00.000Z')
    expect(bucharestLocalToIso('2026-10-25', '10:00')).toBe('2026-10-25T08:00:00.000Z')

    // Pure calendar arithmetic across month and year boundaries
    expect(addDaysToDateStr('2026-12-31', 1)).toBe('2027-01-01')
    expect(addDaysToDateStr('2026-03-01', -1)).toBe('2026-02-28')
    expect(buildDateStr(2026, 12, 31)).toBe('2026-12-31')
  })

  it('P1.1: searches across CRM entities, ranks exact matches first, paginates, and omits CNP', async () => {
    const req = new NextRequest('http://localhost/api/search?q=Verifică%20polița&page=1&pageSize=3')
    const res = await searchGet(req)
    const json = await res.json()

    expect(res.status).toBe(200)
    expect(json.results.length).toBe(3)
    expect(json.hasMore).toBe(true)
    expect(json.totalCount).toBeGreaterThan(3)
    // Exact title match "Verifică polița" ranks first
    expect(json.results[0].category).toBe('Sarcini')
    expect(json.results[0].title).toBe('Verifică polița')

    // Page 2 returns remaining entities (notes, policies, follow-ups, contacts, clients)
    const req2 = new NextRequest('http://localhost/api/search?q=Verifică%20polița&page=2&pageSize=3')
    const res2 = await searchGet(req2)
    const json2 = await res2.json()
    expect(res2.status).toBe(200)
    expect(json2.results.length).toBeGreaterThan(0)
    expect(JSON.stringify(json2)).not.toContain('CNP')
  })

  it('P1.1: opens and closes CommandPalette via Cmd/Ctrl+K in PrivateLayout', async () => {
    render(
      <PrivateLayout>
        <div>Content</div>
      </PrivateLayout>
    )

    expect(screen.queryByPlaceholderText(/Caută în tot CRM-ul/)).toBeNull()
    fireEvent.keyDown(window, { key: 'k', ctrlKey: true })
    expect(await screen.findByPlaceholderText(/Caută în tot CRM-ul/)).toBeTruthy()

    fireEvent.keyDown(window, { key: 'k', ctrlKey: true })
    await waitFor(() => {
      expect(screen.queryByPlaceholderText(/Caută în tot CRM-ul/)).toBeNull()
    })
  })

  it('P1.2: GET /api/clients returns clients list without CNP for task creation dropdown', async () => {
    const res = await clientsGet(new Request('http://localhost/api/clients'))
    const json = await res.json()
    expect(res.status).toBe(200)
    expect(json.clients).toHaveLength(2)
    expect(json.clients[0].first_name).toBe('Maria')
    expect(JSON.stringify(json)).not.toContain('cnp')
  })

  it('P1.2: PATCH /api/tasks/[id] validates due_date format and persists rescheduling', async () => {
    const badReq = new Request('http://localhost/api/tasks/t-1', {
      method: 'PATCH',
      body: JSON.stringify({ due_date: 'invalid-date' }),
    })
    const badRes = await taskPatch(badReq, { params: Promise.resolve({ id: 't-1' }) })
    expect(badRes.status).toBe(400)

    const okReq = new Request('http://localhost/api/tasks/t-1', {
      method: 'PATCH',
      body: JSON.stringify({ due_date: '2026-12-24' }),
    })
    const okRes = await taskPatch(okReq, { params: Promise.resolve({ id: 't-1' }) })
    const okJson = await okRes.json()
    expect(okRes.status).toBe(200)
    expect(mockTaskUpdate).toHaveBeenCalledWith('t-1', { due_date: '2026-12-24' })
    expect(okJson.task.due_date).toBe('2026-12-24')
  })

  it('P1.2: TasksTable opens edit modal and reschedules task via PATCH /api/tasks/[id]', async () => {
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ task: { id: 't-1' } }), { status: 200 }))
    vi.stubGlobal('fetch', fetchMock)

    render(
      <TasksTable
        tasks={[
          {
            id: 't-1',
            title: 'Sună clientul',
            description: 'Detalii',
            due_date: '2026-12-10',
            priority: 'HIGH',
            status: 'TODO',
            client_id: null,
            property_id: null,
            opportunity_id: null,
            created_by: null,
            created_at: '2026-12-01T10:00:00Z',
            updated_at: '2026-12-01T10:00:00Z',
            client: null,
            property: null,
          } as never,
        ]}
      />
    )

    fireEvent.click(screen.getByLabelText('Editează Sună clientul'))
    const dateInput = screen.getByDisplayValue('2026-12-10')
    fireEvent.change(dateInput, { target: { value: '2026-12-22' } })
    fireEvent.click(screen.getByRole('button', { name: 'Salvează' }))

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        '/api/tasks/t-1',
        expect.objectContaining({
          method: 'PATCH',
          body: expect.stringContaining('"due_date":"2026-12-22"'),
        })
      )
    })
  })

  it('P1.2: CalendarView supports rescheduling a task via event detail modal', async () => {
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ task: { id: 't-1' } }), { status: 200 }))
    vi.stubGlobal('fetch', fetchMock)

    render(
      <CalendarView
        initialEvents={[
          {
            id: 'task-t-1',
            type: 'task',
            title: '📋 Task: Reînnoire',
            date: '2026-12-10',
            time: null,
            categories: ['CONTACT'],
            category_label: 'TASK',
            status: 'TODO',
            priority: 'NORMAL',
            metadata: { taskId: 't-1', rawTitle: 'Reînnoire' },
          },
        ]}
        initialUpcoming={{ today: [], next7Days: [], next30Days: [] }}
      />
    )

    fireEvent.click(screen.getByText('📋 Task: Reînnoire'))
    const dateInput = screen.getByLabelText('Reprogramează data')
    fireEvent.change(dateInput, { target: { value: '2026-12-28' } })
    fireEvent.click(screen.getByRole('button', { name: 'Reprogramează' }))

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        '/api/tasks/t-1',
        expect.objectContaining({
          method: 'PATCH',
          body: expect.stringContaining('"due_date":"2026-12-28"'),
        })
      )
    })
  })
})
