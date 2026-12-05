import React from 'react'
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'

const mockRequireAdminSession = vi.fn()
const mockRecordAuditEvent = vi.fn()
const mockCreateClient = vi.fn()

// Tasks & Follow-ups & Viewings & Contacts mocks
const mockCreateTask = vi.fn()
const mockGetTasks = vi.fn()
const mockGetTasksPaginated = vi.fn()
const mockUpdateTask = vi.fn()
const mockDeleteTask = vi.fn()

const mockCreateFollowUp = vi.fn()
const mockUpdateFollowUp = vi.fn()
const mockCompleteFollowUp = vi.fn()

const mockCreateViewing = vi.fn()
const mockUpdateViewing = vi.fn()
const mockDeleteViewing = vi.fn()

const mockUpdateContact = vi.fn()
const mockDeleteContact = vi.fn()
const mockConvertContactToClient = vi.fn()

const mockAddClientNote = vi.fn()
const mockCreateInsuranceClientFull = vi.fn()
const mockCreateActivity = vi.fn()

vi.mock('@/lib/auth/admin-auth', () => ({
  requireAdminSession: () => mockRequireAdminSession(),
}))

vi.mock('@/lib/db/audit', () => ({
  recordAuditEvent: (input: unknown) => mockRecordAuditEvent(input),
}))

vi.mock('@/lib/supabase/server', () => ({
  createClient: () => mockCreateClient(),
}))

vi.mock('@/lib/db/tasks', () => ({
  getTasks: (f: unknown) => mockGetTasks(f),
  getTasksPaginated: (f: unknown) => mockGetTasksPaginated(f),
  createTask: (p: unknown) => mockCreateTask(p),
  getTaskById: vi.fn(),
  updateTask: (id: string, u: unknown) => mockUpdateTask(id, u),
  deleteTask: (id: string) => mockDeleteTask(id),
}))

vi.mock('@/lib/db/follow-ups', () => ({
  createFollowUp: (p: unknown) => mockCreateFollowUp(p),
  updateFollowUp: (id: string, u: unknown) => mockUpdateFollowUp(id, u),
  completeFollowUp: (id: string) => mockCompleteFollowUp(id),
}))

vi.mock('@/lib/db/activities', () => ({
  createActivity: (p: unknown) => mockCreateActivity(p),
}))

vi.mock('@/lib/db/viewings', () => ({
  getViewings: vi.fn(),
  createViewing: (p: unknown) => mockCreateViewing(p),
  getViewingById: vi.fn(),
  updateViewing: (id: string, u: unknown) => mockUpdateViewing(id, u),
  deleteViewing: (id: string) => mockDeleteViewing(id),
}))

vi.mock('@/lib/db/contacts', () => ({
  getContactById: vi.fn(),
  updateContact: (id: string, u: unknown) => mockUpdateContact(id, u),
  deleteContact: (id: string) => mockDeleteContact(id),
  convertContactToClient: (id: string, opts: unknown) => mockConvertContactToClient(id, opts),
}))

vi.mock('@/lib/db/client-notes', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/db/client-notes')>()
  return {
    ...actual,
    addClientNote: (s: unknown, id: string, note: string, uid: string) =>
      mockAddClientNote(s, id, note, uid),
    listClientNotes: vi.fn().mockResolvedValue([]),
  }
})

vi.mock('@/lib/db/insurance', () => ({
  createInsuranceClientFull: (p: unknown) => mockCreateInsuranceClientFull(p),
}))

vi.mock('next/link', () => ({
  default: ({ children, href }: { children: React.ReactNode; href: string }) => (
    <a href={href}>{children}</a>
  ),
}))

import { GET as getClients, } from '@/app/api/clients/route'
import { GET as getTasksRoute, POST as postTask } from '@/app/api/tasks/route'
import { PATCH as patchTask, DELETE as deleteTaskRoute } from '@/app/api/tasks/[id]/route'
import { POST as postFollowUp } from '@/app/api/follow-ups/route'
import { PATCH as patchFollowUp, DELETE as deleteFollowUp } from '@/app/api/follow-ups/[id]/route'
import { POST as postViewing } from '@/app/api/viewings/route'
import { PATCH as patchViewing, DELETE as deleteViewingRoute } from '@/app/api/viewings/[id]/route'
import { PATCH as patchContact, DELETE as deleteContactRoute } from '@/app/api/contacts/[id]/route'
import { POST as convertContact } from '@/app/api/contacts/convert/route'
import { POST as postClientNote } from '@/app/api/clients/[id]/notes/route'
import { POST as postInsuranceClientFull } from '@/app/api/insurance/client-full/route'
import { InsuranceClientDetailView } from '@/app/admin/insurance/clients/[id]/InsuranceClientDetailView'
import type { InsuranceClientDetailItem } from '@/lib/db/insurance-isolated'

const VALID_CNP = '1800101010015'
const CANONICAL_ID = '11111111-1111-4111-8111-111111111111'

describe('Phase 3.4 — Release Acceptance & Defect Closure', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockRequireAdminSession.mockResolvedValue({
      success: true,
      user: { id: 'admin-1', email: 'admin@example.com' },
    })
    mockRecordAuditEvent.mockResolvedValue({ ok: true })
  })

  describe('1. Audit Trail Coverage across Tasks, Follow-ups, Viewings, Contacts & Notes', () => {
    it('records audit events for Task POST, PATCH and DELETE', async () => {
      mockCreateTask.mockResolvedValue({ id: 't-1', title: 'Sună client', priority: 'HIGH', status: 'TODO' })
      mockUpdateTask.mockResolvedValue({ id: 't-1', status: 'DONE' })
      mockDeleteTask.mockResolvedValue(undefined)

      const postRes = await postTask(
        new Request('http://localhost/api/tasks', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ title: 'Sună client', priority: 'HIGH' }),
        })
      )
      expect(postRes.status).toBe(201)
      expect(mockRecordAuditEvent).toHaveBeenCalledWith(
        expect.objectContaining({
          actorId: 'admin-1',
          action: 'CREATE',
          entityType: 'task',
          entityId: 't-1',
        })
      )

      const patchRes = await patchTask(
        new Request('http://localhost/api/tasks/t-1', {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ status: 'DONE' }),
        }),
        { params: Promise.resolve({ id: 't-1' }) }
      )
      expect(patchRes.status).toBe(200)
      expect(mockRecordAuditEvent).toHaveBeenCalledWith(
        expect.objectContaining({
          action: 'UPDATE',
          entityType: 'task',
          entityId: 't-1',
        })
      )

      const delRes = await deleteTaskRoute(
        new Request('http://localhost/api/tasks/t-1', { method: 'DELETE' }),
        { params: Promise.resolve({ id: 't-1' }) }
      )
      expect(delRes.status).toBe(200)
      expect(mockRecordAuditEvent).toHaveBeenCalledWith(
        expect.objectContaining({
          action: 'DELETE',
          entityType: 'task',
          entityId: 't-1',
        })
      )
    })

    it('records audit events for Follow-up POST, PATCH, COMPLETE and DELETE', async () => {
      mockCreateFollowUp.mockResolvedValue({ id: 'f-1' })
      mockUpdateFollowUp.mockResolvedValue({ id: 'f-1', priority: 'HIGH' })
      mockCompleteFollowUp.mockResolvedValue({ id: 'f-1', status: 'COMPLETED' })
      mockCreateClient.mockResolvedValue({
        from: () => ({
          delete: () => ({
            eq: vi.fn().mockResolvedValue({ error: null }),
          }),
        }),
      })

      const postRes = await postFollowUp(
        new Request('http://localhost/api/follow-ups', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            client_id: CANONICAL_ID,
            reason: 'Reînnoire RCA',
            due_date: '2026-12-20T10:00:00Z',
          }),
        })
      )
      expect(postRes.status).toBe(201)
      expect(mockRecordAuditEvent).toHaveBeenCalledWith(
        expect.objectContaining({
          action: 'CREATE',
          entityType: 'follow_up',
          entityId: 'f-1',
        })
      )

      const completeRes = await patchFollowUp(
        new Request('http://localhost/api/follow-ups/f-1', {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ status: 'COMPLETED' }),
        }),
        { params: Promise.resolve({ id: 'f-1' }) }
      )
      expect(completeRes.status).toBe(200)
      expect(mockRecordAuditEvent).toHaveBeenCalledWith(
        expect.objectContaining({
          action: 'UPDATE',
          entityType: 'follow_up',
          entityId: 'f-1',
        })
      )

      const delRes = await deleteFollowUp(
        new Request('http://localhost/api/follow-ups/f-1', { method: 'DELETE' }),
        { params: Promise.resolve({ id: 'f-1' }) }
      )
      expect(delRes.status).toBe(200)
      expect(mockRecordAuditEvent).toHaveBeenCalledWith(
        expect.objectContaining({
          action: 'DELETE',
          entityType: 'follow_up',
          entityId: 'f-1',
        })
      )
    })

    it('records audit events for Viewings, Contacts & Client Notes', async () => {
      mockCreateViewing.mockResolvedValue({ id: 'v-1' })
      mockUpdateViewing.mockResolvedValue({ id: 'v-1', status: 'COMPLETED' })
      mockDeleteViewing.mockResolvedValue(undefined)
      mockUpdateContact.mockResolvedValue({ id: 'ct-1' })
      mockDeleteContact.mockResolvedValue(undefined)
      mockConvertContactToClient.mockResolvedValue({ client: { id: CANONICAL_ID } })
      mockAddClientNote.mockResolvedValue({ id: 'n-1', notes: 'Notă test' })
      mockCreateClient.mockResolvedValue({})

      await postViewing(
        new Request('http://localhost/api/viewings', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            client_id: CANONICAL_ID,
            property_id: 'prop-1',
            date: '2026-12-20T12:00:00Z',
          }),
        })
      )
      expect(mockRecordAuditEvent).toHaveBeenCalledWith(
        expect.objectContaining({ action: 'CREATE', entityType: 'viewing', entityId: 'v-1' })
      )

      await patchViewing(
        new Request('http://localhost/api/viewings/v-1', {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ status: 'COMPLETED' }),
        }),
        { params: Promise.resolve({ id: 'v-1' }) }
      )
      expect(mockRecordAuditEvent).toHaveBeenCalledWith(
        expect.objectContaining({ action: 'UPDATE', entityType: 'viewing', entityId: 'v-1' })
      )

      await deleteViewingRoute(
        new Request('http://localhost/api/viewings/v-1', { method: 'DELETE' }),
        { params: Promise.resolve({ id: 'v-1' }) }
      )
      expect(mockRecordAuditEvent).toHaveBeenCalledWith(
        expect.objectContaining({ action: 'DELETE', entityType: 'viewing', entityId: 'v-1' })
      )

      await patchContact(
        new Request('http://localhost/api/contacts/ct-1', {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email: 'client@example.com' }),
        }),
        { params: Promise.resolve({ id: 'ct-1' }) }
      )
      expect(mockRecordAuditEvent).toHaveBeenCalledWith(
        expect.objectContaining({ action: 'UPDATE', entityType: 'contact', entityId: 'ct-1' })
      )

      await deleteContactRoute(
        new Request('http://localhost/api/contacts/ct-1', { method: 'DELETE' }),
        { params: Promise.resolve({ id: 'ct-1' }) }
      )
      expect(mockRecordAuditEvent).toHaveBeenCalledWith(
        expect.objectContaining({ action: 'DELETE', entityType: 'contact', entityId: 'ct-1' })
      )

      await convertContact(
        new Request('http://localhost/api/contacts/convert', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ contactId: 'ct-1' }),
        })
      )
      expect(mockRecordAuditEvent).toHaveBeenCalledWith(
        expect.objectContaining({ action: 'UPDATE', entityType: 'contact', entityId: 'ct-1' })
      )

      await postClientNote(
        new Request(`http://localhost/api/clients/${CANONICAL_ID}/notes`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ note: 'Notă importantă' }),
        }),
        { params: Promise.resolve({ id: CANONICAL_ID }) }
      )
      expect(mockRecordAuditEvent).toHaveBeenCalledWith(
        expect.objectContaining({ action: 'CREATE', entityType: 'client_note', entityId: 'n-1' })
      )
    })
  })

  describe('2. Server-side Pagination on /api/clients and /api/tasks', () => {
    it('GET /api/clients supports page/pageSize and returns totalCount & hasMore', async () => {
      const rangeMock = vi.fn().mockResolvedValue({
        data: [{ id: 'c-3', first_name: 'Ana' }],
        count: 5,
        error: null,
      })
      mockCreateClient.mockResolvedValue({
        from: () => ({
          select: () => ({
            order: () => ({
              range: rangeMock,
            }),
          }),
        }),
      })

      const res = await getClients(new Request('http://localhost/api/clients?page=2&pageSize=2'))
      expect(res.status).toBe(200)
      const json = await res.json()
      expect(rangeMock).toHaveBeenCalledWith(2, 3)
      expect(json).toEqual({
        clients: [{ id: 'c-3', first_name: 'Ana' }],
        totalCount: 5,
        page: 2,
        pageSize: 2,
        hasMore: true,
      })
    })

    it('GET /api/tasks supports page/pageSize pagination while keeping default unpaginated mode', async () => {
      mockGetTasksPaginated.mockResolvedValue({
        tasks: [{ id: 't-1' }],
        totalCount: 12,
        page: 1,
        pageSize: 1,
        hasMore: true,
      })
      const pagedRes = await getTasksRoute(new Request('http://localhost/api/tasks?page=1&pageSize=1'))
      expect(pagedRes.status).toBe(200)
      const pagedJson = await pagedRes.json()
      expect(mockGetTasksPaginated).toHaveBeenCalledWith(
        expect.objectContaining({ page: 1, pageSize: 1 })
      )
      expect(pagedJson.totalCount).toBe(12)
      expect(pagedJson.hasMore).toBe(true)

      mockGetTasks.mockResolvedValue([{ id: 't-all' }])
      const defaultRes = await getTasksRoute(new Request('http://localhost/api/tasks'))
      expect(defaultRes.status).toBe(200)
      const defaultJson = await defaultRes.json()
      expect(defaultJson).toEqual({ tasks: [{ id: 't-all' }] })
    })
  })

  describe('3. POST /api/insurance/client-full CNP persistence & failure guards', () => {
    it('rejects invalid CNP with 400 before invoking RPC', async () => {
      const res = await postInsuranceClientFull(
        new Request('http://localhost/api/insurance/client-full', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            client: { first_name: 'Ion', last_name: 'Pop', phone: '0722000000', cnp: '12345' },
          }),
        })
      )
      expect(res.status).toBe(400)
      expect(mockCreateInsuranceClientFull).not.toHaveBeenCalled()
    })

    it('persists valid CNP only when existing CNP is null/empty and preserves non-null CNP', async () => {
      mockCreateInsuranceClientFull.mockResolvedValue({ success: true, client_id: CANONICAL_ID })

      const updateEqMock = vi.fn().mockResolvedValue({ error: null })
      const updateMock = vi.fn().mockReturnValue({ eq: updateEqMock })
      const maybeSingleMock = vi
        .fn()
        .mockResolvedValueOnce({ data: { id: CANONICAL_ID, cnp: null }, error: null })
        .mockResolvedValueOnce({ data: { id: CANONICAL_ID, cnp: '2900101010011' }, error: null })

      mockCreateClient.mockResolvedValue({
        from: () => ({
          select: () => ({ eq: () => ({ maybeSingle: maybeSingleMock }) }),
          update: updateMock,
        }),
      })

      const res1 = await postInsuranceClientFull(
        new Request('http://localhost/api/insurance/client-full', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            client: { first_name: 'Ion', last_name: 'Pop', phone: '0722000000', cnp: VALID_CNP },
          }),
        })
      )
      expect(res1.status).toBe(201)
      expect(updateMock).toHaveBeenCalledWith(expect.objectContaining({ cnp: VALID_CNP }))

      updateMock.mockClear()
      const res2 = await postInsuranceClientFull(
        new Request('http://localhost/api/insurance/client-full', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            client: { first_name: 'Ion', last_name: 'Pop', phone: '0722000000', cnp: VALID_CNP },
          }),
        })
      )
      expect(res2.status).toBe(201)
      expect(updateMock).not.toHaveBeenCalled()
    })

    it('surfaces explicit warning on partial failure if CNP update fails after RPC succeeds', async () => {
      mockCreateInsuranceClientFull.mockResolvedValue({ success: true, client_id: CANONICAL_ID })
      mockCreateClient.mockResolvedValue({
        from: () => ({
          select: () => ({
            eq: () => ({
              maybeSingle: vi.fn().mockResolvedValue({ data: { id: CANONICAL_ID, cnp: null }, error: null }),
            }),
          }),
          update: () => ({
            eq: vi.fn().mockResolvedValue({ error: { message: 'RLS denied' } }),
          }),
        }),
      })

      const res = await postInsuranceClientFull(
        new Request('http://localhost/api/insurance/client-full', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            client: { first_name: 'Ion', last_name: 'Pop', phone: '0722000000', cnp: VALID_CNP },
          }),
        })
      )
      expect(res.status).toBe(201)
      const json = await res.json()
      expect(json.warnings?.[0]).toContain('CNP-ul nu a putut fi salvat')
    })

    it('returns 500 if RPC fails without attempting CNP update', async () => {
      mockCreateInsuranceClientFull.mockRejectedValue(new Error('DB constraint failed'))
      const res = await postInsuranceClientFull(
        new Request('http://localhost/api/insurance/client-full', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            client: { first_name: 'Ion', last_name: 'Pop', phone: '0722000000', cnp: VALID_CNP },
          }),
        })
      )
      expect(res.status).toBe(500)
      expect(mockCreateClient).not.toHaveBeenCalled()
    })
  })

  describe('4. InsuranceClientDetailView Archive & Restore workflow', () => {
    const baseClient: InsuranceClientDetailItem = {
      id: CANONICAL_ID,
      full_name: 'Popescu Ion',
      phone: '0722111222',
      canonical_phone: '+40722111222',
      email: 'ion@example.com',
      status: 'ACTIVE',
      source: 'INSURANCE_CRM',
      import_source_id: null,
      last_interaction: null,
      notes: null,
      notes_list: [],
      activities: [],
      policies: [],
      cnp: null,
      address: null,
      source_data: { canonical_client_id: CANONICAL_ID },
    } as unknown as InsuranceClientDetailItem

    it('archives and restores canonical client via PATCH /api/clients/[id]', async () => {
      const fetchSpy = vi
        .spyOn(globalThis, 'fetch')
        .mockResolvedValueOnce(
          new Response(JSON.stringify({ client: { id: CANONICAL_ID, status: 'ARCHIVED' } }), { status: 200 })
        )
        .mockResolvedValueOnce(
          new Response(JSON.stringify({ client: { id: CANONICAL_ID, status: 'ACTIVE' } }), { status: 200 })
        )

      render(<InsuranceClientDetailView client={baseClient} />)

      const archiveBtn = screen.getByRole('button', { name: /Arhivează client/i })
      fireEvent.click(archiveBtn)

      await waitFor(() => {
        expect(fetchSpy).toHaveBeenCalledWith(
          `/api/clients/${CANONICAL_ID}`,
          expect.objectContaining({
            method: 'PATCH',
            body: JSON.stringify({ status: 'ARCHIVED' }),
          })
        )
        expect(screen.getByRole('button', { name: /Restaurează client/i })).toBeTruthy()
      })

      fireEvent.click(screen.getByRole('button', { name: /Restaurează client/i }))
      await waitFor(() => {
        expect(screen.getByRole('button', { name: /Arhivează client/i })).toBeTruthy()
      })

      fetchSpy.mockRestore()
    })
  })
})
