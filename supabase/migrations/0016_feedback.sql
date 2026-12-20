-- What users send us through their agent (send_feedback): kept here, and emailed to the team.
create table public.feedback (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users on delete set null,
  text text not null check (length(text) between 1 and 5000),
  created_at timestamptz not null default now()
);
alter table public.feedback enable row level security; -- no policies: only the service key (the MCP) writes and reads it
