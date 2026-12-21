-- The marketplace lists design systems: a listing also carries its file's pages (each with its frames), so using it makes
-- a file of your own with all of them; style is the system's look.
alter table public.market add column if not exists pages jsonb not null default '[]';
alter table public.market drop constraint if exists market_style_check;
delete from public.market where style not in ('minimal', 'friendly', 'corporate', 'developer', 'dark', 'expressive');
alter table public.market add constraint market_style_check check (style in ('minimal', 'friendly', 'corporate', 'developer', 'dark', 'expressive'));
grant update (pages) on public.market to authenticated;
notify pgrst, 'reload schema';
