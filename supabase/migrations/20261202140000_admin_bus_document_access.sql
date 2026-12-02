-- Keep Admin Portal bus editing and review able to manage bus documents after
-- operator onboarding policies are installed. These policies are permissive,
-- so the existing operator-owned policies continue to apply independently.
drop policy if exists "Admins manage bus documents" on public.app_bus_documents;
create policy "Admins manage bus documents"
  on public.app_bus_documents
  for all
  to authenticated
  using (coalesce(public.app_is_admin(), false))
  with check (coalesce(public.app_is_admin(), false));

drop policy if exists "Admins manage operator onboarding documents" on storage.objects;
create policy "Admins manage operator onboarding documents"
  on storage.objects
  for all
  to authenticated
  using (
    bucket_id = 'operator-onboarding'
    and coalesce(public.app_is_admin(), false)
  )
  with check (
    bucket_id = 'operator-onboarding'
    and coalesce(public.app_is_admin(), false)
  );

notify pgrst, 'reload schema';
