begin;
create table studio.quote_links (
  token_hash text primary key,
  enquiry_id text not null references studio.appointments(id) on delete cascade,
  version_id uuid not null,
  created_at timestamptz not null default now()
);
create index quote_links_enquiry on studio.quote_links(enquiry_id);
alter table studio.quote_links enable row level security;
revoke all on studio.quote_links from public;
commit;
