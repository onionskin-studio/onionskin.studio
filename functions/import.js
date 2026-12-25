// POST /import?scene=…&u=…&e=&sig=: an SVG or a scene as JSON sent straight into a scene, from a signed link the agent's import_design made
// (a big file never has to pass through the agent's context). Same checks and undo as the tool.
import { verify } from "./_lib/sign.js";
import { importDesign, MAX_IMPORT } from "./mcp.js";

const answer = (x, status = 200) => new Response(JSON.stringify(x, null, 2) + "\n", { status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" } });
export async function onRequestPost({ request, env }) {
  if (!(await verify(env.SUPABASE_SECRET_KEY, request.url))) return answer({ error: "This link has expired or isn't valid. Call import_design again for a new one." }, 403);
  if (+request.headers.get("content-length") > MAX_IMPORT) return answer({ error: "That's over 3 MB: shrink the pictures in it, or import it in parts" }, 413);
  const q = Object.fromEntries(new URL(request.url).searchParams), n = (k) => (q[k] === undefined ? undefined : +q[k]);
  try { return answer(await importDesign(env, q.u, { scene: q.scene, x: n("x"), y: n("y"), w: n("w"), name: q.name, replace: q.replace === "true" }, await request.text())); }
  catch (e) { return answer({ error: e.message || "Something went wrong" }, 400); }
}
