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
  instructions: INSTRUCTIONS,
}, { headers: { "access-control-allow-origin": "*", "cache-control": "max-age=300" } });
