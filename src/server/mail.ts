// Every email goes out through Resend and is recorded in the emails table, so none is lost silently.
import { Resend } from 'resend';
import { escapeHtml } from '../lib/text';
import { db } from './db';
import { env } from './env';
import { getSettings } from './settings';

export interface Mail {
  kind: 'notify' | 'confirm' | 'reply' | 'invite' | 'reset' | 'digest' | 'test';
  to: string[];
  subject: string;
  text: string; // paragraphs split by blank lines
  rows?: [string, string][];
  link?: { label: string; url: string };
  replyTo?: string;
  enquiryId?: string;
}

const oneLine = (s: string) => s.replace(/[\r\n]+/g, ' ').slice(0, 200);

const render = (m: Mail) => {
  const p = (s: string) => `<p style="margin:0 0 16px">${escapeHtml(s).replace(/\n/g, '<br>')}</p>`;
  const rows = m.rows?.filter(([, v]) => v) ?? [];
  const html = `<!doctype html><html lang="en"><body style="margin:0;background:#eef0ea;padding:32px 12px;font-family:Helvetica,Arial,sans-serif;font-size:16px;line-height:1.55;color:#1b2346">
<table role="presentation" width="100%" cellspacing="0" cellpadding="0"><tr><td align="center"><table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;background:#ffffff;border-radius:6px">
<tr><td style="background:#1b2346;color:#fafaf7;padding:20px 28px;border-radius:6px 6px 0 0;font-size:18px;font-weight:bold">Gaiwal Group</td></tr>
<tr><td style="padding:28px">${m.text.split(/\n{2,}/).map(p).join('')}
${rows.length ? `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin:0 0 20px;border-top:1px solid #dfe2e8">${rows.map(([k, v]) => `<tr><td valign="top" style="padding:10px 12px 10px 0;border-bottom:1px solid #dfe2e8;color:#55607a;font-size:14px;width:130px">${escapeHtml(k)}</td><td style="padding:10px 0;border-bottom:1px solid #dfe2e8;font-size:15px">${escapeHtml(v).replace(/\n/g, '<br>')}</td></tr>`).join('')}</table>` : ''}
${m.link ? `<p style="margin:8px 0"><a href="${escapeHtml(m.link.url)}" style="display:inline-block;background:#1b2346;color:#ffffff;text-decoration:none;padding:13px 22px;border-radius:4px;font-weight:bold">${escapeHtml(m.link.label)}</a></p>` : ''}
</td></tr></table></td></tr></table></body></html>`;
  const text = [m.text, rows.map(([k, v]) => `${k}: ${v}`).join('\n'), m.link && `${m.link.label}: ${m.link.url}`].filter(Boolean).join('\n\n');
  return { html, text };
};

const deliver = async (id: string, m: { to: string[]; subject: string; html: string; text: string; replyTo?: string | null }) => {
  const sql = db();
  const key = env('RESEND_API_KEY');
  const s = await getSettings();
  const problem = !key ? 'No Resend key is set (RESEND_API_KEY).' : !s.fromEmail ? 'No sender address is set. Add one in Settings.' : !m.to.length ? 'Nobody is set to receive this. Add an address in Settings.' : '';
  if (problem) {
    await sql`update emails set status = 'failed', error = ${problem}, updated_at = now() where id = ${id}`;
    return problem;
  }
  let error = '', providerId: string | undefined;
  try {
    const send = new Resend(key).emails.send(
      { from: `${s.fromName} <${s.fromEmail}>`, to: m.to, subject: m.subject, html: m.html, text: m.text, replyTo: m.replyTo ?? undefined },
      { idempotencyKey: `email-${id}` }, // a retry after a lost answer is not sent twice
    );
    const r = await Promise.race([send, new Promise<never>((_, no) => setTimeout(() => no(new Error('Resend did not answer in time.')), 10_000))]);
    if (r.error) error = r.error.message; else providerId = r.data?.id;
  } catch (e) {
    error = e instanceof Error ? e.message : 'Could not reach Resend.';
  }
  // a delivery report can arrive before this line runs, so "sent" never replaces a later state
  if (error) await sql`update emails set status = 'failed', error = ${error}, tries = tries + 1, updated_at = now() where id = ${id}`;
  else await sql`update emails set status = 'sent', error = null, provider_id = ${providerId ?? null}, tries = tries + 1, updated_at = now() where id = ${id}`;
  return error;
};

/** Records and sends. Returns '' or what went wrong; it does not throw for a mail problem. */
export const sendMail = async (m: Mail) => {
  const { html, text } = render(m);
  const secret = m.kind === 'invite' || m.kind === 'reset'; // the body holds a sign-in link: not kept
  const subject = oneLine(m.subject);
  const [{ id }] = await db()`
    insert into emails (enquiry_id, kind, recipients, reply_to, subject, html, body)
    values (${m.enquiryId ?? null}, ${m.kind}, ${m.to}, ${m.replyTo ?? null}, ${subject}, ${secret ? null : html}, ${secret ? null : text}) returning id`;
  return deliver(id, { to: m.to, subject, html, text, replyTo: m.replyTo });
};

export const resend = async (id: string) => {
  const sql = db();
  // claimed in one step, so two people pressing the button send it once
  const [m] = await sql`update emails set status = 'queued', updated_at = now() where id = ${id} and status = 'failed' and html is not null returning *`;
  if (!m) return 'This email cannot be sent again.';
  let to = m.recipients as string[];
  if (!to.length && m.kind === 'notify') { // nobody was set at the time: use the addresses set since
    to = (await getSettings()).notify;
    await sql`update emails set recipients = ${to} where id = ${id}`;
  }
  return deliver(id, { to, subject: m.subject, html: m.html, text: m.body, replyTo: m.reply_to });
};

/** Once a day: tries again the form emails (not replies, which someone may have sent again by hand) that failed or was cut off in the last three days. */
export const retryFailed = async () => {
  const sql = db();
  await sql`update emails set status = 'failed', error = 'Interrupted while sending.' where status = 'queued' and updated_at < now() - interval '10 minutes'`;
  const rows = await sql`select id from emails where status = 'failed' and kind in ('notify', 'confirm') and html is not null and tries < 4 and created_at > now() - interval '3 days' order by created_at limit 40`;
  for (const r of rows) await resend(r.id);
  return rows.length;
};

const RANK: Record<string, number> = { queued: 0, sent: 1, delayed: 2, delivered: 3, bounced: 4, failed: 4, complained: 5 };
/** A signed delivery report from Resend. Reports can arrive twice or out of order. */
export const recordDelivery = async (raw: string, headers: Headers) => {
  const secret = env('RESEND_WEBHOOK_SECRET');
  if (!secret) return 503;
  let e: { type: string; data: { email_id?: string; bounce?: { message?: string } } };
  try {
    e = new Resend(env('RESEND_API_KEY') ?? 're_unused').webhooks.verify({
      payload: raw, webhookSecret: secret,
      headers: { id: headers.get('svix-id') ?? '', timestamp: headers.get('svix-timestamp') ?? '', signature: headers.get('svix-signature') ?? '' },
    }) as typeof e;
  } catch { return 400; }
  const status = { 'email.delivered': 'delivered', 'email.bounced': 'bounced', 'email.complained': 'complained', 'email.delivery_delayed': 'delayed', 'email.failed': 'failed' }[e.type];
  if (!status || !e.data?.email_id) return 200;
  const lower = Object.keys(RANK).filter((k) => RANK[k] < RANK[status]);
  const rows = await db()`update emails set status = ${status}, error = ${e.data.bounce?.message ?? null}, updated_at = now() where provider_id = ${e.data.email_id} and status = any(${lower}) returning id`;
  if (!rows.length) {
    // the report beat our own record of the send: ask Resend to deliver it again shortly
    const [known] = await db()`select 1 from emails where provider_id = ${e.data.email_id}`;
    const [pending] = await db()`select 1 from emails where status = 'queued' and updated_at > now() - interval '1 minute'`;
    if (!known && pending) return 503;
  }
  return 200;
};
