alter table public.app_bus_documents
  add column if not exists document_number text,
  add column if not exists valid_from date,
  add column if not exists valid_to date;

alter table public.app_bus_documents
  alter column file_name drop not null,
  alter column content_type drop not null,
  alter column size drop not null,
  alter column path drop not null;

alter table public.app_bus_documents
  drop constraint if exists app_bus_documents_size_check;
alter table public.app_bus_documents
  add constraint app_bus_documents_size_check check (size is null or size > 0);

notify pgrst, 'reload schema';
