-- Vehicle registration and compliance details captured during Admin bus onboarding.
alter table public.app_buses
  add column if not exists manufacturer text,
  add column if not exists model text,
  add column if not exists manufacture_year integer,
  add column if not exists registered_owner_name text,
  add column if not exists permit_number text,
  add column if not exists permit_valid_until date,
  add column if not exists road_tax_valid_until date,
  add column if not exists insurance_policy_number text,
  add column if not exists insurance_valid_until date,
  add column if not exists fitness_certificate_number text,
  add column if not exists fitness_valid_until date,
  add column if not exists puc_certificate_number text,
  add column if not exists puc_valid_until date;

create table if not exists public.app_bus_documents (
  id uuid primary key default gen_random_uuid(),
  bus_id uuid not null references public.app_buses(id) on delete cascade,
  operator_id uuid not null references public.app_operators(id) on delete cascade,
  doc_type text not null check (doc_type in ('registration_certificate','permit','road_tax','insurance','fitness','puc')),
  file_name text not null,
  content_type text not null,
  size bigint not null check (size > 0),
  path text not null unique,
  uploaded_at timestamptz not null default now(),
  unique (bus_id, doc_type)
);
alter table public.app_bus_documents enable row level security;
revoke all on public.app_bus_documents from anon, authenticated;
grant select, insert, update, delete on public.app_bus_documents to authenticated;
drop policy if exists "Admins manage bus documents" on public.app_bus_documents;
create policy "Admins manage bus documents"
  on public.app_bus_documents
  for all
  to authenticated
  using (coalesce(public.app_is_admin(), false))
  with check (coalesce(public.app_is_admin(), false));

notify pgrst, 'reload schema';
