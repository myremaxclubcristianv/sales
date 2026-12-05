'use client'

import React, { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { SITE_CONFIG } from '@/lib/config/site'
import { PUBLIC_COPY, type PublicLang } from '@/lib/i18n/public-copy'
import { Phone, MessageSquare, ArrowUpRight, Shield, Settings, Globe } from 'lucide-react'
import { CookieConsentBanner } from '@/components/legal/CookieConsentBanner'
import { FloatingContact } from '@/components/layout/public/FloatingContact'

interface PublicLayoutProps {
  children: React.ReactNode
  lang?: PublicLang
}

export function PublicLayout({ children, lang = 'ro' }: PublicLayoutProps) {
  const pathname = usePathname()
  const router = useRouter()
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  const [scrollControlsVisible, setScrollControlsVisible] = useState(true)
  const lastScrollYRef = useRef(0)
  const copy = PUBLIC_COPY[lang]

  useEffect(() => {
    if (typeof window === 'undefined') return
    const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    if (reducedMotion) return

    lastScrollYRef.current = window.scrollY

    const handleScroll = () => {
      const currentY = window.scrollY
      const delta = currentY - lastScrollYRef.current

      if (currentY < 72) {
        setScrollControlsVisible(true)
      } else if (delta > 8) {
        setScrollControlsVisible(false)
      } else if (delta < -6) {
        setScrollControlsVisible(true)
      }

      lastScrollYRef.current = currentY
    }

    window.addEventListener('scroll', handleScroll, { passive: true })
    return () => window.removeEventListener('scroll', handleScroll)
  }, [])

  const navLinks = [
    { name: copy.nav.properties, href: '/properties' },
    { name: copy.nav.requests, href: '/requests' },
    { name: copy.nav.about, href: '/about' },
    { name: copy.nav.contact, href: '/contact' },
  ]

  const switchLanguage = (nextLang: PublicLang) => {
    if (nextLang === lang) return
    document.cookie = `cv_public_lang=${nextLang}; path=/; max-age=31536000; SameSite=Lax`
    router.refresh()
  }

  const openCookiePreferences = () => {
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('open-cookie-settings'))
    }
  }

  return (
    <div className="min-h-screen bg-white text-slate-900 flex flex-col font-sans selection:bg-slate-900 selection:text-white">
      <CookieConsentBanner lang={lang} />
      <FloatingContact lang={lang} visible={scrollControlsVisible || mobileMenuOpen} />

      {/* Public Header */}
      <header
        onFocusCapture={() => setScrollControlsVisible(true)}
        className={`sticky top-0 z-40 bg-white/95 backdrop-blur-md border-b border-slate-200/70 transition-transform duration-300 motion-reduce:transition-none ${
          scrollControlsVisible || mobileMenuOpen ? 'translate-y-0' : '-translate-y-full'
        }`}
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between h-20">
            {/* Brand Identity */}
            <Link href="/" className="flex items-center gap-3 group">
              <div className="w-10 h-10 bg-slate-950 text-white rounded-xl flex items-center justify-center font-serif text-xl font-bold tracking-tight group-hover:bg-slate-800 transition">
                CV
              </div>
              <div>
                <span className="font-serif text-lg tracking-wide text-slate-950 font-bold block">
                  {SITE_CONFIG.name.toUpperCase()}
                </span>
                <span className="text-[10px] text-slate-500 uppercase tracking-widest block -mt-1 font-medium">
                  PRIVATE ADVISORY
                </span>
              </div>
            </Link>

            {/* Desktop Navigation */}
            <nav aria-label="Primary Navigation" className="hidden md:flex items-center gap-8">
              {navLinks.map((link) => {
                const isActive = pathname === link.href || (link.href !== '/' && pathname.startsWith(`${link.href}/`))
                return (
                  <Link
                    key={link.href}
                    href={link.href}
                    className={`text-sm font-medium transition-colors ${
                      isActive ? 'text-slate-950 font-semibold border-b-2 border-slate-950 pb-1' : 'text-slate-600 hover:text-slate-950'
                    }`}
                  >
                    {link.name}
                  </Link>
                )
              })}
            </nav>

            {/* Desktop Action CTA & Language Toggle */}
            <div className="hidden md:flex items-center gap-3">
              <div
                className="inline-flex items-center rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-[11px] font-semibold"
                role="group"
                aria-label="Language selector"
              >
                <Globe className="w-3.5 h-3.5 text-slate-400 mx-1.5" aria-hidden="true" />
                <button
                  type="button"
                  onClick={() => switchLanguage('ro')}
                  className={`px-2 py-1 rounded-md transition cursor-pointer ${
                    lang === 'ro' ? 'bg-slate-950 text-white' : 'text-slate-600 hover:text-slate-950'
                  }`}
                >
                  RO
                </button>
                <button
                  type="button"
                  onClick={() => switchLanguage('en')}
                  className={`px-2 py-1 rounded-md transition cursor-pointer ${
                    lang === 'en' ? 'bg-slate-950 text-white' : 'text-slate-600 hover:text-slate-950'
                  }`}
                >
                  EN
                </button>
              </div>

              <a
                href={SITE_CONFIG.contact.whatsapp.url}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={copy.nav.whatsapp}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-emerald-800 bg-emerald-50 hover:bg-emerald-100 rounded-lg transition"
              >
                <MessageSquare className="w-3.5 h-3.5 text-emerald-600" aria-hidden="true" />
                <span>{copy.nav.whatsapp}</span>
              </a>

              <Link
                href="/contact"
                className="px-5 py-2.5 bg-slate-950 text-white text-xs font-semibold uppercase tracking-wider rounded-lg hover:bg-slate-800 transition-colors shadow-xs"
              >
                {copy.nav.cta}
              </Link>
            </div>

            {/* Mobile Controls */}
            <div className="md:hidden flex items-center gap-2">
              <button
                type="button"
                onClick={() => switchLanguage(lang === 'ro' ? 'en' : 'ro')}
                className="px-2.5 py-1.5 text-[11px] font-bold border border-slate-200 rounded-lg text-slate-700 bg-slate-50"
                aria-label="Switch language"
              >
                {lang === 'ro' ? 'EN' : 'RO'}
              </button>
              <a
                href={SITE_CONFIG.contact.whatsapp.url}
                target="_blank"
                rel="noopener noreferrer"
                className="p-2 text-emerald-700 bg-emerald-50 rounded-lg text-xs font-semibold inline-flex items-center gap-1"
                aria-label="WhatsApp"
              >
                <MessageSquare className="w-4 h-4" aria-hidden="true" />
              </a>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
                className="p-2 text-slate-700 hover:text-slate-950 rounded-lg"
                aria-label="Toggle Navigation Menu"
                aria-expanded={mobileMenuOpen}
              >
                {mobileMenuOpen ? (
                  <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                  </svg>
                ) : (
                  <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" />
                  </svg>
                )}
              </button>
            </div>
          </div>
        </div>

        {/* Mobile Navigation Dropdown */}
        {mobileMenuOpen && (
          <div className="md:hidden border-b border-slate-200 bg-white px-4 pt-2 pb-6 space-y-3">
            {navLinks.map((link) => (
              <Link
                key={link.href}
                href={link.href}
                onClick={() => setMobileMenuOpen(false)}
                className="block py-2 text-base font-medium text-slate-800 hover:text-slate-950"
              >
                {link.name}
              </Link>
            ))}
            <div className="pt-4 border-t border-slate-100 flex flex-col gap-2">
              <a
                href={SITE_CONFIG.contact.primaryPhone.tel}
                className="block text-center w-full py-2.5 bg-slate-100 text-slate-900 text-xs font-semibold rounded-lg font-mono"
              >
                {SITE_CONFIG.contact.primaryPhone.display}
              </a>
              <Link
                href="/contact"
                onClick={() => setMobileMenuOpen(false)}
                className="block text-center w-full py-3 bg-slate-950 text-white text-sm font-semibold rounded-lg"
              >
                {copy.nav.cta}
              </Link>
            </div>
          </div>
        )}
      </header>

      {/* Main Content */}
      <main className="flex-1">{children}</main>

      {/* Footer */}
      <footer className="bg-slate-950 text-slate-300 border-t border-slate-800 mt-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16">
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-12 gap-10">
            {/* Column 1: Brand & Profile */}
            <div className="md:col-span-4 space-y-4">
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 bg-white text-slate-950 rounded flex items-center justify-center font-serif font-bold text-lg">
                  CV
                </div>
                <span className="font-serif text-lg tracking-wider text-white font-semibold">
                  {SITE_CONFIG.name.toUpperCase()}
                </span>
              </div>
              <p className="text-xs text-slate-400 leading-relaxed font-medium">
                Private Advisory · {SITE_CONFIG.positioning.pillars.join(' · ')}
              </p>
              <p className="text-xs text-slate-400 leading-relaxed">
                {lang === 'ro'
                  ? 'Consultanță imobiliară dedicată, reprezentare confidențială, intermediere în asigurări și consultanță de finanțare.'
                  : 'Dedicated real estate advisory, confidential representation, insurance intermediation, and financing advisory.'}
              </p>
              <div className="pt-2 text-xs space-y-2 text-slate-400">
                <div className="flex items-center gap-2">
                  <Phone className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
                  <a href={SITE_CONFIG.contact.primaryPhone.tel} className="hover:text-white transition font-mono">
                    {SITE_CONFIG.contact.primaryPhone.display}
                  </a>
                  <span className="text-[10px] text-slate-400">
                    ({lang === 'ro' ? 'Apel RO' : 'Call RO'})
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <MessageSquare className="w-3.5 h-3.5 text-emerald-400" aria-hidden="true" />
                  <a href={SITE_CONFIG.contact.whatsapp.url} target="_blank" rel="noopener noreferrer" className="hover:text-white transition font-mono">
                    {SITE_CONFIG.contact.whatsapp.display}
                  </a>
                  <span className="text-[10px] text-emerald-400">
                    ({lang === 'ro' ? 'Exclusiv WhatsApp' : 'WhatsApp only'})
                  </span>
                </div>
                <div className="pt-1">
                  <Link href="/contact" className="inline-flex items-center gap-1.5 text-white hover:text-slate-200 font-semibold underline underline-offset-4">
                    <span>{copy.footer.contactFormCta}</span>
                    <ArrowUpRight className="w-3 h-3" aria-hidden="true" />
                  </Link>
                </div>
              </div>
            </div>

            {/* Column 2: Directory Links */}
            <div className="md:col-span-2">
              <h2 className="text-xs font-semibold tracking-wider text-white uppercase mb-4">
                {copy.footer.directory}
              </h2>
              <ul className="space-y-2 text-xs text-slate-400">
                <li>
                  <Link href="/properties" className="hover:text-white transition-colors">
                    {copy.nav.properties}
                  </Link>
                </li>
                <li>
                  <Link href="/requests" className="hover:text-white transition-colors">
                    {copy.nav.requests}
                  </Link>
                </li>
                <li>
                  <Link href="/about" className="hover:text-white transition-colors">
                    {copy.nav.about}
                  </Link>
                </li>
                <li>
                  <Link href="/contact" className="hover:text-white transition-colors">
                    {copy.nav.contact}
                  </Link>
                </li>
              </ul>
            </div>

            {/* Column 3: Legal & Compliance */}
            <div className="md:col-span-3">
              <h2 className="text-xs font-semibold tracking-wider text-white uppercase mb-4 flex items-center gap-1.5">
                <Shield className="w-3.5 h-3.5 text-slate-300" aria-hidden="true" />
                <span>{copy.footer.legal}</span>
              </h2>
              <ul className="space-y-2 text-xs text-slate-400">
                <li>
                  <Link href="/legal" className="text-slate-200 hover:text-white transition-colors font-medium">
                    Centru Legal &amp; Documente
                  </Link>
                </li>
                <li>
                  <Link href="/privacy-policy" className="hover:text-white transition-colors">
                    Politica de Confidențialitate
                  </Link>
                </li>
                <li>
                  <Link href="/cookie-policy" className="hover:text-white transition-colors">
                    Politica Cookie
                  </Link>
                </li>
                <li>
                  <Link href="/terms" className="hover:text-white transition-colors">
                    Termeni și Condiții
                  </Link>
                </li>
                <li>
                  <Link href="/gdpr" className="hover:text-white transition-colors">
                    Drepturi Persoane Vizate (GDPR)
                  </Link>
                </li>
                <li>
                  <Link href="/data-protection" className="hover:text-white transition-colors">
                    Notă Prelucrare Date
                  </Link>
                </li>
                <li>
                  <Link href="/marketing-consent" className="hover:text-white transition-colors">
                    Consimțământ Marketing
                  </Link>
                </li>
                <li>
                  <Link href="/imprint" className="hover:text-white transition-colors">
                    Date Identificare (Imprint)
                  </Link>
                </li>
                <li>
                  <Link href="/accessibility" className="hover:text-white transition-colors">
                    Declarație Accesibilitate
                  </Link>
                </li>
                <li>
                  <Link href="/complaints" className="hover:text-white transition-colors">
                    Reclamații &amp; ANSPDCP
                  </Link>
                </li>
                <li className="pt-1">
                  <button
                    type="button"
                    onClick={openCookiePreferences}
                    className="inline-flex items-center gap-1.5 text-xs text-slate-200 hover:text-white font-medium transition cursor-pointer"
                  >
                    <Settings className="w-3 h-3" aria-hidden="true" />
                    <span>{lang === 'ro' ? 'Preferințe Cookie-uri' : 'Cookie Preferences'}</span>
                  </button>
                </li>
              </ul>
            </div>

            {/* Column 4: Ecosystem & Channels */}
            <div className="md:col-span-3 space-y-5">
              <div>
                <h2 className="text-xs font-semibold tracking-wider text-white uppercase mb-3">
                  {copy.footer.social}
                </h2>
                <div className="flex flex-wrap gap-2">
                  {SITE_CONFIG.socials.map((social) => (
                    <a
                      key={social.name}
                      href={social.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label={`Visit Cristian Văduva on ${social.name}`}
                      className="px-2.5 py-1 bg-slate-900 hover:bg-slate-800 text-slate-300 hover:text-white rounded-md text-[11px] font-medium border border-slate-800 transition inline-flex items-center gap-1"
                    >
                      <span>{social.name}</span>
                      <ArrowUpRight className="w-2.5 h-2.5 text-slate-400" aria-hidden="true" />
                    </a>
                  ))}
                </div>
              </div>

              <div>
                <h2 className="text-xs font-semibold tracking-wider text-white uppercase mb-2">
                  {copy.footer.ecosystem}
                </h2>
                <div className="grid grid-cols-1 gap-1 text-xs text-slate-400">
                  {SITE_CONFIG.websites.map((site) => (
                    <a
                      key={site.url}
                      href={site.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="hover:text-white transition truncate inline-flex items-center gap-1"
                    >
                      <ArrowUpRight className="w-3 h-3 shrink-0 text-slate-500" aria-hidden="true" />
                      <span>{site.name}</span>
                    </a>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* Bottom Row */}
          <div className="mt-12 pt-8 border-t border-slate-900 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-400">
            <p>© {new Date().getFullYear()} {SITE_CONFIG.name}. {copy.footer.rights}</p>
            <div className="flex items-center gap-4 text-xs text-slate-400">
              <Link href="/privacy-policy" className="hover:text-white transition">Confidențialitate</Link>
              <span>•</span>
              <Link href="/terms" className="hover:text-white transition">Termeni</Link>
              <span>•</span>
              <Link href="/cookie-policy" className="hover:text-white transition">Cookie-uri</Link>
            </div>
            <p className="font-mono text-[11px] text-slate-400">
              {SITE_CONFIG.positioning.markets.join(' · ')}
            </p>
          </div>
        </div>
      </footer>
    </div>
  )
}
