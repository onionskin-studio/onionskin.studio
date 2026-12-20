// MCP auth discovery (RFC 9728): /mcp is protected by our own OAuth server (functions/oauth/).
export const onRequestGet = ({ request }) => {
  const o = new URL(request.url).origin;
  return Response.json({ resource: `${o}/mcp`, authorization_servers: [o], bearer_methods_supported: ["header"], resource_name: "Onionskin" },
    { headers: { "access-control-allow-origin": "*", "cache-control": "max-age=300" } });
};
