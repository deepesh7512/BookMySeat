-- Let an authenticated operator save the compliance details collected by the
-- website's Bus Onboarding form without granting direct write access to buses.
alter table public.app_buses
  add column if not exists onboarding_status text not null default 'approved',
  add column if not exists review_note text,
  add column if not exists submitted_at timestamptz,
  add column if not exists reviewed_at timestamptz,
  add column if not exists reviewed_by uuid references auth.users(id);
alter table public.app_buses drop constraint if exists app_buses_onboarding_status_check;
alter table public.app_buses add constraint app_buses_onboarding_status_check
  check (onboarding_status in ('pending_review','needs_changes','approved'));
alter table public.app_buses drop constraint if exists app_buses_seat_layout_check;
alter table public.app_buses add constraint app_buses_seat_layout_check check (
  seat_layout in ('2x2','2x3','sleeper','mixed')
  or seat_layout ~* '^single_deck:(2x2|2x3|3x3)$'
  or seat_layout ~* '^double_deck:(2x2|2x3|3x3):(2x2|2x3|3x3)(:[0-9]+:[0-9]+)?$'
);

create or replace function public.app_operator_set_bus_active(p_bus_id uuid,p_active boolean)
returns boolean language plpgsql security definer set search_path = '' as $$
declare v_id uuid;
begin
  update public.app_buses b set active=p_active from public.app_operators o
   where b.operator_id=o.id and b.id=p_bus_id and o.active
     and lower(o.email)=lower(auth.jwt()->>'email') and auth.uid() is not null
     and (not p_active or b.onboarding_status='approved')
   returning b.id into v_id;
  if v_id is null then raise exception 'Only an approved bus can be activated'; end if;
  return true;
end; $$;
revoke all on function public.app_operator_set_bus_active(uuid,boolean) from public,anon;
grant execute on function public.app_operator_set_bus_active(uuid,boolean) to authenticated;

create or replace function public.app_operator_save_bus(
  p_bus_id uuid,p_bus_name text,p_bus_number text,p_bus_type text,
  p_total_seats integer,p_active boolean,p_seat_layout text
) returns uuid language plpgsql security definer set search_path = '' as $$
declare v_operator_id uuid; v_id uuid; v_layout text:=coalesce(nullif(trim(p_seat_layout),''),'2x2');
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  select id into v_operator_id from public.app_operators where active and lower(email)=lower(auth.jwt()->>'email');
  if v_operator_id is null then raise exception 'Active operator account not found'; end if;
  if trim(coalesce(p_bus_name,''))='' or p_total_seats not between 1 and 100 then raise exception 'Provide a bus name and capacity from 1 to 100 seats'; end if;
  if not (v_layout in ('2x2','2x3','sleeper','mixed') or v_layout ~* '^single_deck:(2x2|2x3|3x3)$' or v_layout ~* '^double_deck:(2x2|2x3|3x3):(2x2|2x3|3x3)(:[0-9]+:[0-9]+)?$') then raise exception 'Invalid seat layout'; end if;
  if p_bus_id is null then
    insert into public.app_buses(operator_id,bus_name,bus_number,bus_type,total_seats,active,seat_layout,onboarding_status,submitted_at)
    values(v_operator_id,trim(p_bus_name),nullif(trim(coalesce(p_bus_number,'')),''),coalesce(nullif(trim(p_bus_type),''),'Non AC Seater'),p_total_seats,false,v_layout,'pending_review',now()) returning id into v_id;
  else
    update public.app_buses set bus_name=trim(p_bus_name),bus_number=nullif(trim(coalesce(p_bus_number,'')),''),bus_type=coalesce(nullif(trim(p_bus_type),''),'Non AC Seater'),total_seats=p_total_seats,active=false,seat_layout=v_layout,onboarding_status='pending_review',review_note=null,submitted_at=now(),reviewed_at=null,reviewed_by=null
    where id=p_bus_id and operator_id=v_operator_id returning id into v_id;
    if v_id is null then raise exception 'Bus not found for this operator'; end if;
  end if;
  return v_id;
end; $$;
revoke all on function public.app_operator_save_bus(uuid,text,text,text,integer,boolean,text) from public,anon;
grant execute on function public.app_operator_save_bus(uuid,text,text,text,integer,boolean,text) to authenticated;

create or replace function public.app_operator_save_bus_registration(p_bus_id uuid, p_details jsonb)
returns void language plpgsql security definer set search_path = '' as $$
declare v_operator_id uuid; v_year integer;
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  select id into v_operator_id from public.app_operators
    where active and lower(email)=lower(auth.jwt()->>'email');
  if v_operator_id is null then raise exception 'Active operator account not found'; end if;
  if not exists(select 1 from public.app_buses where id=p_bus_id and operator_id=v_operator_id) then
    raise exception 'Bus not found for this operator';
  end if;
  v_year := nullif(p_details->>'manufacture_year','')::integer;
  if coalesce(trim(p_details->>'registered_owner_name'),'')='' or coalesce(trim(p_details->>'manufacturer'),'')=''
    or coalesce(trim(p_details->>'model'),'')='' or v_year not between 1980 and extract(year from current_date)::integer
    or coalesce(trim(p_details->>'permit_number'),'')='' or coalesce(trim(p_details->>'insurance_policy_number'),'')=''
    or coalesce(trim(p_details->>'fitness_certificate_number'),'')='' or coalesce(trim(p_details->>'puc_certificate_number'),'')=''
    or nullif(p_details->>'permit_valid_until','') is null or nullif(p_details->>'road_tax_valid_until','') is null
    or nullif(p_details->>'insurance_valid_until','') is null or nullif(p_details->>'fitness_valid_until','') is null
    or nullif(p_details->>'puc_valid_until','') is null
    or nullif(p_details->>'permit_valid_until','')::date < current_date
    or nullif(p_details->>'road_tax_valid_until','')::date < current_date
    or nullif(p_details->>'insurance_valid_until','')::date < current_date
    or nullif(p_details->>'fitness_valid_until','')::date < current_date
    or nullif(p_details->>'puc_valid_until','')::date < current_date then
    raise exception 'Complete all required vehicle details and provide current validity dates';
  end if;
  update public.app_buses set active=false, onboarding_status='pending_review', review_note=null,
    submitted_at=now(), reviewed_at=null, reviewed_by=null,
    registered_owner_name=trim(p_details->>'registered_owner_name'),
    manufacturer=trim(p_details->>'manufacturer'), model=trim(p_details->>'model'), manufacture_year=v_year,
    permit_number=trim(p_details->>'permit_number'), permit_valid_until=(p_details->>'permit_valid_until')::date,
    road_tax_valid_until=(p_details->>'road_tax_valid_until')::date,
    insurance_policy_number=trim(p_details->>'insurance_policy_number'), insurance_valid_until=(p_details->>'insurance_valid_until')::date,
    fitness_certificate_number=trim(p_details->>'fitness_certificate_number'), fitness_valid_until=(p_details->>'fitness_valid_until')::date,
    puc_certificate_number=trim(p_details->>'puc_certificate_number'), puc_valid_until=(p_details->>'puc_valid_until')::date
  where id=p_bus_id and operator_id=v_operator_id;
end; $$;
revoke all on function public.app_operator_save_bus_registration(uuid,jsonb) from public,anon;
grant execute on function public.app_operator_save_bus_registration(uuid,jsonb) to authenticated;

create or replace function public.app_admin_review_bus_onboarding(p_bus_id uuid,p_status text,p_review_note text default null)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not coalesce(public.app_is_admin(),false) then raise exception 'Admin access required'; end if;
  if p_status not in ('approved','needs_changes') then raise exception 'Invalid review decision'; end if;
  if p_status='approved' then
    if not exists(select 1 from public.app_bus_documents where bus_id=p_bus_id group by bus_id having count(distinct doc_type)>=6) then
      raise exception 'Review requires all six vehicle documents';
    end if;
    if exists(select 1 from public.app_buses where id=p_bus_id and (
      nullif(registered_owner_name,'') is null or nullif(bus_number,'') is null or nullif(manufacturer,'') is null or nullif(model,'') is null
      or manufacture_year is null or nullif(permit_number,'') is null or permit_valid_until<current_date
      or permit_valid_until is null or road_tax_valid_until is null or road_tax_valid_until<current_date
      or nullif(insurance_policy_number,'') is null or insurance_valid_until is null or insurance_valid_until<current_date
      or nullif(fitness_certificate_number,'') is null or fitness_valid_until is null or fitness_valid_until<current_date
      or nullif(puc_certificate_number,'') is null or puc_valid_until is null or puc_valid_until<current_date)) then
      raise exception 'Complete valid registration and compliance details before approval';
    end if;
  elsif coalesce(trim(p_review_note),'')='' then raise exception 'Add a review note for the requested corrections';
  end if;
  update public.app_buses set onboarding_status=p_status, review_note=nullif(trim(p_review_note),''),
    active=(p_status='approved'), reviewed_at=now(), reviewed_by=auth.uid()
    where id=p_bus_id;
  if not found then raise exception 'Bus request not found'; end if;
end; $$;
revoke all on function public.app_admin_review_bus_onboarding(uuid,text,text) from public,anon,authenticated;
grant execute on function public.app_admin_review_bus_onboarding(uuid,text,text) to authenticated;

create table if not exists public.app_bus_documents (
  id uuid primary key default gen_random_uuid(), bus_id uuid not null references public.app_buses(id) on delete cascade,
  operator_id uuid not null references public.app_operators(id) on delete cascade,
  doc_type text not null check (doc_type in ('registration_certificate','permit','road_tax','insurance','fitness','puc')),
  file_name text not null, content_type text not null, size bigint not null check(size>0), path text not null unique,
  uploaded_at timestamptz not null default now(), unique(bus_id,doc_type)
);
alter table public.app_bus_documents enable row level security;
grant select,insert,update,delete on public.app_bus_documents to authenticated;
drop policy if exists "Operators manage their bus documents" on public.app_bus_documents;
create policy "Operators manage their bus documents" on public.app_bus_documents for all to authenticated
  using (operator_id in (select id from public.app_operators where active and lower(email)=lower(auth.jwt()->>'email')))
  with check (operator_id in (select id from public.app_operators where active and lower(email)=lower(auth.jwt()->>'email')));

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('operator-onboarding','operator-onboarding',false,8388608,array['application/pdf','image/jpeg','image/png','image/webp'])
on conflict(id) do update set public=false,file_size_limit=8388608,allowed_mime_types=excluded.allowed_mime_types;
drop policy if exists "Operators upload their bus documents" on storage.objects;
create policy "Operators upload their bus documents" on storage.objects for insert to authenticated
  with check (bucket_id='operator-onboarding' and split_part(name,'/',1) in (select id::text from public.app_operators where active and lower(email)=lower(auth.jwt()->>'email')));
drop policy if exists "Operators read their bus documents" on storage.objects;
create policy "Operators read their bus documents" on storage.objects for select to authenticated
  using (bucket_id='operator-onboarding' and split_part(name,'/',1) in (select id::text from public.app_operators where active and lower(email)=lower(auth.jwt()->>'email')));
drop policy if exists "Operators delete their bus documents" on storage.objects;
create policy "Operators delete their bus documents" on storage.objects for delete to authenticated
  using (bucket_id='operator-onboarding' and split_part(name,'/',1) in (select id::text from public.app_operators where active and lower(email)=lower(auth.jwt()->>'email')));
notify pgrst, 'reload schema';
