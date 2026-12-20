-- Whether the signed-in user has turned the agent on (its chat bar's key exists), so the app knows before the bar loads.
create or replace function public.agent_on() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from api_tokens where user_id = auth.uid() and name = 'anymcp');
$$;
revoke execute on function public.agent_on() from public, anon;
grant execute on function public.agent_on() to authenticated;
