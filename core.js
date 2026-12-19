// Onionskin's document model, shared by the editor (app.js) and the agent's MCP tools (functions/mcp.js).
export const FPS = 24, PROPS = ["x", "y", "rotation", "scale", "opacity", "fill", "d"]; // the animatable ones (d: a path's shape, so it can morph)
export const FILL_TYPES = ["solid", "linear", "radial", "none"]; // linear/radial: a gradient from fill to fill2
export const PATH = /^[MmLlHhVvCcSsQqTtAaZz0-9eE\s,.+-]{1,8000}$/; // SVG path data, nothing else
const NUM = /[-+]?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?/gi;
export const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
export const HEX = /^#[0-9a-f]{6}$/i;

// ---- easing and tweening (from anymcp.chat's Pop Art Studio, runtime/canvas.mjs) ----
const bez = (x1, y1, x2, y2) => (x) => {
  const B = (a, b, t) => 3 * a * t * (1 - t) ** 2 + 3 * b * t * t * (1 - t) + t ** 3;
  let lo = 0, hi = 1;
  for (let i = 0; i < 24; i++) { const m = (lo + hi) / 2; B(x1, x2, m) < x ? (lo = m) : (hi = m); }
  return B(y1, y2, (lo + hi) / 2);
};
const bounce = (x) => { const n = 7.5625, d = 2.75; return x < 1 / d ? n * x * x : x < 2 / d ? n * (x -= 1.5 / d) * x + 0.75 : x < 2.5 / d ? n * (x -= 2.25 / d) * x + 0.9375 : n * (x -= 2.625 / d) * x + 0.984375; };
export const EASES = { linear: (x) => x, ease: bez(0.25, 0.1, 0.25, 1), "ease-in": bez(0.42, 0, 1, 1), "ease-out": bez(0, 0, 0.58, 1), "ease-in-out": bez(0.42, 0, 0.58, 1),
  back: (x) => 1 + 2.70158 * (x - 1) ** 3 + 1.70158 * (x - 1) ** 2, bounce, elastic: (x) => (x <= 0 || x >= 1 ? x : 2 ** (-10 * x) * Math.sin(((x * 10 - 0.75) * 2 * Math.PI) / 3) + 1) };
export const easeOf = (e = "linear") => {
  const st = /^steps\((\d+)\)$/.exec(e), cb = /^cubic-bezier\(([^)]*)\)$/.exec(e), n = cb?.[1].split(",").map(Number);
  return EASES[e] ?? (st && +st[1] >= 1 ? (x) => Math.floor(x * +st[1]) / +st[1] : n?.length === 4 && n.every(Number.isFinite) && [n[0], n[2]].every((v) => v >= 0 && v <= 1) ? bez(...n) : null);
};
export const tween = (a, b, e) => typeof a === "number" && typeof b === "number" ? a + (b - a) * e
  : HEX.test(a) && HEX.test(b) ? "#" + [1, 3, 5].map((i) => Math.round(clamp(tween(parseInt(a.slice(i, i + 2), 16), parseInt(b.slice(i, i + 2), 16), e), 0, 255)).toString(16).padStart(2, "0")).join("")
  : typeof a === "string" && typeof b === "string" && a !== b && a.replace(NUM, "#") === b.replace(NUM, "#") ? morph(a, b, e) // same commands: the numbers move
  : e < 1 ? a : b;
const morph = (a, b, e) => { const nb = b.match(NUM); let i = 0; return a.replace(NUM, (n) => +(+n + (+nb[i++] - +n) * e).toFixed(2)); };
export const sample = (keys, t) => {
  const i = keys.findIndex((k) => k.t >= t);
  if (i < 0) return keys.at(-1).value;
  if (i === 0) return keys[0].value;
  const a = keys[i - 1], b = keys[i];
  return tween(a.value, b.value, (easeOf(b.ease) ?? EASES.ease)((t - a.t) / (b.t - a.t || 1)));
};
export const EASE_LIST = ["linear", "ease", "ease-in", "ease-out", "ease-in-out", "back", "bounce", "elastic", "steps(4)", "steps(8)", "cubic-bezier(0.2,0.8,0.2,1)", "cubic-bezier(0.7,0,0.3,1)"];

// ---- the document ----
export const uid = () => Math.random().toString(36).slice(2, 8);
export const BLOB = "M -60 -40 C -20 -80 60 -60 60 0 C 60 50 0 70 -40 50 C -80 30 -90 -10 -60 -40 Z";
export const layer = (type, extra = {}) => ({ id: uid(), name: type, type, x: 320, y: 200, w: 120, h: 120, rotation: 0, scale: 1, opacity: 1, fill: "#7b4bd6", stroke: "#1a1a1a", strokeWidth: 0,
  fillType: "solid", fill2: "#1a1a1a", angle: 90, gx: -0.15, gy: -0.2, blur: 0, radius: 0, parent: "", ...(type === "path" && { d: BLOB }), keys: {}, ...extra });
export const demo = () => ({ w: 640, h: 400, bg: "#fbfaf7", duration: 2, loop: true, layers: [
  layer("rect", { id: "ground", name: "Ground", y: 362, w: 520, h: 8, fill: "#1a1a1a" }),
  layer("ellipse", { id: "ball", name: "Ball", y: 120, w: 70, h: 70, keys: { y: [{ t: 0, value: 120, ease: "linear" }, { t: 1, value: 323, ease: "linear" }, { t: 2, value: 120, ease: "linear" }] } }),
  layer("text", { id: "title", name: "Title", text: "Bounce", size: 36, x: 320, y: 50, w: 0, h: 0, fill: "#1a1a1a" }),
] });
// A document from outside (a share link, local storage): only what the editor knows, images only as data URLs.
export function clean(d) {
  if (!d || !Array.isArray(d.layers)) return null;
  const num = (v, def) => (Number.isFinite(v) ? v : def), col = (v, def) => (HEX.test(v) ? v : def);
  const out = { w: 640, h: 400, bg: col(d.bg, "#fbfaf7"), duration: clamp(num(d.duration, 2), 0.2, 20), loop: d.loop !== false,
    layers: d.layers.filter((L) => ["rect", "ellipse", "path", "text", "image"].includes(L?.type)).slice(0, 150).map((L) => {
      const keys = {};
      for (const p of PROPS) if (Array.isArray(L.keys?.[p])) keys[p] = L.keys[p].filter((k) => Number.isFinite(k?.t) && (p === "fill" ? HEX.test(k.value) : p === "d" ? PATH.test(k.value) : Number.isFinite(k.value))).map((k) => ({ t: k.t, value: k.value, ease: easeOf(k.ease) ? k.ease : "ease" })).sort((a, b) => a.t - b.t);
      for (const p in keys) if (!keys[p].length) delete keys[p];
      return { ...layer(L.type), id: String(L.id ?? uid()).slice(0, 40), name: String(L.name ?? L.type).slice(0, 60), x: num(L.x, 320), y: num(L.y, 200), w: num(L.w, 120), h: num(L.h, 120),
        rotation: num(L.rotation, 0), scale: num(L.scale, 1), opacity: num(L.opacity, 1), fill: col(L.fill, "#7b4bd6"), stroke: col(L.stroke, "#1a1a1a"), strokeWidth: clamp(num(L.strokeWidth, 0), 0, 100),
        fillType: FILL_TYPES.includes(L.fillType) ? L.fillType : "solid", fill2: col(L.fill2, "#1a1a1a"), angle: num(L.angle, 90), gx: clamp(num(L.gx, -0.15), -0.5, 0.5), gy: clamp(num(L.gy, -0.2), -0.5, 0.5),
        blur: clamp(num(L.blur, 0), 0, 50), radius: clamp(num(L.radius, 0), 0, 1000), parent: typeof L.parent === "string" ? L.parent.slice(0, 40) : "",
        ...(L.type === "path" && { d: PATH.test(L.d) ? L.d : BLOB }),
        hidden: !!L.hidden, keys, ...(L.type === "text" && { text: String(L.text ?? "").slice(0, 200), size: clamp(num(L.size, 36), 4, 400) }),
        ...(L.type === "image" && { src: /^data:image\/(png|jpeg|webp|gif);base64,/.test(L.src) ? L.src : "" }) };
    }) };
  const byId = new Map(out.layers.map((L) => [L.id, L]));
  for (const L of out.layers) { // a parent must exist, and no loops
    let p = L.parent, n = 0;
    while (p && byId.has(p) && p !== L.id && n++ < 20) p = byId.get(p).parent;
    if (p) L.parent = "";
  }
  return out;
}

export const at = (L, p, t) => (L.keys[p]?.length ? sample(L.keys[p], t) : L[p]);

// Where a layer is: its own move/turn/scale, inside its parent's (children follow the parent: eyes with the head). [a b c d e f] like SVG matrix().
const mul = (m, n) => [m[0] * n[0] + m[2] * n[1], m[1] * n[0] + m[3] * n[1], m[0] * n[2] + m[2] * n[3], m[1] * n[2] + m[3] * n[3], m[0] * n[4] + m[2] * n[5] + m[4], m[1] * n[4] + m[3] * n[5] + m[5]];
export function matrix(doc, L, t, depth = 0) {
  const a = (at(L, "rotation", t) * Math.PI) / 180, s = at(L, "scale", t), own = [Math.cos(a) * s, Math.sin(a) * s, -Math.sin(a) * s, Math.cos(a) * s, at(L, "x", t), at(L, "y", t)];
  const P = L.parent && depth < 20 && doc.layers.find((p) => p.id === L.parent);
  return P ? mul(matrix(doc, P, t, depth + 1), own) : own;
}
// The layer's box in its own coordinates [x0, y0, x1, y1]; a path's from its points (near enough for handles and gradients).
export function box(L, t, w = L.w, h = L.h) {
  if (L.type !== "path") return [-w / 2, -h / 2, w / 2, h / 2];
  const n = (at(L, "d", t).match(NUM) ?? []).map(Number), xs = n.filter((_, i) => i % 2 === 0), ys = n.filter((_, i) => i % 2);
  return xs.length && ys.length ? [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)] : [-1, -1, 1, 1];
}
// Gradient geometry in the box's 0-1 units (SVG objectBoundingBox): linear from fill to fill2 along angle (90 = top to bottom); radial from a highlight at gx/gy.
export function grad(L) {
  if (L.fillType === "linear") { const a = (L.angle * Math.PI) / 180, x = Math.cos(a) / 2, y = Math.sin(a) / 2; return { x1: 0.5 - x, y1: 0.5 - y, x2: 0.5 + x, y2: 0.5 + y }; }
  return { cx: 0.5 + L.gx, cy: 0.5 + L.gy, r: 0.5 + Math.hypot(L.gx, L.gy) };
}

// A frame as SVG (the MCP renders it to PNG for the agent). Text is set in Inter Bold, the font the server bundles.
const esc = (x) => String(x).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
export function frameSvg(doc, t) {
  let out = `<rect width="${doc.w}" height="${doc.h}" fill="${doc.bg}"/>`;
  doc.layers.forEach((L, i) => {
    if (L.hidden) return;
    const f = at(L, "fill", t), sw = L.strokeWidth > 0 ? ` stroke="${L.stroke}" stroke-width="${L.strokeWidth}" stroke-linejoin="round" stroke-linecap="round"` : "";
    let defs = "", paint = L.fillType === "none" ? "none" : f;
    if (L.type !== "text" && (L.fillType === "linear" || L.fillType === "radial")) {
      const G = grad(L), stops = `<stop offset="0" stop-color="${f}"/><stop offset="1" stop-color="${L.fill2}"/>`;
      defs += L.fillType === "linear" ? `<linearGradient id="p${i}" x1="${G.x1}" y1="${G.y1}" x2="${G.x2}" y2="${G.y2}">${stops}</linearGradient>` : `<radialGradient id="p${i}" cx="${G.cx}" cy="${G.cy}" r="${G.r}">${stops}</radialGradient>`;
      paint = `url(#p${i})`;
    }
    if (L.blur > 0) defs += `<filter id="b${i}" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="${L.blur}"/></filter>`;
    const fa = `fill="${paint}"${sw}`;
    out += `<g transform="matrix(${matrix(doc, L, t).join(" ")})" opacity="${clamp(at(L, "opacity", t), 0, 1)}"${L.blur > 0 ? ` filter="url(#b${i})"` : ""}>${defs ? `<defs>${defs}</defs>` : ""}` + (L.type === "rect" ? `<rect x="${-L.w / 2}" y="${-L.h / 2}" width="${L.w}" height="${L.h}" rx="${Math.min(L.radius, L.w / 2, L.h / 2)}" ${fa}/>`
      : L.type === "ellipse" ? `<ellipse rx="${L.w / 2}" ry="${L.h / 2}" ${fa}/>`
      : L.type === "path" ? `<path d="${esc(at(L, "d", t))}" ${fa}/>`
      : L.type === "text" ? `<text font-family="Inter" font-weight="700" font-size="${L.size}" text-anchor="middle" dominant-baseline="central" fill="${L.fillType === "none" ? "none" : f}"${sw}>${esc(L.text)}</text>`
      : L.src ? `<image href="${L.src}" x="${-L.w / 2}" y="${-L.h / 2}" width="${L.w}" height="${L.h}" preserveAspectRatio="none"/>` : "") + "</g>";
  });
  return out;
}

// The Supabase project behind sign-in and saved scenes (the publishable key is public by design; RLS guards the data).
export const SUPABASE_URL = "https://kpdkrkqgiejeoecjeloo.supabase.co", SUPABASE_KEY = "sb_publishable__JE7hah9M4NPYe2wKP0fsg_kO094QbW";
