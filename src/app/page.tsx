import React from 'react'
import Link from 'next/link'
import { PublicLayout } from '@/components/layout/public/PublicLayout'
import { getPublicProperties } from '@/lib/db/properties'
import { getMediaUrl } from '@/lib/utils/media'
import { SITE_CONFIG } from '@/lib/config/site'
import { PUBLIC_COPY } from '@/lib/i18n/public-copy'
import { getServerPublicLang } from '@/lib/i18n/server-lang'
import {
  isQualifiedPublicListing,
  getPublicPropertyTypeLabel,
  getPortfolioAttributionLabel,
} from '@/lib/utils/public-catalog'
import {
  Building2,
  Shield,
  Landmark,
  ArrowRight,
  ArrowUpRight,
  Phone,
  MessageSquare,
  CheckCircle2,
  Compass,
  UserCheck,
  Lock,
} from 'lucide-react'

interface PublicPropertySummary {
  id: string
  title: string
  slug: string
  type: string
  location: string
  area: string
  bedrooms: number | null
  bathrooms: number | null
  built_area: number | null
  price: number | null
  currency: 'EUR' | 'USD' | 'RON'
  property_status: string
  public_price_visibility: boolean
  portfolio_type?: 'PERSONAL' | 'CHESTERTONS' | null
  media?: Array<{ id: string; file_path: string; is_primary: boolean }> | null
}

export const dynamic = 'force-dynamic'

export default async function Home(props: {
  searchParams?: Promise<{ lang?: string }>
}) {
  const sp = props.searchParams ? await props.searchParams : undefined
  const lang = await getServerPublicLang(sp?.lang)
  const copy = PUBLIC_COPY[lang]

  let rawProperties: PublicPropertySummary[] = []
  try {
    rawProperties = ((await getPublicProperties()) as unknown as PublicPropertySummary[]) || []
  } catch (err) {
    console.error('Error loading featured properties:', err)
  }

  const qualified = rawProperties.filter((p) => isQualifiedPublicListing(p))
  const featured = qualified.slice(0, 3)

  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || 'https://sales.cristianvaduva.com'
  const structuredData = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'Person',
        name: SITE_CONFIG.name,
        url: siteUrl,
        jobTitle: SITE_CONFIG.positioning.role,
        sameAs: SITE_CONFIG.socials.map((s) => s.url),
      },
      {
        '@type': 'WebSite',
        name: `${SITE_CONFIG.name} — Private Advisory`,
        url: siteUrl,
        inLanguage: lang,
      },
      {
        '@type': 'ProfessionalService',
        name: `${SITE_CONFIG.name} Private Advisory`,
        url: siteUrl,
        areaServed: ['Bucharest', 'Romania'],
        serviceType: [
          'Real Estate Advisory',
          'Exclusive Representation',
          'Insurance Intermediation',
          'Credit Advisory',
        ],
      },
    ],
  }

  return (
    <PublicLayout lang={lang}>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData) }}
      />

      {/* 1. Hero & Positioning */}
      <section className="relative bg-slate-950 text-white overflow-hidden py-24 sm:py-32">
        <div className="absolute inset-0 opacity-10 bg-[radial-gradient(#ffffff_1px,transparent_1px)] [background-size:16px_16px]" />

        <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="max-w-3xl space-y-6">
            <div className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-slate-900 border border-slate-700/80 text-[11px] font-semibold uppercase tracking-[0.2em] text-slate-200">
              <Compass className="w-3.5 h-3.5 text-slate-300" aria-hidden="true" />
              <span>{copy.hero.badge}</span>
            </div>

            <h1 className="font-serif text-4xl sm:text-6xl font-bold tracking-tight text-white leading-[1.1]">
              {copy.hero.title}
            </h1>

            <p className="text-base sm:text-xl text-slate-300 leading-relaxed max-w-2xl font-light">
              {copy.hero.subtitle}
            </p>

            <div className="pt-4 flex flex-col sm:flex-row items-stretch sm:items-center gap-4">
              <Link
                href="/contact"
                className="px-8 py-4 bg-white text-slate-950 font-bold text-xs uppercase tracking-widest rounded-xl hover:bg-slate-100 transition-colors text-center shadow-lg"
              >
                {copy.hero.primaryCta}
              </Link>
              <Link
                href="/contact?intent=evaluation"
                className="px-7 py-4 bg-transparent text-slate-200 border border-slate-700 font-semibold text-xs uppercase tracking-widest rounded-xl hover:bg-slate-900 hover:text-white transition-colors text-center"
              >
                {copy.hero.secondaryCta}
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* 2. Core Advisory Services */}
      <section className="py-20 bg-slate-50 border-b border-slate-200/80">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-12">
          <div className="max-w-3xl">
            <span className="text-xs font-semibold uppercase tracking-widest text-slate-500">
              {copy.pillars.eyebrow}
            </span>
            <h2 className="font-serif text-3xl sm:text-4xl font-bold text-slate-950 mt-1">
              {copy.pillars.heading}
            </h2>
            <p className="text-sm sm:text-base text-slate-600 mt-2 leading-relaxed font-light">
              {copy.pillars.intro}
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
            {/* Real Estate Advisory */}
            <div className="bg-white rounded-3xl border border-slate-200/80 p-8 shadow-xs space-y-5 flex flex-col justify-between">
              <div className="space-y-4">
                <div className="w-12 h-12 rounded-2xl bg-slate-950 text-white flex items-center justify-center">
                  <Building2 className="w-6 h-6" aria-hidden="true" />
                </div>
                <h3 className="font-serif text-xl font-bold text-slate-950">
                  {copy.pillars.realEstate.title}
                </h3>
                <p className="text-xs text-slate-600 leading-relaxed">
                  {copy.pillars.realEstate.desc}
                </p>
                <ul className="space-y-2 text-xs text-slate-700 pt-3 border-t border-slate-100">
                  {copy.pillars.realEstate.bullets.map((b) => (
                    <li key={b} className="flex items-start gap-2">
                      <CheckCircle2 className="w-4 h-4 text-slate-800 shrink-0 mt-0.5" aria-hidden="true" />
                      <span>{b}</span>
                    </li>
                  ))}
                </ul>
              </div>
              <div className="pt-4 border-t border-slate-100">
                <Link
                  href="/properties"
                  className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-950 hover:text-slate-700 uppercase tracking-wider"
                >
                  <span>{copy.pillars.realEstate.cta}</span>
                  <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                </Link>
              </div>
            </div>

            {/* Insurance Advisory */}
            <div className="bg-white rounded-3xl border border-slate-200/80 p-8 shadow-xs space-y-5 flex flex-col justify-between">
              <div className="space-y-4">
                <div className="w-12 h-12 rounded-2xl bg-slate-100 text-slate-900 flex items-center justify-center">
                  <Shield className="w-6 h-6" aria-hidden="true" />
                </div>
                <h3 className="font-serif text-xl font-bold text-slate-950">
                  {copy.pillars.insurance.title}
                </h3>
                <p className="text-xs text-slate-600 leading-relaxed">
                  {copy.pillars.insurance.desc}
                </p>
                <ul className="space-y-2 text-xs text-slate-700 pt-3 border-t border-slate-100">
                  {copy.pillars.insurance.bullets.map((b) => (
                    <li key={b} className="flex items-start gap-2">
                      <CheckCircle2 className="w-4 h-4 text-slate-800 shrink-0 mt-0.5" aria-hidden="true" />
                      <span>{b}</span>
                    </li>
                  ))}
                </ul>
              </div>
              <div className="pt-4 border-t border-slate-100">
                <a
                  href="https://whatifinsurance.cristianvaduva.com"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-950 hover:text-slate-700 uppercase tracking-wider"
                >
                  <span>{copy.pillars.insurance.cta}</span>
                  <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
                </a>
              </div>
            </div>

            {/* Credit Advisory */}
            <div className="bg-white rounded-3xl border border-slate-200/80 p-8 shadow-xs space-y-5 flex flex-col justify-between">
              <div className="space-y-4">
                <div className="w-12 h-12 rounded-2xl bg-slate-100 text-slate-900 flex items-center justify-center">
                  <Landmark className="w-6 h-6" aria-hidden="true" />
                </div>
                <h3 className="font-serif text-xl font-bold text-slate-950">
                  {copy.pillars.credit.title}
                </h3>
                <p className="text-xs text-slate-600 leading-relaxed">
                  {copy.pillars.credit.desc}
                </p>
                <ul className="space-y-2 text-xs text-slate-700 pt-3 border-t border-slate-100">
                  {copy.pillars.credit.bullets.map((b) => (
                    <li key={b} className="flex items-start gap-2">
                      <CheckCircle2 className="w-4 h-4 text-slate-800 shrink-0 mt-0.5" aria-hidden="true" />
                      <span>{b}</span>
                    </li>
                  ))}
                </ul>
              </div>
              <div className="pt-4 border-t border-slate-100">
                <a
                  href="https://credite.cristianvaduva.com"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-950 hover:text-slate-700 uppercase tracking-wider"
                >
                  <span>{copy.pillars.credit.cta}</span>
                  <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
                </a>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 3. Visual Proof / Principal Portrait Area (Authentic Photography from cristianvaduva.com) */}
      <section className="py-20 bg-white border-b border-slate-200/80">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
            <div className="lg:col-span-5">
              <div className="rounded-3xl overflow-hidden bg-slate-950 border border-slate-200/80 shadow-lg">
                <div className="aspect-[4/3] sm:aspect-[1024/905] relative overflow-hidden bg-slate-900">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={SITE_CONFIG.media.heroPortrait}
                    alt={lang === 'ro' ? SITE_CONFIG.media.heroAltRo : SITE_CONFIG.media.heroAltEn}
                    className="w-full h-full object-cover object-center"
                  />
                </div>
                <div className="px-6 py-4 bg-slate-950 text-white flex items-center justify-between gap-4">
                  <div>
                    <span className="font-serif text-base font-bold tracking-wide block">
                      {SITE_CONFIG.name}
                    </span>
                    <span className="text-[11px] text-slate-300 block mt-0.5">
                      {copy.portrait.caption}
                    </span>
                  </div>
                  <UserCheck className="w-5 h-5 text-emerald-400 shrink-0" aria-hidden="true" />
                </div>
              </div>
            </div>

            <div className="lg:col-span-7 space-y-6">
              <span className="text-xs font-semibold uppercase tracking-widest text-slate-500">
                {copy.portrait.eyebrow}
              </span>
              <h2 className="font-serif text-3xl sm:text-4xl font-bold tracking-tight text-slate-950">
                {copy.portrait.heading}
              </h2>
              <p className="text-base text-slate-600 leading-relaxed font-light">
                {copy.portrait.body}
              </p>
              <div className="pt-2 flex flex-wrap items-center gap-3">
                <Link
                  href="/contact"
                  className="inline-flex items-center gap-2 px-7 py-3.5 bg-slate-950 text-white text-xs font-bold uppercase tracking-widest rounded-xl hover:bg-slate-800 transition"
                >
                  <span>{copy.portrait.cta}</span>
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </Link>
                <a
                  href={SITE_CONFIG.contact.primaryPhone.tel}
                  className="inline-flex items-center gap-2 px-5 py-3.5 bg-slate-100 text-slate-900 text-xs font-bold uppercase tracking-wider rounded-xl hover:bg-slate-200 transition font-mono"
                >
                  <span>{copy.contactChannels.callAction}</span>
                </a>
                <a
                  href={SITE_CONFIG.contact.whatsapp.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 px-5 py-3.5 bg-emerald-50 text-emerald-900 border border-emerald-200 text-xs font-bold uppercase tracking-wider rounded-xl hover:bg-emerald-100 transition font-mono"
                >
                  <span>{copy.contactChannels.whatsappAction}</span>
                </a>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 4. Client-Oriented Process */}
      <section className="py-20 bg-slate-950 text-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-12">
          <div className="max-w-3xl">
            <span className="text-xs font-semibold uppercase tracking-widest text-slate-400">
              {copy.process.eyebrow}
            </span>
            <h2 className="font-serif text-3xl sm:text-4xl font-bold tracking-tight text-white mt-1">
              {copy.process.heading}
            </h2>
            <p className="text-sm sm:text-base text-slate-300 mt-2 leading-relaxed font-light">
              {copy.process.intro}
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {copy.process.steps.map((step) => (
              <div
                key={step.num}
                className="p-6 rounded-2xl bg-slate-900 border border-slate-800 space-y-3"
              >
                <span className="text-xs font-mono font-bold text-slate-400">{step.num}</span>
                <h3 className="font-serif text-lg font-bold text-white">{step.title}</h3>
                <p className="text-xs text-slate-300 leading-relaxed">{step.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 5. Property Opportunities (Only rendered when qualified inventory exists) */}
      {featured.length > 0 && (
        <section className="py-20 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-12">
            <div>
              <span className="text-xs font-semibold uppercase tracking-widest text-slate-500">
                {copy.featured.eyebrow}
              </span>
              <h2 className="font-serif text-3xl sm:text-4xl font-bold text-slate-950 mt-1">
                {copy.featured.heading}
              </h2>
            </div>
            <Link
              href="/properties"
              className="text-xs font-bold uppercase tracking-wider text-slate-950 hover:text-slate-700 inline-flex items-center gap-1.5"
            >
              <span>{copy.featured.viewAll}</span>
              <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
            </Link>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
            {featured.map((prop) => {
              const primaryMedia = prop.media?.find((m) => m.is_primary) || prop.media?.[0]
              const displayPrice =
                prop.public_price_visibility && prop.price
                  ? `${prop.price.toLocaleString()} ${prop.currency}`
                  : copy.featured.priceOnRequest
              const typeLabel = getPublicPropertyTypeLabel(prop.type, lang)
              const attribution = getPortfolioAttributionLabel(prop.portfolio_type, lang)

              return (
                <Link
                  key={prop.id}
                  href={`/properties/${prop.slug}`}
                  className="group bg-white rounded-2xl border border-slate-200/80 overflow-hidden hover:border-slate-300 hover:shadow-lg transition-all duration-200 flex flex-col"
                >
                  <div className="relative h-64 bg-slate-950 overflow-hidden flex items-center justify-center">
                    {primaryMedia && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={getMediaUrl(primaryMedia.file_path)}
                        alt={prop.title}
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                      />
                    )}
                    <div className="absolute top-3 left-3">
                      <span className="px-2.5 py-1 text-[11px] font-semibold bg-white/95 text-slate-900 rounded-md uppercase tracking-wider">
                        {typeLabel}
                      </span>
                    </div>
                  </div>

                  <div className="p-6 flex-1 flex flex-col justify-between">
                    <div>
                      <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
                        {prop.area || prop.location}
                        {prop.area && prop.location && prop.area !== prop.location ? ` · ${prop.location}` : ''}
                      </p>
                      <h3 className="font-serif text-lg font-bold text-slate-950 group-hover:text-slate-700 transition-colors mt-1 line-clamp-1">
                        {prop.title}
                      </h3>
                      <p className="text-[11px] text-slate-500 mt-1">{attribution.badge}</p>

                      <div className="flex items-center gap-4 text-xs text-slate-600 mt-4 pt-4 border-t border-slate-100">
                        {prop.bedrooms && (
                          <span>
                            <strong className="text-slate-900">{prop.bedrooms}</strong> {copy.featured.beds}
                          </span>
                        )}
                        {prop.bathrooms && (
                          <span>
                            <strong className="text-slate-900">{prop.bathrooms}</strong> {copy.featured.baths}
                          </span>
                        )}
                        {prop.built_area && (
                          <span>
                            <strong className="text-slate-900">{prop.built_area}</strong> {copy.featured.sqm}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="mt-5 pt-4 border-t border-slate-100 flex items-center justify-between">
                      <span className="font-serif text-base font-bold text-slate-950">{displayPrice}</span>
                      <span className="text-xs font-semibold text-slate-900 inline-flex items-center gap-1">
                        <span>{copy.featured.explore}</span>
                        <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                      </span>
                    </div>
                  </div>
                </Link>
              )
            })}
          </div>
        </section>
      )}

      {/* 6. Ecosystem Directory */}
      <section className="py-20 bg-slate-50 border-t border-b border-slate-200/80">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-12">
          <div className="max-w-3xl space-y-3">
            <span className="text-xs font-semibold uppercase tracking-widest text-slate-500">
              {copy.ecosystem.eyebrow}
            </span>
            <h2 className="font-serif text-3xl sm:text-4xl font-bold text-slate-950">
              {copy.ecosystem.heading}
            </h2>
            <p className="text-sm text-slate-600 leading-relaxed font-light">
              {copy.ecosystem.intro}
            </p>
            <p className="text-xs text-slate-700 bg-white border border-slate-200/80 rounded-xl px-4 py-3 leading-relaxed">
              {copy.ecosystem.roleClarification}
            </p>
          </div>

          {/* Featured Discovery & Demand Platforms: HomeFind & WANTLY */}
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-widest text-slate-700">
                {copy.ecosystem.featuredEyebrow} — {copy.ecosystem.featuredHeading}
              </span>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {SITE_CONFIG.websites
                .filter((site) => site.category === 'featured')
                .map((site) => (
                  <a
                    key={site.url}
                    href={site.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="group bg-slate-950 text-white rounded-3xl border border-slate-800 p-7 sm:p-8 hover:border-slate-600 transition flex flex-col justify-between gap-6 shadow-md"
                  >
                    <div className="space-y-3">
                      <div className="flex items-center justify-between gap-3">
                        <span className="px-2.5 py-1 rounded-full bg-white/10 text-emerald-300 text-[10px] font-bold uppercase tracking-widest">
                          {lang === 'ro' ? site.badgeRo || copy.ecosystem.activeLabel : site.badge || copy.ecosystem.activeLabel}
                        </span>
                        <ArrowUpRight className="w-5 h-5 text-slate-400 group-hover:text-white transition" aria-hidden="true" />
                      </div>
                      <h3 className="font-serif text-2xl font-bold text-white">
                        {site.name}
                      </h3>
                      <p className="text-sm text-slate-300 leading-relaxed font-light">
                        {lang === 'ro' ? site.descriptionRo : site.description}
                      </p>
                    </div>
                    <div className="pt-4 border-t border-slate-800 flex items-center justify-between text-xs">
                      <span className="font-mono text-slate-400 truncate">{site.url.replace('https://', '')}</span>
                      <span className="font-bold uppercase tracking-wider text-white inline-flex items-center gap-1 shrink-0">
                        <span>{copy.ecosystem.openPortal}</span>
                        <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
                      </span>
                    </div>
                  </a>
                ))}
            </div>
          </div>

          {/* Categorized Specialist Portals */}
          <div className="space-y-8">
            {(['real_estate', 'protection_finance', 'specialist'] as const).map((groupKey) => {
              const items = SITE_CONFIG.websites.filter((site) => site.category === groupKey)
              if (items.length === 0) return null
              return (
                <div key={groupKey} className="space-y-3">
                  <h3 className="text-xs font-bold uppercase tracking-widest text-slate-500">
                    {copy.ecosystem.groups[groupKey]}
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                    {items.map((site) => (
                      <a
                        key={site.url}
                        href={site.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="bg-white rounded-2xl border border-slate-200/80 p-5 hover:border-slate-400 transition flex flex-col justify-between space-y-3"
                      >
                        <div className="space-y-1.5">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-bold text-slate-950">{site.name}</span>
                            <ArrowUpRight className="w-3.5 h-3.5 text-slate-400 shrink-0" aria-hidden="true" />
                          </div>
                          <p className="text-[11px] text-slate-600 leading-relaxed">
                            {lang === 'ro' ? site.descriptionRo : site.description}
                          </p>
                        </div>
                        <span className="text-[10px] font-semibold uppercase tracking-wider text-emerald-700">
                          {copy.ecosystem.activeLabel}
                        </span>
                      </a>
                    ))}
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      </section>

      {/* 7. Concise Public Privacy Summary */}
      <section className="py-14 bg-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-6">
            <div className="space-y-2 max-w-2xl">
              <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-700">
                <Lock className="w-3.5 h-3.5 text-slate-900" aria-hidden="true" />
                <span>{copy.privacySummary.eyebrow}</span>
              </div>
              <h2 className="font-serif text-xl font-bold text-slate-950">
                {copy.privacySummary.heading}
              </h2>
              <p className="text-xs text-slate-600 leading-relaxed">
                {copy.privacySummary.body}
              </p>
            </div>
            <Link
              href="/privacy-policy"
              className="px-5 py-3 bg-white border border-slate-300 hover:border-slate-900 text-slate-900 text-xs font-semibold uppercase tracking-wider rounded-xl whitespace-nowrap transition text-center"
            >
              {copy.privacySummary.linkLabel}
            </Link>
          </div>
        </div>
      </section>

      {/* 8. Direct Contact & Next Steps */}
      <section className="bg-slate-950 text-white py-20 border-t border-slate-800">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
            <div className="lg:col-span-7 space-y-4">
              <span className="text-xs font-semibold uppercase tracking-widest text-slate-400">
                {copy.ctaSection.eyebrow}
              </span>
              <h2 className="font-serif text-3xl sm:text-4xl font-bold text-white">
                {copy.ctaSection.heading}
              </h2>
              <p className="text-sm text-slate-300 leading-relaxed font-light">
                {copy.ctaSection.body}
              </p>
              <div className="pt-2 flex flex-wrap gap-5 text-xs font-mono text-slate-300">
                <a href={SITE_CONFIG.contact.primaryPhone.tel} className="inline-flex items-center gap-1.5 hover:text-white transition">
                  <Phone className="w-4 h-4 text-slate-400" aria-hidden="true" />
                  <span>{SITE_CONFIG.contact.primaryPhone.display}</span>
                </a>
                <a
                  href={SITE_CONFIG.contact.whatsapp.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 text-emerald-400 hover:text-emerald-300 transition"
                >
                  <MessageSquare className="w-4 h-4" aria-hidden="true" />
                  <span>WhatsApp</span>
                </a>
              </div>
            </div>

            <div className="lg:col-span-5 flex flex-col sm:flex-row lg:flex-col gap-3 justify-end">
              <Link
                href="/contact"
                className="px-8 py-4 bg-white text-slate-950 font-bold text-xs uppercase tracking-widest rounded-xl hover:bg-slate-100 transition-colors text-center shadow-lg"
              >
                {copy.ctaSection.primary}
              </Link>
              <Link
                href="/contact?intent=evaluation"
                className="px-8 py-4 bg-slate-900 border border-slate-700 text-white font-bold text-xs uppercase tracking-widest rounded-xl hover:bg-slate-800 transition-colors text-center"
              >
                {copy.ctaSection.secondary}
              </Link>
            </div>
          </div>
        </div>
      </section>
    </PublicLayout>
  )
}
