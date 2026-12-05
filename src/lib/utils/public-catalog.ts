import type { PublicLang } from '@/lib/i18n/public-copy'

export interface PublicListingCandidate {
  id: string
  title: string | null
  type: string | null
  location: string | null
  area: string | null
  property_status: string | null
  public_visibility?: boolean | null
  portfolio_type?: 'PERSONAL' | 'CHESTERTONS' | string | null
  media?: Array<{ id: string; file_path: string; is_primary?: boolean }> | null
}

const VALID_PUBLIC_TYPES = new Set(['apartment', 'villa', 'house', 'penthouse', 'commercial', 'land', 'office'])

export function isQualifiedPublicListing(
  item: PublicListingCandidate,
  options?: { allowOtherType?: boolean }
): boolean {
  if (item.property_status && item.property_status !== 'PUBLIC') return false
  const title = (item.title || '').trim()
  if (title.length < 5) return false

  const location = (item.location || '').trim()
  const area = (item.area || '').trim()
  if (!location && !area) return false

  const normalizedType = (item.type || '').trim().toLowerCase()
  if (!options?.allowOtherType && (!normalizedType || normalizedType === 'other' || !VALID_PUBLIC_TYPES.has(normalizedType))) {
    return false
  }

  if (!item.media || item.media.length === 0) return false
  return true
}

const TYPE_LABELS: Record<string, { ro: string; en: string }> = {
  apartment: { ro: 'Apartament', en: 'Apartment' },
  villa: { ro: 'Vilă', en: 'Villa' },
  house: { ro: 'Casă', en: 'House' },
  penthouse: { ro: 'Penthouse', en: 'Penthouse' },
  commercial: { ro: 'Spațiu Comercial', en: 'Commercial' },
  land: { ro: 'Teren', en: 'Land' },
  office: { ro: 'Birou', en: 'Office' },
  other: { ro: 'Proprietate', en: 'Property' },
}

export function getPublicPropertyTypeLabel(type: string | null | undefined, lang: PublicLang = 'ro'): string {
  const key = (type || 'other').trim().toLowerCase()
  return TYPE_LABELS[key]?.[lang] || TYPE_LABELS.other[lang]
}

export function getPortfolioAttributionLabel(
  portfolioType: string | null | undefined,
  lang: PublicLang = 'ro'
): { badge: string; disclaimer: string } {
  if (portfolioType === 'CHESTERTONS') {
    return lang === 'ro'
      ? {
          badge: 'Listare Parteneră · Chestertons / TET',
          disclaimer:
            'Proprietate furnizată prin rețeaua parteneră Chestertons / Top Estate Team. Cristian Văduva acționează ca intermediar; informațiile inițiale aparțin partenerului.',
        }
      : {
          badge: 'Partner Listing · Chestertons / TET',
          disclaimer:
            'Partner-supplied listing via the Chestertons / Top Estate Team network. Cristian Văduva acts as intermediary; original listing details are provided by the partner.',
        }
  }
  return lang === 'ro'
    ? {
        badge: 'Reprezentare Directă',
        disclaimer: 'Proprietate reprezentată direct în portofoliul de consultanță.',
      }
    : {
        badge: 'Direct Representation',
        disclaimer: 'Property directly represented within the advisory portfolio.',
      }
}

const EMAIL_RE = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi
const PHONE_RE = /(\+?\d[\d\s().-]{7,}\d)/g

export function redactPotentialPiiText(input: string | null | undefined): string {
  if (!input) return ''
  return input.replace(EMAIL_RE, '[confidențial]').replace(PHONE_RE, '[confidențial]').trim()
}
