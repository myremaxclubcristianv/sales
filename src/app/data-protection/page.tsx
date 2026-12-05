import React from 'react'
import Link from 'next/link'
import { PublicLayout } from '@/components/layout/public/PublicLayout'
import { SITE_CONFIG } from '@/lib/config/site'
import { FileText, ArrowLeft, Building2, Shield, Landmark, Database } from 'lucide-react'
import type { Metadata } from 'next'

export const metadata: Metadata = {
  title: 'Data Protection Notice | Notă de Informare Prelucrare Date',
  description: 'Operational data protection notice detailing personal data processing workflows across prime real estate, insurance structuring, and mortgage advisory operations.',
  alternates: {
    canonical: '/data-protection',
  },
}

export default function DataProtectionNoticePage() {
  return (
    <PublicLayout>
      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-16 space-y-12">
        {/* Breadcrumb */}
        <div>
          <Link
            href="/legal"
            className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-500 hover:text-slate-950 transition"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to Legal Hub</span>
          </Link>
        </div>

        {/* Title Header */}
        <div className="space-y-4 border-b border-slate-200 pb-8">
          <div className="inline-flex items-center gap-2 px-3 py-1 bg-slate-100 rounded-full text-xs font-semibold text-slate-800 uppercase tracking-wider">
            <FileText className="w-3.5 h-3.5 text-purple-600" />
            <span>Operational Data Governance</span>
          </div>
          <h1 className="font-serif text-3xl sm:text-5xl font-bold tracking-tight text-slate-950">
            Data Protection Notice
          </h1>
          <p className="text-sm font-serif italic text-slate-500">
            Notă de Informare privind Prelucrarea Datelor în Cadrul Operațiunilor de Consultanță
          </p>
          <p className="text-xs text-slate-400 font-mono">
            Platform Operator: {SITE_CONFIG.name} · {SITE_CONFIG.location.full}
          </p>
        </div>

        {/* Operational Modules Breakdown */}
        <div className="space-y-8 text-xs sm:text-sm text-slate-700">
          {/* Section 1: Real Estate Module */}
          <div className="p-8 bg-white rounded-3xl border border-slate-200/80 shadow-xs space-y-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-2xl bg-blue-50 text-blue-600 flex items-center justify-center">
                <Building2 className="w-5 h-5" />
              </div>
              <h2 className="font-serif text-xl font-bold text-slate-950">
                1. Prime Real Estate Brokerage &amp; Mandate Workflows
              </h2>
            </div>
            <p className="leading-relaxed font-light">
              When engaging our advisory practice for property acquisitions, off-market placements, or listing mandates, personal data is processed through our secure CRM system under strict fiduciary protocols:
            </p>
            <ul className="list-disc pl-5 space-y-1.5 text-slate-600">
              <li>
                <strong>Buyer Mandate Data:</strong> Search criteria (budget ceilings, target neighborhoods, surface requirements) are stored confidentially. Public listings on the Buyer Requests Board display criteria in an anonymized format without revealing individual or family office identities.
              </li>
              <li>
                <strong>Seller Representation &amp; Property Records:</strong> Property ownership and transaction documents shared during an active mandate are stored confidentially and accessed solely for transaction coordination.
              </li>
              <li>
                <strong>Viewings &amp; Negotiations:</strong> Viewing schedules and formal offer records are logged with accurate timestamps for clear client communication.
              </li>
            </ul>
          </div>

          {/* Section 2: Insurance Risk Engineering */}
          <div className="p-8 bg-white rounded-3xl border border-slate-200/80 shadow-xs space-y-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
                <Shield className="w-5 h-5" />
              </div>
              <h2 className="font-serif text-xl font-bold text-slate-950">
                2. Insurance &amp; Asset Protection Workflows
              </h2>
            </div>
            <p className="leading-relaxed font-light">
              For insurance portfolio structuring and asset protection advisory:
            </p>
            <ul className="list-disc pl-5 space-y-1.5 text-slate-600">
              <li>
                <strong>Risk Evaluation Parameters:</strong> Asset valuation estimates, building construction specifications, and liability limits are analyzed to identify optimal coverage options from top-tier insurance underwriters.
              </li>
              <li>
                <strong>Proactive 30-Day Renewal Monitoring:</strong> Expiration dates of mandatory (PAD) and optional property policies are tracked to prevent lapses in coverage. Clients receive direct transactional renewal notices prior to expiration dates.
              </li>
              <li>
                <strong>Data Minimization:</strong> Sensitive health factors are never collected through open public website forms. Insurance intermediation questionnaires are handled directly through authorized partner channels.
              </li>
            </ul>
          </div>

          {/* Section 3: Mortgage & Credit Structuring */}
          <div className="p-8 bg-white rounded-3xl border border-slate-200/80 shadow-xs space-y-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-2xl bg-purple-50 text-purple-600 flex items-center justify-center">
                <Landmark className="w-5 h-5" />
              </div>
              <h2 className="font-serif text-xl font-bold text-slate-950">
                3. Mortgage &amp; Private Credit Structuring Workflows
              </h2>
            </div>
            <p className="leading-relaxed font-light">
              For structured real estate financing and mortgage consulting:
            </p>
            <ul className="list-disc pl-5 space-y-1.5 text-slate-600">
              <li>
                <strong>Financial Capacity Structuring:</strong> Income brackets, loan-to-value (LTV) limits, and debt-to-income (DTI) metrics are processed solely to formulate viable financing structures.
              </li>
              <li>
                <strong>Bank File Transmission:</strong> Credit dossier documents are submitted to Romanian banking partners strictly upon explicit, written client mandate and under formal institutional confidentiality agreements.
              </li>
              <li>
                <strong>Security:</strong> Financing documentation is stored in restricted access systems and shared only with banking partners designated by the client.
              </li>
            </ul>
          </div>

          {/* Section 4: Data Access & Governance Principles */}
          <div className="p-8 bg-slate-950 text-white rounded-3xl space-y-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-2xl bg-white/10 text-white flex items-center justify-center">
                <Database className="w-5 h-5" />
              </div>
              <h2 className="font-serif text-xl font-bold">
                4. Data Access &amp; Governance Principles
              </h2>
            </div>
            <p className="text-xs sm:text-sm text-slate-300 leading-relaxed font-light">
              Public website listings and anonymized buyer requirements are strictly separated from confidential client advisory records:
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 text-xs text-slate-300">
              <div className="p-4 rounded-2xl bg-white/5 border border-white/10 space-y-1">
                <span className="font-bold text-white block">Public Information</span>
                <p className="text-slate-400">Public property presentations and anonymized search criteria. Personal contact details are not published publicly.</p>
              </div>
              <div className="p-4 rounded-2xl bg-white/5 border border-white/10 space-y-1">
                <span className="font-bold text-white block">Confidential Advisory Records</span>
                <p className="text-slate-400">Consultation requests and client records are accessible only to authorized personnel on a need-to-know basis.</p>
              </div>
            </div>
          </div>
        </div>

        {/* Privacy Inquiries Footer CTA */}
        <div className="p-6 bg-slate-50 rounded-2xl border border-slate-200 text-xs text-slate-600 flex flex-col sm:flex-row items-center justify-between gap-4">
          <div>
            <strong className="text-slate-900 block font-semibold">Have Questions Regarding Data Protection?</strong>
            <span>Use our secure consultation form to submit a privacy or GDPR request.</span>
          </div>
          <Link
            href="/contact"
            className="px-5 py-2.5 bg-slate-950 hover:bg-slate-800 text-white rounded-xl font-semibold uppercase tracking-wider text-[11px] whitespace-nowrap transition"
          >
            Open Privacy Request Form
          </Link>
        </div>
      </div>
    </PublicLayout>
  )
}
