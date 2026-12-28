import { ventures } from '../data/ventures';
import { db } from './db';
import { env } from './env';
import { sha256, randomToken, same, keyed } from './crypto';
import { sendMail, type Mail } from './mail';
import { getSettings } from './settings';

export type FormKind = 'contact' | 'partner' | 'careers';
export const formNames: Record<FormKind, string> = { contact: 'Enquiry', partner: 'Partnership proposal', careers: 'Job application' };
export const statuses: Record<string, string> = { new: 'New', open: 'In progress', won: 'Won', closed: 'Closed', spam: 'Spam' };
export const topicName = (t: string | null) => (t ? (ventures.find((v) => v.slug === t)?.name ?? (t === 'general' ? 'General' : t)) : '');

/* ---------- CV uploads: sent in parts, as the host limits a request to 4.5 MB ---------- */
export const CV_MAX = 5 * 1024 * 1024, PART = 3 * 1024 * 1024;
const MIME: Record<string, string> = {
  pdf: 'application/pdf', doc: 'application/msword', docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
};
export const startCv = async (name: unknown, size: unknown) => {
  const ext = typeof name === 'string' ? name.toLowerCase().match(/\.(pdf|docx?)$/)?.[1] : undefined;
  if (!ext) return { error: 'Upload a PDF or Word file.' };
  if (!Number.isInteger(size) || (size as number) < 1 || (size as number) > CV_MAX) return { error: 'File must be 5 MB or smaller.' };
  const safe = (name as string).replace(/[^\p{L}\p{N} ._()-]/gu, '_').slice(-120);
  const token = randomToken();
  const [f] = await db()`insert into files (token, name, mime, size) values (${sha256(token)}, ${safe}, ${MIME[ext]}, ${size as number}) returning id`;
  return { id: f.id as string, token, part: PART };
};
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
const openCv = async (id: unknown, token: unknown) => {
  if (typeof id !== 'string' || typeof token !== 'string' || !UUID.test(id)) return null;
  const [f] = await db()`select id, token, mime, size from files where id = ${id} and created_at > now() - interval '2 hours' and not exists (select 1 from enquiries where file_id = ${id})`;
  return f && same(f.token, sha256(token)) ? f : null;
};
export const putCvPart = async (id: string, token: string, n: number, data: Buffer) => {
  const f = await openCv(id, token);
  if (!f || !Number.isInteger(n) || n < 0 || n >= Math.ceil(f.size / PART) || data.length !== Math.min(PART, f.size - n * PART)) return false;
  await db()`insert into file_parts (file_id, n, data) values (${id}, ${n}, ${data}) on conflict (file_id, n) do update set data = excluded.data`;
  return true;
};
export const readFile = async (id: string) => Buffer.concat((await db()`select data from file_parts where file_id = ${id} order by n`).map((r) => r.data));
/** The contents must be what the name says: a renamed program is refused. */
export const looksRight = (b: Buffer, mime: string) =>
  mime === MIME.pdf ? b.subarray(0, 1024).includes('%PDF-')
  : mime === MIME.doc ? b.subarray(0, 8).equals(Buffer.from('d0cf11e0a1b11ae1', 'hex'))
  : b.subarray(0, 4).equals(Buffer.from('504b0304', 'hex')) && b.includes('word/document');
const finishCv = async (id: unknown, token: unknown) => {
  const f = await openCv(id, token);
  if (!f) return null;
  const b = await readFile(f.id);
  return b.length === f.size && looksRight(b, f.mime) ? (f.id as string) : null;
};

/* ---------- submissions ---------- */
export interface Submission { form: FormKind; name: string; email: string; phone: string; topic: string; message: string; details: Record<string, string>; page: string; source: string; country: string; dedupe: string }
const str = (v: unknown, max: number) => (typeof v === 'string' ? v.replace(/\0/g, '').replace(/\r\n/g, '\n').trim().slice(0, max) : '');
const line = (v: unknown, max: number) => str(v, max).replace(/\s+/g, ' ');

export const readSubmission = (b: Record<string, unknown>): { data?: Submission; errors: Record<string, string> } => {
  const errors: Record<string, string> = {};
  const form = b.form as FormKind;
  if (!Object.hasOwn(formNames, String(form))) return { errors: { form: 'Unknown form.' } };
  const data: Submission = {
    form, name: line(b.name, 120), email: line(b.email, 200).toLowerCase(), phone: line(b.phone, 30),
    topic: form === 'contact' ? line(b.topic, 60) : form === 'careers' ? line(b.role, 120) : '',
    message: str(b.message, 5000), details: {}, page: line(b.page, 200), source: line(b.source, 200), country: '', dedupe: '',
  };
  const need = 'This field is required.';
  if (!data.name) errors.name = need;
  if (!data.email) errors.email = need;
  else if (!/^[^\s@<>"',;?&]+@[^\s@<>"',;?&]+\.[^\s@<>"',;?&]+$/.test(data.email)) errors.email = 'Enter a valid email address.';
  const digits = data.phone.replace(/\D/g, '').length;
  if (!data.phone) errors.phone = need;
  else if (digits < 10 || digits > 15) errors.phone = 'Enter a valid phone number.';
  if (form === 'contact') {
    if (!data.message) errors.message = need;
    if (!ventures.some((v) => v.slug === data.topic)) data.topic = 'general';
  }
  if (form === 'partner') data.details = { 'Property location': line(b.location, 200), 'Plot size or members': line(b.plot_or_members, 200) };
  if (form === 'careers') {
    if (!data.topic) errors.role = need;
    data.details = { Experience: line(b.experience, 60) };
  }
  if (!b.consent) errors.consent = 'Please accept to continue.';
  return { data, errors };
};

export const checkTurnstile = async (token: unknown, ip: string) => {
  const secret = env('TURNSTILE_SECRET_KEY');
  if (!secret || !env('TURNSTILE_SITE_KEY')) return true;
  if (typeof token !== 'string' || !token) return false;
  try {
    const r = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', { method: 'POST', body: new URLSearchParams({ secret, response: token, remoteip: ip }), signal: AbortSignal.timeout(6000) });
    return ((await r.json()) as { success: boolean }).success === true;
  } catch (e) {
    console.error('turnstile unreachable; letting the enquiry through', e);
    return true; // a real enquiry matters more than a missed check: the other limits still apply
  }
};

/** Saves first, then emails: a mail failure never loses an enquiry. */
export const submit = async (d: Submission, cv: { id: unknown; token: unknown } | null, base: string) => {
  const sql = db();
  let fileId: string | null = null;
  if (d.form === 'careers') {
    fileId = cv && (await finishCv(cv.id, cv.token));
    if (!fileId) return { errors: { cv: 'Upload your CV again: a PDF or Word file up to 5 MB.' } };
  }
  // the same message sent twice within ten minutes (a double click, a retry) is one enquiry
  const dedupe = keyed('dedupe', JSON.stringify([d.form, d.email, d.topic, d.message, d.details, Math.floor(Date.now() / 600_000)]));
  const [e] = await sql`
    insert into enquiries (form, name, email, phone, topic, message, details, file_id, page, source, country, dedupe)
    values (${d.form}, ${d.name}, ${d.email}, ${d.phone}, ${d.topic || null}, ${d.message}, ${sql.json(d.details)}, ${fileId}, ${d.page || null}, ${d.source || null}, ${d.country || null}, ${dedupe})
    on conflict (dedupe) do nothing returning id, ref`;
  if (!e) return { repeat: true };

  try {
    const s = await getSettings();
    const venture = ventures.find((v) => v.slug === d.topic);
    const [saved] = venture ? await sql`select published->'ventures' as list from content where key = 'ventures'` : [];
    const companyEmail = (saved?.list as { slug: string; email: string }[] | undefined)?.find((v) => v.slug === d.topic)?.email ?? venture?.email;
    const to = [...new Set([...s.notify, ...(d.form === 'partner' ? s.notifyPartner : []), ...(d.form === 'careers' ? s.notifyCareers : []), ...(s.forwardToCompany && companyEmail ? [companyEmail] : [])])];
    const mails: Mail[] = [{
      kind: 'notify', to, enquiryId: e.id, replyTo: d.email,
      subject: `${formNames[d.form]} GG-${e.ref}: ${d.name}${venture ? ` (${venture.name})` : ''}`,
      text: `A new ${formNames[d.form].toLowerCase()} came in through the website. Reply to this email to answer ${d.name} directly.`,
      rows: [['Name', d.name], ['Phone', d.phone], ['Email', d.email], [d.form === 'careers' ? 'Position' : 'Interested in', d.form === 'partner' ? '' : topicName(d.topic)], ...Object.entries(d.details), ['Message', d.message], ['CV', fileId ? 'Attached to the application in the admin panel' : '']],
      link: { label: 'Open in the admin panel', url: `${base}/admin/enquiries/${e.id}` },
    }];
    if (s.autoReply) mails.push({
      kind: 'confirm', to: [d.email], enquiryId: e.id, replyTo: s.notify[0],
      subject: { contact: 'We have received your enquiry', partner: 'We have received your proposal', careers: 'We have received your application' }[d.form],
      // no name or message from the form in here, so the form cannot be used to send someone else's words
      text: `${{ contact: s.replyContact, partner: s.replyPartner, careers: s.replyCareers }[d.form]}\n\nYour reference is GG-${e.ref}.\n\nGaiwal Group`,
    });
    await Promise.all(mails.map(sendMail));
  } catch (err) {
    console.error(`enquiry GG-${e.ref} saved, but its emails failed`, err);
  }
  return { ref: e.ref as number };
};

/** Deletes an enquiry with its notes, emails and CV. */
export const removeEnquiry = async (id: string) =>
  db().begin(async (sql) => {
    const [e] = await sql`delete from enquiries where id = ${id} returning ref, file_id`;
    if (e?.file_id) await sql`delete from files where id = ${e.file_id}`;
    return e?.ref as number | undefined;
  });

/** The privacy policy's limits: applications one year, everything else three. Also clears what is left over. */
export const purgeOld = async () => {
  const sql = db();
  const old = await sql`select id from enquiries where created_at < now() - case when form = 'careers' then interval '1 year' else interval '3 years' end`;
  for (const e of old) await removeEnquiry(e.id);
  await sql`delete from files f where created_at < now() - interval '1 day' and not exists (select 1 from enquiries e where e.file_id = f.id)`;
  await sql`delete from rate_limits where resets_at < now()`;
  await sql`delete from sessions where expires_at < now()`;
  await sql`delete from tokens where expires_at < now()`;
  await sql`delete from hits where at < now() - interval '14 months'`;
  await sql`delete from emails where enquiry_id is null and created_at < now() - interval '1 year'`;
  await sql`delete from audit where at < now() - interval '3 years'`;
  return old.length;
};
