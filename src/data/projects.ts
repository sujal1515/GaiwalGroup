import type { ImgKey } from './images';

// DEMO PROJECTS. Names, figures and images are placeholders until the client sends project details and renders.
export interface Project {
  slug: string;
  name: string;
  venture: string; // venture slug
  type: string;
  location: string;
  status: 'Completed' | 'Ongoing' | 'Upcoming';
  year: string;
  facts: { label: string; value: string }[];
  image: ImgKey;
  gallery: ImgKey[];
  summary: string;
  body: string[];
  highlights: string[];
}

export const projects: Project[] = [
  {
    slug: 'siddhivinayak-chs',
    name: 'Siddhivinayak CHS',
    venture: 'gaj-infra',
    type: 'Society redevelopment',
    location: 'Andheri West, Mumbai',
    status: 'Ongoing',
    year: '2025 – 2028',
    facts: [
      { label: 'Members', value: '48' },
      { label: 'New building', value: 'G + 22' },
      { label: 'Extra area', value: '+35%' },
    ],
    image: 'aptBuildings',
    gallery: ['towersGroup', 'aptFacade', 'interior1', 'siteAerial'],
    summary: 'A 1970s society of 48 families moving into a 22-storey tower with larger homes and parking.',
    body: [
      'The society approached us after a structural audit flagged their building as needing major repairs. Redevelopment offered more space and a safer home for the same families.',
      'We ran the feasibility, organised the developer tender and negotiated the agreement on the members’ behalf. Construction is now under way with monthly progress reports shared with every member.',
    ],
    highlights: ['Unanimous member consent', 'Rent and corpus secured in agreement', 'Monthly progress reports'],
  },
  {
    slug: 'shanti-kunj',
    name: 'Shanti Kunj',
    venture: 'gaj-infra',
    type: 'Society redevelopment',
    location: 'Vile Parle East, Mumbai',
    status: 'Completed',
    year: '2019 – 2023',
    facts: [
      { label: 'Members', value: '32' },
      { label: 'New building', value: 'G + 14' },
      { label: 'Handover', value: 'On time' },
    ],
    image: 'aptFacade',
    gallery: ['aptBlue', 'interior2', 'buildingSky', 'whiteBuilding'],
    summary: 'Thirty-two families rehoused in a modern 14-storey building, handed over on schedule.',
    body: [
      'A low-rise society on a narrow plot. Careful planning under the DC rules unlocked enough area for larger flats and a stilt car park.',
      'Members received possession on the agreed date with their society re-formed in the new building.',
    ],
    highlights: ['Handed over on schedule', 'Stilt parking for every member', 'OC received before possession'],
  },
  {
    slug: 'gaiwal-heights',
    name: 'Gaiwal Heights',
    venture: 'gaj-infra',
    type: 'Joint development',
    location: 'Borivali West, Mumbai',
    status: 'Upcoming',
    year: '2026 onwards',
    facts: [
      { label: 'Plot', value: '1.2 acres' },
      { label: 'Towers', value: '2' },
      { label: 'Homes', value: '180' },
    ],
    image: 'towersGroup',
    gallery: ['towerUp', 'villaPool', 'interior3', 'cityDusk'],
    summary: 'A joint development of two residential towers with landscaped podium amenities.',
    body: [
      'A landowner partnership structured by GAJ Infra, with approvals led by Somtil and engineering oversight from Vaishnavi Enterprises.',
      'Design is in progress. Renders and details will be published once approvals are in place.',
    ],
    highlights: ['Three group companies on one project', 'Podium garden and clubhouse', 'Designed for natural light'],
  },
  {
    slug: 'harbour-view-commercial',
    name: 'Harbour View Commercial',
    venture: 'somtil',
    type: 'Plan approvals',
    location: 'Chembur, Mumbai',
    status: 'Completed',
    year: '2022 – 2024',
    facts: [
      { label: 'Built-up', value: '85,000 sq ft' },
      { label: 'Approvals', value: '11 NOCs' },
      { label: 'Use', value: 'Commercial' },
    ],
    image: 'reflections',
    gallery: ['office', 'officeEmpty', 'towerUp', 'blueprint'],
    summary: 'Full approvals for an eight-storey commercial building, from IOD to occupation certificate.',
    body: [
      'Somtil handled the DCPR study, proposal drawings and every NOC required for a mixed office and retail building.',
      'The occupation certificate was received within the developer’s planned window.',
    ],
    highlights: ['IOD to OC managed in-house', 'Fire and environment NOCs', 'Area statements for lenders'],
  },
  {
    slug: 'sai-ashirwad-audit',
    name: 'Sai Ashirwad CHS',
    venture: 'sucheta-commercial',
    type: 'Structural audit & repairs',
    location: 'Malad West, Mumbai',
    status: 'Completed',
    year: '2024',
    facts: [
      { label: 'Wings', value: '3' },
      { label: 'Flats', value: '96' },
      { label: 'Repairs', value: '7 months' },
    ],
    image: 'siteWorkers',
    gallery: ['siteAerial', 'aptBlue', 'blueprintHands', 'aptFacade'],
    summary: 'A structural audit and seven-month repair programme that extended a 30-year-old building’s life.',
    body: [
      'Our audit graded each wing by urgency so the society could plan repairs within its budget.',
      'We then specified, tendered and supervised the works, issuing a stability certificate on completion.',
    ],
    highlights: ['Non-destructive testing', 'Repairs in occupied building', 'Stability certificate issued'],
  },
  {
    slug: 'laxmi-niwas',
    name: 'Laxmi Niwas',
    venture: 'vaishnavi-enterprises',
    type: 'Feasibility & supervision',
    location: 'Thane West',
    status: 'Ongoing',
    year: '2025 – 2027',
    facts: [
      { label: 'Plot', value: '2,400 sq m' },
      { label: 'Building', value: 'G + 12' },
      { label: 'Role', value: 'Owner’s engineer' },
    ],
    image: 'buildingSky',
    gallery: ['whiteBuilding', 'siteAerial', 'interior1', 'house'],
    summary: 'Feasibility and independent site supervision for a family-owned residential building.',
    body: [
      'The owners wanted a clear answer on what their plot could support before speaking to contractors.',
      'Our engineers now supervise the build on their behalf, checking quality at every pour.',
    ],
    highlights: ['Feasibility before commitment', 'Independent quality checks', 'Weekly owner reports'],
  },
];

export const getProject = (slug: string) => projects.find((p) => p.slug === slug)!;
export const projectsFor = (venture: string) => projects.filter((p) => p.venture === venture);
