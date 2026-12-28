// Everything the backend reads from its environment. See .env.example.
export const env = (k: string) => process.env[k]?.trim() || undefined;

/**
 * The Postgres address: Supabase's transaction pooler (port 6543). Only its SSL settings are kept from the query string,
 * because the driver would pass anything else (pgbouncer=true, supa=...) on to the server as a setting.
 * Supabase's own connection strings leave SSL out, so it is asked for everywhere but on this computer.
 */
export const databaseUrl = () => {
  const raw = env('DATABASE_URL') || env('POSTGRES_URL');
  if (!raw) return undefined;
  const u = new URL(raw);
  for (const k of [...u.searchParams.keys()]) if (!k.startsWith('ssl')) u.searchParams.delete(k);
  if (!u.searchParams.has('sslmode') && !['localhost', '127.0.0.1', '[::1]'].includes(u.hostname)) u.searchParams.set('sslmode', 'require');
  return u.href;
};

/** The backend works once it has a database and a secret; until then the site shows its built-in content. */
export const backendReady = () => !!databaseUrl() && (env('APP_SECRET')?.length ?? 0) >= 32;
