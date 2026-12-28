import type { APIRoute } from 'astro';
import { when } from '../../../admin/format';
import { audit } from '../../../server/auth';
import { formNames, statuses, topicName, type FormKind } from '../../../server/enquiries';
import { filters, findEnquiries } from '../../../server/enquiry-list';

// a cell starting with = + - @ would run as a formula in Excel: a quote in front keeps it as text
const cell = (v: unknown) => { const s = String(v ?? ''); return `"${(/^[=+\-@\t\r]/.test(s) ? `'${s}` : s).replace(/"/g, '""')}"`; };
export const GET: APIRoute = async ({ url, locals }) => {
  const { ventures } = locals.content.ventures;
  const rows = await findEnquiries(filters(url.searchParams), 10000);
  await audit(locals.user, 'Downloaded enquiries', `${rows.length} rows`);
  const head = ['Reference', 'Received', 'Type', 'Status', 'Name', 'Email', 'Phone', 'About', 'Details', 'Message', 'With', 'Came from'];
  const lines = rows.map((e) => [`GG-${e.ref}`, when(e.created_at), formNames[e.form as FormKind], statuses[e.status], e.name, e.email, e.phone, topicName(ventures, e.topic), Object.entries(e.details).filter(([, v]) => v).map(([k, v]) => `${k}: ${v}`).join('; '), e.message, e.assignee, e.source]);
  const csv = `\ufeff${[head, ...lines].map((r) => r.map(cell).join(',')).join('\r\n')}`;
  return new Response(csv, { headers: { 'content-type': 'text/csv; charset=utf-8', 'content-disposition': `attachment; filename="gaiwal-enquiries-${new Date().toISOString().slice(0, 10)}.csv"` } });
};
