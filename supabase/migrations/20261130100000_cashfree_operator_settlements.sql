-- Cashfree Easy Split ledger. Platform commission is stored as an order snapshot.
alter table public.app_operator_onboarding
  add column if not exists cashfree_vendor_id text,
  add column if not exists cashfree_vendor_status text,
  add column if not exists cashfree_vendor_synced_at timestamptz,
  add column if not exists cashfree_vendor_error text;

create table if not exists public.app_settlement_settings (
  id boolean primary key default true check (id),
  platform_commission_percent numeric(5,2) not null check (platform_commission_percent >= 0 and platform_commission_percent < 100),
  updated_at timestamptz not null default now()
);
insert into public.app_settlement_settings(id, platform_commission_percent)
values (true, 7.00)
on conflict (id) do update set platform_commission_percent = excluded.platform_commission_percent, updated_at = now();
alter table public.app_settlement_settings enable row level security;
revoke all on public.app_settlement_settings from anon, authenticated;
grant all on public.app_settlement_settings to service_role;

create table if not exists public.app_operator_settlements (
  order_id text primary key references public.app_payment_orders(order_id) on delete restrict,
  operator_id uuid not null references public.app_operators(id) on delete restrict,
  cashfree_vendor_id text,
  gross_amount numeric(12,2) not null check (gross_amount > 0),
  platform_commission_percent numeric(5,2) not null check (platform_commission_percent >= 0 and platform_commission_percent < 100),
  platform_commission_amount numeric(12,2) not null check (platform_commission_amount >= 0),
  operator_amount numeric(12,2) not null check (operator_amount >= 0),
  status text not null default 'awaiting_payment' check (status in ('awaiting_payment','waiting_window','ready','processing','submitted','settled','failed','blocked')),
  settlement_due_at timestamptz,
  idempotency_key uuid not null default gen_random_uuid(),
  attempt_count integer not null default 0,
  split_response jsonb,
  last_error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  split_submitted_at timestamptz,
  settled_at timestamptz
);
create index if not exists app_operator_settlements_due_idx
  on public.app_operator_settlements(status, settlement_due_at);
alter table public.app_operator_settlements enable row level security;
revoke all on public.app_operator_settlements from anon, authenticated;
grant all on public.app_operator_settlements to service_role;

notify pgrst, 'reload schema';
