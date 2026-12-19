import type { ImgKey } from './images';

export interface Venture {
  slug: string;
  name: string;
  legal: string;
  initials: string;
  accent: string; // brand accent, passes 4.5:1 on ivory
  accentDeep: string; // hero background
  email: string;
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
    initials: 'GAJ',
    accent: '#2F5FD0',
    accentDeep: '#12265A',
    email: 'gajinfra@gaiwalgroup.com',
    oneLine: 'Society redevelopment, joint development and land partnerships.',
    tagline: 'Redevelopment, done with the residents — not to them.',
    intro:
      'GAJ Infra guides housing societies and landowners through redevelopment from the first committee meeting to the day new keys are handed over. We bring the developer, the approvals and the paperwork together, and keep every member informed at each step.',
    image: 'aptBuildings',
    gallery: ['towersGroup', 'aptFacade', 'siteAerial', 'buildingSky'],
    services: [
      { title: 'Society redevelopment', text: 'Feasibility, tender, developer selection and member agreements for old CHS buildings.' },
      { title: 'Joint development', text: 'Structured partnerships between landowners and developers with clear, fair sharing.' },
      { title: 'Land partnerships', text: 'Title review, valuation and deal structuring for land parcels across Mumbai and MMR.' },
      { title: 'Project management consultancy', text: 'Independent oversight of timelines, quality and the developer’s commitments.' },
    ],
    process: [
      { title: 'Feasibility', text: 'Site survey, FSI study and a plain-language report for the committee.' },
      { title: 'Consent & tender', text: 'Member meetings, consent collection and a transparent developer tender.' },
      { title: 'Agreements', text: 'Development agreement, PAAA and individual member agreements.' },
      { title: 'Approvals & build', text: 'IOD, CC and construction tracked against an agreed schedule.' },
      { title: 'Handover', text: 'OC, possession and society formation in the new building.' },
    ],
    promise: 'Every member gets the same information at the same time.',
  },
  {
    slug: 'somtil',
    name: 'Somtil',
    legal: 'Somtil Consultant Pvt Ltd',
    initials: 'S',
    accent: '#3E6B1F',
    accentDeep: '#1A2E0D',
    email: 'somtil@gaiwalgroup.com',
    oneLine: 'DC rules, plan approvals, technical reports and government approvals.',
    tagline: 'Approvals, without the guesswork.',
    intro:
      'Somtil reads the Development Control rules so our clients do not have to. We prepare plans and technical reports, file with the authorities and follow each approval through to the final certificate.',
    image: 'blueprint',
    gallery: ['blueprintHands', 'office', 'whiteArch', 'reflections'],
    services: [
      { title: 'DCPR advisory', text: 'FSI, TDR and premium calculations under DCPR 2034 and local rules.' },
      { title: 'Plan approvals', text: 'Building proposals, amended plans, IOD, CC and OC applications.' },
      { title: 'Technical reports', text: 'Feasibility reports, area statements and compliance notes for banks and societies.' },
      { title: 'Government approvals', text: 'NOCs from fire, environment, tree authority and other departments.' },
    ],
    process: [
      { title: 'Study', text: 'Title, survey and zoning reviewed against current DC rules.' },
      { title: 'Plan', text: 'Proposal drawings and area statements prepared with the architect.' },
      { title: 'File', text: 'Online submission and scrutiny-fee payments managed end to end.' },
      { title: 'Follow up', text: 'Queries answered and site inspections attended.' },
      { title: 'Certify', text: 'Approvals and certificates delivered with a clear record.' },
    ],
    promise: 'Clear timelines and no surprises at the approvals counter.',
  },
  {
    slug: 'sucheta-commercial',
    name: 'Sucheta Commercial',
    legal: 'Sucheta Commercial Enterprises LLP',
    initials: 'SC',
    accent: '#A4532A',
    accentDeep: '#3B1E10',
    email: 'sucheta@gaiwalgroup.com',
    oneLine: 'Site supervision, estimating and costing, RCC and structural audits.',
    tagline: 'Engineering eyes on every slab.',
    intro:
      'Sucheta Commercial keeps construction honest. Our engineers estimate, cost and supervise works on site, and audit existing RCC buildings so societies know exactly what condition their structure is in.',
    image: 'siteWorkers',
    gallery: ['siteAerial', 'blueprintHands', 'aptFacade', 'towerUp'],
    services: [
      { title: 'Site supervision', text: 'Daily quality checks, material testing and progress reports.' },
      { title: 'Estimating & costing', text: 'Bill of quantities, rate analysis and cost control for owners and societies.' },
      { title: 'Structural audits', text: 'Mandatory and voluntary audits of RCC buildings with repair recommendations.' },
      { title: 'Repair supervision', text: 'Specification, tendering and supervision of structural repairs.' },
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
    legal: 'Vaishnavi Enterprises (Partnership)',
    initials: 'VE',
    accent: '#6E4A63',
    accentDeep: '#2B1A27',
    email: 'vaishnavi@gaiwalgroup.com',
    oneLine: 'Civil engineering, feasibility studies, site supervision and consulting.',
    tagline: 'Sound engineering from the first sketch.',
    intro:
      'Vaishnavi Enterprises brings civil engineering judgement to projects before they commit money. We study feasibility, advise on design and supervise works so that what is built matches what was planned.',
    image: 'siteAerial',
    gallery: ['blueprint', 'siteWorkers', 'buildingSky', 'whiteBuilding'],
    services: [
      { title: 'Feasibility studies', text: 'Technical and financial feasibility for plots, redevelopment and new builds.' },
      { title: 'Civil engineering', text: 'Design coordination, drawings review and value engineering.' },
      { title: 'Site supervision', text: 'Independent engineers on site for owners and investors.' },
      { title: 'Consulting', text: 'Second opinions on contracts, specifications and claims.' },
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
    initials: 'NV',
    accent: '#86691F',
    accentDeep: '#2E240A',
    email: 'nripesh@gaiwalgroup.com',
    oneLine: 'Buying, selling, leasing, brokerage and interiors.',
    tagline: 'The right home, then the right interiors.',
    intro:
      'Nripesh Ventures helps families and businesses buy, sell and lease property across Mumbai, and then make it their own with interiors planned and delivered by one team.',
    image: 'interior1',
    gallery: ['interior2', 'interior3', 'houseKey', 'villa'],
    services: [
      { title: 'Buying & selling', text: 'Verified listings, price guidance and support through registration.' },
      { title: 'Leasing', text: 'Residential and commercial leasing with clean leave-and-licence paperwork.' },
      { title: 'Brokerage', text: 'Transparent brokerage for owners, buyers and tenants.' },
      { title: 'Interiors', text: 'Design and turnkey interiors for homes and offices.' },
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
    legal: 'Gaiwal Associates (Sole proprietorship)',
    initials: 'GA',
    accent: '#8E2C3F',
    accentDeep: '#33101A',
    email: 'associates@gaiwalgroup.com',
    oneLine: 'Vastu analysis, remedies and Vastu-compliant shortlisting.',
    tagline: 'Spaces in balance.',
    intro:
      'Gaiwal Associates offers Vastu analysis for homes, offices and plots, with practical remedies that rarely need demolition, and helps buyers shortlist properties that are Vastu-compliant from the start.',
    image: 'interior3',
    gallery: ['interior1', 'villaNight', 'house', 'interior2'],
    services: [
      { title: 'Vastu analysis', text: 'Directional study of plots, plans and existing spaces.' },
      { title: 'Remedies', text: 'Practical, non-structural corrections for existing homes and offices.' },
      { title: 'Plan review', text: 'Vastu guidance on new layouts before construction.' },
      { title: 'Compliant shortlisting', text: 'Property shortlists checked for Vastu before you visit.' },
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
