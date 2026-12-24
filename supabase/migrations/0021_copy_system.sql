-- "Use this system": a marketplace listing as a file of the user's own, all of it or nothing. Copied here rather than through the
-- browser or the MCP because every frame carries the whole library, so sending it back up took 10-30 s. Runs as the caller: row
-- level security keeps a signed-in user to their own files; only the MCP (service role) can name another uid.
create or replace function public.copy_system(mid uuid, new_name text default null, project uuid default null, uid uuid default auth.uid()) returns jsonb
language plpgsql security invoker set search_path = public as $$
declare m record; p record; x record; f uuid; pg uuid; s uuid; first_ uuid; frames jsonb; out_ jsonb := '[]';
begin
  select name, library->'components' as parts, pages into m from market where file_id = mid;
  if m.name is null or jsonb_array_length(m.pages) = 0 then raise exception 'This listing has no pages to copy'; end if;
  insert into files (user_id, name, project_id) values (uid, left(coalesce(nullif(trim(new_name), ''), m.name), 80), project) returning id into f;
  for p in select e.v, e.n from jsonb_array_elements(m.pages) with ordinality e(v, n) order by e.n loop
    -- created_at keeps the pages in order, and the very first frame is the open one
    insert into pages (user_id, file_id, name, created_at) values (uid, f, left(p.v->>'name', 80), now() + p.n * interval '1 ms') returning id into pg;
    frames := '[]';
    for x in select e.v from jsonb_array_elements(p.v->'frames') with ordinality e(v, n) order by e.n loop
      insert into scenes (user_id, name, file_id, page_id, bx, "by", opened_at, doc)
        values (uid, left(x.v->>'name', 80), f, pg, (x.v->>'bx')::real, (x.v->>'by')::real, now() - case when first_ is null then interval '0' else interval '1 s' end,
          (x.v->'doc') || jsonb_build_object('components', m.parts || coalesce(x.v->'doc'->'components', '{}')))
        returning id into s;
      first_ := coalesce(first_, s);
      frames := frames || jsonb_build_object('id', s, 'name', x.v->>'name');
    end loop;
    out_ := out_ || jsonb_build_object('page', pg, 'name', p.v->>'name', 'frames', frames);
  end loop;
  perform market_use(mid);
  return jsonb_build_object('created', first_, 'file', f, 'pages', out_);
end $$;
revoke execute on function public.copy_system(uuid, text, uuid, uuid) from public, anon;
grant execute on function public.copy_system(uuid, text, uuid, uuid) to authenticated, service_role;
notify pgrst, 'reload schema';
