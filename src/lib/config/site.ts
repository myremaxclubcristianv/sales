export interface SiteContactConfig {
  name: string
  title: string
  subtitle: string
  tagline: string
  positioning: {
    role: string
    pillars: string[]
    markets: string[]
  }
  location: {
    city: string
    country: string
    full: string
  }
  media: {
    heroPortrait: string
    editorialPortrait: string
    heroAltRo: string
    heroAltEn: string
    editorialAltRo: string
    editorialAltEn: string
  }
  contact: {
    primaryPhone: {
      display: string
      raw: string
      tel: string
      label: string
      labelEn: string
    }
    whatsapp: {
      display: string
      raw: string
      url: string
      label: string
      labelEn: string
    }
  }
  websites: Array<{
    name: string
    url: string
    description: string
    descriptionRo: string
    status: 'ACTIVE' | 'PLANNED'
    category: 'featured' | 'real_estate' | 'protection_finance' | 'specialist'
    badge?: string
    badgeRo?: string
  }>
  socials: Array<{
    platform: 'LinkedIn' | 'Facebook' | 'Instagram' | 'YouTube' | 'Telegram' | 'Linktree'
    name: string
    url: string
    handle?: string
  }>
  publicForms: Array<{
    title: string
    purpose: string
    url: string
  }>
}

export const SITE_CONFIG: SiteContactConfig = {
  name: 'Cristian Văduva',
  title: 'Cristian Văduva | Private Real Estate, Insurance & Financial Advisory',
  subtitle: 'Consultanță Imobiliară Privată · Intermediere Asigurări · Consultanță Creditare',
  tagline: 'Private Real Estate & Financial Advisory',
  positioning: {
    role: 'Private Real Estate & Financial Advisor',
    pillars: ['Real Estate Advisory', 'Insurance Intermediation', 'Credit Advisory'],
    markets: ['Bucharest', 'Romania', 'International Partner Markets'],
  },
  location: {
    city: 'Bucharest',
    country: 'Romania',
    full: 'Bucharest, Romania',
  },
  media: {
    heroPortrait: 'https://cristianvaduva.com/wp-content/uploads/2024/03/SNY01904-Edit-1024x905.jpg',
    editorialPortrait: 'https://cristianvaduva.com/wp-content/uploads/2024/07/IMG_7438-scaled.jpg',
    heroAltRo: 'Cristian Văduva — Consultant Imobiliar & Financiar Privat, fotografie de birou',
    heroAltEn: 'Cristian Văduva — Private Real Estate & Financial Advisor, office portrait',
    editorialAltRo: 'Cristian Văduva — Consultanță Imobiliară Privată, terasă rezidențială',
    editorialAltEn: 'Cristian Văduva — Private Real Estate Advisory, residential terrace',
  },
  contact: {
    primaryPhone: {
      display: '+40 767 110 439',
      raw: '+40767110439',
      tel: 'tel:+40767110439',
      label: 'Sună direct (RO)',
      labelEn: 'Direct Call (RO)',
    },
    whatsapp: {
      display: '+43 650 953 6345',
      raw: '436509536345',
      url: 'https://wa.me/436509536345',
      label: 'Scrie pe WhatsApp (AT)',
      labelEn: 'Message on WhatsApp (AT)',
    },
  },
  websites: [
    {
      name: 'HomeFind',
      url: 'https://homefind.cristianvaduva.com',
      description: 'Interactive property discovery & guided matching platform for buyers seeking tailored residential or investment assets.',
      descriptionRo: 'Platformă interactivă de descoperire imobiliară și potrivire ghidată pentru cumpărători și investitori.',
      status: 'ACTIVE',
      category: 'featured',
      badge: 'Property Discovery',
      badgeRo: 'Descoperire Proprietăți',
    },
    {
      name: 'WANTLY by AiXLuxury',
      url: 'https://wantly.aixluxury.com',
      description: 'Structured buyer brief & demand capture portal where clients define exact criteria before off-market matching.',
      descriptionRo: 'Portal dedicat cererilor structurate de achiziție, unde clienții își definesc criteriile pentru selecții directe și off-market.',
      status: 'ACTIVE',
      category: 'featured',
      badge: 'Buyer Demand',
      badgeRo: 'Cereri Cumpărare',
    },
    {
      name: 'CristianVaduva.com',
      url: 'https://cristianvaduva.com',
      description: 'Principal Private Practice & Advisory Hub',
      descriptionRo: 'Portal principal de consultanță privată și prezentare profesională',
      status: 'ACTIVE',
      category: 'real_estate',
    },
    {
      name: 'AiXLuxury',
      url: 'https://aixluxury.com',
      description: 'Prime Real Estate & Luxury Asset Advisory',
      descriptionRo: 'Consultanță imobiliară și active rezidențiale premium',
      status: 'ACTIVE',
      category: 'real_estate',
    },
    {
      name: 'Reprezentare Exclusivă',
      url: 'https://reprezentareexclusiva.cristianvaduva.com',
      description: 'Dedicated Seller & Buyer Exclusive Representation',
      descriptionRo: 'Servicii de reprezentare exclusivă în tranzacții imobiliare',
      status: 'ACTIVE',
      category: 'real_estate',
    },
    {
      name: 'Dubai Advisory',
      url: 'https://dubai.cristianvaduva.com',
      description: 'International Real Estate Opportunities — Dubai',
      descriptionRo: 'Oportunități imobiliare internaționale — Dubai',
      status: 'ACTIVE',
      category: 'real_estate',
    },
    {
      name: 'WhatIF Insurance',
      url: 'https://whatifinsurance.cristianvaduva.com',
      description: 'Insurance Advisory & Policy Intermediation',
      descriptionRo: 'Consultanță și intermediere în asigurări',
      status: 'ACTIVE',
      category: 'protection_finance',
    },
    {
      name: 'Insurance Portal',
      url: 'https://insurance.cristianvaduva.com',
      description: 'Comprehensive Asset, Property & Personal Insurance Desk',
      descriptionRo: 'Portal dedicat protecției activelor, locuinței și familiei',
      status: 'ACTIVE',
      category: 'protection_finance',
    },
    {
      name: 'Credite',
      url: 'https://credite.cristianvaduva.com',
      description: 'Credit Advisory & Financing Structuring',
      descriptionRo: 'Consultanță pentru creditare ipotecară și finanțare',
      status: 'ACTIVE',
      category: 'protection_finance',
    },
    {
      name: 'HEALTH',
      url: 'https://health.cristianvaduva.com',
      description: 'Private Health Protection & Medical Coverage Solutions',
      descriptionRo: 'Soluții de protecție medicală privată și asigurări de sănătate',
      status: 'ACTIVE',
      category: 'protection_finance',
    },
    {
      name: 'IMM Assist',
      url: 'https://immassist.cristianvaduva.com',
      description: 'Private Client & SME Advisory Support',
      descriptionRo: 'Asistență dedicată pentru clienți privați, proprietari și IMM-uri',
      status: 'ACTIVE',
      category: 'specialist',
    },
    {
      name: 'Asistență',
      url: 'https://asistenta.cristianvaduva.com',
      description: 'Client Assistance & Operational Support',
      descriptionRo: 'Suport operațional și asistență pentru clienți și companii',
      status: 'ACTIVE',
      category: 'specialist',
    },
    {
      name: 'Executive',
      url: 'https://executive.cristianvaduva.com',
      description: 'Executive & Business Client Advisory',
      descriptionRo: 'Servicii dedicate clienților executive și antreprenorilor',
      status: 'ACTIVE',
      category: 'specialist',
    },
    {
      name: 'OS',
      url: 'https://os.cristianvaduva.com',
      description: 'Operational Systems & Advisory Workspace',
      descriptionRo: 'Infrastructură operațională și fluxuri digitale de consultanță',
      status: 'ACTIVE',
      category: 'specialist',
    },
    {
      name: 'AiXMedia',
      url: 'https://aixmedia.cristianvaduva.com',
      description: 'Real Estate Visual Production & Media Presentation',
      descriptionRo: 'Producție vizuală și prezentare media pentru proprietăți',
      status: 'ACTIVE',
      category: 'specialist',
    },
    {
      name: 'FLY',
      url: 'https://fly.cristianvaduva.com',
      description: 'Private Mobility & Travel Support Initiatives',
      descriptionRo: 'Inițiative de mobilitate și suport dedicat clienților',
      status: 'ACTIVE',
      category: 'specialist',
    },
  ],
  socials: [
    {
      platform: 'LinkedIn',
      name: 'LinkedIn',
      url: 'https://www.linkedin.com/in/cristianv%C4%83duva/',
      handle: 'cristianvăduva',
    },
    {
      platform: 'Facebook',
      name: 'Facebook',
      url: 'https://www.facebook.com/CristianVaduvaCV',
      handle: 'CristianVaduvaCV',
    },
    {
      platform: 'Instagram',
      name: 'Instagram',
      url: 'https://www.instagram.com/cristian_vaduva_cristianv/',
      handle: '@cristian_vaduva_cristianv',
    },
    {
      platform: 'YouTube',
      name: 'YouTube',
      url: 'https://www.youtube.com/@CristianVaduvaCV',
      handle: '@CristianVaduvaCV',
    },
    {
      platform: 'Telegram',
      name: 'Telegram',
      url: 'https://t.me/capitalinvestcristianvaduva',
      handle: '@capitalinvestcristianvaduva',
    },
    {
      platform: 'Linktree',
      name: 'Linktree',
      url: 'https://linktr.ee/cristianvaduvarealestate',
      handle: 'cristianvaduvarealestate',
    },
  ],
  publicForms: [
    {
      title: 'Sell / Buy Property Form',
      purpose: 'Mandat de achiziție sau vânzare proprietate',
      url: 'https://form.jotform.com/260995822821061',
    },
    {
      title: 'Insurance Advisory Form',
      purpose: 'Analiză comparativă și ofertare asigurări',
      url: 'https://form.jotform.com/260995914926069',
    },
    {
      title: 'Club Membership Form',
      purpose: 'Înscriere în rețeaua privată de clienți',
      url: 'https://form.jotform.com/252405778959070',
    },
  ],
}
