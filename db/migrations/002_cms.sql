-- The whole site moves into the CMS: every text, picture and film (scripts/seed.mjs brings in what the site had).
alter table users drop constraint users_role_check;
alter table users add constraint users_role_check check (role in ('admin', 'editor', 'writer', 'enquiries'));

alter table content add column publish_at timestamptz;  -- a draft that goes live by itself
alter table content add column publish_by text;
alter table content add column review_by text;          -- a writer who asked for this draft to be published
alter table content_versions add column note text;

alter table media add column kind text not null default 'image' check (kind in ('image', 'video', 'file'));
alter table media add column ext text not null default 'webp';
alter table media add column alt text not null default '';
alter table media add column folder text not null default '';
alter table media add column width int not null default 0;  -- of the largest file
alter table media add column focus_x real not null default 50; -- the part that stays in view when cropped, in %
alter table media add column focus_y real not null default 50;
alter table media add column rev int not null default 1;    -- goes up when the file is replaced, so its address changes
alter table media add column sha text;                      -- of the files, for the ones that came with the site
alter table media add column ready boolean not null default true; -- false while a film is being uploaded
update media set width = widths[array_length(widths, 1)];

-- films, icons and drawings, kept as they are, in parts of 1 MB so that any stretch can be sent on its own
create table media_parts (
  media_id text not null references media on delete cascade,
  rev int not null,
  n int not null,
  data bytea not null,
  primary key (media_id, rev, n)
);

create table seeded (name text primary key, at timestamptz not null default now()); -- what was brought in, so a deleted picture stays deleted

-- One number that changes with every edit: a running copy of the site compares it before using what it has in memory.
create table stamp (one boolean primary key default true check (one), n bigint not null default 1);
insert into stamp default values;
create function bump_stamp() returns trigger language plpgsql set search_path = '' as $$
begin
  update public.stamp set n = n + 1;
  return null;
end $$;
create trigger bump after insert or update or delete on content for each statement execute function bump_stamp();
create trigger bump after insert or update or delete on media for each statement execute function bump_stamp();
create trigger bump after insert or update or delete on settings for each statement execute function bump_stamp();
