-- Telegram (via anymcp.chat): each user gets their own bot, made by our manager bot @OnionskinStudioBot.
-- Same shape as minmax.page: a one-time code links a Telegram account to a user; the server functions run with the service key.
create table public.telegram_links (
  user_id uuid primary key references auth.users on delete cascade,
  code text unique, code_at timestamptz,
  telegram_id bigint unique,
  bot text
);
alter table public.telegram_links enable row level security;
create policy own on public.telegram_links for select to authenticated using (user_id = auth.uid());

create table public.telegram_bots ( -- the bot we made for each Telegram user, so Connect again reuses it
  telegram_id bigint primary key,
  bot_id bigint not null
);
alter table public.telegram_bots enable row level security;

create function public.telegram_code() returns text
language sql volatile security definer set search_path = public, extensions as $$
  insert into telegram_links (user_id, code, code_at) values (auth.uid(), encode(gen_random_bytes(16), 'hex'), now())
  on conflict (user_id) do update set code = excluded.code, code_at = excluded.code_at
  returning code
$$;

create function public.telegram_start(c text, tg bigint) returns uuid
language plpgsql volatile security definer set search_path = public as $$
declare uid uuid;
begin
  select user_id into uid from telegram_links where code = c and code_at > now() - interval '10 minutes' for update;
  if uid is null then return null; end if;
  update telegram_links set telegram_id = null, bot = null where telegram_id = tg and user_id <> uid;
  update telegram_links set telegram_id = tg, code = null where user_id = uid;
  return uid;
end $$;

create function public.telegram_user(tg bigint) returns uuid
language sql stable security definer set search_path = public as $$
  select user_id from telegram_links where telegram_id = tg
$$;

create function public.telegram_bot(uid uuid, tg bigint, b text) returns boolean
language sql volatile security definer set search_path = public as $$
  with u as (update telegram_links set bot = b where user_id = uid and telegram_id = tg returning 1) select exists (select from u)
$$;

create function public.telegram_made(tg bigint, b bigint) returns void
language sql volatile security definer set search_path = public as $$
  insert into telegram_bots values (tg, b) on conflict (telegram_id) do update set bot_id = excluded.bot_id
$$;

create function public.telegram_made_bot(tg bigint) returns bigint
language sql stable security definer set search_path = public as $$
  select bot_id from telegram_bots where telegram_id = tg
$$;

revoke all on function public.telegram_code() from public, anon;
grant execute on function public.telegram_code() to authenticated;
revoke all on function public.telegram_start(text, bigint), public.telegram_user(bigint), public.telegram_bot(uuid, bigint, text),
  public.telegram_made(bigint, bigint), public.telegram_made_bot(bigint) from public, anon, authenticated;
grant execute on function public.telegram_start(text, bigint), public.telegram_user(bigint), public.telegram_bot(uuid, bigint, text),
  public.telegram_made(bigint, bigint), public.telegram_made_bot(bigint) to service_role;
