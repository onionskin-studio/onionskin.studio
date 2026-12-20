// OAuth server metadata (RFC 8414) so any MCP client (Claude, Claude Code, …) can sign the user in.
export const onRequestGet = ({ request }) => {
  const o = new URL(request.url).origin;
  return Response.json({
    issuer: o,
    authorization_endpoint: `${o}/-/oauth/`,
    token_endpoint: `${o}/oauth/token`,
    registration_endpoint: `${o}/oauth/register`,
    device_authorization_endpoint: `${o}/oauth/device`, // for agents a browser can't redirect to
    response_types_supported: ["code"],
    grant_types_supported: ["authorization_code", "urn:ietf:params:oauth:grant-type:device_code"],
    code_challenge_methods_supported: ["S256"],
    token_endpoint_auth_methods_supported: ["none"],
  }, { headers: { "access-control-allow-origin": "*", "cache-control": "max-age=300" } });
};
