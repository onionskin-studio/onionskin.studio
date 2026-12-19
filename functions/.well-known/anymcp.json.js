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
  confirm: ["delete_scene"],
  model: "opus",
  pushJwksUrl: `${new URL(request.url).origin}/.well-known/anymcp-push.json`, // our signing key, for Telegram connects
  telegram: true,
  telegramConnect: `${new URL(request.url).origin}/-/telegram/`, // the bar's "Connect Telegram" opens this
  browser: true, // users can give their agent a headless browser
  tools: { allow: [ // more MCP connections users can add in the bar (Google ones with their own client; custom = any MCP URL)
    { name: "Gmail", url: "https://gmailmcp.googleapis.com/mcp/v1", preinstalled: true, ownClient: true, scope: "https://www.googleapis.com/auth/gmail.readonly https://www.googleapis.com/auth/gmail.compose https://www.googleapis.com/auth/gmail.modify" },
    { name: "Google Calendar", url: "https://calendarmcp.googleapis.com/mcp/v1", preinstalled: true, ownClient: true, scope: "https://www.googleapis.com/auth/calendar.events.freebusy https://www.googleapis.com/auth/calendar.events" },
    { custom: true },
  ] },
  instructions: INSTRUCTIONS,
}, { headers: { "access-control-allow-origin": "*", "cache-control": "max-age=300" } });
