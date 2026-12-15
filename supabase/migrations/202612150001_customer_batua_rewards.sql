-- Admin-managed, non-reloadable promotional Batua credits. This is not a cash wallet.
create table if not exists public.app_customer_batua_ledger (
  id uuid primary key default gen_random_uuid(),
  customer_user_id uuid not null references auth.users(id) on delete cascade,
  amount numeric(12,2) not null check (amount <> 0),
  reason text not null check (char_length(trim(reason)) between 3 and 300),
  created_by uuid not null references auth.users(id),
  created_at timestamptz not null default now()
);

create index if not exists app_customer_batua_ledger_customer_created_idx
  on public.app_customer_batua_ledger(customer_user_id, created_at desc);

alter table public.app_customer_batua_ledger enable row level security;
revoke all on table public.app_customer_batua_ledger from public, anon, authenticated;

create or replace function public.app_admin_list_customer_batua(
  p_search text default '',
  p_limit integer default 50,
  p_offset integer default 0
)
returns table (
  customer_user_id uuid,
  customer_name text,
  email text,
  phone text,
  batua_balance numeric,
  booking_count bigint,
  latest_booking_at timestamptz,
  activity_count bigint,
  total_count bigint
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null or not coalesce(public.app_is_admin(), false) then
    raise exception 'Admin access required';
  end if;

  return query
  with customer_rows as (
    select u.id as user_id,
           coalesce(nullif(trim(u.raw_user_meta_data ->> 'full_name'), ''),
                    nullif(trim(last_booking.customer_name), ''), 'Customer') as full_name,
           coalesce(nullif(trim(u.email), ''), '') as user_email,
           coalesce(nullif(trim(u.raw_user_meta_data ->> 'mobile'), ''),
                    nullif(trim(last_booking.customer_phone), ''), '') as user_phone,
           coalesce(bookings.booking_count, 0)::bigint as booking_count,
           bookings.latest_booking_at,
           coalesce(ledger.batua_balance, 0)::numeric(12,2) as batua_balance,
           coalesce(ledger.activity_count, 0)::bigint as activity_count
      from auth.users u
      left join lateral (
        select count(*)::bigint as booking_count, max(b.created_at) as latest_booking_at
          from public.app_bookings b
         where b.customer_user_id = u.id
      ) bookings on true
      left join lateral (
        select b.customer_name, b.customer_phone
          from public.app_bookings b
         where b.customer_user_id = u.id
         order by b.created_at desc nulls last
         limit 1
      ) last_booking on true
      left join lateral (
        select sum(l.amount) as batua_balance, count(*)::bigint as activity_count
          from public.app_customer_batua_ledger l
         where l.customer_user_id = u.id
      ) ledger on true
     where not exists (select 1 from public.admin_users a where a.user_id = u.id)
       and not exists (select 1 from public.app_operators o where lower(o.email) = lower(u.email))
       and not exists (select 1 from public.app_crew c where lower(c.email) = lower(u.email))
  ), filtered as (
    select c.* from customer_rows c
     where coalesce(trim(p_search), '') = ''
        or c.full_name ilike '%' || trim(p_search) || '%'
        or c.user_email ilike '%' || trim(p_search) || '%'
        or c.user_phone ilike '%' || trim(p_search) || '%'
        or c.user_id::text ilike '%' || trim(p_search) || '%'
  )
  select f.user_id, f.full_name, f.user_email, f.user_phone, f.batua_balance,
         f.booking_count, f.latest_booking_at, f.activity_count,
         count(*) over()::bigint
    from filtered f
   order by f.full_name asc, f.user_email asc
   limit greatest(1, least(coalesce(p_limit, 50), 100))
  offset greatest(coalesce(p_offset, 0), 0);
end;
$$;

create or replace function public.app_admin_list_customer_batua_transactions(
  p_customer_user_id uuid,
  p_limit integer default 50,
  p_offset integer default 0
)
returns table (
  id uuid,
  amount numeric,
  reason text,
  created_at timestamptz,
  created_by uuid
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null or not coalesce(public.app_is_admin(), false) then
    raise exception 'Admin access required';
  end if;
  return query
    select l.id, l.amount, l.reason, l.created_at, l.created_by
      from public.app_customer_batua_ledger l
     where l.customer_user_id = p_customer_user_id
     order by l.created_at desc, l.id desc
     limit greatest(1, least(coalesce(p_limit, 50), 100))
    offset greatest(coalesce(p_offset, 0), 0);
end;
$$;

create or replace function public.app_admin_adjust_customer_batua(
  p_customer_user_id uuid,
  p_delta numeric,
  p_reason text
)
returns table (ledger_id uuid, new_balance numeric)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_balance numeric(12,2);
  v_ledger_id uuid;
  v_reason text := trim(coalesce(p_reason, ''));
begin
  if auth.uid() is null or not coalesce(public.app_is_admin(), false) then
    raise exception 'Admin access required';
  end if;
  if p_customer_user_id is null or not exists(select 1 from auth.users u where u.id = p_customer_user_id) then
    raise exception 'Customer account was not found';
  end if;
  if p_delta is null or p_delta = 0 or abs(p_delta) > 9999999999.99 then
    raise exception 'Enter a non-zero Batua adjustment';
  end if;
  if char_length(v_reason) < 3 or char_length(v_reason) > 300 then
    raise exception 'Add a reason between 3 and 300 characters';
  end if;

  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_customer_user_id::text, 0));
  select coalesce(sum(l.amount), 0)::numeric(12,2)
    into v_balance
    from public.app_customer_batua_ledger l
   where l.customer_user_id = p_customer_user_id;
  if v_balance + p_delta < 0 then
    raise exception 'This adjustment would make the Batua balance negative';
  end if;

  insert into public.app_customer_batua_ledger(customer_user_id, amount, reason, created_by)
  values (p_customer_user_id, p_delta, v_reason, auth.uid())
  returning id into v_ledger_id;
  return query select v_ledger_id, (v_balance + p_delta)::numeric(12,2);
end;
$$;

create or replace function public.app_customer_batua_summary()
returns table (batua_balance numeric, transactions jsonb)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  return query
    with balance as (
      select coalesce(sum(l.amount), 0)::numeric(12,2) as amount
        from public.app_customer_batua_ledger l
       where l.customer_user_id = auth.uid()
    ), recent as (
      select t.id, t.amount, t.reason, t.created_at
        from public.app_customer_batua_ledger t
       where t.customer_user_id = auth.uid()
       order by t.created_at desc, t.id desc
       limit 50
    )
    select b.amount,
           coalesce((select jsonb_agg(jsonb_build_object(
             'id', r.id, 'amount', r.amount, 'reason', r.reason, 'created_at', r.created_at
           ) order by r.created_at desc) from recent r), '[]'::jsonb)
      from balance b;
end;
$$;

revoke all on function public.app_admin_list_customer_batua(text, integer, integer) from public, anon, authenticated;
revoke all on function public.app_admin_list_customer_batua_transactions(uuid, integer, integer) from public, anon, authenticated;
revoke all on function public.app_admin_adjust_customer_batua(uuid, numeric, text) from public, anon, authenticated;
revoke all on function public.app_customer_batua_summary() from public, anon, authenticated;
grant execute on function public.app_admin_list_customer_batua(text, integer, integer) to authenticated;
grant execute on function public.app_admin_list_customer_batua_transactions(uuid, integer, integer) to authenticated;
grant execute on function public.app_admin_adjust_customer_batua(uuid, numeric, text) to authenticated;
grant execute on function public.app_customer_batua_summary() to authenticated;

notify pgrst, 'reload schema';
