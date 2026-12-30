// The legal pages as first written. {companies} and {email} are filled in from the CMS when a page is shown.
import type { Rich } from '../../src/cms/rich.ts';

/** A line of text with **bold** and [links](address). */
const line = (s: string): Rich[] => s.split(/(\*\*[^*]+\*\*|\[[^\]]+\]\([^)]+\))/).filter(Boolean).map((t) => {
  const link = /^\[([^\]]+)\]\(([^)]+)\)$/.exec(t);
  if (link) return { type: 'text', text: link[1], marks: [{ type: 'link', attrs: { href: link[2] } }] };
  return t.startsWith('**') ? { type: 'text', text: t.slice(2, -2), marks: [{ type: 'bold' }] } : { type: 'text', text: t };
});
const p = (s: string): Rich => ({ type: 'paragraph', content: line(s) });
const h = (s: string): Rich => ({ type: 'heading', attrs: { level: 2 }, content: line(s) });
const ul = (...items: string[]): Rich => ({ type: 'bulletList', content: items.map((i) => ({ type: 'listItem', content: [p(i)] })) });
const doc = (...content: Rich[]): Rich => ({ type: 'doc', content });
const MAIL = '[{email}](mailto:{email})';

export const legal = {
  privacy: {
    title: 'Privacy policy', updated: 'December 2026', description: 'How Gaiwal Group collects, uses and protects personal data submitted through gaiwalgroup.com.',
    body: doc(
      h('Who we are'),
      p('This website is operated by Gaiwal Group on behalf of its companies: {companies}. In this policy “we”, “us” and “our” refer to Gaiwal Group and these companies.'),
      h('What we collect'),
      p('When you use a form on this site we collect the details you enter: your name, phone number, email address, your message and, for job applications, your CV. We also count visits to our pages without cookies: the page, the country, the type of device and browser, and the site you came from. We do not keep your IP address with these counts, and they cannot be linked from one day to the next. Only if you accept analytics cookies, we also collect usage statistics through Google Analytics.'),
      h('How we use it'),
      ul('To reply to your enquiry, proposal or application.', 'To pass your enquiry to the Gaiwal Group company best placed to help.', 'To keep a record of our correspondence with you.', 'To understand how the website is used and improve it, if you have consented to analytics.'),
      p('Our website host, database and email providers process this data for us.'),
      p('We do not sell your personal data or use it for unrelated marketing.'),
      h('Legal basis and consent'),
      p('We process your data with your consent, given when you submit a form, and in accordance with the Digital Personal Data Protection Act, 2023 and other applicable Indian law. You may withdraw consent at any time by writing to us.'),
      h('How long we keep it'),
      p('Enquiries are kept for up to three years. Job applications are kept for up to one year unless you ask us to delete them sooner.'),
      h('Your rights'),
      p(`You may ask to see, correct or delete the personal data we hold about you. Email ${MAIL} and we will respond.`),
      h('Security'),
      p('The site uses SSL encryption. Submissions are stored in a password-protected administration system with two-factor login and backed up daily.'),
      h('Contact'),
      p(`Questions about this policy can be sent to ${MAIL}.`),
    ),
  },
  terms: {
    title: 'Terms of use', updated: 'December 2026', description: 'Terms that apply to your use of gaiwalgroup.com.',
    body: doc(
      h('About these terms'),
      p('By using gaiwalgroup.com you agree to these terms. If you do not agree, please do not use the site.'),
      h('Information on this site'),
      p('Content on this site is for general information about Gaiwal Group and its companies and does not constitute professional, legal, financial, or technical advice for any specific property. Some visuals are representative stock or reference images used solely for illustration and do not depict projects executed by Gaiwal Group. Any project-specific renderings are artist’s impressions and all figures are subject to change; please contact us for confirmed details.'),
      h('No offer'),
      p('Nothing on this site is an offer to sell property or a binding commitment. Any engagement is subject to a separate written agreement. Where a project is registered under RERA, the registered particulars prevail.'),
      h('Intellectual property'),
      p('Text, logos, designs and images on this site belong to Gaiwal Group or are used with permission. You may not copy or reuse them without our written consent.'),
      h('Links'),
      p('We are not responsible for the content of external websites linked from this site.'),
      h('Liability'),
      p('To the extent permitted by law, Gaiwal Group is not liable for any loss arising from reliance on information on this site.'),
      h('Governing law'),
      p('These terms are governed by the laws of India, and the courts at Mumbai have exclusive jurisdiction.'),
      h('Contact'),
      p(`Questions about these terms: ${MAIL}.`),
    ),
  },
  cookies: {
    title: 'Cookie policy', updated: 'December 2026', description: 'How gaiwalgroup.com uses cookies and how to change your preferences.',
    body: doc(
      h('What cookies are'),
      p('Cookies are small files stored by your browser. They help websites work and tell their owners how the site is used.'),
      h('Cookies we use'),
      ul('**Essential** — remember your cookie choice and protect our forms from spam. These are always on.', '**Analytics** — Google Analytics 4 measures visits and popular pages in aggregate. These load only if you choose “Accept all”.'),
      p('We also count page visits without using any cookies. We do not use advertising cookies.'),
      h('Changing your choice'),
      p('You can change your choice at any time with the “Cookie settings” link in the footer, or by clearing cookies in your browser.'),
      p('[Open cookie settings](#cookie-settings)'),
    ),
  },
};
