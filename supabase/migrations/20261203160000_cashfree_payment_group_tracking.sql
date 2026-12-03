-- Persist the payment method group returned by Cashfree after server verification.
alter table public.app_payment_orders
  add column if not exists payment_group text;

notify pgrst, 'reload schema';
