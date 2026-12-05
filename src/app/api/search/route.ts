import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { requireAdminSession } from '@/lib/auth/admin-auth'
import { getChestertonsRequests } from '@/lib/db/chestertons-requests'

export const dynamic = 'force-dynamic'

export interface GlobalSearchResult {
  id: string
  title: string
  subtitle: string
  category: string
  href: string
  badgeColor: string
  score?: number
}

export type SearchResultItem = GlobalSearchResult

function stripDiacritics(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
}

function escapePostgrestValue(val: string): string {
  return val.replace(/[,()*%\\_]/g, ' ').replace(/\s+/g, ' ').trim()
}

function getPhoneSearchVariants(raw: string): string[] {
  const digits = raw.replace(/\D/g, '')
  if (digits.length < 4) return []

  const variants = new Set<string>()
  variants.add(digits)

  if (digits.length === 10 && digits.startsWith('07')) {
    variants.add(`${digits.slice(0, 4)} ${digits.slice(4, 7)} ${digits.slice(7)}`)
    variants.add(`${digits.slice(0, 4)}.${digits.slice(4, 7)}.${digits.slice(7)}`)
    variants.add(`${digits.slice(0, 4)}-${digits.slice(4, 7)}-${digits.slice(7)}`)
    variants.add(`+4${digits}`)
    variants.add(`+40 ${digits.slice(1, 4)} ${digits.slice(4, 7)} ${digits.slice(7)}`)
  } else if (digits.length === 9 && digits.startsWith('7')) {
    variants.add(`0${digits}`)
    variants.add(`0${digits.slice(0, 3)} ${digits.slice(3, 6)} ${digits.slice(6)}`)
    variants.add(`+40${digits}`)
  } else if (digits.length === 11 && digits.startsWith('40')) {
    const local = '0' + digits.slice(2)
    variants.add(local)
    variants.add(`+${digits}`)
    variants.add(`${local.slice(0, 4)} ${local.slice(4, 7)} ${local.slice(7)}`)
  }

  return Array.from(variants)
}

function scoreResult(queryRaw: string, title: string, subtitle: string): number {
  const q = stripDiacritics(queryRaw).toLowerCase().trim()
  const t = stripDiacritics(title).toLowerCase()
  const s = stripDiacritics(subtitle).toLowerCase()
  if (t === q) return 100
  if (t.startsWith(q)) return 85
  if (t.split(/\s+/).some((w) => w === q)) return 75
  if (t.includes(q)) return 60
  if (s.includes(q)) return 40
  return 20
}

export async function GET(request: NextRequest) {
  try {
    const auth = await requireAdminSession()
    if (!auth.success) return auth.response

    const { searchParams } = new URL(request.url)
    const rawQuery = (searchParams.get('q') || '').trim()
    const page = Math.max(1, Number(searchParams.get('page') || '1') || 1)
    const pageSize = Math.min(50, Math.max(1, Number(searchParams.get('pageSize') || '25') || 25))

    if (rawQuery.length < 2) {
      return NextResponse.json({ results: [], totalCount: 0, page, pageSize, hasMore: false })
    }

    const supabase = await createClient()
    const cleanQ = escapePostgrestValue(rawQuery)
    if (cleanQ.length < 2) {
      return NextResponse.json({ results: [], totalCount: 0, page, pageSize, hasMore: false })
    }

    const strippedQ = escapePostgrestValue(stripDiacritics(cleanQ))
    const terms = Array.from(new Set([cleanQ, strippedQ].filter((t) => t.length >= 2)))
    const phoneVariants = getPhoneSearchVariants(rawQuery)

    const results: GlobalSearchResult[] = []
    const pushResult = (item: Omit<GlobalSearchResult, 'score'>) => {
      results.push({
        ...item,
        score: scoreResult(rawQuery, item.title, item.subtitle),
      })
    }

    await Promise.allSettled([
      // 1. Clients (RLS-enforced; CNP is NEVER searched or returned)
      (async () => {
        const filters: string[] = []
        terms.forEach((t) => {
          filters.push(`first_name.ilike.%${t}%`)
          filters.push(`last_name.ilike.%${t}%`)
          filters.push(`email.ilike.%${t}%`)
          filters.push(`phone.ilike.%${t}%`)
        })
        phoneVariants.forEach((pv) => filters.push(`phone.ilike.%${pv}%`))

        const { data } = await supabase
          .from('clients')
          .select('id, first_name, last_name, phone, email, city, status')
          .or(filters.join(','))
          .limit(12)

        for (const c of data || []) {
          const fullName = `${c.first_name || ''} ${c.last_name || ''}`.trim() || 'Client fără nume'
          const details = [c.phone ? `Tel: ${c.phone}` : null, c.email || null, c.city || null]
            .filter(Boolean)
            .join(' · ')
          pushResult({
            id: `client-${c.id}`,
            title: fullName,
            subtitle: details || `Status: ${c.status || 'Activ'}`,
            category: 'Clienți',
            href: `/admin/clients/${c.id}`,
            badgeColor: 'bg-blue-100 text-blue-800 border-blue-200 dark:bg-blue-950 dark:text-blue-300 dark:border-blue-800',
          })
        }
      })(),

      // 2. Insurance Policies
      (async () => {
        const filters: string[] = []
        terms.forEach((t) => {
          filters.push(`policy_number.ilike.%${t}%`)
          filters.push(`insurer.ilike.%${t}%`)
          filters.push(`product.ilike.%${t}%`)
          filters.push(`notes.ilike.%${t}%`)
        })

        const { data } = await supabase
          .from('insurance_policies')
          .select('id, policy_number, insurer, product, client_id, expiry_date, premium, currency, client:clients(id, first_name, last_name)')
          .or(filters.join(','))
          .limit(10)

        for (const p of data || []) {
          const clientObj = Array.isArray(p.client) ? p.client[0] : p.client
          const clientName = clientObj
            ? `${clientObj.first_name || ''} ${clientObj.last_name || ''}`.trim()
            : null
          const subtitle = [
            p.insurer ? `Asigurător: ${p.insurer}` : null,
            clientName ? `Asigurat: ${clientName}` : null,
            p.expiry_date ? `Expiră: ${p.expiry_date}` : null,
            p.premium ? `${p.premium} ${p.currency || 'RON'}` : null,
          ]
            .filter(Boolean)
            .join(' · ')
          pushResult({
            id: `policy-${p.id}`,
            title: `Poliță ${p.policy_number || 'Fără număr'} (${p.product || 'Generali'})`,
            subtitle,
            category: 'Polițe Asigurare',
            href: p.client_id ? `/admin/insurance/clients/${p.client_id}` : '/admin/insurance/policies',
            badgeColor: 'bg-emerald-100 text-emerald-800 border-emerald-200 dark:bg-emerald-950 dark:text-emerald-300 dark:border-emerald-800',
          })
        }
      })(),

      // 3. Notes & Activities (content + title)
      (async () => {
        const filters: string[] = []
        terms.forEach((t) => {
          filters.push(`title.ilike.%${t}%`)
          filters.push(`notes.ilike.%${t}%`)
        })

        const { data } = await supabase
          .from('activities')
          .select('id, client_id, type, title, notes, date, client:clients(first_name, last_name)')
          .or(filters.join(','))
          .order('date', { ascending: false })
          .limit(10)

        for (const a of data || []) {
          const clientObj = Array.isArray(a.client) ? a.client[0] : a.client
          const clientName = clientObj
            ? `${clientObj.first_name || ''} ${clientObj.last_name || ''}`.trim()
            : null
          const snippet = (a.notes || a.title || '').slice(0, 120)
          pushResult({
            id: `activity-${a.id}`,
            title: `${a.type === 'NOTE' ? 'Notiță' : 'Activitate'}: ${clientName || a.title}`,
            subtitle: snippet,
            category: 'Note & Activități',
            href: a.client_id ? `/admin/clients/${a.client_id}` : '/admin/clients',
            badgeColor: 'bg-sky-100 text-sky-800 border-sky-200 dark:bg-sky-950 dark:text-sky-300 dark:border-sky-800',
          })
        }
      })(),

      // 4. Tasks
      (async () => {
        const filters: string[] = []
        terms.forEach((t) => {
          filters.push(`title.ilike.%${t}%`)
          filters.push(`description.ilike.%${t}%`)
        })

        const { data } = await supabase
          .from('tasks')
          .select('id, title, description, due_date, status, priority, client:clients(first_name, last_name)')
          .or(filters.join(','))
          .limit(10)

        for (const t of data || []) {
          const clientObj = Array.isArray(t.client) ? t.client[0] : t.client
          const clientName = clientObj
            ? `${clientObj.first_name || ''} ${clientObj.last_name || ''}`.trim()
            : null
          pushResult({
            id: `task-${t.id}`,
            title: t.title,
            subtitle: [t.status, t.due_date ? `Termen: ${t.due_date}` : null, clientName].filter(Boolean).join(' · '),
            category: 'Sarcini',
            href: '/admin/tasks',
            badgeColor: 'bg-violet-100 text-violet-800 border-violet-200 dark:bg-violet-950 dark:text-violet-300 dark:border-violet-800',
          })
        }
      })(),

      // 5. Follow-ups
      (async () => {
        const filters: string[] = []
        terms.forEach((t) => {
          filters.push(`reason.ilike.%${t}%`)
          filters.push(`notes.ilike.%${t}%`)
        })

        const { data } = await supabase
          .from('follow_ups')
          .select('id, client_id, reason, notes, due_date, status, client:clients(first_name, last_name)')
          .or(filters.join(','))
          .limit(8)

        for (const f of data || []) {
          const clientObj = Array.isArray(f.client) ? f.client[0] : f.client
          const clientName = clientObj
            ? `${clientObj.first_name || ''} ${clientObj.last_name || ''}`.trim()
            : null
          pushResult({
            id: `followup-${f.id}`,
            title: f.reason,
            subtitle: [clientName, f.status, f.notes].filter(Boolean).join(' · ').slice(0, 120),
            category: 'Follow-up',
            href: f.client_id ? `/admin/clients/${f.client_id}` : '/admin/follow-ups',
            badgeColor: 'bg-teal-100 text-teal-800 border-teal-200 dark:bg-teal-950 dark:text-teal-300 dark:border-teal-800',
          })
        }
      })(),

      // 6. Contacts (CNP is NEVER searched or returned)
      (async () => {
        const filters: string[] = []
        terms.forEach((t) => {
          filters.push(`first_name.ilike.%${t}%`)
          filters.push(`last_name.ilike.%${t}%`)
          filters.push(`email.ilike.%${t}%`)
          filters.push(`phone.ilike.%${t}%`)
          filters.push(`company_name.ilike.%${t}%`)
        })
        phoneVariants.forEach((pv) => filters.push(`phone.ilike.%${pv}%`))

        const { data } = await supabase
          .from('contacts')
          .select('id, first_name, last_name, phone, email, company_name')
          .or(filters.join(','))
          .limit(8)

        for (const ct of data || []) {
          const name = `${ct.first_name || ''} ${ct.last_name || ''}`.trim() || 'Contact'
          pushResult({
            id: `contact-${ct.id}`,
            title: name,
            subtitle: [ct.company_name, ct.phone ? `Tel: ${ct.phone}` : null, ct.email].filter(Boolean).join(' · '),
            category: 'Contacte',
            href: `/admin/contacts?search=${encodeURIComponent(name)}`,
            badgeColor: 'bg-slate-100 text-slate-800 border-slate-200 dark:bg-neutral-800 dark:text-neutral-300 dark:border-neutral-700',
          })
        }
      })(),

      // 7. Companies (Firme B2B)
      (async () => {
        const filters: string[] = []
        terms.forEach((t) => {
          filters.push(`name.ilike.%${t}%`)
          filters.push(`tax_id.ilike.%${t}%`)
          filters.push(`registration_number.ilike.%${t}%`)
          filters.push(`city.ilike.%${t}%`)
          filters.push(`industry.ilike.%${t}%`)
          filters.push(`email.ilike.%${t}%`)
          filters.push(`phone.ilike.%${t}%`)
        })
        phoneVariants.forEach((pv) => filters.push(`phone.ilike.%${pv}%`))

        const { data } = await supabase
          .from('companies')
          .select('id, name, tax_id, phone, city, industry')
          .or(filters.join(','))
          .limit(8)

        for (const co of data || []) {
          pushResult({
            id: `company-${co.id}`,
            title: co.name,
            subtitle: [co.industry, co.city, co.phone ? `Tel: ${co.phone}` : null, co.tax_id ? `CUI: ${co.tax_id}` : null]
              .filter(Boolean)
              .join(' · '),
            category: 'Firme (Prospecte)',
            href: `/admin/insurance/firme/${co.id}`,
            badgeColor: 'bg-indigo-100 text-indigo-800 border-indigo-200 dark:bg-indigo-950 dark:text-indigo-300 dark:border-indigo-800',
          })
        }
      })(),

      // 8. Chestertons Requests
      (async () => {
        const searchTerms = Array.from(new Set([...terms, ...phoneVariants]))
        for (const st of searchTerms) {
          const { requests } = await getChestertonsRequests({ search: st, pageSize: 6 })
          if (requests && requests.length > 0) {
            for (const req of requests) {
              const buyerName = req.cumparator?.trim() || req.titlu?.trim() || 'Cerere fără nume'
              pushResult({
                id: `chestertons-${req.id}`,
                title: `Cerere: ${buyerName}`,
                subtitle: [req.tip_lead || 'Cerere', req.zona || req.oras, req.telefon ? `Tel: ${req.telefon}` : null]
                  .filter(Boolean)
                  .join(' · '),
                category: 'Cereri Cumpărători',
                href: `/admin/requests/chestertons/${req.id}`,
                badgeColor: 'bg-amber-100 text-amber-800 border-amber-200 dark:bg-amber-950 dark:text-amber-300 dark:border-amber-800',
              })
            }
            break
          }
        }
      })(),

      // 9. Inbound Leads
      (async () => {
        const filters: string[] = []
        terms.forEach((t) => {
          filters.push(`name.ilike.%${t}%`)
          filters.push(`email.ilike.%${t}%`)
          filters.push(`phone.ilike.%${t}%`)
          filters.push(`message.ilike.%${t}%`)
        })
        phoneVariants.forEach((pv) => filters.push(`phone.ilike.%${pv}%`))

        const { data } = await supabase
          .from('leads')
          .select('id, name, phone, email, source, status')
          .or(filters.join(','))
          .limit(6)

        for (const l of data || []) {
          pushResult({
            id: `lead-${l.id}`,
            title: `Lead: ${l.name || 'Lead fără nume'}`,
            subtitle: [l.source ? `Sursă: ${l.source}` : 'Inbound', l.phone ? `Tel: ${l.phone}` : null, l.email, l.status]
              .filter(Boolean)
              .join(' · '),
            category: 'Lead-uri',
            href: '/admin/leads',
            badgeColor: 'bg-purple-100 text-purple-800 border-purple-200 dark:bg-purple-950 dark:text-purple-300 dark:border-purple-800',
          })
        }
      })(),

      // 10. Properties
      (async () => {
        const filters: string[] = []
        terms.forEach((t) => {
          filters.push(`title.ilike.%${t}%`)
          filters.push(`location.ilike.%${t}%`)
          filters.push(`area.ilike.%${t}%`)
          filters.push(`neighborhood.ilike.%${t}%`)
          filters.push(`type.ilike.%${t}%`)
        })

        const { data } = await supabase
          .from('properties')
          .select('id, title, location, area, type, price, currency, availability')
          .or(filters.join(','))
          .limit(6)

        for (const p of data || []) {
          pushResult({
            id: `prop-${p.id}`,
            title: p.title,
            subtitle: [p.type, p.location || p.area, p.price ? `${p.price} ${p.currency || 'EUR'}` : null, p.availability]
              .filter(Boolean)
              .join(' · '),
            category: 'Proprietăți',
            href: `/admin/properties/${p.id}`,
            badgeColor: 'bg-rose-100 text-rose-800 border-rose-200 dark:bg-rose-950 dark:text-rose-300 dark:border-rose-800',
          })
        }
      })(),

      // 11. Credit Cases, Requests, Offers, Opportunities, Viewings
      (async () => {
        const creditFilters = terms.flatMap((t) => [`bank.ilike.%${t}%`, `product_type.ilike.%${t}%`, `notes.ilike.%${t}%`])
        const { data: creditCases } = await supabase
          .from('credit_cases')
          .select('id, bank, product_type, status')
          .or(creditFilters.join(','))
          .limit(5)
        for (const cc of creditCases || []) {
          pushResult({
            id: `credit-${cc.id}`,
            title: `Credit: ${cc.bank || cc.product_type || 'Dosar'}`,
            subtitle: [cc.product_type, cc.status].filter(Boolean).join(' · '),
            category: 'Credite',
            href: `/admin/credit/${cc.id}`,
            badgeColor: 'bg-cyan-100 text-cyan-800 border-cyan-200 dark:bg-cyan-950 dark:text-cyan-300 dark:border-cyan-800',
          })
        }

        const reqFilters = terms.flatMap((t) => [`title.ilike.%${t}%`, `location.ilike.%${t}%`, `notes.ilike.%${t}%`])
        const { data: reqs } = await supabase
          .from('requests')
          .select('id, title, location, status')
          .or(reqFilters.join(','))
          .limit(5)
        for (const r of reqs || []) {
          pushResult({
            id: `request-${r.id}`,
            title: r.title || 'Cerere Imobiliară',
            subtitle: [r.location, r.status].filter(Boolean).join(' · '),
            category: 'Cereri',
            href: `/admin/requests/${r.id}`,
            badgeColor: 'bg-orange-100 text-orange-800 border-orange-200 dark:bg-orange-950 dark:text-orange-300 dark:border-orange-800',
          })
        }

        const oppFilters = terms.flatMap((t) => [`title.ilike.%${t}%`, `notes.ilike.%${t}%`])
        const { data: opps } = await supabase
          .from('opportunities')
          .select('id, title, stage')
          .or(oppFilters.join(','))
          .limit(5)
        for (const o of opps || []) {
          pushResult({
            id: `opp-${o.id}`,
            title: o.title || 'Oportunitate',
            subtitle: o.stage || 'Oportunitate CRM',
            category: 'Oportunități',
            href: '/admin/opportunities',
            badgeColor: 'bg-lime-100 text-lime-800 border-lime-200 dark:bg-lime-950 dark:text-lime-300 dark:border-lime-800',
          })
        }

        const viewFilters = terms.flatMap((t) => [`notes.ilike.%${t}%`, `feedback.ilike.%${t}%`])
        const { data: viewings } = await supabase
          .from('viewings')
          .select('id, date, status, notes')
          .or(viewFilters.join(','))
          .limit(5)
        for (const v of viewings || []) {
          pushResult({
            id: `viewing-${v.id}`,
            title: `Vizionare (${v.status || 'SCHEDULED'})`,
            subtitle: [v.date, v.notes].filter(Boolean).join(' · ').slice(0, 120),
            category: 'Vizionări',
            href: '/admin/viewings',
            badgeColor: 'bg-fuchsia-100 text-fuchsia-800 border-fuchsia-200 dark:bg-fuchsia-950 dark:text-fuchsia-300 dark:border-fuchsia-800',
          })
        }

        const offerFilters = terms.flatMap((t) => [`notes.ilike.%${t}%`, `status.ilike.%${t}%`])
        const { data: offers } = await supabase
          .from('offers')
          .select('id, amount, currency, status, notes')
          .or(offerFilters.join(','))
          .limit(5)
        for (const ofr of offers || []) {
          pushResult({
            id: `offer-${ofr.id}`,
            title: `Ofertă ${ofr.amount ? `${ofr.amount} ${ofr.currency || 'EUR'}` : ''}`.trim(),
            subtitle: [ofr.status, ofr.notes].filter(Boolean).join(' · ').slice(0, 120),
            category: 'Oferte',
            href: '/admin/offers',
            badgeColor: 'bg-emerald-100 text-emerald-800 border-emerald-200 dark:bg-emerald-950 dark:text-emerald-300 dark:border-emerald-800',
          })
        }

        // Documents metadata search (file_name only, never exposes document contents or CNP)
        const docFilters = terms.flatMap((t) => [`file_name.ilike.%${t}%`, `category.ilike.%${t}%`])
        const { data: docs } = await supabase
          .from('documents')
          .select('id, client_id, file_name, category')
          .or(docFilters.join(','))
          .limit(5)
        for (const d of docs || []) {
          pushResult({
            id: `doc-${d.id}`,
            title: d.file_name || 'Document CRM',
            subtitle: d.category || 'Document Vault',
            category: 'Documente',
            href: d.client_id ? `/admin/clients/${d.client_id}` : '/admin/clients',
            badgeColor: 'bg-slate-100 text-slate-800 border-slate-200 dark:bg-neutral-800 dark:text-neutral-300 dark:border-neutral-700',
          })
        }
      })(),
    ])

    // Deduplicate and rank exact/prefix matches above weaker matches
    const dedupedMap = new Map<string, GlobalSearchResult>()
    for (const item of results) {
      const existing = dedupedMap.get(item.id)
      if (!existing || (item.score ?? 0) > (existing.score ?? 0)) {
        dedupedMap.set(item.id, item)
      }
    }

    const sorted = Array.from(dedupedMap.values()).sort((a, b) => (b.score ?? 0) - (a.score ?? 0))
    const totalCount = sorted.length
    const start = (page - 1) * pageSize
    const paged = sorted.slice(start, start + pageSize)

    return NextResponse.json({
      results: paged,
      totalCount,
      page,
      pageSize,
      hasMore: start + pageSize < totalCount,
      query: cleanQ,
    })
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Eroare la procesarea căutării globale'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
