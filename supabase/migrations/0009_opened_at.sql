-- Opening a scene and editing it are different: opened_at is when you last opened it (the scene you're on, the one the agent works on by default),
-- updated_at stays when its animation last changed.
alter table public.scenes add column if not exists opened_at timestamptz not null default now();
update public.scenes set opened_at = updated_at;
create index if not exists scenes_user_opened on public.scenes (user_id, opened_at desc);
