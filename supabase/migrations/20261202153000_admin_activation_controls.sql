-- Admin approval verifies the bus but leaves it inactive. Admin and operator
-- activation controls are separate so a reviewed bus is not enabled by default.
create or replace function public.app_admin_review_bus_onboarding(
  p_bus_id uuid,p_status text,p_review_note text default null
)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not coalesce(public.app_is_admin(),false) then raise exception 'Admin access required'; end if;
  if p_status not in ('approved','needs_changes') then raise exception 'Invalid review decision'; end if;
  if p_status='approved' then
    if exists(select 1 from public.app_buses where id=p_bus_id and (
      nullif(trim(bus_name),'') is null or nullif(trim(bus_number),'') is null or nullif(trim(bus_type),'') is null
      or total_seats not between 1 and 100 or nullif(trim(seat_layout),'') is null)) then
      raise exception 'Complete the required bus identity and seating details before approval';
    end if;
  elsif coalesce(trim(p_review_note),'')='' then raise exception 'Add a review note for the requested corrections';
  end if;
  update public.app_buses set onboarding_status=p_status, review_note=nullif(trim(p_review_note),''),
    active=false, reviewed_at=now(), reviewed_by=auth.uid()
    where id=p_bus_id;
  if not found then raise exception 'Bus request not found'; end if;
end; $$;
revoke all on function public.app_admin_review_bus_onboarding(uuid,text,text) from public,anon,authenticated;
grant execute on function public.app_admin_review_bus_onboarding(uuid,text,text) to authenticated;

create or replace function public.app_admin_set_bus_active(p_bus_id uuid,p_active boolean)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or not coalesce(public.app_is_admin(),false) then
    raise exception 'Admin access required';
  end if;
  if p_active and not exists(
    select 1 from public.app_buses where id=p_bus_id and onboarding_status='approved'
  ) then
    raise exception 'Verify the bus before activating it';
  end if;
  update public.app_buses set active=p_active where id=p_bus_id;
  if not found then raise exception 'Bus not found'; end if;
end; $$;
revoke all on function public.app_admin_set_bus_active(uuid,boolean) from public,anon;
grant execute on function public.app_admin_set_bus_active(uuid,boolean) to authenticated;

notify pgrst, 'reload schema';
