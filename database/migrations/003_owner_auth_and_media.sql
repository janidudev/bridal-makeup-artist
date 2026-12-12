begin;

create table studio.auth_users (
  id text primary key,
  name text not null,
  email text not null unique,
  email_verified boolean not null default false,
  image text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table studio.auth_sessions (
  id text primary key,
  expires_at timestamptz not null,
  token text not null unique,
  ip_address text,
  user_agent text,
  user_id text not null references studio.auth_users(id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index auth_sessions_user on studio.auth_sessions(user_id);

create table studio.auth_accounts (
  id text primary key,
  account_id text not null,
  provider_id text not null,
  user_id text not null references studio.auth_users(id) on delete cascade,
  access_token text,
  refresh_token text,
  id_token text,
  access_token_expires_at timestamptz,
  refresh_token_expires_at timestamptz,
  scope text,
  password text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (provider_id, account_id)
);
create index auth_accounts_user on studio.auth_accounts(user_id);

create table studio.auth_verifications (
  id text primary key,
  identifier text not null,
  value text not null,
  expires_at timestamptz not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index auth_verifications_identifier on studio.auth_verifications(identifier);

create table studio.media_uploads (
  pathname text primary key,
  created_at timestamptz not null default now()
);
create index media_uploads_age on studio.media_uploads(created_at);

alter table studio.auth_users enable row level security;
alter table studio.auth_sessions enable row level security;
alter table studio.auth_accounts enable row level security;
alter table studio.auth_verifications enable row level security;
alter table studio.media_uploads enable row level security;
revoke all on studio.auth_users, studio.auth_sessions, studio.auth_accounts,
  studio.auth_verifications, studio.media_uploads from public;

commit;
