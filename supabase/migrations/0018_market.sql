-- The marketplace: a library published for everyone. A listing is a public copy of the file's library (refreshed when the file republishes),
-- under one style; anyone reads it, only the file's owner lists, updates or takes it down. uses: how many times it was used (market_use).
create table if not exists public.market (
  file_id uuid primary key references public.files on delete cascade,
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  name text not null, author text not null default '',
  style text not null check (style in ('minimal', 'playful', 'glass', 'brutalist', 'tech', 'editorial')),
  library jsonb not null, uses int not null default 0, published_at timestamptz not null default now()
);
alter table public.market enable row level security;
drop policy if exists "anyone reads" on public.market;
create policy "anyone reads" on public.market for select using (true);
drop policy if exists "owner lists" on public.market;
create policy "owner lists" on public.market for all to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid() and exists (select 1 from files f where f.id = file_id and f.user_id = auth.uid()));
revoke update on public.market from anon, authenticated;
grant update (file_id, name, author, style, library, published_at) on public.market to authenticated; -- not uses (file_id: an upsert sets it to what it is)
create or replace function public.market_use(id uuid) returns void language sql security definer set search_path = public as $$
  update market set uses = uses + 1 where file_id = id;
$$;
revoke execute on function public.market_use(uuid) from public, anon;
grant execute on function public.market_use(uuid) to authenticated;
notify pgrst, 'reload schema';
