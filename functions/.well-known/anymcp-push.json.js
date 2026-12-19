// The public half of ANYMCP_PUSH_KEY: anymcp.chat checks our signed calls (Telegram connects) against it.
const JWKS = {"keys":[{"kty":"EC","crv":"P-256","x":"8ITsJ7IfCgaYIm1QldgNTWjTQIfbA6QC6pFDwBqucr4","y":"SmnMceat2Fw-RatVm8BlbYJ9UklU_8pbkiggMwix518","kid":"push-2026-12","alg":"ES256","use":"sig"}]};
export const onRequestGet = () => Response.json(JWKS, { headers: { "cache-control": "public, max-age=300" } });
