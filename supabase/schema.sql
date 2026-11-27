-- mindMap: сервер для синхронизации телефон ↔ ПК.
-- Выполнить один раз: Supabase → SQL Editor → New query → вставить всё → Run.

-- Все записи блокнота в одной таблице: какая таблица (tbl), какая строка (uid), её данные (data).
create table if not exists public.records (
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  tbl text not null,
  uid text not null,
  data jsonb,
  deleted boolean not null default false,
  seq bigint not null default 0,
  updated_at timestamptz not null default now(),
  primary key (user_id, tbl, uid)
);

-- seq растёт при каждом изменении: устройство спрашивает «дай всё, что новее моего seq»
create sequence if not exists public.records_seq;
grant usage, select on sequence public.records_seq to authenticated;

create or replace function public.records_bump() returns trigger
language plpgsql as $$
begin
  new.seq := nextval('public.records_seq');
  new.updated_at := now();
  return new;
end $$;

drop trigger if exists records_bump on public.records;
create trigger records_bump before insert or update on public.records
  for each row execute function public.records_bump();

create index if not exists records_user_seq on public.records (user_id, seq);

-- Доступ к таблице для вошедших пользователей (что именно им видно — решают правила ниже)
grant select, insert, update, delete on public.records to authenticated;

-- Каждый видит и меняет только свои записи
alter table public.records enable row level security;
drop policy if exists "own records" on public.records;
create policy "own records" on public.records
  for all using (user_id = auth.uid()) with check (user_id = auth.uid());

-- Фото и видео: закрытое хранилище, папка = id пользователя
insert into storage.buckets (id, name, public) values ('media', 'media', false)
  on conflict (id) do nothing;

drop policy if exists "own media read" on storage.objects;
create policy "own media read" on storage.objects for select
  using (bucket_id = 'media' and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists "own media write" on storage.objects;
create policy "own media write" on storage.objects for insert
  with check (bucket_id = 'media' and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists "own media update" on storage.objects;
create policy "own media update" on storage.objects for update
  using (bucket_id = 'media' and (storage.foldername(name))[1] = auth.uid()::text);
