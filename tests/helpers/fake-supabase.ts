/* eslint-disable @typescript-eslint/no-explicit-any */
/**
 * Minimal in-memory stand-in for the Supabase query builder. Rows live in `FakeDb`, which outlives
 * any component/module instance — so "refresh", "leave and come back" and "log in again" are simulated
 * by re-creating UI/clients against the SAME FakeDb, exactly like a real persistent database.
 * No production data is touched by any test.
 */

type Row = Record<string, any>
interface DbError {
  code?: string
  message: string
}

export class FakeDb {
  tables: Record<string, Row[]> = {}
  missingTables = new Set<string>()
  /** Next matching write fails with the given error (then the rule is consumed). */
  failures: { table: string; op: 'select' | 'insert' | 'update'; error: DbError }[] = []
  writes: { table: string; op: string; payload: Row }[] = []

  seed(table: string, rows: Row[]) {
    this.tables[table] = rows.map((r) => ({ ...r }))
  }
  rows(table: string) {
    return this.tables[table] || []
  }
  failNext(table: string, op: 'select' | 'insert' | 'update', message = 'simulated database failure') {
    this.failures.push({ table, op, error: { code: 'XX000', message } })
  }
}

class Query {
  private filters: ((r: Row) => boolean)[] = []
  private op: 'select' | 'insert' | 'update' = 'select'
  private payload: Row | null = null
  private orderCol: string | null = null
  private orderAsc = true
  private limitN: number | null = null
  private rangeFrom: number | null = null
  private rangeTo: number | null = null
  private returning = true
  private wantCount = false

  constructor(private db: FakeDb, private table: string) {}

  select(_cols?: string, opts?: { count?: string }) {
    if (this.op === 'select') this.returning = true
    this.wantCount = opts?.count === 'exact'
    return this
  }
  insert(row: Row) {
    this.op = 'insert'
    this.payload = row
    this.returning = false
    return this
  }
  update(patch: Row) {
    this.op = 'update'
    this.payload = patch
    this.returning = false
    return this
  }
  private addReturning() {
    this.returning = true
    return this
  }
  eq(col: string, val: any) {
    this.filters.push((r) => r[col] === val)
    return this
  }
  neq(col: string, val: any) {
    this.filters.push((r) => r[col] !== val)
    return this
  }
  is(col: string, val: any) {
    this.filters.push((r) => (r[col] ?? null) === val)
    return this
  }
  gte(col: string, val: any) {
    this.filters.push((r) => r[col] >= val)
    return this
  }
  lte(col: string, val: any) {
    this.filters.push((r) => r[col] <= val)
    return this
  }
  or(clause: string) {
    if (!clause) return this
    const parts = clause.split(',')
    this.filters.push((r) => {
      return parts.some((p) => {
        const [col, op, ...rest] = p.split('.')
        const val = rest.join('.').replace(/^%|%$/g, '')
        const rowVal = String(r[col] ?? '').toLowerCase()
        if (op === 'ilike') {
          return rowVal.includes(val.toLowerCase())
        }
        if (op === 'eq') {
          return String(r[col] ?? '') === val
        }
        return false
      })
    })
    return this
  }
  order(col: string, opts?: { ascending?: boolean }) {
    this.orderCol = col
    this.orderAsc = opts?.ascending !== false
    return this
  }
  limit(n: number) {
    this.limitN = n
    return this
  }
  range(from: number, to: number) {
    this.rangeFrom = from
    this.rangeTo = to
    return this
  }

  private run(): { data: any; error: DbError | null; count?: number | null } {
    if (this.db.missingTables.has(this.table)) {
      return {
        data: null,
        error: {
          code: 'PGRST205',
          message: `Could not find the table 'public.${this.table}' in the schema cache`,
        },
      }
    }
    const idx = this.db.failures.findIndex((f) => f.table === this.table && f.op === this.op)
    if (idx >= 0) {
      const [f] = this.db.failures.splice(idx, 1)
      return { data: null, error: f.error }
    }

    const table = (this.db.tables[this.table] ||= [])
    const matches = () => table.filter((r) => this.filters.every((f) => f(r)))

    if (this.op === 'insert') {
      const row: Row = {
        id: crypto.randomUUID(),
        created_at: new Date().toISOString(),
        ...this.payload,
      }
      table.push(row)
      this.db.writes.push({ table: this.table, op: 'insert', payload: row })
      return { data: [{ ...row }], error: null }
    }

    if (this.op === 'update') {
      const hit = matches()
      hit.forEach((r) => Object.assign(r, this.payload))
      this.db.writes.push({ table: this.table, op: 'update', payload: this.payload! })
      return { data: hit.map((r) => ({ ...r })), error: null }
    }

    let rows = matches().map((r) => ({ ...r }))
    const total = rows.length
    if (this.orderCol) {
      const c = this.orderCol
      rows.sort((a, b) => (a[c] > b[c] ? 1 : a[c] < b[c] ? -1 : 0) * (this.orderAsc ? 1 : -1))
    }
    if (this.rangeFrom !== null) rows = rows.slice(this.rangeFrom, (this.rangeTo ?? 0) + 1)
    if (this.limitN !== null) rows = rows.slice(0, this.limitN)
    return { data: rows, error: null, count: this.wantCount ? total : null }
  }

  private finish(single: 'one' | 'maybe' | null) {
    const res = this.run()
    if (res.error || !single) return res
    const arr = (res.data || []) as Row[]
    if (single === 'maybe') {
      return { data: arr[0] ?? null, error: null }
    }
    if (arr.length !== 1) {
      return { data: null, error: { code: 'PGRST116', message: 'JSON object requested, multiple (or no) rows returned' } }
    }
    return { data: arr[0], error: null }
  }

  maybeSingle() {
    return Promise.resolve(this.finish('maybe'))
  }
  single() {
    return Promise.resolve(this.finish('one'))
  }
  then(resolve: (v: any) => any, reject?: (e: any) => any) {
    return Promise.resolve(this.finish(null)).then(resolve, reject)
  }
}

// `.select()` after insert/update must keep returning rows; the first `select` call on a fresh query is a read.
const originalSelect = Query.prototype.select
Query.prototype.select = function (this: any, cols?: string, opts?: { count?: string }) {
  return originalSelect.call(this, cols, opts)
}

export function createFakeSupabase(db: FakeDb) {
  return {
    from(table: string) {
      return new Query(db, table)
    },
  } as any
}

/** Shared holder so vi.mock factories and tests refer to the same instance. */
export const state: { db: FakeDb } = { db: new FakeDb() }
export function resetDb() {
  state.db = new FakeDb()
  return state.db
}
