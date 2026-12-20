// /embed/<share slug>: a published scene as a looping animated SVG, always its latest version (for <img> on any site, e.g. our landing demo). No .svg in the URL: the zone caches *.svg in browsers for 4 h.
// ?still=<s> gives one frame instead (the reduced-motion fallback). Renders are cached at the edge per version of the scene; browsers revalidate each load (ETag = the version), so an edit shows up on the next visit.
import { clean, animatedSvg, staticSvg, expand, SUPABASE_URL, SUPABASE_KEY } from "../../core.js";
import { loadFonts } from "../../fonts.js";

export async function onRequestGet({ request, env, params, waitUntil }) {
  const slug = String(params.id).replace(/\.svg$/, ""), q = new URL(request.url).searchParams;
  const r = await fetch(`${SUPABASE_URL}/rest/v1/rpc/shared_scene`, { method: "POST", headers: { apikey: SUPABASE_KEY, "content-type": "application/json" }, body: JSON.stringify({ slug }) });
  const [row] = r.ok ? await r.json() : [], doc = clean(row?.doc);
  if (!doc) return new Response("No published scene here", { status: 404 });
  const still = q.has("still") ? Math.min(doc.duration, Math.max(0, +q.get("still") || 0)) : null;
  const ver = [...new Uint8Array(await crypto.subtle.digest("SHA-1", new TextEncoder().encode(JSON.stringify(row.doc))))].map((x) => x.toString(16).padStart(2, "0")).join("");
  const key = new Request(`https://embed.cache/${slug}/${ver}/${still ?? "anim"}`), cache = caches.default;
  const headers = { "content-type": "image/svg+xml; charset=utf-8", "cache-control": "no-cache", etag: `"${ver}"`, "x-content-type-options": "nosniff", "access-control-allow-origin": "*" };
  if (request.headers.get("if-none-match") === headers.etag) return new Response(null, { status: 304, headers });
  const hit = await cache.match(key);
  if (hit) return new Response(hit.body, { headers });
  const getFont = (u) => (/^https:/.test(u) ? fetch(u) : env.ASSETS.fetch(new Request(new URL(u, request.url)))).then((x) => (x.ok ? x.arrayBuffer() : Promise.reject(new Error(String(x.status)))));
  await loadFonts(expand(doc), getFont);
  const o = { id: "os" + slug.slice(0, 8), fps: 24 };
  const svg = still != null ? staticSvg(doc, still, o) : animatedSvg({ ...doc, loop: true }, o).svg;
  waitUntil(cache.put(key, new Response(svg, { headers: { ...headers, "cache-control": "public, max-age=604800" } })));
  return new Response(svg, { headers });
}
