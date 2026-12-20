-- A scene's reference: a picture (data URL) it works toward; the editor shows it faintly and the agent's critiques compare against it.
alter table public.scenes add column if not exists ref text;
