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
  contact: {
    primaryPhone: {
      display: string
      raw: string
      tel: string
      label: string
    }
    realEstatePhone: {
      display: string
      raw: string
      tel: string
      label: string
    }
    whatsapp: {
      display: string
      raw: string
      url: string
      label: string
    }
  }
  websites: Array<{
    name: string
    url: string
    description: string
    descriptionRo: string
    status: 'ACTIVE' | 'PLANNED'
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
  contact: {
    primaryPhone: {
      display: '+40 767 110 439',
      raw: '+40767110439',
      tel: 'tel:+40767110439',
      label: 'Telefon (RO)',
    },
    realEstatePhone: {
      display: '+43 650 953 6345',
      raw: '+436509536345',
      tel: 'tel:+436509536345',
      label: 'Direct / WhatsApp',
    },
    whatsapp: {
      display: '+43 650 953 6345',
      raw: '436509536345',
      url: 'https://wa.me/436509536345',
      label: 'WhatsApp',
    },
  },
  websites: [
    {
      name: 'CristianVaduva.com',
      url: 'https://cristianvaduva.com',
      description: 'Principal Private Practice & Advisory Hub',
      descriptionRo: 'Portal principal de consultanță privată',
      status: 'ACTIVE',
    },
    {
      name: 'AiXLuxury',
      url: 'https://aixluxury.com',
      description: 'Prime Real Estate & Luxury Asset Advisory',
      descriptionRo: 'Consultanță imobiliară și active rezidențiale premium',
      status: 'ACTIVE',
    },
    {
      name: 'Wantly by AiXLuxury',
      url: 'https://wantly.aixluxury.com',
      description: 'Structured Buyer & Client Acquisition Requests',
      descriptionRo: 'Platformă pentru cereri structurate de achiziție',
      status: 'ACTIVE',
    },
    {
      name: 'Reprezentare Exclusivă',
      url: 'https://reprezentareexclusiva.cristianvaduva.com',
      description: 'Dedicated Seller & Buyer Exclusive Representation',
      descriptionRo: 'Servicii de reprezentare exclusivă în tranzacții imobiliare',
      status: 'ACTIVE',
    },
    {
      name: 'WhatIf Insurance',
      url: 'https://whatifinsurance.cristianvaduva.com',
      description: 'Insurance Advisory & Policy Intermediation',
      descriptionRo: 'Consultanță și intermediere în asigurări',
      status: 'ACTIVE',
    },
    {
      name: 'Credite',
      url: 'https://credite.cristianvaduva.com',
      description: 'Credit Advisory & Financing Structuring',
      descriptionRo: 'Consultanță pentru creditare ipotecară și finanțare',
      status: 'ACTIVE',
    },
    {
      name: 'ImmAssist',
      url: 'https://immassist.cristianvaduva.com',
      description: 'Private Client & Property Relocation Assistance',
      descriptionRo: 'Asistență dedicată pentru clienți și proprietari',
      status: 'ACTIVE',
    },
    {
      name: 'Asistență',
      url: 'https://asistenta.cristianvaduva.com',
      description: 'Client Assistance & Operational Support',
      descriptionRo: 'Suport și asistență pentru clienți și companii',
      status: 'ACTIVE',
    },
    {
      name: 'Executive',
      url: 'https://executive.cristianvaduva.com',
      description: 'Executive & Business Client Advisory',
      descriptionRo: 'Servicii dedicate clienților executive și antreprenorilor',
      status: 'ACTIVE',
    },
    {
      name: 'Dubai Advisory',
      url: 'https://dubai.cristianvaduva.com',
      description: 'International Real Estate Opportunities — Dubai',
      descriptionRo: 'Oportunități imobiliare internaționale — Dubai',
      status: 'ACTIVE',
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
