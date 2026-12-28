// What the admin panel can edit, and the rules each value must meet. Used by the editor in the browser
// (to draw the form) and by the server (to check what is saved), so it holds no server code.

export type Field =
  | { type: 'text' | 'textarea' | 'heading' | 'email' | 'url' | 'color' | 'image' | 'date'; label: string; help?: string; required?: boolean; max?: number; pattern?: string; patternHint?: string; readonly?: boolean }
  | { type: 'number'; label: string; help?: string; min?: number; max?: number }
  | { type: 'bool'; label: string; help?: string }
  | { type: 'object'; label: string; help?: string; fields: Record<string, Field> }
  | { type: 'list'; label: string; help?: string; item: Field; min?: number; max?: number; fixed?: boolean; noun?: string; title?: string };

export interface Doc { title: string; blurb: string; preview: string; field: Extract<Field, { type: 'object' }> }

const text = (label: string, o: object = {}): Field => ({ type: 'text', label, required: true, max: 160, ...o } as Field);
const area = (label: string, o: object = {}): Field => ({ type: 'textarea', label, required: true, max: 1200, ...o } as Field);
const heading = (label: string, o: object = {}): Field => ({ type: 'heading', label, required: true, max: 160, ...o } as Field);
const image = (label: string, o: object = {}): Field => ({ type: 'image', label, required: true, ...o } as Field);
const object = (label: string, fields: Record<string, Field>, help?: string) => ({ type: 'object' as const, label, fields, help });
const list = (label: string, noun: string, item: Field, o: object = {}): Field => ({ type: 'list', label, noun, item, max: 40, ...o } as Field);
const titled = (label: string, noun: string, o: object = {}) =>
  list(label, noun, object(noun, { title: text('Title'), text: area('Text') }), { title: 'title', ...o });
const pageCopy = (label: string) =>
  object(label, {
    heading: heading('Page heading'),
    lead: area('Opening paragraph', { max: 500 }),
    title: text('Title in search results', { max: 70 }),
    description: area('Description in search results', { max: 200, help: 'About 150 characters reads best.' }),
  });

export const docs: Record<string, Doc> = {
  site: {
    title: 'Company details', blurb: 'Phone, email, address, hours, headline and social links', preview: '/contact',
    field: object('Company details', {
      headline: text('Slogan', { help: 'The large line on the home page film. The last word takes the accent style.' }),
      tagline: text('Line under the slogan', { max: 200 }),
      intro: area('Short introduction', { max: 400, help: 'Used by search engines on pages without their own description.' }),
      email: { type: 'email', label: 'Main email shown on the site', required: true },
      phoneDisplay: text('Phone', { pattern: '^\\+?[\\d ()-]{8,20}$', patternHint: 'Use digits and spaces, such as +91 93214 67834.' }),
      whatsapp: text('WhatsApp number', { pattern: '^\\d{10,15}$', patternHint: 'Digits only, with the country code.', help: 'Digits only, with the country code.' }),
      address: list('Office address', 'line', text('Line'), { min: 1, max: 6 }),
      mapQuery: text('Place shown on the map', { help: 'What you would type into Google Maps.' }),
      hours: text('Office hours'),
      linkedin: { type: 'url', label: 'LinkedIn page', help: 'Leave empty to hide.' },
      instagram: { type: 'url', label: 'Instagram page', help: 'Leave empty to hide.' },
    }),
  },
  home: {
    title: 'Home page', blurb: 'Story chapters, figures, legacy text and the photo strip', preview: '/',
    field: object('Home page', {
      story: titled('Scroll story', 'chapter', { fixed: true, item: object('chapter', { title: heading('Heading'), text: area('Text', { max: 400 }) }), help: 'Always five chapters, timed to the film.' }),
      legacy: area('Our legacy statement', { max: 1500 }),
      legacyNote: area('Note under the statement', { max: 400 }),
      stats: list('Figures', 'figure', object('figure', { value: { type: 'number', label: 'Number', min: 0, max: 1e9 }, suffix: text('After the number', { required: false, max: 6 }), label: text('Label', { max: 60 }) }), { min: 1, max: 4, title: 'label' }),
      projectsHeading: heading('Projects heading'), projectsNote: area('Projects note', { max: 300 }),
      galleryTop: list('Photo strip, top row', 'photo', image('Photo'), { min: 3, max: 12 }),
      galleryBottom: list('Photo strip, bottom row', 'photo', image('Photo'), { min: 3, max: 12 }),
      leadershipHeading: heading('Leadership heading'), leadershipText: area('Leadership text', { max: 600 }),
      partnerHeading: heading('Partner heading'), partnerText: area('Partner text', { max: 300 }),
      description: area('Description in search results', { max: 220 }),
    }),
  },
  projects: {
    title: 'Projects', blurb: 'Pictures and locations', preview: '/projects',
    field: object('Projects', {
      projects: list('Projects', 'project', object('project', {
        image: image('Picture'),
        location: text('Location', { max: 80, help: 'Such as “Baner, Pune”.' }),
        standby: { type: 'bool', label: 'Hold back: keep it here, off the site' },
      }), { min: 1, title: 'location', help: 'The site shows the picture and location only, labelled “Artist’s impression”. Bandra and Sanpada are confidential: add no names.' }),
    }),
  },
  ventures: {
    title: 'Companies', blurb: 'The six company pages: services, process, emails and colours', preview: '/ventures/gaj-infra',
    field: object('Companies', {
      ventures: list('Companies', 'company', object('company', {
        slug: text('Page address', { readonly: true }),
        name: text('Name', { max: 60 }), legal: text('Legal name'), initials: text('Initials', { max: 4 }),
        email: { type: 'email', label: 'Email', required: true },
        oneLine: text('What it does, in one line', { max: 200 }), tagline: text('Tagline'), intro: area('Introduction'), promise: text('Promise', { max: 200 }),
        image: image('Main photo'), gallery: list('“On site” photos', 'photo', image('Photo'), { min: 4, max: 4, fixed: true }),
        services: titled('Services', 'service', { min: 1, max: 12 }), process: titled('Process', 'step', { min: 2, max: 10 }),
        accent: { type: 'color', label: 'Accent colour', required: true, help: 'Keep it dark enough to read on white.' },
        accentDeep: { type: 'color', label: 'Dark background colour', required: true },
      }), { fixed: true, title: 'name' }),
    }),
  },
  people: {
    title: 'People and values', blurb: 'Leadership, partners, vision, mission and values', preview: '/about/leadership',
    field: object('People and values', {
      leadership: list('Leadership', 'person', object('person', { name: text('Name'), role: text('Title'), image: image('Portrait'), bio: area('Biography'), linkedin: { type: 'url', label: 'LinkedIn' } }), { min: 1, max: 8, title: 'name' }),
      partners: list('Partners', 'partner', object('partner', { name: text('Name'), firm: text('Firm', { required: false }), text: area('Introduction') }), { min: 1, title: 'name' }),
      vision: area('Vision', { max: 300 }), mission: area('Mission', { max: 300 }), quote: area('Family quote', { max: 500 }),
      values: titled('Values', 'value', { min: 1, max: 6 }),
      whyUs: list('Why choose us', 'reason', text('Reason', { max: 60 }), { min: 1, max: 8 }),
    }),
  },
  about: {
    title: 'Our story', blurb: 'The story on the About page', preview: '/about',
    field: object('Our story', { statement: heading('Opening statement', { max: 400 }), storyLeft: area('Left column'), storyRight: area('Right column') }),
  },
  careers: {
    title: 'Careers', blurb: 'Open roles and why people join', preview: '/careers',
    field: object('Careers', {
      roles: list('Open roles', 'role', object('role', {
        title: text('Job title', { max: 100 }), venture: text('Company'), location: text('Location'), type: text('Type', { help: 'Such as “Full time”.' }), experience: text('Experience', { help: 'Such as “2–5 years”.' }),
        summary: area('Summary'), posted: { type: 'date', label: 'Date posted', help: 'Shown to Google Jobs.' },
      }), { title: 'title', help: 'With no roles, the page invites CVs. After adding one, change the note below and the Careers opening paragraph under Page headings.' }),
      applyNote: area('Note beside the application form', { max: 400 }),
      perks: titled('Why Gaiwal Group', 'reason', { min: 1, max: 6 }),
    }),
  },
  partner: {
    title: 'Partner page', blurb: 'The ways to work together', preview: '/partner',
    field: object('Partner page', { opportunities: titled('Opportunities', 'opportunity', { min: 1, max: 6 }) }),
  },
  amenities: {
    title: 'Amenities', blurb: 'The 3D gallery on the home page', preview: '/#amenities',
    field: object('Amenities', { amenities: list('Amenities', 'amenity', object('amenity', { name: text('Name', { max: 40 }), line: text('Line', { max: 80 }), img: image('Photo', { help: 'Landscape, 16:10.' }) }), { min: 3, max: 12, title: 'name' }) }),
  },
  pages: {
    title: 'Page headings and SEO', blurb: 'Headings, opening text and search results for each page', preview: '/about',
    field: object('Page headings and SEO', {
      about: pageCopy('About'), leadership: pageCopy('Leadership'), people: pageCopy('People and partners'), projects: pageCopy('Projects'),
      partner: pageCopy('Partner with us'), careers: pageCopy('Careers'), contact: pageCopy('Contact'),
    }),
  },
};

export const IMAGE_KEY = /^(m:[\w-]{1,40}:\d{1,2}(\.\d{1,4})?:\d{2,4}(,\d{2,4}){0,5}|[A-Za-z0-9-]{1,60})$/;

export type Errors = Record<string, string>; // "projects.2.location" -> message

/** Checks a value against its field and returns a clean copy: unknown keys are dropped, text is trimmed. */
export function clean(f: Field, v: unknown, path: string, errors: Errors, imageExists: (key: string) => boolean = () => true): unknown {
  const at = (k: string | number) => (path ? `${path}.${k}` : String(k));
  switch (f.type) {
    case 'object': {
      const o = v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {};
      return Object.fromEntries(Object.entries(f.fields).map(([k, g]) => [k, clean(g, Object.hasOwn(o, k) ? o[k] : undefined, at(k), errors, imageExists)]));
    }
    case 'list': {
      const a = Array.isArray(v) ? v : [];
      if (f.min && a.length < f.min) errors[path] = `Add at least ${f.min}.`;
      if (f.max && a.length > f.max) { errors[path] = `No more than ${f.max}.`; return []; }
      return a.map((x, i) => clean(f.item, x, at(i), errors, imageExists));
    }
    case 'bool':
      return v === true;
    case 'number': {
      if (typeof v !== 'number' || !Number.isFinite(v) || v < (f.min ?? -Infinity) || v > (f.max ?? Infinity)) { errors[path] = 'Enter a number.'; return 0; }
      return v;
    }
    default: {
      const s = typeof v === 'string' ? v.replace(/\r\n/g, '\n').trim() : '';
      if (!s) { if (f.required) errors[path] = 'This is required.'; return ''; }
      const max = f.max ?? 300;
      if (s.length > max) errors[path] = `Keep it under ${max} characters.`;
      else if (f.type === 'email' && !/^[^\s@<>"',;?&]+@[^\s@<>"',;?&]+\.[^\s@<>"',;?&]+$/.test(s)) errors[path] = 'Enter a valid email address.';
      else if (f.type === 'url' && !/^https:\/\/[^\s"<>]+$/.test(s)) errors[path] = 'Enter a full link starting with https://';
      else if (f.type === 'color' && !/^#[0-9a-f]{6}$/i.test(s)) errors[path] = 'Enter a colour such as #2F5FD0.';
      else if (f.type === 'date' && !/^\d{4}-\d{2}-\d{2}$/.test(s)) errors[path] = 'Enter a date.';
      else if (f.type === 'image' && (!IMAGE_KEY.test(s) || !imageExists(s))) errors[path] = 'Choose a picture.';
      else if (f.pattern && !new RegExp(f.pattern).test(s)) errors[path] = f.patternHint ?? 'Check this value.';
      return s;
    }
  }
}
