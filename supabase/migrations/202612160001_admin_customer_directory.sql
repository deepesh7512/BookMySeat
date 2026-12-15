create or replace function public.app_admin_list_customer_directory(
  p_search text default '',
  p_limit integer default 50,
  p_offset integer default 0
)
returns table (
  customer_user_id uuid,
  customer_name text,
  email text,
  phone text,
  last_sign_in_at timestamptz,
  booking_count bigint,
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
                    nullif(trim(u.raw_user_meta_data ->> 'phone'), ''),
                    nullif(trim(last_booking.customer_phone), ''), '') as user_phone,
           u.last_sign_in_at,
           coalesce(bookings.booking_count, 0)::bigint as booking_count
      from auth.users u
      left join lateral (
        select count(*)::bigint as booking_count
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
  select f.user_id, f.full_name, f.user_email, f.user_phone, f.last_sign_in_at,
         f.booking_count, count(*) over()::bigint
    from filtered f
   order by f.full_name asc, f.user_email asc
   limit greatest(1, least(coalesce(p_limit, 50), 100))
  offset greatest(coalesce(p_offset, 0), 0);
end;
$$;

revoke all on function public.app_admin_list_customer_directory(text, integer, integer) from public, anon, authenticated;
grant execute on function public.app_admin_list_customer_directory(text, integer, integer) to authenticated;

notify pgrst, 'reload schema';
