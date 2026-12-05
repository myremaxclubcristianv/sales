import React from 'react'
import { describe, it, expect, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import {
  isQualifiedPublicListing,
  getPortfolioAttributionLabel,
  redactPotentialPiiText,
} from '@/lib/utils/public-catalog'
import { SITE_CONFIG } from '@/lib/config/site'
import { PUBLIC_COPY } from '@/lib/i18n/public-copy'

vi.mock('next/navigation', () => ({
  usePathname: () => '/',
  useRouter: () => ({ refresh: vi.fn(), push: vi.fn() }),
}))

vi.mock('next/link', () => ({
  default: ({ children, href }: { children: React.ReactNode; href: string }) => (
    <a href={href}>{children}</a>
  ),
}))

import { PublicLayout } from '@/components/layout/public/PublicLayout'

describe('Public Website Refinement & Security Hardening', () => {
  it('filters out generic OTHER, missing media, and incomplete listings via isQualifiedPublicListing', () => {
    expect(
      isQualifiedPublicListing({
        id: '1',
        title: 'Apartament Primăverii',
        type: 'apartment',
        location: 'București',
        area: 'Primăverii',
        property_status: 'PUBLIC',
        media: [{ id: 'm1', file_path: 'https://tet.ro/img.jpg' }],
      })
    ).toBe(true)

    expect(
      isQualifiedPublicListing({
        id: '2',
        title: 'Generic Asset',
        type: 'other',
        location: 'București',
        area: 'Nord',
        property_status: 'PUBLIC',
        media: [{ id: 'm2', file_path: 'https://tet.ro/img2.jpg' }],
      })
    ).toBe(false)

    expect(
      isQualifiedPublicListing({
        id: '3',
        title: 'Vilă Herăstrău',
        type: 'villa',
        location: 'București',
        area: 'Herăstrău',
        property_status: 'PUBLIC',
        media: [],
      })
    ).toBe(false)
  })

  it('provides factual Chestertons partner attribution and redacts accidental PII', () => {
    const partnerRo = getPortfolioAttributionLabel('CHESTERTONS', 'ro')
    expect(partnerRo.badge).toContain('Chestertons')
    expect(partnerRo.disclaimer).toContain('intermediar')

    const clean = redactPotentialPiiText('Caut apartament, contact test@example.com sau +40 722 111 222')
    expect(clean).not.toContain('test@example.com')
    expect(clean).not.toContain('0722')
  })

  it('removes unconfirmed emails, enforces exact RO call vs AT WhatsApp mapping, and includes verified portals & portraits', () => {
    const serialized = JSON.stringify(SITE_CONFIG)
    expect(serialized).not.toContain('duck.com')
    expect(serialized).not.toContain('contact@cristianvaduva.com')
    expect(serialized).not.toContain('tel:+436509536345')
    expect(SITE_CONFIG.contact.primaryPhone.tel).toBe('tel:+40767110439')
    expect(SITE_CONFIG.contact.whatsapp.url).toBe('https://wa.me/436509536345')
    expect(SITE_CONFIG.media.heroPortrait).toContain('https://cristianvaduva.com/wp-content/uploads/')
    expect(SITE_CONFIG.media.editorialPortrait).toContain('https://cristianvaduva.com/wp-content/uploads/')
    expect(SITE_CONFIG.websites).toHaveLength(16)
    expect(SITE_CONFIG.websites.every((w) => w.status === 'ACTIVE')).toBe(true)
    const featured = SITE_CONFIG.websites.filter((w) => w.category === 'featured')
    expect(featured.map((w) => w.name)).toEqual(['HomeFind', 'WANTLY by AiXLuxury'])
  })

  it('provides full RO/EN copy for cookie banner, empty requests state, filters, and floating contact', () => {
    expect(PUBLIC_COPY.ro.featured.beds).toBe('Camere')
    expect(PUBLIC_COPY.ro.requestsEmpty.heading).toContain('proprietatea potrivită')
    expect(PUBLIC_COPY.ro.cookieBanner.acceptAll).toBe('Acceptă toate')
    expect(PUBLIC_COPY.en.cookieBanner.acceptAll).toBe('Accept All')
  })

  it('renders PublicLayout with FloatingContact popover, RO/EN toggle, and no Staff Portal Login', () => {
    const { container } = render(
      <PublicLayout lang="ro">
        <div>Content</div>
      </PublicLayout>
    )
    expect(container.textContent).not.toContain('Staff Portal Login')
    expect(container.textContent).not.toContain('https://wa.me/')
    expect(container.textContent).not.toContain('duck.com')
    expect(screen.getByRole('button', { name: 'RO' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'EN' })).toBeTruthy()

    const contactBtn = screen.getByRole('button', { name: 'Contact' })
    fireEvent.click(contactBtn)
    expect(screen.getByText('Sună: +40 767 110 439')).toBeTruthy()
    expect(screen.getByText('WhatsApp: +43 650 953 6345')).toBeTruthy()
  })
})
