import type { ImgKey } from './images';

export interface Venture {
  slug: string;
  name: string;
  legal: string;
  initials: string;
  logo: { src: string; w: number; h: number }; // the company's own logo, trimmed, 240px tall
  accent: string; // brand accent, passes 4.5:1 on ivory
  accentDeep: string; // hero background
  email: string; // the addresses in use for now (client, Dec 2026), until the gaiwalgroup.com ones are bought
  oneLine: string;
  tagline: string;
  intro: string;
  image: ImgKey;
  gallery: ImgKey[];
  services: { title: string; text: string }[];
  process: { title: string; text: string }[];
  promise: string;
}

export const ventures: Venture[] = [
  {
    slug: 'gaj-infra',
    name: 'GAJ Infra',
    legal: 'GAJ Infra Consulting LLP',
    logo: { src: '/img/logo-gaj-infra.webp', w: 242, h: 240 },
    initials: 'GAJ',
    accent: '#2F5FD0',
    accentDeep: '#12265A',
    email: 'gajinfrallp@gmail.com',
    oneLine: 'Society redevelopment, joint development and land partnerships.',
    tagline: 'Redevelopment, done with the residents — not to them.',
    intro:
      'GAJ Infra guides housing societies and landowners through redevelopment from the first committee meeting to the day new keys are handed over. We bring the developer, the approvals and the paperwork together, and keep every member informed at each step.',
    image: 'inSociety',
    gallery: ['inTowersRise', 'inOldStreet', 'inHighRise', 'inBrick'],
    services: [
      { title: "Society redevelopment", text: "For housing societies planning to rebuild: from the tender package to the keys of the new homes." },
      { title: "Joint development", text: "Partnerships between landowners and the group, with clear, fair sharing agreed up front." },
      { title: "Land partnerships", text: "Working with landowners to unlock the full potential of their land." },
    ],
    process: [
      { title: "Tender package", text: "We give your society a tender package as it plans for redevelopment." },
      { title: "Offer agreed", text: "The offer is agreed and the Development Agreement signed." },
      { title: "Plans shared and requests considered", text: "The construction plans are shared with members, and their requests are considered to the best of our efforts." },
      { title: "IOD", text: "The IOD (Intimation of Disapproval), the first municipal approval for the plans, is obtained." },
      { title: "PAAA signed", text: "Each member signs the PAAA (Permanent Alternate Accommodation Agreement) and moves to a temporary home." },
      { title: "CC", text: "The CC (Commencement Certificate) is obtained, so work can begin." },
      { title: "Construction", text: "Construction, with regular updates to the committee and payments to members in agreed phases." },
      { title: "OC and handover", text: "The OC (Occupancy Certificate) is obtained and the new homes are handed over." },
    ],
    promise: 'Every member gets the same information at the same time.',
  },
  {
    slug: 'somtil',
    name: 'Somtil',
    legal: 'Somtil Consultant Pvt Ltd',
    logo: { src: '/img/logo-somtil.webp', w: 844, h: 240 },
    initials: 'S',
    accent: '#3E6B1F',
    accentDeep: '#1A2E0D',
    email: 'somtil2015@gmail.com',
    oneLine: 'DC rules, plans for approval, and legal, arbitration and court matters.',
    tagline: 'Approvals, without the guesswork.',
    intro:
      'Somtil reads the Development Control rules so our clients do not have to. We prepare plans and technical reports, file with the authorities and follow each approval through to the final certificate. Somtil also handles legal work: arbitration, court matters and the legal side of a property or project.',
    image: 'blueprint',
    gallery: ['inSkyline', 'inMarine', 'inEngineers', 'inGreen'],
    services: [
      { title: "DC rules and the new development plan", text: "Consultancy and technical guidance on the DC rules and the new development plan." },
      { title: "Technical services", text: "For building industries, infrastructure works and G.O.M. rules." },
      { title: "Plans for government approval", text: "Guidance on plan details so they are ready for approval." },
      { title: "Legal, arbitration and court matters", text: "Legal work for property and projects, including arbitration and matters before the courts." },
    ],
    process: [
      { title: 'Study', text: 'Title, survey and zoning reviewed against current DC rules.' },
      { title: 'Plan', text: 'Proposal drawings and area statements prepared with the architect.' },
      { title: 'File', text: 'Online submission performed end to end.' },
      { title: 'Follow up', text: 'Queries answered and site inspections attended.' },
      { title: 'Certify', text: 'Approvals and certificates delivered with a clear record.' },
    ],
    promise: 'Clear timelines and no surprises at the approvals counter.',
  },
  {
    slug: 'sucheta-commercial',
    name: 'Sucheta Commercial',
    legal: 'Sucheta Commercial Enterprises LLP',
    logo: { src: '/img/logo-sucheta.webp', w: 919, h: 240 },
    initials: 'SC',
    accent: '#A4532A',
    accentDeep: '#3B1E10',
    email: 'info@scellp.org',
    oneLine: 'Structural and RCC audits, design advice, estimating and costing.',
    tagline: 'Engineering eyes on every slab.',
    intro:
      'Sucheta Commercial keeps construction honest. Our engineers estimate, cost and supervise works on site, and audit existing RCC buildings so societies know exactly what condition their structure is in.',
    image: 'inCrew',
    gallery: ['inFrame', 'inSiteTop', 'inSkyline', 'inOldStreet'],
    services: [
      { title: "Structural and RCC audits", text: "Desk-based audits of a building’s structure and RCC condition." },
      { title: "Structural design advice", text: "For example, whether slabs and columns are correctly sized." },
      { title: "Estimating and costing", text: "Estimates and costing for the work ahead." },
      { title: "Technical advisory", text: "For residential and commercial projects." },
    ],
    process: [
      { title: 'Inspect', text: 'Visual survey and non-destructive testing of the structure.' },
      { title: 'Assess', text: 'Findings classified by urgency with photographs.' },
      { title: 'Estimate', text: 'Quantities and costs for the recommended works.' },
      { title: 'Supervise', text: 'Works checked on site against the specification.' },
      { title: 'Certify', text: 'Completion and stability certificates issued.' },
    ],
    promise: 'Measured, documented, and signed by a qualified engineer.',
  },
  {
    slug: 'vaishnavi-enterprises',
    name: 'Vaishnavi Enterprises',
    legal: 'Vaishnavi Enterprises',
    logo: { src: '/img/logo-vaishnavi.webp', w: 237, h: 240 },
    initials: 'VE',
    accent: '#6E4A63',
    accentDeep: '#2B1A27',
    email: 'vaishentp2015@gmail.com',
    oneLine: 'Civil engineering, feasibility studies, site supervision and PMC (Project Managing Consultant).',
    tagline: 'Sound engineering from the first sketch.',
    intro:
      'Vaishnavi Enterprises brings civil engineering judgement to projects before they commit money. We study feasibility, advise on design and supervise works so that what is built matches what was planned. As a PMC (Project Managing Consultant), we also ensure the project is delivered on time.',
    image: 'inBrickPair',
    gallery: ['inFrame', 'inEngineers', 'inSteel', 'inParel'],
    services: [
      { title: "Site supervision", text: "Work on site, with weekly progress updates." },
      { title: "Feasibility study reports", text: "A clear view of a project before money is committed." },
      { title: "Civil engineering, building and development", text: "Engineering and building work, carried through on site." },
      { title: "Technical project consulting", text: "Technical advice across the life of a project." },
      { title: "Business support and management consultancy", text: "Support with running and managing projects." },
    ],
    process: [
      { title: 'Brief', text: 'Understand the plot, the budget and the goal.' },
      { title: 'Study', text: 'Site, soil and regulatory constraints reviewed.' },
      { title: 'Advise', text: 'Options compared with cost and time.' },
      { title: 'Build', text: 'Works supervised against drawings.' },
      { title: 'Close', text: 'As-built records and handover documents.' },
    ],
    promise: 'Decisions backed by numbers, not hunches.',
  },
  {
    slug: 'nripesh-ventures',
    name: 'Nripesh Ventures',
    legal: 'Nripesh Ventures LLP',
    logo: { src: '/img/logo-nripesh.webp', w: 346, h: 240 },
    initials: 'NV',
    accent: '#86691F',
    accentDeep: '#2E240A',
    email: 'nripeshllp@gmail.com',
    oneLine: 'Property, brokerage and interiors, and consultancy for media and entertainment.',
    tagline: 'The right home, then the right interiors.',
    intro:
      'Nripesh Ventures helps families and businesses buy, sell and lease property across Mumbai, and then make it their own with interiors planned and delivered by one team. It is also a management and technical consultancy to the media and entertainment sectors, including the care and welfare of animals engaged in media productions.',
    image: 'homeLiving',
    gallery: ['homeSwing', 'inPalms', 'homeFamily', 'homeConsole'],
    services: [
      { title: "Buying, selling and leasing", text: "For residential and commercial property and land, with brokerage and property held and leased by the company." },
      { title: "Architectural and interior design", text: "Design for the spaces we help you find." },
      { title: "Media and entertainment consultancy", text: "Management and technical consultancy: strategic advisory, communication guidance, documentation review and regulatory compliance." },
      { title: "Care of animals in media productions", text: "Consultancy and operational oversight for their care, maintenance, housing, feeding, healthcare and welfare." },
      { title: "Standard Operating Procedures (SOPs)", text: "SOPs, formulated and recommended, for the humane handling, enrichment and on-set management of animals." },
      { title: "Veterinary and welfare coordination", text: "Veterinary services, animal welfare experts, diagnostic facilities and care infrastructure, in line with applicable animal welfare laws and regulations." },
    ],
    process: [
      { title: 'Listen', text: 'Budget, location and must-haves noted.' },
      { title: 'Shortlist', text: 'Verified options visited together.' },
      { title: 'Negotiate', text: 'Fair terms agreed with documents checked.' },
      { title: 'Register', text: 'Agreement, stamp duty and registration handled.' },
      { title: 'Move in', text: 'Interiors designed and delivered if needed.' },
    ],
    promise: 'One point of contact from first visit to move-in.',
  },
  {
    slug: 'gaiwal-associates',
    name: 'Gaiwal Associates',
    legal: 'Gaiwal Associates',
    logo: { src: '/img/logo-gaiwal-associates.webp', w: 628, h: 240 },
    initials: 'GA',
    accent: '#8E2C3F',
    accentDeep: '#33101A',
    email: 'gaiwal.associates@gmail.com',
    oneLine: 'Vastu analysis, remedies and Vastu-compliant shortlisting.',
    tagline: 'Spaces in balance.',
    intro:
      'Gaiwal Associates offers Vastu analysis for homes, offices and plots, with practical remedies that rarely need demolition, and helps buyers shortlist properties that are Vastu-compliant from the start.',
    image: 'homeFamily',
    gallery: ['homeDining', 'inHighRise', 'homeSwing', 'homeConsole'],
    services: [
      { title: "Vastu-compliant shortlisting", text: "Flats, bungalows, shops, offices, institutes, hospitals, malls, colleges, factories, land and residential projects." },
      { title: "Vastu analysis and evaluation", text: "A complete analysis of the property." },
      { title: "Vastu remedies", text: "Practical remedies, explained clearly." },
      { title: "Expert guidance and consulting", text: "In-depth consulting when you need it." },
      { title: "Follow-ups", text: "Follow-up visits after the remedies are in place." },
    ],
    process: [
      { title: 'Consult', text: 'Understand the space and your concerns.' },
      { title: 'Study', text: 'Plan and site orientation analysed.' },
      { title: 'Report', text: 'Findings explained in simple terms.' },
      { title: 'Remedy', text: 'Practical corrections suggested.' },
      { title: 'Review', text: 'Follow-up visit after changes.' },
    ],
    promise: 'Practical remedies, explained clearly.',
  },
];

export const getVenture = (slug: string) => ventures.find((v) => v.slug === slug)!;
