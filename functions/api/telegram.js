// Our manager bot @OnionskinStudioBot's webhook (adapted from minmax.page). Connect Telegram in the bar opens /-/telegram/,
// which sends the user here with a one-time code; we make them their own bot and hand its token to anymcp.chat, which runs their agent there.
import { SUPABASE_URL } from "../../core.js";
const BOT = "OnionskinStudioBot";
const b64 = (s) => btoa(String.fromCharCode(...(typeof s === "string" ? new TextEncoder().encode(s) : new Uint8Array(s)))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const sha256 = async (s) => [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)))].map((b) => b.toString(16).padStart(2, "0")).join("");

async function rpc(env, fn, args) {
  const r = await fetch(`${SUPABASE_URL}/rest/v1/rpc/${fn}`, { method: "POST", headers: { apikey: env.SUPABASE_SECRET_KEY, "content-type": "application/json" }, body: JSON.stringify(args) });
  if (!r.ok) throw new Error(`${fn}: ${r.status} ${await r.text()}`);
  return r.status === 204 ? null : r.json();
}
async function tg(env, method, body) {
  const d = await fetch(`https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/${method}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }).then((r) => r.json(), () => ({}));
  if (!d.ok) console.error("telegram", method, d.error_code, d.description);
  return d.result;
}
const say = (env, chat_id, text, reply_markup) => tg(env, "sendMessage", { chat_id, text, reply_markup });
// a bot we make wears our logo (Telegram only takes an upload, as JPG); failing that it keeps Telegram's default
const photo = async (url, token) => {
  const f = new FormData(), jpg = await fetch(`${url.origin}/-/telegram/bot.jpg`).then((r) => r.blob());
  f.append("photo", JSON.stringify({ type: "static", photo: "attach://p" })), f.append("p", jpg, "bot.jpg");
  const d = await fetch(`https://api.telegram.org/bot${token}/setMyProfilePhoto`, { method: "POST", body: f }).then((r) => r.json(), () => ({}));
  if (!d.ok) console.error("telegram setMyProfilePhoto", d.error_code, d.description);
};

// POST https://anymcp.chat/api/telegram, signed with our push key (claims: sub, token, owner); token null disconnects
async function anymcp(env, host, claims) {
  const jwk = JSON.parse(env.ANYMCP_PUSH_KEY);
  const key = await crypto.subtle.importKey("jwk", jwk, { name: "ECDSA", namedCurve: "P-256" }, false, ["sign"]);
  const head = b64(JSON.stringify({ alg: "ES256", typ: "JWT", kid: jwk.kid }));
  const body = b64(JSON.stringify({ iss: `https://${host}`, aud: "https://anymcp.chat", exp: Math.floor(Date.now() / 1000) + 300, ...claims }));
  const sig = await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, key, new TextEncoder().encode(`${head}.${body}`));
  const r = await fetch(`https://anymcp.chat/api/telegram?tenant=${host}`, { method: "POST", headers: { authorization: `Bearer ${head}.${body}.${b64(sig)}`, "content-type": "application/json" }, body: "{}" });
  const d = await r.json().catch(() => ({ error: `anymcp.chat answered ${r.status}` }));
  if (!r.ok) console.error("anymcp telegram", r.status, d.error);
  return [d, r.status];
}

// hand bot b (made for Telegram user `owner`) to anymcp for user uid; again = a reconnect, so a fresh token
async function connect(env, url, uid, owner, b, name, again) {
  const token = await tg(env, again ? "replaceManagedBotToken" : "getManagedBotToken", { user_id: b });
  if (!token) return false;
  if (!again) await photo(url, token);
  const [out, status] = await anymcp(env, url.host, { sub: uid, token, owner });
  const bot = String(out.bot || name || "").replace(/^@/, "");
  if (!out.connected) await say(env, owner, status === 404
    ? `Turn on your agent first (${url.origin}/app, "Turn on the agent"), then tap Connect Telegram again.`
    : `Couldn't connect your bot: ${out.error || "anymcp.chat didn't answer"}. Try again in a minute.`);
  else if (await rpc(env, "telegram_bot", { uid, tg: owner, b: bot })) await say(env, owner, again ? `Reconnected: @${bot}` : `Open @${bot} and tap Start. Your Onionskin agent answers you there.`);
  else await anymcp(env, url.host, { sub: uid, token: null }); // they linked another account meanwhile
  return true;
}

export async function onRequestPost({ request, env }) {
  if (!env.TELEGRAM_BOT_TOKEN || !env.ANYMCP_PUSH_KEY) return Response.json({ error: "Telegram isn't set up" }, { status: 503 });
  if (request.headers.get("x-telegram-bot-api-secret-token") !== await sha256(`telegram-webhook:${env.TELEGRAM_BOT_TOKEN}`)) return Response.json({ error: "Unknown secret" }, { status: 401 });
  const url = new URL(request.url), up = await request.json().catch(() => ({}));
  try { // always 200, so Telegram doesn't retry
    const m = up.message;
    if (m?.chat?.type === "private" && !m.managed_bot_created) {
      const code = /^\/start\s+([0-9a-f]{32})$/.exec(m.text || "")?.[1];
      const uid = code && await rpc(env, "telegram_start", { c: code, tg: m.from.id });
      const made = uid && await rpc(env, "telegram_made_bot", { tg: m.from.id });
      if (made && await connect(env, url, uid, m.from.id, made, null, true));
      else if (uid) await say(env, m.chat.id, "Tap the button below to create your own bot. Your Onionskin agent will answer you there.",
        { inline_keyboard: [[{ text: "Create my bot", url: `https://t.me/newbot/${BOT}/onionskin_${m.from.id}_bot?name=Onionskin+agent` }]] });
      else await say(env, m.chat.id, code ? "That link has expired. Tap Connect Telegram in the Onionskin chat bar again."
        : `To talk to your Onionskin agent here, sign in at ${url.origin}/app, turn on the agent, and tap Connect Telegram in its chat bar.`);
    }
    const mb = up.managed_bot;
    if (mb?.user?.id && mb.bot?.id) {
      await rpc(env, "telegram_made", { tg: mb.user.id, b: mb.bot.id });
      const uid = await rpc(env, "telegram_user", { tg: mb.user.id });
      if (uid && !await connect(env, url, uid, mb.user.id, mb.bot.id, mb.bot.username))
        await say(env, mb.user.id, "Couldn't connect your bot: Telegram didn't give us its token. Try again in a minute.");
    }
  } catch (e) { console.error("telegram webhook", e.message); }
  return Response.json({ ok: true });
}
