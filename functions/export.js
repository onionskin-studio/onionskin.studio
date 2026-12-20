// /export?s=<scene>&k=anim|static&…&e=&sig=: a scene as an animated SVG (or its static fallback), from a signed link the agent's export_svg made.
import { clean, animatedSvg, staticSvg, expand, SUPABASE_URL } from "../core.js";
import { loadFonts } from "../fonts.js";
import { verify } from "./_lib/sign.js";

export async function onRequestGet({ request, env }) {
  if (!(await verify(env.SUPABASE_SECRET_KEY, request.url))) return new Response("This link has expired or isn't valid. Ask for a new export.", { status: 403 });
  const q = new URL(request.url).searchParams, id = q.get("s");
  const r = await fetch(`${SUPABASE_URL}/rest/v1/scenes?id=eq.${encodeURIComponent(id)}&select=name,doc`, { headers: { apikey: env.SUPABASE_SECRET_KEY } });
  const [row] = r.ok ? await r.json() : [], doc = clean(row?.doc);
  if (!doc) return new Response("No such scene", { status: 404 });
  const getFont = (u) => (/^https:/.test(u) ? fetch(u) : env.ASSETS.fetch(new Request(new URL(u, request.url)))).then((x) => (x.ok ? x.arrayBuffer() : Promise.reject(new Error(String(x.status)))));
  await loadFonts(expand(doc), getFont);
  const o = { transparent: q.get("transparent") === "1", id: (q.get("id") || "os").replace(/[^a-z0-9_-]/gi, "").slice(0, 24) || "os", fps: Math.min(60, Math.max(6, +q.get("fps") || 30)) };
  const svg = q.get("k") === "static" ? staticSvg(doc, Math.min(doc.duration, Math.max(0, +q.get("t") || 0)), o) : animatedSvg(doc, o).svg;
  const name = String(row.name).replace(/[^\w-]+/g, "-").slice(0, 60) + (q.get("k") === "static" ? "-static" : "") + ".svg";
  return new Response(svg, { headers: { "content-type": "image/svg+xml; charset=utf-8", "content-disposition": `inline; filename="${name}"`, "cache-control": "private, max-age=300", "x-content-type-options": "nosniff" } });
}
