import type { SupabaseClient } from '@supabase/supabase-js'
import { createAdminClient } from '@/lib/supabase/admin'

const SENSITIVE_KEY_RE =
  /(cnp|password|token|secret|cookie|key|authorization|access_token|refresh_token|service_role)/i
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export interface AuditEventInput {
  supabase?: SupabaseClient
  actorId?: string | null
  actorEmail?: string | null
  entityType: string
  entityId: string
  action: 'CREATE' | 'UPDATE' | 'ARCHIVE' | 'RESTORE' | 'DELETE'
  changedFields?: string[]
  oldValues?: Record<string, unknown> | null
  newValues?: Record<string, unknown> | null
  metadata?: Record<string, unknown>
}

export function sanitizeAuditValue(value: unknown, depth = 0): unknown {
  if (depth > 8 || value === null || value === undefined) return value
  if (Array.isArray(value)) {
    return value.map((item) => sanitizeAuditValue(item, depth + 1))
  }
  if (typeof value === 'object') {
    const clean: Record<string, unknown> = {}
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (SENSITIVE_KEY_RE.test(k)) {
        clean[k] = '[REDACTED]'
      } else {
        clean[k] = sanitizeAuditValue(v, depth + 1)
      }
    }
    return clean
  }
  return value
}

export function sanitizeAuditMetadata(input?: Record<string, unknown> | null): Record<string, unknown> {
  if (!input || typeof input !== 'object') return {}
  return sanitizeAuditValue(input, 0) as Record<string, unknown>
}

/**
 * Audit log writer aligned with production public.audit_logs schema:
 * (user_id, action, entity_type, entity_id, old_values, new_values, created_at).
 * Uses service_role (createAdminClient) because public.audit_logs RLS restricts
 * INSERT/ALL to service_role; falls back to provided supabase client in tests.
 * Never logs plaintext CNP, passwords, tokens, or authorization headers.
 */
export async function recordAuditEvent(input: AuditEventInput): Promise<{ ok: boolean; error?: string }> {
  try {
    let writer: SupabaseClient | undefined = input.supabase
    try {
      writer = createAdminClient()
    } catch {
      // Fallback to caller-provided client in unit tests without service-role env
    }
    if (!writer) {
      return { ok: false, error: 'No Supabase client available for audit log' }
    }

    const sanitizedNew = sanitizeAuditMetadata({
      actor_email: input.actorEmail || null,
      changed_fields: (input.changedFields || []).filter((f) => !SENSITIVE_KEY_RE.test(f)),
      ...(input.newValues || {}),
      ...(input.metadata || {}),
    })

    const sanitizedOld = input.oldValues ? sanitizeAuditMetadata(input.oldValues) : null

    const { error } = await writer.from('audit_logs').insert({
      user_id: input.actorId && UUID_RE.test(input.actorId) ? input.actorId : null,
      action: `${input.entityType}.${input.action}`,
      entity_type: input.entityType,
      entity_id: UUID_RE.test(input.entityId) ? input.entityId : null,
      old_values: sanitizedOld,
      new_values: sanitizedNew,
      created_at: new Date().toISOString(),
    })

    if (error) {
      return { ok: false, error: error.message }
    }
    return { ok: true }
  } catch (err: unknown) {
    return { ok: false, error: err instanceof Error ? err.message : 'Audit insert failed' }
  }
}
