// Open roles. None for now (client, Dec 2026): the Careers page invites CVs instead. Roles can be
// added here later (and from the admin panel), in this shape:
export interface Role { title: string; venture: string; location: string; type: string; experience: string; summary: string; posted?: string }
export const roles: Role[] = [];

/* Earlier demo openings, kept for the shape:
[
  {
    title: 'Site Engineer (Civil)',
    venture: 'Sucheta Commercial',
    location: 'Mumbai, on site',
    type: 'Full time',
    experience: '2–5 years',
    summary: 'Supervise RCC works, maintain quality records and report progress to clients.',
  },
  {
    title: 'Liaison Executive — Approvals',
    venture: 'Somtil',
    location: 'Mumbai',
    type: 'Full time',
    experience: '3+ years',
    summary: 'Follow building proposals through the municipal approval process and coordinate NOCs.',
  },
  {
    title: 'Redevelopment Associate',
    venture: 'GAJ Infra',
    location: 'Mumbai',
    type: 'Full time',
    experience: '1–3 years',
    summary: 'Support society meetings, documentation and developer coordination.',
  },
  {
    title: 'Sales & Leasing Associate',
    venture: 'Nripesh Ventures',
    location: 'Mumbai',
    type: 'Full time',
    experience: '1+ years',
    summary: 'Work with buyers, sellers and tenants from first visit to registration.',
  },
];
*/
