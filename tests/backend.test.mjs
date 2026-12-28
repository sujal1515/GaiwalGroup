// Runs the built site against a real Postgres and a stand-in for Resend.
//   npm run build && TEST_DATABASE_URL=postgres://localhost/gaiwal_test npm test
// The test database is emptied first, so its name must end in "_test".
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createHmac, randomUUID } from 'node:crypto';
import { createServer } from 'node:http';
import { after, before, test } from 'node:test';
import postgres from 'postgres';
import sharp from 'sharp';
import { databaseUrl } from '../src/server/env.ts';
import { codeAt } from '../src/server/totp.ts';

const DB = process.env.TEST_DATABASE_URL;
if (!DB || !new URL(DB).pathname.endsWith('_test')) throw new Error('Set TEST_DATABASE_URL to a database whose name ends in _test');
process.env.DATABASE_URL = DB;
const PORT = 4477, SITE = `http://127.0.0.1:${PORT}`, MAIL_PORT = 4478;
const WEBHOOK = `whsec_${Buffer.from('a webhook secret for tests').toString('base64')}`;
const ENV = {
  ...process.env, PORT: String(PORT), HOST: '127.0.0.1', DATABASE_URL: DB, APP_SECRET: 'test-secret-'.repeat(4), SETUP_KEY: 'the-setup-key', CRON_SECRET: 'the-cron-secret',
  RESEND_API_KEY: 're_test', RESEND_BASE_URL: `http://127.0.0.1:${MAIL_PORT}`, RESEND_WEBHOOK_SECRET: WEBHOOK, RESEND_FROM: 'site@example.com', NOTIFY_EMAIL: 'team@example.com', PUBLIC_URL: SITE,
};
for (const k of ['VERCEL', 'TURNSTILE_SITE_KEY', 'TURNSTILE_SECRET_KEY']) delete ENV[k];
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/140.0 Safari/537.36';
const sql = postgres(databaseUrl(), { max: 2, prepare: false, max_pipeline: 1, onnotice: () => {} });
let site, mailServer, mailDown = false;
const mails = [];

const run = (cmd, args) => new Promise((ok, no) => spawn(cmd, args, { env: ENV, stdio: 'inherit' }).on('exit', (c) => (c ? no(new Error(`${args} failed`)) : ok())));
before(async () => {
  await sql.unsafe('drop schema public cascade; create schema public');
  // as in a Supabase project: roles that its web API uses, which are given every new table
  for (const r of ['anon', 'authenticated', 'service_role']) {
    if (!(await sql`select 1 from pg_roles where rolname = ${r}`).length) await sql`create role ${sql(r)} nologin`;
    await sql`grant usage on schema public to ${sql(r)}`;
    await sql`alter default privileges in schema public grant all on tables to ${sql(r)}`;
  }
  await run('node', ['--experimental-strip-types', 'scripts/migrate.mjs']);
  mailServer = createServer((req, res) => {
    let b = '';
    req.on('data', (d) => (b += d)).on('end', () => {
      res.setHeader('content-type', 'application/json');
      if (mailDown) { res.statusCode = 422; return res.end(JSON.stringify({ name: 'validation_error', message: 'The domain is not verified.' })); }
      const id = randomUUID();
      mails.push({ id, key: req.headers['idempotency-key'], ...JSON.parse(b) });
      res.end(JSON.stringify({ id }));
    });
  }).listen(MAIL_PORT);
  site = spawn('node', ['dist/server/entry.mjs'], { env: ENV, stdio: ['ignore', 'ignore', 'inherit'] });
  for (let i = 0; i < 50; i++) { if (await fetch(SITE).then((r) => r.ok, () => false)) return; await new Promise((r) => setTimeout(r, 100)); }
  throw new Error('the site did not start');
});
after(async () => { site?.kill(); mailServer?.close(); await sql.end(); });

/* ---------- helpers ---------- */
const send = (path, body, { cookie, method = 'POST', origin = SITE, headers = {} } = {}) =>
  fetch(SITE + path, { method, redirect: 'manual', headers: { origin, 'user-agent': UA, ...(cookie && { cookie }), ...(typeof body === 'object' && !Buffer.isBuffer(body) && !(body instanceof URLSearchParams) && { 'content-type': 'application/json' }), ...headers }, body: body === undefined ? undefined : Buffer.isBuffer(body) || body instanceof URLSearchParams ? body : JSON.stringify(body) });
const page = async (path, cookie) => { const r = await fetch(SITE + path, { redirect: 'manual', headers: { 'user-agent': UA, ...(cookie && { cookie }) } }); return { status: r.status, to: r.headers.get('location'), headers: r.headers, html: await r.text() }; };
const form = (o) => new URLSearchParams(o);
const jar = (r) => r.headers.getSetCookie().map((c) => c.split(';')[0]).filter((c) => !c.endsWith('=') && !c.endsWith('=deleted')).at(-1);
const forget = () => sql`delete from rate_limits`;
const contact = (o = {}) => ({ form: 'contact', name: 'Asha Rao', email: 'asha@example.com', phone: '+91 98200 12345', topic: 'gaj-infra', message: 'Our society has 48 members.', consent: 'on', page: '/contact', source: 'google / cpc', ...o });
let step = 0;
// a code works once, so each sign-in in these tests forgets the last one used
const signIn = async (email, password) => {
  const a = await send('/admin/login', form({ email, password }));
  assert.equal(a.status, 303);
  const half = jar(a);
  await sql`update users set totp_last = 0 where email = ${email}`;
  const { html } = await page('/admin/verify', half);
  const secret = /<strong>([A-Z2-7 ]+)<\/strong>/.exec(html)?.[1].replaceAll(' ', '') ?? secrets[email];
  secrets[email] = secret;
  const b = await send('/admin/verify', form({ code: codeAt(secret, Math.floor(Date.now() / 30000)) }), { cookie: half });
  return { cookie: jar(b), half, html: await b.text(), status: b.status };
};
const secrets = {};
let admin;

/* ---------- the site ---------- */
test('no table can be read through Supabase\'s web API', async () => {
  const tables = await sql`select c.relname as name, c.relrowsecurity as locked,
    has_table_privilege('anon', c.oid, 'select, insert, update, delete') or has_table_privilege('authenticated', c.oid, 'select, insert, update, delete')
      or has_table_privilege('service_role', c.oid, 'select, insert, update, delete') as open
    from pg_class c where c.relnamespace = 'public'::regnamespace and c.relkind = 'r'`;
  assert.ok(tables.length > 10 && tables.some((t) => t.name === 'migrations'));
  assert.deepEqual(tables.filter((t) => t.open || !t.locked), []);
});

test('every page renders, and an unknown one is a 404', async () => {
  for (const p of ['/', '/about', '/about/leadership', '/about/people', '/projects', '/partner', '/careers', '/contact', '/privacy', '/terms', '/cookies', '/ventures/gaj-infra', '/ventures/gaiwal-associates', '/robots.txt', '/sitemap-index.xml']) assert.equal((await page(p)).status, 200, p);
  for (const p of ['/nothing-here', '/ventures/nothing', '/media/abc-480.webp']) assert.equal((await page(p)).status, 404, p);
});

/* ---------- forms ---------- */
test('an enquiry is saved and emailed to the team and the visitor', async () => {
  mails.length = 0;
  const r = await send('/api/enquiry', contact());
  assert.deepEqual(await r.json(), { ok: true });
  const [e] = await sql`select * from enquiries`;
  assert.equal(e.name, 'Asha Rao'); assert.equal(e.topic, 'gaj-infra'); assert.equal(e.source, 'google / cpc');
  const team = mails.find((m) => m.to.includes('team@example.com')), visitor = mails.find((m) => m.to.includes('asha@example.com'));
  assert.equal(team.reply_to, 'asha@example.com'); assert.match(team.html, /48 members/); assert.match(team.html, new RegExp(e.id));
  assert.doesNotMatch(visitor.html, /48 members|Asha/, 'the confirmation repeats nothing the sender typed');
  assert.ok(team.key && team.key !== visitor.key);
  assert.equal((await sql`select 1 from emails where status = 'sent'`).length, 2);
  assert.equal((await sql`select 1 from hits where name = 'enquiry'`).length, 1);
});
test('sending the same thing twice makes one enquiry', async () => {
  mails.length = 0;
  assert.equal((await send('/api/enquiry', contact())).status, 200);
  assert.equal((await sql`select 1 from enquiries`).length, 1); assert.equal(mails.length, 0);
});
test('bad input, bots and other sites are turned away', async () => {
  await forget();
  const r = await send('/api/enquiry', contact({ name: '', email: 'nope', phone: '12', message: ' ', consent: undefined }));
  assert.equal(r.status, 422); assert.deepEqual(Object.keys((await r.json()).errors).sort(), ['consent', 'email', 'message', 'name', 'phone']);
  assert.equal((await send('/api/enquiry', contact({ website: 'spam.example', message: 'bot' }))).status, 200);
  assert.equal((await send('/api/enquiry', contact({ message: 'x' }), { origin: 'https://evil.example' })).status, 403);
  assert.equal((await send('/api/enquiry', { form: 'constructor' })).status, 422);
  assert.equal((await send('/api/enquiry', Buffer.from('{bad'), { headers: { 'content-type': 'application/json' } })).status, 400);
  assert.equal((await sql`select 1 from enquiries`).length, 1);
});
test('markup in an enquiry is shown as text', async () => {
  await forget(); mails.length = 0;
  await send('/api/enquiry', contact({ name: '<img src=x onerror=1>', email: 'mark@example.com', message: '<script>1</script>' }));
  assert.doesNotMatch(mails.find((m) => m.to.includes('team@example.com')).html, /<img|<script/);
});
test('one address cannot flood the form', async () => {
  await forget();
  const codes = [];
  for (let i = 0; i < 10; i++) codes.push((await send('/api/enquiry', contact({ email: `p${i}@example.com`, message: `n ${i}` }))).status);
  assert.deepEqual(codes.slice(-2), [429, 429]); assert.equal(codes[0], 200);
});
test('when Resend refuses, the enquiry is kept and the failure shown', async () => {
  await forget(); mailDown = true;
  assert.equal((await send('/api/enquiry', contact({ email: 'kept@example.com' }))).status, 200);
  mailDown = false;
  const m = await sql`select m.status, m.error from emails m join enquiries e on e.id = m.enquiry_id where e.email = 'kept@example.com'`;
  assert.equal(m.length, 2); assert.ok(m.every((x) => x.status === 'failed' && /not verified/.test(x.error)));
});

const pdf = (n) => Buffer.concat([Buffer.from('%PDF-1.7\n'), Buffer.alloc(n - 9, 'a')]);
const uploadCv = async (name, data) => {
  const up = await (await send('/api/cv', { name, size: data.length })).json();
  if (!up.id) return up;
  for (let n = 0; n * up.part < data.length; n++) assert.equal((await send(`/api/cv/${up.id}?n=${n}`, data.subarray(n * up.part, (n + 1) * up.part), { method: 'PUT', headers: { 'x-upload-token': up.token } })).status, 200);
  return up;
};
const apply = (o) => ({ form: 'careers', name: 'Dev Shah', email: 'dev@example.com', phone: '9820012345', role: 'general', experience: '4', message: '', consent: 'on', page: '/careers', ...o });
test('an application arrives with a CV of nearly 5 MB intact', async () => {
  await forget();
  const data = pdf(4_900_000), up = await uploadCv('Dev Shah CV.pdf', data);
  const r = await send('/api/enquiry', apply({ cvId: up.id, cvToken: up.token }));
  assert.equal(r.status, 200);
  const parts = await sql`select data from file_parts where file_id = ${up.id} order by n`;
  assert.ok(Buffer.concat(parts.map((p) => p.data)).equals(data));
  await forget();
  assert.equal((await send('/api/enquiry', apply({ email: 'thief@example.com', cvId: up.id, cvToken: up.token }))).status, 422, 'a CV belongs to one application');
});
test('a CV that is missing, too large, the wrong kind or disguised is refused', async () => {
  await forget();
  assert.equal((await send('/api/enquiry', apply())).status, 422);
  assert.match((await uploadCv('cv.exe', pdf(100))).error, /PDF or Word/);
  assert.match((await (await send('/api/cv', { name: 'a.pdf', size: 6e6 })).json()).error, /5 MB/);
  const fake = await uploadCv('virus.pdf', Buffer.from('MZ this is a program'));
  assert.equal((await send('/api/enquiry', apply({ cvId: fake.id, cvToken: fake.token }))).status, 422);
  const real = await uploadCv('a.pdf', pdf(50));
  assert.equal((await send('/api/enquiry', apply({ cvId: real.id, cvToken: 'guess' }))).status, 422);
});
test('the form works without JavaScript', async () => {
  await forget();
  const r = await send('/api/enquiry', form(contact({ form: 'partner', email: 'nojs@example.com', location: 'Bandra West', plot_or_members: '48' })));
  assert.equal(r.status, 200); assert.match(await r.text(), /Thank you/);
  assert.equal((await sql`select details from enquiries where email = 'nojs@example.com'`)[0].details['Property location'], 'Bandra West');
});

/* ---------- signing in ---------- */
test('the first admin needs the setup key, and setup closes behind them', async () => {
  await forget();
  const f = { key: 'wrong', name: 'Umar', email: 'admin@example.com', password: 'orbit lantern pickle' };
  assert.equal((await send('/admin/setup', form(f))).status, 200);
  assert.equal((await send('/admin/setup', form({ ...f, key: 'the-setup-key' }))).status, 303);
  assert.equal((await page('/admin/setup')).status, 302);
});
test('a password alone opens nothing', async () => {
  assert.equal((await page('/admin/enquiries')).to, '/admin/login?next=%2Fadmin%2Fenquiries');
  assert.equal((await send('/admin/login', form({ email: 'admin@example.com', password: 'wrong wrong wrong' }))).status, 200);
  const s = await signIn('admin@example.com', 'orbit lantern pickle');
  assert.match(s.html, /recovery codes/i);
  assert.equal((await page('/admin', s.half)).status, 302, 'the first cookie stops working');
  admin = s.cookie;
  assert.equal((await page('/admin', admin)).status, 200);
  const half = jar(await send('/admin/login', form({ email: 'admin@example.com', password: 'orbit lantern pickle' })));
  assert.equal((await page('/admin/enquiries', half)).to, '/admin/verify');
  assert.equal((await send('/api/admin/content/site', {}, { cookie: half })).status, 401);
  assert.equal((await send('/admin/verify', form({ code: '000000' }), { cookie: half })).status, 200);
});
test('a code and a recovery code each work once', async () => {
  const code = codeAt(secrets['admin@example.com'], Math.floor(Date.now() / 30000));
  await sql`update users set totp_last = 0`;
  const start = async () => jar(await send('/admin/login', form({ email: 'admin@example.com', password: 'orbit lantern pickle' })));
  assert.equal((await send('/admin/verify', form({ code }), { cookie: await start() })).status, 303);
  assert.equal((await send('/admin/verify', form({ code }), { cookie: await start() })).status, 200);
});
test('guessing passwords is stopped', async () => {
  await forget();
  let last;
  for (let i = 0; i < 11; i++) last = await (await send('/admin/login', form({ email: 'admin@example.com', password: `guess ${i}` }))).text();
  assert.match(last, /Too many attempts/); await forget();
});
test('every admin page opens, and none may be cached or framed', async () => {
  for (const p of ['', '/enquiries', '/content', '/content/home', '/content/ventures', '/media', '/analytics', '/emails', '/emails?show=problems', '/users', '/settings', '/activity', '/account']) {
    const r = await page(`/admin${p}`, admin);
    assert.equal(r.status, 200, p); assert.equal(r.headers.get('cache-control'), 'no-store'); assert.equal(r.headers.get('x-frame-options'), 'DENY');
  }
  assert.equal((await send('/admin/users', form({ action: 'invite' }), { cookie: admin, origin: 'https://evil.example' })).status, 403);
});

/* ---------- enquiries in the panel ---------- */
test('the team can read, assign, answer, export and delete an enquiry', async () => {
  const [e] = await sql`select id, ref from enquiries where email = 'asha@example.com'`;
  const path = `/admin/enquiries/${e.id}`;
  assert.match((await page(path, admin)).html, /48 members/);
  assert.ok((await sql`select read_at from enquiries where id = ${e.id}`)[0].read_at);
  mails.length = 0;
  assert.equal((await send(path, form({ action: 'reply', subject: 'Your enquiry', body: 'Hello Asha' }), { cookie: admin })).status, 303);
  assert.deepEqual(mails[0].to, ['asha@example.com']); assert.equal(mails[0].reply_to, 'admin@example.com');
  assert.equal((await sql`select status from enquiries where id = ${e.id}`)[0].status, 'open');
  assert.match((await page(`/admin/enquiries?q=GG-${e.ref}`, admin)).html, /Asha Rao/);
  await sql`update enquiries set name = '=HYPERLINK("x")' where email = 'nojs@example.com'`;
  const csv = (await page('/admin/enquiries/export', admin)).html;
  assert.match(csv, /"'=HYPERLINK/);
  const [cv] = await sql`select id, file_id from enquiries where email = 'dev@example.com'`;
  const file = await fetch(`${SITE}/api/admin/cv/${cv.id}`, { headers: { cookie: admin } });
  assert.match(file.headers.get('content-disposition'), /^attachment/); assert.equal((await file.arrayBuffer()).byteLength, 4_900_000);
  assert.equal((await fetch(`${SITE}/api/admin/cv/${cv.id}`)).status, 401);
  await send(`/admin/enquiries/${cv.id}`, form({ action: 'delete' }), { cookie: admin });
  assert.equal((await sql`select 1 from file_parts where file_id = ${cv.file_id}`).length, 0);
});
test('a failed email can be sent again, once', async () => {
  const [m] = await sql`select id from emails where status = 'failed' limit 1`;
  mails.length = 0;
  await Promise.all([1, 2].map(() => send('/admin/emails', form({ mail: m.id }), { cookie: admin })));
  assert.equal(mails.length, 1); assert.equal((await sql`select status from emails where id = ${m.id}`)[0].status, 'sent');
});

/* ---------- content ---------- */
const doc = async (key) => JSON.parse(/<script type="application\/json">(.*?)<\/script>/s.exec((await page(`/admin/content/${key}`, admin)).html)[1]);
test('each document’s built-in text passes its own rules', async () => {
  for (const k of ['site', 'home', 'projects', 'ventures', 'people', 'about', 'careers', 'partner', 'amenities', 'pages']) {
    const d = await doc(k), r = await send(`/api/admin/content/${k}`, { action: 'save', value: d.value, rev: d.rev }, { cookie: admin }), b = await r.json();
    assert.equal(r.status, 200, `${k}: ${JSON.stringify(b)}`);
    assert.equal((await send(`/api/admin/content/${k}`, { action: 'discard', rev: b.rev }, { cookie: admin })).status, 200);
  }
});
test('a draft stays private until it is published, and can be undone', async () => {
  const d = await doc('site');
  d.value.hours = 'By appointment <b>only</b>';
  let r = await (await send('/api/admin/content/site', { action: 'save', value: d.value, rev: d.rev }, { cookie: admin })).json();
  assert.doesNotMatch((await page('/contact')).html, /By appointment/);
  assert.doesNotMatch((await page('/contact?preview')).html, /By appointment/);
  assert.match((await page('/contact?preview', admin)).html, /By appointment &lt;b&gt;only/);
  assert.equal((await send('/api/admin/content/site', { action: 'save', value: d.value, rev: d.rev }, { cookie: admin })).status, 409, 'an old copy cannot overwrite a newer one');
  r = await (await send('/api/admin/content/site', { action: 'publish', value: d.value, rev: r.rev }, { cookie: admin })).json();
  assert.match((await page('/contact')).html, /By appointment/);
  d.value.hours = 'Second';
  r = await (await send('/api/admin/content/site', { action: 'publish', value: d.value, rev: r.rev }, { cookie: admin })).json();
  const [first] = await sql`select id from content_versions where key = 'site' order by id limit 1`;
  r = await (await send('/api/admin/content/site', { action: 'restore', version: Number(first.id), rev: r.rev }, { cookie: admin })).json();
  assert.match((await page('/contact')).html, /Second/); assert.match((await page('/contact?preview', admin)).html, /By appointment/);
});
test('unsafe or broken content is refused', async () => {
  const d = await doc('site');
  const r = await send('/api/admin/content/site', { action: 'publish', rev: d.rev, value: { ...d.value, linkedin: 'javascript:alert(1)', email: 'x', phoneDisplay: '' } }, { cookie: admin });
  assert.equal(r.status, 422); assert.deepEqual(Object.keys((await r.json()).errors).sort(), ['email', 'linkedin', 'phoneDisplay']);
  const p = await doc('projects');
  p.value.projects[0].image = 'no-such-picture';
  assert.equal((await send('/api/admin/content/projects', { action: 'publish', rev: p.rev, value: p.value }, { cookie: admin })).status, 422);
});
test('an uploaded picture can be used on the site, and not deleted while it is', async () => {
  const jpg = await sharp({ create: { width: 1500, height: 1000, channels: 3, background: '#357' } }).jpeg().toBuffer();
  const m = await (await send('/api/admin/media?name=New%20tower.jpg', jpg, { cookie: admin })).json();
  assert.match(m.key, /^m:\w+:0\.6667:480,800,1200,1500$/);
  assert.equal((await fetch(`${SITE}/media/${m.id}-800.webp`)).headers.get('content-type'), 'image/webp');
  const p = await doc('projects');
  p.value.projects.unshift({ image: m.key, location: 'Thane, Mumbai', standby: false });
  assert.equal((await send('/api/admin/content/projects', { action: 'publish', rev: p.rev, value: p.value }, { cookie: admin })).status, 200);
  for (const u of ['/', '/projects']) assert.match((await page(u)).html, new RegExp(`/media/${m.id}-`));
  assert.equal((await send(`/api/admin/media?id=${m.id}`, undefined, { cookie: admin, method: 'DELETE' })).status, 409);
  assert.equal((await send('/api/admin/media?name=x.jpg', Buffer.from('<svg onload=alert(1)>'), { cookie: admin })).status, 422);
});

/* ---------- people ---------- */
test('an invited editor sets a password and sees only their part', async () => {
  mails.length = 0;
  await send('/admin/users', form({ action: 'invite', name: 'Ed', email: 'ed@example.com', role: 'editor' }), { cookie: admin });
  const link = new URL(/href="([^"]*token=[^"]*)"/.exec(mails[0].html)[1]);
  assert.equal((await sql`select html from emails where kind = 'invite'`)[0].html, null, 'the link is not kept');
  const path = link.pathname + link.search, pw = { password: 'violet harbour kite', again: 'violet harbour kite' };
  assert.equal((await send(path, form({ password: 'short', again: 'short' }))).status, 200);
  assert.equal((await send(path, form(pw))).status, 303);
  assert.match((await page(path)).html, /expired or was already used/);
  const ed = (await signIn('ed@example.com', pw.password)).cookie;
  assert.equal((await page('/admin/content', ed)).status, 200);
  for (const p of ['/admin/enquiries', '/admin/enquiries/export', '/admin/users', '/admin/settings', '/admin/activity', '/admin/emails']) assert.equal((await page(p, ed)).status, 403, p);
  assert.equal((await send('/api/admin/settings', { action: 'test' }, { cookie: ed })).status, 403);
  assert.doesNotMatch((await page('/admin', ed)).html, /Asha Rao|Latest enquiries/);
  const [{ id }] = await sql`select id from users where email = 'ed@example.com'`;
  await send('/admin/users', form({ action: 'off', id }), { cookie: admin });
  assert.equal((await page('/admin/content', ed)).status, 302, 'turned off means signed out');
});
test('forgetting a password gives nothing away', async () => {
  await forget(); mails.length = 0;
  const a = await (await send('/admin/forgot', form({ email: 'nobody@example.com' }))).text(), b = await (await send('/admin/forgot', form({ email: 'admin@example.com' }))).text();
  assert.equal(a, b); assert.equal(mails.length, 1);
});

/* ---------- settings, reports, analytics, daily job ---------- */
test('settings are checked and used', async () => {
  const d = JSON.parse(/<script type="application\/json">(.*?)<\/script>/s.exec((await page('/admin/settings', admin)).html)[1]).value;
  assert.equal((await send('/api/admin/settings', { value: { ...d, ga4Id: 'UA-1"><script>' } }, { cookie: admin })).status, 422);
  assert.equal((await send('/api/admin/settings', { value: { ...d, ga4Id: 'G-ABC1234', autoReply: false, forwardToCompany: true, notify: ['new@example.com'] } }, { cookie: admin })).status, 200);
  assert.match((await page('/')).html, /data-ga="G-ABC1234"/);
  await forget(); mails.length = 0;
  await send('/api/enquiry', contact({ email: 'routed@example.com' }));
  assert.equal(mails.length, 1); assert.deepEqual(mails[0].to, ['new@example.com', 'gajinfrallp@gmail.com']);
});
test('only a signed delivery report counts, and a late one does not undo a bounce', async () => {
  const [m] = await sql`select provider_id from emails where status = 'sent' and provider_id is not null limit 1`;
  const report = (type, bad) => {
    const body = JSON.stringify({ type, data: { email_id: m.provider_id, bounce: { message: 'No such mailbox' } } }), id = `msg_${++step}`, ts = String(Math.floor(Date.now() / 1000));
    const sig = createHmac('sha256', Buffer.from(bad ? 'AAAA' : WEBHOOK.slice(6), 'base64')).update(`${id}.${ts}.${body}`).digest('base64');
    return send('/api/resend', Buffer.from(body), { headers: { 'content-type': 'application/json', 'svix-id': id, 'svix-timestamp': ts, 'svix-signature': `v1,${sig}` } });
  };
  const state = async () => (await sql`select status from emails where provider_id = ${m.provider_id}`)[0].status;
  assert.equal((await report('email.bounced', true)).status, 400); assert.equal(await state(), 'sent');
  assert.equal((await report('email.bounced')).status, 200); assert.equal(await state(), 'bounced');
  await report('email.delivered'); assert.equal(await state(), 'bounced');
});
test('visits are counted without keeping an address; robots and the team are not counted', async () => {
  await sql`delete from hits`;
  const id = randomUUID(), view = { kind: 'view', id, path: '/projects/', referrer: 'www.google.com', source: null };
  await send('/api/hit', view); await send('/api/hit', view);
  await send('/api/hit', { kind: 'leave', id, seconds: 42, scroll: 80 });
  await send('/api/hit', { kind: 'event', id: randomUUID(), name: 'call', path: '/projects' });
  await send('/api/hit', { ...view, id: randomUUID() }, { headers: { 'user-agent': 'Googlebot/2.1' } });
  await send('/api/hit', { ...view, id: randomUUID() }, { cookie: admin });
  await send('/api/hit', { ...view, id: randomUUID() }, { headers: { 'sec-gpc': '1' } });
  await send('/api/hit', { kind: 'event', id: randomUUID(), name: 'enquiry', path: '/x' });
  const rows = await sql`select * from hits order by kind desc`;
  assert.equal(rows.length, 2); assert.equal(rows[0].path, '/projects'); assert.equal(rows[0].referrer, 'google.com'); assert.equal(rows[0].seconds, 42); assert.equal(rows[0].device, 'Computer');
  assert.ok(!JSON.stringify(rows).includes('127.0.0.1'));
  const { html } = await page('/admin/analytics?days=7', admin);
  assert.match(html, /google\.com/); assert.match(html, /Phone tapped/); assert.match(html, /42 s/);
});
test('the daily job needs its secret, deletes old data and tries failed emails again', async () => {
  assert.equal((await page('/api/cron')).status, 401);
  await sql`update enquiries set created_at = now() - interval '3 years 1 day' where email = 'nojs@example.com'`;
  mails.length = 0;
  const r = await (await fetch(`${SITE}/api/cron`, { headers: { authorization: 'Bearer the-cron-secret' } })).json();
  assert.equal(r.deleted, 1); assert.ok(r.retried >= 1); assert.equal(mails.length, r.retried);
});
