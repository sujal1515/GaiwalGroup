// Page copy as first written.
// In headings, *asterisks* mark the accent words: "Let’s *talk.*" shows "talk." in the thin green style.

export interface PageCopy {
  heading: string;
  lead: string;
  title: string; // browser tab and search result
  description: string; // search result
  image: string; // shown when the page is shared; empty uses the site's own
  noindex: boolean; // hidden from search engines
}

const heads = {
  about: {
    heading: 'A legacy built *on trust.*',
    lead: 'Construction, redevelopment and strategic partnerships across Mumbai, built on four decades of engineering experience and a promise to be transparent at every step.',
    title: 'About us',
    description: 'Gaiwal Group is a Mumbai-based real estate firm focused on construction, redevelopment and strategic partnerships. Our story, vision and values.',
  },
  leadership: {
    heading: 'The family *behind the name*',
    lead: 'Two generations of civil engineers, personally involved in every project we take on.',
    title: 'Leadership',
    description: 'Meet Sandip and Jayant Gaiwal, who lead Gaiwal Group: two generations of civil engineers in Mumbai.',
  },
  people: {
    heading: 'The partners *beside us*',
    lead: 'Approvals and delivery, cost consultancy, design and build, and legal: the people we trust to work alongside our clients.',
    title: 'People & Partners',
    description: 'The partners Gaiwal Group works alongside: approvals and project delivery, cost consultancy, design and build, and our legal team.',
  },
  projects: {
    heading: 'Homes built with *care.*',
    lead: 'Homes built for a luxurious lifestyle, designed with care and delivered with the trust our name stands for.',
    title: 'Projects',
    description: 'Homes built for a luxurious lifestyle, designed with care and delivered with the trust the Gaiwal name stands for.',
  },
  partner: {
    heading: 'Let’s rebuild *together.*',
    lead: 'If you are a landowner or part of a housing society exploring redevelopment, we offer a reliable and transparent approach to development. Let’s work together to unlock the full potential of your property.',
    title: 'Partner With Us',
    description: 'Housing societies, landowners and developers: partner with Gaiwal Group on redevelopment, joint development and land partnerships in Mumbai.',
  },
  careers: {
    heading: 'Build a career *that lasts.*',
    lead: 'We have no open roles right now, but we are always glad to hear from engineers and property professionals. Send us your CV.',
    title: 'Careers',
    description: 'Build your career with Gaiwal Group in Mumbai. No open roles right now, but we always welcome CVs from engineers and property professionals.',
  },
  contact: {
    heading: 'Let’s *talk.*',
    lead: 'Call, WhatsApp or write to us. Every enquiry reaches the Gaiwal Group team and is passed to the right company.',
    title: 'Contact us',
    description: 'Contact Gaiwal Group in Mumbai by phone, WhatsApp or email, or send an enquiry to any of our six companies.',
  },
};
const page = (p: Pick<PageCopy, 'heading' | 'lead' | 'title' | 'description'>): PageCopy => ({ ...p, image: '', noindex: false });
export const pages = Object.fromEntries(Object.entries(heads).map(([k, v]) => [k, page(v)])) as Record<keyof typeof heads, PageCopy>;

export const home = {
  description: 'Gaiwal Group is a family-led Mumbai real estate group: construction, redevelopment and strategic partnerships, built on four decades of engineering experience.',
  legacy: 'A family name on every agreement, and every building. Gaiwal Group is a Mumbai-based real estate firm focused on construction, redevelopment and strategic partnerships. From society redevelopments to new builds, we create thoughtful spaces built for your comfort.',
  legacyNote: 'As a family-run business, we stay personally involved from the first drawing to the final handover — a single point of contact for everything your property needs.',
  projectsHeading: 'Homes built for *a luxurious lifestyle.*',
  projectsNote: 'Designed with care and delivered with the trust our name stands for.',
  leadershipHeading: 'Led by the *Gaiwal family*',
  leadershipText: 'Two generations of civil engineers: forty years in Mumbai, twenty-five of them at MCGM, and engineering experience from the UK, brought home. Hands-on involvement, with a long-term vision.',
  partnerHeading: 'Own land or lead a society?',
  partnerText: 'Tell us about your property. A director will call you back.',
  galleryTop: ['inCrew', 'inTowersRise', 'homeLiving', 'inSteel', 'inFrame', 'inSociety'],
  galleryBottom: ['inParel', 'inSiteTop', 'homeSwing', 'inEngineers', 'inBrick', 'homeFamily'],
};

// The scroll story over the aerial film: always five chapters, timed to the footage.
export const story: { title: string; text: string }[] = [
  {
    title: 'Mumbai rebuilds itself, *one plot at a time.*',
    text: 'Seven islands, joined by people who refused to stop building. Follow one redevelopment from the air to see how Gaiwal Group carries a project from the first survey to the keys.',
  },
  {
    title: 'Every project begins with the ground, *and the people on it.*',
    text: 'We read every site before a line is drawn, and we sit with every member of a housing society, from the tender package to the agreements.',
  },
  {
    title: 'Every pile checked. *Every load accounted for.*',
    text: 'Two generations of civil engineers check the structure from the first sketch. We estimate, supervise and audit it, so what is built matches what was designed.',
  },
  {
    title: 'Approved, delivered *and made home.*',
    text: 'We carry the plans through every approval, share them openly with members, and stay personally involved until the new homes are handed over.',
  },
  {
    title: 'Six companies. One family. *Every step of the way.*',
    text: 'Most property journeys need five different firms. Ours already work together, under one name you can hold to account.',
  },
];

export const about = {
  statement: 'It started with neighbours asking the family for advice: was this agreement fair, could this building be saved, *what would the rules allow?*',
  storyLeft: 'The answers turned into a practice, and the practice into a group. Today Gaiwal Group brings together redevelopment, approvals, engineering, audits, brokerage and Vastu, each with the same family name behind it.',
  storyRight: 'Gaiwal Group is a Mumbai-based real estate firm focused on construction, redevelopment and strategic partnerships. From society redevelopments to new builds, we create thoughtful spaces built for your comfort, and stay personally involved from the first drawing to the final handover.',
};

// Partner page: opportunities, as confirmed in "Content for Confirmation". The redevelopment steps are on the
// GAJ Infra page only.
export const opportunities = [
  { title: 'Society redevelopment', text: 'For housing societies planning to rebuild: a reliable, transparent route from the tender package to the keys of your new homes.' },
  { title: 'Joint development', text: 'For landowners: a partnership with clear, fair sharing agreed up front, and the group’s engineering behind it.' },
  { title: 'Land partnerships', text: 'For land across Mumbai: work with us to unlock the full potential of your property.' },
];

export const perks = [
  { title: 'Learn from experienced engineers', text: 'Work beside civil engineers with decades in Mumbai, on live sites and real approvals.' },
  { title: 'Real responsibility in a small team', text: 'Own real work early, with a senior beside you.' },
  { title: 'A family culture', text: 'A close team where the directors know your name and your work.' },
];
export const applyNote = 'No open roles right now. Send your CV with a short note on what you’d like to do, and we will keep it on file. PDF or Word, up to 5 MB.';
