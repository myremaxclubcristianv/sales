import { describe, it, expect, vi, beforeEach } from 'vitest'
import { NextRequest } from 'next/server'

const mockInsert = vi.fn(async () => ({ error: null }))
let mockAdminAuthSuccess = true

vi.mock('@/lib/supabase/admin', () => ({
  createAdminClient: vi.fn(() => ({
    from: vi.fn((table: string) => {
      if (table === 'audit_logs') {
        return { insert: mockInsert }
      }
      return { insert: vi.fn(async () => ({ error: null })) }
    }),
  })),
}))

vi.mock('@/lib/auth/admin-auth', () => ({
  requireAdminSession: vi.fn(async () =>
    mockAdminAuthSuccess
      ? { success: true, user: { id: '55555555-5555-4555-8555-555555555555', email: 'admin@example.test' } }
      : {
          success: false,
          response: new Response(JSON.stringify({ error: 'Forbidden' }), { status: 403 }),
        }
  ),
}))

vi.mock('@/lib/db/insurance-isolated', () => ({
  getInsuranceClientById: vi.fn(async (id: string) => ({ id, full_name: 'Test Client' })),
}))

vi.mock('@/lib/db/insurance-financial', () => ({
  getExpenseById: vi.fn(async () => null),
  updateExpense: vi.fn(async (id: string, data: Record<string, unknown>) => ({ id, ...data })),
  deleteExpense: vi.fn(async () => true),
  getIncomeById: vi.fn(async () => null),
  updateIncome: vi.fn(async (id: string, data: Record<string, unknown>) => ({ id, ...data })),
  deleteIncome: vi.fn(async () => true),
  FinancialValidationError: class extends Error { status = 400 },
  FinancialPersistenceError: class extends Error { status = 500 },
}))

import { sanitizeAuditMetadata, recordAuditEvent } from '@/lib/db/audit'
import { GET as insuranceClientByIdGet } from '@/app/api/insurance/clients/[id]/route'
import { PUT as expensePut, DELETE as expenseDelete } from '@/app/api/admin/insurance/financial/expenses/[id]/route'

describe('Phase 3.1: Recursive Audit Redaction, Schema Alignment & Auth Hardening', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockAdminAuthSuccess = true
    mockInsert.mockResolvedValue({ error: null })
  })

  it('recursively redacts sensitive keys across nested objects and arrays', () => {
    const sanitized = sanitizeAuditMetadata({
      cnp: '1900101123456',
      CNP: '2900101123456',
      password: 'pw',
      token: 'tok',
      secret: 'sec',
      cookie: 'ck',
      key: 'k',
      authorization: 'Bearer abc',
      access_token: 'at',
      refresh_token: 'rt',
      nested: {
        user_cnp: '1900101123456',
        headers: { Authorization: 'Bearer xyz' },
        items: [{ apiKey: '1234', safeField: 'ok' }],
      },
      safeTop: 'preserved',
    })

    expect(sanitized.cnp).toBe('[REDACTED]')
    expect(sanitized.CNP).toBe('[REDACTED]')
    expect(sanitized.password).toBe('[REDACTED]')
    expect(sanitized.token).toBe('[REDACTED]')
    expect(sanitized.secret).toBe('[REDACTED]')
    expect(sanitized.cookie).toBe('[REDACTED]')
    expect(sanitized.key).toBe('[REDACTED]')
    expect(sanitized.authorization).toBe('[REDACTED]')
    expect(sanitized.access_token).toBe('[REDACTED]')
    expect(sanitized.refresh_token).toBe('[REDACTED]')
    expect((sanitized.nested as Record<string, unknown>).user_cnp).toBe('[REDACTED]')
    expect(((sanitized.nested as Record<string, unknown>).headers as Record<string, unknown>).Authorization).toBe('[REDACTED]')
    expect((((sanitized.nested as Record<string, unknown>).items as Array<Record<string, unknown>>)[0]).apiKey).toBe('[REDACTED]')
    expect((((sanitized.nested as Record<string, unknown>).items as Array<Record<string, unknown>>)[0]).safeField).toBe('ok')
    expect(sanitized.safeTop).toBe('preserved')
  })

  it('writes to exact public.audit_logs columns (old_values/new_values) and returns { ok: false } on DB failure', async () => {
    const res = await recordAuditEvent({
      actorId: '55555555-5555-4555-8555-555555555555',
      actorEmail: 'admin@example.test',
      entityType: 'client',
      entityId: '11111111-1111-4111-8111-111111111111',
      action: 'UPDATE',
      changedFields: ['status', 'cnp'],
      oldValues: { status: 'ACTIVE', cnp: '1900101123456' },
      newValues: { status: 'ARCHIVED', token: 'abc' },
    })

    expect(res.ok).toBe(true)
    expect(mockInsert).toHaveBeenCalledWith(
      expect.objectContaining({
        user_id: '55555555-5555-4555-8555-555555555555',
        action: 'client.UPDATE',
        entity_type: 'client',
        entity_id: '11111111-1111-4111-8111-111111111111',
        old_values: { status: 'ACTIVE', cnp: '[REDACTED]' },
        new_values: expect.objectContaining({
          actor_email: 'admin@example.test',
          changed_fields: ['status'],
          status: 'ARCHIVED',
          token: '[REDACTED]',
        }),
      })
    )

    mockInsert.mockResolvedValueOnce({ error: { message: 'RLS denied' } as never })
    const failedRes = await recordAuditEvent({
      entityType: 'client',
      entityId: '11111111-1111-4111-8111-111111111111',
      action: 'DELETE',
    })
    expect(failedRes.ok).toBe(false)
    expect(failedRes.error).toBe('RLS denied')
  })

  it('rejects non-admin access on GET /api/insurance/clients/[id] with 403', async () => {
    mockAdminAuthSuccess = false
    const res = await insuranceClientByIdGet(
      new NextRequest('http://localhost/api/insurance/clients/c-1'),
      { params: Promise.resolve({ id: 'c-1' }) }
    )
    expect(res.status).toBe(403)
  })

  it('records audit events on financial expense PUT and DELETE', async () => {
    const putRes = await expensePut(
      new Request('http://localhost/api/admin/insurance/financial/expenses/e-1', {
        method: 'PUT',
        body: JSON.stringify({ description: 'Updated' }),
      }),
      { params: Promise.resolve({ id: '77777777-7777-4777-8777-777777777777' }) }
    )
    expect(putRes.status).toBe(200)
    expect(mockInsert).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'insurance_financial_expense.UPDATE' })
    )

    const delRes = await expenseDelete(
      new Request('http://localhost/api/admin/insurance/financial/expenses/e-1', {
        method: 'DELETE',
      }),
      { params: Promise.resolve({ id: '77777777-7777-4777-8777-777777777777' }) }
    )
    expect(delRes.status).toBe(200)
    expect(mockInsert).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'insurance_financial_expense.DELETE' })
    )
  })
})
