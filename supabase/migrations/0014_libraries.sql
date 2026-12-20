-- Cross-file libraries: a file publishes its components ({ components: {id: component}, at: when }); other files copy them in and update when a newer version is published.
alter table public.files add column if not exists library jsonb;
notify pgrst, 'reload schema';
