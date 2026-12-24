// /s/<share slug>: the app, with the scene's name and a picture of it in the head, so the link shows a preview in chats and on social media.
// Not for search engines: a share link is only for whoever it's sent to.
// The preview is an extra: if the scene can't be looked up, the plain page still opens.
import { SUPABASE_URL, SUPABASE_KEY } from "../../core.js";

export async function onRequestGet({ request, env, params }) {
  const url = new URL(request.url), page = await env.ASSETS.fetch(new URL("/app", url)), slug = /^[a-z0-9]+/.exec(params.id)?.[0]; // a chat app may have added a full stop or a slash
  const [row] = slug ? await fetch(`${SUPABASE_URL}/rest/v1/rpc/shared_scene?select=name`, { method: "POST", headers: { apikey: SUPABASE_KEY, "content-type": "application/json" }, body: JSON.stringify({ slug }), signal: AbortSignal.timeout(3000) }).then((r) => (r.ok ? r.json() : [])).catch(() => []) : [];
  if (!row) return page;
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`), about = "Open it to watch. Made with Onionskin.";
  const tags = { "og:type": "website", "og:site_name": "Onionskin", "og:title": row.name, "og:description": about, "og:url": `${url.origin}/s/${slug}`, "og:image": `${url.origin}/og/${slug}.png`, "og:image:type": "image/png", "og:image:width": 1200, "og:image:height": 630, "og:image:alt": row.name };
  return new HTMLRewriter()
    .on("title", { element: (e) => void e.setInnerContent(row.name) })
    .on('meta[name="description"]', { element: (e) => void e.setAttribute("content", about) })
    .on("head", { element: (e) => void e.append(Object.entries(tags).map(([k, v]) => `<meta property="${k}" content="${esc(v)}">\n`).join("") + '<meta name="twitter:card" content="summary_large_image">\n<meta name="robots" content="noindex">\n', { html: true }) })
    .transform(page);
}
