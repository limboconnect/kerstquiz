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

-- Meerdere quizzen + buzzer-vragen
create table if not exists public.quizzes (
  id         uuid primary key default gen_random_uuid(),
  name       text not null,
  created_at timestamptz not null default now()
);
alter table public.quizzes enable row level security;
grant select on public.quizzes to anon, authenticated;
grant insert, update, delete on public.quizzes to authenticated;
drop policy if exists "quizzen lezen" on public.quizzes;
create policy "quizzen lezen" on public.quizzes for select using (true);
drop policy if exists "quizzen beheren" on public.quizzes;
create policy "quizzen beheren" on public.quizzes for all to authenticated using (true) with check (true);

alter table public.questions add column if not exists quiz_id uuid references public.quizzes(id) on delete cascade;

-- bestaande vragen komen in de quiz "Kerstquiz 2026"
do $$
declare qid uuid;
begin
  if exists (select 1 from public.questions where quiz_id is null) then
    select id into qid from public.quizzes order by created_at limit 1;
    if qid is null then insert into public.quizzes (name) values ('Kerstquiz 2026') returning id into qid; end if;
    update public.questions set quiz_id = qid where quiz_id is null;
  end if;
end $$;

alter table public.questions drop constraint if exists questions_type_check;
alter table public.questions add constraint questions_type_check check (type in ('quiz', 'truefalse', 'slider', 'type', 'poll', 'buzzer'));

-- Hall of fame: elk gespeeld spel (de tv slaat het op bij het podium)
create table if not exists public.games (
  id            uuid primary key default gen_random_uuid(),
  played_at     timestamptz not null default now(),
  quiz_name     text not null default '',
  winner        text,
  winner_score  int,
  winner_avatar text,
  players       jsonb not null default '[]'
);
alter table public.games enable row level security;
grant select, insert on public.games to anon, authenticated;
grant delete on public.games to authenticated;
drop policy if exists "spellen lezen" on public.games;
create policy "spellen lezen" on public.games for select using (true);
drop policy if exists "spellen opslaan" on public.games;
create policy "spellen opslaan" on public.games for insert to anon, authenticated
  with check (jsonb_array_length(players) <= 40 and coalesce(length(winner_avatar), 0) < 400000);
drop policy if exists "spellen wissen" on public.games;
create policy "spellen wissen" on public.games for delete to authenticated using (true);

-- Opsommen-vragen
alter table public.questions drop constraint if exists questions_type_check;
alter table public.questions add constraint questions_type_check check (type in ('quiz', 'truefalse', 'slider', 'type', 'poll', 'buzzer', 'list'));

-- Vraagsoorten worden door de app zelf gecontroleerd (zo is er geen SQL meer nodig bij nieuwe soorten)
alter table public.questions drop constraint if exists questions_type_check;
