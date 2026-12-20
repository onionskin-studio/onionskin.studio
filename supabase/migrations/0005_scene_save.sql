-- The agent's edits keep an undo history of up to 30 docs (often ~1 MB). Doing the push/pop here means the
-- MCP worker never downloads, parses and re-uploads that history on every call, which ran it out of CPU.
create or replace function public.scene_save(sid uuid, uid uuid, new_doc jsonb) returns void
language sql security definer set search_path = public as $$
  update scenes set
    history = (select coalesce(jsonb_agg(h order by i), '[]') from jsonb_array_elements(coalesce(history, '[]') || jsonb_build_array(doc)) with ordinality as e(h, i)
               where i > jsonb_array_length(coalesce(history, '[]')) + 1 - case when octet_length(coalesce(history, '[]')::text) > 3000000 then 10 else 30 end),
    doc = new_doc, updated_at = now()
  where id = sid and user_id = uid;
$$;
create or replace function public.scene_undo(sid uuid, uid uuid) returns jsonb
language sql security definer set search_path = public as $$
  update scenes set doc = history->-1, history = history - (-1), updated_at = now()
  where id = sid and user_id = uid and jsonb_array_length(coalesce(history, '[]')) > 0
  returning doc;
$$;
revoke all on function public.scene_save(uuid, uuid, jsonb), public.scene_undo(uuid, uuid) from public, anon, authenticated;
