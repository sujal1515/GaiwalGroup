import postgres from 'postgres';
import { databaseUrl } from './env';

let pool: postgres.Sql | undefined;
/** The shared connection. Supabase's transaction pooler allows neither prepared statements nor sending a query before the last one is answered. */
export const db = () => {
  if (!pool) {
    const url = databaseUrl();
    if (!url) throw new Error('DATABASE_URL is not set');
    pool = postgres(url, { max: 5, idle_timeout: 20, connect_timeout: 8, prepare: false, max_pipeline: 1, onnotice: () => {} });
  }
  return pool;
};
