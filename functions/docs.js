// /docs: how to connect an agent to the Onionskin MCP, per app, and every tool it has (listed from the server's own TOOLS, so it never drifts).
import { TOOLS } from "./mcp.js";

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const first = (d) => d.match(/^.*?[.!?](?=\s|$)/)?.[0] ?? d; // a tool's first sentence
const URL_ = "https://onionskin.studio/mcp";
const MARK = `<svg class="mark" viewBox="-96 -96 192 192" aria-hidden="true"><circle r="96" fill="#ebe3fb"/><circle cx="-11" cy="19.1" r="74" fill="#cdbbf2"/><circle cx="-23" cy="39.8" r="50" fill="#a888e6"/><circle cx="-35" cy="60.6" r="26" fill="#7b4bd6"/></svg>`;
const APPS = [
  ["Claude (web and desktop)", `<p><a href="https://claude.ai/customize/connectors?modal=add-custom-connector&amp;connectorName=Onionskin&amp;connectorUrl=${encodeURIComponent(URL_)}">Add it to Claude</a>, then <b>Connect</b> and sign in. Or by hand: Settings → Connectors → <b>Add custom connector</b>, name it Onionskin and paste the URL.</p>`],
  ["Muse", `<p>Muse connects itself when you ask it to. <a href="/start">Pick Muse on the start page</a>, send it the message there, then open the link it shows you and click <b>Allow</b>.</p>`],
  ["Claude Code", `<pre><code>claude mcp add --transport http onionskin ${URL_}</code></pre><p>Then run <code>/mcp</code> and pick onionskin to sign in.</p>`],
  ["ChatGPT", `<p>On <a href="https://chatgpt.com/plugins">chatgpt.com/plugins</a>, press <b>+</b>, choose <b>Add custom MCP server</b>, paste the URL and sign in. In a new chat, type <code>@</code> and pick Onionskin. Not every plan allows it.</p>`],
  ["Cursor", `<p><a href="cursor://anysphere.cursor-deeplink/mcp/install?name=onionskin&amp;config=${encodeURIComponent(btoa(JSON.stringify({ url: URL_ })))}">Add it to Cursor</a>. Or put it in <code>~/.cursor/mcp.json</code> (or the project's <code>.cursor/mcp.json</code>), then sign in when Cursor asks:</p><pre><code>{ "mcpServers": { "onionskin": { "url": "${URL_}" } } }</code></pre>`],
  ["Codex CLI", `<pre><code>codex mcp add onionskin --url ${URL_}\ncodex mcp login onionskin</code></pre>`],
  ["VS Code", `<p>Command palette → <b>MCP: Add Server</b> → HTTP, paste the URL, and sign in when asked.</p>`],
  ["An agent on a server", `<p>No browser to sign in with? Just add the URL. On its first call the agent gets a link with a code: open it (or go to <a href="/link">onionskin.studio/link</a>), check the code and click <b>Allow</b>. The agent keeps the token in its secrets or env (e.g. <code>ONIONSKIN_TOKEN</code>), never in a file in its repo.</p>`],
];
const ASKS = [
  "Make a button that presses and springs back, then critique it until every score is 8 or more.",
  "Animate a toast that slides in from the top, waits, and leaves. Export the CSS and build it into my site.",
  "Start from the Material design system and make the pricing cards stagger in as they scroll into view.",
  "Rig Pip and make him wave, then show me the frames at 0.2, 0.4 and 0.6 seconds.",
];

const page = (css) => `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Connect your agent · Onionskin MCP docs</title>
<meta name="description" content="Add the Onionskin MCP to Claude, ChatGPT, Cursor, Codex or VS Code: every editor control as a tool, smart guides and an onion skin back after every edit, critique built in, no call limits.">
<meta property="og:image" content="https://onionskin.studio/preview.png?v=2">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="Onionskin: the motion studio for AI agents">
<meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="/mark.svg" type="image/svg+xml">
${css}
</head>
<body>
<header class="nav"><div class="wrap">
  <a class="brand" href="/" aria-label="onionskin.studio home">${MARK}onionskin<span>.studio</span></a>
  <a class="btn primary" href="/app">Open studio</a>
</div></header>
<main class="docs wrap">
  <p class="eyebrow">Docs · MCP</p>
  <h1>Connect your agent</h1>
  <p class="lede">Onionskin is an MCP server. Add it to your agent and it can drive every control in the editor, see every edit (smart guides for layout, an onion skin for motion, a picture when it asks), and critique the motion like a director. There are no call limits: the MCP never calls a paid AI model.</p>
  <div class="url"><code id="mcp-url">${URL_}</code><button type="button" class="btn" data-copy="mcp-url">Copy</button></div>

  <h2 id="setup">Set it up</h2>
  <p>Sign-in is OAuth: the first time, your app opens Onionskin, you sign in with Google or an email link, and it's connected to your files.</p>
  ${APPS.map(([n, h]) => `<details><summary>${n}</summary>${h}</details>`).join("\n  ")}

  <h2 id="try">Try asking</h2>
  <ul class="asks">${ASKS.map((a) => `<li>“${esc(a)}”</li>`).join("")}</ul>

  <h2 id="tools">Every tool (${TOOLS.length})</h2>
  <p>Your agent reads the <code>guide</code> on a topic before it starts, so you don't have to explain the editor.</p>
  <dl class="tools">${TOOLS.map((t) => `<div><dt><code>${esc(t.name)}</code></dt><dd>${esc(first(t.description))}</dd></div>`).join("")}</dl>
</main>
<footer><div class="wrap">© 2026 onionskin.studio · <a href="https://github.com/onionskin-studio/onionskin.studio">Open source (MIT)</a></div></footer>
<script>
document.addEventListener("click", (e) => { const b = e.target.closest("[data-copy]"); if (!b) return; navigator.clipboard.writeText(document.getElementById(b.dataset.copy).textContent).then(() => { b.textContent = "Copied"; setTimeout(() => (b.textContent = "Copy"), 1500); }); });
</script>
</body>
</html>`;

export async function onRequestGet({ request, env }) {
  // the landing's stylesheet (site.css), under whatever hashed name the build gave it
  const home = await env.ASSETS.fetch(new URL("/", request.url)).then((r) => r.text()).catch(() => "");
  const css = (home.match(/<link rel="stylesheet"[^>]*>/g) ?? []).join("");
  return new Response(page(css), { headers: { "content-type": "text/html; charset=utf-8", "cache-control": "public, max-age=300" } });
}
