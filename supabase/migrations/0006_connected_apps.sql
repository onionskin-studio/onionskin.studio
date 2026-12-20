-- Apps signed in over OAuth (Claude, ChatGPT, Cursor…): one key per sign-in, so the same app can connect from many places.
create or replace function public.connected_apps() returns table (name text, keys bigint, since timestamptz)
language sql security definer set search_path = public as $$
  select substr(name, 7), count(*), min(created_at) from api_tokens where user_id = auth.uid() and name like 'oauth:%' group by name order by min(created_at);
$$;
revoke execute on function public.connected_apps() from public, anon;
grant execute on function public.connected_apps() to authenticated;
