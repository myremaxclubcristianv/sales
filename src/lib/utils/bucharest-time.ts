const BUCHAREST_TZ = 'Europe/Bucharest'
const DATE_ONLY_RE = /^(\d{4})-(\d{2})-(\d{2})$/
const TIME_RE = /^(\d{1,2}):(\d{2})(?::(\d{2}))?$/

const bucharestDateFormatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: BUCHAREST_TZ,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
})

const bucharestDateTimeFormatter = new Intl.DateTimeFormat('en-US', {
  timeZone: BUCHAREST_TZ,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hourCycle: 'h23',
})

function extractParts(date: Date): {
  year: number
  month: number
  day: number
  hour: number
  minute: number
  second: number
} {
  const parts = bucharestDateTimeFormatter.formatToParts(date)
  const map: Record<string, string> = {}
  for (const part of parts) {
    if (part.type !== 'literal') map[part.type] = part.value
  }
  return {
    year: Number(map.year),
    month: Number(map.month),
    day: Number(map.day),
    hour: Number(map.hour) % 24,
    minute: Number(map.minute),
    second: Number(map.second),
  }
}

/**
 * Returns today's calendar date (YYYY-MM-DD) in Europe/Bucharest.
 */
export function getBucharestTodayStr(now: Date = new Date()): string {
  return bucharestDateFormatter.format(now)
}

/**
 * Formats a Date or ISO timestamp into YYYY-MM-DD in Europe/Bucharest.
 * Bare YYYY-MM-DD date-only strings are returned unchanged.
 */
export function formatBucharestDate(input: Date | string): string {
  if (typeof input === 'string') {
    const trimmed = input.trim()
    if (DATE_ONLY_RE.test(trimmed)) return trimmed
    const parsed = new Date(trimmed)
    if (Number.isNaN(parsed.getTime())) return trimmed.slice(0, 10)
    return bucharestDateFormatter.format(parsed)
  }
  return bucharestDateFormatter.format(input)
}

/**
 * Formats a Date or ISO timestamp into HH:MM (24h) in Europe/Bucharest.
 */
export function formatBucharestTime(input: Date | string): string {
  const parsed = typeof input === 'string' ? new Date(input) : input
  if (Number.isNaN(parsed.getTime())) return '09:00'
  const { hour, minute } = extractParts(parsed)
  return `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`
}

/**
 * Converts a Romanian local date (YYYY-MM-DD) and time (HH:MM) in Europe/Bucharest
 * into a UTC ISO-8601 timestamp, accurately handling EET (+02:00) / EEST (+03:00) DST.
 */
export function bucharestLocalToIso(dateStr: string, timeStr = '09:00'): string {
  const dateMatch = DATE_ONLY_RE.exec(dateStr.trim())
  if (!dateMatch) {
    throw new Error(`Invalid date format: ${dateStr}`)
  }
  const timeMatch = TIME_RE.exec(timeStr.trim())
  if (!timeMatch) {
    throw new Error(`Invalid time format: ${timeStr}`)
  }

  const year = Number(dateMatch[1])
  const month = Number(dateMatch[2])
  const day = Number(dateMatch[3])
  const hour = Number(timeMatch[1])
  const minute = Number(timeMatch[2])
  const second = timeMatch[3] ? Number(timeMatch[3]) : 0

  const targetUtcAsIfLocal = Date.UTC(year, month - 1, day, hour, minute, second)
  // Initial guess: assume UTC+2, then refine using actual timezone offset at that instant
  let candidateMs = targetUtcAsIfLocal - 2 * 3600 * 1000
  for (let i = 0; i < 2; i++) {
    const parts = extractParts(new Date(candidateMs))
    const actualAsUtc = Date.UTC(
      parts.year,
      parts.month - 1,
      parts.day,
      parts.hour,
      parts.minute,
      parts.second
    )
    const diffMs = targetUtcAsIfLocal - actualAsUtc
    candidateMs += diffMs
    if (diffMs === 0) break
  }

  return new Date(candidateMs).toISOString()
}

/**
 * Pure calendar YYYY-MM-DD arithmetic without UTC/local-timezone drift.
 */
export function addDaysToDateStr(dateStr: string, deltaDays: number): string {
  const match = DATE_ONLY_RE.exec(dateStr.trim())
  if (!match) return dateStr
  const dt = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]) + deltaDays))
  const y = dt.getUTCFullYear()
  const m = String(dt.getUTCMonth() + 1).padStart(2, '0')
  const d = String(dt.getUTCDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

export function buildDateStr(year: number, month1To12: number, day: number): string {
  const dt = new Date(Date.UTC(year, month1To12 - 1, day))
  const y = dt.getUTCFullYear()
  const m = String(dt.getUTCMonth() + 1).padStart(2, '0')
  const d = String(dt.getUTCDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}
