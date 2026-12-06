-- Kerstquiz: eenmalig uitvoeren in Supabase > SQL Editor > New query > Run

create table if not exists public.questions (
  id          uuid primary key default gen_random_uuid(),
  position    int not null default 0,
  round       text not null default '',
  type        text not null check (type in ('quiz', 'truefalse', 'slider', 'type')),
  text        text not null,
  image_url   text,
  answers     jsonb not null default '[]',   -- meerkeuze: lijst met antwoorden
  correct     jsonb not null default '[]',   -- meerkeuze: indexen | getal: [getal] | typen: lijst met goede antwoorden
  slider_min  numeric,
  slider_max  numeric,
  slider_step numeric,
  margin      numeric not null default 0,
  time_limit  int not null default 20,
  points      text not null default 'standard' check (points in ('standard', 'double', 'none')),
  created_at  timestamptz not null default now()
);

alter table public.questions enable row level security;

grant select on public.questions to anon, authenticated;
grant insert, update, delete on public.questions to authenticated;

drop policy if exists "vragen lezen" on public.questions;
create policy "vragen lezen" on public.questions for select using (true);

drop policy if exists "vragen beheren" on public.questions;
create policy "vragen beheren" on public.questions for all to authenticated using (true) with check (true);

-- Foto's: openbare bucket, alleen de beheerder mag uploaden/verwijderen
insert into storage.buckets (id, name, public)
values ('kerstquiz', 'kerstquiz', true)
on conflict (id) do update set public = true;

drop policy if exists "kerstquiz fotos uploaden" on storage.objects;
create policy "kerstquiz fotos uploaden" on storage.objects for insert to authenticated with check (bucket_id = 'kerstquiz');

drop policy if exists "kerstquiz fotos verwijderen" on storage.objects;
create policy "kerstquiz fotos verwijderen" on storage.objects for delete to authenticated using (bucket_id = 'kerstquiz');

-- Muziek en foto's: lezen/lijsten (voor het tv-scherm) en vervangen (beheerder)
drop policy if exists "kerstquiz bestanden lezen" on storage.objects;
create policy "kerstquiz bestanden lezen" on storage.objects for select using (bucket_id = 'kerstquiz');

drop policy if exists "kerstquiz bestanden bijwerken" on storage.objects;
create policy "kerstquiz bestanden bijwerken" on storage.objects for update to authenticated using (bucket_id = 'kerstquiz') with check (bucket_id = 'kerstquiz');

-- YouTube-fragmenten bij vragen
alter table public.questions
  add column if not exists video_url text,
  add column if not exists video_start int,
  add column if not exists video_end int;

-- Eigen muziek en filmpjes bij vragen
alter table public.questions
  add column if not exists media_url text,
  add column if not exists media_type text;

-- Familie-polls en wazige foto's
alter table public.questions add column if not exists effect text;
alter table public.questions drop constraint if exists questions_type_check;
alter table public.questions add constraint questions_type_check check (type in ('quiz', 'truefalse', 'slider', 'type', 'poll'));
