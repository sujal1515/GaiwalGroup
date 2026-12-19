// Group-wide settings. Every value here becomes an editable field in the admin panel.
// PLACEHOLDER values are marked: the client still has to send them (see the brief, "Content status").

export const site = {
  name: 'Gaiwal Group',
  url: 'https://gaiwalgroup.com',
  headline: 'A legacy, built for generations',
  intro:
    'A family-led Mumbai real estate group. Six sister companies under one roof — from society redevelopment and approvals to structural audits, brokerage and Vastu.',
  email: 'info@gaiwalgroup.com',
  phoneDisplay: '+91 90000 00000', // PLACEHOLDER
  phoneHref: 'tel:+919000000000', // PLACEHOLDER
  whatsapp: '919000000000', // PLACEHOLDER (digits only, with country code)
  address: ['Office address to be confirmed', 'Mumbai, Maharashtra'], // PLACEHOLDER
  mapQuery: 'Mumbai, Maharashtra', // PLACEHOLDER
  hours: 'Mon – Sat, 10:00 am – 7:00 pm',
  social: { linkedin: '#', instagram: '#' },
};

export const whatsappLink = (text = 'Hello Gaiwal Group, I would like to know more.') =>
  `https://wa.me/${site.whatsapp}?text=${encodeURIComponent(text)}`;

// Demo figures for the home page. Replace with confirmed numbers.
export const stats = [
  { value: 35, suffix: '+', label: 'Years of family practice' },
  { value: 120, suffix: '+', label: 'Societies & sites served' },
  { value: 6, suffix: '', label: 'Sister companies' },
  { value: 2.4, suffix: 'M', label: 'Sq. ft. planned & supervised', decimals: 1 },
];
