-- Like Figma: projects (folders) hold files, a file holds pages (each page is a scene: wireframe options, a site's pages).
create table if not exists public.projects (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  name text not null default 'Untitled project',
  created_at timestamptz not null default now()
);
create table if not exists public.files (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  project_id uuid references public.projects on delete set null, -- deleting a project keeps its files
  name text not null default 'Untitled',
  created_at timestamptz not null default now()
);
alter table public.projects enable row level security;
alter table public.files enable row level security;
drop policy if exists "own projects" on public.projects;
create policy "own projects" on public.projects for all using (user_id = auth.uid()) with check (user_id = auth.uid());
drop policy if exists "own files" on public.files;
create policy "own files" on public.files for all using (user_id = auth.uid()) with check (user_id = auth.uid() and (project_id is null or exists (select 1 from public.projects p where p.id = project_id and p.user_id = auth.uid())));
alter table public.scenes add column if not exists file_id uuid references public.files on delete cascade;
create index if not exists scenes_file on public.scenes (file_id);

-- every scene that exists becomes the one page of a file of its own (same id, same name)
insert into public.files (id, user_id, name, created_at) select id, user_id, name, updated_at from public.scenes where file_id is null on conflict (id) do nothing;
update public.scenes set file_id = id where file_id is null;

-- A scene made without a file (a new one from the editor, the agent or a share link) gets a file of its own; a file whose last page goes, goes too.
create or replace function public.scene_file() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.file_id is null then
    insert into files (user_id, name) values (new.user_id, new.name) returning id into new.file_id;
  elsif not exists (select 1 from files where id = new.file_id and user_id = new.user_id) then
    raise exception 'No such file';
  end if;
  return new;
end $$;
drop trigger if exists scene_file on public.scenes;
create trigger scene_file before insert or update of file_id on public.scenes for each row execute function public.scene_file();
create or replace function public.scene_gone() returns trigger language plpgsql security definer set search_path = public as $$
begin
  delete from files f where f.id = old.file_id and not exists (select 1 from scenes s where s.file_id = old.file_id);
  return null;
end $$;
drop trigger if exists scene_gone on public.scenes;
create trigger scene_gone after delete on public.scenes for each row execute function public.scene_gone();
notify pgrst, 'reload schema';
