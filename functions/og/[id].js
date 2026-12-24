// /og/<share slug>.png: a published scene's preview picture, 1200×630 on its own background colour: at its poster moment, else where it rests (as in embeds), or halfway if that's empty.
import { clean, expand, frameSvg, SUPABASE_URL, SUPABASE_KEY } from "../../core.js";
import { loadFonts } from "../../fonts.js";
import { png, rgba } from "../_lib/png.js";

const W = 1200, H = 630, PAD = 36;

export async function onRequestGet({ request, env, params }) {
  const slug = /^([a-z0-9]{8,24})\.png$/.exec(params.id)?.[1], none = () => new Response("No published scene here", { status: 404 });
  if (!slug) return none();
  const [row] = await fetch(`${SUPABASE_URL}/rest/v1/rpc/shared_scene`, { method: "POST", headers: { apikey: SUPABASE_KEY, "content-type": "application/json" }, body: JSON.stringify({ slug }) }).then((r) => (r.ok ? r.json() : [])), doc = clean(row?.doc);
  if (!doc) return none();
  const getFont = (u) => (/^https:/.test(u) ? fetch(u) : env.ASSETS.fetch(new Request(new URL(u, request.url)))).then((x) => (x.ok ? x.arrayBuffer() : Promise.reject(new Error(String(x.status)))));
  await loadFonts(expand(doc), getFont);
  const svg = (w, h, box, body) => `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="${box}" preserveAspectRatio="none">${body}</svg>`;
  let art, b;
  for (const t of [doc.poster ?? (doc.loop ? 0 : doc.duration), doc.duration / 2]) {
    // what's drawn, from a small render: the picture closes in on it, so a small card on a big plain page still reads
    art = frameSvg(doc, t);
    const s = 160 / Math.max(doc.w, doc.h), { px, w, h } = await rgba(svg(Math.round(doc.w * s), Math.round(doc.h * s), `0 0 ${doc.w} ${doc.h}`, art));
    b = [w, h, 0, 0];
    for (let i = 0; i < px.length; i += 4) if (Math.abs(px[i] - px[0]) + Math.abs(px[i + 1] - px[1]) + Math.abs(px[i + 2] - px[2]) > 12) { const x = (i / 4) % w, y = Math.floor(i / 4 / w); b = [Math.min(b[0], x), Math.min(b[1], y), Math.max(b[2], x + 1), Math.max(b[3], y + 1)]; }
    b = b[2] ? [b[0] / w * doc.w, b[1] / h * doc.h, b[2] / w * doc.w, b[3] / h * doc.h] : null;
    if (b) break;
  }
  const [x0, y0, x1, y1] = b ?? [0, 0, doc.w, doc.h], full = x1 - x0 > doc.w * 0.98 && y1 - y0 > doc.h * 0.98; // a picture that fills its frame goes to the edge
  const k = Math.min((W - (full ? 0 : 2 * PAD)) / (x1 - x0), (H - (full ? 0 : 2 * PAD)) / (y1 - y0));
  const out = await png(svg(W, H, `0 0 ${W} ${H}`, `<rect width="${W}" height="${H}" fill="${doc.bg}"/><svg x="${W / 2 - (k * (x0 + x1)) / 2}" y="${H / 2 - (k * (y0 + y1)) / 2}" width="${k * doc.w}" height="${k * doc.h}" viewBox="0 0 ${doc.w} ${doc.h}">${art}</svg>`));
  return new Response(out, { headers: { "content-type": "image/png", "cache-control": "public, max-age=3600", "x-content-type-options": "nosniff" } });
}
