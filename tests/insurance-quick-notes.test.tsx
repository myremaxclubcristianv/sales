import React from 'react'
import { describe, it, expect, beforeEach, vi } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { ClientQuickNotePopover } from '@/components/ClientQuickNotePopover'
import { addClientNote, listClientNotes, ClientNoteError } from '@/lib/db/client-notes'
import { FakeDb, createFakeSupabase } from './helpers/fake-supabase'

describe('FAZA 1 — Insurance Quick Notes', () => {
  let fakeDb: FakeDb
  const testClientId = '11111111-1111-4111-8111-111111111111'
  const secondClientId = '22222222-2222-4222-8222-222222222222'

  beforeEach(() => {
    fakeDb = new FakeDb()
    fakeDb.seed('clients', [
      { id: testClientId, first_name: 'Mara', last_name: 'Ioana', category: 'INSURANCE' },
      { id: secondClientId, first_name: 'Ana', last_name: 'Maria', category: 'INSURANCE' },
    ])
    fakeDb.seed('activities', [])
  })

  describe('Database / API layer persistence tests', () => {
    it('saves a note to activities table and preserves client ID', async () => {
      const sb = createFakeSupabase(fakeDb)
      const note = await addClientNote(
        sb,
        testClientId,
        'Discutat telefonic, lipsește copie CI',
        'admin-user-id'
      )

      expect(note.client_id).toBe(testClientId)
      expect(note.type).toBe('NOTE')
      expect(note.notes).toBe('Discutat telefonic, lipsește copie CI')

      const stored = fakeDb.rows('activities')
      expect(stored).toHaveLength(1)
      expect(stored[0].client_id).toBe(testClientId)
      expect(stored[0].notes).toBe('Discutat telefonic, lipsește copie CI')
    })

    it('re-reads persisted notes from database (refresh / re-enter simulation)', async () => {
      const sb = createFakeSupabase(fakeDb)
      await addClientNote(sb, testClientId, 'Prima notiță persistentă', null)

      // Simulate a fresh connection / new query after reload
      const loaded = await listClientNotes(sb, testClientId)
      expect(loaded).toHaveLength(1)
      expect(loaded[0].notes).toBe('Prima notiță persistentă')
    })

    it('adds a second note without overwriting or losing the first note', async () => {
      const sb = createFakeSupabase(fakeDb)
      await addClientNote(sb, testClientId, 'Notița 1: Sunat client', null)
      await addClientNote(sb, testClientId, 'Notița 2: Trimis ofertă pe WhatsApp', null)

      const loaded = await listClientNotes(sb, testClientId)
      expect(loaded).toHaveLength(2)
      const texts = loaded.map((n) => n.notes)
      expect(texts).toContain('Notița 1: Sunat client')
      expect(texts).toContain('Notița 2: Trimis ofertă pe WhatsApp')
    })

    it('isolates notes by client ID (modifying one client does not affect others)', async () => {
      const sb = createFakeSupabase(fakeDb)
      await addClientNote(sb, testClientId, 'Notiță pentru Mara', null)
      await addClientNote(sb, secondClientId, 'Notiță pentru Ana', null)

      const notesClient1 = await listClientNotes(sb, testClientId)
      const notesClient2 = await listClientNotes(sb, secondClientId)

      expect(notesClient1).toHaveLength(1)
      expect(notesClient1[0].notes).toBe('Notiță pentru Mara')

      expect(notesClient2).toHaveLength(1)
      expect(notesClient2[0].notes).toBe('Notiță pentru Ana')
    })

    it('fails safely with descriptive error on invalid client or empty note', async () => {
      const sb = createFakeSupabase(fakeDb)
      await expect(addClientNote(sb, 'not-a-uuid', 'text', null)).rejects.toThrow(ClientNoteError)
      await expect(addClientNote(sb, testClientId, '   ', null)).rejects.toThrow('Notița nu poate fi goală.')
    })
  })

  describe('UI Component Flow Tests', () => {
    let mockFetch: ReturnType<typeof vi.fn>

    beforeEach(() => {
      mockFetch = vi.fn(async (url: string, init?: RequestInit) => {
        if (url.includes(`/api/clients/${testClientId}/notes`)) {
          if (!init || init.method === 'GET' || !init.method) {
            const activities = fakeDb
              .rows('activities')
              .filter((a) => a.client_id === testClientId && a.type === 'NOTE')
            return {
              ok: true,
              json: async () => ({ notes: activities }),
            } as Response
          }
          if (init.method === 'POST') {
            const body = JSON.parse(init.body as string)
            const newRow = {
              id: `act-${Date.now()}`,
              client_id: testClientId,
              type: 'NOTE',
              title: 'Notiță rapidă',
              notes: body.note,
              date: new Date().toISOString(),
              created_at: new Date().toISOString(),
              created_by: 'admin-1',
            }
            fakeDb.rows('activities').unshift(newRow)
            return {
              ok: true,
              status: 201,
              json: async () => ({ note: newRow }),
            } as Response
          }
        }
        return { ok: false, status: 404, json: async () => ({ error: 'Not found' }) } as Response
      })
      globalThis.fetch = mockFetch as unknown as typeof fetch
    })

    it('opens popup, clearly identifies the client, saves note, confirms save, and shows in history', async () => {
      const user = userEvent.setup()
      render(
        <ClientQuickNotePopover
          clientId={testClientId}
          clientName="Mara Ioana"
          phone="0735 038 602"
        />
      )

      // 1. Click button
      const openBtn = screen.getByTestId('quick-note-button')
      await user.click(openBtn)

      // 2. Popup identifies client clearly
      expect(screen.getByText('Mara Ioana')).toBeInTheDocument()
      expect(screen.getByText('0735 038 602')).toBeInTheDocument()

      // 3. Type note
      const textarea = screen.getByLabelText('Notiță nouă')
      await user.type(textarea, 'Clientul a confirmat oferta RCA Generali')

      // 4. Save
      const saveBtn = screen.getByRole('button', { name: 'Salvează' })
      await user.click(saveBtn)

      // 5. Confirms save and shows in history
      await waitFor(() => {
        expect(screen.getByText(/Notița a fost salvată/)).toBeInTheDocument()
      })
      expect(screen.getByText('Clientul a confirmat oferta RCA Generali')).toBeInTheDocument()
    })

    it('closing and reopening the popup preserves the saved note', async () => {
      const user = userEvent.setup()
      const { unmount } = render(
        <ClientQuickNotePopover
          clientId={testClientId}
          clientName="Mara Ioana"
          phone="0735 038 602"
        />
      )

      // Open, type, save
      await user.click(screen.getByTestId('quick-note-button'))
      await user.type(screen.getByLabelText('Notiță nouă'), 'Notiță persistentă pas 1')
      await user.click(screen.getByRole('button', { name: 'Salvează' }))

      await waitFor(() => {
        expect(screen.getByText('Notiță persistentă pas 1')).toBeInTheDocument()
      })

      // Close popup via close button
      await user.click(screen.getByLabelText('Închide'))
      expect(screen.queryByTestId('quick-note-popover')).not.toBeInTheDocument()

      // Reopen popup: note must still be there!
      await user.click(screen.getByTestId('quick-note-button'))
      await waitFor(() => {
        expect(screen.getByText('Notiță persistentă pas 1')).toBeInTheDocument()
      })

      // Simulate full page refresh / component unmount & remount
      unmount()
      render(
        <ClientQuickNotePopover
          clientId={testClientId}
          clientName="Mara Ioana"
          phone="0735 038 602"
        />
      )
      await user.click(screen.getByTestId('quick-note-button'))
      await waitFor(() => {
        expect(screen.getByText('Notiță persistentă pas 1')).toBeInTheDocument()
      })
    })

    it('adding a second note keeps the first note intact in history', async () => {
      const user = userEvent.setup()
      render(
        <ClientQuickNotePopover
          clientId={testClientId}
          clientName="Mara Ioana"
          phone="0735 038 602"
        />
      )

      await user.click(screen.getByTestId('quick-note-button'))
      await user.type(screen.getByLabelText('Notiță nouă'), 'Prima notiță')
      await user.click(screen.getByRole('button', { name: 'Salvează' }))
      await waitFor(() => expect(screen.getByText('Prima notiță')).toBeInTheDocument())

      // Add second note
      await user.type(screen.getByLabelText('Notiță nouă'), 'A doua notiță')
      await user.click(screen.getByRole('button', { name: 'Salvează' }))
      await waitFor(() => expect(screen.getByText('A doua notiță')).toBeInTheDocument())

      // Both notes must be present
      expect(screen.getByText('Prima notiță')).toBeInTheDocument()
      expect(screen.getByText('A doua notiță')).toBeInTheDocument()
    })

    it('shows error on save failure and keeps the typed draft without data loss', async () => {
      const user = userEvent.setup()
      // Simulate API failure on POST
      mockFetch.mockImplementation(async (url: string, init?: RequestInit) => {
        if (init?.method === 'POST') {
          return {
            ok: false,
            status: 500,
            json: async () => ({ error: 'Eroare conexiune bază de date' }),
          } as Response
        }
        return {
          ok: true,
          json: async () => ({ notes: [] }),
        } as Response
      })

      render(
        <ClientQuickNotePopover
          clientId={testClientId}
          clientName="Mara Ioana"
          phone="0735 038 602"
        />
      )

      await user.click(screen.getByTestId('quick-note-button'))
      const textarea = screen.getByLabelText('Notiță nouă') as HTMLTextAreaElement
      await user.type(textarea, 'Text important care nu trebuie pierdut')

      await user.click(screen.getByRole('button', { name: 'Salvează' }))

      // Error must be visible
      await waitFor(() => {
        expect(screen.getByRole('alert')).toHaveTextContent('Eroare conexiune bază de date')
      })

      // The entered text MUST NOT be cleared or lost!
      expect(textarea.value).toBe('Text important care nu trebuie pierdut')
    })
  })
})
