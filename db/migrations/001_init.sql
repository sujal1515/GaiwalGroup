create table users (
  id uuid primary key default gen_random_uuid(),
  email text not null unique check (email = lower(email)),
  name text not null,
  role text not null check (role in ('admin', 'editor', 'enquiries')),
  pass_hash text,
  totp_secret text,          -- encrypted with APP_SECRET
  totp_on boolean not null default false,
  totp_last bigint not null default 0, -- last code window used, so a code works once
  recovery text[] not null default '{}', -- hashes of one-time recovery codes
  disabled boolean not null default false,
  last_login timestamptz,
  created_at timestamptz not null default now()
);
create table sessions (
  id text primary key,       -- hash of the cookie
  user_id uuid not null references users on delete cascade,
  mfa boolean not null default false,
  agent text,
  created_at timestamptz not null default now(),
  seen_at timestamptz not null default now(),
  expires_at timestamptz not null
);
create index on sessions (user_id);
create table tokens (        -- invitations and password resets
  id text primary key,       -- hash of the token in the link
  user_id uuid not null references users on delete cascade,
  expires_at timestamptz not null
);
create table audit (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  user_id uuid references users on delete set null,
  who text not null,
  action text not null,
  target text
);
create index on audit (at desc);

create table rate_limits (
  key text primary key,
  n int not null,
  resets_at timestamptz not null
);

create table content (
  key text primary key,
  draft jsonb,
  draft_rev int not null default 0,
  draft_by text,
  draft_at timestamptz,
  published jsonb,
  published_at timestamptz
);
create table content_versions (
  id bigint generated always as identity primary key,
  key text not null,
  value jsonb not null,
  by text not null,
  at timestamptz not null default now()
);
create index on content_versions (key, id desc);
create table settings (key text primary key, value jsonb not null);

create table media (
  id text primary key,
  name text not null,
  ratio numeric(7,4) not null,
  widths int[] not null,
  bytes int not null,
  by text,
  created_at timestamptz not null default now()
);
create table media_files (
  media_id text not null references media on delete cascade,
  width int not null,
  data bytea not null,
  primary key (media_id, width)
);

create table files (         -- CVs
  id uuid primary key default gen_random_uuid(),
  token text not null,       -- hash of the upload token
  name text not null,
  mime text not null,
  size int not null,
  created_at timestamptz not null default now()
);
create table file_parts (
  file_id uuid not null references files on delete cascade,
  n int not null,
  data bytea not null,
  primary key (file_id, n)
);

create table enquiries (
  id uuid primary key default gen_random_uuid(),
  ref int generated always as identity (start with 1001) unique,
  form text not null check (form in ('contact', 'partner', 'careers')),
  name text not null,
  email text not null,
  phone text not null,
  topic text,
  message text not null default '',
  details jsonb not null default '{}',
  file_id uuid references files on delete set null,
  status text not null default 'new' check (status in ('new', 'open', 'won', 'closed', 'spam')),
  assigned_to uuid references users on delete set null,
  page text,
  source text,
  country text,
  dedupe text unique,
  created_at timestamptz not null default now(),
  read_at timestamptz
);
create index on enquiries (created_at desc);
create index on enquiries (status, created_at desc);
create table enquiry_notes (
  id bigint generated always as identity primary key,
  enquiry_id uuid not null references enquiries on delete cascade,
  at timestamptz not null default now(),
  who text not null,
  kind text not null check (kind in ('note', 'change', 'reply')),
  body text not null
);
create index on enquiry_notes (enquiry_id);

create table emails (
  id uuid primary key default gen_random_uuid(),
  enquiry_id uuid references enquiries on delete cascade,
  kind text not null,
  recipients text[] not null,
  reply_to text,
  subject text not null,
  html text,                 -- kept for sending again; not stored for sign-in links
  body text,
  status text not null default 'queued',
  tries int not null default 0,
  provider_id text,
  error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on emails (created_at desc);
create index on emails (provider_id);
create index on emails (enquiry_id);

create table hits (
  id uuid primary key,
  at timestamptz not null default now(),
  kind text not null check (kind in ('view', 'event')),
  name text,                 -- events only
  path text not null,
  visitor text not null,     -- changes every day; no address or cookie behind it
  referrer text,
  source text, medium text, campaign text,
  country text, device text, browser text, os text,
  seconds int not null default 0,
  scroll int not null default 0
);
create index on hits (at);
