begin;
create table studio.directory_mutations (
  request_id uuid primary key,
  owner_id text not null,
  request_hash text not null,
  result jsonb not null,
  created_at timestamptz not null default now()
);
alter table studio.directory_mutations enable row level security;
revoke all on studio.directory_mutations from public;
commit;
