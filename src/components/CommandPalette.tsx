'use client'

import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react'
import { useRouter } from 'next/navigation'
import type { SearchResultItem } from '@/app/api/search/route'

interface CommandPaletteProps {
  isOpen: boolean
  onClose: () => void
}

interface PaletteItem {
  id: string
  title: string
  subtitle?: string
  category: string
  href: string
  badgeColor?: string
}

const navigationItems: PaletteItem[] = [
  { id: 'nav-dashboard', title: 'Dashboard & Command Center', category: 'Navigare', href: '/admin/dashboard' },
  { id: 'nav-calendar', title: 'Master Calendar (Birthdays & Follow-ups)', category: 'Navigare', href: '/admin/calendar' },
  { id: 'nav-clients', title: 'Director Clienți (360°)', category: 'Navigare', href: '/admin/clients' },
  { id: 'nav-clients-new', title: 'Adaugă Client Nou', category: 'Acțiuni', href: '/admin/clients/new' },
  { id: 'nav-insurance', title: 'Portofoliu Asigurări & Reînnoiri 30 Zile', category: 'Navigare', href: '/admin/insurance' },
  { id: 'nav-insurance-firme', title: 'Asigurări → Firme (107 Prospecte B2B)', category: 'Navigare', href: '/admin/insurance/firme' },
  { id: 'nav-insurance-clients', title: 'Clienți Activi Insurance', category: 'Navigare', href: '/admin/insurance/clients' },
  { id: 'nav-insurance-policies', title: 'Registru Centralizat Polițe', category: 'Navigare', href: '/admin/insurance/policies' },
  { id: 'nav-insurance-expirations', title: 'Calendar Expirări & Reînnoiri', category: 'Navigare', href: '/admin/insurance/expirations' },
  { id: 'nav-insurance-financial', title: 'Gestiune Financiară CIF', category: 'Navigare', href: '/admin/insurance/financial' },
  { id: 'nav-insurance-new', title: 'Înregistrează Poliță Nouă', category: 'Acțiuni', href: '/admin/insurance/new' },
  { id: 'nav-requests', title: 'Cereri Cumpărători (Portofoliu Personal)', category: 'Navigare', href: '/admin/requests' },
  { id: 'nav-requests-chestertons', title: 'Cereri Chestertons (229 Cereri Imobiliare)', category: 'Navigare', href: '/admin/requests/chestertons' },
  { id: 'nav-requests-new', title: 'Adaugă Cerere Căutare Cumpărător', category: 'Acțiuni', href: '/admin/requests/new' },
  { id: 'nav-properties', title: 'Proprietăți & Portofoliu Imobiliar', category: 'Navigare', href: '/admin/properties' },
  { id: 'nav-properties-new', title: 'Adaugă Proprietate / Listare Nouă', category: 'Acțiuni', href: '/admin/properties/new' },
  { id: 'nav-opportunities', title: 'Pipeline Tranzacții & Oportunități', category: 'Navigare', href: '/admin/opportunities' },
  { id: 'nav-opportunities-new', title: 'Creează Oportunitate Nouă', category: 'Acțiuni', href: '/admin/opportunities/new' },
  { id: 'nav-offers', title: 'Oferte & Negocieri Active', category: 'Navigare', href: '/admin/offers' },
  { id: 'nav-offers-new', title: 'Înregistrează Ofertă Nouă', category: 'Acțiuni', href: '/admin/offers/new' },
  { id: 'nav-viewings', title: 'Vizionări & Întâlniri Teren', category: 'Navigare', href: '/admin/viewings' },
  { id: 'nav-credit', title: 'Pipeline Credite & Finanțare (8 Etape)', category: 'Navigare', href: '/admin/credit' },
  { id: 'nav-credit-new', title: 'Deschide Dosar Nou de Finanțare', category: 'Acțiuni', href: '/admin/credit/new' },
  { id: 'nav-follow-ups', title: 'Coada de Follow-ups (Azi & Întârziate)', category: 'Navigare', href: '/admin/follow-ups' },
  { id: 'nav-follow-ups-new', title: 'Programează Follow-up Nou', category: 'Acțiuni', href: '/admin/follow-ups/new' },
  { id: 'nav-tasks', title: 'Panou Sarcini & Task-uri Operative', category: 'Navigare', href: '/admin/tasks' },
  { id: 'nav-leads', title: 'Lead-uri Inbound & Monitorizare Canale', category: 'Navigare', href: '/admin/leads' },
  { id: 'nav-campaigns', title: 'Campanii Marketing & Automatizări', category: 'Navigare', href: '/admin/campaigns' },
  { id: 'nav-analytics', title: 'Rapoarte & Indicatori Executivi', category: 'Navigare', href: '/admin/analytics' },
  { id: 'nav-notifications', title: 'Centru Notificări & Alerte', category: 'Navigare', href: '/admin/notifications' },
]

export function CommandPalette({ isOpen, onClose }: CommandPaletteProps) {
  const [query, setQuery] = useState('')
  const [selectedIndex, setSelectedIndex] = useState(0)
  const [page, setPage] = useState(1)
  const [hasMore, setHasMore] = useState(false)
  const [totalServerCount, setTotalServerCount] = useState(0)
  const [rawSearchResults, setRawSearchResults] = useState<{ query: string; results: SearchResultItem[] }>({
    query: '',
    results: [],
  })
  const [isLoading, setIsLoading] = useState(false)
  const [searchError, setSearchError] = useState<string | null>(null)
  const router = useRouter()
  const listRef = useRef<HTMLDivElement>(null)

  const handleClose = useCallback(() => {
    setQuery('')
    setRawSearchResults({ query: '', results: [] })
    setSelectedIndex(0)
    setPage(1)
    setHasMore(false)
    setTotalServerCount(0)
    setIsLoading(false)
    setSearchError(null)
    onClose()
  }, [onClose])

  const handleSelect = useCallback(
    (href: string) => {
      handleClose()
      router.push(href)
    },
    [handleClose, router]
  )

  // Debounced server search
  useEffect(() => {
    const trimmed = query.trim()
    if (trimmed.length < 2) {
      return
    }

    const controller = new AbortController()
    const timer = setTimeout(() => {
      setIsLoading(true)
      fetch(`/api/search?q=${encodeURIComponent(trimmed)}&page=${page}&pageSize=25`, {
        signal: controller.signal,
      })
        .then(async (res) => {
          if (!res.ok) throw new Error('Eroare la căutare')
          return res.json() as Promise<{
            results: SearchResultItem[]
            hasMore?: boolean
            totalCount?: number
          }>
        })
        .then((data) => {
          setRawSearchResults((prev) => ({
            query: trimmed,
            results:
              page > 1 && prev.query === trimmed
                ? [
                    ...prev.results,
                    ...(data.results || []).filter(
                      (r) => !prev.results.some((existing) => existing.id === r.id)
                    ),
                  ]
                : data.results || [],
          }))
          setHasMore(Boolean(data.hasMore))
          setTotalServerCount(data.totalCount ?? (data.results?.length || 0))
          setSearchError(null)
          setIsLoading(false)
        })
        .catch((err: unknown) => {
          if ((err as Error)?.name !== 'AbortError') {
            console.warn('Search fetch error:', err)
            setSearchError('Eroare de conexiune la căutare.')
            setIsLoading(false)
          }
        })
    }, 200)

    return () => {
      clearTimeout(timer)
      controller.abort()
    }
  }, [query, page])

  // Current search results: only valid if query matches and length >= 2
  const activeSearchResults = useMemo(() => {
    const trimmed = query.trim()
    if (trimmed.length < 2 || rawSearchResults.query !== trimmed) return []
    return rawSearchResults.results
  }, [query, rawSearchResults])

  // Filter navigation items locally (diacritic-insensitive)
  const matchingNavItems = useMemo(() => {
    const strip = (s: string) =>
      s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
    const trimmed = strip(query.trim())
    if (!trimmed) return navigationItems
    return navigationItems.filter(
      (item) =>
        strip(item.title).includes(trimmed) ||
        strip(item.category).includes(trimmed)
    )
  }, [query])

  // Combined list: Live entity results first, then matching commands
  const combinedItems = useMemo<PaletteItem[]>(() => {
    const list: PaletteItem[] = []

    // 1. Live entity search results
    activeSearchResults.forEach((item) => {
      list.push({
        id: item.id,
        title: item.title,
        subtitle: item.subtitle,
        category: item.category,
        href: item.href,
        badgeColor: item.badgeColor,
      })
    })

    // 2. Navigation items
    matchingNavItems.forEach((item) => {
      list.push(item)
    })

    return list
  }, [activeSearchResults, matchingNavItems])

  // Keyboard navigation
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isOpen) {
        handleClose()
      }
      if (isOpen && combinedItems.length > 0) {
        if (e.key === 'ArrowDown') {
          e.preventDefault()
          setSelectedIndex((prev) => (prev + 1) % combinedItems.length)
        } else if (e.key === 'ArrowUp') {
          e.preventDefault()
          setSelectedIndex((prev) => (prev - 1 + combinedItems.length) % combinedItems.length)
        } else if (e.key === 'Enter') {
          e.preventDefault()
          if (combinedItems[selectedIndex]) {
            handleSelect(combinedItems[selectedIndex].href)
          }
        }
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [isOpen, handleClose, combinedItems, selectedIndex, handleSelect])

  // Scroll active item into view
  useEffect(() => {
    if (listRef.current) {
      const activeEl = listRef.current.querySelector('[data-selected="true"]') as HTMLElement | null
      if (activeEl) {
        activeEl.scrollIntoView({ block: 'nearest' })
      }
    }
  }, [selectedIndex])

  if (!isOpen) return null

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto p-4 sm:p-6 md:p-20">
      <div
        className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs transition-opacity"
        onClick={handleClose}
      />
      <div className="relative mx-auto max-w-2xl transform rounded-2xl bg-white shadow-2xl ring-1 ring-black/5 overflow-hidden transition-all dark:bg-neutral-900 dark:ring-neutral-800">
        {/* Search Input Bar */}
        <div className="relative flex items-center border-b border-slate-200 px-4 dark:border-neutral-800">
          {isLoading ? (
            <div className="w-5 h-5 mr-3 shrink-0 flex items-center justify-center">
              <svg
                className="animate-spin w-4 h-4 text-blue-600"
                xmlns="http://www.w3.org/2000/svg"
                fill="none"
                viewBox="0 0 24 24"
              >
                <circle
                  className="opacity-25"
                  cx="12"
                  cy="12"
                  r="10"
                  stroke="currentColor"
                  strokeWidth="4"
                />
                <path
                  className="opacity-75"
                  fill="currentColor"
                  d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
                />
              </svg>
            </div>
          ) : (
            <svg
              className="w-5 h-5 text-slate-400 mr-3 shrink-0 dark:text-neutral-500"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"
              />
            </svg>
          )}

          <input
            type="text"
            className="h-14 w-full border-0 bg-transparent pr-4 text-slate-900 placeholder:text-slate-400 focus:outline-hidden text-sm dark:text-neutral-100 dark:placeholder:text-neutral-500"
            placeholder="Caută în tot CRM-ul (clienți, polițe, firme, cereri, lead-uri, proprietăți...)"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value)
              setSelectedIndex(0)
            }}
            autoFocus
          />

          {query && (
            <button
              onClick={() => {
                setQuery('')
                setRawSearchResults({ query: '', results: [] })
                setSelectedIndex(0)
              }}
              className="px-2 py-1 text-xs text-slate-400 hover:text-slate-600 dark:hover:text-neutral-200 cursor-pointer"
            >
              Șterge
            </button>
          )}
        </div>

        {/* Search Results List */}
        <div ref={listRef} className="max-h-96 scroll-py-2 overflow-y-auto p-2">
          {searchError && (
            <p className="p-3 text-xs text-rose-500 text-center font-medium">{searchError}</p>
          )}

          {combinedItems.length === 0 ? (
            <div className="p-8 text-center space-y-1">
              <p className="text-sm font-semibold text-slate-700 dark:text-neutral-300">
                Niciun rezultat găsit pentru &quot;{query}&quot;
              </p>
              <p className="text-xs text-slate-400 dark:text-neutral-500">
                Încearcă după nume, număr de telefon, email, serie de poliță sau denumire firmă.
              </p>
            </div>
          ) : (
            <ul className="text-sm divide-y divide-slate-100 dark:divide-neutral-800/60">
              {combinedItems.map((item, idx) => {
                const isSelected = idx === selectedIndex
                const isEntityResult = item.category !== 'Navigare' && item.category !== 'Acțiuni'

                return (
                  <li
                    key={item.id}
                    data-selected={isSelected ? 'true' : 'false'}
                    onClick={() => handleSelect(item.href)}
                    onMouseEnter={() => setSelectedIndex(idx)}
                    className={`flex cursor-pointer select-none items-center justify-between rounded-xl px-3.5 py-2.5 transition-colors ${
                      isSelected
                        ? 'bg-blue-600 text-white'
                        : 'hover:bg-slate-100/90 text-slate-900 dark:hover:bg-neutral-800 dark:text-neutral-100'
                    }`}
                  >
                    <div className="min-w-0 flex-1 pr-3">
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-xs sm:text-sm truncate">
                          {item.title}
                        </span>
                        {isEntityResult && (
                          <span
                            className={`text-[10px] px-2 py-0.5 rounded-md font-bold uppercase tracking-wider shrink-0 border ${
                              isSelected
                                ? 'bg-blue-700 text-blue-100 border-blue-500'
                                : item.badgeColor ||
                                  'bg-slate-100 text-slate-600 border-slate-200 dark:bg-neutral-800 dark:text-neutral-300'
                            }`}
                          >
                            {item.category}
                          </span>
                        )}
                      </div>
                      {item.subtitle && (
                        <p
                          className={`text-xs truncate mt-0.5 ${
                            isSelected ? 'text-blue-100' : 'text-slate-500 dark:text-neutral-400'
                          }`}
                        >
                          {item.subtitle}
                        </p>
                      )}
                    </div>

                    {!isEntityResult && (
                      <span
                        className={`text-[10px] sm:text-xs px-2.5 py-1 rounded-md font-mono shrink-0 ml-2 font-medium ${
                          isSelected
                            ? 'bg-blue-700 text-blue-100'
                            : 'bg-slate-100 text-slate-600 dark:bg-neutral-800 dark:text-neutral-400'
                        }`}
                      >
                        {item.category}
                      </span>
                    )}
                  </li>
                )
              })}
            </ul>
          )}
          {hasMore && !isLoading && (
            <div className="px-4 py-2 border-t border-slate-100 dark:border-neutral-800 flex justify-center">
              <button
                type="button"
                onClick={() => setPage((p) => p + 1)}
                className="text-xs font-semibold text-blue-600 hover:text-blue-700 dark:text-blue-400 cursor-pointer"
              >
                Încarcă mai multe rezultate ({activeSearchResults.length} / {totalServerCount})
              </button>
            </div>
          )}
        </div>

        {/* Footer info bar */}
        <div className="flex items-center justify-between bg-slate-50 px-4 py-2.5 text-xs text-slate-500 border-t border-slate-200/60 dark:bg-neutral-900/90 dark:border-neutral-800 dark:text-neutral-400">
          <div className="flex items-center gap-2">
            <span>↑↓ taste navigare</span>
            <span>•</span>
            <span>↵ deschide</span>
          </div>
          <span className="font-mono text-[11px]">ESC închide</span>
        </div>
      </div>
    </div>
  )
}
