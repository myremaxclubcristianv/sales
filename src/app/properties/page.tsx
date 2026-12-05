import React from 'react'
import Link from 'next/link'
import type { Metadata } from 'next'
import { PublicLayout } from '@/components/layout/public/PublicLayout'
import { getPublicProperties, type PropertyFilterParams } from '@/lib/db/properties'
import { getMediaUrl } from '@/lib/utils/media'
import { getServerPublicLang } from '@/lib/i18n/server-lang'
import {
  isQualifiedPublicListing,
  getPublicPropertyTypeLabel,
  getPortfolioAttributionLabel,
} from '@/lib/utils/public-catalog'
import { Building2 } from 'lucide-react'
import type { Database } from '@/types'

export const metadata: Metadata = {
  title: 'Proprietăți & Portofoliu | Cristian Văduva',
  description:
    'Selecție verificată de proprietăți rezidențiale și comerciale, cu reprezentare directă și listări partenere.',
  alternates: {
    canonical: '/properties',
  },
}

type PublicPropertyItem = {
  id: string
  title: string
  slug: string
  type: string
  location: string
  area: string
  neighborhood: string | null
  bedrooms: number | null
  bathrooms: number | null
  rooms: number | null
  built_area: number | null
  land_area: number | null
  price: number | null
  currency: 'EUR' | 'USD' | 'RON'
  property_status: string
  availability: string | null
  description: string | null
  features: Record<string, unknown> | null
  public_price_visibility: boolean
  public_location_visibility: boolean
  portfolio_type: 'PERSONAL' | 'CHESTERTONS'
  source_url: string | null
  created_at: string
  media: Database['public']['Tables']['property_media']['Row'][] | null
}

export const dynamic = 'force-dynamic'

interface PageProps {
  searchParams: Promise<{
    type?: string
    location?: string
    minPrice?: string
    maxPrice?: string
    bedrooms?: string
    portfolio?: string
  }>
}

export default async function PublicPropertiesPage(props: PageProps) {
  const searchParams = await props.searchParams
  const lang = await getServerPublicLang()
  const type = searchParams?.type || ''
  const location = searchParams?.location || ''
  const minPrice = searchParams?.minPrice ? parseFloat(searchParams.minPrice) : undefined
  const maxPrice = searchParams?.maxPrice ? parseFloat(searchParams.maxPrice) : undefined
  const bedrooms = searchParams?.bedrooms ? parseInt(searchParams.bedrooms, 10) : undefined
  const portfolio = searchParams?.portfolio === 'PERSONAL' || searchParams?.portfolio === 'CHESTERTONS'
    ? (searchParams.portfolio as 'PERSONAL' | 'CHESTERTONS')
    : undefined

  const filterParams: PropertyFilterParams = {
    type: type || undefined,
    location: location || undefined,
    minPrice,
    maxPrice,
    bedrooms,
    portfolio,
  }

  let properties: PublicPropertyItem[] = []
  try {
    const data = await getPublicProperties(filterParams)
    const raw = (data as unknown as PublicPropertyItem[]) || []
    properties = raw.filter((item) => isQualifiedPublicListing(item))
  } catch (err) {
    console.error('Error loading public properties:', err)
  }

  return (
    <PublicLayout lang={lang}>
      <div className="bg-slate-50 border-b border-slate-200/80 py-12 sm:py-16">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="max-w-3xl">
            <span className="text-xs font-semibold uppercase tracking-widest text-slate-500">
              {lang === 'ro' ? 'Portofoliu Selectat' : 'Curated Portfolio'}
            </span>
            <h1 className="font-serif text-3xl sm:text-5xl font-bold tracking-tight text-slate-950 mt-2">
              {lang === 'ro' ? 'Proprietăți & Oportunități Verificate' : 'Verified Properties & Opportunities'}
            </h1>
            <p className="text-sm sm:text-base text-slate-600 mt-3 leading-relaxed">
              {lang === 'ro'
                ? 'Selecție de proprietăți rezidențiale și comerciale din portofoliul direct și rețeaua parteneră Chestertons / Top Estate Team.'
                : 'Selected residential and commercial properties from our direct portfolio and Chestertons / Top Estate Team partner network.'}
            </p>
          </div>

          {/* Portfolio Category Segment Tabs */}
          <div className="mt-8 flex flex-wrap gap-2.5">
            <Link
              href="/properties"
              className={`px-4 py-2 rounded-xl text-xs font-semibold transition-all ${
                !portfolio
                  ? 'bg-slate-950 text-white shadow-xs'
                  : 'bg-white text-slate-700 hover:bg-slate-100 border border-slate-200/80'
              }`}
            >
              {lang === 'ro' ? 'Toate Colecțiile' : 'All Collections'}
            </Link>
            <Link
              href="/properties?portfolio=PERSONAL"
              className={`px-4 py-2 rounded-xl text-xs font-semibold transition-all ${
                portfolio === 'PERSONAL'
                  ? 'bg-slate-950 text-white shadow-xs'
                  : 'bg-white text-slate-700 hover:bg-slate-100 border border-slate-200/80'
              }`}
            >
              {lang === 'ro' ? 'Reprezentare Directă' : 'Direct Representation'}
            </Link>
            <Link
              href="/properties?portfolio=CHESTERTONS"
              className={`px-4 py-2 rounded-xl text-xs font-semibold transition-all ${
                portfolio === 'CHESTERTONS'
                  ? 'bg-slate-900 text-white shadow-xs'
                  : 'bg-white text-slate-700 hover:bg-slate-100 border border-slate-200/80'
              }`}
            >
              {lang === 'ro' ? 'Portofoliu Partener (Chestertons)' : 'Partner Portfolio (Chestertons)'}
            </Link>
          </div>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
        {/* Search & Filter Matrix */}
        <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-xs mb-10">
          <form method="GET" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
            {portfolio && <input type="hidden" name="portfolio" value={portfolio} />}
            <input
              type="text"
              name="location"
              aria-label={lang === 'ro' ? 'Localitate sau cartier' : 'Location or neighborhood'}
              placeholder={lang === 'ro' ? 'Localitate sau cartier...' : 'Location or neighborhood...'}
              defaultValue={location}
              className="px-3.5 py-2.5 text-sm border border-slate-200 rounded-lg focus:outline-hidden focus:ring-2 focus:ring-slate-900"
            />

            <select
              name="type"
              aria-label={lang === 'ro' ? 'Tip proprietate' : 'Property type'}
              defaultValue={type}
              className="px-3.5 py-2.5 text-sm border border-slate-200 rounded-lg focus:outline-hidden focus:ring-2 focus:ring-slate-900 bg-white"
            >
              <option value="">{lang === 'ro' ? 'Toate tipurile' : 'All Property Types'}</option>
              <option value="apartment">{lang === 'ro' ? 'Apartament' : 'Apartment'}</option>
              <option value="house">{lang === 'ro' ? 'Casă' : 'House'}</option>
              <option value="villa">{lang === 'ro' ? 'Vilă' : 'Villa'}</option>
              <option value="land">{lang === 'ro' ? 'Teren' : 'Land'}</option>
              <option value="commercial">{lang === 'ro' ? 'Comercial' : 'Commercial'}</option>
              <option value="office">{lang === 'ro' ? 'Birouri' : 'Office'}</option>
            </select>

            <select
              name="bedrooms"
              aria-label={lang === 'ro' ? 'Număr de camere' : 'Bedrooms'}
              defaultValue={bedrooms?.toString() || ''}
              className="px-3.5 py-2.5 text-sm border border-slate-200 rounded-lg focus:outline-hidden focus:ring-2 focus:ring-slate-900 bg-white"
            >
              <option value="">{lang === 'ro' ? 'Orice număr de camere' : 'Any Bedrooms'}</option>
              <option value="1">{lang === 'ro' ? '1+ Camere' : '1+ Bedrooms'}</option>
              <option value="2">{lang === 'ro' ? '2+ Camere' : '2+ Bedrooms'}</option>
              <option value="3">{lang === 'ro' ? '3+ Camere' : '3+ Bedrooms'}</option>
              <option value="4">{lang === 'ro' ? '4+ Camere' : '4+ Bedrooms'}</option>
            </select>

            <input
              type="number"
              name="maxPrice"
              aria-label={lang === 'ro' ? 'Preț maxim (€)' : 'Max Price (€)'}
              placeholder={lang === 'ro' ? 'Preț maxim (€)' : 'Max Price (€)'}
              defaultValue={maxPrice?.toString() || ''}
              className="px-3.5 py-2.5 text-sm border border-slate-200 rounded-lg focus:outline-hidden focus:ring-2 focus:ring-slate-900"
            />

            <div className="flex items-center gap-2">
              <button
                type="submit"
                className="w-full py-2.5 px-4 bg-slate-950 text-white rounded-lg text-xs font-semibold uppercase tracking-wider hover:bg-slate-800 transition-colors cursor-pointer"
              >
                {lang === 'ro' ? 'CAUTĂ' : 'SEARCH'}
              </button>
              {(type || location || minPrice || maxPrice || bedrooms || portfolio) && (
                <Link
                  href="/properties"
                  className="px-3 py-2.5 text-xs text-slate-600 hover:text-slate-950 border border-slate-200 rounded-lg transition-colors whitespace-nowrap"
                >
                  {lang === 'ro' ? 'Resetează' : 'Reset'}
                </Link>
              )}
            </div>
          </form>
        </div>

        {properties.length > 0 && (
          <div className="flex items-center justify-between mb-6">
            <p className="text-xs font-medium text-slate-500 uppercase tracking-wider">
              {lang === 'ro'
                ? `${properties.length} proprietăți verificate`
                : `Showing ${properties.length} verified listing${properties.length === 1 ? '' : 's'}`}
            </p>
          </div>
        )}

        {properties.length === 0 ? (
          <div className="text-center py-20 bg-slate-50 rounded-2xl border border-dashed border-slate-200">
            <div className="w-12 h-12 rounded-2xl bg-slate-200/70 text-slate-700 flex items-center justify-center mx-auto mb-3">
              <Building2 className="w-6 h-6" aria-hidden="true" />
            </div>
            <h2 className="font-serif text-xl font-bold text-slate-900">
              {lang === 'ro' ? 'Nicio proprietate nu corespunde filtrării' : 'No Listings Match Your Search'}
            </h2>
            <p className="text-xs text-slate-500 max-w-md mx-auto mt-1 leading-relaxed">
              {lang === 'ro'
                ? 'Multe oportunități sunt gestionate confidențial, în afara listărilor publice. Contactați-ne pentru o selecție personalizată.'
                : 'Many opportunities are handled confidentially off-market. Contact us for a tailored property shortlist.'}
            </p>
            <Link
              href="/contact"
              className="inline-block mt-6 px-6 py-2.5 bg-slate-950 text-white text-xs font-semibold uppercase tracking-wider rounded-lg hover:bg-slate-800 transition-colors"
            >
              {lang === 'ro' ? 'Solicită Selecție Personalizată' : 'Request Tailored Shortlist'}
            </Link>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
            {properties.map((prop) => {
              const primaryMedia = prop.media?.find((m) => m.is_primary) || prop.media?.[0]
              const displayPrice = prop.public_price_visibility && prop.price
                ? `${prop.price.toLocaleString()} ${prop.currency}`
                : lang === 'ro' ? 'Preț la Cerere' : 'Price Upon Request'
              const attribution = getPortfolioAttributionLabel(prop.portfolio_type, lang)

              return (
                <Link
                  key={prop.id}
                  href={`/properties/${prop.slug}`}
                  className="group bg-white rounded-2xl border border-slate-200/80 overflow-hidden hover:border-slate-300 hover:shadow-lg transition-all duration-200 flex flex-col"
                >
                  <div className="relative h-64 bg-slate-950 overflow-hidden flex items-center justify-center text-slate-500">
                    {primaryMedia && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={getMediaUrl(primaryMedia.file_path)}
                        alt={prop.title}
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                      />
                    )}
                    <div className="absolute top-3 left-3">
                      <span className="px-2.5 py-1 text-[11px] font-semibold bg-white/95 text-slate-900 rounded-md backdrop-blur-xs uppercase tracking-wider">
                        {getPublicPropertyTypeLabel(prop.type, lang)}
                      </span>
                    </div>
                  </div>

                  <div className="p-6 flex-1 flex flex-col justify-between">
                    <div>
                      <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
                        {prop.area} · {prop.public_location_visibility ? prop.location : (lang === 'ro' ? 'Zonă Confidențială' : 'Discreet Location')}
                      </p>
                      <h2 className="font-serif text-lg font-bold text-slate-950 group-hover:text-slate-700 transition-colors mt-1 line-clamp-1">
                        {prop.title}
                      </h2>
                      <p className="text-[11px] text-slate-500 mt-1">{attribution.badge}</p>

                      <div className="flex items-center gap-4 text-xs text-slate-600 mt-4 pt-4 border-t border-slate-100">
                        {prop.bedrooms && (
                          <span className="flex items-center gap-1">
                            <span className="font-bold text-slate-900">{prop.bedrooms}</span> {lang === 'ro' ? 'Camere' : 'Beds'}
                          </span>
                        )}
                        {prop.bathrooms && (
                          <span className="flex items-center gap-1">
                            <span className="font-bold text-slate-900">{prop.bathrooms}</span> {lang === 'ro' ? 'Băi' : 'Baths'}
                          </span>
                        )}
                        {prop.built_area && (
                          <span className="flex items-center gap-1">
                            <span className="font-bold text-slate-900">{prop.built_area}</span> m²
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="mt-5 pt-4 border-t border-slate-100 flex items-center justify-between">
                      <span className="font-serif text-base font-bold text-slate-950">{displayPrice}</span>
                      <span className="text-xs font-semibold text-blue-600 group-hover:translate-x-0.5 transition-transform">
                        {lang === 'ro' ? 'Detalii →' : 'Explore →'}
                      </span>
                    </div>
                  </div>
                </Link>
              )
            })}
          </div>
        )}
      </div>
    </PublicLayout>
  )
}
