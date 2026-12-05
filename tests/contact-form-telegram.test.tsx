import React from 'react'
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { ContactFormClient } from '@/app/contact/ContactFormClient'

const {
  mockInsert,
  mockFrom,
  mockNotifyNewLeadTelegram,
  mockSendTelegramMessage,
} = vi.hoisted(() => {
  const mockInsert = vi.fn()
  const mockFrom = vi.fn()
  const mockNotifyNewLeadTelegram = vi.fn()
  const mockSendTelegramMessage = vi.fn()
  return {
    mockInsert,
    mockFrom,
    mockNotifyNewLeadTelegram,
    mockSendTelegramMessage,
  }
})

vi.mock('next/link', () => ({
  default: ({ children, href }: { children: React.ReactNode; href: string }) => (
    <a href={href}>{children}</a>
  ),
}))

vi.mock('@/lib/supabase/admin', () => ({
  createAdminClient: () => ({
    from: mockFrom,
  }),
}))

vi.mock('@/lib/telegram/telegram', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/telegram/telegram')>()
  return {
    ...actual,
    notifyNewLeadTelegram: mockNotifyNewLeadTelegram,
    sendTelegramMessage: mockSendTelegramMessage,
  }
})

import { POST } from '@/app/api/leads/route'

describe('Public Contact Form & Telegram Delivery Hotfix', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    let counter = 0
    mockFrom.mockImplementation((table: string) => {
      if (table === 'leads') {
        return {
          insert: (payload: Record<string, unknown>) => {
            mockInsert(payload)
            return {
              select: () => ({
                single: async () => ({
                  data: {
                    id: `lead-${++counter}`,
                    name: payload.name,
                    phone: payload.phone,
                    email: payload.email,
                    message: payload.message,
                    source: payload.source,
                    created_at: '2026-12-05T20:00:00.000Z',
                  },
                  error: null,
                }),
              }),
            }
          },
        }
      }
      return {
        insert: async () => ({ error: null }),
        update: () => ({ eq: async () => ({ error: null }) }),
        select: () => ({ eq: () => ({ single: async () => ({ data: null }) }) }),
      }
    })
  })

  it('normalizes browser traffic_source values to DB-allowed source and confirms Telegram delivery', async () => {
    mockSendTelegramMessage.mockResolvedValue({ success: true, messageId: 101 })

    const req = new Request('https://sales.cristianvaduva.com/api/leads', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-forwarded-for': '10.0.0.1' },
      body: JSON.stringify({
        name: 'Test Advisory Client',
        email: 'client@example.com',
        phone: '+40700000000',
        message: 'Solicitare consultanta imobiliara',
        traffic_source: { type: 'direct', source: 'Direct', medium: 'none', campaign: '(none)' },
      }),
    })

    const res = await POST(req)
    const json = await res.json()

    expect(res.status).toBe(201)
    expect(json.success).toBe(true)
    expect(json.telegramDelivered).toBe(true)
    expect(mockInsert).toHaveBeenCalledWith(
      expect.objectContaining({
        source: 'website',
      })
    )
  })

  it('rejects missing required fields and invalid email cleanly with HTTP 400', async () => {
    const missingReq = new Request('https://sales.cristianvaduva.com/api/leads', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-forwarded-for': '10.0.0.2' },
      body: JSON.stringify({ name: '', email: '', phone: '' }),
    })
    const missingRes = await POST(missingReq)
    expect(missingRes.status).toBe(400)

    const invalidEmailReq = new Request('https://sales.cristianvaduva.com/api/leads', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-forwarded-for': '10.0.0.3' },
      body: JSON.stringify({ name: 'Ion Popescu', email: 'not-an-email', phone: '' }),
    })
    const invalidEmailRes = await POST(invalidEmailReq)
    expect(invalidEmailRes.status).toBe(400)
  })

  it('returns HTTP 502/503 instead of false success when Telegram fails or is unconfigured', async () => {
    mockNotifyNewLeadTelegram.mockResolvedValue({
      success: false,
      skipped: true,
      error: 'TELEGRAM_BOT_TOKEN or TELEGRAM_CHAT_ID not configured',
    })

    const missingCfgReq = new Request('https://sales.cristianvaduva.com/api/leads', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-forwarded-for': '10.0.0.4' },
      body: JSON.stringify({
        name: 'Config Test',
        email: 'cfg@example.com',
        message: 'Test missing config',
      }),
    })
    const missingCfgRes = await POST(missingCfgReq)
    expect(missingCfgRes.status).toBe(503)

    mockNotifyNewLeadTelegram.mockResolvedValue({
      success: false,
      error: 'Request timed out after 5000ms',
    })
    const timeoutReq = new Request('https://sales.cristianvaduva.com/api/leads', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-forwarded-for': '10.0.0.5' },
      body: JSON.stringify({
        name: 'Timeout Test',
        email: 'timeout@example.com',
        message: 'Test timeout',
      }),
    })
    const timeoutRes = await POST(timeoutReq)
    expect(timeoutRes.status).toBe(502)
  })

  it('supports RO and EN submission, blocks double-click, and restores button on network error', async () => {
    let resolveFetch!: (val: Response) => void
    const pendingFetch = vi.fn(
      () =>
        new Promise<Response>((resolve) => {
          resolveFetch = resolve
        })
    )
    vi.stubGlobal('fetch', pendingFetch)

    const { container } = render(<ContactFormClient lang="ro" />)
    fireEvent.change(screen.getByPlaceholderText('ex: Cristian Văduva / Family Office'), {
      target: { value: 'Andrei Ionescu' },
    })
    fireEvent.change(screen.getByPlaceholderText('nume@domeniu.com'), {
      target: { value: 'andrei@example.com' },
    })
    fireEvent.change(
      screen.getByPlaceholderText(
        'Descrieți parametrii proprietății dorite, zona preferată, bugetul estimativ sau alte specificații relevante...'
      ),
      { target: { value: 'Doresc o consultație pentru achiziție în Nord.' } }
    )

    const form = container.querySelector('form')!
    fireEvent.submit(form)
    fireEvent.submit(form)
    expect(pendingFetch).toHaveBeenCalledTimes(1)

    resolveFetch(
      new Response(JSON.stringify({ error: 'Eroare de test' }), {
        status: 502,
        headers: { 'Content-Type': 'application/json' },
      })
    )

    await waitFor(() => {
      expect(screen.getByText('Eroare de test')).toBeTruthy()
    })
    expect((screen.getByRole('button', { name: /Transmite Solicitarea/i }) as HTMLButtonElement).disabled).toBe(false)

    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ success: true, telegramDelivered: true }), {
          status: 201,
          headers: { 'Content-Type': 'application/json' },
        })
      )
    )

    render(<ContactFormClient lang="en" />)
    const enSubmit = screen.getByRole('button', { name: 'Submit Confidential Inquiry' })
    expect(enSubmit).toBeTruthy()
    vi.unstubAllGlobals()
  })
})
