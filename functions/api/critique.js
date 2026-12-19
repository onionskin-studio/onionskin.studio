// POST /api/critique: Claude watches the animation's filmstrip and returns scores and concrete fixes.
// Needs the Pages secret ANTHROPIC_API_KEY (CRITIQUE_MODEL optionally overrides the model).
const SYSTEM = `You are the critique agent of Onionskin, a small keyframe animation editor. You review an animation like an animation director in a crit: honest, specific, constructive.

The document: a 640×400 canvas, doc.duration seconds, doc.loop. Layers are listed bottom to top; each has an id, type (rect, ellipse, text, image), x/y (its centre, px), w/h, rotation (degrees), scale, opacity (0-1), fill (#rrggbb), stroke, strokeWidth. keys[prop] is a keyframe track for x, y, rotation, scale, opacity or fill: [{t (seconds), value, ease}] where ease is the curve INTO that key: linear, ease, ease-in, ease-out, ease-in-out, back, bounce, elastic, steps(n) or cubic-bezier(x1,y1,x2,y2). Before the first key a track holds that value, after the last the last one. An animated property's base value is ignored.

You get the document and 8 frames sampled evenly across the loop (rendered at half size). Score four axes out of 10:
- timing: spacing, holds, pacing, rhythm, how long things take
- easing: acceleration and deceleration, weight, follow-through, overshoot, squash and stretch
- staging: composition, readability of the silhouette, where the eye goes, use of the frame
- clarity: is the idea readable at a glance, does every motion have a purpose

Then act on the overall score (the average): 8 or above, propose at most one polish; 5 to 7, propose a fix for everything that fails; below 5, propose a bolder rework of the motion. Each fix must be concrete changes to the document, referencing real layer ids, small enough to apply and undo on its own. A track you send in "keys" replaces that property's whole track, so include every key it needs. Keep values sensible for the canvas. Use "value" (no keys) to set a static property, which removes its track. Use "duration" on a fix only when the timing truly needs a different length, and adjust the keys in the same fix.

If previous rounds are given, look from a different angle than they did, don't re-propose what was skipped, and check whether applied fixes landed. Keep the summary to two or three sentences.`;

const TOOL = {
  name: "critique",
  description: "Report the scores, a short summary and the proposed fixes.",
  input_schema: {
    type: "object",
    required: ["scores", "summary", "fixes"],
    properties: {
      scores: { type: "object", required: ["timing", "easing", "staging", "clarity"], properties: Object.fromEntries(["timing", "easing", "staging", "clarity"].map((a) => [a, { type: "integer", minimum: 1, maximum: 10 }])) },
      summary: { type: "string" },
      fixes: {
        type: "array", maxItems: 6,
        items: {
          type: "object", required: ["title", "why", "changes"],
          properties: {
            title: { type: "string", description: "Short imperative, e.g. 'Ease the ball into the ground'" },
            why: { type: "string", description: "One sentence: the animation principle and what it fixes" },
            duration: { type: "number" },
            changes: {
              type: "array",
              items: {
                type: "object", required: ["layer", "prop"],
                properties: {
                  layer: { type: "string" },
                  prop: { type: "string", enum: ["x", "y", "rotation", "scale", "opacity", "fill", "w", "h", "stroke", "strokeWidth", "size", "text"] },
                  keys: { type: "array", items: { type: "object", required: ["t", "value"], properties: { t: { type: "number" }, value: { type: ["number", "string"] }, ease: { type: "string" } } } },
                  value: { type: ["number", "string"] },
                },
              },
            },
          },
        },
      },
    },
  },
};

const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

export async function onRequestPost({ request, env }) {
  const origin = request.headers.get("origin");
  if (origin && !/^https:\/\/([\w-]+\.)?(onionskin\.studio|crit-studio\.pages\.dev)$|^http:\/\/localhost(:\d+)?$/.test(origin)) return json({ error: "Not allowed" }, 403);
  if (!env.ANTHROPIC_API_KEY) return json({ error: "The critique isn't switched on yet: the site needs its ANTHROPIC_API_KEY." }, 503);
  const raw = await request.text();
  if (raw.length > 2_000_000) return json({ error: "The animation is too big to critique" }, 413);
  let doc, frames, previous;
  try { ({ doc, frames, previous = [] } = JSON.parse(raw)); } catch { return json({ error: "Bad request" }, 400); }
  if (!doc || !Array.isArray(doc.layers) || !Array.isArray(frames) || !frames.length || frames.length > 8 || !frames.every((f) => typeof f === "string" && f.length < 300_000 && /^[A-Za-z0-9+/=]+$/.test(f))) return json({ error: "Bad request" }, 400);

  const content = [
    ...frames.flatMap((data, i) => [{ type: "text", text: `Frame ${i + 1} of ${frames.length}, t=${((i * doc.duration) / (doc.loop ? frames.length : frames.length - 1)).toFixed(2)}s` }, { type: "image", source: { type: "base64", media_type: "image/jpeg", data } }]),
    { type: "text", text: `The document:\n${JSON.stringify(doc).slice(0, 60_000)}\n\nPrevious rounds:\n${JSON.stringify(previous).slice(0, 8_000) || "none"}\n\nCritique this animation.` },
  ];
  const res = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: { "x-api-key": env.ANTHROPIC_API_KEY, "anthropic-version": "2023-06-01", "content-type": "application/json" },
    body: JSON.stringify({ model: env.CRITIQUE_MODEL || "claude-opus-5-5", max_tokens: 4096, system: SYSTEM, tools: [TOOL], tool_choice: { type: "tool", name: "critique" }, messages: [{ role: "user", content }] }),
  });
  if (!res.ok) { console.log("anthropic", res.status, await res.text()); return json({ error: `The critique agent is unavailable right now (${res.status})` }, 502); }
  const out = (await res.json()).content?.find((c) => c.type === "tool_use")?.input;
  return out ? json(out) : json({ error: "The critique came back empty; try again" }, 502);
}
