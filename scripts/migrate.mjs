// Applies db/migrations/*.sql in order, each once. Runs before every build; does nothing without a database.
// On Vercel only production builds touch the database, so a preview branch cannot change the live one.
import { readdir, readFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import postgres from 'postgres';
import { databaseUrl } from '../src/server/env.ts';

if (existsSync('.env')) process.loadEnvFile('.env');
const url = databaseUrl(true);
if (!url) { console.log('migrate: no DATABASE_URL, skipped'); process.exit(0); }
if (process.env.VERCEL_ENV && process.env.VERCEL_ENV !== 'production' && !process.env.MIGRATE_PREVIEW) { console.log('migrate: preview build, skipped'); process.exit(0); }

const sql = postgres(url, { max: 1, prepare: false, onnotice: () => {} });
const dir = new URL('../db/migrations/', import.meta.url);
try {
  await sql.begin(async (tx) => {
    await tx`select pg_advisory_xact_lock(727401)`; // two builds at once: one waits
    await tx`create table if not exists migrations (name text primary key, at timestamptz not null default now())`;
    const done = new Set((await tx`select name from migrations`).map((r) => r.name));
    for (const name of (await readdir(dir)).filter((f) => f.endsWith('.sql')).sort()) {
      if (done.has(name)) continue;
      await tx.unsafe(await readFile(new URL(name, dir), 'utf8'));
      await tx`insert into migrations (name) values (${name})`;
      console.log(`migrate: ${name}`);
    }
  });
  console.log('migrate: up to date');
} finally {
  await sql.end();
}
