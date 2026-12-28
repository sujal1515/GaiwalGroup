import postgres from 'postgres';
import { databaseUrl } from './env';

let pool: postgres.Sql | undefined;
/** The shared connection. prepare: false keeps it safe behind a pooler such as Neon's. */
export const db = () => {
  if (!pool) {
    const url = databaseUrl();
    if (!url) throw new Error('DATABASE_URL is not set');
    pool = postgres(url, { max: 5, idle_timeout: 20, connect_timeout: 8, prepare: false, onnotice: () => {} });
  }
  return pool;
};
