-- Run once in the project SQL editor. Server-only tables.
begin;
create table public.wc_versions (
  id uuid primary key default gen_random_uuid(),
  owner uuid not null references auth.users(id) on delete cascade,
  ciphertext text not null check (octet_length(ciphertext) <= 2000000),
  consent_version text not null default 'cloud-v1',
  created_at timestamptz not null default now()
);
create index on public.wc_versions(owner,created_at desc);
create table public.wc_enquiries (
  id uuid primary key default gen_random_uuid(),
  owner uuid not null references auth.users(id) on delete cascade,
  email text not null,
  topic text not null check (topic in ('Billing','Cloud saves','Professional review','Family planning')),
  closed boolean not null default false,
  created_at timestamptz not null default now()
);
alter table public.wc_versions enable row level security;
alter table public.wc_enquiries enable row level security;
revoke all on public.wc_versions,public.wc_enquiries from anon,authenticated;
grant select,insert,delete on public.wc_versions to service_role;
grant select,insert,update,delete on public.wc_enquiries to service_role;
commit;

-- Optional Stripe Vault billing. The customer ID is never accepted from the client.
create table public.wc_customers (
 owner uuid primary key references auth.users(id) on delete cascade,
 customer text unique not null
);
alter table public.wc_customers enable row level security;
revoke all on public.wc_customers from public,anon,authenticated;
grant select,insert on public.wc_customers to service_role;
