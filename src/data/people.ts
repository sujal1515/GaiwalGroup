import type { ImgKey } from './images';

// Leadership names come from the brief; titles and bios need the client's confirmation.
// Portraits are DEMO images until the client's photos arrive.
export const leadership: { name: string; role: string; image: ImgKey; bio: string }[] = [
  {
    name: 'Sandip Gaiwal',
    role: 'Director', // CONFIRM title
    image: 'p6',
    bio: 'Sandip leads the group’s direction and its relationships with societies, landowners and partners. He sets the standard the six companies work to: clear advice, fair agreements and work that lasts.',
  },
  {
    name: 'Jayant Gaiwal',
    role: 'Director', // CONFIRM title
    image: 'p7',
    bio: 'Jayant runs day-to-day operations across the ventures, from approvals and engineering to client service, and is the first point of contact for new partnerships.',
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

export const values = [
  { title: 'Family first', text: 'We are a family business, and we treat a society’s families the way we would want ours treated.' },
  { title: 'Plain answers', text: 'Reports and agreements explained in words people understand, before anyone signs.' },
  { title: 'One roof', text: 'Approvals, engineering, redevelopment and property services work together, not in silos.' },
  { title: 'Built to last', text: 'We judge our work by how the building stands in thirty years, not by how it looks at handover.' },
];
