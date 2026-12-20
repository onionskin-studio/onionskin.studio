-- Revocable share links: /s/<share> plays the scene's latest saved version; clearing share unpublishes it.
alter table public.scenes add column if not exists share text unique check (share ~ '^[a-z0-9]{8,24}$');
create or replace function public.shared_scene(slug text) returns table (id uuid, name text, doc jsonb)
language sql stable security definer set search_path = public as $$
  select case when user_id = auth.uid() then scenes.id end, scenes.name, scenes.doc from scenes where share = slug; -- the id only for its owner, who opens their own scene
$$;
grant execute on function public.shared_scene(text) to anon, authenticated;
