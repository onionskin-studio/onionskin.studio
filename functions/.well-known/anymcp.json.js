// anymcp.chat reads this to run Onionskin's agent: our MCP, how to verify our Supabase sessions, and the agent's instructions.
import { SUPABASE_URL } from "../../core.js";
import { INSTRUCTIONS } from "../_lib/instructions.js";

export const onRequestGet = ({ request }) => Response.json({
  name: "Onionskin",
  mcpUrl: `${new URL(request.url).origin}/mcp`,
  mcpName: "onionskin",
  jwksUrl: `${SUPABASE_URL}/auth/v1/.well-known/jwks.json`,
  iss: `${SUPABASE_URL}/auth/v1`,
  aud: "authenticated",
  confirm: ["delete_scene", "send_feedback", "add_font"], // send_feedback: the user sees the report and says Yes first
  model: "opus",
  pushJwksUrl: `${new URL(request.url).origin}/.well-known/anymcp-push.json`, // our signing key, for Telegram connects
  telegram: true,
  telegramConnect: `${new URL(request.url).origin}/-/telegram/`, // the bar's "Connect Telegram" opens this
  browser: true, // users can give their agent a headless browser
  homeConnection: false, // no Tailscale home connection for the browser
  tools: { allow: [{ custom: true }] }, // users may add any MCP server by URL (no built-in Google sign-in)
  instructions: INSTRUCTIONS,
}, { headers: { "access-control-allow-origin": "*", "cache-control": "max-age=300" } });
