// Short-lived signed links (an export the agent hands on): HMAC-SHA256 over the path and query, keyed by the service secret.
const enc = new TextEncoder();
const key = (secret) => crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
const hex = (b) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("");
export const sign = async (secret, s) => hex(await crypto.subtle.sign("HMAC", await key(secret), enc.encode(s)));
export async function signedUrl(secret, origin, path, params, ttl = 3600) {
  const q = new URLSearchParams({ ...params, e: String(Math.floor(Date.now() / 1000) + ttl) });
  return `${origin}${path}?${q}&sig=${await sign(secret, `${path}?${q}`)}`;
}
export async function verify(secret, url) {
  const u = new URL(url), sig = u.searchParams.get("sig");
  u.searchParams.delete("sig");
  if (!sig || +u.searchParams.get("e") < Date.now() / 1000) return false;
  return sig === (await sign(secret, `${u.pathname}?${u.searchParams}`));
}
