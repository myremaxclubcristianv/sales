import { cookies } from 'next/headers'
import { normalizePublicLang, type PublicLang } from './public-copy'

export const PUBLIC_LANG_COOKIE = 'cv_public_lang'

export async function getServerPublicLang(searchLang?: string | null): Promise<PublicLang> {
  if (searchLang === 'en' || searchLang === 'ro') {
    return searchLang
  }
  try {
    const store = await cookies()
    return normalizePublicLang(store.get(PUBLIC_LANG_COOKIE)?.value)
  } catch {
    return 'ro'
  }
}
