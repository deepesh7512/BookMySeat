-- Route operator-submitted conductors through the same admin review lifecycle as buses.
create table if not exists public.app_crew (
  id uuid primary key default gen_random_uuid(),
  operator_id uuid not null references public.app_operators(id) on delete cascade,
  crew_name text not null,
  email text not null,
  phone text,
  crew_role text not null default 'conductor',
  active boolean not null default true,
  created_at timestamptz not null default now(),
  created_by uuid references auth.users(id),
  bus_id uuid references public.app_buses(id) on delete set null
);
create unique index if not exists app_crew_email_lower_uidx on public.app_crew(lower(trim(email)));
create index if not exists app_crew_operator_idx on public.app_crew(operator_id,active);
alter table public.app_crew enable row level security;
revoke all on table public.app_crew from anon,authenticated;

alter table public.app_crew
  add column if not exists bus_id uuid references public.app_buses(id) on delete set null,
  add column if not exists onboarding_status text not null default 'approved',
  add column if not exists review_note text,
  add column if not exists submitted_at timestamptz,
  add column if not exists reviewed_at timestamptz,
  add column if not exists reviewed_by uuid references auth.users(id) on delete set null;

drop function if exists public.app_operator_crew_with_bus();
create function public.app_operator_crew_with_bus()
returns table (
  id uuid, crew_name text, email text, phone text, crew_role text,
  active boolean, bus_id uuid, bus_name text, bus_number text,
  onboarding_status text, review_note text, submitted_at timestamptz, reviewed_at timestamptz
)
language sql stable security definer set search_path = ''
as $$
  select c.id,c.crew_name,c.email,c.phone,c.crew_role,c.active,c.bus_id,b.bus_name,b.bus_number,
         c.onboarding_status,c.review_note,c.submitted_at,c.reviewed_at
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
  p_crew_role text
)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_operator_id uuid;
  v_conductor_id uuid;
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  select o.id into v_operator_id
    from public.app_operators o
   where lower(o.email)=lower(auth.jwt() ->> 'email') and o.active;
  if v_operator_id is null then raise exception 'Active operator account not found'; end if;
  if trim(coalesce(p_crew_name,''))='' or trim(coalesce(p_email,''))='' then
    raise exception 'Conductor name and email are required';
  end if;

  if p_crew_id is null then
    insert into public.app_crew(
      operator_id,crew_name,email,phone,crew_role,active,created_by,
      onboarding_status,review_note,submitted_at,reviewed_at,reviewed_by
    ) values (
      v_operator_id,trim(p_crew_name),lower(trim(p_email)),
      nullif(trim(coalesce(p_phone,'')),''),'conductor',false,auth.uid(),
      'pending_review',null,now(),null,null
    ) returning id into v_conductor_id;
  else
    update public.app_crew c
       set crew_name=trim(p_crew_name),
           email=lower(trim(p_email)),
           phone=nullif(trim(coalesce(p_phone,'')),''),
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

create or replace function public.app_operator_set_crew_active(p_crew_id uuid,p_active boolean)
returns boolean language plpgsql security definer set search_path = '' as $$
declare v_id uuid;
begin
  if coalesce(p_active,false) and exists (
    select 1 from public.app_crew c join public.app_operators o on o.id=c.operator_id
     where c.id=p_crew_id and o.active and lower(o.email)=lower(auth.jwt() ->> 'email')
       and c.onboarding_status<>'approved'
  ) then raise exception 'Admin must verify the conductor before activation'; end if;

  update public.app_crew c set active=coalesce(p_active,false)
    from public.app_operators o
   where c.operator_id=o.id and c.id=p_crew_id and o.active
     and auth.uid() is not null and lower(o.email)=lower(auth.jwt() ->> 'email')
     and (not coalesce(p_active,false) or c.onboarding_status='approved')
  returning c.id into v_id;
  if v_id is null then raise exception 'Conductor not found for this operator'; end if;
  return true;
end;
$$;

create or replace function public.app_operator_assign_crew(p_crew_id uuid,p_bus_id uuid)
returns boolean language plpgsql security definer set search_path = '' as $$
declare v_rows integer;
begin
  update public.app_crew c set bus_id=p_bus_id
   where c.id=p_crew_id
     and c.operator_id=(select id from public.app_operators where active and lower(email)=lower(auth.jwt() ->> 'email'))
     and (p_bus_id is null or (
       c.onboarding_status='approved'
       and exists(select 1 from public.app_buses b where b.id=p_bus_id and b.operator_id=c.operator_id and b.active)
     ));
  get diagnostics v_rows = row_count;
  if v_rows=0 then raise exception 'Verify the conductor and choose an active bus before assigning'; end if;
  return true;
end;
$$;

create or replace function public.app_admin_list_conductors()
returns table (
  id uuid, operator_id uuid, operator_name text, crew_name text, email text, phone text,
  crew_role text, active boolean, bus_id uuid, bus_name text, bus_number text,
  onboarding_status text, review_note text, submitted_at timestamptz, reviewed_at timestamptz
)
language plpgsql stable security definer set search_path = '' as $$
begin
  if auth.uid() is null or not coalesce(public.app_is_admin(),false) then
    raise exception 'Admin access required';
  end if;
  return query
    select c.id,c.operator_id,o.operator_name,c.crew_name,c.email,c.phone,c.crew_role,c.active,
           c.bus_id,b.bus_name,b.bus_number,c.onboarding_status,c.review_note,c.submitted_at,c.reviewed_at
      from public.app_crew c
      join public.app_operators o on o.id=c.operator_id
      left join public.app_buses b on b.id=c.bus_id
     order by case c.onboarding_status when 'pending_review' then 0 when 'needs_changes' then 1 else 2 end,
              c.submitted_at nulls last,c.crew_name;
end;
$$;

create or replace function public.app_admin_review_conductor_onboarding(
  p_crew_id uuid,p_status text,p_review_note text default null
)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or not coalesce(public.app_is_admin(),false) then
    raise exception 'Admin access required';
  end if;
  if p_status is null or p_status not in ('approved','needs_changes') then raise exception 'Invalid review decision'; end if;
  if not exists(select 1 from public.app_crew where id=p_crew_id) then
    raise exception 'Conductor request not found';
  end if;
  if p_status='approved' and not exists(
    select 1 from public.app_crew c join auth.users u on lower(u.email)=lower(c.email)
     where c.id=p_crew_id
  ) then raise exception 'A Supabase Auth account with this email is required before verification'; end if;
  if p_status='needs_changes' and coalesce(trim(p_review_note),'')='' then
    raise exception 'Add a review note for the requested corrections';
  end if;
  update public.app_crew
     set onboarding_status=p_status,
         review_note=nullif(trim(p_review_note),''),
         active=false,
         reviewed_at=now(),
         reviewed_by=auth.uid()
   where id=p_crew_id;
end;
$$;

create or replace function public.app_admin_update_conductor(
  p_crew_id uuid,p_crew_name text,p_email text,p_phone text default null
)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_id uuid;
begin
  if auth.uid() is null or not coalesce(public.app_is_admin(),false) then
    raise exception 'Admin access required';
  end if;
  if trim(coalesce(p_crew_name,''))='' or trim(coalesce(p_email,''))='' then
    raise exception 'Conductor name and email are required';
  end if;
  update public.app_crew
     set crew_name=trim(p_crew_name),email=lower(trim(p_email)),
         phone=nullif(trim(coalesce(p_phone,'')),''),crew_role='conductor',
         active=false,onboarding_status='pending_review',review_note=null,
         submitted_at=now(),reviewed_at=null,reviewed_by=null
   where id=p_crew_id
  returning id into v_id;
  if v_id is null then raise exception 'Conductor not found'; end if;
  return v_id;
end;
$$;

create or replace function public.app_admin_set_conductor_active(p_crew_id uuid,p_active boolean)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or not coalesce(public.app_is_admin(),false) then
    raise exception 'Admin access required';
  end if;
  if coalesce(p_active,false) and not exists(
    select 1 from public.app_crew where id=p_crew_id and onboarding_status='approved'
  ) then raise exception 'Verify the conductor before activating'; end if;
  update public.app_crew set active=coalesce(p_active,false) where id=p_crew_id;
  if not found then raise exception 'Conductor not found'; end if;
end;
$$;

revoke all on function public.app_operator_crew_with_bus() from public,anon;
revoke all on function public.app_operator_save_crew(uuid,text,text,text,text) from public,anon;
revoke all on function public.app_operator_set_crew_active(uuid,boolean) from public,anon;
revoke all on function public.app_operator_assign_crew(uuid,uuid) from public,anon;
revoke all on function public.app_admin_list_conductors() from public,anon,authenticated;
revoke all on function public.app_admin_review_conductor_onboarding(uuid,text,text) from public,anon,authenticated;
revoke all on function public.app_admin_update_conductor(uuid,text,text,text) from public,anon,authenticated;
revoke all on function public.app_admin_set_conductor_active(uuid,boolean) from public,anon,authenticated;
grant execute on function public.app_operator_crew_with_bus() to authenticated;
grant execute on function public.app_operator_save_crew(uuid,text,text,text,text) to authenticated;
grant execute on function public.app_operator_set_crew_active(uuid,boolean) to authenticated;
grant execute on function public.app_operator_assign_crew(uuid,uuid) to authenticated;
grant execute on function public.app_admin_list_conductors() to authenticated;
grant execute on function public.app_admin_review_conductor_onboarding(uuid,text,text) to authenticated;
grant execute on function public.app_admin_update_conductor(uuid,text,text,text) to authenticated;
grant execute on function public.app_admin_set_conductor_active(uuid,boolean) to authenticated;

notify pgrst, 'reload schema';
