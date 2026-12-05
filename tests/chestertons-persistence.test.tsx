import React from 'react'
import { describe, it, expect, beforeEach, vi } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import {
  updateChestertonsRequestStatus,
  addChestertonsActivity,
  getChestertonsRequests,
  getChestertonsRequestById,
  ChestertonsPersistenceError,
} from '@/lib/db/chestertons-requests'
import { ChestertonsStatusSelect } from '@/components/ChestertonsStatusSelect'
import { ChestertonsQuickNotePopover } from '@/components/ChestertonsQuickNotePopover'
import { FakeDb, createFakeSupabase } from './helpers/fake-supabase'

// Intercept admin client in chestertons-requests.ts to use our controlled fake database
const fakeDbHolder: { db: FakeDb } = { db: new FakeDb() }
vi.mock('@/lib/supabase/admin', () => ({
  createAdminClient: () => createFakeSupabase(fakeDbHolder.db),
}))
vi.mock('@/lib/supabase/server', () => ({
  createClient: async () => createFakeSupabase(fakeDbHolder.db),
}))

describe('FAZA 2 — Chestertons Persistence & Reliability', () => {
  const req1 = 'CC88558'
  const req2 = 'CC88559'

  beforeEach(() => {
    fakeDbHolder.db = new FakeDb()
    fakeDbHolder.db.seed('chestertons_requests', [
      {
        id: '11111111-2222-3333-4444-555555555551',
        import_source_id: req1,
        cumparator: 'Test Buyer One',
        telefon: '0711111111',
        tip_lead: 'Apartament',
        parsed_status: 'Activa',
        crm_status: 'NESUNAT',
        last_contact_at: null,
        next_follow_up_at: null,
        crm_notes: null,
      },
      {
        id: '11111111-2222-3333-4444-555555555552',
        import_source_id: req2,
        cumparator: 'Test Buyer Two',
        telefon: '0722222222',
        tip_lead: 'Casa',
        parsed_status: 'Activa',
        crm_status: 'NESUNAT',
        last_contact_at: null,
        next_follow_up_at: null,
        crm_notes: null,
      },
    ])
    fakeDbHolder.db.seed('chestertons_request_activities', [])
  })

  describe('Database / Server Persistence Engine', () => {
    it('modifies status and confirms the database persisted the new value & audit log', async () => {
      const res = await updateChestertonsRequestStatus(req1, 'INTERESAT', 'Clientul dorește 3 camere')
      expect(res.success).toBe(true)
      expect(res.crm_status).toBe('INTERESAT')

      // Confirm in DB row
      const reqRow = fakeDbHolder.db.rows('chestertons_requests').find((r) => r.import_source_id === req1)
      expect(reqRow?.crm_status).toBe('INTERESAT')

      // Confirm audit activity row
      const actRows = fakeDbHolder.db.rows('chestertons_request_activities')
      expect(actRows).toHaveLength(1)
      expect(actRows[0].request_id).toBe(req1)
      expect(actRows[0].status_to).toBe('INTERESAT')
      expect(actRows[0].note).toContain('Clientul dorește 3 camere')
    })

    it('saves a note, confirms DB persistence, and records last_contact_at for contact actions', async () => {
      const act = await addChestertonsActivity(req1, 'CALL', 'Apelat, discutat 10 minute, interesat de Floreasca')
      expect(act.note).toBe('Apelat, discutat 10 minute, interesat de Floreasca')
      expect(act.activity_type).toBe('CALL')

      const storedAct = fakeDbHolder.db.rows('chestertons_request_activities')
      expect(storedAct).toHaveLength(1)
      expect(storedAct[0].note).toBe('Apelat, discutat 10 minute, interesat de Floreasca')

      // last_contact_at must be populated
      const reqRow = fakeDbHolder.db.rows('chestertons_requests').find((r) => r.import_source_id === req1)
      expect(reqRow?.last_contact_at).not.toBeNull()
    })

    it('reloads list and single record, verifying both values persist across queries', async () => {
      // 1. Write status and note
      await updateChestertonsRequestStatus(req1, 'AM_VORBIT')
      await addChestertonsActivity(req1, 'NOTE', 'Buget confirmat 250k EUR')

      // 2. Simulate complete page refresh / new query
      const listRes = await getChestertonsRequests({ search: 'Test Buyer One' })
      expect(listRes.requests).toHaveLength(1)
      expect(listRes.requests[0].crm_status).toBe('AM_VORBIT')
      expect(listRes.requests[0].latest_note).toBe('Buget confirmat 250k EUR')

      // 3. Single record view verification
      const single = await getChestertonsRequestById(req1)
      expect(single?.crm_status).toBe('AM_VORBIT')
      expect(single?.activities?.some((a) => a.note === 'Buget confirmat 250k EUR')).toBe(true)
    })

    it('modifying one request strictly does not affect any other request in the dataset', async () => {
      await updateChestertonsRequestStatus(req1, 'VIZIONARE')
      await addChestertonsActivity(req1, 'NOTE', 'Notiță strict pentru cererea 1')

      const req2Row = fakeDbHolder.db.rows('chestertons_requests').find((r) => r.import_source_id === req2)
      expect(req2Row?.crm_status).toBe('NESUNAT')

      const single2 = await getChestertonsRequestById(req2)
      expect(single2?.crm_status).toBe('NESUNAT')
      expect(single2?.activities).toHaveLength(0)
    })

    it('rolls back and throws ChestertonsPersistenceError when database update fails', async () => {
      fakeDbHolder.db.failNext('chestertons_requests', 'update', 'database connection timeout')

      await expect(
        updateChestertonsRequestStatus(req1, 'INTERESAT')
      ).rejects.toThrow(ChestertonsPersistenceError)

      // Value in database must NOT be changed to false success
      const row = fakeDbHolder.db.rows('chestertons_requests').find((r) => r.import_source_id === req1)
      expect(row?.crm_status).toBe('NESUNAT')
    })
  })

  describe('UI Reliability & Rollback Tests', () => {
    it('ChestertonsStatusSelect: rolls back status and displays error if API call fails', async () => {
      const user = userEvent.setup()
      // Mock API returning error
      const mockFetch = vi.fn().mockResolvedValue({
        ok: false,
        status: 500,
        json: async () => ({ error: 'Eroare la salvarea statusului în baza de date' }),
      })
      globalThis.fetch = mockFetch as unknown as typeof fetch

      const onStatusChange = vi.fn()
      render(
        <ChestertonsStatusSelect
          requestId={req1}
          currentStatus="NESUNAT"
          onStatusChange={onStatusChange}
        />
      )

      // Initial status button displays Nesunat
      const triggerBtn = screen.getByRole('button', { name: /Nesunat/i })
      expect(triggerBtn).toBeInTheDocument()

      // Click to open dropdown
      await user.click(triggerBtn)

      // Choose "Am vorbit"
      const option = screen.getByRole('button', { name: /Am vorbit/i })
      await user.click(option)

      // Should display error alert and rollback to Nesunat
      await waitFor(() => {
        expect(screen.getByRole('alert')).toHaveTextContent('Eroare la salvarea statusului în baza de date')
      })

      // The button label must have rolled back to Nesunat
      expect(screen.getByRole('button', { name: /Nesunat/i })).toBeInTheDocument()
      expect(onStatusChange).not.toHaveBeenCalled()
    })

    it('ChestertonsQuickNotePopover: preserves typed draft on error and displays error message', async () => {
      const user = userEvent.setup()
      const mockFetch = vi.fn().mockResolvedValue({
        ok: false,
        status: 500,
        json: async () => ({ error: 'Eroare server Chestertons' }),
      })
      globalThis.fetch = mockFetch as unknown as typeof fetch

      render(<ChestertonsQuickNotePopover requestId={req1} />)

      // Open popover
      await user.click(screen.getByRole('button', { name: /Notiță/i }))

      const textarea = screen.getByPlaceholderText(/Scrie o notiță/i) as HTMLTextAreaElement
      await user.type(textarea, 'Discuție preț negociat la 240.000 EUR')

      await user.click(screen.getByRole('button', { name: 'Salvează' }))

      await waitFor(() => {
        expect(screen.getByText('Eroare server Chestertons')).toBeInTheDocument()
      })

      // Draft must be preserved!
      expect(textarea.value).toBe('Discuție preț negociat la 240.000 EUR')
    })
  })
})
