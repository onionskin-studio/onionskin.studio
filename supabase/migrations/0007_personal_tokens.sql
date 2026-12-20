-- Settings lists every key the user has made or signed in with, except the chat bar's own (anymcp):
-- apps signed in over OAuth (oauth:<app>) and personal tokens (token:<name>, or older plain names).
drop function if exists public.connected_apps();
create function public.connected_apps() returns table (name text, keys bigint, since timestamptz)
language sql security definer set search_path = public as $$
  select name, count(*), min(created_at) from api_tokens where user_id = auth.uid() and name <> 'anymcp' group by name order by min(created_at);
$$;
revoke execute on function public.connected_apps() from public, anon;
grant execute on function public.connected_apps() to authenticated;
