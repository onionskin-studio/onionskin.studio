-- Device sign-in (OAuth 2.0 device grant, RFC 8628): an agent that can't receive a browser redirect asks for a code, the user approves it at /link, the agent polls for its token.
create table if not exists public.oauth_devices (
  device_hash text primary key,                 -- sha256 of the device_code the agent holds
  user_code text not null unique,               -- what the user confirms, e.g. KTPW-4821
  client text not null,                         -- the agent's name, shown on the consent page and in Connected apps
  user_id uuid references auth.users on delete cascade, -- set when the user allows it
  expires_at timestamptz not null
);
alter table public.oauth_devices enable row level security; -- no policies: only the service key (functions/oauth)
