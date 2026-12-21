import type { ImgKey } from './images';

// Leadership, as confirmed in "Content for Confirmation". Titles are still marked "to confirm" there.
// Portraits are the client's own (02 Portraits), cropped 4:5 on white.
export const leadership: { name: string; role: string; image: string; bio: string; linkedin?: string }[] = [
  {
    name: 'Sandip Gaiwal',
    role: 'Director & Partner · Strategic Consultant', // CONFIRM title
    image: 'sandip-gaiwal',
    bio: '30+ years in civil engineering, including 20 years as an officer at MCGM. A trusted technical advisor on structural integrity, compliance and setting up new projects.',
  },
  {
    name: 'Jayant Gaiwal',
    role: 'Director', // CONFIRM: of Gaiwal Group, GAJ Infra, or both
    image: 'jayant-gaiwal',
    bio: 'First-Class MEng, University of Exeter. UK experience across structural engineering, construction and commercial real estate (Whitby Wood), and earlier at CBRE Mumbai, now applied to Mumbai’s evolving skyline.',
    linkedin: 'https://www.linkedin.com/in/jayant25',
  },
];

// Partners, as confirmed by the client: names and short introductions, no photos. The legal team
// appears without individual names, as requested.
export const partners: { name: string; firm?: string; text: string }[] = [
  {
    name: 'Ketan Doshi',
    firm: 'SKYFIN Trading & Consultancy',
    text: 'Ketan Doshi served with MCGM from 1995 to 2019, rising to Executive Engineer, and holds an M.Tech from VJTI, Mumbai. With 25+ years in building planning, statutory approvals, redevelopment and project management, his firm SKYFIN delivers complete projects from demolition to handover, with approvals and compliance handled under one roof.',
  },
  {
    name: 'Ram Chitale',
    firm: 'Arconest Consultants LLP',
    text: 'Ram Chitale founded Arconest Consultants in 2014, a Pune-based firm specialising in cost estimation, quantity surveying and project management consultancy (PMC). It prepares detailed estimates, budgets, rate analyses and bill checks across residential, commercial, industrial, institutional and government projects.',
  },
  {
    name: 'Anu & Prashant',
    firm: 'Zero9',
    text: 'Architects Anu and Prashant Chauhan lead Zero9, a design and build studio with 20+ years of award-winning work on luxury homes, penthouses and bespoke interiors. For our clients, it means one team takes a home from concept and space planning to finishes and turnkey handover, so interiors are planned with the building, not added later.',
  },
  {
    name: 'Legal Team',
    text: 'Our legal team brings over 40 years of experience in municipal law, property and redevelopment, co-operative societies and civil litigation, including leadership of MCGM’s legal department. They advise on redevelopment agreements, drafting, conveyancing and compliance, and practise before the Bombay High Court and the Supreme Court of India.',
  },
];

// DEMO team members: replace with real names and portraits.
export const team: { name: string; role: string; venture: string; image: ImgKey }[] = [
  { name: 'Team member', role: 'Head of Approvals', venture: 'Somtil', image: 'p9' },
  { name: 'Team member', role: 'Senior Structural Engineer', venture: 'Sucheta Commercial', image: 'p2' },
  { name: 'Team member', role: 'Redevelopment Manager', venture: 'GAJ Infra', image: 'p8' },
  { name: 'Team member', role: 'Project Engineer', venture: 'Vaishnavi Enterprises', image: 'p3' },
  { name: 'Team member', role: 'Sales & Leasing Lead', venture: 'Nripesh Ventures', image: 'p10' },
  { name: 'Team member', role: 'Vastu Consultant', venture: 'Gaiwal Associates', image: 'p1' },
];

export const partnerTypes = [
  { title: 'Architects', text: 'Design partners who share our respect for DC rules and for the people who will live in the building.' },
  { title: 'Developers', text: 'Developers selected through transparent tenders for redevelopment and joint development projects.' },
  { title: 'Legal advisors', text: 'Advocates for title, agreements and society matters.' },
  { title: 'Structural consultants', text: 'Licensed structural engineers for design, audits and stability certificates.' },
  { title: 'Contractors', text: 'Civil and interiors contractors held to our supervision standards.' },
  { title: 'Lenders', text: 'Banks and NBFCs that finance projects we have studied and supervise.' },
];

// Values and reasons to choose us, as confirmed in "Content for Confirmation".
export const values = [
  { title: 'Integrity first', text: 'Straight advice and fair agreements, with the family name behind every one.' },
  { title: 'Transparency in process', text: 'Plans shared openly with members, and every step put in writing.' },
  { title: 'Hands-on approach', text: 'Directors personally involved from the first drawing to the final handover.' },
];

export const strengths = [
  { title: 'Family-led', text: 'Hands-on involvement from two generations of civil engineers.' },
  { title: 'Rooted in Mumbai', text: 'A strong local network built over decades in the city.' },
  { title: 'Engineering-first', text: 'Structural integrity, compliance and quality in every decision.' },
];

export const whyUs = ['Personalised attention', 'Transparent dealings', 'Faster decision-making', 'A strong local network'];

export const vision = 'Real estate is built on trust as much as it is built on concrete.';
export const mission = 'To create spaces people are proud to own, and relationships that last beyond projects.';
export const quote =
  'As a family-run business, we combine hands-on involvement with a long-term vision, ensuring every project is executed with care, transparency and attention to detail.';
