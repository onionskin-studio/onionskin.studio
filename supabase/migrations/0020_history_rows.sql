-- The agent's undo history as one row per step, not one jsonb array on the scene: saving pushed the doc onto an array of
-- up to 10-30 docs (3-5 MB on a design-system page) and rewrote all of it on every edit, which on a busy database ran into
-- the 8 s statement timeout ("The database said no (500)"). Now a save writes one doc and trims old steps by id.
create table if not exists public.scene_history (
  id bigserial primary key,
  scene_id uuid not null references public.scenes(id) on delete cascade,
  doc jsonb not null
);
create index if not exists scene_history_scene on public.scene_history (scene_id, id desc);
alter table public.scene_history enable row level security; -- no policies: only the MCP (service role) and these functions touch it

insert into public.scene_history (scene_id, doc)
  select s.id, e.h from public.scenes s, jsonb_array_elements(s.history) with ordinality e(h, i) where jsonb_array_length(s.history) > 0 order by s.id, e.i;
update public.scenes set history = '[]' where history != '[]';

create or replace function public.scene_save(sid uuid, uid uuid, new_doc jsonb) returns void
language plpgsql security definer set search_path = public as $$
begin
  insert into scene_history (scene_id, doc) select id, doc from scenes where id = sid and user_id = uid;
  update scenes set doc = new_doc, updated_at = now() where id = sid and user_id = uid;
  delete from scene_history where scene_id = sid and id not in (select id from scene_history where scene_id = sid order by id desc limit 20);
end $$;
create or replace function public.scene_undo(sid uuid, uid uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare h record; d jsonb;
begin
  select k.id, k.doc into h from scene_history k join scenes s on s.id = k.scene_id where k.scene_id = sid and s.user_id = uid order by k.id desc limit 1;
  if h.id is null then return null; end if;
  update scenes set doc = h.doc, updated_at = now() where id = sid returning doc into d;
  delete from scene_history where id = h.id;
  return d;
end $$;
revoke all on function public.scene_save(uuid, uuid, jsonb), public.scene_undo(uuid, uuid) from public, anon, authenticated;

-- The user's own edit in the editor (signed in, not the agent) starts the agent's undo over, as clearing the array did
create or replace function public.scene_history_reset() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if current_setting('role', true) = 'authenticated' and new.doc is distinct from old.doc then delete from scene_history where scene_id = new.id; end if;
  return new;
end $$;
drop trigger if exists scene_history_reset on public.scenes;
create trigger scene_history_reset after update on public.scenes for each row execute function public.scene_history_reset();
