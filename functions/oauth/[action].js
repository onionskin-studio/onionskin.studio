// OAuth for /mcp, so any MCP client can connect with the user's Onionskin sign-in.
// Stateless: a client_id is its own registration (name + redirect URIs), and a code is an HMAC-signed note that lives 5 minutes.
// The token at the end is an ordinary onion_ token (api_tokens), the same kind /mcp already accepts.
//   POST /oauth/register  dynamic client registration (RFC 7591)
//   POST /oauth/approve   the consent page (/-/oauth/) trades the signed-in user's session for a code
//   POST /oauth/token     code + PKCE verifier → access token (or a device_code, once it's allowed)
//   POST /oauth/device    device sign-in (RFC 8628) for agents a browser can't redirect to (a server, a remote box): a code the user allows at /link
//   POST /oauth/device-approve  the /link page: check a user code (check: true) or allow it for the signed-in user
import { SUPABASE_URL, SUPABASE_KEY } from "../../core.js";

const CORS = { "access-control-allow-origin": "*", "access-control-allow-headers": "authorization, content-type", "access-control-allow-methods": "POST, OPTIONS" };
const json = (body, status = 200) => Response.json(body, { status, headers: { ...CORS, "cache-control": "no-store" } });
const fail = (error, error_description, status = 400) => json({ error, error_description }, status);
const enc = new TextEncoder();
const b64u = (bytes) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const unb64u = (s) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
const sha256 = (s) => crypto.subtle.digest("SHA-256", enc.encode(s));
const hmacKey = (env) => crypto.subtle.importKey("raw", enc.encode(`oauth-code:${env.SUPABASE_SECRET_KEY}`), { name: "HMAC", hash: "SHA-256" }, false, ["sign", "verify"]);

// Redirects go to https, or to a local app's loopback port (Claude Code).
const okRedirect = (u) => { try { const x = new URL(u); return x.protocol === "https:" || (x.protocol === "http:" && ["localhost", "127.0.0.1", "[::1]"].includes(x.hostname)); } catch { return false; } };
const clientOf = (id) => {
  try { const c = JSON.parse(new TextDecoder().decode(unb64u(id))); return typeof c.n === "string" && Array.isArray(c.r) && c.r.every(okRedirect) ? c : null; } catch { return null; }
};

async function register(body) {
  const uris = body?.redirect_uris;
  if (!Array.isArray(uris) || !uris.length || uris.length > 5 || !uris.every((u) => typeof u === "string" && u.length < 500 && okRedirect(u)))
    return fail("invalid_redirect_uri", "redirect_uris must be https URLs, or http on localhost");
  const n = String(body.client_name ?? "An MCP app").slice(0, 60);
  return json({ client_id: b64u(enc.encode(JSON.stringify({ n, r: uris }))), client_name: n, redirect_uris: uris,
    token_endpoint_auth_method: "none", grant_types: ["authorization_code"], response_types: ["code"], client_id_issued_at: Math.floor(Date.now() / 1000) }, 201);
}

const userOf = async (request) => { // the signed-in user on the consent pages
  const tok = /^Bearer (\S+)$/.exec(request.headers.get("authorization") ?? "")?.[1];
  const r = tok && (await fetch(`${SUPABASE_URL}/auth/v1/user`, { headers: { apikey: SUPABASE_KEY, authorization: `Bearer ${tok}` } }));
  return r?.ok ? (await r.json()).id : null;
};
const rest = (env, q, init = {}) => fetch(`${SUPABASE_URL}/rest/v1/${q}`, { ...init, headers: { apikey: env.SUPABASE_SECRET_KEY, "content-type": "application/json", ...init.headers } });

async function approve(request, env, body) {
  const uid = await userOf(request);
  if (!uid) return fail("access_denied", "Sign in on onionskin.studio first", 401);
  const c = clientOf(body?.client_id ?? "");
  if (!c || !c.r.includes(body.redirect_uri)) return fail("invalid_request", "Unknown app or redirect address");
  if (body.code_challenge_method !== "S256" || !/^[\w-]{43,128}$/.test(body.code_challenge ?? "")) return fail("invalid_request", "PKCE (S256) is required");
  const note = b64u(enc.encode(JSON.stringify({ u: uid, c: body.client_id, r: body.redirect_uri, p: body.code_challenge, e: Date.now() + 5 * 60e3 })));
  const code = `${note}.${b64u(new Uint8Array(await crypto.subtle.sign("HMAC", await hmacKey(env), enc.encode(note))))}`;
  const to = new URL(body.redirect_uri);
  to.searchParams.set("code", code);
  if (body.state) to.searchParams.set("state", body.state);
  to.searchParams.set("iss", new URL(request.url).origin);
  return json({ redirect: to.href });
}

async function token(env, b) {
  if (b.grant_type === DEVICE) return deviceToken(env, b);
  if (b.grant_type !== "authorization_code") return fail("unsupported_grant_type", "authorization_code or the device_code grant");
  const [note, sig] = String(b.code ?? "").split(".");
  let p;
  try { p = (await crypto.subtle.verify("HMAC", await hmacKey(env), unb64u(sig), enc.encode(note))) && JSON.parse(new TextDecoder().decode(unb64u(note))); } catch {}
  if (!p || p.e < Date.now()) return fail("invalid_grant", "That code is wrong or expired: connect again");
  if ((b.client_id && b.client_id !== p.c) || (b.redirect_uri && b.redirect_uri !== p.r)) return fail // redirect_uri may be left out: PKCE already ties the code to the app that asked("invalid_grant", "The code was issued to another app");
  if (b64u(new Uint8Array(await sha256(String(b.code_verifier ?? "")))) !== p.p) return fail("invalid_grant", "PKCE check failed");
  return mint(env, p.u, clientOf(p.c)?.n ?? "app");
}
// A token per sign-in, so an app can connect from several places (each computer, each agent); Settings > Connected apps disconnects them.
async function mint(env, uid, app) {
  const t = `onion_${hex(crypto.getRandomValues(new Uint8Array(24)))}`, db = (q, init) => rest(env, `api_tokens?${q}`, init);
  const old = await db(`user_id=eq.${uid}&name=like.oauth:*&select=hash&order=created_at.desc&offset=19`).then((r) => r.json()).catch(() => []); // at most 20 sign-ins kept: the oldest go
  if (old.length) await db(`hash=in.(${old.map((o) => o.hash).join(",")})`, { method: "DELETE" });
  const ins = await db("", { method: "POST", body: JSON.stringify({ hash: hex(await sha256(t)), user_id: uid, name: `oauth:${app}` }) });
  if (!ins.ok) return fail("server_error", "Couldn't save the token", 500);
  return json({ access_token: t, token_type: "Bearer" });
}

// ---- device sign-in: the agent shows the user a link and a code, the user allows it, the agent's polling gets the token ----
const DEVICE = "urn:ietf:params:oauth:grant-type:device_code", LETTERS = "BCDFGHJKLMNPQRSTVWXZ"; // no vowels, so no words; no 0/O or 1/I mix-ups
async function device(request, env, body) {
  const o = new URL(request.url).origin, dc = hex(crypto.getRandomValues(new Uint8Array(32))), b = crypto.getRandomValues(new Uint8Array(8));
  const uc = [...b].map((x, i) => (i < 4 ? LETTERS[x % 20] : x % 10)).join("").replace(/^(.{4})/, "$1-");
  await rest(env, `oauth_devices?expires_at=lt.${new Date().toISOString()}`, { method: "DELETE" }); // sweep the stale ones
  const ins = await rest(env, "oauth_devices", { method: "POST", body: JSON.stringify({ device_hash: hex(await sha256(dc)), user_code: uc, client: String(body.client_name ?? body.client_id ?? "An agent").slice(0, 60), expires_at: new Date(Date.now() + 600e3).toISOString() }) });
  if (!ins.ok) return fail("server_error", "Couldn't start the sign-in: try again", 500);
  return json({ device_code: dc, user_code: uc, verification_uri: `${o}/link`, verification_uri_complete: `${o}/link?code=${uc}`, expires_in: 600, interval: 3 });
}
async function deviceApprove(request, env, body) {
  const uid = await userOf(request);
  if (!uid) return fail("access_denied", "Sign in on onionskin.studio first", 401);
  const uc = String(body?.user_code ?? "").toUpperCase().replace(/[^A-Z0-9]/g, "").replace(/^(.{4})/, "$1-");
  const [row] = await rest(env, `oauth_devices?user_code=eq.${encodeURIComponent(uc)}&expires_at=gt.${new Date().toISOString()}&select=client,user_id`).then((r) => r.json()).catch(() => []);
  if (!row || (row.user_id && row.user_id !== uid)) return fail("invalid_request", "That code is wrong or has expired: ask your agent for a new one");
  if (!body.check) await rest(env, `oauth_devices?user_code=eq.${encodeURIComponent(uc)}`, { method: "PATCH", body: JSON.stringify({ user_id: uid }) });
  return json({ client: row.client, user_code: uc });
}
async function deviceToken(env, b) {
  const h = hex(await sha256(String(b.device_code ?? ""))), [row] = await rest(env, `oauth_devices?device_hash=eq.${h}&select=user_id,client,expires_at`).then((r) => r.json()).catch(() => []);
  if (!row || Date.parse(row.expires_at) < Date.now()) return fail("expired_token", "The code expired: start again");
  if (!row.user_id) return fail("authorization_pending", "Waiting for the user to allow it at the link");
  await rest(env, `oauth_devices?device_hash=eq.${h}`, { method: "DELETE" }); // one token per code
  return mint(env, row.user_id, row.client);
}

export const onRequestOptions = () => new Response(null, { status: 204, headers: CORS });
export async function onRequestPost({ request, env, params }) {
  const form = (request.headers.get("content-type") ?? "").includes("application/x-www-form-urlencoded");
  const body = await (form ? request.formData().then(Object.fromEntries) : request.json()).catch(() => null);
  if (!body && params.action !== "device") return fail("invalid_request", "Send a JSON or form body");
  if (params.action === "register") return register(body);
  if (params.action === "approve") return approve(request, env, body);
  if (params.action === "token") return token(env, body);
  if (params.action === "device") return device(request, env, body ?? {});
  if (params.action === "device-approve") return deviceApprove(request, env, body);
  return fail("invalid_request", "Not found", 404);
}
