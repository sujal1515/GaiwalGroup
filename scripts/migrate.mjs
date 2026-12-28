// Applies db/migrations/*.sql in order, each once. Runs before every build; does nothing without a database.
// On Vercel only production builds touch the database, so a preview branch cannot change the live one.
import { readdir, readFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import postgres from 'postgres';
import { databaseUrl } from '../src/server/env.ts';

if (existsSync('.env')) process.loadEnvFile('.env');
const url = databaseUrl();
if (!url) { console.log('migrate: no DATABASE_URL, skipped'); process.exit(0); }
if (process.env.VERCEL_ENV && process.env.VERCEL_ENV !== 'production' && !process.env.MIGRATE_PREVIEW) { console.log('migrate: preview build, skipped'); process.exit(0); }

if (process.env.VERCEL && /^db\..+\.supabase\.co$/.test(new URL(url).hostname)) {
  console.error('migrate: DATABASE_URL is Supabase\'s direct address, which Vercel cannot reach (IPv6 only). Use the "Transaction pooler" string, port 6543.');
  process.exit(1);
}

const sql = postgres(url, { max: 1, prepare: false, max_pipeline: 1, onnotice: () => {} });
const dir = new URL('../db/migrations/', import.meta.url);
const tables = async (tx) => (await tx`select tablename from pg_tables where schemaname = 'public'`).map((r) => r.tablename);

/** Supabase can serve every table in "public" on the web to holders of its publishable key. The site never uses that, so our tables are closed to it. */
const lock = async (tx, names) => {
  const roles = (await tx`select rolname from pg_roles where rolname in ('anon', 'authenticated', 'service_role')`).map((r) => r.rolname);
  for (const t of names) {
    await tx`alter table ${tx(`public.${t}`)} enable row level security`; // no policies: only the owner, which is us, gets in
    for (const r of roles) await tx`revoke all on table ${tx(`public.${t}`)} from ${tx(r)}`;
  }
};
try {
  await sql.begin(async (tx) => {
    await tx`select pg_advisory_xact_lock(727401)`; // two builds at once: one waits
    const before = new Set(await tables(tx));
    await tx`create table if not exists migrations (name text primary key, at timestamptz not null default now())`;
    const done = new Set((await tx`select name from migrations`).map((r) => r.name));
    for (const name of (await readdir(dir)).filter((f) => f.endsWith('.sql')).sort()) {
      if (done.has(name)) continue;
      await tx.unsafe(await readFile(new URL(name, dir), 'utf8'));
      await tx`insert into migrations (name) values (${name})`;
      console.log(`migrate: ${name}`);
    }
    await lock(tx, (await tables(tx)).filter((t) => !before.has(t)));
  });
  console.log('migrate: up to date');
} finally {
  await sql.end();
}
