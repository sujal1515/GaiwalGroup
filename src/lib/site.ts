// Small helpers for the company details that the CMS holds.
export const SITE_URL = 'https://gaiwalgroup.com';
interface Contact { phoneDisplay: string; whatsapp: string; whatsappText: string }
export const phoneHref = (s: Contact) => `tel:${s.phoneDisplay.replace(/[^\d+]/g, '')}`;
export const whatsappLink = (s: Contact, text = s.whatsappText) => `https://wa.me/${s.whatsapp}?text=${encodeURIComponent(text)}`;
