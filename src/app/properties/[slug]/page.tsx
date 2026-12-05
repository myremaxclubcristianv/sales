import React from 'react'
import { notFound } from 'next/navigation'
import Link from 'next/link'
import type { Metadata } from 'next'
import { PublicLayout } from '@/components/layout/public/PublicLayout'
import { getPublicPropertyBySlug } from '@/lib/db/properties'
import { getMediaUrl } from '@/lib/utils/media'
import { PropertyInquiryForm } from '@/components/PropertyInquiryForm'
import { getServerPublicLang } from '@/lib/i18n/server-lang'
import {
  isQualifiedPublicListing,
  getPublicPropertyTypeLabel,
  getPortfolioAttributionLabel,
} from '@/lib/utils/public-catalog'
import { MapPin, ShieldCheck, ArrowUpRight } from 'lucide-react'
import type { Database } from '@/types'

type PublicPropertyDetail = {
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
  params: Promise<{ slug: string }>
}

export async function generateMetadata(props: PageProps): Promise<Metadata> {
  const params = await props.params
  const data = await getPublicPropertyBySlug(params.slug)
  if (!data) {
    return { title: 'Proprietate Indisponibilă | Cristian Văduva' }
  }

  const prop = data as unknown as PublicPropertyDetail
  const displayPrice = prop.public_price_visibility && prop.price
    ? `${prop.price.toLocaleString()} ${prop.currency}`
    : 'Preț la Cerere'

  const primaryMedia = prop.media?.find((m) => m.is_primary) || prop.media?.[0]
  const ogImageUrl = primaryMedia ? getMediaUrl(primaryMedia.file_path) : undefined
  const qualified = isQualifiedPublicListing(prop)

  return {
    title: `${prop.title} | ${prop.area} | Cristian Văduva`,
    description: prop.description
      ? prop.description.slice(0, 160)
      : `${prop.type} în ${prop.area}, ${prop.location}. ${displayPrice}.`,
    robots: qualified ? undefined : { index: false, follow: true },
    alternates: {
      canonical: `https://sales.cristianvaduva.com/properties/${prop.slug}`,
    },
    openGraph: {
      title: `${prop.title} | Cristian Văduva`,
      description: prop.description ? prop.description.slice(0, 160) : undefined,
      url: `https://sales.cristianvaduva.com/properties/${prop.slug}`,
      type: 'website',
      images: ogImageUrl ? [{ url: ogImageUrl }] : undefined,
    },
  }
}

export default async function PropertyDetailPage(props: PageProps) {
  const params = await props.params
  const lang = await getServerPublicLang()
  const data = await getPublicPropertyBySlug(params.slug)

  if (!data) {
    notFound()
  }

  const prop = data as unknown as PublicPropertyDetail
  const attribution = getPortfolioAttributionLabel(prop.portfolio_type, lang)
  const displayPrice = prop.public_price_visibility && prop.price
    ? `${prop.price.toLocaleString()} ${prop.currency}`
    : lang === 'ro' ? 'Preț la Cerere' : 'Price Upon Request'

  const mediaList = prop.media || []
  const primaryMedia = mediaList.find((m) => m.is_primary) || mediaList[0]
  const galleryMedia = mediaList.filter((m) => m.id !== primaryMedia?.id)

  return (
    <PublicLayout lang={lang}>
      {/* Breadcrumb Header */}
      <div className="bg-slate-50 border-b border-slate-200/80 py-4">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex items-center justify-between text-xs text-slate-500">
          <div className="flex items-center gap-2">
            <Link href="/" className="hover:text-slate-900 transition-colors">{lang === 'ro' ? 'Acasă' : 'Home'}</Link>
            <span>/</span>
            <Link href="/properties" className="hover:text-slate-900 transition-colors">{lang === 'ro' ? 'Proprietăți' : 'Properties'}</Link>
            <span>/</span>
            <span className="text-slate-900 font-semibold truncate max-w-xs">{prop.title}</span>
          </div>

          <Link href="/properties" className="text-blue-600 hover:underline">
            {lang === 'ro' ? '← Toate proprietățile' : '← All Listings'}
          </Link>
        </div>
      </div>

      <article className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
        {/* Title & Key Spec Header */}
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 pb-8 border-b border-slate-200">
          <div className="max-w-3xl">
            <div className="flex items-center gap-2 mb-2">
              <span className="text-xs font-semibold uppercase tracking-widest text-slate-500">
                {getPublicPropertyTypeLabel(prop.type, lang)} · {prop.area}
              </span>
              <span className="px-2.5 py-0.5 text-[11px] font-semibold bg-slate-900 text-white rounded-md uppercase tracking-wider">
                {attribution.badge}
              </span>
            </div>
            <h1 className="font-serif text-3xl sm:text-5xl font-bold tracking-tight text-slate-950 mt-1">
              {prop.title}
            </h1>
            <p className="text-sm sm:text-base text-slate-600 mt-2 inline-flex items-center gap-1.5">
              <MapPin className="w-4 h-4 text-slate-400" aria-hidden="true" />
              <span>{prop.public_location_visibility ? `${prop.location}, ${prop.area}` : prop.area}</span>
            </p>
          </div>

          <div className="lg:text-right">
            <span className="text-xs font-medium text-slate-500 block uppercase tracking-wider">
              {lang === 'ro' ? 'Valoare de Achiziție' : 'Acquisition Value'}
            </span>
            <p className="font-serif text-3xl sm:text-4xl font-bold text-slate-950 mt-0.5">
              {displayPrice}
            </p>
          </div>
        </div>

        {/* Hero Gallery Grid */}
        <div className="mt-8 grid grid-cols-1 md:grid-cols-3 gap-4 rounded-2xl overflow-hidden bg-slate-950">
          <div className="md:col-span-2 h-96 sm:h-[480px] relative overflow-hidden bg-slate-900 flex items-center justify-center text-slate-400">
            {primaryMedia ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={getMediaUrl(primaryMedia.file_path)}
                alt={prop.title}
                className="w-full h-full object-cover"
              />
            ) : (
              <div className="text-center p-6">
                <span className="text-5xl block mb-2">🏛️</span>
                <span className="text-sm font-medium">Exclusive Private Listing</span>
              </div>
            )}
          </div>

          <div className="hidden md:flex flex-col gap-4 h-[480px]">
            {galleryMedia.slice(0, 2).map((media) => (
              <div key={media.id} className="flex-1 relative overflow-hidden bg-slate-900">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={getMediaUrl(media.file_path)}
                  alt={media.file_name}
                  className="w-full h-full object-cover"
                />
              </div>
            ))}
            {galleryMedia.length < 2 && (
              <div className="flex-1 bg-slate-900 flex items-center justify-center text-slate-400 text-xs font-mono">
                Cristian Văduva Private Advisory
              </div>
            )}
          </div>
        </div>

        {/* Main Content & Inquiry Sidebar */}
        <div className="mt-12 grid grid-cols-1 lg:grid-cols-3 gap-12">
          {/* Left 2 Cols: Details & Description */}
          <div className="lg:col-span-2 space-y-10">
            {/* Architectural Specifications Grid */}
            <div className="bg-slate-50 rounded-2xl p-6 sm:p-8 border border-slate-200/80">
              <h2 className="font-serif text-xl font-bold text-slate-950 mb-6">
                {lang === 'ro' ? 'Specificații Proprietate' : 'Property Specifications'}
              </h2>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-6 text-sm">
                <div>
                  <span className="text-xs text-slate-500 block">{lang === 'ro' ? 'Tip Proprietate' : 'Property Type'}</span>
                  <span className="font-semibold text-slate-900 mt-0.5 block">{getPublicPropertyTypeLabel(prop.type, lang)}</span>
                </div>
                <div>
                  <span className="text-xs text-slate-500 block">{lang === 'ro' ? 'Suprafață Construită' : 'Built Surface'}</span>
                  <span className="font-semibold text-slate-900 mt-0.5 block">
                    {prop.built_area ? `${prop.built_area} m²` : (lang === 'ro' ? 'La cerere' : 'Upon Request')}
                  </span>
                </div>
                <div>
                  <span className="text-xs text-slate-500 block">{lang === 'ro' ? 'Camere' : 'Bedrooms'}</span>
                  <span className="font-semibold text-slate-900 mt-0.5 block">
                    {prop.bedrooms || (lang === 'ro' ? 'Configurație personalizată' : 'Custom layout')}
                  </span>
                </div>
                <div>
                  <span className="text-xs text-slate-500 block">{lang === 'ro' ? 'Băi' : 'Bathrooms'}</span>
                  <span className="font-semibold text-slate-900 mt-0.5 block">
                    {prop.bathrooms || 'N/A'}
                  </span>
                </div>
                <div>
                  <span className="text-xs text-slate-500 block">{lang === 'ro' ? 'Zonă' : 'Location Zone'}</span>
                  <span className="font-semibold text-slate-900 mt-0.5 block">{prop.area}</span>
                </div>
                <div>
                  <span className="text-xs text-slate-500 block">{lang === 'ro' ? 'Suprafață Teren' : 'Land Surface'}</span>
                  <span className="font-semibold text-slate-900 mt-0.5 block">
                    {prop.land_area ? `${prop.land_area} m²` : 'N/A'}
                  </span>
                </div>
                <div>
                  <span className="text-xs text-slate-500 block">Availability</span>
                  <span className="font-semibold text-slate-900 capitalize mt-0.5 block">
                    {prop.availability || 'Immediate'}
                  </span>
                </div>
                <div>
                  <span className="text-xs text-slate-500 block">Representation</span>
                  <span className="font-semibold text-slate-900 mt-0.5 block">
                    {prop.portfolio_type === 'PERSONAL' ? 'Direct Representation' : 'Chestertons / TET Partner'}
                  </span>
                </div>
              </div>
            </div>

            {/* Editorial Overview */}
            <div className="space-y-4">
              <h2 className="font-serif text-2xl font-bold text-slate-950">
                Architectural &amp; Living Experience
              </h2>
              <div className="prose prose-slate max-w-none text-slate-700 text-base leading-relaxed whitespace-pre-wrap">
                {prop.description || 'Detailed private brochure available upon request through our advisory desk.'}
              </div>
            </div>

            {/* Private Advisory Guarantee */}
            <div className="p-6 rounded-2xl border border-slate-200 bg-white shadow-xs flex items-start gap-4">
              <div className="w-10 h-10 bg-slate-950 text-white rounded-xl flex items-center justify-center shrink-0">
                <ShieldCheck className="w-5 h-5" aria-hidden="true" />
              </div>
              <div>
                <h3 className="font-bold text-sm text-slate-950">
                  {lang === 'ro' ? 'Consultanță & Transparență' : 'Discreet Private Advisory'}
                </h3>
                <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                  {attribution.disclaimer}
                </p>
              </div>
            </div>
          </div>

          {/* Right Col: Inquiry Form & Partner Link */}
          <div className="lg:col-span-1 space-y-6">
            <div className="sticky top-28 space-y-6">
              {prop.portfolio_type === 'CHESTERTONS' && prop.source_url && (
                <div className="p-5 rounded-2xl border border-slate-200 bg-slate-50 shadow-2xs">
                  <div className="text-xs font-bold text-slate-900 uppercase tracking-wider mb-2">
                    {attribution.badge}
                  </div>
                  <p className="text-xs text-slate-600 leading-relaxed mb-4">
                    {attribution.disclaimer}
                  </p>
                  <a
                    href={prop.source_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 bg-slate-900 text-white rounded-xl text-xs font-semibold uppercase tracking-wider hover:bg-slate-800 transition-colors shadow-xs"
                  >
                    <span>{lang === 'ro' ? 'Vezi Listarea Originală' : 'View Original Listing'}</span>
                    <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
                  </a>
                </div>
              )}

              <PropertyInquiryForm propertyId={prop.id} propertyTitle={prop.title} />
            </div>
          </div>
        </div>
      </article>
    </PublicLayout>
  )
}
