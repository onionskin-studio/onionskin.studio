-- /embed/<share>: a published scene's animated SVG, rendered once (in the owner's editor, or by the endpoint) and served as stored,
-- so a visitor never waits on a render that's too heavy for a Worker. ver: a hash of the doc it was made from.
create table if not exists public.embeds (
  scene_id uuid primary key references public.scenes (id) on delete cascade,
  ver text not null, svg text not null, still text not null, updated_at timestamptz not null default now()
);
alter table public.embeds enable row level security;
create policy "owner writes" on public.embeds for all to authenticated
  using (exists (select 1 from scenes s where s.id = scene_id and s.user_id = auth.uid()))
  with check (exists (select 1 from scenes s where s.id = scene_id and s.user_id = auth.uid()));
create or replace function public.embed_of(slug text) returns table (ver text, svg text, still text)
language sql stable security definer set search_path = public as $$
  select e.ver, e.svg, e.still from embeds e join scenes s on s.id = e.scene_id where s.share = slug;
$$;
grant execute on function public.embed_of(text) to anon, authenticated;
