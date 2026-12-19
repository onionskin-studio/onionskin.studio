-- Scenes (one animation document each) and the per-user tokens anymcp's agent uses to call /mcp.
create table public.scenes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  name text not null default 'Untitled',
  doc jsonb not null,
  history jsonb not null default '[]', -- earlier docs, newest last, for the agent's undo
  crit jsonb not null default '{}',    -- the critique rounds since the user's last edit
  updated_at timestamptz not null default now()
);
create index on public.scenes (user_id, updated_at desc);
alter table public.scenes enable row level security;
create policy "own scenes" on public.scenes for all using (user_id = auth.uid()) with check (user_id = auth.uid());
alter publication supabase_realtime add table public.scenes;

create table public.api_tokens (
  hash text primary key,
  user_id uuid not null references auth.users on delete cascade,
  name text not null,
  created_at timestamptz not null default now()
);
alter table public.api_tokens enable row level security; -- no policies: only the functions below and the service key

create extension if not exists pgcrypto;
create or replace function public.token_create(name text) returns text
language plpgsql security definer set search_path = public, extensions as $$
declare t text := 'onion_' || encode(gen_random_bytes(24), 'hex');
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  delete from api_tokens where hash in (select hash from api_tokens where user_id = auth.uid() order by created_at desc offset 9);
  insert into api_tokens (hash, user_id, name) values (encode(digest(t, 'sha256'), 'hex'), auth.uid(), token_create.name);
  return t;
end $$;
revoke execute on function public.token_create(text) from public, anon;
grant execute on function public.token_create(text) to authenticated;
