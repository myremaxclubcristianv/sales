import { createClient as createServerClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import {
  VERIFIED_CHESTERTONS_REQUESTS,
  type ChestertonsRequest,
} from '@/lib/data/verified-chestertons-requests-dataset'
import {
  CHESTERTONS_CRM_STATUSES,
  type ChestertonsCrmStatus,
  type ChestertonsActivityItem,
  type ChestertonsActivityType,
} from '@/lib/types/chestertons-workflow'

export type { ChestertonsRequest }

export interface ChestertonsFilterParams {
  search?: string
  status?: string // 'ALL' | 'Activa' | 'Retrasa' | 'Blank'
  crmStatus?: string // 'ALL' | 'NESUNAT' | 'AM_VORBIT' | etc.
  tipLead?: string // 'ALL' | 'Apartament' | 'Casa'
  sursa?: string
  agent?: string
  minBudget?: number
  maxBudget?: number
  sortBy?: 'id' | 'buget' | 'date' | 'status'
  sortOrder?: 'asc' | 'desc'
  page?: number
  pageSize?: number
}

export interface ChestertonsMetrics {
  totalRequests: number
  activeRequests: number
  retractedRequests: number
  blankStatusRequests: number
  apartments: number
  houses: number
  totalSources: number
  sourceBreakdown: Record<string, number>
  agentBreakdown: Record<string, number>
  crmStatusBreakdown: Record<string, number>
}

/**
 * Whether the persistent store (Supabase) can actually accept CRM workflow writes.
 * When `available` is false the UI is reading the immutable verified dataset
 * (read-only) and must NOT pretend that edits are saved.
 */
export interface ChestertonsPersistenceState {
  available: boolean
  reason?: string
}

/**
 * Error raised whenever a write could not be confirmed by the database.
 * `status` is the HTTP status the API layer should answer with.
 */
export class ChestertonsPersistenceError extends Error {
  status: number
  constructor(message: string, status = 500) {
    super(message)
    this.name = 'ChestertonsPersistenceError'
    this.status = status
  }
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const MAX_NOTE_LENGTH = 5000

interface DbErrorLike {
  code?: string
  message?: string
}

function isSchemaMissing(err: DbErrorLike | null | undefined): boolean {
  if (!err) return false
  const msg = (err.message || '').toLowerCase()
  return (
    err.code === 'PGRST205' ||
    err.code === '42P01' ||
    err.code === '42703' ||
    msg.includes('schema cache') ||
    msg.includes('does not exist')
  )
}

const SCHEMA_MISSING_MESSAGE =
  'Tabelele Chestertons nu există în baza de date (migrările 017 și 018 nu sunt aplicate). Modificarea NU a fost salvată.'

function toPersistenceError(err: DbErrorLike, fallback: string): ChestertonsPersistenceError {
  if (isSchemaMissing(err)) return new ChestertonsPersistenceError(SCHEMA_MISSING_MESSAGE, 503)
  return new ChestertonsPersistenceError(`${fallback}: ${err.message || 'eroare necunoscută'}`, 500)
}

function getWriteClient() {
  // Writes are always performed server-side with the service role, after the API
  // route has authenticated the admin session.
  return createAdminClient()
}

export function isValidCrmStatus(value: unknown): value is ChestertonsCrmStatus {
  return typeof value === 'string' && CHESTERTONS_CRM_STATUSES.some((s) => s.value === value)
}

async function getReadClient() {
  try {
    return await createServerClient()
  } catch {
    return createAdminClient()
  }
}

interface DbRequestRow extends ChestertonsRequest {
  id: string
  import_source_id: string
}

/**
 * Resolve a request by import_source_id (e.g. "CC88558") or by its real UUID.
 * The UUID column is only compared when the value is a well-formed UUID.
 */
async function fetchRequestRow(
  client: ReturnType<typeof createAdminClient>,
  rawId: string
): Promise<DbRequestRow> {
  const id = rawId.trim()
  let query = client.from('chestertons_requests').select('*')
  query = UUID_RE.test(id) ? query.eq('id', id) : query.eq('import_source_id', id)
  const { data, error } = await query.maybeSingle()
  if (error) throw toPersistenceError(error, 'Citirea cererii a eșuat')
  if (!data) throw new ChestertonsPersistenceError('Cererea nu a fost găsită în baza de date.', 404)
  return data as DbRequestRow
}

async function loadLatestNotes(
  client: ReturnType<typeof createAdminClient>,
  requestIds?: string[]
): Promise<Map<string, { note: string; at: string }>> {
  const map = new Map<string, { note: string; at: string }>()
  if (requestIds && requestIds.length === 0) return map
  let query = client
    .from('chestertons_request_activities')
    .select('request_id,note,created_at')
    .eq('activity_type', 'NOTE')
    .order('created_at', { ascending: false })
  if (requestIds && requestIds.length > 0 && typeof (query as { in?: unknown }).in === 'function') {
    query = query.in('request_id', requestIds)
  } else {
    query = query.limit(5000)
  }
  const { data, error } = await query
  if (error) throw error
  for (const row of (data || []) as { request_id: string; note: string; created_at: string }[]) {
    if (!map.has(row.request_id)) map.set(row.request_id, { note: row.note, at: row.created_at })
  }
  return map
}

/**
 * Fetch list of Chestertons Real Estate Requests with rich filtering, CRM workflow statuses, and pagination.
 * Database is the single source of truth for status / notes / follow-up. The verified dataset is only a
 * READ-ONLY fallback (flagged through `persistence.available === false`) used if the tables are missing.
 */
export async function getChestertonsRequests(filters: ChestertonsFilterParams = {}) {
  const {
    search,
    status,
    crmStatus,
    tipLead,
    sursa,
    agent,
    minBudget,
    maxBudget,
    sortBy = 'id',
    sortOrder = 'asc',
    page = 1,
    pageSize = 25,
  } = filters

  let persistence: ChestertonsPersistenceState = { available: true }

  try {
    const supabase = await getReadClient()
    let query = supabase.from('chestertons_requests').select('*', { count: 'exact' })

    if (status && status !== 'ALL') {
      query = query.eq('parsed_status', status)
    }
    if (crmStatus && crmStatus !== 'ALL') {
      query = query.eq('crm_status', crmStatus)
    }
    if (tipLead && tipLead !== 'ALL') {
      query = query.eq('tip_lead', tipLead)
    }
    if (sursa && sursa !== 'ALL') {
      if (sursa === 'BLANK') {
        query = query.is('sursa', null)
      } else {
        query = query.eq('sursa', sursa)
      }
    }
    if (agent && agent !== 'ALL') {
      query = query.eq('agent', agent)
    }
    if (minBudget !== undefined) {
      query = query.gte('parsed_buget1', minBudget)
    }
    if (maxBudget !== undefined) {
      query = query.lte('parsed_buget2', maxBudget)
    }
    if (search && search.trim()) {
      const q = search.trim()
      query = query.or(
        `cumparator.ilike.%${q}%,email.ilike.%${q}%,telefon.ilike.%${q}%,import_source_id.ilike.%${q}%,id_intern.ilike.%${q}%,agent.ilike.%${q}%,oras.ilike.%${q}%,sursa.ilike.%${q}%,titlu.ilike.%${q}%`
      )
    }

    const ascending = sortOrder !== 'desc'
    if (sortBy === 'buget') {
      query = query.order('parsed_buget2', { ascending, nullsFirst: false }).order('import_source_id', { ascending: true })
    } else if (sortBy === 'date') {
      query = query.order('data_adaugare', { ascending, nullsFirst: false }).order('import_source_id', { ascending: true })
    } else if (sortBy === 'status') {
      query = query.order('crm_status', { ascending }).order('import_source_id', { ascending: true })
    } else {
      query = query.order('import_source_id', { ascending })
    }

    const safePage = Math.max(1, page)
    const safePageSize = Math.max(1, Math.min(pageSize, 100))
    const from = (safePage - 1) * safePageSize
    const to = from + safePageSize - 1
    query = query.range(from, to)

    const { data, count, error } = await query

    if (error) {
      persistence = {
        available: false,
        reason: isSchemaMissing(error) ? SCHEMA_MISSING_MESSAGE : `Eroare bază de date: ${error.message}`,
      }
    } else {
      const rows = (data || []) as ChestertonsRequest[]
      const totalRows = count ?? rows.length

      // Empty filtered result is valid when DB has records; only flag empty table if unfiltered count === 0
      if (rows.length === 0 && totalRows === 0) {
        const hasFilters = Boolean(
          (status && status !== 'ALL') ||
            (crmStatus && crmStatus !== 'ALL') ||
            (tipLead && tipLead !== 'ALL') ||
            (sursa && sursa !== 'ALL') ||
            (agent && agent !== 'ALL') ||
            minBudget !== undefined ||
            maxBudget !== undefined ||
            (search && search.trim())
        )
        if (hasFilters) {
          return {
            requests: [],
            total: 0,
            page: safePage,
            pageSize: safePageSize,
            totalPages: 1,
            persistence,
          }
        }
        persistence = {
          available: false,
          reason:
            'Tabelul chestertons_requests este gol — importul nu a fost rulat, deci modificările nu pot fi salvate.',
        }
      } else {
        let notes = new Map<string, { note: string; at: string }>()
        try {
          notes = await loadLatestNotes(
            supabase as ReturnType<typeof createAdminClient>,
            rows.map((r) => r.import_source_id)
          )
        } catch (err) {
          persistence = {
            available: false,
            reason: isSchemaMissing(err as DbErrorLike)
              ? SCHEMA_MISSING_MESSAGE
              : `Eroare citire notițe: ${(err as DbErrorLike).message}`,
          }
        }

        const enriched = rows.map((r) => {
          const latest = notes.get(r.import_source_id)
          return {
            ...r,
            crm_status: r.crm_status || 'NESUNAT',
            last_contact_at: r.last_contact_at || null,
            next_follow_up_at: r.next_follow_up_at || null,
            crm_notes: r.crm_notes || null,
            latest_note: latest?.note ?? null,
            latest_note_at: latest?.at ?? null,
          }
        })
        return {
          requests: enriched,
          total: totalRows,
          page: safePage,
          pageSize: safePageSize,
          totalPages: Math.max(1, Math.ceil(totalRows / safePageSize)),
          persistence,
        }
      }
    }
  } catch (err) {
    persistence = {
      available: false,
      reason: `Eroare bază de date: ${err instanceof Error ? err.message : String(err)}`,
    }
  }

  // Read-only verified dataset fallback (no workflow state is ever invented or merged here).
  let items = VERIFIED_CHESTERTONS_REQUESTS.map((r) => ({
    ...r,
    crm_status: 'NESUNAT',
    last_contact_at: null as string | null,
    next_follow_up_at: null as string | null,
    crm_notes: null as string | null,
    latest_note: null as string | null,
    latest_note_at: null as string | null,
  }))

  if (status && status !== 'ALL') {
    items = items.filter((r) => r.parsed_status === status)
  }
  if (crmStatus && crmStatus !== 'ALL') {
    items = items.filter((r) => r.crm_status === crmStatus)
  }
  if (tipLead && tipLead !== 'ALL') {
    items = items.filter((r) => r.tip_lead === tipLead)
  }
  if (sursa && sursa !== 'ALL') {
    if (sursa === 'BLANK') {
      items = items.filter((r) => !r.sursa || r.sursa.trim() === '')
    } else {
      items = items.filter((r) => r.sursa === sursa)
    }
  }
  if (agent && agent !== 'ALL') {
    items = items.filter((r) => r.agent === agent)
  }
  if (minBudget !== undefined) {
    items = items.filter((r) => r.parsed_buget1 !== null && r.parsed_buget1 >= minBudget)
  }
  if (maxBudget !== undefined) {
    items = items.filter((r) => r.parsed_buget2 !== null && r.parsed_buget2 <= maxBudget)
  }
  if (search && search.trim()) {
    const q = search.trim().toLowerCase()
    items = items.filter((r) => {
      return (
        r.cumparator.toLowerCase().includes(q) ||
        (r.email && r.email.toLowerCase().includes(q)) ||
        (r.telefon && r.telefon.toLowerCase().includes(q)) ||
        r.import_source_id.toLowerCase().includes(q) ||
        (r.id_intern && r.id_intern.toLowerCase().includes(q)) ||
        (r.agent && r.agent.toLowerCase().includes(q)) ||
        (r.oras && r.oras.toLowerCase().includes(q)) ||
        (r.sursa && r.sursa.toLowerCase().includes(q)) ||
        (r.titlu && r.titlu.toLowerCase().includes(q)) ||
        (r.observatii && r.observatii.toLowerCase().includes(q)) ||
        (r.crm_status && r.crm_status.toLowerCase().includes(q))
      )
    })
  }

  const total = items.length
  const from = (page - 1) * pageSize
  const paginated = items.slice(from, from + pageSize)

  return {
    requests: paginated,
    total,
    page,
    pageSize,
    totalPages: Math.ceil(total / pageSize),
    persistence,
  }
}

/**
 * Fetch a single Chestertons Request by import_source_id or UUID, including its persisted activity timeline.
 */
export async function getChestertonsRequestById(
  id: string
): Promise<(ChestertonsRequest & { persistence?: ChestertonsPersistenceState }) | null> {
  const normId = id.trim()

  try {
    const supabase = await getReadClient()
    let query = supabase.from('chestertons_requests').select('*')
    query = UUID_RE.test(normId) ? query.eq('id', normId) : query.eq('import_source_id', normId)
    const { data, error } = await query.maybeSingle()

    if (error) throw error

    if (data) {
      const row = data as DbRequestRow
      // Activities are keyed by import_source_id (never by the UI-supplied id, which may be the UUID).
      const { data: dbActivities, error: actErr } = await supabase
        .from('chestertons_request_activities')
        .select('*')
        .eq('request_id', row.import_source_id)
        .order('created_at', { ascending: false })
      if (actErr) throw actErr

      return {
        ...row,
        crm_status: row.crm_status || 'NESUNAT',
        last_contact_at: row.last_contact_at || null,
        next_follow_up_at: row.next_follow_up_at || null,
        crm_notes: row.crm_notes || null,
        activities: (dbActivities || []) as ChestertonsActivityItem[],
        persistence: { available: true },
      }
    }
  } catch (err) {
    const e = err as DbErrorLike
    const reason = isSchemaMissing(e) ? SCHEMA_MISSING_MESSAGE : `Eroare bază de date: ${e.message}`
    const found = VERIFIED_CHESTERTONS_REQUESTS.find(
      (r) => r.id === normId || r.import_source_id === normId
    )
    if (!found) return null
    return {
      ...found,
      crm_status: 'NESUNAT',
      last_contact_at: null,
      next_follow_up_at: null,
      crm_notes: null,
      activities: [],
      persistence: { available: false, reason },
    }
  }

  // Table reachable but the row is not there: read-only dataset fallback, flagged as non-persistent.
  const found = VERIFIED_CHESTERTONS_REQUESTS.find(
    (r) => r.id === normId || r.import_source_id === normId
  )
  if (!found) return null
  return {
    ...found,
    crm_status: 'NESUNAT',
    last_contact_at: null,
    next_follow_up_at: null,
    crm_notes: null,
    activities: [],
    persistence: {
      available: false,
      reason: 'Cererea nu există în baza de date (importul nu a fost rulat).',
    },
  }
}

/**
 * Update CRM status. The write is verified (exactly one row returned with the new value) and an
 * audit activity is inserted. Throws ChestertonsPersistenceError if the DB did not confirm.
 */
export async function updateChestertonsRequestStatus(
  requestId: string,
  newStatusRaw: string,
  note?: string,
  authorName: string = 'Agent Real Estate',
  userId?: string | null
): Promise<{
  success: boolean
  crm_status: ChestertonsCrmStatus
  activity: ChestertonsActivityItem | null
}> {
  if (!isValidCrmStatus(newStatusRaw)) {
    throw new ChestertonsPersistenceError('Status CRM invalid.', 400)
  }
  const newStatus = newStatusRaw
  const admin = getWriteClient()

  const current = await fetchRequestRow(admin, requestId)
  const key = current.import_source_id
  const oldStatus = (current.crm_status || 'NESUNAT') as ChestertonsCrmStatus

  if (oldStatus === newStatus) {
    return { success: true, crm_status: newStatus, activity: null }
  }

  const nowIso = new Date().toISOString()
  const updatePayload: Record<string, unknown> = {
    crm_status: newStatus,
    updated_at: nowIso,
  }
  if (newStatus !== 'NESUNAT') {
    updatePayload.last_contact_at = nowIso
  }

  const { data: updated, error: updErr } = await admin
    .from('chestertons_requests')
    .update(updatePayload)
    .eq('import_source_id', key)
    .select('import_source_id,crm_status,last_contact_at')

  if (updErr) throw toPersistenceError(updErr, 'Salvarea statusului a eșuat')
  if (!updated || updated.length !== 1 || updated[0].crm_status !== newStatus) {
    throw new ChestertonsPersistenceError(
      'Baza de date nu a confirmat actualizarea statusului (0 sau mai multe rânduri afectate).',
      500
    )
  }

  const activityText =
    note && note.trim()
      ? `Status modificat: ${oldStatus} → ${newStatus}. Notă: ${note.trim()}`
      : `Status modificat: ${oldStatus} → ${newStatus}`

  const { data: activity, error: actErr } = await admin
    .from('chestertons_request_activities')
    .insert({
      request_id: key,
      activity_type: 'STATUS_CHANGE',
      status_from: oldStatus,
      status_to: newStatus,
      note: activityText,
      created_by: authorName,
      user_id: userId && UUID_RE.test(userId) ? userId : null,
    })
    .select()
    .single()

  if (actErr || !activity) {
    // Keep status and audit trail consistent: roll the status and last_contact_at back.
    await admin
      .from('chestertons_requests')
      .update({
        crm_status: oldStatus,
        last_contact_at: current.last_contact_at || null,
        updated_at: new Date().toISOString(),
      })
      .eq('import_source_id', key)
    throw toPersistenceError(
      actErr || { message: 'jurnalul de activitate nu a fost confirmat' },
      'Salvarea jurnalului de activitate a eșuat (statusul a fost restaurat)'
    )
  }

  return { success: true, crm_status: newStatus, activity: activity as ChestertonsActivityItem }
}

/**
 * Add a Note or Activity to a Chestertons request. Resolves only after the DB returns the stored row.
 */
export async function addChestertonsActivity(
  requestId: string,
  activityType: ChestertonsActivityType,
  note: string,
  authorName: string = 'Agent Real Estate',
  userId?: string | null
): Promise<ChestertonsActivityItem> {
  const text = (note || '').trim()
  if (!text) throw new ChestertonsPersistenceError('Textul notiței este obligatoriu.', 400)
  if (text.length > MAX_NOTE_LENGTH) {
    throw new ChestertonsPersistenceError(`Notița depășește ${MAX_NOTE_LENGTH} de caractere.`, 400)
  }

  const admin = getWriteClient()
  const current = await fetchRequestRow(admin, requestId)
  const key = current.import_source_id
  const nowIso = new Date().toISOString()

  const { data: activity, error } = await admin
    .from('chestertons_request_activities')
    .insert({
      request_id: key,
      activity_type: activityType,
      note: text,
      created_at: nowIso,
      created_by: authorName,
      user_id: userId && UUID_RE.test(userId) ? userId : null,
    })
    .select()
    .single()

  if (error || !activity) {
    throw toPersistenceError(error || { message: 'inserarea nu a fost confirmată' }, 'Salvarea notiței a eșuat')
  }

  const isContactAction = ['CALL', 'WHATSAPP', 'EMAIL', 'MEETING', 'VIEWING'].includes(activityType)
  if (isContactAction) {
    const { data: upd, error: updErr } = await admin
      .from('chestertons_requests')
      .update({ last_contact_at: nowIso, updated_at: nowIso })
      .eq('import_source_id', key)
      .select('import_source_id')
    if (updErr || !upd || upd.length !== 1) {
      throw toPersistenceError(
        updErr || { message: 'last_contact_at nu a fost confirmat' },
        'Notița a fost salvată dar „ultimul contact” nu a putut fi actualizat'
      )
    }
  }

  return activity as ChestertonsActivityItem
}

/**
 * Update Next Follow-Up timestamp (verified write).
 */
export async function updateChestertonsFollowUp(
  requestId: string,
  nextFollowUpAt: string | null
): Promise<{ success: boolean; next_follow_up_at: string | null }> {
  const admin = getWriteClient()
  const current = await fetchRequestRow(admin, requestId)

  const { data: updated, error } = await admin
    .from('chestertons_requests')
    .update({ next_follow_up_at: nextFollowUpAt, updated_at: new Date().toISOString() })
    .eq('import_source_id', current.import_source_id)
    .select('import_source_id,next_follow_up_at')

  if (error) throw toPersistenceError(error, 'Salvarea follow-up-ului a eșuat')
  if (!updated || updated.length !== 1) {
    throw new ChestertonsPersistenceError('Baza de date nu a confirmat actualizarea follow-up-ului.', 500)
  }
  return { success: true, next_follow_up_at: updated[0].next_follow_up_at ?? null }
}

/**
 * Calculate dataset metrics from the live Supabase chestertons_requests table,
 * safely paginating in 1,000-row chunks to avoid PostgREST row-limit truncation.
 * Falls back to VERIFIED_CHESTERTONS_REQUESTS only when the table is missing or empty.
 */
export async function getChestertonsMetrics(): Promise<ChestertonsMetrics> {
  type MetricRow = {
    import_source_id: string
    crm_status: string | null
    parsed_status: string | null
    tip_lead: string | null
    sursa: string | null
    agent: string | null
  }

  let dbRows: MetricRow[] = []
  try {
    const supabase = await getReadClient()
    const chunkSize = 1000
    let from = 0
    while (true) {
      const { data, error } = await supabase
        .from('chestertons_requests')
        .select('import_source_id,crm_status,parsed_status,tip_lead,sursa,agent')
        .order('import_source_id', { ascending: true })
        .range(from, from + chunkSize - 1)
      if (error || !data) {
        dbRows = []
        break
      }
      dbRows.push(...(data as MetricRow[]))
      if (data.length < chunkSize) break
      from += chunkSize
    }
  } catch {
    dbRows = []
  }

  const rows: MetricRow[] =
    dbRows.length > 0
      ? dbRows
      : VERIFIED_CHESTERTONS_REQUESTS.map((r) => ({
          import_source_id: r.import_source_id,
          crm_status: 'NESUNAT',
          parsed_status: r.parsed_status,
          tip_lead: r.tip_lead,
          sursa: r.sursa,
          agent: r.agent,
        }))

  const sourceBreakdown: Record<string, number> = {}
  const agentBreakdown: Record<string, number> = {}
  const crmStatusBreakdown: Record<string, number> = {}

  let activeRequests = 0
  let retractedRequests = 0
  let blankStatusRequests = 0
  let apartments = 0
  let houses = 0

  for (const r of rows) {
    const crmSt = r.crm_status || 'NESUNAT'
    crmStatusBreakdown[crmSt] = (crmStatusBreakdown[crmSt] || 0) + 1

    if (r.parsed_status === 'Activa') activeRequests++
    else if (r.parsed_status === 'Retrasa') retractedRequests++
    else blankStatusRequests++

    if (r.tip_lead === 'Apartament') apartments++
    else if (r.tip_lead === 'Casa') houses++

    const src = r.sursa || 'Nespecificat'
    sourceBreakdown[src] = (sourceBreakdown[src] || 0) + 1

    const ag = r.agent || 'Nespecificat'
    agentBreakdown[ag] = (agentBreakdown[ag] || 0) + 1
  }

  return {
    totalRequests: rows.length,
    activeRequests,
    retractedRequests,
    blankStatusRequests,
    apartments,
    houses,
    totalSources: Object.keys(sourceBreakdown).length,
    sourceBreakdown,
    agentBreakdown,
    crmStatusBreakdown,
  }
}
