// The site as it was built, before anyone edited it. scripts/seed.mjs copies it into the CMS once: after that the
// site reads the database only, and changing these files changes nothing there except fields the CMS does not have yet.
// Without a database (a preview, or your own computer) the site shows these values.
import { amenities } from './amenities.ts';
import * as copy from './copy.ts';
import { legal } from './legal.ts';
import { leadership, mission, partners, quote, values, vision, whyUs } from './people.ts';
import { allProjects, IMPRESSION } from './projects.ts';
import { roles } from './roles.ts';
import { site, stats } from './site.ts';
import { ventures } from './ventures.ts';



export interface Block { kind: string; [field: string]: unknown }
export interface ExtraPage { slug: string; live: boolean; page: copy.PageCopy; body: Block[] }

export const content = {
  site,
  brand: {
    logo: 'logo-gaiwal-group', icon: 'site-icon', touchIcon: 'site-icon-apple', shareImage: 'share-image',
    heroFilm: 'hero-sunrise-wide', heroFilmTall: 'hero-sunrise-tall', heroStill: 'hero-sunrise-still-wide', heroStillTall: 'hero-sunrise-still-tall',
    storyFilm: 'story-film-wide', storyFilmTall: 'story-film-tall', storyStill: 'story-still-wide', storyStillTall: 'story-still-tall',
    map: 'map-dots',
    loader: ['Drawing the plans', 'Laying the foundation', 'A legacy built on trust', 'Raising the structure', 'Adding the finishing touches'],
  },
  navigation: {
    menu: [
      { label: 'Home', href: '/' }, { label: 'About', href: '/about' }, { label: 'Projects', href: '/projects' },
      { label: 'Partner with us', href: '/partner' }, { label: 'Careers', href: '/careers' }, { label: 'Contact', href: '/contact' },
    ],
    contactButton: 'Contact us', companiesHeading: 'Our companies', groupHeading: 'The group',
    group: [{ label: 'Leadership', href: '/about/leadership' }, { label: 'People & partners', href: '/about/people' }],
    footerEyebrow: 'Start a conversation', footerHeading: 'Let’s build something *that lasts.*',
    footerButton: 'Send an enquiry', footerWhatsapp: 'or message us on WhatsApp',
    footer: [
      { label: 'About', href: '/about' }, { label: 'Leadership', href: '/about/leadership' }, { label: 'Projects', href: '/projects' },
      { label: 'Partner with us', href: '/partner' }, { label: 'Careers', href: '/careers' }, { label: 'Contact', href: '/contact' },
    ],
    legal: [{ label: 'Privacy', href: '/privacy' }, { label: 'Terms', href: '/terms' }, { label: 'Cookies', href: '/cookies' }],
    cookieLink: 'Cookie settings', creditText: 'Powered by', creditName: 'TLQ', creditUrl: 'https://techlinque.com/',
    cookieText: 'We use essential cookies to run this site and, with your consent, analytics cookies to improve it.',
    cookiePolicy: 'Cookie policy', cookieEssential: 'Essential only', cookieAll: 'Accept all',
  },
  home: {
    ...copy.home, stats, story: copy.story,
    title: '', image: '', noindex: false,
    heroEyebrow: 'Gaiwal Group, Mumbai', heroButton: 'See our story', heroButton2: 'Partner with us', heroScroll: 'Scroll',
    storyScroll: 'Scroll to explore', storyButton: 'About the group', storyButton2: 'Start a conversation',
    legacyEyebrow: 'Our legacy', legacyLink: 'Read our story',
    projectsEyebrow: 'Selected projects', projectsLink: 'All projects',
    galleryEyebrow: 'Building forward', galleryHeading: 'Work in *progress*, always',
    leadershipEyebrow: 'Leadership', leadershipLink: 'Meet the leadership',
    partnerEyebrow: 'Partner with us', partnerButton: 'Start a partnership',
    map: {
      awayName: 'United Kingdom', awayNote: 'Engineering experience, brought home', homeName: 'Mumbai', homeNote: 'Home, since day one',
      sea: 'Arabian Sea', near: 'Navi Mumbai', far: 'Pune', caption: 'Rooted in',
    },
  },
  amenities: { eyebrow: 'Amenities', heading: 'Everything a home *needs.*', amenities },
  about: {
    page: copy.pages.about, label: 'About', ...copy.about,
    storyEyebrow: 'Our story', visionLabel: 'Vision', missionLabel: 'Mission',
    groupEyebrow: 'How the group fits together', groupHeading: 'One family, *six specialists.*',
    groupNote: 'Enquiries reach the group, and the right specialist picks them up: a single point of contact for everything your property needs.',
    valuesEyebrow: 'What we stand for', valuesHeading: 'Three values we *work by.*',
    whyEyebrow: 'Why choose us', whyHeading: 'What working with a family *feels like.*', quoteBy: 'The Gaiwal family',
    leadershipLabel: 'Leadership', leadershipText: 'Meet Sandip and Jayant', leadershipImage: 'sandip-gaiwal',
    peopleLabel: 'People & partners', peopleText: 'Our team and partner firms', peopleImage: 'teamIndia',
  },
  leadership: { page: copy.pages.leadership, label: 'Leadership', quoteEyebrow: 'From the family', button: 'Discuss a project with us' },
  partners: {
    page: copy.pages.people, label: 'People & Partners', eyebrow: 'Partners', heading: 'People we *work alongside*',
    note: 'We choose partners the way our clients choose us: on track record, transparency and how they treat people.',
    ctaText: 'Want to work with Gaiwal Group?', ctaButton: 'Become a partner',
  },
  people: { leadership, partners, values, whyUs, vision, mission, quote },
  projects: {
    page: copy.pages.projects, label: 'Projects', impression: IMPRESSION, projects: allProjects.map((p) => ({ ...p, standby: !!p.standby })),
    countLabel: 'Projects shown', citiesLabel: 'Cities', note: 'Images are artist’s impressions. Some details are blurred to respect client confidentiality.',
    ctaEyebrow: 'Have a property in mind?', ctaHeading: 'Your building could be *next.*', ctaButton: 'Partner with us',
  },
  ventures: {
    ventures,
    servicesEyebrow: 'What we do', servicesHeading: 'Services from *{company}*', promiseLabel: 'Our promise', enquireButton: 'Enquire',
    processEyebrow: 'How we work', processHeading: 'The {company} *process*', processNote: '{count} clear stages, with a named person from {company} answerable at each one.', processSwipe: 'Swipe to see each step',
    workEyebrow: 'In the field', workHeading: 'Our approach, *on site*', workLink: 'All group projects',
    talkEyebrow: 'Talk to us', talkHeading: 'Speak with *{company}*', talkNote: 'Send us a few details and the right person will call you back.',
    whatsappLabel: 'Message {company}', whatsappText: 'Hello {company}, I would like to know more about your services.',
    othersEyebrow: 'Also part of Gaiwal Group',
  },
  partner: {
    page: copy.pages.partner, label: 'Partner with us', image: 'handshake', captionLeft: 'Redevelopment · Joint development · Land partnerships', captionRight: 'Mumbai',
    eyebrow: 'Opportunities we seek', heading: 'Three ways *to work together.*', opportunities: copy.opportunities,
    formEyebrow: 'Send a proposal', formHeading: 'Tell us about *your property.*', formNote: 'Your details go straight to the Gaiwal Group team. We will call you back.', formTitle: 'Partnership enquiry',
    whatsappLabel: 'Message a director', whatsappText: 'Hello Gaiwal Group, I would like to discuss a partnership.',
  },
  careers: {
    page: copy.pages.careers, label: 'Careers', roles: roles.map((r) => ({ ...r, posted: r.posted ?? '' })), perks: copy.perks,
    whyEyebrow: 'Why Gaiwal Group', whyHeading: 'Learn from people who *still go to site.*',
    image: 'meeting', captionLeft: 'Weekly site review', captionRight: 'Head office',
    rolesEyebrow: 'Open positions', rolesHeading: 'Current *openings.*', rolesCount: 'roles in Mumbai', roleButton: 'Apply for this role',
    formEyebrow: 'Apply', formHeading: 'Send us *your CV.*', applyNote: copy.applyNote, formTitle: 'Job application',
  },
  contact: {
    page: copy.pages.contact, label: 'Contact', hoursLabel: 'Office hours', whatsappLabel: 'Chat with us',
    formEyebrow: 'Send an enquiry', formHeading: 'How can we *help?*', officeLabel: 'Head office', formTitle: 'General enquiry',
    companiesEyebrow: 'Company emails', companiesHeading: 'Write to a *company directly.*',
  },
  forms: {
    required: 'Fields marked * are required', name: 'Full name', phone: 'Phone', email: 'Email',
    topic: 'I’m interested in', topicGeneral: 'General enquiry', message: 'Message',
    location: 'Property location', locationHint: 'e.g. Bandra West, Mumbai', size: 'Plot size or number of members', sizeHint: 'e.g. 1,200 sq m, or 48 members', proposal: 'Tell us about the property or proposal',
    position: 'Position', positionChoose: 'Select a position', positionGeneral: 'General application', experience: 'Years of experience', cv: 'CV (PDF or Word, max 5 MB)', note: 'Anything you’d like us to know',
    consent: 'I agree that Gaiwal Group may store these details to respond to me, as described in the [privacy policy](/privacy).',
    sendContact: 'Send enquiry', sendPartner: 'Send proposal', sendCareers: 'Submit application',
    doneContact: 'Thank you. Your enquiry has reached the Gaiwal Group team, and the right person will be in touch.',
    donePartner: 'Thank you. A director will review your proposal and get in touch.',
    doneCareers: 'Thank you for applying. We have received your details and CV and will be in touch if there is a fit.',
    call: 'Call', whatsapp: 'WhatsApp', write: 'Email',
  },
  legal,
  notfound: { eyebrow: 'Error 404', heading: 'This plot is *still empty.*', text: 'The page you were looking for has moved or does not exist.', button: 'Back to home', button2: 'Contact us' },
  extra: { pages: [] as ExtraPage[] },
  redirects: { redirects: [] as { from: string; to: string; permanent: boolean }[] },
};
export type Docs = typeof content;

