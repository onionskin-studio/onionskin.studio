// Onionskin's document model, shared by the editor (app.js) and the agent's MCP tools (functions/mcp.js).
import { layoutText, FAMILIES, ALIGNS } from "./fonts.js";
export const FPS = 24, PROPS = ["x", "y", "z", "rotation", "rx", "ry", "scale", "sx", "sy", "opacity", "fill", "stroke", "d", "trimStart", "trimEnd"]; // stroke: its outline colour (a focus ring); trimStart/trimEnd: how much of the outline shows (0-1, a line that draws itself); the animatable ones (z: depth, toward the viewer; rx/ry: tilt; sx/sy: squash and stretch; d: a path's shape, so it can morph)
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
export const layer = (type, extra = {}) => ({ id: uid(), name: type, type, x: 320, y: 200, z: 0, w: 120, h: 120, rotation: 0, rx: 0, ry: 0, scale: 1, sx: 1, sy: 1, px: 0, py: 0, opacity: 1, fill: "#7b4bd6", stroke: "#1a1a1a", strokeWidth: 0,
  fillType: "solid", fill2: "#1a1a1a", angle: 90, gx: -0.15, gy: -0.2, blur: 0, radius: 0, parent: "", ...(type === "path" && { d: BLOB }), keys: {}, ...extra });
export const demo = () => ({ w: 640, h: 400, bg: "#fbfaf7", duration: 2, loop: true, layers: [
  layer("rect", { id: "ground", name: "Ground", y: 362, w: 520, h: 8, fill: "#1a1a1a" }),
  layer("ellipse", { id: "ball", name: "Ball", y: 120, w: 70, h: 70, keys: { y: [{ t: 0, value: 120, ease: "linear" }, { t: 1, value: 323, ease: "linear" }, { t: 2, value: 120, ease: "linear" }] } }),
  layer("text", { id: "title", name: "Title", text: "Bounce", size: 36, x: 320, y: 50, w: 0, h: 0, fill: "#1a1a1a" }),
] });
// A document from outside (a share link, local storage): only what the editor knows, images only as data URLs.
export const HOLDS = [1, 2, 3];
export const MAX_LAYERS = 400, MAX_PARTS = 200; // a scene's layers, a component's parts: past these, clean() would drop the rest, so saves refuse instead
export const VAR = /^[a-zA-Z][\w-]{0,31}$/; // a colour variable's name
// Colour variables: a layer with fillVar/strokeVar keeps its own hex too (so everything draws as before); setting a colour repaints the layers that use it.
export function paintColors(d, colors) {
  d.colors = { ...d.colors, ...colors };
  let n = 0;
  const paint = (L) => { if (L.fillVar && d.colors[L.fillVar] && L.fill !== d.colors[L.fillVar]) (L.fill = d.colors[L.fillVar]), n++; if (L.strokeVar && d.colors[L.strokeVar] && L.stroke !== d.colors[L.strokeVar]) (L.stroke = d.colors[L.strokeVar]), n++; };
  d.layers.forEach(paint); for (const c of Object.values(d.components ?? {})) c.layers.forEach(paint);
  return n;
}
export function clean(d) {
  if (!d || !Array.isArray(d.layers)) return null;
  const num = (v, def) => (Number.isFinite(v) ? v : def), col = (v, def) => (HEX.test(v) ? v : def);
  const fonts = (Array.isArray(d.fonts) ? d.fonts : []).filter((f) => typeof f?.family === "string" && f.family && typeof f.url === "string" && f.url.startsWith(FONT_URL)).slice(0, 24)
    .map((f) => ({ family: f.family.slice(0, 60), weight: Math.round(clamp(num(f.weight, 400), 100, 900) / 100) * 100, url: f.url }));
  const out = { ...(fonts.length && { fonts }), w: Math.round(clamp(num(d.w, 640), 100, 2000)), h: Math.round(clamp(num(d.h, 400), 100, 2000)), ...(d.ui && { ui: true }), ...(num(d.ch, 0) > num(d.h, 400) && { ch: Math.round(clamp(d.ch, 100, 20000)) }), bg: col(d.bg, "#fbfaf7"), duration: clamp(num(d.duration, 2), 0.2, 20), loop: d.loop !== false, ...(num(d.poster, -1) >= 0 && { poster: Math.min(d.poster, 20) }), // poster: the moment its link preview shows, in seconds
    ...(HOLDS.includes(d.on) && d.on > 1 && { on: d.on }), // on twos or threes: each drawing held for that many frames
    layers: cleanLayers(d.layers, MAX_LAYERS) };
  const colors = Object.entries(d.colors && typeof d.colors === "object" ? d.colors : {}).filter(([k, v]) => VAR.test(k) && HEX.test(v)).slice(0, 64);
  if (colors.length) out.colors = Object.fromEntries(colors); // the file's named colours: layers point at them with fillVar/strokeVar
  const comps = Object.entries(d.components && typeof d.components === "object" ? d.components : {}).slice(0, 120).filter(([, c]) => Array.isArray(c?.layers))
    .map(([id, c]) => [String(id).slice(0, 40), { name: String(c.name ?? "Component").slice(0, 60), w: num(c.w, 120), h: num(c.h, 120), layers: cleanLayers(c.layers, MAX_PARTS),
      ...(/^[0-9a-f-]{36}$/.test(c.lib ?? "") && { lib: c.lib, v: String(c.v ?? "").slice(0, 40) }) }]); // lib/v: from another file's library, at that version
  if (comps.length) out.components = Object.fromEntries(comps);
  return out;
}
function cleanLayers(list, max) {
  const num = (v, def) => (Number.isFinite(v) ? v : def), col = (v, def) => (HEX.test(v) ? v : def);
  const out = list.filter((L) => ["rect", "ellipse", "path", "text", "image", "camera", "instance", "group"].includes(L?.type)).slice(0, max).map((L) => {
      const keys = {};
      for (const p of PROPS) if (Array.isArray(L.keys?.[p])) keys[p] = L.keys[p].filter((k) => Number.isFinite(k?.t) && (p === "fill" || p === "stroke" ? HEX.test(k.value) : p === "d" ? PATH.test(k.value) : Number.isFinite(k.value))).map((k) => ({ t: k.t, value: k.value, ease: easeOf(k.ease) ? k.ease : "ease" })).sort((a, b) => a.t - b.t);
      for (const p in keys) if (!keys[p].length) delete keys[p];
      return { ...layer(L.type), id: String(L.id ?? uid()).slice(0, 40), name: String(L.name ?? L.type).slice(0, 60), x: num(L.x, 320), y: num(L.y, 200), w: num(L.w, 120), h: num(L.h, 120),
        z: num(L.z, 0), rx: num(L.rx, 0), ry: num(L.ry, 0), rotation: num(L.rotation, 0), scale: num(L.scale, 1), sx: num(L.sx, 1), sy: num(L.sy, 1), px: num(L.px, 0), py: num(L.py, 0), opacity: num(L.opacity, 1), fill: col(L.fill, "#7b4bd6"), stroke: col(L.stroke, "#1a1a1a"), strokeWidth: clamp(num(L.strokeWidth, 0), 0, 100),
        fillType: FILL_TYPES.includes(L.fillType) ? L.fillType : "solid", fill2: col(L.fill2, "#1a1a1a"), angle: num(L.angle, 90), gx: clamp(num(L.gx, -0.15), -0.5, 0.5), gy: clamp(num(L.gy, -0.2), -0.5, 0.5),
        blur: clamp(num(L.blur, 0), 0, 50), radius: clamp(num(L.radius, 0), 0, 1000), parent: typeof L.parent === "string" ? L.parent.slice(0, 40) : "",
        ...(L.type === "path" && { d: PATH.test(L.d) ? L.d : BLOB }),
        ...(["rect", "ellipse", "path"].includes(L.type) && num(L.trimStart, 0) > 0 && { trimStart: clamp(L.trimStart, 0, 1) }), ...(["rect", "ellipse", "path"].includes(L.type) && num(L.trimEnd, 1) < 1 && { trimEnd: clamp(L.trimEnd, 0, 1) }),
        ...(L.type === "text" && Array.isArray(L.textAnim) && L.textAnim.length && { textAnim: cleanTextAnim(L.textAnim) }),
        // on: 1 smooth (a camera in a scene on twos), 2 or 3; flash: not drawn for someone who prefers reduced motion
        hidden: !!L.hidden, keys, ...(HOLDS.includes(L.on) && { on: L.on }), ...(L.flash && { flash: true }), ...(L.fixed && { fixed: true }), ...(L.clip && ["rect", "ellipse", "path"].includes(L.type) && { clip: true }), ...(num(L.lens, 1) > 1 && ["rect", "ellipse", "path"].includes(L.type) && { lens: clamp(L.lens, 1, 8) }), ...(L.type === "text" && { text: String(L.text ?? "").slice(0, 2000), size: clamp(num(L.size, 36), 4, 400), font: typeof L.font === "string" && L.font ? L.font.slice(0, 60) : "Inter",
          weight: Math.round(clamp(num(L.weight, 700), 100, 900) / 100) * 100, lineHeight: clamp(num(L.lineHeight, 1.2), 0.5, 4), letterSpacing: clamp(num(L.letterSpacing, 0), -20, 100),
          align: ALIGNS.includes(L.align) ? L.align : "center", wrap: !!L.wrap }), // wrap: lines break at the layer's width w; else the box fits the text
        ...(L.type === "image" && { src: /^data:image\/(png|jpeg|webp|gif);base64,/.test(L.src) ? L.src : "" }),
        ...(typeof L.component === "string" && L.type !== "instance" && L.component && { component: L.component.slice(0, 40) }), // the top layer of a main component
        ...(FLOWS.includes(L.flow) && ["rect", "group"].includes(L.type) && { flow: L.flow, gap: clamp(num(L.gap, 8), 0, 1000), pad: clamp(num(L.pad, 0), 0, 1000), padY: clamp(num(L.padY, 0), 0, 1000), flowAlign: ["start", "end"].includes(L.flowAlign) ? L.flowAlign : "center", ...(L.fixW && { fixW: true }), ...(L.fixH && { fixH: true }) }),
        ...(L.growCenter && (L.flow || L.type === "instance") && { growCenter: true }),
        ...(L.free && { free: true }), ...(L.type === "rect" && Array.isArray(L.radii) && L.radii.length === 4 && L.radii.every(Number.isFinite) && { radii: L.radii.map((v) => clamp(v, 0, 1000)) }), ...(VAR.test(L.fillVar) && { fillVar: L.fillVar }), ...(VAR.test(L.strokeVar) && { strokeVar: L.strokeVar }), // radii: per corner (top left, top right, bottom right, bottom left); fillVar/strokeVar: the named colour it follows
        ...(L.type === "instance" && { component: String(L.component ?? "").slice(0, 40), start: clamp(num(L.start, 0), -60, 60), ...(Number.isFinite(L.still) && { still: clamp(L.still, 0, 60) }), overrides: cleanOverrides(L.overrides) }) };
    });
  const byId = new Map(out.map((L) => [L.id, L]));
  for (const L of out) { // a parent must exist, and no loops
    let p = L.parent, n = 0;
    while (p && byId.has(p) && p !== L.id && n++ < 20) p = byId.get(p).parent;
    if (p) L.parent = "";
  }
  return out;
}
const cleanOverrides = (o) => Object.fromEntries(Object.entries(o && typeof o === "object" ? o : {}).slice(0, 80).map(([id, v]) => [String(id).slice(0, 100), {
  ...(typeof v?.text === "string" && { text: v.text.slice(0, 2000) }), ...(HEX.test(v?.fill) && { fill: v.fill }), ...(typeof v?.hidden === "boolean" && { hidden: v.hidden }) }]).filter(([, v]) => Object.keys(v).length));

// ---- components: a main (a layer marked component, with what's attached to it) and its instances, which follow it ----
// Every page of a file keeps a copy of the file's components (doc.components), so anything that draws a page needs nothing else; editing a main updates the copies.
// The main's layers, as its component: the top one moved to (0, 0), so an instance places it; its box is the top layer's.
export function mainsOf(doc) {
  const out = {};
  for (const M of doc.layers.filter((L) => L.component && L.type !== "instance")) {
    const under = (L) => { for (let p = L, n = 0; p && n < 20; p = doc.layers.find((x) => x.id === p.parent), n++) if (p.id === M.id) return true; return false; };
    const bx = M.x, by = M.y, shift = (ks, b) => ks?.map((k) => ({ ...k, value: k.value - b }));
    const layers = doc.layers.filter(under).map((L) => L === M ? { ...structuredClone(L), x: 0, y: 0, parent: "", component: undefined, keys: { ...structuredClone(L.keys), ...(L.keys.x && { x: shift(L.keys.x, bx) }), ...(L.keys.y && { y: shift(L.keys.y, by) }) } } : structuredClone(L));
    for (const L of layers) if (L.type !== "instance") delete L.component; // a part's own main marker goes; a copy inside keeps which component it is
    out[M.component] = { name: M.name, w: M.type === "text" ? 0 : M.w, h: M.type === "text" ? 0 : M.h, layers };
  }
  return out;
}
// Variants: components named "Set / Variant" form a set. A copy switched to another keeps its overrides on the parts of the same name (a button's label).
export const variantsOf = (doc, cid) => { const set = (c) => c?.name.includes(" / ") && c.name.split(" / ")[0], s = set(doc.components?.[cid]); return s ? Object.entries(doc.components).filter(([, c]) => set(c) === s) : []; };
// Named like Figma's, "Button / Type=Primary, Size=Small", a set has properties: each picked on its own; null if it's a plain list.
export const variantProps = (name) => { const ps = name.split(" / ").slice(1).join(" / ").split(/,\s*/).map((x) => x.split("=").map((y) => y.trim())); return ps.every((x) => x.length === 2 && x[0] && x[1]) ? Object.fromEntries(ps) : null; };
export function pickVariant(doc, cid, key, value) { // the variant with key = value that keeps the most of the others
  const now = variantProps(doc.components[cid].name) ?? {}, score = ([, c]) => { const v = variantProps(c.name) ?? {}; return Object.keys(now).filter((k) => v[k] === now[k]).length; };
  return variantsOf(doc, cid).filter(([, c]) => variantProps(c.name)?.[key] === value).sort((a, b) => score(b) - score(a))[0]?.[0];
}
export function toVariant(doc, I, cid) {
  const A = doc.components?.[I.component]?.layers ?? [], B = doc.components?.[cid]?.layers ?? [], o = {};
  for (const [k, v] of Object.entries(I.overrides ?? {})) { const [id, ...rest] = k.split("/"), name = A.find((L) => L.id === id)?.name, to = B.find((L) => L.name === name); if (to) o[[to.id, ...rest].join("/")] = v; }
  const was = doc.components?.[I.component]?.name;
  return Object.assign(I, { component: cid, overrides: o, ...(was && I.name.startsWith(was) && { name: doc.components[cid].name + I.name.slice(was.length) }) });
}
// still: the copy plays its component's motion up to that moment, then holds that pose (a logo in a nav: its intro, then it stays, never its exit)
// On twos: each layer's hold, its own setting, else its parent's (a character's parts follow it), else the scene's. Its keys are read at the held time.
export function holds(doc) {
  if (!doc.on && !doc.layers.some((L) => L.on)) return doc;
  const by = new Map(doc.layers.map((L) => [L.id, L])), of = (L, n = 0) => L.on ?? (L.parent && by.has(L.parent) && n < 30 ? of(by.get(L.parent), n + 1) : doc.on ?? 1);
  return { ...doc, layers: doc.layers.map((L) => { const h = of(L); return h > 1 ? { ...L, hold: h } : L.hold ? { ...L, hold: undefined } : L; }) };
}
export const held = (L, t) => (L.hold > 1 ? (Math.floor((t * FPS) / L.hold + 1e-6) * L.hold) / FPS : t);
const stopAt = (ks, still) => (Number.isFinite(still) ? [...ks.filter((k) => k.t < still), { t: still, value: sample(ks, still), ease: "linear" }] : ks);
// A hidden layer hides what's attached to it too (a hidden clip hides what it clips; a hidden part of a copy, its own parts).
function hideKids(doc) {
  const by = new Map(doc.layers.map((L) => [L.id, L])), off = (L) => { for (let p = L, n = 0; p && n < 30; p = by.get(p.parent), n++) if (p.hidden) return true; return false; };
  return doc.layers.some((L) => L.hidden && doc.layers.some((K) => K.parent === L.id)) ? { ...doc, layers: doc.layers.map((L) => (!L.hidden && off(L) ? { ...L, hidden: true } : L)) } : doc;
}
// The page with each instance turned into its component's layers (attached to the instance, ids "<instance>/<layer>", overrides applied, keys shifted by its start).
export function expand(doc, depth = 0) {
  if (depth > 4 || !doc.layers.some((L) => L.type === "instance" && !L.done)) return holds(flow(hideKids(doc)));
  const layers = [];
  for (const I of doc.layers) {
    layers.push(I.type === "instance" ? { ...I, done: true } : I);
    const C = I.type === "instance" && !I.done && doc.components?.[I.component];
    if (!C) continue;
    const id = (x) => `${I.id}/${x}`, o = I.overrides ?? {}, dt = I.start ?? 0;
    const inner = (c) => c.type === "instance" && Object.fromEntries(Object.entries(o).filter(([k]) => k.startsWith(c.id + "/")).map(([k, v]) => [k.slice(c.id.length + 1), v])); // "copy/part": a part of a copy inside it
    for (const c of C.layers) layers.push({ ...c, ...o[c.id], ...(inner(c) && { overrides: { ...c.overrides, ...inner(c) } }), id: id(c.id), parent: c.parent ? id(c.parent) : I.id, of: I.id, hidden: !!(I.hidden || (o[c.id]?.hidden ?? c.hidden)),
      ...(c.textAnim && dt && { textAnim: c.textAnim.map((a) => ({ ...a, at: a.at + dt })) }),
      keys: Number.isFinite(I.still) || dt ? Object.fromEntries(Object.entries(c.keys).map(([p, ks]) => [p, stopAt(ks, I.still).map((k) => ({ ...k, t: k.t + dt }))])) : c.keys });
  }
  return expand({ ...doc, layers }, depth + 1); // a component can hold copies of others (a logo in a nav): unpack those too
}

// ---- auto layout: a rect or group with flow lines up what's attached to it (a row or a column, gap apart, padded) and hugs it, like Figma's ----
// So a button grows with its label, in its main and in every copy (each copy's own text). free: a part it leaves where it is (a ripple, a shine).
// fixW/fixH: that side keeps its size (cards in a row, all one height). It grows right and down from its top-left corner, like Figma's, unless a layout places it,
// or growCenter (on it, or on the copy it's the top of) keeps its centre: a centred button stays centred whatever its label.
// Parts are placed by their rest x/y; their x/y keys move with them, so motion still plays from the new place.
export const FLOWS = ["row", "col"];
function flow(doc) {
  if (!doc.layers.some((L) => L.flow)) return doc;
  const layers = doc.layers.map((L) => ({ ...L })), kids = new Map(), done = new Set(), byId = new Map(layers.map((L) => [L.id, L]));
  const move = (L, p, to) => { const d = to - L[p]; if (!d) return; L[p] = to; if (L.keys?.[p]) L.keys = { ...L.keys, [p]: L.keys[p].map((k) => ({ ...k, value: k.value + d })) }; };
  const placed = (L) => { const P = byId.get(L.parent); return !!(P?.flow && !L.free) || (P?.type === "instance" && placed(P)); }; // a layout sets where it is
  for (const L of layers) if (L.parent) kids.set(L.parent, [...(kids.get(L.parent) ?? []), L]);
  const size = (L, n) => {
    if (L.flow && !done.has(L) && n < 20) place(L, n + 1);
    if (L.type === "text") { const T = layoutText(doc, L); return [T.w, T.h]; }
    if (L.type === "instance") { const top = kids.get(L.id)?.[0]; return top ? size(top, n + 1) : [0, 0]; } // a copy is its component's top layer
    return [L.w, L.h];
  };
  const place = (P, n) => {
    done.add(P);
    P.gap ??= 8, P.pad ??= 0, P.padY ??= 0; // just turned on in the editor
    const row = P.flow === "row", items = (kids.get(P.id) ?? []).filter((L) => !L.hidden && !L.free && L.type !== "camera"), sz = items.map((L) => size(L, n));
    const main = sz.reduce((a, [w, h]) => a + (row ? w : h), 0) + P.gap * Math.max(0, items.length - 1), cross = Math.max(0, ...sz.map(([w, h]) => (row ? h : w)));
    const w0 = P.w, h0 = P.h;
    if (!P.fixW) P.w = Math.round(row ? main + 2 * P.pad : cross + 2 * P.pad);
    if (!P.fixH) P.h = Math.round(row ? cross + 2 * P.padY : main + 2 * P.padY);
    const I = byId.get(P.parent), centre = P.growCenter || (I?.type === "instance" && I.growCenter);
    if (!placed(P) && !centre) move(P, "x", P.x + (P.w - w0) / 2), move(P, "y", P.y + (P.h - h0) / 2);
    let at = -(row ? P.w / 2 - P.pad : P.h / 2 - P.padY);
    items.forEach((L, i) => {
      const [w, h] = sz[i], [m, c] = row ? [w, h] : [h, w], room = row ? P.h / 2 - P.padY : P.w / 2 - P.pad;
      const pos = { [row ? "x" : "y"]: at + m / 2, [row ? "y" : "x"]: P.flowAlign === "start" ? -room + c / 2 : P.flowAlign === "end" ? room - c / 2 : 0 };
      for (const p of ["x", "y"]) move(L, p, pos[p]);
      at += m + P.gap;
    });
  };
  for (const L of layers) if (L.flow && !done.has(L)) place(L, 0);
  return { ...doc, layers };
}

// Where a layer (with everything attached to it, through groups and instances) is on the canvas, over the given times: [x0, y0, x1, y1], padded, within the canvas.
export function boundsOf(doc, id, times = [0], pad = 24) {
  const D = expand(doc), xs = [], ys = [], inside = (K) => { for (let p = K, n = 0; p && n < 30; p = D.layers.find((x) => x.id === p.parent), n++) if (p.id === id) return true; return false; };
  for (const t of times) for (const K of D.layers) if (!["group", "instance", "camera"].includes(K.type) && !K.hidden && inside(K)) {
    const m = matrix(D, K, t), T = K.type === "text" && layoutText(D, K), [a, b, c, d] = box(K, t, T ? T.w : K.w, T ? T.h : K.h);
    for (const [u, v] of [[a, b], [c, b], [c, d], [a, d]]) { const x = m[0] * u + m[2] * v + m[4], y = m[1] * u + m[3] * v + m[5]; xs.push(x), ys.push(y); }
  }
  if (!xs.length) return null;
  return [Math.max(0, Math.min(...xs) - pad), Math.max(0, Math.min(...ys) - pad), Math.min(doc.w, Math.max(...xs) + pad), Math.min(doc.h, Math.max(...ys) + pad)].map(Math.round);
}
// Grow from centre on or off without a jump: the layer moves so its box stays where it was (needs its fonts loaded).
export function setGrowCenter(doc, L, on) {
  const c = (b) => b && [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2], b0 = c(boundsOf(doc, L.id, [0], 0));
  on ? (L.growCenter = true) : delete L.growCenter;
  const b1 = c(boundsOf(doc, L.id, [0], 0));
  if (b0 && b1) for (const [i, p] of [[0, "x"], [1, "y"]]) { const d = b0[i] - b1[i]; if (Math.abs(d) < 0.01) continue; L[p] += d; if (L.keys?.[p]) L.keys[p] = L.keys[p].map((k) => ({ ...k, value: k.value + d })); }
}
const DEF = { trimStart: 0, trimEnd: 1 }; // optional properties: their value when a layer doesn't have them
export const at = (L, p, t) => (L.keys[p]?.length ? sample(L.keys[p], held(L, t)) : L[p] ?? DEF[p]);

// Where a layer is: its own move/turn/scale, inside its parent's (children follow the parent: eyes with the head), seen through the camera. [a b c d e f] like SVG matrix().
// It turns and scales about its pivot (px, py in its own coordinates, like CSS transform-origin: a shoulder, a hip), and sx/sy squash and stretch along its own axes.
// 2.5D: z moves it toward the viewer, rx/ry tilt it (CSS's translateZ, rotateX, rotateY), and a camera layer pans (x/y: where it looks), dollies (z), orbits (rx/ry), rolls and zooms.
// The 3D place is flattened to a 2D affine at the layer's centre with CSS-style perspective: exact there, without keystone across a tilted layer, so canvas, SVG and the agent's pictures all still work.
const mul3 = (m, n) => { const r = []; for (let c = 0; c < 4; c++) for (let i = 0; i < 3; i++) r.push(m[i] * n[c * 3] + m[3 + i] * n[c * 3 + 1] + m[6 + i] * n[c * 3 + 2] + (c === 3 ? m[9 + i] : 0)); return r; };
const T3 = (x, y, z) => [1, 0, 0, 0, 1, 0, 0, 0, 1, x, y, z], S3 = (u, v) => [u, 0, 0, 0, v, 0, 0, 0, 1, 0, 0, 0], rad = (d) => (d * Math.PI) / 180;
const R3 = (ax, d) => { const c = Math.cos(rad(d)), s = Math.sin(rad(d)); return ax === "z" ? [c, s, 0, -s, c, 0, 0, 0, 1, 0, 0, 0] : ax === "x" ? [1, 0, 0, 0, c, s, 0, -s, c, 0, 0, 0] : [c, 0, -s, 0, 1, 0, s, 0, c, 0, 0, 0]; };
const chain = (...ms) => ms.reduce(mul3);
function world(doc, L, t, depth = 0) {
  // T(x + px, y + py, z) · Rz(rotation) · S(sx, sy) · Rx(rx) · Ry(ry) · T(-px, -py), multiplied out (it runs for every layer, every frame)
  const s = at(L, "scale", t), u = s * (at(L, "sx", t) ?? 1), v = s * (at(L, "sy", t) ?? 1), px = L.px ?? 0, py = L.py ?? 0, own = [];
  const a = rad(at(L, "rotation", t)), cz = Math.cos(a), sz = Math.sin(a), b = rad(at(L, "rx", t) ?? 0), cx = Math.cos(b), sx = Math.sin(b), c = rad(at(L, "ry", t) ?? 0), cy = Math.cos(c), sy = Math.sin(c);
  const k = [cy, sx * sy, -cx * sy, 0, cx, sx, sy, -sx * cy, cx * cy]; // Rx · Ry, by columns
  for (let j = 0; j < 9; j += 3) { const A = k[j] * u, B = k[j + 1] * v; own.push(cz * A - sz * B, sz * A + cz * B, k[j + 2]); }
  own.push(at(L, "x", t) + px - own[0] * px - own[3] * py, at(L, "y", t) + py - own[1] * px - own[4] * py, (at(L, "z", t) ?? 0) - own[2] * px - own[5] * py);
  const P = L.parent && depth < 20 && byId(doc, L.parent);
  return P ? mul3(world(doc, P, t, depth + 1), own) : own;
}
// How see-through it is: its own opacity times its parents' (fading a card fades its label, as in CSS and Figma).
export function alpha(doc, L, t) { let a = 1; for (let p = L, n = 0; p && n < 20; p = p.parent && byId(doc, p.parent), n++) a *= clamp(at(p, "opacity", t), 0, 1); return a; }
// The page's camera is the one attached to nothing; a camera attached to a layer (a clipping card, a component's main) is that layer's own:
// it moves only what else is attached there, looking at its point with the layer's centre as the middle of its shot (a shot inside a card)
const camera = (doc) => cams(doc).find((L) => !L.hidden && !L.parent);
// A layer by id without scanning the list (it runs for every layer's every ancestor, every frame): an index per layers array, rebuilt when it no longer matches
const IDX = new WeakMap();
const byId = (doc, id) => { let m = IDX.get(doc.layers), i = m?.get(id); if (i === undefined || doc.layers[i]?.id !== id) IDX.set(doc.layers, (m = new Map(doc.layers.map((L, j) => [L.id, j])))), (i = m.get(id)); return i === undefined ? undefined : doc.layers[i]; };
const parentOf = (doc, L) => L.parent && byId(doc, L.parent);
const CAMS = new WeakMap(), cams = (doc) => { let c = CAMS.get(doc.layers); if (!c || c.n !== doc.layers.length) CAMS.set(doc.layers, (c = { n: doc.layers.length, list: doc.layers.filter((L) => L.type === "camera") })); return c.list; };
function view(doc, L, t) { // the layer in the camera's view: the camera orbits about the point it looks at, which lands mid-canvas
  const C = !doc.flat && camera(doc); // flat: the whole page of a scrolling frame, as laid out (no page camera)
  let m = world(doc, L, t);
  if (L.type !== "camera") for (let A = parentOf(doc, L), n = 0; A && n < 20; A = parentOf(doc, A), n++) {
    const K = cams(doc).find((k) => !k.hidden && k.parent === A.id);
    if (!K) continue;
    const a = world(doc, A, t), k = world(doc, K, t), s = at(K, "scale", t);
    m = chain(T3(a[9], a[10], a[11]), S3(s, s), R3("z", -at(K, "rotation", t)), T3(-k[9], -k[10], -k[11]), m);
  }
  let top = L; for (let n = 0, P; n < 20 && (P = top.parent && byId(doc, top.parent)); n++) top = P;
  // fixed: it ignores the camera (a caption or wordmark over a moving scene)
  return !C || top.fixed ? m : chain(T3(doc.w / 2, doc.h / 2, at(C, "z", t) ?? 0), S3(at(C, "scale", t), at(C, "scale", t)), R3("z", -at(C, "rotation", t)), R3("x", -(at(C, "rx", t) ?? 0)), R3("y", -(at(C, "ry", t) ?? 0)), T3(-at(C, "x", t), -at(C, "y", t), 0), m);
}
export const perspective = (doc) => Math.round(1.5 * Math.max(doc.w, doc.h)); // the camera's distance (CSS perspective), px
export function matrix(doc, L, t) {
  const m = view(doc, L, t), D = perspective(doc), cx = doc.w / 2, cy = doc.h / 2, [X, Y, Z] = m.slice(9), q = Math.max(D - Z, 1), s = D / q;
  const jx = ((X - cx) * s) / q, jy = ((Y - cy) * s) / q; // how its screen spot slides as it comes nearer
  return [s * m[0] + jx * m[2], s * m[1] + jy * m[2], s * m[3] + jx * m[5], s * m[4] + jy * m[5], cx + (X - cx) * s, cy + (Y - cy) * s];
}
// True perspective (keystone) for a turned shape: its outline, moved in its own coordinates so that drawn with matrix() each point lands where perspective puts it.
// Rects, ellipses and paths get it; text and images keep the flat approximation. Without depth turning it (no tilt), matrix() is already exact: the outline is null.
const SHAPES = new Map();
export function outline(doc, L, t) {
  const w = view(doc, L, t);
  if (!["rect", "ellipse", "path"].includes(L.type) || Math.abs(w[2]) + Math.abs(w[5]) < 1e-6) return null;
  const D = perspective(doc), cx = doc.w / 2, cy = doc.h / 2, m = matrix(doc, L, t), inv = invert(m), f = (u, v) => {
    const X = w[0] * u + w[3] * v + w[9], Y = w[1] * u + w[4] * v + w[10], s = D / Math.max(D - (w[2] * u + w[5] * v + w[11]), 1);
    return apply(inv, cx + (X - cx) * s, cy + (Y - cy) * s);
  };
  const [x0, y0, x1, y1] = box(L, t), px = Math.sqrt(Math.abs(m[0] * m[3] - m[1] * m[2])); // skip it where nobody could see it (an eye on a turned head): it costs
  if ([[x0, y0], [x1, y0], [x1, y1], [x0, y1]].every(([u, v]) => { const [a, b] = f(u, v); return Math.hypot(a - u, b - v) * px < 0.75; })) return null;
  const d = L.type === "path" ? at(L, "d", t) : `${L.type} ${L.w} ${L.h} ${L.radii ?? L.radius}`;
  if (!SHAPES.has(d)) SHAPES.size > 500 && SHAPES.clear(), SHAPES.set(d, toCmds(L.type === "path" ? d : shapeD(L))); // parsed once, not every frame
  return fromCmds(SHAPES.get(d).map((c) => { const o = [c[0]]; for (let k = 1; k < c.length; k += 2) o.push(...f(c[k], c[k + 1])); return o; }));
}
// What to draw, back to front: by the depth of each layer's top ancestor (so a character keeps its own stacking), then the list order; nothing behind the camera.
export function order(doc, t) {
  if (!doc.layers.some((L) => L.type === "camera" || L.z || L.rx || L.ry || L.keys.z || L.keys.rx || L.keys.ry)) return doc.layers.filter((L) => !L.hidden && L.type !== "instance" && L.type !== "group"); // flat: the list order (groups and instances draw through their parts)
  const D = perspective(doc), zs = new Map(), z = (L) => zs.get(L) ?? zs.set(L, view(doc, L, t)[11]).get(L), top = (L) => { let R = L; for (let n = 0, P; n < 20 && (P = R.parent && byId(doc, R.parent)); n++) R = P; return R; };
  return doc.layers.map((L, i) => ({ L, i })).filter(({ L }) => !L.hidden && !["camera", "instance", "group"].includes(L.type) && z(L) < D - 1).map((o) => ({ ...o, z: z(top(o.L)) })).sort((a, b) => a.z - b.z || a.i - b.i).map((o) => o.L);
}
// The layer's box in its own coordinates [x0, y0, x1, y1]; a path's from its points (near enough for handles and gradients).
export function box(L, t, w = L.w, h = L.h) {
  if (L.type !== "path") return [-w / 2, -h / 2, w / 2, h / 2];
  let d = at(L, "d", t);
  // every frame asks again, and most paths never change shape: read each one once
  const key = d, got = boxes.get(key);
  if (got) return [...got];
  // relative, H/V and arc commands aren't x,y pairs: read those as absolute points
  if (/[a-y]|[HVA]/.test(d.replace(/e[-+]?\d/g, ""))) d = fromCmds(toCmds(d));
  const n = (d.match(NUM) ?? []).map(Number), xs = n.filter((_, i) => i % 2 === 0), ys = n.filter((_, i) => i % 2);
  const b = xs.length && ys.length ? [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)] : [-1, -1, 1, 1];
  if (boxes.size > 2000) boxes.clear();
  boxes.set(key, b);
  return [...b];
}
const boxes = new Map();
// Gradient geometry in the box's 0-1 units (SVG objectBoundingBox): linear from fill to fill2 along angle (90 = top to bottom); radial from a highlight at gx/gy.
export function grad(L) {
  if (L.fillType === "linear") { const a = (L.angle * Math.PI) / 180, x = Math.cos(a) / 2, y = Math.sin(a) / 2; return { x1: 0.5 - x, y1: 0.5 - y, x2: 0.5 + x, y2: 0.5 + y }; }
  return { cx: 0.5 + L.gx, cy: 0.5 + L.gy, r: 0.5 + Math.hypot(L.gx, L.gy) };
}

// ---- text animation: a text layer reveals (in) or leaves (out) by letter, word or line, still one editable layer ----
// Each entry: dir in|out, by letter|word|line, order ltr|rtl|center|random, at (start, s), dur (the whole stagger, s), overlap (0-1: each group's share of dur;
// 0 = each pops on at its turn, a typewriter), ease, and any mix of move (up/down/left/right, distance px), fade, scale (its size at the far end), rotate (deg), blur (px).
export const TEXT_BY = ["letter", "word", "line"], TEXT_ORDER = ["ltr", "rtl", "center", "random"], TEXT_MOVE = ["", "up", "down", "left", "right"];
export const textAnimDefault = (dir = "in") => ({ dir, by: "word", order: "ltr", at: 0, dur: 0.8, overlap: 0.5, ease: dir === "in" ? "ease-out" : "ease-in", move: "up", distance: 24, fade: true, scale: 1, rotate: 0, blur: 0 });
export function cleanTextAnim(list) {
  const num = (v, def, a, b) => clamp(Number.isFinite(v) ? v : def, a, b);
  return (Array.isArray(list) ? list : []).slice(0, 2).map((a) => { const D = textAnimDefault(a?.dir === "out" ? "out" : "in"); return { dir: D.dir, by: TEXT_BY.includes(a.by) ? a.by : D.by, order: TEXT_ORDER.includes(a.order) ? a.order : D.order,
    at: num(a.at, 0, 0, 60), dur: num(a.dur, D.dur, 0, 20), overlap: num(a.overlap, D.overlap, 0, 1), ease: easeOf(a.ease) ? a.ease : D.ease, move: TEXT_MOVE.includes(a.move) ? a.move : D.move,
    distance: num(a.distance, D.distance, 0, 2000), fade: a.fade !== false, scale: num(a.scale, 1, 0, 10), rotate: num(a.rotate, 0, -720, 720), blur: num(a.blur, 0, 0, 50) }; });
}
const UNITS = new WeakMap(), RANK = { letter: 0, word: 1, line: 2 };
const keyOf = (by, g, j) => (by === "letter" ? j : by === "word" ? `${g.line}:${g.word}` : g.line);
function textGroups(T, A, seed) { // the units drawn (the finest grouping any entry uses) and, per entry, each unit's group centre and its turn (0-1)
  let m = UNITS.get(T.glyphs); if (!m) UNITS.set(T.glyphs, (m = new Map()));
  const k = JSON.stringify([seed, A.map((a) => [a.by, a.order])]);
  if (m.has(k)) return m.get(k);
  const fine = A.reduce((b, a) => (RANK[a.by] < RANK[b] ? a.by : b), "line"), units = [];
  T.glyphs.forEach((g, j) => { const u = keyOf(fine, g, j); if (units.at(-1)?.key === u) units.at(-1).g.push(g); else units.push({ key: u, g: [g] }); });
  const per = A.map((a) => {
    const groups = new Map();
    T.glyphs.forEach((g, j) => { const q = keyOf(a.by, g, j), G = groups.get(q) ?? groups.set(q, { x0: Infinity, x1: -Infinity, y0: g.y0, y1: g.y1 }).get(q); G.x0 = Math.min(G.x0, g.x0), G.x1 = Math.max(G.x1, g.x1); });
    const list = [...groups.values()], N = list.length, idx = list.map((_, i) => i);
    if (a.order === "random") { let h = 2166136261; for (const c of String(seed)) h = Math.imul(h ^ c.charCodeAt(0), 16777619); for (let i = N - 1; i > 0; i--) { h = Math.imul(h ^ (h >>> 15), 2246822507) >>> 0; const r = h % (i + 1); [idx[i], idx[r]] = [idx[r], idx[i]]; } }
    const pos = (i) => (N < 2 ? 0 : a.order === "rtl" ? 1 - i / (N - 1) : a.order === "center" ? Math.abs(i - (N - 1) / 2) / ((N - 1) / 2) : a.order === "random" ? idx.indexOf(i) / (N - 1) : i / (N - 1));
    const keys = [...groups.keys()];
    return units.map((u) => { const i = keys.indexOf(keyOf(a.by, u.g[0], T.glyphs.indexOf(u.g[0]))), G = list[i]; return { cx: (G.x0 + G.x1) / 2, cy: (G.y0 + G.y1) / 2, pos: pos(i) }; });
  });
  const out = { units: units.map((u) => u.g.map((g) => g.d).join("")), per };
  m.size > 50 && m.clear(), m.set(k, out);
  return out;
}
const mul2 = (a, b) => [a[0] * b[0] + a[2] * b[1], a[1] * b[0] + a[3] * b[1], a[0] * b[2] + a[2] * b[3], a[1] * b[2] + a[3] * b[3], a[0] * b[4] + a[2] * b[5] + a[4], a[1] * b[4] + a[3] * b[5] + a[5]];
const DIRS = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0], "": [0, 0] };
// The text's parts at t, in the layer's own coordinates: [{ d, m (a 2D matrix), o (opacity), blur }], and rest: true when every part is in place (draw it whole).
export function textParts(doc, L, t) {
  const A = L.textAnim;
  t = held(L, t);
  if (L.type !== "text" || !A?.length) return null;
  const T = layoutText(doc, L);
  if (!T.glyphs?.length) return null;
  const { units, per } = textGroups(T, A, L.id);
  let rest = true;
  const parts = units.map((d, u) => {
    let m = [1, 0, 0, 1, 0, 0], o = 1, blur = 0;
    A.forEach((a, j) => {
      const G = per[j][u], g = a.dur * a.overlap, s = a.at + (a.dur - g) * G.pos, p = g > 0 ? clamp((t - s) / g, 0, 1) : t >= s ? 1 : 0, e = (easeOf(a.ease) ?? EASES.ease)(p), k = a.dir === "in" ? 1 - e : e;
      if (Math.abs(k) < 1e-6) return;
      rest = false;
      const [vx, vy] = DIRS[a.move], sgn = a.dir === "in" ? -1 : 1, sc = 1 + (a.scale - 1) * k, r = (a.rotate * k * Math.PI) / 180, c = Math.cos(r) * sc, sn = Math.sin(r) * sc;
      m = mul2([c, sn, -sn, c, G.cx + sgn * vx * a.distance * k - c * G.cx + sn * G.cy, G.cy + sgn * vy * a.distance * k - sn * G.cx - c * G.cy], m);
      if (a.fade) o *= clamp(1 - k, 0, 1);
      blur = Math.hypot(blur, Math.max(0, a.blur * k));
    });
    return { d, m: m.map((v) => +v.toFixed(4)), o: +o.toFixed(4), blur: +blur.toFixed(3) };
  });
  return { parts, rest };
}

// ---- trim: a stroke that shows only part of its outline, from trimStart to trimEnd (0-1 along its whole length, subpath after subpath), so a line can draw itself ----
const TRIMS = new Map(), N_LUT = 32;
const cub = (q, t) => [0, 1].map((a) => (1 - t) ** 3 * q[0][a] + 3 * (1 - t) ** 2 * t * q[1][a] + 3 * (1 - t) * t * t * q[2][a] + t ** 3 * q[3][a]);
const lerp2 = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
const splitC = (q, t) => { const a = lerp2(q[0], q[1], t), b = lerp2(q[1], q[2], t), c = lerp2(q[2], q[3], t), d = lerp2(a, b, t), e = lerp2(b, c, t), f = lerp2(d, e, t); return [[q[0], a, d, f], [f, e, c, q[3]]]; };
function measure(d) {
  const segs = [];
  let cur = [0, 0], start = [0, 0], sub = -1, total = 0;
  for (const c of toCmds(d)) {
    if (c[0] === "M") { cur = start = [c[1], c[2]], sub++; continue; }
    const q = c[0] === "C" ? [cur, [c[1], c[2]], [c[3], c[4]], [c[5], c[6]]] : null, end = c[0] === "Z" ? start : c[0] === "L" ? [c[1], c[2]] : [c[5], c[6]];
    let len, lut;
    if (q) { lut = [0]; let p = q[0]; for (let i = 1; i <= N_LUT; i++) { const n = cub(q, i / N_LUT); lut.push(lut[i - 1] + Math.hypot(n[0] - p[0], n[1] - p[1])), (p = n); } len = lut[N_LUT]; }
    else len = Math.hypot(end[0] - cur[0], end[1] - cur[1]);
    if (len > 1e-9) segs.push({ a: cur, b: end, q, lut, len, at: total, sub: Math.max(sub, 0) }), (total += len);
    cur = end;
  }
  return { segs, total };
}
const tOf = (S, l) => { if (!S.q) return l / S.len; const u = S.lut; let i = 1; while (i < N_LUT && u[i] < l) i++; return (i - 1 + (l - u[i - 1]) / (u[i] - u[i - 1] || 1)) / N_LUT; };
export function trimD(d, s, e) {
  if (s <= 0 && e >= 1) return d;
  let P = TRIMS.get(d);
  if (!P) TRIMS.size > 300 && TRIMS.clear(), TRIMS.set(d, (P = measure(d)));
  const lo = s * P.total, hi = e * P.total, f = (p) => `${+p[0].toFixed(2)} ${+p[1].toFixed(2)}`;
  let out = "", last = null;
  for (const S of P.segs) {
    if (S.at + S.len <= lo || S.at >= hi) continue;
    const t0 = tOf(S, Math.max(0, lo - S.at)), t1 = tOf(S, Math.min(S.len, hi - S.at));
    if (t1 <= t0) continue;
    const from = S.q ? cub(S.q, t0) : lerp2(S.a, S.b, t0);
    if (!(last === S.sub && t0 === 0)) out += `M ${f(from)} `;
    if (!S.q) out += `L ${f(lerp2(S.a, S.b, t1))} `;
    else { const r = t0 > 0 ? splitC(S.q, t0)[1] : S.q, c = t1 < 1 ? splitC(r, (t1 - t0) / (1 - t0))[0] : r; out += `C ${f(c[1])} ${f(c[2])} ${f(c[3])} `; }
    last = t1 >= 1 ? S.sub : null;
  }
  return out.trim();
}
// Whether a layer's stroke is (or will be) trimmed, and the stroke's path at t: its outline cut to trimStart..trimEnd
export const trims = (L) => ["rect", "ellipse", "path"].includes(L.type) && L.strokeWidth > 0 && !!(L.keys.trimStart?.length || L.keys.trimEnd?.length || at(L, "trimStart", 0) > 0 || at(L, "trimEnd", 0) < 1);
export const strokeD = (doc, L, t) => { const s = clamp(at(L, "trimStart", t), 0, 1), e = clamp(at(L, "trimEnd", t), 0, 1); return (e > s && trimD(shapeAt(doc, L, t), s, e)) || "M 0 0"; }; // nothing showing: a bare move (an empty d would stop an animated export's whole <animate>)

// A frame as SVG (the MCP renders it to PNG for the agent). Text is set in Inter Bold, the font the server bundles.
const esc = (x) => String(x).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
// The shapes with Clip content above a layer: what crops it (outermost last)
export function clippers(doc, L) { const out = []; for (let A = parentOf(doc, L), n = 0; A && n < 20; A = parentOf(doc, A), n++) if (A.clip) out.push(A); return out; }
// One layer as SVG at time t (i: its index, for the ids of its gradient, blur and clips; sid: an id for its shape, to animate it)
function layerSvg(doc, L, t, i, sid) {
  const cl = clippers(doc, L).filter((A) => sid || !covers(doc, A, t)).map((A, j) => `<clipPath id="k${i}_${j}"><path id="k${i}_${j}p" transform="matrix(${matrix(doc, A, t).join(" ")})" d="${clipD(doc, A, t)}"/></clipPath>`);
  let out = cl.length ? `<defs>${cl.join("")}</defs>` + cl.map((_, j) => `<g clip-path="url(#k${i}_${j})">`).join("") : "";
  const f = at(L, "fill", t), sw = L.strokeWidth > 0 ? ` stroke="${at(L, "stroke", t)}" stroke-width="${L.strokeWidth}" stroke-linejoin="round" stroke-linecap="round"` : "";
  let defs = "", paint = L.fillType === "none" ? "none" : f;
  if (L.type !== "text" && (L.fillType === "linear" || L.fillType === "radial")) {
    const G = grad(L), stops = `<stop offset="0" stop-color="${f}"/><stop offset="1" stop-color="${L.fill2}"/>`;
    defs += L.fillType === "linear" ? `<linearGradient id="p${i}" x1="${G.x1}" y1="${G.y1}" x2="${G.x2}" y2="${G.y2}">${stops}</linearGradient>` : `<radialGradient id="p${i}" cx="${G.cx}" cy="${G.cy}" r="${G.r}">${stops}</radialGradient>`;
    paint = `url(#p${i})`;
  }
  if (L.blur > 0) defs += `<filter id="b${i}" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="${L.blur}"/></filter>`;
  const tr = trims(L), fa = `fill="${paint}"${tr ? "" : sw}`, o = outline(doc, L, t), id = sid ? ` id="${sid}"` : "", TP = L.type === "text" && textParts(doc, L, t);
  // a trimmed stroke: the fill as before, the stroke drawn separately along part of the outline
  const trim = tr ? `<path${sid ? ` id="${sid}t"` : ""} d="${strokeD(doc, L, t)}" fill="none"${sw}/>` : "";
  // animated text: each letter, word or line in its own group (moved, faded, blurred); whole when everything is in place
  const textSvg = () => TP && (sid || !TP.rest) ? TP.parts.map((P, k) => `<g${sid ? ` id="${sid}u${k}"` : ""} transform="matrix(${P.m.join(" ")})" opacity="${P.o}"${L.textAnim.some((a) => a.blur > 0) ? ` filter="url(#tb${i}_${k})"><defs><filter id="tb${i}_${k}" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur id="tb${i}_${k}s" stdDeviation="${P.blur}"/></filter></defs>` : ">"}<path d="${P.d}" fill="${L.fillType === "none" ? "none" : f}"${sw}/></g>`).join("")
    : `<path d="${layoutText(doc, L).d}" fill="${L.fillType === "none" ? "none" : f}"${sw}/>`;
  out += `<g${sid ? ` id="g${i}"` : ""} transform="matrix(${matrix(doc, L, t).join(" ")})" opacity="${alpha(doc, L, t)}"${L.blur > 0 ? ` filter="url(#b${i})"` : ""}>${defs ? `<defs>${defs}</defs>` : ""}` + (o || (sid && ["rect", "ellipse"].includes(L.type)) || L.radii ? `<path${id} d="${o ?? shapeD(L)}" ${fa}/>` : L.type === "rect" ? `<rect x="${-L.w / 2}" y="${-L.h / 2}" width="${L.w}" height="${L.h}" rx="${Math.min(L.radius, L.w / 2, L.h / 2)}" ${fa}/>`
    : L.type === "ellipse" ? `<ellipse rx="${L.w / 2}" ry="${L.h / 2}" ${fa}/>`
    : L.type === "path" ? `<path${id} d="${esc(at(L, "d", t))}" ${fa}/>`
    : L.type === "text" ? textSvg() // outlines from fonts.js: the editor draws the same
    : L.src ? `<image href="${L.src}" x="${-L.w / 2}" y="${-L.h / 2}" width="${L.w}" height="${L.h}" preserveAspectRatio="none"/>` : "") + trim + "</g>" + "</g>".repeat(cl.length);
  return out;
}
// Whether a clipping shape holds the whole frame (the camera went in through a door or a screen): it crops nothing then, and a clip per layer is slow to draw.
// The frame's middle is inside the shape's outline and no edge of it comes within 4 px of the frame.
function covers(doc, A, t) {
  const m = matrix(doc, A, t), W = doc.w + 4, H = doc.h + 4, cmds = toCmds(clipD(doc, A, t));
  let inside = false, p = null, s = null;
  const to = (x, y) => {
    const q = apply(m, x, y), [ax, ay] = p, dx = q[0] - ax, dy = q[1] - ay;
    if (ay > doc.h / 2 !== q[1] > doc.h / 2 && ax + ((doc.h / 2 - ay) / dy) * dx > doc.w / 2) inside = !inside;
    // the part of the edge within the frame, if any
    let a = 0, b = 1;
    for (const [d, lo, hi] of [[dx, -4 - ax, W - ax], [dy, -4 - ay, H - ay]]) if (d) (a = Math.max(a, Math.min(lo / d, hi / d))), (b = Math.min(b, Math.max(lo / d, hi / d))); else if (lo > 0 || hi < 0) b = -1;
    p = q;
    return a <= b;
  };
  let x = 0, y = 0;
  for (const c of cmds) {
    if (c[0] === "M") { if (s && to(...s)) return false; (s = [c[1], c[2]]), (p = apply(m, ...s)); }
    else if (c[0] === "Z") { if (to(...s)) return false; }
    else if (c[0] === "L") { if (to(c[1], c[2])) return false; }
    else for (let k = 1; k <= 24; k++) { const u = k / 24, v = 1 - u; if (to(v * v * v * x + 3 * v * v * u * c[1] + 3 * v * u * u * c[3] + u * u * u * c[5], v * v * v * y + 3 * v * v * u * c[2] + 3 * v * u * u * c[4] + u * u * u * c[6])) return false; }
    [x, y] = c[0] === "Z" ? s : c.slice(-2);
  }
  return !(s && to(...s)) && inside;
}
const clipD = (doc, A, t) => outline(doc, A, t) ?? (A.type === "path" ? at(A, "d", t) : shapeD(A));
const shapeAt = (doc, L, t) => outline(doc, L, t) ?? (L.type === "path" ? at(L, "d", t) : ["rect", "ellipse"].includes(L.type) ? shapeD(L) : null);
// A lens (lens: ×N on a shape) shows everything drawn before it, enlarged N times about its centre and cropped to its shape: that is the group u<i>, used again.
const lensT = (doc, L, t) => { const m = matrix(doc, L, t), N = L.lens; return `matrix(${N},0,0,${N},${+(m[4] * (1 - N)).toFixed(3)},${+(m[5] * (1 - N)).toFixed(3)})`; };
const lensSvg = (doc, L, t, i, under) => `<g id="u${i}">${under}</g><defs><clipPath id="lc${i}"><path id="lc${i}p" transform="matrix(${matrix(doc, L, t).join(" ")})" d="${clipD(doc, L, t)}"/></clipPath></defs><g clip-path="url(#lc${i})"><use id="lu${i}" href="#u${i}" transform="${lensT(doc, L, t)}"/></g>`;
// A frame as SVG (the MCP renders it to PNG for the agent; exports use it too). Text is outlines, so no fonts are needed to view it.
export function frameSvg(doc, t, bg = true) {
  doc = expand(doc);
  let out = bg ? `<rect width="${doc.w}" height="${doc.h}" fill="${doc.bg}"/>` : "";
  // wholly see-through layers add nothing to the picture (a lens still shows what is under it)
  order(doc, t).forEach((L, i) => (alpha(doc, L, t) <= 0 && !(L.lens > 1)) || offFrame(doc, L, t) || (out = (L.lens > 1 ? lensSvg(doc, L, t, i, out) : out) + layerSvg(doc, L, t, i)));
  return out;
}
// Wholly outside the frame (a scrolling page's sections below the screen): nothing to draw, and left out. It saves work, and resvg can trap
// ("unreachable") on a page with a lot drawn far off its canvas. A lens parked out there would draw the whole scene again for nothing.
export function offFrame(doc, L, t) {
  const [x0, y0, x1, y1] = L.type === "text" ? ((T) => [-T.w / 2, -T.h / 2, T.w / 2, T.h / 2])(layoutText(doc, L)) : box(L, t), m = matrix(doc, L, t), pad = (L.blur > 0 ? L.blur * 3 : 0) + (L.strokeWidth || 0) + 2 + Math.max(0, ...(L.textAnim ?? []).map((a) => a.distance + a.blur * 3));
  const P = [[x0, y0], [x1, y0], [x1, y1], [x0, y1]].map(([u, v]) => apply(m, u, v)), xs = P.map((q) => q[0]), ys = P.map((q) => q[1]);
  return Math.max(...xs) < -pad || Math.min(...xs) > doc.w + pad || Math.max(...ys) < -pad || Math.min(...ys) > doc.h + pad;
}
// Ids made unique to one embed, or to one frame of a filmstrip (two animations on a page don't share a gradient or a clip)
export const prefixIds = (svg, P) => svg.replace(/ id="/g, ` id="${P}-`).replace(/url\(#/g, `url(#${P}-`).replace(/href="#/g, `href="#${P}-`);
const wrap = (doc, body, extra = "") => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${doc.w} ${doc.h}" width="${doc.w}" height="${doc.h}"${extra}>${body}</svg>`;
export const staticSvg = (doc, t = 0, { transparent = false, id = "os" } = {}) => wrap(doc, prefixIds(frameSvg(doc, t, !transparent), id));

// The animation as one self-contained SVG that plays exactly what the editor draws: every visible layer sampled at fps (nested layers, cameras, 3D, clips,
// path morphs and easing all baked in), transforms, opacity, colours and changing shapes as CSS @keyframes. Ids carry a prefix.
// Without motion (prefers-reduced-motion, or SMIL/CSS off) it shows its first frame. Returns { svg, bytes, layers, fps }.
export function animatedSvg(doc0, { fps = 30, transparent = false, id = "os" } = {}) {
  const doc = expand(doc0), dur = doc.duration, n = Math.max(1, Math.round(dur * fps)), ts = [...Array(n + 1).keys()].map((k) => Math.min(dur, k / fps));
  const seen = new Map(), drawn = ts.map((t) => new Set(order(doc, t))); // every layer drawn at any sample, in the order first drawn
  for (const o of drawn) for (const L of o) if (!seen.has(L.id)) seen.set(L.id, L);
  const list = [...seen.values()], pct = (t) => `${+((100 * t) / dur).toFixed(3)}%`, r = (v) => +(+v).toFixed(3);
  // a held layer (on twos) is also sampled just before each frame: it jumps there, while its parents and the camera still glide
  const eps = Math.max(5e-4, dur * 3e-5), dense = ts.flatMap((t, k) => (k ? [t - eps, t] : [t]));
  let css = "", body = transparent ? "" : `<rect width="${doc.w}" height="${doc.h}" fill="${doc.bg}"/>`, smil = "";
  const run = doc.loop ? "infinite" : "1 forwards", rep = doc.loop ? "indefinite" : "1";
  // keep a frame only where a value starts or stops changing
  const keep = (vals) => vals.map((v, k) => k === 0 || k === vals.length - 1 || v !== vals[k - 1] || v !== vals[k + 1]);
  // A changing shape runs on the same clock as the transforms (CSS): Safari pauses the CSS and SMIL clocks of an off-screen image apart, so a drawn line came loose from its pencil.
  // SMIL says the same for browsers without CSS d (the CSS wins where both run). also: the element's other animation
  const animD = (target, ds, also, T = ts) => {
    if (ds.every((d) => d === ds[0])) return;
    const shape = (d) => String(d).replace(/[-+]?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?/gi, "#"), same = ds.every((d) => shape(d) === shape(ds[0])), k = keep(ds);
    const idx = ds.map((_, j) => j).filter((j) => k[j]);
    css += `@keyframes ${id}-d-${target}{${idx.map((j) => `${pct(T[j])}{d:path("${esc(ds[j])}")}`).join("")}}#${id}-${target}{animation:${also ? `${also},` : ""}${id}-d-${target} ${dur}s linear ${run}}`;
    smil += `<animate href="#${target}" attributeName="d" dur="${dur}s" repeatCount="${rep}" fill="freeze" calcMode="${same ? "linear" : "discrete"}" keyTimes="${idx.map((j) => r(T[j] / dur)).join(";")}" values="${idx.map((j) => esc(ds[j])).join(";")}"/>`;
  };
  list.forEach((L, i) => {
    const on0 = drawn.map((o) => o.has(L)), cl = clippers(doc, L);
    if (L.lens > 1) {
      body = lensSvg(doc, L, 0, i, body);
      const LT = ts.map((t) => lensT(doc, L, t)), LM = ts.map((t) => `matrix(${matrix(doc, L, t).map(r).join(",")})`);
      if (LT.some((v) => v !== LT[0])) { const k = keep(LT); css += `@keyframes ${id}-l${i}{${LT.map((v, q) => k[q] ? `${pct(ts[q])}{transform:${v}}` : "").join("")}}#${id}-lu${i}{transform-origin:0 0;animation:${id}-l${i} ${dur}s linear ${run}}`; }
      if (LM.some((v) => v !== LM[0])) { const k = keep(LM); css += `@keyframes ${id}-lc${i}{${LM.map((v, q) => k[q] ? `${pct(ts[q])}{transform:${v}}` : "").join("")}}#${id}-lc${i}p{transform-origin:0 0;animation:${id}-lc${i} ${dur}s linear ${run}}`; }
      animD(`lc${i}p`, ts.map((t) => clipD(doc, L, t)), LM.some((v) => v !== LM[0]) && `${id}-lc${i} ${dur}s linear ${run}`);
    }
    body += layerSvg(doc, L, 0, i, `s${i}`);
    const T = L.hold > 1 ? dense : ts, on = L.hold > 1 ? dense.map((_, j) => drawn[j ? Math.ceil(j / 2) - (j % 2) : 0].has(L)) : on0;
    const M0 = T.map((t) => `matrix(${matrix(doc, L, t).map(r).join(",")})`), O = T.map((t, k) => (on[k] ? r(alpha(doc, L, t)) : 0)), F = T.map((t) => at(L, "fill", t)), SC = T.map((t) => at(L, "stroke", t));
    // while it can't be seen (this frame and both beside it) it holds still: nothing to write for those frames
    const unseen = (a) => { let h = a[0]; return a.map((v, j) => (O[j] || O[j - 1] || O[j + 1] ? (h = v) : h)); };
    const M = unseen(M0);
    const vary = [M, O, F, SC].map((a) => a.some((v) => v !== a[0]));
    if (vary.some(Boolean) || !on[0]) {
      const k = keep(T.map((_, j) => `${M[j]}|${O[j]}|${F[j]}|${SC[j]}`));
      css += `@keyframes ${id}-a${i}{${T.map((t, j) => k[j] ? `${pct(t)}{${vary[0] ? `transform:${M[j]};` : ""}${vary[1] || !on[0] ? `opacity:${O[j]};` : ""}${vary[2] ? `fill:${F[j]};` : ""}${vary[3] ? `stroke:${SC[j]};` : ""}}` : "").join("")}}`;
      css += `#${id}-g${i}{transform-origin:0 0;animation:${id}-a${i} ${dur}s linear ${run}}`;
      if (vary[2]) css += `#${id}-g${i} *{fill:inherit}`;
      if (vary[3]) css += `#${id}-g${i} *{stroke:inherit}`;
    }
    const S = shapeAt(doc, L, 0) !== null && T.map((t) => shapeAt(doc, L, t));
    if (S) animD(`s${i}`, unseen(S), undefined, T);
    if (trims(L)) animD(`s${i}t`, unseen(T.map((t) => strokeD(doc, L, t))), undefined, T);
    if (L.type === "text" && textParts(doc, L, 0)) {
      const P = T.map((t) => textParts(doc, L, t).parts);
      P[0].forEach((_, u) => {
        const TM = P.map((q) => `matrix(${q[u].m.join(",")})`), TO = P.map((q) => q[u].o), TB = P.map((q) => q[u].blur), k = keep(T.map((_, j) => `${TM[j]}|${TO[j]}`)), vm = TM.some((v) => v !== TM[0]), vo = TO.some((v) => v !== TO[0]);
        if (vm || vo) css += `@keyframes ${id}-t${i}_${u}{${T.map((t, j) => k[j] ? `${pct(t)}{${vm ? `transform:${TM[j]};` : ""}${vo ? `opacity:${TO[j]};` : ""}}` : "").join("")}}#${id}-s${i}u${u}{transform-origin:0 0;animation:${id}-t${i}_${u} ${dur}s linear ${run}}`;
        if (TB.some((v) => v !== TB[0])) { const kb = keep(TB), idx = TB.map((_, j) => j).filter((j) => kb[j]); smil += `<animate href="#tb${i}_${u}s" attributeName="stdDeviation" dur="${dur}s" repeatCount="${rep}" fill="freeze" keyTimes="${idx.map((j) => r(T[j] / dur)).join(";")}" values="${idx.map((j) => TB[j]).join(";")}"/>`; }
      });
    }
    cl.forEach((A, j) => {
      const CM = ts.map((t) => `matrix(${matrix(doc, A, t).map(r).join(",")})`);
      if (CM.some((v) => v !== CM[0])) { const k = keep(CM); css += `@keyframes ${id}-c${i}_${j}{${CM.map((v, q) => k[q] ? `${pct(ts[q])}{transform:${v}}` : "").join("")}}#${id}-k${i}_${j}p{transform-origin:0 0;animation:${id}-c${i}_${j} ${dur}s linear ${run}}`; }
      animD(`k${i}_${j}p`, ts.map((t) => clipD(doc, A, t)), CM.some((v) => v !== CM[0]) && `${id}-c${i}_${j} ${dur}s linear ${run}`);
    });
    if (!on[0]) body = body.replace(`<g id="g${i}" `, `<g id="g${i}" opacity="0" `);
  });
  css += `@media (prefers-reduced-motion:reduce){[id^="${id}-"]{animation:none!important}}`;
  // clipped to the frame explicitly: WebKit (Safari) can draw CSS-animated parts of an SVG image past its edges (a page scrolling under a pinned nav peeked out above it)
  const svg = wrap(doc, `<style>${css}</style><defs><clipPath id="${id}-frame"><rect width="${doc.w}" height="${doc.h}"/></clipPath></defs><g clip-path="url(#${id}-frame)">` + prefixIds(body + smil, id) + "</g>", ` role="img"`);
  return { svg, bytes: svg.length, layers: list.length, fps };
}

// The Supabase project behind sign-in and saved scenes (the publishable key is public by design; RLS guards the data).
export const SUPABASE_URL = "https://kpdkrkqgiejeoecjeloo.supabase.co", SUPABASE_KEY = "sb_publishable__JE7hah9M4NPYe2wKP0fsg_kO094QbW";
export const FONT_URL = `${SUPABASE_URL}/storage/v1/object/public/fonts/`; // a user's own fonts, uploaded in the editor

// ---- editing a path point by point, like Illustrator's direct selection (the editor's point tool and the agent's edit_path) ----
// Commands: absolute ["M", x, y], ["L", x, y], ["C", x1, y1, x2, y2, x, y], ["Z"]. H/V become L, S/Q/T/A become C.
export function toCmds(d) {
  const tk = String(d).match(/[a-z]|[-+]?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?/gi) ?? [], out = [], N = { M: 2, L: 2, H: 1, V: 1, C: 6, S: 4, Q: 4, T: 2, A: 7, Z: 0 };
  let i = 0, c = "", x = 0, y = 0, sx = 0, sy = 0, cx = 0, cy = 0, qx = 0, qy = 0, prev = "";
  while (i < tk.length) {
    if (/[a-z]/i.test(tk[i])) c = tk[i++];
    const C = c.toUpperCase(), r = c !== C, ox = r ? x : 0, oy = r ? y : 0, n = tk.slice(i, i + N[C]).map(Number);
    if (!(C in N) || n.length < N[C] || n.some(isNaN)) break;
    i += N[C];
    if (C === "Z") { out.push(["Z"]), (x = sx), (y = sy), (prev = c = ""); if (i < tk.length && !/^m$/i.test(tk[i])) out.push(["M", x, y]); continue; }
    if (C !== "M" && !out.length) out.push(["M", 0, 0]);
    const cubic = (x1, y1, x2, y2, ex, ey) => { out.push(["C", x1, y1, x2, y2, ex, ey]), (cx = x2), (cy = y2), (x = ex), (y = ey); };
    const quad = (qx1, qy1, ex, ey) => { cubic(x + (2 / 3) * (qx1 - x), y + (2 / 3) * (qy1 - y), ex + (2 / 3) * (qx1 - ex), ey + (2 / 3) * (qy1 - ey), ex, ey), (qx = qx1), (qy = qy1); };
    if (C === "M") out.push(["M", (x = ox + n[0]), (y = oy + n[1])]), (sx = x), (sy = y), (c = r ? "l" : "L");
    else if (C === "L") out.push(["L", (x = ox + n[0]), (y = oy + n[1])]);
    else if (C === "H") out.push(["L", (x = ox + n[0]), y]);
    else if (C === "V") out.push(["L", x, (y = oy + n[0])]);
    else if (C === "C") cubic(ox + n[0], oy + n[1], ox + n[2], oy + n[3], ox + n[4], oy + n[5]);
    else if (C === "S") { const sm = /[CS]/i.test(prev); cubic(sm ? 2 * x - cx : x, sm ? 2 * y - cy : y, ox + n[0], oy + n[1], ox + n[2], oy + n[3]); }
    else if (C === "Q") quad(ox + n[0], oy + n[1], ox + n[2], oy + n[3]);
    else if (C === "T") { const sm = /[QT]/i.test(prev); quad(sm ? 2 * x - qx : x, sm ? 2 * y - qy : y, ox + n[0], oy + n[1]); }
    else for (const s of arc(x, y, n[0], n[1], n[2], n[3], n[4], ox + n[5], oy + n[6])) s[0] === "L" ? out.push(["L", (x = s[1]), (y = s[2])]) : cubic(...s.slice(1));
    prev = C;
  }
  return out;
}
function arc(x1, y1, rx, ry, rot, fa, fs, x2, y2) { // SVG's endpoint arc as cubics, one per quarter turn or less
  rx = Math.abs(rx), ry = Math.abs(ry);
  if (!rx || !ry || (x1 === x2 && y1 === y2)) return [["L", x2, y2]];
  const f = (rot * Math.PI) / 180, co = Math.cos(f), si = Math.sin(f), dx = (x1 - x2) / 2, dy = (y1 - y2) / 2, xp = co * dx + si * dy, yp = -si * dx + co * dy;
  const lam = (xp * xp) / (rx * rx) + (yp * yp) / (ry * ry);
  if (lam > 1) (rx *= Math.sqrt(lam)), (ry *= Math.sqrt(lam));
  const k = (fa === fs ? -1 : 1) * Math.sqrt(Math.max(0, (rx * rx * ry * ry - rx * rx * yp * yp - ry * ry * xp * xp) / (rx * rx * yp * yp + ry * ry * xp * xp)));
  const cxp = (k * rx * yp) / ry, cyp = (-k * ry * xp) / rx, cx = co * cxp - si * cyp + (x1 + x2) / 2, cy = si * cxp + co * cyp + (y1 + y2) / 2;
  const ang = (ux, uy, vx, vy) => Math.atan2(ux * vy - uy * vx, ux * vx + uy * vy), ux = (xp - cxp) / rx, uy = (yp - cyp) / ry;
  let t = ang(1, 0, ux, uy), dt = ang(ux, uy, (-xp - cxp) / rx, (-yp - cyp) / ry);
  if (!fs && dt > 0) dt -= 2 * Math.PI; else if (fs && dt < 0) dt += 2 * Math.PI;
  const n = Math.max(1, Math.ceil(Math.abs(dt) / (Math.PI / 2) - 1e-9)), h = dt / n, kk = (4 / 3) * Math.tan(h / 4), out = [];
  const P = (u, v) => [cx + co * rx * u - si * ry * v, cy + si * rx * u + co * ry * v];
  for (let j = 0; j < n; j++, t += h) {
    const a = t, b = t + h, e = j === n - 1 ? [x2, y2] : P(Math.cos(b), Math.sin(b));
    out.push(["C", ...P(Math.cos(a) - kk * Math.sin(a), Math.sin(a) + kk * Math.cos(a)), ...P(Math.cos(b) + kk * Math.sin(b), Math.sin(b) - kk * Math.cos(b)), ...e]);
  }
  return out;
}
export const fromCmds = (cmds) => cmds.map((c) => [c[0], ...c.slice(1).map((v) => +v.toFixed(2))].join(" ")).join(" ");
const END = { M: 1, L: 1, C: 5 }; // where a command's end point sits
// The anchor points: where each sits in the commands (a closed shape's last point, back on its start, is the same anchor) and its handles: in (the curve arriving) and out (the curve leaving).
export function anchors(cmds) {
  const out = [];
  cmds.forEach((c, i) => {
    if (c[0] === "Z") return;
    const e = END[c[0]], nx = cmds[i + 1];
    if (nx?.[0] === "Z") { // the closing point: the start's twin when it lands on it
      let m = i; while (cmds[m][0] !== "M") m--;
      const M = out.find((a) => a.at[0][0] === m);
      if (m !== i && Math.hypot(c[e] - cmds[m][1], c[e + 1] - cmds[m][2]) < 0.01) return M.at.push([i, e]), void (M.in = c[0] === "C" ? [i, 3] : null);
    }
    out.push({ i, at: [[i, e]], x: c[e], y: c[e + 1], in: c[0] === "C" ? [i, 3] : null, out: nx?.[0] === "C" ? [i + 1, 1] : null });
  });
  return out;
}
// Split segment i (an L or C, from the previous point) at t (0-1): a new anchor there, the shape unchanged.
export function insertPoint(cmds, i, t = 0.5) {
  const c = cmds[i], p = cmds[i - 1], e = END[p?.[0]];
  if (!e || !/^[LC]$/.test(c?.[0])) throw new Error("Points can only be added on a line or curve segment");
  const L = (a, b) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t], p0 = [p[e], p[e + 1]], out = cmds.map((x) => [...x]);
  if (c[0] === "L") return out.splice(i, 0, ["L", ...L(p0, [c[1], c[2]])]), out;
  const p1 = [c[1], c[2]], p2 = [c[3], c[4]], p3 = [c[5], c[6]], a = L(p0, p1), b = L(p1, p2), d = L(p2, p3), ab = L(a, b), bd = L(b, d), m = L(ab, bd);
  return out.splice(i, 1, ["C", ...a, ...ab, ...m], ["C", ...bd, ...d, ...p3]), out;
}
// Remove anchor n (an index into anchors()): the curves either side join into one.
export function deletePoint(cmds, n) {
  const A = anchors(cmds)[n], out = cmds.map((x) => [...x]);
  if (!A) throw new Error(`No point ${n}`);
  const i = A.i, last = (j) => { while (out[j + 1] && !/^[MZ]$/.test(out[j + 1][0])) j++; return j; }, s = out[i][0] === "M" ? i : (() => { let m = i; while (out[m][0] !== "M") m--; return m; })();
  if (last(s) - s < 2) throw new Error("A path needs at least 2 points on each part");
  if (out[i][0] !== "M") {
    const nx = out[i + 1];
    if (out[i][0] === "C" && nx?.[0] === "C") (nx[1] = out[i][1]), (nx[2] = out[i][2]);
    return out.splice(i, 1), out;
  }
  const f = out[i + 1], fe = END[f[0]], tw = A.at[1]?.[0];
  out[i] = ["M", f[fe], f[fe + 1]];
  if (tw !== undefined) { const z = out[tw], ze = END[z[0]]; (z[ze] = f[fe]), (z[ze + 1] = f[fe + 1]); if (z[0] === "C" && f[0] === "C") (z[3] = f[3]), (z[4] = f[4]); }
  return out.splice(i + 1, 1), out;
}
// The straight segments either side of anchor n become curves (handles sitting on the points), so the anchor can get handles.
export function curvePoint(cmds, n) {
  const A = anchors(cmds)[n], out = cmds.map((x) => [...x]), toC = (i) => { const s = out[i]; if (s?.[0] === "L") out[i] = ["C", ...out[i - 1].slice(-2), s[1], s[2], s[1], s[2]]; };
  if (!A) throw new Error(`No point ${n}`);
  for (const [i] of A.at) toC(i), toC(i + 1);
  return out;
}

// ---- the motion as CSS, for building it: one @keyframes per animated property group, each segment with its curve ----
export const SIZES = [["Animation", 640, 400], ["Square", 1080, 1080], ["Phone", 390, 844, true], ["Tablet", 834, 1194, true], ["Desktop", 1440, 900, true]];
const cssEase = (e) => /^(linear|step-end|ease(-in|-out|-in-out)?|steps\(\d+\)|cubic-bezier\(.*\))$/.test(e) ? e
  : `linear(${Array.from({ length: 33 }, (_, i) => +easeOf(e)(i / 32).toFixed(3)).join(", ")})`; // back, bounce, elastic: sampled
export function toCss(doc, name = "scene") {
  const r = (n) => +n.toFixed(2), D = doc.duration, cls = (L) => "os-" + String(L.id).replace(/[^\w-]/g, "-"), rules = [], frames = [];
  for (const L of holds(doc).layers) {
    const groups = [
      ["translate", ["x", "y", "z"], (t) => `${r(at(L, "x", t) - at(L, "x", 0))}px ${r(at(L, "y", t) - at(L, "y", 0))}px${L.keys.z?.length ? ` ${r(at(L, "z", t))}px` : ""}`],
      ["rotate", ["rotation"], (t) => `${r(at(L, "rotation", t))}deg`],
      ["scale", ["scale", "sx", "sy"], (t) => { const s = at(L, "scale", t); return `${r(s * (at(L, "sx", t) ?? 1))} ${r(s * (at(L, "sy", t) ?? 1))}`; }],
      ["transform", ["rx", "ry"], (t) => `rotateX(${r(at(L, "rx", t))}deg) rotateY(${r(at(L, "ry", t))}deg)`],
      ["opacity", ["opacity"], (t) => r(at(L, "opacity", t))],
      [L.type === "text" ? "color" : L.type === "path" ? "fill" : "background-color", ["fill"], (t) => at(L, "fill", t)],
      [L.type === "path" ? "stroke" : "border-color", ["stroke"], (t) => at(L, "stroke", t)],
      ...(L.type === "path" ? [["d", ["d"], (t) => `path("${at(L, "d", t)}")`]] : []),
      ["stroke-dasharray", ["trimStart", "trimEnd"], (t) => `${r(Math.max(0, at(L, "trimEnd", t) - at(L, "trimStart", t)))} 2`], ["stroke-dashoffset", ["trimStart", "trimEnd"], (t) => r(-at(L, "trimStart", t))],
    ].filter(([, ps]) => ps.some((p) => L.keys[p]?.length));
    const notes = [groups.some(([p]) => p === "stroke-dasharray") && "trim: draw this as an SVG path with pathLength=\"1\" (one subpath; CSS can't trim a box's border, and a path with several subpaths dashes each from its own start)",
      L.type === "text" && L.textAnim?.length && `text animation (${L.textAnim.map((a) => `${a.dir === "in" ? "entrance" : "exit"} by ${a.by}`).join(", ")}) isn't exported: CSS can't move one element's letters apart; use the animated SVG export, or wrap each ${L.textAnim[0].by} in its own span and stagger their animation-delay`].filter(Boolean);
    if (notes.length && !groups.length) { rules.push(`/* ${String(L.name).replace(/\*\//g, "")}: ${notes.join("; ")} */`); continue; }
    if (!groups.length || L.type === "camera") continue;
    const anims = groups.map(([prop, ps, val]) => {
      const keys = ps.flatMap((p) => L.keys[p] ?? []), step = L.hold > 1 && L.hold / FPS, times = step ? [...Array(Math.ceil(D / step - 1e-6)).keys()].map((k) => k * step).concat(D) : [...new Set([0, ...keys.map((k) => clamp(k.t, 0, D)), D])].sort((a, b) => a - b);
      // the curve that arrives at t (on twos: each drawing held, then the next)
      const easeInto = (t) => (step ? "step-end" : keys.find((k) => Math.abs(k.t - t) < 1e-6)?.ease ?? "linear");
      const n = `${cls(L)}-${prop.replace(/-.*/, "")}`;
      frames.push(`@keyframes ${n} {\n${times.map((t, i) => `  ${r((t / D) * 100)}% { ${prop}: ${val(t)};${i < times.length - 1 ? ` animation-timing-function: ${cssEase(easeInto(times[i + 1]))};` : ""} }`).join("\n")}\n}`);
      return `${n} ${D}s linear ${doc.loop ? "infinite" : "both"}`;
    });
    const font = L.type === "text" ? `  font: ${L.weight ?? 700} ${L.size}px/${L.lineHeight ?? 1.2} ${FAMILIES[L.font]?.stack ?? `"${String(L.font).replace(/["\\<]/g, "")}", system-ui, sans-serif`};${L.letterSpacing ? ` letter-spacing: ${L.letterSpacing}px;` : ""} text-align: ${L.align ?? "center"};${L.wrap ? ` width: ${L.w}px;` : " white-space: pre;"}\n` : "";
    rules.push(`.${cls(L)} { /* ${String(L.name).replace(/\*\//g, "")}${notes.length ? `. ${notes.join("; ")}` : ""} */\n${font}${L.px || L.py ? `  transform-origin: calc(50% + ${r(L.px)}px) calc(50% + ${r(L.py)}px);\n` : ""}  animation: ${anims.join(",\n    ")};\n}`);
  }
  if (!rules.length) return `/* ${name}: nothing is animated yet */`;
  return `/* ${name} (${doc.w}×${doc.h}, ${D}s${doc.loop ? ", looping" : ""}), from Onionskin. One class per layer; translate is the offset from where the layer starts, so put it on your own element.${doc.layers.some((L) => ["z", "rx", "ry"].some((p) => L[p] || L.keys[p]?.length)) ? ` For depth and tilt, give their container perspective: ${perspective(doc)}px and transform-style: preserve-3d (the camera isn't exported).` : ""} */\n\n${rules.join("\n\n")}\n\n${frames.join("\n\n")}\n\n@media (prefers-reduced-motion: reduce) {\n  [class^="os-"] { animation: none; }\n}\n`;
}

// A page's frames as a film: its shots in board order, left to right (as arrange_frames lays them out), each playing once for its duration.
export const filmOrder = (rows) => [...rows].sort((p, q) => p.bx - q.bx || p.by - q.by);
// a marketplace listing's pages: each with its frames (left to right, so the first is the cover), their components left to the library where it has them
export const pagesSnap = (pages, rows, library) => pages.map((p) => ({ name: p.name, frames: filmOrder(rows.filter((r) => r.page_id === p.id && r.doc)).map(({ name, doc: d, bx, by }) => ({ name, bx, by, doc: { ...d, components: Object.fromEntries(Object.entries(d.components ?? {}).filter(([k]) => !library.components[k])) } })) })).filter((p) => p.frames.length);

// ---- sculpting, like clay (the editor's sculpt brush and the agent's sculpt tool) ----
// A rect or ellipse as path data around its centre, so it can be reshaped: an ellipse as 8 smooth points, a rect's rounded corners as curves.
export function shapeD(L) {
  const a = L.w / 2, b = L.h / 2, rs = (L.radii ?? [L.radius, L.radius, L.radius, L.radius]).map((v) => Math.min(v || 0, Math.abs(a), Math.abs(b))), A = (r, x, y) => (r ? `A ${r} ${r} 0 0 1 ${x} ${y} ` : "");
  if (L.type === "ellipse") return fromCmds(toCmds(`M ${a} 0 ${Array.from({ length: 8 }, (_, i) => `A ${a} ${b} 0 0 1 ${a * Math.cos(((i + 1) * Math.PI) / 4)} ${b * Math.sin(((i + 1) * Math.PI) / 4)}`).join(" ")} Z`));
  const [tl, tr, br, bl] = rs; // corners clockwise from the top left
  return fromCmds(toCmds(`M ${-a + tl} ${-b} H ${a - tr} ${A(tr, a, -b + tr)}V ${b - br} ${A(br, a - br, b)}H ${-a + bl} ${A(bl, -a, b - bl)}V ${-b + tl} ${A(tl, -a + tl, -b)}Z`));
}
export const toPath = (L) => (["rect", "ellipse"].includes(L.type) && ((L.d = shapeD(L)), (L.type = "path")), L);
export const apply = (m, u, v) => [m[0] * u + m[2] * v + m[4], m[1] * u + m[3] * v + m[5]];
export const invert = (m) => { const det = m[0] * m[3] - m[1] * m[2] || 1e-9; return [m[3] / det, -m[1] / det, -m[2] / det, m[0] / det, (m[2] * m[5] - m[3] * m[4]) / det, (m[1] * m[4] - m[0] * m[5]) / det]; };
const seg = (c, i) => { const p = c[i - 1].slice(-2), s = c[i]; return s[0] === "L" ? [p, p, s.slice(1), s.slice(1)] : [p, s.slice(1, 3), s.slice(3, 5), s.slice(5)]; };
const on = (q, t) => [0, 1].map((a) => (1 - t) ** 3 * q[0][a] + 3 * (1 - t) ** 2 * t * q[1][a] + 3 * (1 - t) * t * t * q[2][a] + t ** 3 * q[3][a]);
const step = (c, [k, i]) => (k === "curve" ? c.map((s, j) => (j === i ? ["C", ...c[i - 1].slice(-2), s[1], s[2], s[1], s[2]] : [...s])) : insertPoint(c, i, 0.5));
// The steps that give the outline enough points near (x, y) to bend there: straight sides become curves, long ones split. Replay them on each shape key so a morph still lines up.
export function refine(cmds, x, y, r) {
  let c = cmds;
  const steps = [], go = (s) => ((c = step(c, s)), steps.push(s)), near = (i) => /^[LC]$/.test(c[i][0]) && [0, 0.25, 0.5, 0.75, 1].some((t) => Math.hypot(...on(seg(c, i), t).map((v, a) => v - [x, y][a])) < r);
  for (let i = 1; i < c.length; i++) if (c[i][0] === "L" && near(i)) go(["curve", i]);
  for (let n = 0; n < 3; n++) for (let i = c.length - 1; i > 0; i--) {
    const q = c[i][0] === "C" && near(i) && seg(c, i);
    if (q && c.length < 160 && Math.hypot(q[3][0] - q[0][0], q[3][1] - q[0][1]) > r * 0.6) go(["split", i]);
  }
  return steps;
}
export const replay = (cmds, steps) => steps.reduce(step, cmds);
// Every point and handle within r of (x, y) moves by (dx, dy), the nearest the most, falling off smoothly to nothing at r.
export const sculpt = (cmds, x, y, r, dx, dy) => cmds.map((s) => [s[0], ...s.slice(1).map((v, k, a) => {
  const j = k - (k % 2), d = Math.hypot(a[j] - x, a[j + 1] - y) / r, w = d < 1 ? (1 - d * d) ** 2 : 0;
  return v + (k % 2 ? dy : dx) * w;
})]);

// A published scene on someone's site (/embed/<share>): it loops, and its still (for people who turn off motion) is where it comes to rest. ver: a hash of the SVG, the ETag.
export async function embedSvgs(doc, id) {
  const svg = animatedSvg({ ...doc, loop: true }, { id, fps: 24 }).svg, still = staticSvg(doc, doc.poster ?? (doc.loop ? 0 : doc.duration), { id });
  const ver = [...new Uint8Array(await crypto.subtle.digest("SHA-1", new TextEncoder().encode(svg + still)))].map((x) => x.toString(16).padStart(2, "0")).join("");
  return { ver, svg, still };
}
