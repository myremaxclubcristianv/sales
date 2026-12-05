'use client'

import React, { useState, useEffect } from 'react'
import Link from 'next/link'
import {
  Calendar,
  ChevronLeft,
  ChevronRight,
  Shield,
  Clock,
  UserPlus,
  FileCheck,
  ExternalLink,
  Phone,
  Mail,
  Loader2,
  RefreshCw,
} from 'lucide-react'
import type {
  MonthlyIntelligenceResponse,
  MonthlyIntelligencePolicyItem,
  MonthlyIntelligenceClientItem,
} from '@/app/api/insurance/monthly-intelligence/route'
import {
  MONTH_NAMES_RO,
  formatDateDDMMYYYY,
  formatMonthYearRO,
} from '@/lib/utils/insurance-dates'

const YEARS = [2023, 2024, 2025, 2026, 2027, 2028, 2029, 2030]

type TabCategory = 'STARTING' | 'EXPIRING' | 'CLIENTS' | 'ISSUED'

export function InsuranceMonthlyIntelligence() {
  const currentDate = new Date()
  const currentYear = currentDate.getFullYear()
  const currentMonth = currentDate.getMonth() + 1 // 1-indexed

  const [selectedYear, setSelectedYear] = useState<number>(currentYear)
  const [selectedMonth, setSelectedMonth] = useState<number>(currentMonth)
  const [activeTab, setActiveTab] = useState<TabCategory>('STARTING')

  const [data, setData] = useState<MonthlyIntelligenceResponse | null>(null)
  const [loading, setLoading] = useState<boolean>(true)
  const [error, setError] = useState<string | null>(null)
  const [reloadTrigger, setReloadTrigger] = useState<number>(0)

  const isCurrentMonth = selectedYear === currentYear && selectedMonth === currentMonth

  useEffect(() => {
    let ignore = false
    const controller = new AbortController()

    fetch(`/api/insurance/monthly-intelligence?year=${selectedYear}&month=${selectedMonth}`, {
      signal: controller.signal,
    })
      .then(async (res) => {
        if (!res.ok) {
          throw new Error('Eroare la obținerea datelor lunare')
        }
        return res.json() as Promise<MonthlyIntelligenceResponse>
      })
      .then((json) => {
        if (!ignore) {
          setData(json)
          setError(null)
          setLoading(false)
        }
      })
      .catch((err: unknown) => {
        if (!ignore && (err as Error)?.name !== 'AbortError') {
          setError((err as Error)?.message || 'Eroare necunoscută')
          setLoading(false)
        }
      })

    return () => {
      ignore = true
      controller.abort()
    }
  }, [selectedYear, selectedMonth, reloadTrigger])

  const handlePrevMonth = () => {
    setLoading(true)
    if (selectedMonth === 1) {
      setSelectedYear((prev) => prev - 1)
      setSelectedMonth(12)
    } else {
      setSelectedMonth((prev) => prev - 1)
    }
  }

  const handleNextMonth = () => {
    setLoading(true)
    if (selectedMonth === 12) {
      setSelectedYear((prev) => prev + 1)
      setSelectedMonth(1)
    } else {
      setSelectedMonth((prev) => prev + 1)
    }
  }

  const handleSetCurrentMonth = () => {
    if (selectedYear !== currentYear || selectedMonth !== currentMonth) {
      setLoading(true)
      setSelectedYear(currentYear)
      setSelectedMonth(currentMonth)
    }
  }

  const handleMonthChange = (month: number) => {
    setLoading(true)
    setSelectedMonth(month)
  }

  const handleYearChange = (year: number) => {
    setLoading(true)
    setSelectedYear(year)
  }

  const counts = data?.counts || { starting: 0, expiring: 0, newClients: 0, issued: 0 }

  return (
    <div className="bg-white dark:bg-neutral-900 rounded-2xl border border-neutral-200/80 dark:border-neutral-800 shadow-2xs overflow-hidden">
      {/* Top Header & Month Navigation */}
      <div className="p-6 border-b border-neutral-200/70 dark:border-neutral-800/80 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-xl bg-blue-50 dark:bg-blue-950/60 flex items-center justify-center text-blue-600 dark:text-blue-400">
                <Calendar className="w-4 h-4" />
              </div>
              <h2 className="text-base sm:text-lg font-bold text-neutral-900 dark:text-neutral-100">
                Inteligență Dată &amp; Vizualizare Lunară
              </h2>
            </div>
            <p className="text-xs text-neutral-500 dark:text-neutral-400">
              Urmărire transversală în timp real: polițe în vigoare, expirări, clienți noi și emitere
            </p>
          </div>

          {/* Month & Year Selectors Bar */}
          <div className="flex flex-wrap items-center gap-2 bg-neutral-50 dark:bg-neutral-800/60 p-1.5 rounded-xl border border-neutral-200/60 dark:border-neutral-700/60">
            <button
              onClick={handlePrevMonth}
              className="p-1.5 rounded-lg text-neutral-600 dark:text-neutral-300 hover:bg-white dark:hover:bg-neutral-700 hover:shadow-2xs transition cursor-pointer"
              title="Luna anterioară"
              aria-label="Luna anterioară"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>

            {/* Month Dropdown */}
            <select
              value={selectedMonth}
              onChange={(e) => handleMonthChange(parseInt(e.target.value, 10))}
              className="bg-white dark:bg-neutral-800 text-neutral-800 dark:text-neutral-200 text-xs font-bold py-1.5 px-3 rounded-lg border border-neutral-200/80 dark:border-neutral-700 focus:outline-hidden cursor-pointer"
            >
              {MONTH_NAMES_RO.map((name, idx) => (
                <option key={idx} value={idx + 1}>
                  {name}
                </option>
              ))}
            </select>

            {/* Year Dropdown */}
            <select
              value={selectedYear}
              onChange={(e) => handleYearChange(parseInt(e.target.value, 10))}
              className="bg-white dark:bg-neutral-800 text-neutral-800 dark:text-neutral-200 text-xs font-bold py-1.5 px-2.5 rounded-lg border border-neutral-200/80 dark:border-neutral-700 focus:outline-hidden cursor-pointer"
            >
              {Array.from(new Set([...YEARS, selectedYear]))
                .sort((a, b) => a - b)
                .map((y) => (
                  <option key={y} value={y}>
                    {y}
                  </option>
                ))}
            </select>


            <button
              onClick={handleNextMonth}
              className="p-1.5 rounded-lg text-neutral-600 dark:text-neutral-300 hover:bg-white dark:hover:bg-neutral-700 hover:shadow-2xs transition cursor-pointer"
              title="Luna următoare"
              aria-label="Luna următoare"
            >
              <ChevronRight className="w-4 h-4" />
            </button>

            {!isCurrentMonth && (
              <button
                onClick={handleSetCurrentMonth}
                className="px-2.5 py-1 text-[11px] font-bold bg-blue-50 hover:bg-blue-100 text-blue-700 dark:bg-blue-950 dark:hover:bg-blue-900 dark:text-blue-300 rounded-lg transition cursor-pointer shrink-0 ml-1"
              >
                Luna Curentă
              </button>
            )}
          </div>
        </div>

        {/* 4 Category Tabs */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-2">
          {/* Tab 1: Policies Starting */}
          <button
            onClick={() => setActiveTab('STARTING')}
            className={`p-3.5 rounded-xl border text-left transition cursor-pointer relative overflow-hidden ${
              activeTab === 'STARTING'
                ? 'bg-blue-50/80 border-blue-500/80 dark:bg-blue-950/40 text-blue-900 dark:text-blue-100 shadow-2xs'
                : 'bg-white dark:bg-neutral-800/40 border-neutral-200/70 dark:border-neutral-800 text-neutral-600 dark:text-neutral-300 hover:border-neutral-300 dark:hover:border-neutral-700'
            }`}
          >
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-bold uppercase tracking-wider text-neutral-400 dark:text-neutral-400">
                1. Intră în Vigoare
              </span>
              <Shield className={`w-3.5 h-3.5 ${activeTab === 'STARTING' ? 'text-blue-600' : 'text-neutral-400'}`} />
            </div>
            <div className="flex items-baseline gap-2 mt-1">
              <span className="text-2xl font-bold text-neutral-900 dark:text-neutral-100">
                {counts.starting}
              </span>
              <span className="text-[11px] font-medium text-neutral-500">polițe</span>
            </div>
            <span className="text-[10px] text-neutral-400 block mt-0.5 truncate">
              după start_date
            </span>
          </button>

          {/* Tab 2: Policies Expiring */}
          <button
            onClick={() => setActiveTab('EXPIRING')}
            className={`p-3.5 rounded-xl border text-left transition cursor-pointer relative overflow-hidden ${
              activeTab === 'EXPIRING'
                ? 'bg-amber-50/80 border-amber-500/80 dark:bg-amber-950/40 text-amber-900 dark:text-amber-100 shadow-2xs'
                : 'bg-white dark:bg-neutral-800/40 border-neutral-200/70 dark:border-neutral-800 text-neutral-600 dark:text-neutral-300 hover:border-neutral-300 dark:hover:border-neutral-700'
            }`}
          >
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-bold uppercase tracking-wider text-amber-500">
                2. Expiră în Lună
              </span>
              <Clock className={`w-3.5 h-3.5 ${activeTab === 'EXPIRING' ? 'text-amber-600' : 'text-neutral-400'}`} />
            </div>
            <div className="flex items-baseline gap-2 mt-1">
              <span className="text-2xl font-bold text-neutral-900 dark:text-neutral-100">
                {counts.expiring}
              </span>
              <span className="text-[11px] font-medium text-neutral-500">polițe</span>
            </div>
            <span className="text-[10px] text-neutral-400 block mt-0.5 truncate">
              după expiry_date
            </span>
          </button>

          {/* Tab 3: Clients Created */}
          <button
            onClick={() => setActiveTab('CLIENTS')}
            className={`p-3.5 rounded-xl border text-left transition cursor-pointer relative overflow-hidden ${
              activeTab === 'CLIENTS'
                ? 'bg-purple-50/80 border-purple-500/80 dark:bg-purple-950/40 text-purple-900 dark:text-purple-100 shadow-2xs'
                : 'bg-white dark:bg-neutral-800/40 border-neutral-200/70 dark:border-neutral-800 text-neutral-600 dark:text-neutral-300 hover:border-neutral-300 dark:hover:border-neutral-700'
            }`}
          >
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-bold uppercase tracking-wider text-purple-500">
                3. Clienți Noi
              </span>
              <UserPlus className={`w-3.5 h-3.5 ${activeTab === 'CLIENTS' ? 'text-purple-600' : 'text-neutral-400'}`} />
            </div>
            <div className="flex items-baseline gap-2 mt-1">
              <span className="text-2xl font-bold text-neutral-900 dark:text-neutral-100">
                {counts.newClients}
              </span>
              <span className="text-[11px] font-medium text-neutral-500">clienți</span>
            </div>
            <span className="text-[10px] text-neutral-400 block mt-0.5 truncate">
              după created_at client
            </span>
          </button>

          {/* Tab 4: Policies Issued / Registered */}
          <button
            onClick={() => setActiveTab('ISSUED')}
            className={`p-3.5 rounded-xl border text-left transition cursor-pointer relative overflow-hidden ${
              activeTab === 'ISSUED'
                ? 'bg-emerald-50/80 border-emerald-500/80 dark:bg-emerald-950/40 text-emerald-900 dark:text-emerald-100 shadow-2xs'
                : 'bg-white dark:bg-neutral-800/40 border-neutral-200/70 dark:border-neutral-800 text-neutral-600 dark:text-neutral-300 hover:border-neutral-300 dark:hover:border-neutral-700'
            }`}
          >
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-500">
                4. Emise / Înregistrate
              </span>
              <FileCheck className={`w-3.5 h-3.5 ${activeTab === 'ISSUED' ? 'text-emerald-600' : 'text-neutral-400'}`} />
            </div>
            <div className="flex items-baseline gap-2 mt-1">
              <span className="text-2xl font-bold text-neutral-900 dark:text-neutral-100">
                {counts.issued}
              </span>
              <span className="text-[11px] font-medium text-neutral-500">polițe</span>
            </div>
            <span className="text-[10px] text-neutral-400 block mt-0.5 truncate">
              după issue_date / registru
            </span>
          </button>
        </div>
      </div>

      {/* Interactive Content Area */}
      <div className="p-6">
        {loading ? (
          <div className="flex flex-col items-center justify-center py-12 space-y-3">
            <Loader2 className="w-6 h-6 animate-spin text-blue-600" />
            <p className="text-xs text-neutral-500">
              Se încarcă datele pentru {MONTH_NAMES_RO[selectedMonth - 1]} {selectedYear}...
            </p>
          </div>
        ) : error ? (
          <div className="p-6 text-center space-y-2">
            <p className="text-sm font-semibold text-rose-600">{error}</p>
            <button
              onClick={() => {
                setLoading(true)
                setReloadTrigger((prev) => prev + 1)
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-neutral-700 dark:text-neutral-200 bg-neutral-100 dark:bg-neutral-800 rounded-lg hover:bg-neutral-200 transition"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Reîncearcă
            </button>
          </div>
        ) : (
          <div>
            {/* View 1: Policies Starting */}
            {activeTab === 'STARTING' && (
              <PoliciesTableView
                policies={data?.startingPolicies || []}
                emptyMessage={`Nicio poliță nu intră în vigoare în ${data?.monthName} ${data?.year}.`}
                dateColumnTitle="Intrare în Vigoare & Perioadă"
                viewType="STARTING"
              />
            )}

            {/* View 2: Policies Expiring */}
            {activeTab === 'EXPIRING' && (
              <PoliciesTableView
                policies={data?.expiringPolicies || []}
                emptyMessage={`Nicio poliță nu expiră în ${data?.monthName} ${data?.year}.`}
                dateColumnTitle="Data Expirării & Perioadă"
                viewType="EXPIRING"
              />
            )}

            {/* View 3: Clients Created */}
            {activeTab === 'CLIENTS' && (
              <ClientsTableView
                clients={data?.newClients || []}
                emptyMessage={`Niciun client nu a fost introdus în CRM în ${data?.monthName} ${data?.year}.`}
              />
            )}

            {/* View 4: Policies Issued */}
            {activeTab === 'ISSUED' && (
              <PoliciesTableView
                policies={data?.issuedPolicies || []}
                emptyMessage={`Nicio poliță nu a fost emisă sau înregistrată în ${data?.monthName} ${data?.year}.`}
                dateColumnTitle="Data Emiterii & Perioadă"
                viewType="ISSUED"
              />
            )}
          </div>
        )}
      </div>
    </div>
  )
}

function PoliciesTableView({
  policies,
  emptyMessage,
  dateColumnTitle,
  viewType,
}: {
  policies: MonthlyIntelligencePolicyItem[]
  emptyMessage: string
  dateColumnTitle: string
  viewType: 'STARTING' | 'EXPIRING' | 'ISSUED'
}) {
  if (policies.length === 0) {
    return (
      <div className="py-12 text-center space-y-1 bg-neutral-50/50 dark:bg-neutral-800/20 rounded-xl border border-dashed border-neutral-200 dark:border-neutral-800">
        <p className="text-xs font-semibold text-neutral-600 dark:text-neutral-300">{emptyMessage}</p>
        <p className="text-[11px] text-neutral-400">Selectează altă lună sau an pentru a vizualiza înregistrările.</p>
      </div>
    )
  }

  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left text-xs border-collapse">
        <thead>
          <tr className="border-b border-neutral-200 dark:border-neutral-800 text-neutral-400 text-[10px] uppercase font-bold tracking-wider">
            <th className="py-3 px-3">Client / Asigurat</th>
            <th className="py-3 px-3">Tip &amp; Număr Poliță</th>
            <th className="py-3 px-3">{dateColumnTitle}</th>
            <th className="py-3 px-3 text-right">Primă</th>
            <th className="py-3 px-3 text-center">Acțiune</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-neutral-100 dark:divide-neutral-800/60 text-neutral-700 dark:text-neutral-200">
          {policies.map((p) => {
            const startFormatted = p.start_date_formatted || formatDateDDMMYYYY(p.start_date)
            const expiryFormatted = p.expiry_date_formatted || formatDateDDMMYYYY(p.expiry_date)
            const startMonthYear = p.start_month_year || formatMonthYearRO(p.start_date)
            const expiryMonthYear = p.expiry_month_year || formatMonthYearRO(p.expiry_date)
            const issueFormatted = p.issue_date_formatted || formatDateDDMMYYYY(p.issue_date)

            return (
              <tr
                key={p.id}
                className="hover:bg-neutral-50/80 dark:hover:bg-neutral-800/40 transition-colors"
              >
                {/* Client Name & Contact */}
                <td className="py-3.5 px-3 align-top min-w-[190px]">
                  <Link
                    href={p.href}
                    className="font-bold text-sm text-neutral-900 dark:text-neutral-100 hover:text-blue-600 dark:hover:text-blue-400 transition block"
                  >
                    {p.client_name}
                  </Link>
                  {p.client_phone && (
                    <div className="text-[11px] text-neutral-500 dark:text-neutral-400 font-mono mt-0.5">
                      {p.client_phone}
                    </div>
                  )}
                  {p.client_email && (
                    <div className="text-[10px] text-neutral-400 dark:text-neutral-500 truncate max-w-[200px]">
                      {p.client_email}
                    </div>
                  )}
                </td>

                {/* Product & Policy Number & Insurer */}
                <td className="py-3.5 px-3 align-top min-w-[210px]">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="inline-block px-2 py-0.5 text-[10px] font-bold rounded-md bg-blue-50 text-blue-700 dark:bg-blue-950 dark:text-blue-300 border border-blue-200/60 dark:border-blue-900">
                      {p.product}
                    </span>
                    <span className="font-mono font-bold text-xs text-neutral-800 dark:text-neutral-200">
                      {p.policy_number || 'Fără serie alocată'}
                    </span>
                  </div>
                  <div className="text-[11px] text-neutral-500 dark:text-neutral-400 flex items-center gap-1 mt-1">
                    <Shield className="w-3 h-3 text-neutral-400 shrink-0" />
                    <span>{p.insurer || 'Generali'}</span>
                  </div>
                </td>

                {/* Period & Dates Column */}
                <td className="py-3.5 px-3 align-top min-w-[340px]">
                  {viewType === 'STARTING' && (
                    <div className="space-y-1.5">
                      {/* Data intrării în vigoare DD.MM.YYYY + Luna și anul vizibile */}
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-[11px] font-semibold text-neutral-500 dark:text-neutral-400">
                          Intrare în vigoare:
                        </span>
                        <span className="font-mono font-bold text-xs text-blue-700 dark:text-blue-300 bg-blue-50 dark:bg-blue-950/70 px-2 py-0.5 rounded-md border border-blue-200/70 dark:border-blue-800/70">
                          {startFormatted || 'Nespecificat'}
                        </span>
                        {startMonthYear && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-100 text-blue-800 dark:bg-blue-950 dark:text-blue-300 border border-blue-200 dark:border-blue-800">
                            <Calendar className="w-2.5 h-2.5" />
                            {startMonthYear}
                          </span>
                        )}
                      </div>

                      {/* Requirement 4: Interval clar în fiecare rând */}
                      <div>
                        <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md bg-neutral-100 dark:bg-neutral-800/80 text-[11px] font-mono text-neutral-800 dark:text-neutral-200 border border-neutral-200/80 dark:border-neutral-700">
                          <span className="font-semibold text-neutral-500 dark:text-neutral-400">În vigoare:</span>
                          <span className="font-bold text-neutral-900 dark:text-neutral-100">{startFormatted || '—'}</span>
                          <span className="text-neutral-400">→</span>
                          <span className="font-bold text-neutral-900 dark:text-neutral-100">{expiryFormatted || '—'}</span>
                        </div>
                      </div>

                      {/* Requirement 2: Data expirării pentru comparație */}
                      <div className="text-[11px] text-neutral-500 dark:text-neutral-400 flex items-center gap-1.5">
                        <span>Data expirării (comparație):</span>
                        <span className="font-mono font-medium text-neutral-700 dark:text-neutral-300">{expiryFormatted || 'Nespecificat'}</span>
                      </div>
                    </div>
                  )}

                  {viewType === 'EXPIRING' && (
                    <div className="space-y-1.5">
                      {/* Data expirării DD.MM.YYYY + Luna și anul */}
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-[11px] font-semibold text-amber-600 dark:text-amber-400">
                          Data expirării:
                        </span>
                        <span className="font-mono font-bold text-xs text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/70 px-2 py-0.5 rounded-md border border-amber-200/70 dark:border-amber-800/70">
                          {expiryFormatted || 'Nespecificat'}
                        </span>
                        {expiryMonthYear && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300 border border-amber-200 dark:border-amber-800">
                            <Clock className="w-2.5 h-2.5" />
                            {expiryMonthYear}
                          </span>
                        )}
                      </div>

                      {/* Requirement 4: Interval clar în fiecare rând */}
                      <div>
                        <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md bg-neutral-100 dark:bg-neutral-800/80 text-[11px] font-mono text-neutral-800 dark:text-neutral-200 border border-neutral-200/80 dark:border-neutral-700">
                          <span className="font-semibold text-neutral-500 dark:text-neutral-400">În vigoare:</span>
                          <span className="font-bold text-neutral-900 dark:text-neutral-100">{startFormatted || '—'}</span>
                          <span className="text-neutral-400">→</span>
                          <span className="font-bold text-neutral-900 dark:text-neutral-100">{expiryFormatted || '—'}</span>
                        </div>
                      </div>

                      {/* Requirement 3: Păstrează expirarea și afișează data intrării în vigoare */}
                      <div className="text-[11px] text-neutral-500 dark:text-neutral-400 flex items-center gap-1.5">
                        <span>Data intrării în vigoare:</span>
                        <span className="font-mono font-medium text-neutral-700 dark:text-neutral-300">{startFormatted || 'Nespecificat'}</span>
                        {startMonthYear && <span className="text-[10px] text-neutral-400">({startMonthYear})</span>}
                      </div>
                    </div>
                  )}

                  {viewType === 'ISSUED' && (
                    <div className="space-y-1.5">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-[11px] font-semibold text-emerald-600 dark:text-emerald-400">
                          Data emitere:
                        </span>
                        <span className="font-mono font-bold text-xs text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/70 px-2 py-0.5 rounded-md border border-emerald-200/70 dark:border-emerald-800/70">
                          {issueFormatted || startFormatted || 'Nespecificat'}
                        </span>
                      </div>

                      {/* Requirement 4: Interval clar în fiecare rând */}
                      <div>
                        <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md bg-neutral-100 dark:bg-neutral-800/80 text-[11px] font-mono text-neutral-800 dark:text-neutral-200 border border-neutral-200/80 dark:border-neutral-700">
                          <span className="font-semibold text-neutral-500 dark:text-neutral-400">În vigoare:</span>
                          <span className="font-bold text-neutral-900 dark:text-neutral-100">{startFormatted || '—'}</span>
                          <span className="text-neutral-400">→</span>
                          <span className="font-bold text-neutral-900 dark:text-neutral-100">{expiryFormatted || '—'}</span>
                        </div>
                      </div>
                    </div>
                  )}
                </td>

                {/* Premium */}
                <td className="py-3.5 px-3 text-right align-top min-w-[110px]">
                  <div className="font-bold text-xs text-neutral-900 dark:text-neutral-100">
                    {p.premium != null ? `${Number(p.premium).toFixed(2)} ${p.currency}` : '—'}
                  </div>
                  <span className="inline-block mt-0.5 px-1.5 py-0.5 text-[9px] font-bold rounded-sm uppercase tracking-wide bg-neutral-100 dark:bg-neutral-800 text-neutral-600 dark:text-neutral-400">
                    {p.status || 'ACTIVE'}
                  </span>
                </td>

                {/* Action Link */}
                <td className="py-3.5 px-3 text-center align-top min-w-[90px]">
                  <Link
                    href={p.href}
                    className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-bold text-blue-600 hover:text-blue-700 dark:text-blue-400 bg-blue-50/70 hover:bg-blue-100 dark:bg-blue-950/60 dark:hover:bg-blue-900/60 rounded-lg transition"
                  >
                    <span>Deschide</span>
                    <ExternalLink className="w-3 h-3" />
                  </Link>
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}

function ClientsTableView({
  clients,
  emptyMessage,
}: {
  clients: MonthlyIntelligenceClientItem[]
  emptyMessage: string
}) {
  if (clients.length === 0) {
    return (
      <div className="py-12 text-center space-y-1 bg-neutral-50/50 dark:bg-neutral-800/20 rounded-xl border border-dashed border-neutral-200 dark:border-neutral-800">
        <p className="text-xs font-semibold text-neutral-600 dark:text-neutral-300">{emptyMessage}</p>
        <p className="text-[11px] text-neutral-400">Selectează altă lună sau an pentru a vizualiza înregistrările.</p>
      </div>
    )
  }

  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left text-xs border-collapse">
        <thead>
          <tr className="border-b border-neutral-200 dark:border-neutral-800 text-neutral-400 text-[10px] uppercase font-bold tracking-wider">
            <th className="py-2.5 px-3">Nume Client</th>
            <th className="py-2.5 px-3">Date Contact</th>
            <th className="py-2.5 px-3">Data Introducerii</th>
            <th className="py-2.5 px-3 text-center">Polițe Active</th>
            <th className="py-2.5 px-3 text-center">Acțiune</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-neutral-100 dark:divide-neutral-800/60 text-neutral-700 dark:text-neutral-200">
          {clients.map((c) => {
            const dateStr = formatDateDDMMYYYY(c.created_at) || c.created_at?.split('T')[0] || c.created_at

            return (
              <tr
                key={c.id}
                className="hover:bg-neutral-50/80 dark:hover:bg-neutral-800/40 transition-colors"
              >
                {/* Client Name */}
                <td className="py-3 px-3">
                  <Link
                    href={c.href}
                    className="font-bold text-neutral-900 dark:text-neutral-100 hover:text-blue-600 dark:hover:text-blue-400 transition"
                  >
                    {c.full_name}
                  </Link>
                  <span className="block text-[10px] text-neutral-400 mt-0.5">ID: {c.id.slice(0, 8)}...</span>
                </td>

                {/* Contact Data */}
                <td className="py-3 px-3">
                  <div className="space-y-1">
                    {c.phone ? (
                      <a
                        href={`tel:${c.phone}`}
                        className="inline-flex items-center gap-1.5 text-xs text-blue-600 dark:text-blue-400 hover:underline font-mono"
                      >
                        <Phone className="w-3 h-3 shrink-0" />
                        <span>{c.phone}</span>
                      </a>
                    ) : (
                      <span className="text-neutral-400 text-xs">Fără telefon</span>
                    )}

                    {c.email && (
                      <a
                        href={`mailto:${c.email}`}
                        className="flex items-center gap-1.5 text-[11px] text-neutral-500 hover:text-neutral-700 dark:hover:text-neutral-300 truncate"
                      >
                        <Mail className="w-3 h-3 shrink-0" />
                        <span className="truncate">{c.email}</span>
                      </a>
                    )}
                  </div>
                </td>

                {/* Creation Date */}
                <td className="py-3 px-3">
                  <span className="font-semibold text-xs text-neutral-800 dark:text-neutral-200">
                    {dateStr}
                  </span>
                </td>

                {/* Policies Count */}
                <td className="py-3 px-3 text-center">
                  <span
                    className={`inline-block px-2.5 py-0.5 text-[11px] font-bold rounded-md ${
                      c.policies_count > 0
                        ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300 border border-emerald-200/60'
                        : 'bg-neutral-100 text-neutral-500 dark:bg-neutral-800 dark:text-neutral-400'
                    }`}
                  >
                    {c.policies_count} {c.policies_count === 1 ? 'poliță' : 'polițe'}
                  </span>
                </td>

                {/* Action Link */}
                <td className="py-3 px-3 text-center">
                  <Link
                    href={c.href}
                    className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-bold text-blue-600 hover:text-blue-700 dark:text-blue-400 bg-blue-50/70 hover:bg-blue-100 dark:bg-blue-950/60 dark:hover:bg-blue-900/60 rounded-lg transition"
                  >
                    <span>Profil</span>
                    <ExternalLink className="w-3 h-3" />
                  </Link>
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}
