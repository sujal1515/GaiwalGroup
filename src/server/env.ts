// Everything the backend reads from its environment. See .env.example.
export const env = (k: string) => process.env[k]?.trim() || undefined;

/** The Postgres address. Neon adds channel_binding, which the driver would pass on to the server as a setting. */
export const databaseUrl = (direct = false) => {
  const raw = (direct && env('DATABASE_URL_UNPOOLED')) || env('DATABASE_URL') || env('POSTGRES_URL');
  if (!raw) return undefined;
  const u = new URL(raw);
  u.searchParams.delete('channel_binding');
  return u.href;
};

/** The backend works once it has a database and a secret; until then the site shows its built-in content. */
export const backendReady = () => !!databaseUrl() && (env('APP_SECRET')?.length ?? 0) >= 32;
