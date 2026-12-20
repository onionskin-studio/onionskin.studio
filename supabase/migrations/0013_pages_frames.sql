-- Pages hold frames, like Figma: a page is a board, each scene is a frame on it at (bx, by), with its own size, layers and timeline.
create table if not exists public.pages (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  file_id uuid not null references public.files on delete cascade,
  name text not null default 'Page 1',
  created_at timestamptz not null default now()
);
alter table public.pages enable row level security;
drop policy if exists "own pages" on public.pages;
create policy "own pages" on public.pages for all using (user_id = auth.uid())
  with check (user_id = auth.uid() and exists (select 1 from public.files f where f.id = file_id and f.user_id = auth.uid()));
alter table public.scenes add column if not exists page_id uuid references public.pages on delete cascade;
alter table public.scenes add column if not exists bx real not null default 0;
alter table public.scenes add column if not exists by real not null default 0;
create index if not exists scenes_page on public.scenes (page_id);

-- every file gets one page, and its scenes become frames on it, side by side
insert into public.pages (user_id, file_id, name) select f.user_id, f.id, 'Page 1' from public.files f where not exists (select 1 from public.pages p where p.file_id = f.id);
update public.scenes s set page_id = (select p.id from public.pages p where p.file_id = s.file_id order by p.created_at limit 1) where s.page_id is null;
with o as (select id, coalesce(sum(coalesce((doc->>'w')::real, 640) + 120) over (partition by page_id order by name rows between unbounded preceding and 1 preceding), 0) as x from public.scenes)
update public.scenes s set bx = o.x from o where o.id = s.id;

-- A scene made without a file gets one (and a page); without a page, it goes on the file's first page; a new frame lands right of the page's others.
create or replace function public.scene_file() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.file_id is null and new.page_id is not null then select file_id into new.file_id from pages where id = new.page_id; end if;
  if new.file_id is null then
    insert into files (user_id, name) values (new.user_id, new.name) returning id into new.file_id;
  elsif not exists (select 1 from files where id = new.file_id and user_id = new.user_id) then
    raise exception 'No such file';
  end if;
  if new.page_id is null then
    select id into new.page_id from pages where file_id = new.file_id order by created_at limit 1;
    if new.page_id is null then insert into pages (user_id, file_id) values (new.user_id, new.file_id) returning id into new.page_id; end if;
  elsif not exists (select 1 from pages where id = new.page_id and file_id = new.file_id and user_id = new.user_id) then
    raise exception 'No such page';
  end if;
  if tg_op = 'INSERT' and new.bx = 0 and new.by = 0 then
    select coalesce(max(bx + coalesce((doc->>'w')::real, 640)) + 120, 0) into new.bx from scenes where page_id = new.page_id;
  end if;
  return new;
end $$;
drop trigger if exists scene_file on public.scenes;
create trigger scene_file before insert or update of file_id, page_id on public.scenes for each row execute function public.scene_file();
create or replace function public.scene_gone() returns trigger language plpgsql security definer set search_path = public as $$
begin
  delete from pages p where p.id = old.page_id and not exists (select 1 from scenes s where s.page_id = old.page_id);
  delete from files f where f.id = old.file_id and not exists (select 1 from scenes s where s.file_id = old.file_id);
  return null;
end $$;
notify pgrst, 'reload schema';
