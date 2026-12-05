/**
 * SALES CRM — Insurance Date Formatting & Normalization Utilities
 */

export const MONTH_NAMES_RO = [
  'Ianuarie',
  'Februarie',
  'Martie',
  'Aprilie',
  'Mai',
  'Iunie',
  'Iulie',
  'August',
  'Septembrie',
  'Octombrie',
  'Noiembrie',
  'Decembrie',
]

/**
 * Normalizes any date string (ISO, DD/MM/YYYY, DD.MM.YYYY) into YYYY-MM-DD
 */
export function normalizeDateToISO(dateStr: string | null | undefined): string | null {
  if (!dateStr) return null
  const clean = dateStr.split('T')[0].trim()
  if (/^\d{4}-\d{2}-\d{2}$/.test(clean)) {
    return clean
  }
  // DD/MM/YYYY
  if (/^\d{1,2}\/\d{1,2}\/\d{4}$/.test(clean)) {
    const [d, m, y] = clean.split('/')
    return `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`
  }
  // DD.MM.YYYY
  if (/^\d{1,2}\.\d{1,2}\.\d{4}$/.test(clean)) {
    const [d, m, y] = clean.split('.')
    return `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`
  }
  return clean
}

/**
 * Format date string into DD.MM.YYYY
 */
export function formatDateDDMMYYYY(dateStr: string | null | undefined): string | null {
  if (!dateStr) return null
  const iso = normalizeDateToISO(dateStr)
  if (!iso) return null
  const parts = iso.split('-')
  if (parts.length === 3) {
    const [y, m, d] = parts
    return `${d.padStart(2, '0')}.${m.padStart(2, '0')}.${y}`
  }
  return dateStr
}

/**
 * Format date into Romanian Month and Year (e.g. "Octombrie 2026")
 */
export function formatMonthYearRO(dateStr: string | null | undefined): string | null {
  if (!dateStr) return null
  const iso = normalizeDateToISO(dateStr)
  if (!iso) return null
  const parts = iso.split('-')
  if (parts.length >= 2) {
    const y = parts[0]
    const m = parseInt(parts[1], 10)
    const monthName = MONTH_NAMES_RO[m - 1]
    if (monthName) {
      return `${monthName} ${y}`
    }
  }
  return null
}

/**
 * Format policy validity interval: "În vigoare: DD.MM.YYYY → DD.MM.YYYY"
 */
export function formatValidityInterval(startDate: string | null | undefined, expiryDate: string | null | undefined): string {
  const startFmt = formatDateDDMMYYYY(startDate)
  const expFmt = formatDateDDMMYYYY(expiryDate)
  if (startFmt && expFmt) {
    return `În vigoare: ${startFmt} → ${expFmt}`
  }
  if (startFmt) {
    return `În vigoare din: ${startFmt}`
  }
  if (expFmt) {
    return `Expiră la: ${expFmt}`
  }
  return 'Perioadă nespecificată'
}

