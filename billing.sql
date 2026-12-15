begin;
create table if not exists public.willcrafty_orders (
  payment_id text primary key,
  session_id text unique not null,
  email text not null,
  plan_id text not null,
  amount integer not null check (amount > 0),
  live boolean not null,
  created_at timestamptz not null default now(),
  emailed_at timestamptz
);
alter table public.willcrafty_orders enable row level security;
revoke all on public.willcrafty_orders from public, anon, authenticated;
grant select, insert, update on public.willcrafty_orders to service_role;
create index if not exists willcrafty_orders_email on public.willcrafty_orders(email, created_at desc);
commit;
