import React from 'react'
import { describe, it, expect, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import {
  isQualifiedPublicListing,
  getPortfolioAttributionLabel,
  redactPotentialPiiText,
} from '@/lib/utils/public-catalog'
import { SITE_CONFIG } from '@/lib/config/site'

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

  it('removes unconfirmed emails from SITE_CONFIG and includes all 10 verified ecosystem portals', () => {
    const serialized = JSON.stringify(SITE_CONFIG)
    expect(serialized).not.toContain('duck.com')
    expect(serialized).not.toContain('contact@cristianvaduva.com')
    expect(SITE_CONFIG.websites).toHaveLength(10)
    expect(SITE_CONFIG.websites.every((w) => w.status === 'ACTIVE')).toBe(true)
  })

  it('renders PublicLayout without Staff Portal Login or raw WhatsApp URLs and supports RO/EN toggle', () => {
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
  })
})
