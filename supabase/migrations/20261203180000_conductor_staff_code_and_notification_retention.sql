-- Keep conductor onboarding data limited to work details and an operator-issued staff code.
alter table public.app_crew
  add column if not exists staff_code text;

update public.app_crew
   set staff_code = nullif(upper(trim(staff_code)), '')
 where staff_code is distinct from nullif(upper(trim(staff_code)), '');

alter table public.app_crew
  drop constraint if exists app_crew_staff_code_format_check;
alter table public.app_crew
  add constraint app_crew_staff_code_format_check
  check (staff_code is null or staff_code ~ '^[A-Z0-9][A-Z0-9_-]{0,31}$');

create unique index if not exists app_crew_operator_staff_code_uidx
  on public.app_crew (operator_id, upper(trim(staff_code)))
  where nullif(trim(staff_code), '') is not null;

drop function if exists public.app_operator_crew_with_bus();
create function public.app_operator_crew_with_bus()
returns table (
  id uuid, crew_name text, email text, phone text, crew_role text,
  active boolean, bus_id uuid, bus_name text, bus_number text,
  onboarding_status text, review_note text, submitted_at timestamptz,
  reviewed_at timestamptz, staff_code text
)
language sql stable security definer set search_path = ''
as $$
  select c.id,c.crew_name,c.email,c.phone,c.crew_role,c.active,c.bus_id,b.bus_name,b.bus_number,
         c.onboarding_status,c.review_note,c.submitted_at,c.reviewed_at,c.staff_code
    from public.app_crew c
    join public.app_operators o on o.id=c.operator_id and o.active
    left join public.app_buses b on b.id=c.bus_id
   where auth.uid() is not null and lower(o.email)=lower(auth.jwt() ->> 'email')
   order by case c.onboarding_status when 'pending_review' then 0 when 'needs_changes' then 1 else 2 end,
            c.crew_name;
$$;

create or replace function public.app_operator_save_crew(
  p_crew_id uuid,
  p_crew_name text,
  p_email text,
  p_phone text,
  p_crew_role text,
  p_staff_code text
)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_operator_id uuid;
  v_conductor_id uuid;
  v_staff_code text := nullif(upper(trim(coalesce(p_staff_code,''))), '');
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  select o.id into v_operator_id
    from public.app_operators o
   where lower(o.email)=lower(auth.jwt() ->> 'email') and o.active;
  if v_operator_id is null then raise exception 'Active operator account not found'; end if;
  if trim(coalesce(p_crew_name,''))='' or trim(coalesce(p_email,''))='' then
    raise exception 'Conductor name and email are required';
  end if;
  if v_staff_code is not null and v_staff_code !~ '^[A-Z0-9][A-Z0-9_-]{0,31}$' then
    raise exception 'Staff ID must use 1-32 letters, numbers, hyphens or underscores';
  end if;
  if v_staff_code is not null and exists (
    select 1 from public.app_crew c
     where c.operator_id=v_operator_id
       and upper(trim(c.staff_code))=v_staff_code
       and (p_crew_id is null or c.id<>p_crew_id)
  ) then raise exception 'This Staff ID is already in use for this operator'; end if;

  if p_crew_id is null then
    insert into public.app_crew(
      operator_id,crew_name,email,phone,staff_code,crew_role,active,created_by,
      onboarding_status,review_note,submitted_at,reviewed_at,reviewed_by
    ) values (
      v_operator_id,trim(p_crew_name),lower(trim(p_email)),
      nullif(trim(coalesce(p_phone,'')),''),v_staff_code,'conductor',false,auth.uid(),
      'pending_review',null,now(),null,null
    ) returning id into v_conductor_id;
  else
    update public.app_crew c
       set crew_name=trim(p_crew_name),
           email=lower(trim(p_email)),
           phone=nullif(trim(coalesce(p_phone,'')),''),
           staff_code=v_staff_code,
           crew_role='conductor',
           active=false,
           onboarding_status='pending_review',
           review_note=null,
           submitted_at=now(),
           reviewed_at=null,
           reviewed_by=null
     where c.id=p_crew_id and c.operator_id=v_operator_id
    returning c.id into v_conductor_id;
    if v_conductor_id is null then raise exception 'Conductor not found for this operator'; end if;
  end if;
  return v_conductor_id;
end;
$$;

drop function if exists public.app_admin_list_conductors();
create function public.app_admin_list_conductors()
returns table (
  id uuid, operator_id uuid, operator_name text, crew_name text, email text, phone text,
  crew_role text, active boolean, bus_id uuid, bus_name text, bus_number text,
  onboarding_status text, review_note text, submitted_at timestamptz,
  reviewed_at timestamptz, staff_code text
)
language plpgsql stable security definer set search_path = '' as $$
begin
  if auth.uid() is null or not coalesce(public.app_is_admin(),false) then
    raise exception 'Admin access required';
  end if;
  return query
    select c.id,c.operator_id,o.operator_name,c.crew_name,c.email,c.phone,c.crew_role,c.active,
           c.bus_id,b.bus_name,b.bus_number,c.onboarding_status,c.review_note,c.submitted_at,c.reviewed_at,c.staff_code
      from public.app_crew c
      join public.app_operators o on o.id=c.operator_id
      left join public.app_buses b on b.id=c.bus_id
     order by case c.onboarding_status when 'pending_review' then 0 when 'needs_changes' then 1 else 2 end,
              c.submitted_at nulls last,c.crew_name;
end;
$$;

create or replace function public.app_admin_update_conductor(
  p_crew_id uuid,p_crew_name text,p_email text,p_phone text,p_staff_code text
)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid;
  v_staff_code text := nullif(upper(trim(coalesce(p_staff_code,''))), '');
begin
  if auth.uid() is null or not coalesce(public.app_is_admin(),false) then
    raise exception 'Admin access required';
  end if;
  if trim(coalesce(p_crew_name,''))='' or trim(coalesce(p_email,''))='' then
    raise exception 'Conductor name and email are required';
  end if;
  if v_staff_code is not null and v_staff_code !~ '^[A-Z0-9][A-Z0-9_-]{0,31}$' then
    raise exception 'Staff ID must use 1-32 letters, numbers, hyphens or underscores';
  end if;
  if v_staff_code is not null and exists (
    select 1 from public.app_crew c
     where c.operator_id=(select operator_id from public.app_crew where id=p_crew_id)
       and upper(trim(c.staff_code))=v_staff_code and c.id<>p_crew_id
  ) then raise exception 'This Staff ID is already in use for this operator'; end if;

  update public.app_crew
     set crew_name=trim(p_crew_name),email=lower(trim(p_email)),
         phone=nullif(trim(coalesce(p_phone,'')),''),staff_code=v_staff_code,crew_role='conductor',
         active=false,onboarding_status='pending_review',review_note=null,
         submitted_at=now(),reviewed_at=null,reviewed_by=null
   where id=p_crew_id
  returning id into v_id;
  if v_id is null then raise exception 'Conductor not found'; end if;
  return v_id;
end;
$$;

revoke all on function public.app_operator_crew_with_bus() from public,anon;
revoke all on function public.app_operator_save_crew(uuid,text,text,text,text,text) from public,anon;
revoke all on function public.app_admin_list_conductors() from public,anon,authenticated;
revoke all on function public.app_admin_update_conductor(uuid,text,text,text,text) from public,anon,authenticated;
grant execute on function public.app_operator_crew_with_bus() to authenticated;
grant execute on function public.app_operator_save_crew(uuid,text,text,text,text,text) to authenticated;
grant execute on function public.app_admin_list_conductors() to authenticated;
grant execute on function public.app_admin_update_conductor(uuid,text,text,text,text) to authenticated;

-- Timestamp the first read and let Postgres remove read notifications after seven days.
alter table public.admin_notifications
  add column if not exists read_at timestamptz;

update public.admin_notifications
   set read_at = now()
 where is_read is true and read_at is null;

create index if not exists admin_notifications_read_at_idx
  on public.admin_notifications (read_at)
  where is_read is true;

create or replace function public.capture_admin_notification_read_at()
returns trigger language plpgsql set search_path = '' as $$
begin
  if tg_op = 'UPDATE' and coalesce(new.is_read,false) and coalesce(old.is_read,false) then
    new.read_at := old.read_at;
  elsif coalesce(new.is_read,false) then
    new.read_at := statement_timestamp();
  else
    new.read_at := null;
  end if;
  return new;
end;
$$;

drop trigger if exists admin_notifications_capture_read_at on public.admin_notifications;
create trigger admin_notifications_capture_read_at
  before insert or update
  on public.admin_notifications
  for each row execute function public.capture_admin_notification_read_at();

-- Supabase manages pg_cron as a platform extension. Enable it from the
-- Dashboard's Integrations > Cron page before applying this migration.
-- Do not create the extension or change grants on its managed schema here.
do $$
declare
  v_existing_job_id bigint;
begin
  if to_regnamespace('cron') is null
     or to_regprocedure('cron.schedule(text,text,text)') is null then
    raise exception 'pg_cron is not enabled. Enable Cron in Supabase Dashboard > Integrations > Cron, then re-run this migration.';
  end if;

  execute 'select jobid from cron.job where jobname = $1 order by jobid limit 1'
    into v_existing_job_id
    using 'admin-notification-read-retention';

  if v_existing_job_id is not null then
    execute 'select cron.unschedule($1)' using v_existing_job_id;
  end if;

  execute 'select cron.schedule($1, $2, $3)'
    using 'admin-notification-read-retention',
          '0 * * * *',
          $command$delete from public.admin_notifications
             where is_read is true
               and read_at <= now() - interval '7 days'$command$;
end;
$$;
notify pgrst, 'reload schema';
