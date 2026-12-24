# Onionskin

**The motion studio for AI agents.** The open source alternative to Figma Motion.

![Onionskin: the motion studio for AI agents](https://onionskin.studio/preview.png?v=2)

Onionskin is a keyframe studio for interface motion that runs in the browser. Every control in the editor is also a tool in its MCP server, so your agent can design, animate, look at its own frames, critique the timing and export the result into your site.

**[Open the studio](https://onionskin.studio/)** · **[Docs and every tool](https://onionskin.studio/docs)**

## Connect your agent

The MCP server is `https://onionskin.studio/mcp`. Sign-in is OAuth.

Claude Code:

```sh
claude mcp add --transport http onionskin https://onionskin.studio/mcp
```

Codex CLI:

```sh
codex mcp add onionskin --url https://onionskin.studio/mcp
codex mcp login onionskin
```

Claude, ChatGPT, Cursor and VS Code work too: [setup for each](https://onionskin.studio/docs#setup).

Then ask for something like "Make a button that presses and springs back, then critique it until every score is 8 or more."

## What it does

- **Agents see what they make.** Every edit answers with what changed, and `render_frames` returns pictures of any moment. No video export needed to check the motion.
- **Critique built in.** Design and motion reviews against real principles: timing, easing, staging, choreography. It runs in your own agent, so there are no call limits.
- **Real animation tools.** Keyframes, easing, presets, physics, rigs with IK, a 2.5D camera, path morphs, components with variants.
- **Design systems that already move.** shadcn/ui, MUI, Ant Design, Mantine, Chakra UI, Radix Themes, Fluent UI and more to start from.
- **Ships as code.** CSS `@keyframes`, animated SVG, or a link that plays for anyone.

## Run it yourself

```sh
npm install
npm run dev
```

The site is Vite and React; the MCP server and APIs are Cloudflare Pages Functions in `functions/`; files and accounts are in Supabase. For your own copy, create a Supabase project, apply `supabase/migrations/`, set `SUPABASE_URL` and `SUPABASE_KEY` in `core.js`, and give the functions a `SUPABASE_SECRET_KEY`.

## License

[MIT](LICENSE). Bundled third-party parts keep their own licenses: the fonts in `public/fonts/` (SIL Open Font License) and the [resvg](https://github.com/linebender/resvg) renderer in `functions/_lib/` (MPL-2.0).

Onionskin isn't affiliated with Figma.
