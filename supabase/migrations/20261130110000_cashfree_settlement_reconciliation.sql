alter table public.app_operator_onboarding
  add column if not exists cashfree_schedule_option integer;

alter table public.app_operator_settlements
  add column if not exists cashfree_settlement_id text,
  add column if not exists settlement_utr text,
  add column if not exists settlement_time timestamptz;

notify pgrst, 'reload schema';
