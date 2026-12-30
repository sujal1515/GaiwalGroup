// What the admin panel can edit, and the rules each value must meet. Used by the editor in the browser
// (to draw the form) and by the server (to check what is saved), so it holds no server code.
import { LINK, cleanRich, emptyRich, plain } from './rich.ts';

type Text = { label: string; help?: string; required?: boolean; max?: number; pattern?: string; patternHint?: string };
export type ObjectField = { type: 'object'; label: string; help?: string; ui?: 'seo'; fields: Record<string, Field> };
export type Field =
  | ({ type: 'text' | 'textarea' | 'heading' | 'email' | 'url' | 'link' | 'color' | 'date' } & Text)
  | { type: 'media'; label: string; help?: string; required?: boolean; accept: MediaKind[] }
  | { type: 'rich'; label: string; help?: string; required?: boolean }
  | { type: 'select'; label: string; help?: string; options: Record<string, string> }
  | { type: 'number'; label: string; help?: string; min?: number; max?: number }
  | { type: 'bool'; label: string; help?: string }
  | ObjectField
  | { type: 'list'; label: string; help?: string; item: Field; min?: number; max?: number; fixed?: boolean; noun?: string; title?: string }
  | { type: 'blocks'; label: string; help?: string; kinds: Record<string, ObjectField>; max?: number };
/** image: a photo kept in several sizes. video: an MP4 or WebM. file: an icon or drawing kept exactly as it is. */
export type MediaKind = 'image' | 'video' | 'file';

export interface Doc {
  title: string; blurb: string; group: 'Pages' | 'Shared content' | 'Whole site'; icon: string;
  preview: string; // the page that shows it
  field: ObjectField;
  sections?: [title: string, keys: string[]][]; // how the form is divided; anything left out comes last
}

const text = (label: string, o: object = {}): Field => ({ type: 'text', label, required: true, max: 160, ...o } as Field);
const small = (label: string, o: object = {}): Field => text(label, { max: 60, ...o });
const area = (label: string, o: object = {}): Field => ({ type: 'textarea', label, required: true, max: 1200, ...o } as Field);
const heading = (label: string, o: object = {}): Field => ({ type: 'heading', label, required: true, max: 160, ...o } as Field);
const image = (label: string, o: object = {}): Field => ({ type: 'media', accept: ['image'], label, required: true, ...o } as Field);
const video = (label: string, o: object = {}): Field => ({ type: 'media', accept: ['video'], label, required: true, ...o } as Field);
const link = (label: string, o: object = {}): Field => ({ type: 'link', label, required: true, max: 300, help: 'A page, such as /contact, or a full address starting with https://', ...o } as Field);
const bool = (label: string, help?: string): Field => ({ type: 'bool', label, help });
const object = (label: string, fields: Record<string, Field>, help?: string): ObjectField => ({ type: 'object', label, fields, help });
const list = (label: string, noun: string, item: Field, o: object = {}): Field => ({ type: 'list', label, noun, item, max: 40, ...o } as Field);
const titled = (label: string, noun: string, o: object = {}) => list(label, noun, object(noun, { title: text('Title'), text: area('Text') }), { title: 'title', ...o });
const links = (label: string, o: object = {}) => list(label, 'link', object('link', { label: small('Text'), href: link('Goes to') }), { title: 'label', min: 1, max: 12, ...o });

const seo = {
  title: text('Title in search results', { max: 70 }),
  description: area('Description in search results', { max: 220, help: 'About 150 characters reads best.' }),
  image: image('Picture when shared', { required: false, help: 'Shown on WhatsApp, LinkedIn and others. Empty uses the site’s own.' }),
  noindex: bool('Hide this page from search engines'),
};
const pageHead = (label: string): ObjectField => ({ type: 'object', label, ui: 'seo', fields: { heading: heading('Page heading'), lead: area('Opening paragraph', { max: 500 }), ...seo } });
const crumb = small('Page name', { help: 'Used in the trail at the top of the page.' });
const legalPage = (label: string): ObjectField => ({
  type: 'object', label, ui: 'seo',
  fields: { title: text('Page title'), updated: small('Last updated', { help: 'Such as “December 2026”.' }), description: area('Description in search results', { max: 220 }), body: { type: 'rich', label: 'Text', required: true, help: '{companies} and {email} are filled in from Company details and Companies.' } },
});

const SLUG = '^[a-z0-9]+(-[a-z0-9]+)*$';
const TAKEN = ['about', 'admin', 'api', 'careers', 'contact', 'cookies', 'media', 'partner', 'privacy', 'projects', 'terms', 'ventures', 'tex', '404', 'index'];

const blocks: Record<string, ObjectField> = {
  text: object('Text', { body: { type: 'rich', label: 'Text', required: true } }),
  picture: object('Picture', { image: image('Picture'), caption: text('Caption', { required: false }), wide: bool('Fill the width of the page') }),
  split: object('Picture beside text', { image: image('Picture'), heading: heading('Heading'), body: { type: 'rich', label: 'Text', required: true }, flip: bool('Picture on the right') }),
  cards: object('Cards', { heading: heading('Heading', { required: false }), items: titled('Cards', 'card', { min: 1, max: 12 }) }),
  gallery: object('Gallery', { heading: heading('Heading', { required: false }), photos: list('Photos', 'photo', image('Photo'), { min: 2, max: 24 }) }),
  film: object('Film', { film: video('Film'), still: image('Picture before it plays', { required: false }), caption: text('Caption', { required: false }) }),
  quote: object('Quote', { quote: area('Quote', { max: 500 }), by: text('Who said it', { required: false }) }),
  faq: object('Questions and answers', { heading: heading('Heading', { required: false }), items: titled('Questions', 'question', { min: 1, max: 30 }) }),
  cta: object('Call to action', { heading: heading('Heading'), text: area('Text', { required: false, max: 300 }), button: small('Button'), href: link('Goes to') }),
  form: object('Enquiry form', { heading: heading('Heading'), text: area('Text', { required: false, max: 400 }), form: { type: 'select', label: 'Form', options: { contact: 'General enquiry', partner: 'Partnership proposal' } } }),
};

export const docs: Record<string, Doc> = {
  home: {
    title: 'Home', blurb: 'Film text, story, figures, photo strip and map', group: 'Pages', icon: 'home', preview: '/',
    field: object('Home', {
      heroEyebrow: small('Small line above the slogan'), heroButton: small('First button'), heroButton2: small('Second button'), heroScroll: small('Scroll hint'),
      story: { type: 'list', label: 'Chapters', noun: 'chapter', fixed: true, min: 5, max: 5, title: 'title', item: object('chapter', { title: heading('Heading'), text: area('Text', { max: 400 }) }), help: 'Always five chapters, timed to the film.' },
      storyScroll: small('Scroll hint'), storyButton: small('First button at the end'), storyButton2: small('Second button at the end'),
      legacyEyebrow: small('Small line above'), legacy: area('Our legacy statement', { max: 1500 }), legacyNote: area('Note under the statement', { max: 400 }), legacyLink: small('Link to About'),
      stats: list('Figures', 'figure', object('figure', { value: { type: 'number', label: 'Number', min: 0, max: 1e9 }, suffix: text('After the number', { required: false, max: 6 }), label: small('Label') }), { min: 1, max: 4, title: 'label' }),
      projectsEyebrow: small('Small line above'), projectsHeading: heading('Heading'), projectsNote: area('Note', { max: 300 }), projectsLink: small('Link to Projects'),
      galleryEyebrow: small('Small line above'), galleryHeading: heading('Heading'),
      galleryTop: list('Top row', 'photo', image('Photo'), { min: 3, max: 12 }), galleryBottom: list('Bottom row', 'photo', image('Photo'), { min: 3, max: 12 }),
      leadershipEyebrow: small('Small line above'), leadershipHeading: heading('Heading'), leadershipText: area('Text', { max: 600 }), leadershipLink: small('Link to Leadership'),
      map: object('Map labels', { homeName: small('Home place'), homeNote: small('Under it'), awayName: small('Other place'), awayNote: small('Under it'), caption: small('Line under the map starts with'), near: small('Second city'), far: small('Third city'), sea: small('Sea') }),
      partnerEyebrow: small('Small line above'), partnerHeading: heading('Heading'), partnerText: area('Text', { max: 300 }), partnerButton: small('Button'),
      ...seo, title: text('Title in search results', { max: 70, required: false, help: 'Empty uses the company name and slogan.' }),
    }, 'The slogan is under Company details, the two films under Brand and films, and the projects under Projects.'),
    sections: [
      ['Opening film', ['heroEyebrow', 'heroButton', 'heroButton2', 'heroScroll']], ['Scroll story', ['story', 'storyScroll', 'storyButton', 'storyButton2']],
      ['Our legacy', ['legacyEyebrow', 'legacy', 'legacyNote', 'legacyLink', 'stats']], ['Projects', ['projectsEyebrow', 'projectsHeading', 'projectsNote', 'projectsLink']],
      ['Photo strip', ['galleryEyebrow', 'galleryHeading', 'galleryTop', 'galleryBottom']], ['Leadership and map', ['leadershipEyebrow', 'leadershipHeading', 'leadershipText', 'leadershipLink', 'map']],
      ['Partner with us', ['partnerEyebrow', 'partnerHeading', 'partnerText', 'partnerButton']], ['Search and sharing', ['title', 'description', 'image', 'noindex']],
    ],
  },
  about: {
    title: 'About', blurb: 'Our story, vision, values and why people choose us', group: 'Pages', icon: 'book', preview: '/about',
    field: object('About', {
      page: pageHead('Heading and search'), label: crumb,
      storyEyebrow: small('Small line above'), statement: heading('Opening statement', { max: 400 }), storyLeft: area('Left column'), storyRight: area('Right column'),
      visionLabel: small('Vision label'), missionLabel: small('Mission label'),
      groupEyebrow: small('Small line above'), groupHeading: heading('Heading'), groupNote: area('Note', { max: 400 }),
      valuesEyebrow: small('Small line above'), valuesHeading: heading('Heading'),
      whyEyebrow: small('Small line above'), whyHeading: heading('Heading'), quoteBy: small('Name under the family quote'),
      leadershipLabel: small('First link, small line'), leadershipText: small('First link'), leadershipImage: image('First link, picture'),
      peopleLabel: small('Second link, small line'), peopleText: small('Second link'), peopleImage: image('Second link, picture'),
    }, 'The vision, mission, values and family quote are under People and values, because more than one page shows them.'),
    sections: [
      ['Page', ['page', 'label']], ['Our story', ['storyEyebrow', 'statement', 'storyLeft', 'storyRight']], ['Vision and mission', ['visionLabel', 'missionLabel']], ['The group', ['groupEyebrow', 'groupHeading', 'groupNote']],
      ['Values', ['valuesEyebrow', 'valuesHeading']], ['Why choose us', ['whyEyebrow', 'whyHeading', 'quoteBy']], ['Links at the end', ['leadershipLabel', 'leadershipText', 'leadershipImage', 'peopleLabel', 'peopleText', 'peopleImage']],
    ],
  },
  leadership: {
    title: 'Leadership', blurb: 'Heading and closing quote', group: 'Pages', icon: 'award', preview: '/about/leadership',
    field: object('Leadership', { page: pageHead('Heading and search'), label: crumb, quoteEyebrow: small('Small line above the quote'), button: small('Button') }, 'The people themselves are under People and values.'),
  },
  partners: {
    title: 'People and partners', blurb: 'Heading, introduction and invitation', group: 'Pages', icon: 'handshake', preview: '/about/people',
    field: object('People and partners', { page: pageHead('Heading and search'), label: crumb, eyebrow: small('Small line above'), heading: heading('Heading'), note: area('Note', { max: 400 }), ctaText: text('Invitation'), ctaButton: small('Button') }, 'The partners themselves are under People and values.'),
  },
  projects: {
    title: 'Projects', blurb: 'Pictures, locations and page text', group: 'Pages', icon: 'building', preview: '/projects',
    field: object('Projects', {
      projects: list('Projects', 'project', object('project', {
        image: image('Picture'), location: text('Location', { max: 80, help: 'Such as “Baner, Pune”.' }), standby: bool('Hold back: keep it here, off the site'),
      }), { min: 1, title: 'location', help: 'The site shows the picture and location only. Bandra and Sanpada are confidential: add no names.' }),
      impression: small('Label on every picture'), page: pageHead('Heading and search'), label: crumb, countLabel: small('Label for the number of projects'), citiesLabel: small('Label for the cities'), note: area('Note under the pictures', { max: 300 }),
      ctaEyebrow: small('Small line above'), ctaHeading: heading('Heading'), ctaButton: small('Button'),
    }),
    sections: [['Projects', ['projects', 'impression']], ['Page', ['page', 'label', 'countLabel', 'citiesLabel', 'note']], ['Invitation', ['ctaEyebrow', 'ctaHeading', 'ctaButton']]],
  },
  partner: {
    title: 'Partner with us', blurb: 'Opportunities and the proposal form', group: 'Pages', icon: 'key', preview: '/partner',
    field: object('Partner with us', {
      page: pageHead('Heading and search'), label: crumb, image: image('Wide picture'), captionLeft: text('Caption, left'), captionRight: small('Caption, right'),
      eyebrow: small('Small line above'), heading: heading('Heading'), opportunities: titled('Opportunities', 'opportunity', { min: 1, max: 6 }),
      formEyebrow: small('Small line above'), formHeading: heading('Heading'), formNote: area('Note', { max: 400 }), formTitle: small('Form title'), whatsappLabel: small('WhatsApp link'), whatsappText: text('WhatsApp message', { help: 'Typed for the visitor when WhatsApp opens.' }),
    }),
    sections: [['Page', ['page', 'label', 'image', 'captionLeft', 'captionRight']], ['Opportunities', ['eyebrow', 'heading', 'opportunities']], ['Form', ['formEyebrow', 'formHeading', 'formNote', 'formTitle', 'whatsappLabel', 'whatsappText']]],
  },
  careers: {
    title: 'Careers', blurb: 'Open roles and why people join', group: 'Pages', icon: 'briefcase', preview: '/careers',
    field: object('Careers', {
      roles: list('Open roles', 'role', object('role', {
        title: text('Job title', { max: 100 }), venture: text('Company'), location: text('Location'), type: text('Type', { help: 'Such as “Full time”.' }), experience: text('Experience', { help: 'Such as “2–5 years”.' }),
        summary: area('Summary'), posted: { type: 'date', label: 'Date posted', help: 'Shown to Google Jobs.' },
      }), { title: 'title', help: 'With no roles, the page invites CVs. After adding one, change the opening paragraph and the note beside the form.' }),
      rolesEyebrow: small('Small line above'), rolesHeading: heading('Heading'), rolesCount: small('After the number of roles'), roleButton: small('Link in each role'),
      page: pageHead('Heading and search'), label: crumb, whyEyebrow: small('Small line above'), whyHeading: heading('Heading'), perks: titled('Reasons', 'reason', { min: 1, max: 6 }), image: image('Picture'), captionLeft: small('Caption, left'), captionRight: small('Caption, right'),
      formEyebrow: small('Small line above'), formHeading: heading('Heading'), applyNote: area('Note beside the form', { max: 400 }), formTitle: small('Form title'),
    }),
    sections: [['Open roles', ['roles', 'rolesEyebrow', 'rolesHeading', 'rolesCount', 'roleButton']], ['Page', ['page', 'label']], ['Why join', ['whyEyebrow', 'whyHeading', 'perks', 'image', 'captionLeft', 'captionRight']], ['Form', ['formEyebrow', 'formHeading', 'applyNote', 'formTitle']]],
  },
  contact: {
    title: 'Contact', blurb: 'Heading, form and company list text', group: 'Pages', icon: 'phone', preview: '/contact',
    field: object('Contact', {
      page: pageHead('Heading and search'), label: crumb, hoursLabel: small('Office hours label'), whatsappLabel: small('WhatsApp link'),
      formEyebrow: small('Small line above'), formHeading: heading('Heading'), formTitle: small('Form title'), officeLabel: small('Address label'), companiesEyebrow: small('Small line above'), companiesHeading: heading('Heading'),
    }, 'The phone, email, address and map are under Company details.'),
    sections: [['Page', ['page', 'label', 'hoursLabel', 'whatsappLabel']], ['Form', ['formEyebrow', 'formHeading', 'formTitle', 'officeLabel']], ['Company emails', ['companiesEyebrow', 'companiesHeading']]],
  },
  legal: {
    title: 'Privacy, terms and cookies', blurb: 'The three legal pages', group: 'Pages', icon: 'scale', preview: '/privacy',
    field: object('Legal pages', { privacy: legalPage('Privacy policy'), terms: legalPage('Terms of use'), cookies: legalPage('Cookie policy') }),
  },
  extra: {
    title: 'Extra pages', blurb: 'Build new pages from blocks', group: 'Pages', icon: 'plus-square', preview: '/',
    field: object('Extra pages', {
      pages: list('Pages', 'page', object('page', {
        slug: small('Address', { pattern: SLUG, patternHint: 'Use lower-case letters, numbers and hyphens, such as our-work.', help: 'What comes after gaiwalgroup.com/' }),
        live: bool('Show this page on the site'), page: pageHead('Heading and search'), body: { type: 'blocks', label: 'Content', kinds: blocks, max: 40 },
      }), { title: 'slug', max: 60, help: 'To link to a page from the menu or footer, add it under Menu and footer.' }),
    }),
  },
  notfound: {
    title: 'Page not found', blurb: 'What visitors see at a wrong address', group: 'Pages', icon: 'compass', preview: '/404',
    field: object('Page not found', { eyebrow: small('Small line above'), heading: heading('Heading'), text: area('Text', { max: 300 }), button: small('First button'), button2: small('Second button') }),
  },
  ventures: {
    title: 'Companies', blurb: 'Each company’s page, logo, services and email', group: 'Shared content', icon: 'layers', preview: '/ventures/gaj-infra',
    field: object('Companies', {
      ventures: list('Companies', 'company', object('company', {
        name: small('Name'), legal: text('Legal name'), slug: small('Page address', { pattern: SLUG, patternHint: 'Use lower-case letters, numbers and hyphens.', help: 'What comes after /ventures/. If you change it, add a redirect from the old address.' }),
        logo: image('Logo'), initials: text('Initials', { max: 4 }), menuNote: text('In the menu, beside the name', { max: 40 }), email: { type: 'email', label: 'Email', required: true },
        oneLine: text('What it does, in one line', { max: 200 }), tagline: text('Tagline'), intro: area('Introduction'), promise: text('Promise', { max: 200 }),
        image: image('Main photo'), gallery: list('“On site” photos', 'photo', image('Photo'), { min: 4, max: 4, fixed: true }),
        services: titled('Services', 'service', { min: 1, max: 12 }), process: titled('Process', 'step', { min: 2, max: 10 }),
        accent: { type: 'color', label: 'Accent colour', required: true, help: 'Keep it dark enough to read on white.' }, accentDeep: { type: 'color', label: 'Dark background colour', required: true },
      }), { min: 1, max: 12, title: 'name' }),
      servicesEyebrow: small('Services, small line'), servicesHeading: heading('Services, heading'), promiseLabel: small('Promise label'), enquireButton: small('Enquire button'),
      processEyebrow: small('Process, small line'), processHeading: heading('Process, heading'), processNote: area('Process, note', { max: 300 }), processSwipe: small('Process, hint on phones'),
      workEyebrow: small('On site, small line'), workHeading: heading('On site, heading'), workLink: small('On site, link'),
      talkEyebrow: small('Form, small line'), talkHeading: heading('Form, heading'), talkNote: area('Form, note', { max: 300 }), whatsappLabel: small('WhatsApp link'), whatsappText: text('WhatsApp message'), othersEyebrow: small('Other companies, small line'),
    }),
    sections: [['Companies', ['ventures']], ['Text on every company page', ['servicesEyebrow', 'servicesHeading', 'promiseLabel', 'enquireButton', 'processEyebrow', 'processHeading', 'processNote', 'processSwipe', 'workEyebrow', 'workHeading', 'workLink', 'talkEyebrow', 'talkHeading', 'talkNote', 'whatsappLabel', 'whatsappText', 'othersEyebrow']]],
  },
  people: {
    title: 'People and values', blurb: 'Leadership, partners, vision, mission and values', group: 'Shared content', icon: 'users', preview: '/about/leadership',
    field: object('People and values', {
      leadership: list('Leadership', 'person', object('person', { name: text('Name'), role: text('Title'), image: image('Portrait'), bio: area('Biography'), linkedin: { type: 'url', label: 'LinkedIn' } }), { min: 1, max: 8, title: 'name' }),
      partners: list('Partners', 'partner', object('partner', { name: text('Name'), firm: text('Firm', { required: false }), text: area('Introduction') }), { min: 1, title: 'name' }),
      vision: area('Vision', { max: 300 }), mission: area('Mission', { max: 300 }), quote: area('Family quote', { max: 500 }),
      values: titled('Values', 'value', { min: 1, max: 6 }), whyUs: list('Why choose us', 'reason', small('Reason'), { min: 1, max: 8 }),
    }),
    sections: [['Leadership', ['leadership']], ['Partners', ['partners']], ['Vision, mission and values', ['vision', 'mission', 'quote', 'values', 'whyUs']]],
  },
  amenities: {
    title: 'Amenities', blurb: 'The 3D gallery on the home page', group: 'Shared content', icon: 'sparkles', preview: '/#amenities',
    field: object('Amenities', { eyebrow: small('Small line above'), heading: heading('Heading'), amenities: list('Amenities', 'amenity', object('amenity', { name: text('Name', { max: 40 }), line: text('Line', { max: 80 }), img: image('Photo', { help: 'Landscape, 16:10.' }) }), { min: 3, max: 12, title: 'name' }) }),
  },
  site: {
    title: 'Company details', blurb: 'Phone, email, address, hours, slogan and social links', group: 'Whole site', icon: 'info', preview: '/contact',
    field: object('Company details', {
      name: small('Company name'), headline: text('Slogan', { help: 'The large line on the home page film. The last word takes the accent style.' }), tagline: text('Line under the slogan', { max: 200 }),
      intro: area('Short introduction', { max: 400, help: 'Used by search engines on pages without their own description.' }),
      email: { type: 'email', label: 'Main email shown on the site', required: true },
      phoneDisplay: text('Phone', { pattern: '^\\+?[\\d ()-]{8,20}$', patternHint: 'Use digits and spaces, such as +91 93214 67834.' }),
      whatsapp: text('WhatsApp number', { pattern: '^\\d{10,15}$', patternHint: 'Digits only, with the country code.', help: 'Digits only, with the country code.' }), whatsappText: text('WhatsApp message', { help: 'Typed for the visitor when WhatsApp opens.' }),
      address: list('Office address', 'line', text('Line'), { min: 1, max: 6 }), city: small('City', { help: 'Told to search engines.' }), mapQuery: text('Place shown on the map', { help: 'What you would type into Google Maps.' }), hours: text('Office hours'),
      imageNote: text('Small print under site photos', { required: false, max: 120, help: 'On the home page strip and the company pages. Leave empty to hide.' }),
      linkedin: { type: 'url', label: 'LinkedIn page', help: 'Leave empty to hide.' }, instagram: { type: 'url', label: 'Instagram page', help: 'Leave empty to hide.' },
    }),
    sections: [['Name and slogan', ['name', 'headline', 'tagline', 'intro']], ['Contact', ['email', 'phoneDisplay', 'whatsapp', 'whatsappText']], ['Office', ['address', 'city', 'mapQuery', 'hours']], ['Social', ['linkedin', 'instagram']], ['Photos', ['imageNote']]],
  },
  brand: {
    title: 'Brand and films', blurb: 'Logo, icons, share picture and the two home films', group: 'Whole site', icon: 'palette', preview: '/',
    field: object('Brand and films', {
      logo: image('Group logo', { help: 'Used on the About page and in this panel. The moving elephant in the header is drawn in the site’s code.' }),
      icon: { type: 'media', accept: ['file', 'image'], label: 'Browser tab icon', required: true, help: 'Square.' }, touchIcon: { type: 'media', accept: ['file'], label: 'iPhone home screen icon', required: true, help: 'A square PNG, 180 pixels wide.' },
      shareImage: { type: 'media', accept: ['file', 'image'], label: 'Picture when the site is shared', required: true, help: '1200 by 630 pixels.' },
      heroFilm: video('Opening film, wide'), heroFilmTall: video('Opening film, phones'), heroStill: image('Opening film, first frame'), heroStillTall: image('Opening film, first frame on phones'),
      storyFilm: video('Scroll story film, wide', { help: 'Scrolling moves through this film, so it needs a keyframe on every frame. Ask whoever makes the film to export it that way.' }), storyFilmTall: video('Scroll story film, phones'), storyStill: image('Scroll story, first frame'), storyStillTall: image('Scroll story, first frame on phones'),
      map: { type: 'media', accept: ['file'], label: 'Dotted world map', required: true },
      loader: list('Phrases while the site opens', 'phrase', text('Phrase', { max: 40 }), { min: 3, max: 8 }),
    }),
    sections: [['Logo and icons', ['logo', 'icon', 'touchIcon', 'shareImage']], ['Opening film', ['heroFilm', 'heroFilmTall', 'heroStill', 'heroStillTall']], ['Scroll story film', ['storyFilm', 'storyFilmTall', 'storyStill', 'storyStillTall']], ['Other', ['map', 'loader']]],
  },
  navigation: {
    title: 'Menu and footer', blurb: 'Links, footer text and the cookie notice', group: 'Whole site', icon: 'menu', preview: '/about',
    field: object('Menu and footer', {
      menu: links('Main links', { max: 9 }), contactButton: small('Button in the bar'), companiesHeading: small('Companies heading'), groupHeading: small('Second heading'), group: links('Links under it', { max: 6 }),
      footerEyebrow: small('Small line above'), footerHeading: heading('Heading'), footerButton: small('Button'), footerWhatsapp: small('WhatsApp link'), footer: links('Links'), legal: links('Legal links', { max: 6 }), cookieLink: small('Cookie settings link'),
      creditText: small('Credit, text', { required: false }), creditName: small('Credit, name', { required: false }), creditUrl: { type: 'url', label: 'Credit, link' },
      cookieText: area('Text', { max: 300 }), cookiePolicy: small('Link to the policy'), cookieEssential: small('Button for essential cookies only'), cookieAll: small('Button for all cookies'),
    }),
    sections: [['Menu', ['menu', 'contactButton', 'companiesHeading', 'groupHeading', 'group']], ['Footer', ['footerEyebrow', 'footerHeading', 'footerButton', 'footerWhatsapp', 'footer', 'legal', 'cookieLink', 'creditText', 'creditName', 'creditUrl']], ['Cookie notice', ['cookieText', 'cookiePolicy', 'cookieEssential', 'cookieAll']]],
  },
  forms: {
    title: 'Form text', blurb: 'Labels, buttons and thank-you messages', group: 'Whole site', icon: 'form', preview: '/contact',
    field: object('Form text', {
      required: text('Note about required fields'), name: small('Name'), phone: small('Phone'), email: small('Email'), consent: area('Consent', { max: 400, help: 'Write a link as [privacy policy](/privacy).' }),
      call: small('Call label'), whatsapp: small('WhatsApp label'), write: small('Email label'),
      topic: small('Company choice'), topicGeneral: small('Its first option'), message: small('Message'), sendContact: small('Button'), doneContact: area('Thank-you message', { max: 300, help: 'The client asked for no promises about reply times.' }),
      location: small('Property location'), locationHint: small('Example in the box'), size: small('Size'), sizeHint: small('Example in the box'), proposal: small('Message'), sendPartner: small('Button'), donePartner: area('Thank-you message', { max: 300 }),
      position: small('Position'), positionChoose: small('Its first line'), positionGeneral: small('Its last option'), experience: small('Experience'), cv: small('CV'), note: small('Message'), sendCareers: small('Button'), doneCareers: area('Thank-you message', { max: 300 }),
    }),
    sections: [['On every form', ['required', 'name', 'phone', 'email', 'consent', 'call', 'whatsapp', 'write']], ['General enquiry', ['topic', 'topicGeneral', 'message', 'sendContact', 'doneContact']], ['Partnership proposal', ['location', 'locationHint', 'size', 'sizeHint', 'proposal', 'sendPartner', 'donePartner']], ['Job application', ['position', 'positionChoose', 'positionGeneral', 'experience', 'cv', 'note', 'sendCareers', 'doneCareers']]],
  },
  redirects: {
    title: 'Redirects', blurb: 'Send old addresses to new ones', group: 'Whole site', icon: 'shuffle', preview: '/',
    field: object('Redirects', {
      redirects: list('Redirects', 'redirect', object('redirect', {
        from: text('Old address', { pattern: '^/[^\\s?#]+$', patternHint: 'Start with /, such as /old-page.', max: 300 }), to: link('New address'), permanent: bool('Permanent: search engines move to the new address'),
      }), { title: 'from', max: 300, help: 'A redirect wins over a page at the same address.' }),
    }),
  },
};

export type Errors = Record<string, string>; // "projects.2.location" -> message

/** Media ids. Before December 2026 an uploaded picture was written as "m:<id>:<ratio>:<widths>". */
export const idOf = (v: unknown) => (typeof v === 'string' ? v.replace(/^m:([\w-]+):.*$/, '$1') : '');

/** Checks a value against its field and returns a clean copy: unknown keys are dropped, text is trimmed. */
export function clean(f: Field, v: unknown, path: string, errors: Errors, kindOf: (id: string) => MediaKind | undefined = () => 'image'): unknown {
  const at = (k: string | number) => (path ? `${path}.${k}` : String(k));
  switch (f.type) {
    case 'object': {
      const o = v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {};
      return Object.fromEntries(Object.entries(f.fields).map(([k, g]) => [k, clean(g, Object.hasOwn(o, k) ? o[k] : undefined, at(k), errors, kindOf)]));
    }
    case 'list': {
      const a = Array.isArray(v) ? v : [];
      if (f.min && a.length < f.min) errors[path] = `Add at least ${f.min}.`;
      if (f.max && a.length > f.max) { errors[path] = `No more than ${f.max}.`; return []; }
      return a.map((x, i) => clean(f.item, x, at(i), errors, kindOf));
    }
    case 'blocks': {
      const a = Array.isArray(v) ? v : [];
      if (a.length > (f.max ?? 40)) { errors[path] = `No more than ${f.max ?? 40}.`; return []; }
      return a.flatMap((x, i) => (Object.hasOwn(f.kinds, String(x?.kind)) ? [{ kind: x.kind, ...(clean(f.kinds[x.kind], x, at(i), errors, kindOf) as object) }] : []));
    }
    case 'bool':
      return v === true;
    case 'number': {
      if (typeof v !== 'number' || !Number.isFinite(v) || v < (f.min ?? -Infinity) || v > (f.max ?? Infinity)) { errors[path] = 'Enter a number.'; return 0; }
      return v;
    }
    case 'select': {
      if (typeof v !== 'string' || !Object.hasOwn(f.options, v)) { errors[path] = 'Choose one.'; return ''; }
      return v;
    }
    case 'rich': {
      const r = cleanRich(v) ?? emptyRich();
      if (f.required && !plain(r).trim()) errors[path] = 'This is required.';
      if (JSON.stringify(r).length > 200_000) errors[path] = 'This text is too long.';
      return r;
    }
    case 'media': {
      const id = idOf(v);
      if (!id) { if (f.required) errors[path] = 'Choose a file.'; return ''; }
      const kind = kindOf(id);
      if (!kind || !f.accept.includes(kind)) errors[path] = kind ? 'This kind of file does not work here.' : 'This file is no longer in the library. Choose another.';
      return id;
    }
    default: {
      const s = typeof v === 'string' ? v.replace(/\r\n/g, '\n').replace(/\0/g, '').trim() : '';
      if (!s) { if (f.required) errors[path] = 'This is required.'; return ''; }
      const max = f.max ?? 300;
      if (s.length > max) errors[path] = `Keep it under ${max} characters.`;
      else if (f.type === 'email' && !/^[^\s@<>"',;?&]+@[^\s@<>"',;?&]+\.[^\s@<>"',;?&]+$/.test(s)) errors[path] = 'Enter a valid email address.';
      else if (f.type === 'url' && !/^https:\/\/[^\s"<>]+$/.test(s)) errors[path] = 'Enter a full link starting with https://';
      else if (f.type === 'link' && !LINK.test(s)) errors[path] = 'Enter a page, such as /contact, or a full link starting with https://';
      else if (f.type === 'color' && !/^#[0-9a-f]{6}$/i.test(s)) errors[path] = 'Enter a colour such as #2F5FD0.';
      else if (f.type === 'date' && !/^\d{4}-\d{2}-\d{2}$/.test(s)) errors[path] = 'Enter a date.';
      else if (f.pattern && !new RegExp(f.pattern).test(s)) errors[path] = f.patternHint ?? 'Check this value.';
      return s;
    }
  }
}

/** Rules that look at a whole document. */
export const checkWhole = (key: string, v: any, errors: Errors) => {
  const unique = (list: { slug: string }[], path: string) => list.forEach((x, i) => { if (x.slug && list.findIndex((y) => y.slug === x.slug) !== i) errors[`${path}.${i}.slug`] = 'Another one already has this address.'; });
  if (key === 'ventures') unique(v.ventures, 'ventures');
  if (key === 'extra') {
    unique(v.pages, 'pages');
    v.pages.forEach((p: { slug: string }, i: number) => { if (TAKEN.includes(p.slug)) errors[`pages.${i}.slug`] = 'The site already has a page at this address.'; });
  }
  if (key === 'redirects') v.redirects.forEach((r: { from: string; to: string }, i: number, all: { from: string }[]) => {
    const from = r.from.replace(/\/+$/, '').toLowerCase();
    if (/^\/(admin|api|media)(\/|$)/i.test(r.from) || !from) errors[`redirects.${i}.from`] = 'This address cannot be redirected.';
    else if (all.findIndex((y) => y.from.replace(/\/+$/, '').toLowerCase() === from) !== i) errors[`redirects.${i}.from`] = 'This address is already redirected.';
    else if (all.some((y) => y.from.replace(/\/+$/, '').toLowerCase() === r.to.replace(/[?#].*$/, '').replace(/\/+$/, '').toLowerCase())) errors[`redirects.${i}.to`] = 'This address is itself redirected. Send visitors straight to the last one.';
  });
};

/** An empty value for a field, for a new item. */
export const blank = (f: Field): unknown =>
  f.type === 'object' ? Object.fromEntries(Object.entries(f.fields).map(([k, g]) => [k, blank(g)]))
  : f.type === 'list' ? Array.from({ length: f.fixed ? (f.min ?? 0) : 0 }, () => blank(f.item))
  : f.type === 'blocks' ? [] : f.type === 'bool' ? false : f.type === 'number' ? 0 : f.type === 'rich' ? emptyRich() : f.type === 'select' ? Object.keys(f.options)[0] : '';

/** Adds the fields a saved document does not have yet, from `seed`. Nothing that is there is changed. */
export const complete = (f: Field, v: unknown, seed: unknown): unknown => {
  if (v === undefined) return seed === undefined ? blank(f) : seed;
  if (f.type === 'object' && v && typeof v === 'object') {
    const o = v as Record<string, unknown>, s = (seed ?? {}) as Record<string, unknown>;
    return { ...o, ...Object.fromEntries(Object.entries(f.fields).map(([k, g]) => [k, complete(g, o[k], s[k])])) };
  }
  if (f.type === 'list' && f.item.type === 'object' && Array.isArray(v)) {
    const same = (x: any) => (Array.isArray(seed) ? seed.find((y) => (x?.slug ? y.slug === x.slug : f.title && y[f.title] === x?.[f.title])) : undefined);
    return v.map((x) => complete(f.item, x, same(x)));
  }
  if (f.type === 'blocks' && Array.isArray(v)) return v.map((x) => (f.kinds[x?.kind] ? complete(f.kinds[x.kind], x, undefined) : x));
  return v;
};

export interface Leaf { path: string; label: string; field: Field; value: unknown }
/** Every single value of a document, with a name people can read: "Projects › Baner, Pune › Picture". */
export function* leaves(f: Field, v: unknown, path = '', label = ''): Generator<Leaf> {
  const at = (k: string | number) => (path ? `${path}.${k}` : String(k));
  const under = (l: string) => (label ? `${label} › ${l}` : l);
  if (f.type === 'object') for (const [k, g] of Object.entries(f.fields)) yield* leaves(g, (v as Record<string, unknown>)?.[k], at(k), under(g.label));
  else if (f.type === 'list') for (const [i, x] of (Array.isArray(v) ? v : []).entries()) {
    const name = f.title && x && typeof x === 'object' ? String((x as Record<string, unknown>)[f.title] ?? '').replace(/\*/g, '') : '';
    yield* leaves(f.item, x, at(i), under(name || `${(f.noun ?? 'item').replace(/^./, (c) => c.toUpperCase())} ${i + 1}`));
  } else if (f.type === 'blocks') for (const [i, x] of (Array.isArray(v) ? v : []).entries()) { if (f.kinds[x?.kind]) yield* leaves(f.kinds[x.kind], x, at(i), under(`${f.kinds[x.kind].label} ${i + 1}`)); }
  else yield { path, label, field: f, value: v };
}
/** A value as text, for lists of changes and for search. */
export const show = (f: Field, v: unknown): string => (f.type === 'rich' ? plain(v as never) : f.type === 'bool' ? (v ? 'Yes' : 'No') : f.type === 'select' ? (f.options[String(v)] ?? '') : v === undefined || v === null ? '' : String(v));
