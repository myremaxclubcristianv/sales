export type PublicLang = 'ro' | 'en'

export function normalizePublicLang(value?: string | null): PublicLang {
  return value === 'en' ? 'en' : 'ro'
}

export const PUBLIC_COPY = {
  ro: {
    nav: {
      properties: 'Proprietăți',
      requests: 'Cereri Cumpărare',
      about: 'Despre Practică',
      contact: 'Contact',
      cta: 'Consultație Privată',
      whatsapp: 'WhatsApp',
    },
    hero: {
      badge: 'PRIVATE ADVISORY',
      title: 'Consultanță Imobiliară Privată, Protecția Activelor și Structurare Financiară.',
      subtitle:
        'Asistență dedicată pentru achiziții și vânzări imobiliare rezidențiale și comerciale, intermediere în asigurări și consultanță de creditare pentru persoane fizice și companii.',
      primaryCta: 'Consultație Privată',
      secondaryCta: 'Solicită Evaluare Proprietate',
    },
    pillars: {
      eyebrow: 'Domenii de Practică',
      heading: 'Servicii Distincte de Consultanță Privată',
      intro:
        'Fiecare mandat este tratat separat și transparent, cu delimitare clară între consultanța imobiliară, intermedierea în asigurări și consultanța de finanțare.',
      realEstate: {
        title: 'Consultanță Imobiliară & Reprezentare Exclusivă',
        desc: 'Reprezentare dedicată cumpărătorilor și proprietarilor pentru selecția proprietăților, vizionări private, negociere și coordonarea etapelor până la finalizarea tranzacției.',
        bullets: [
          'Mandate de reprezentare pentru cumpărători și proprietari',
          'Selecție de proprietăți și oportunități off-market verificate',
          'Coordonare vizionări, oferte și etape notariale',
        ],
        cta: 'Explorează Portofoliul',
      },
      insurance: {
        title: 'Consultanță și Intermediere Asigurări',
        desc: 'Analiză comparativă și intermediere pentru polițe de locuință, auto, viață, călătorii și răspundere civilă, colaborând cu asigurători autorizați.',
        bullets: [
          'Compararea ofertelor de la asigurători autorizați',
          'Asistență pentru polițe obligatorii și facultative',
          'Suport la reînnoiri și gestionarea documentației',
        ],
        cta: 'Portal Asigurări',
      },
      credit: {
        title: 'Consultanță Creditare & Optimizare Financiară',
        desc: 'Sprijin în pregătirea dosarului de finanțare, compararea structurilor bancare și optimizarea condițiilor de creditare imobiliară sau personală.',
        bullets: [
          'Evaluare preliminară a eligibilității și gradului de îndatorare',
          'Compararea structurilor de credit ipotecar și de investiții',
          'Asistență în pregătirea documentației pentru partenerii bancari',
        ],
        cta: 'Portal Credite',
      },
    },
    portrait: {
      eyebrow: 'Reprezentare Directă',
      heading: 'Cristian Văduva — Consultant Imobiliar & Financiar Privat',
      body: 'Colaborare directă, discreție și claritate în deciziile imobiliare și financiare din București și piețele internaționale partenere.',
      placeholderNote: 'Fotografie oficială de portret în curs de actualizare.',
      cta: 'Programează o Discuție',
    },
    process: {
      eyebrow: 'Procesul de Lucru',
      heading: 'Cum Lucrăm Împreună',
      intro:
        'Un parcurs clar, orientat către obiectivele dumneavoastră, fără jargon tehnic și fără etape inutile.',
      steps: [
        { num: '01', title: 'Ne spui ce cauți', desc: 'Stabilești obiectivele, bugetul și preferințele printr-un dialog confidențial.' },
        { num: '02', title: 'Înțelegem obiectivele și cerințele', desc: 'Clarificăm criteriile esențiale, calendarul și prioritățile financiare.' },
        { num: '03', title: 'Identificăm oportunități relevante', desc: 'Selectăm proprietăți, soluții de finanțare sau opțiuni de protecție potrivite.' },
        { num: '04', title: 'Organizăm vizionări și discuții', desc: 'Coordonăm vizionările și întâlnirile cu părțile relevante.' },
        { num: '05', title: 'Susținem negocierea și tranzacția', desc: 'Oferim suport structurat pe parcursul negocierii și formalităților.' },
        { num: '06', title: 'Rămânem disponibili pentru pașii următori', desc: 'Asistență continuă după finalizare, pentru administrare sau noi planuri.' },
      ],
    },
    featured: {
      eyebrow: 'Selecție Verificată',
      heading: 'Oportunități Imobiliare Recente',
      viewAll: 'Vezi Toate Proprietățile',
      priceOnRequest: 'Preț la Cerere',
      explore: 'Detalii',
      beds: 'Dormitoare',
      baths: 'Băi',
      sqm: 'm²',
    },
    ecosystem: {
      eyebrow: 'Ecosistem & Servicii Asociate',
      heading: 'Platforme și Inițiative Dedicate',
      intro: 'Acces direct către serviciile active și portalurile specializate din ecosistem.',
      activeLabel: 'Serviciu Activ',
    },
    privacySummary: {
      eyebrow: 'Confidențialitate & Transparență',
      heading: 'Protecția Datelor Dumneavoastră',
      body: 'Colectăm doar datele strict necesare pentru a răspunde solicitărilor dumneavoastră de consultanță, cu respectarea legislației GDPR. Nu publicăm date de contact ale clienților și nu vindem date personale către terți.',
      linkLabel: 'Politica de Confidențialitate & GDPR',
    },
    ctaSection: {
      eyebrow: 'Dialog Confidențial',
      heading: 'Inițiază o Discuție Privată',
      body: 'Pentru achiziția sau vânzarea unei proprietăți, intermediere în asigurări ori consultanță de creditare, folosește formularul securizat sau contactul direct WhatsApp.',
      primary: 'Consultație Privată',
      secondary: 'Solicită Evaluare Proprietate',
    },
    footer: {
      directory: 'Navigare',
      legal: 'Legal & Conformitate',
      ecosystem: 'Ecosistem & Portaluri',
      social: 'Canale Sociale',
      rights: 'Toate drepturile rezervate.',
      contactFormCta: 'Formular Securizat de Contact',
    },
  },
  en: {
    nav: {
      properties: 'Properties',
      requests: 'Buyer Requests',
      about: 'About Practice',
      contact: 'Contact',
      cta: 'Private Consultation',
      whatsapp: 'WhatsApp',
    },
    hero: {
      badge: 'PRIVATE ADVISORY',
      title: 'Private Real Estate, Insurance & Financial Advisory.',
      subtitle:
        'Dedicated representation for residential and commercial property acquisitions and sales, alongside independent insurance intermediation and credit advisory.',
      primaryCta: 'Private Consultation',
      secondaryCta: 'Request a Property Evaluation',
    },
    pillars: {
      eyebrow: 'Practice Areas',
      heading: 'Distinct Advisory Disciplines',
      intro:
        'Each mandate is handled independently and transparently, separating real estate brokerage, insurance intermediation, and financing advisory.',
      realEstate: {
        title: 'Real Estate Advisory & Exclusive Representation',
        desc: 'Dedicated buyer and seller representation covering property selection, private viewings, negotiation support, and closing coordination.',
        bullets: [
          'Dedicated buyer and seller representation mandates',
          'Vetted property selection and discreet off-market matching',
          'Coordinated viewings, offers, and notary closing support',
        ],
        cta: 'Explore Portfolio',
      },
      insurance: {
        title: 'Insurance Advisory & Intermediation',
        desc: 'Comparative analysis and intermediation for property, motor, life, travel, and liability policies with licensed insurance carriers.',
        bullets: [
          'Comparative quotes across authorized insurers',
          'Support for mandatory and optional asset coverage',
          'Renewal reminders and policy documentation assistance',
        ],
        cta: 'Insurance Portal',
      },
      credit: {
        title: 'Credit Advisory & Financial Optimization',
        desc: 'Guidance on financing file preparation, bank structure comparison, and mortgage or investment loan optimization.',
        bullets: [
          'Preliminary eligibility and debt-ratio assessment',
          'Comparison of residential and investment credit structures',
          'Documentation preparation for partner banking institutions',
        ],
        cta: 'Credit Portal',
      },
    },
    portrait: {
      eyebrow: 'Principal Representation',
      heading: 'Cristian Văduva — Private Real Estate & Financial Advisor',
      body: 'Direct, confidential guidance for property and financial decisions across Bucharest and partner international markets.',
      placeholderNote: 'Approved principal portrait photograph pending upload.',
      cta: 'Schedule a Discussion',
    },
    process: {
      eyebrow: 'Client Journey',
      heading: 'How We Work',
      intro: 'A straightforward six-step engagement centered around your goals and timeline.',
      steps: [
        { num: '01', title: 'Tell us what you are looking for', desc: 'Share your objectives, preferences, and budget in confidence.' },
        { num: '02', title: 'We understand your objectives and requirements', desc: 'We clarify criteria, timing, and financing priorities together.' },
        { num: '03', title: 'We identify relevant opportunities and proposals', desc: 'We shortlist suitable properties, financing options, or coverage proposals.' },
        { num: '04', title: 'We arrange viewings and discussions', desc: 'We coordinate private viewings and relevant stakeholder meetings.' },
        { num: '05', title: 'We support negotiation and the transaction process', desc: 'Structured guidance through offers, terms, and closing steps.' },
        { num: '06', title: 'We remain available for the next steps', desc: 'Ongoing availability for follow-on asset or advisory needs.' },
      ],
    },
    featured: {
      eyebrow: 'Selected Inventory',
      heading: 'Featured Property Opportunities',
      viewAll: 'View All Properties',
      priceOnRequest: 'Price Upon Request',
      explore: 'View Details',
      beds: 'Beds',
      baths: 'Baths',
      sqm: 'm²',
    },
    ecosystem: {
      eyebrow: 'Ecosystem & Related Services',
      heading: 'Active Portals & Specialized Initiatives',
      intro: 'Direct access to operational platforms and advisory portals across the ecosystem.',
      activeLabel: 'Active Service',
    },
    privacySummary: {
      eyebrow: 'Privacy & Discretion',
      heading: 'Respecting Your Personal Data',
      body: 'We collect only the information needed to respond to your consultation inquiry in accordance with GDPR. Client identities are never published publicly or sold to third parties.',
      linkLabel: 'Privacy Policy & GDPR Notice',
    },
    ctaSection: {
      eyebrow: 'Confidential Dialogue',
      heading: 'Start a Private Consultation',
      body: 'For real estate acquisitions or sales, insurance intermediation, or credit advisory, reach out via our secure consultation form or WhatsApp.',
      primary: 'Private Consultation',
      secondary: 'Request a Property Evaluation',
    },
    footer: {
      directory: 'Directory',
      legal: 'Legal & Compliance',
      ecosystem: 'Ecosystem & Portals',
      social: 'Social Channels',
      rights: 'All rights reserved.',
      contactFormCta: 'Secure Contact Form',
    },
  },
} as const
