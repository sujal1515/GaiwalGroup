import type { APIRoute } from 'astro';
import { SITE_URL } from '../lib/site';
import { escapeHtml } from '../lib/text';

/** Every page that search engines may show. The address is the one they already know. */
export const GET: APIRoute = ({ locals: { content: c } }) => {
  const pages: [string, { noindex: boolean }?][] = [
    ['/', c.home], ['/about', c.about.page], ['/about/leadership', c.leadership.page], ['/about/people', c.partners.page], ['/projects', c.projects.page], ['/partner', c.partner.page], ['/careers', c.careers.page], ['/contact', c.contact.page],
    ['/privacy'], ['/terms'], ['/cookies'], ...c.ventures.ventures.map((v): [string] => [`/ventures/${v.slug}`]), ...c.extra.pages.filter((p) => p.live).map((p): [string, { noindex: boolean }] => [`/${p.slug}`, p.page]),
  ];
  const urls = pages.filter(([, p]) => !p?.noindex).map(([path]) => `<url><loc>${escapeHtml(SITE_URL + path.replace(/\/?$/, '/'))}</loc></url>`);
  return new Response(`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urls.join('')}</urlset>`, { headers: { 'content-type': 'application/xml; charset=utf-8' } });
};
