// /embed/<share slug>: a published scene as a looping animated SVG (for <img> on any site, e.g. our landing demo); ?still gives its resting frame (its poster moment, if it has one) instead.
// Served as stored in embeds: the owner's editor re-renders it on every save (a render can be too heavy for a Worker's CPU). Rendered here only if none is stored yet.
// No .svg in the URL: the zone caches *.svg in browsers for 4 h. Browsers revalidate each load (ETag), so an edit shows up on the next visit.
import { clean, expand, embedSvgs, SUPABASE_URL, SUPABASE_KEY } from "../../core.js";
import { loadFonts } from "../../fonts.js";

const rpc = (fn, body) => fetch(`${SUPABASE_URL}/rest/v1/rpc/${fn}`, { method: "POST", headers: { apikey: SUPABASE_KEY, "content-type": "application/json" }, body: JSON.stringify(body) }).then((r) => (r.ok ? r.json() : []));

export async function onRequestGet({ request, env, params }) {
  const slug = String(params.id).replace(/\.svg$/, ""), still = new URL(request.url).searchParams.has("still");
  if (!/^[a-z0-9]{8,24}$/.test(slug)) return new Response("No published scene here", { status: 404 });
  let [e] = await rpc("embed_of", { slug });
  if (!e) { // first time: render it here, and keep it
    const [row] = await rpc("shared_scene", { slug }), doc = clean(row?.doc);
    if (!doc) return new Response("No published scene here", { status: 404 });
    const getFont = (u) => (/^https:/.test(u) ? fetch(u) : env.ASSETS.fetch(new Request(new URL(u, request.url)))).then((x) => (x.ok ? x.arrayBuffer() : Promise.reject(new Error(String(x.status)))));
    await loadFonts(expand(doc), getFont);
    e = await embedSvgs(doc, "os" + slug.slice(0, 8));
    const [s] = await fetch(`${SUPABASE_URL}/rest/v1/scenes?share=eq.${slug}&select=id`, { headers: { apikey: env.SUPABASE_SECRET_KEY } }).then((r) => (r.ok ? r.json() : []));
    if (s) await fetch(`${SUPABASE_URL}/rest/v1/embeds`, { method: "POST", headers: { apikey: env.SUPABASE_SECRET_KEY, "content-type": "application/json", prefer: "resolution=merge-duplicates" }, body: JSON.stringify({ scene_id: s.id, ...e }) });
  }
  const headers = { "content-type": "image/svg+xml; charset=utf-8", "cache-control": "no-cache", etag: `"${e.ver}${still ? "s" : ""}"`, "x-content-type-options": "nosniff", "access-control-allow-origin": "*" };
  if (request.headers.get("if-none-match")?.replace(/^W\//, "") === headers.etag) return new Response(null, { status: 304, headers });
  return new Response(still ? e.still : e.svg, { headers });
}
