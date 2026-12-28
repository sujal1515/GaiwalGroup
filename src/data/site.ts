// Group-wide settings: the starting values. The admin panel (/admin) edits them; once a value is published
// there, the database's copy is shown instead of this one (src/server/content.ts).
// PLACEHOLDER values are marked: the client still has to send them (see the brief, "Content status").

export const site = {
  name: 'Gaiwal Group',
  headline: 'A legacy built on trust', // client slogan (Content for Confirmation)
  tagline: 'A family-led real estate group — a single-point solution to your needs.',
  intro:
    'Construction, redevelopment and strategic partnerships across Mumbai, built on four decades of engineering experience and a promise to be transparent at every step.',
  email: 'info@gaiwalgroup.com', // PLACEHOLDER: main email still to come from the client
  phoneDisplay: '+91 93214 67834',
  whatsapp: '919321467834', // digits only, with country code
  address: ['Office address to be confirmed', 'Mumbai, Maharashtra'], // PLACEHOLDER
  mapQuery: 'Mumbai, Maharashtra', // PLACEHOLDER
  hours: 'Mon – Sat, 10:00 am – 7:00 pm',
  linkedin: '', // PLACEHOLDER: group profiles still to come
  instagram: '',
};

export type Site = typeof site;

export const SITE_URL = 'https://gaiwalgroup.com';
export const phoneHref = (s: Site) => `tel:${s.phoneDisplay.replace(/[^\d+]/g, '')}`;
export const whatsappLink = (s: Site, text = 'Hello Gaiwal Group, I would like to know more.') =>
  `https://wa.me/${s.whatsapp}?text=${encodeURIComponent(text)}`;

// Home page figures, as the client gave them (Website feedback, Dec 2026).
export const stats = [
  { value: 40, suffix: '+', label: 'Years of family experience' },
  { value: 500, suffix: '+', label: 'Plans scrutinised' },
  { value: 6, suffix: '', label: 'Sister companies' },
  { value: 5, suffix: 'M+', label: 'Sq. ft. planned' },
];
