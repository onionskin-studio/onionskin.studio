-- A user's own fonts (licensed for web use): public to read by their unguessable link (previews, exports and share links draw with them),
-- written only into the user's own folder, <user id>/<random>.ttf.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('fonts', 'fonts', true, 5242880, array['font/ttf', 'font/otf', 'font/sfnt', 'application/x-font-ttf', 'application/octet-stream'])
on conflict (id) do update set public = true, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;
drop policy if exists "fonts: upload your own" on storage.objects;
create policy "fonts: upload your own" on storage.objects for insert to authenticated
  with check (bucket_id = 'fonts' and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists "fonts: delete your own" on storage.objects;
create policy "fonts: delete your own" on storage.objects for delete to authenticated
  using (bucket_id = 'fonts' and (storage.foldername(name))[1] = auth.uid()::text);
