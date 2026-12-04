-- Add the personal, emergency-contact and conductor-credential details
-- needed for onboarding and verification. Keep fields optional so operators
-- can follow the rules applicable to their state and service type.
alter table public.app_crew
  add column if not exists staff_code text,
  add column if not exists date_of_birth date,
  add column if not exists current_address text,
  add column if not exists emergency_contact_name text,
  add column if not exists emergency_contact_relationship text,
  add column if not exists emergency_contact_phone text,
  add column if not exists conductor_license_number text,
  add column if not exists conductor_license_authority text,
  add column if not exists conductor_license_valid_until date,
  add column if not exists conductor_badge_number text;

update public.app_crew
   set staff_code = nullif(upper(trim(staff_code)), '')
 where staff_code is distinct from nullif(upper(trim(staff_code)), '');

alter table public.app_crew
  drop constraint if exists app_crew_staff_code_format_check;
alter table public.app_crew
  drop constraint if exists app_crew_conductor_profile_lengths_check;
alter table public.app_crew
  add constraint app_crew_staff_code_format_check
  check (staff_code is null or staff_code ~ '^[A-Z0-9][A-Z0-9_-]{0,31}$');

create unique index if not exists app_crew_operator_staff_code_uidx
  on public.app_crew (operator_id, upper(trim(staff_code)))
  where nullif(trim(staff_code), '') is not null;

alter table public.app_crew
  add constraint app_crew_conductor_profile_lengths_check
  check (
    (current_address is null or length(current_address) <= 500)
    and (emergency_contact_name is null or length(emergency_contact_name) <= 120)
    and (emergency_contact_relationship is null or length(emergency_contact_relationship) <= 60)
    and (emergency_contact_phone is null or length(emergency_contact_phone) <= 40)
    and (conductor_license_number is null or length(conductor_license_number) <= 40)
    and (conductor_license_authority is null or length(conductor_license_authority) <= 120)
    and (conductor_badge_number is null or length(conductor_badge_number) <= 32)
  );

create unique index if not exists app_crew_conductor_license_authority_number_uidx
  on public.app_crew (
    upper(trim(conductor_license_authority)),
    upper(trim(conductor_license_number))
  )
  where nullif(trim(conductor_license_authority), '') is not null
    and nullif(trim(conductor_license_number), '') is not null;

drop function if exists public.app_operator_crew_with_bus();
create function public.app_operator_crew_with_bus()
returns table (
  id uuid, crew_name text, email text, phone text, crew_role text,
  active boolean, bus_id uuid, bus_name text, bus_number text,
  onboarding_status text, review_note text, submitted_at timestamptz,
  reviewed_at timestamptz, staff_code text, date_of_birth date,
  current_address text, emergency_contact_name text,
  emergency_contact_relationship text, emergency_contact_phone text,
  conductor_license_number text, conductor_license_authority text,
  conductor_license_valid_until date, conductor_badge_number text
)
language sql stable security definer set search_path = ''
as $$
  select c.id,c.crew_name,c.email,c.phone,c.crew_role,c.active,c.bus_id,b.bus_name,b.bus_number,
         c.onboarding_status,c.review_note,c.submitted_at,c.reviewed_at,c.staff_code,
         c.date_of_birth,c.current_address,c.emergency_contact_name,c.emergency_contact_relationship,
         c.emergency_contact_phone,c.conductor_license_number,c.conductor_license_authority,
         c.conductor_license_valid_until,c.conductor_badge_number
    from public.app_crew c
    join public.app_operators o on o.id=c.operator_id and o.active
    left join public.app_buses b on b.id=c.bus_id
   where auth.uid() is not null and lower(o.email)=lower(auth.jwt() ->> 'email')
   order by case c.onboarding_status when 'pending_review' then 0 when 'needs_changes' then 1 else 2 end,
            c.crew_name;
$$;

drop function if exists public.app_admin_list_conductors();
create function public.app_admin_list_conductors()
returns table (
  id uuid, operator_id uuid, operator_name text, crew_name text, email text, phone text,
  crew_role text, active boolean, bus_id uuid, bus_name text, bus_number text,
  onboarding_status text, review_note text, submitted_at timestamptz,
  reviewed_at timestamptz, staff_code text, date_of_birth date,
  current_address text, emergency_contact_name text,
  emergency_contact_relationship text, emergency_contact_phone text,
  conductor_license_number text, conductor_license_authority text,
  conductor_license_valid_until date, conductor_badge_number text
)
language plpgsql stable security definer set search_path = '' as $$
begin
  if auth.uid() is null or not coalesce(public.app_is_admin(),false) then
    raise exception 'Admin access required';
  end if;
  return query
    select c.id,c.operator_id,o.operator_name,c.crew_name,c.email,c.phone,c.crew_role,c.active,
           c.bus_id,b.bus_name,b.bus_number,c.onboarding_status,c.review_note,c.submitted_at,c.reviewed_at,
           c.staff_code,c.date_of_birth,c.current_address,c.emergency_contact_name,
           c.emergency_contact_relationship,c.emergency_contact_phone,c.conductor_license_number,
           c.conductor_license_authority,c.conductor_license_valid_until,c.conductor_badge_number
      from public.app_crew c
      join public.app_operators o on o.id=c.operator_id
      left join public.app_buses b on b.id=c.bus_id
     order by case c.onboarding_status when 'pending_review' then 0 when 'needs_changes' then 1 else 2 end,
              c.submitted_at nulls last,c.crew_name;
end;
$$;

create or replace function public.app_operator_save_crew(
  p_crew_id uuid,
  p_crew_name text,
  p_email text,
  p_phone text,
  p_crew_role text,
  p_staff_code text,
  p_date_of_birth date,
  p_current_address text,
  p_emergency_contact_name text,
  p_emergency_contact_relationship text,
  p_emergency_contact_phone text,
  p_conductor_license_number text,
  p_conductor_license_authority text,
  p_conductor_license_valid_until date,
  p_conductor_badge_number text
)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_operator_id uuid;
  v_conductor_id uuid;
  v_staff_code text := nullif(upper(trim(coalesce(p_staff_code,''))), '');
  v_emergency_name text := nullif(trim(coalesce(p_emergency_contact_name,'')), '');
  v_emergency_phone text := nullif(trim(coalesce(p_emergency_contact_phone,'')), '');
  v_license_number text := nullif(upper(trim(coalesce(p_conductor_license_number,''))), '');
  v_license_authority text := nullif(trim(coalesce(p_conductor_license_authority,'')), '');
  v_badge_number text := nullif(upper(trim(coalesce(p_conductor_badge_number,''))), '');
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  select o.id into v_operator_id
    from public.app_operators o
   where lower(o.email)=lower(auth.jwt() ->> 'email') and o.active;
  if v_operator_id is null then raise exception 'Active operator account not found'; end if;
  if trim(coalesce(p_crew_name,''))='' or trim(coalesce(p_email,''))='' then
    raise exception 'Conductor name and email are required';
  end if;
  if p_date_of_birth is not null and age(current_date,p_date_of_birth) < interval '18 years' then
    raise exception 'A conductor must be at least 18 years old';
  end if;
  if length(coalesce(p_current_address,''))>500
     or length(coalesce(p_emergency_contact_name,''))>120
     or length(coalesce(p_emergency_contact_relationship,''))>60
     or length(coalesce(p_emergency_contact_phone,''))>40
     or length(coalesce(p_conductor_license_number,''))>40
     or length(coalesce(p_conductor_license_authority,''))>120
     or length(coalesce(p_conductor_badge_number,''))>32 then
    raise exception 'One or more conductor details exceed the allowed length';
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
  if (v_emergency_name is null) <> (v_emergency_phone is null) then
    raise exception 'Enter both the emergency contact name and phone';
  end if;
  if (v_license_number is null) <> (v_license_authority is null) then
    raise exception 'Enter both the conductor licence number and issuing authority';
  end if;
  if v_license_number is not null and exists (
    select 1 from public.app_crew c
     where upper(trim(c.conductor_license_number))=v_license_number
       and upper(trim(c.conductor_license_authority))=upper(v_license_authority)
       and (p_crew_id is null or c.id<>p_crew_id)
  ) then raise exception 'This conductor licence is already assigned to another profile'; end if;

  if p_crew_id is null then
    insert into public.app_crew(
      operator_id,crew_name,email,phone,staff_code,crew_role,active,created_by,
      onboarding_status,review_note,submitted_at,reviewed_at,reviewed_by,
      date_of_birth,current_address,emergency_contact_name,emergency_contact_relationship,
      emergency_contact_phone,conductor_license_number,conductor_license_authority,
      conductor_license_valid_until,conductor_badge_number
    ) values (
      v_operator_id,trim(p_crew_name),lower(trim(p_email)),
      nullif(trim(coalesce(p_phone,'')),''),v_staff_code,'conductor',false,auth.uid(),
      'pending_review',null,now(),null,null,
      p_date_of_birth,nullif(trim(coalesce(p_current_address,'')),''),
      v_emergency_name,nullif(trim(coalesce(p_emergency_contact_relationship,'')),''),
      v_emergency_phone,v_license_number,v_license_authority,p_conductor_license_valid_until,v_badge_number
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
           reviewed_by=null,
           date_of_birth=p_date_of_birth,
           current_address=nullif(trim(coalesce(p_current_address,'')),''),
           emergency_contact_name=v_emergency_name,
           emergency_contact_relationship=nullif(trim(coalesce(p_emergency_contact_relationship,'')),''),
           emergency_contact_phone=v_emergency_phone,
           conductor_license_number=v_license_number,
           conductor_license_authority=v_license_authority,
           conductor_license_valid_until=p_conductor_license_valid_until,
           conductor_badge_number=v_badge_number
     where c.id=p_crew_id and c.operator_id=v_operator_id
    returning c.id into v_conductor_id;
    if v_conductor_id is null then raise exception 'Conductor not found for this operator'; end if;
  end if;
  return v_conductor_id;
end;
$$;

create or replace function public.app_admin_update_conductor(
  p_crew_id uuid,
  p_crew_name text,
  p_email text,
  p_phone text,
  p_staff_code text,
  p_date_of_birth date,
  p_current_address text,
  p_emergency_contact_name text,
  p_emergency_contact_relationship text,
  p_emergency_contact_phone text,
  p_conductor_license_number text,
  p_conductor_license_authority text,
  p_conductor_license_valid_until date,
  p_conductor_badge_number text
)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid;
  v_staff_code text := nullif(upper(trim(coalesce(p_staff_code,''))), '');
  v_emergency_name text := nullif(trim(coalesce(p_emergency_contact_name,'')), '');
  v_emergency_phone text := nullif(trim(coalesce(p_emergency_contact_phone,'')), '');
  v_license_number text := nullif(upper(trim(coalesce(p_conductor_license_number,''))), '');
  v_license_authority text := nullif(trim(coalesce(p_conductor_license_authority,'')), '');
  v_badge_number text := nullif(upper(trim(coalesce(p_conductor_badge_number,''))), '');
begin
  if auth.uid() is null or not coalesce(public.app_is_admin(),false) then
    raise exception 'Admin access required';
  end if;
  if trim(coalesce(p_crew_name,''))='' or trim(coalesce(p_email,''))='' then
    raise exception 'Conductor name and email are required';
  end if;
  if p_date_of_birth is not null and age(current_date,p_date_of_birth) < interval '18 years' then
    raise exception 'A conductor must be at least 18 years old';
  end if;
  if length(coalesce(p_current_address,''))>500
     or length(coalesce(p_emergency_contact_name,''))>120
     or length(coalesce(p_emergency_contact_relationship,''))>60
     or length(coalesce(p_emergency_contact_phone,''))>40
     or length(coalesce(p_conductor_license_number,''))>40
     or length(coalesce(p_conductor_license_authority,''))>120
     or length(coalesce(p_conductor_badge_number,''))>32 then
    raise exception 'One or more conductor details exceed the allowed length';
  end if;
  if v_staff_code is not null and v_staff_code !~ '^[A-Z0-9][A-Z0-9_-]{0,31}$' then
    raise exception 'Staff ID must use 1-32 letters, numbers, hyphens or underscores';
  end if;
  if v_staff_code is not null and exists (
    select 1 from public.app_crew c
     where c.operator_id=(select operator_id from public.app_crew where id=p_crew_id)
       and upper(trim(c.staff_code))=v_staff_code and c.id<>p_crew_id
  ) then raise exception 'This Staff ID is already in use for this operator'; end if;
  if (v_emergency_name is null) <> (v_emergency_phone is null) then
    raise exception 'Enter both the emergency contact name and phone';
  end if;
  if (v_license_number is null) <> (v_license_authority is null) then
    raise exception 'Enter both the conductor licence number and issuing authority';
  end if;
  if v_license_number is not null and exists (
    select 1 from public.app_crew c
     where upper(trim(c.conductor_license_number))=v_license_number
       and upper(trim(c.conductor_license_authority))=upper(v_license_authority)
       and c.id<>p_crew_id
  ) then raise exception 'This conductor licence is already assigned to another profile'; end if;

  update public.app_crew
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
         reviewed_by=null,
         date_of_birth=p_date_of_birth,
         current_address=nullif(trim(coalesce(p_current_address,'')),''),
         emergency_contact_name=v_emergency_name,
         emergency_contact_relationship=nullif(trim(coalesce(p_emergency_contact_relationship,'')),''),
         emergency_contact_phone=v_emergency_phone,
         conductor_license_number=v_license_number,
         conductor_license_authority=v_license_authority,
         conductor_license_valid_until=p_conductor_license_valid_until,
         conductor_badge_number=v_badge_number
   where id=p_crew_id
  returning id into v_id;
  if v_id is null then raise exception 'Conductor not found'; end if;
  return v_id;
end;
$$;

revoke all on function public.app_operator_crew_with_bus() from public,anon;
revoke all on function public.app_operator_save_crew(uuid,text,text,text,text,text,date,text,text,text,text,text,text,date,text) from public,anon;
revoke all on function public.app_admin_list_conductors() from public,anon,authenticated;
revoke all on function public.app_admin_update_conductor(uuid,text,text,text,text,date,text,text,text,text,text,text,date,text) from public,anon,authenticated;
grant execute on function public.app_operator_crew_with_bus() to authenticated;
grant execute on function public.app_operator_save_crew(uuid,text,text,text,text,text,date,text,text,text,text,text,text,date,text) to authenticated;
grant execute on function public.app_admin_list_conductors() to authenticated;
grant execute on function public.app_admin_update_conductor(uuid,text,text,text,text,date,text,text,text,text,text,text,date,text) to authenticated;

notify pgrst, 'reload schema';