-- One live token per name: making one revokes the old (Turn on again), and Turn off revokes it.
create or replace function public.token_create(name text) returns text
language plpgsql security definer set search_path = public, extensions as $$
declare t text := 'onion_' || encode(gen_random_bytes(24), 'hex');
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  delete from api_tokens where user_id = auth.uid() and api_tokens.name = token_create.name;
  insert into api_tokens (hash, user_id, name) values (encode(digest(t, 'sha256'), 'hex'), auth.uid(), token_create.name);
  return t;
end $$;
create or replace function public.token_revoke(name text) returns void
language sql security definer set search_path = public as $$
  delete from api_tokens where user_id = auth.uid() and api_tokens.name = token_revoke.name;
$$;
revoke execute on function public.token_revoke(text) from public, anon;
grant execute on function public.token_revoke(text) to authenticated;
