// import_design: an SVG, or a scene as JSON, turned into ordinary layers in one step. resvg resolves the SVG first (CSS, <use>, units, shapes, nested viewBoxes),
// so what's read here is only groups, paths, images and defs. Whatever Onionskin can't draw the same way is said in notes, never dropped in silence.
import { apply, clean, expand, HEX, invert, layer, MAX_LAYERS, toCmds, fromCmds, uid } from "../../core.js";
import { FAMILIES, layoutText, loadFonts } from "../../fonts.js";
import { imageSize } from "./pixels.js";
import { simplify } from "./png.js";

// ---- reading XML: a tree of {tag, at, kids, from, to, text}, enough for an SVG (resvg has the last word on whether it's valid) ----
const ENT = { __proto__: null, amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };
const code = (n) => (n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : "");
const unesc = (s) => s.replace(/&(?:#x([0-9a-f]+)|#(\d+)|(\w+));/gi, (m, h, d, n) => (h ? code(parseInt(h, 16)) : d ? code(+d) : ENT[n] ?? m));
const attrs = (s) => { const o = {}; for (const [, k, a, b] of s.matchAll(/([\w:.-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)) o[k] = unesc(a ?? b); return o; };
function parse(s) {
  const root = { tag: "", at: {}, kids: [] }, re = /<!--[^]*?-->|<!\[CDATA\[([^]*?)\]\]>|<[?!][^>]*>|<(\/?)([\w:.-]+)((?:[^>"']|"[^"]*"|'[^']*')*)>|([^<]+)/g;
  let N = root;
  for (const m of s.matchAll(re)) {
    if (m[1] ?? m[5]) N.kids.push({ tag: "#", at: {}, kids: [], text: m[1] ?? unesc(m[5]) });
    else if (m[2]) { N.to = m.index + m[0].length; N = N.up ?? N; }
    else if (m[3]) { const E = { tag: m[3].replace(/^svg:/, ""), at: attrs(m[4]), kids: [], up: N, from: m.index, to: m.index + m[0].length }; N.kids.push(E); if (!/\/\s*$/.test(m[4])) N = E; }
  }
  return root;
}
const all = (N, f, out = []) => { if (f(N)) out.push(N); for (const k of N.kids) all(k, f, out); return out; };
const words = (N) => (N.tag === "#" ? N.text : N.kids.map(words).join(""));

// ---- text: resvg would drop it (or outline it), so each line goes in as a box that says where its text is, how big (one em wide) and what colour.
// Its height says which line it is: ids are lost on a <use> copy, a size isn't ----
const MARK = 770000;
const quote = (v) => v.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;");
function markText(svg, note) {
  const tree = parse(svg), css = all(tree, (n) => n.tag === "style").map(words).join("\n").replace(/\/\*[^]*?\*\//g, ""), runs = [];
  const rules = [...css.matchAll(/([^{}]+)\{([^}]*)\}/g)].flatMap(([, sel, body]) => sel.split(",").map((x) => [x.trim().split(/[\s>+~]+/).pop(), body]));
  const read = (body, p) => new RegExp(`(?:^|;)\\s*${p}\\s*:\\s*([^;]+)`, "i").exec(body)?.[1].replace("!important", "").trim();
  const prop = (E, p) => { for (let n = E; n?.tag; n = n.up) { // its own style, then its class's, then its attribute, then what it inherits
    const mine = [n.tag, `#${n.at.id}`, ...(n.at.class ?? "").split(/\s+/).map((c) => `.${c}`)];
    const v = read(n.at.style ?? "", p) ?? rules.filter(([s]) => mine.includes(s)).map(([, b]) => read(b, p)).findLast(Boolean) ?? n.at[p];
    if (v && v !== "inherit") return v;
  } };
  const POS = ["x", "y", "dx", "dy", "id", "rotate", "textLength", "lengthAdjust"], first = (v) => (v ?? "").trim().split(/[\s,]+/)[0];
  const g = (E, inner, cls) => `<g ${Object.entries({ ...E.at, class: `${E.at.class ?? ""} ${cls}`.trim() }).filter(([k]) => !POS.includes(k)).map(([k, v]) => `${k}="${quote(v)}"`).join(" ")}>${inner}</g>`;
  let out = svg;
  for (const T of all(tree, (n) => n.tag === "text").reverse()) {
    for (let n = T.up; n; n = n.up) if (n.tag === "clipPath" || n.tag === "mask") note("text used as a mask was left out");
    const lines = [];
    let x = first(T.at.x) || "0", y = first(T.at.y) || "0", moves = [];
    const walk = (E, chain) => { for (const k of E.kids) {
      if (k.tag === "textPath") { note("text on a path was left out"); continue; }
      if (k.tag === "#") { const L = lines.at(-1); if (L && !L.done) (L.text += k.text), chain.length > L.chain.length && !L.text.slice(0, -k.text.length).trim() && ((L.chain = chain), (L.E = E)), chain.at(-1) !== L.chain.at(-1) && k.text.trim() && note("a line of text with mixed styles took the first one's"); else lines.push({ text: k.text, x, y, moves, E, chain }); continue; }
      if (k.tag !== "tspan" && k.tag !== "a") continue;
      if (k.at.x || k.at.y || k.at.dy) { // a line of its own
        if (lines.length) lines.at(-1).done = true;
        if (k.at.x) x = first(k.at.x);
        if (k.at.y) (y = first(k.at.y)), (moves = []);
        if (k.at.dy) moves = [...moves, first(k.at.dy)];
      }
      walk(k, [...chain, k]);
    } };
    if (T.at.dy) moves = [first(T.at.dy)];
    walk(T, []);
    const marks = lines.filter((L) => L.text.trim()).map((L) => {
      const n = runs.push({ text: L.text.replace(/\s+/g, " ").trim(), name: T.at.id, font: prop(L.E, "font-family") ?? /(?:px|em|rem|pt|%)(?:\/\S+)?\s+(.+)$/.exec(prop(L.E, "font") ?? "")?.[1], weight: prop(L.E, "font-weight"), anchor: prop(L.E, "text-anchor"), ls: prop(L.E, "letter-spacing"), italic: /italic|oblique/.test(prop(L.E, "font-style") ?? ""), base: prop(L.E, "dominant-baseline") }) - 1;
      const mark = [L.y, ...L.moves].reduce((s, y) => `<svg y="${quote(y)}" overflow="visible">${s}</svg>`, `<svg x="${quote(L.x)}" overflow="visible"><rect width="1em" height="${MARK + n}"/></svg>`);
      return L.chain.reduceRight((s, E) => g(E, s, ""), mark);
    });
    out = out.slice(0, T.from) + g(T, marks.join(""), "onion-text") + out.slice(T.to);
  }
  return { svg: runs.length ? out.replace(/(<style[^>]*>)([^]*?)(<\/style>)/g, (_, a, b, c) => a + b.replace(/(^|[\s,}>+~])text(?=[\s,{.:#[>+~])/g, "$1.onion-text") + c) : out, runs, tree };
}

// ---- geometry: everything as commands in canvas px ----
const mul = (m, n) => [...apply([m[0], m[1], m[2], m[3], 0, 0], n[0], n[1]), ...apply([m[0], m[1], m[2], m[3], 0, 0], n[2], n[3]), ...apply(m, n[4], n[5])];
const matrixOf = (s) => { const v = /matrix\(([^)]*)\)/.exec(s ?? "")?.[1].trim().split(/[\s,]+/).map(Number); return v?.length === 6 && v.every(Number.isFinite) ? v : [1, 0, 0, 1, 0, 0]; };
const move = (cmds, m) => cmds.map((c) => { const o = [c[0]]; for (let i = 1; i < c.length; i += 2) o.push(...apply(m, c[i], c[i + 1])); return o; });
const end = (c) => c.slice(-2), scaleOf = (m) => Math.sqrt(Math.abs(m[0] * m[3] - m[1] * m[2]));
function points(cmds) { // along the outline, for its bounds and what's inside what
  const out = []; let p = [0, 0];
  for (const c of cmds) {
    if (c[0] === "Z") continue;
    if (c[0] === "C") for (let t = 0.125; t < 1; t += 0.125) { const u = 1 - t; out.push([0, 1].map((k) => u ** 3 * p[k] + 3 * u * u * t * c[1 + k] + 3 * u * t * t * c[3 + k] + t ** 3 * c[5 + k])); }
    out.push((p = end(c)));
  }
  return out;
}
const hull = (ps) => ps.reduce((b, [x, y]) => [Math.min(b[0], x), Math.min(b[1], y), Math.max(b[2], x), Math.max(b[3], y)], [Infinity, Infinity, -Infinity, -Infinity]);
const area = (ps) => ps.reduce((a, p, i) => { const q = ps[(i + 1) % ps.length]; return a + p[0] * q[1] - q[0] * p[1]; }, 0) / 2;
const inside = ([x, y], ps) => { let r = false; for (let i = 0, j = ps.length - 1; i < ps.length; j = i++) if (ps[i][1] > y !== ps[j][1] > y && x < ((ps[j][0] - ps[i][0]) * (y - ps[i][1])) / (ps[j][1] - ps[i][1]) + ps[i][0]) r = !r; return r; };
const split = (cmds) => { const out = []; for (const c of cmds) c[0] === "M" ? out.push([c]) : out.at(-1)?.push(c); return out.filter((s) => s.length > 1); };
function reverse(sub) {
  const pts = sub.filter((c) => c[0] !== "Z"), out = [["M", ...end(pts.at(-1))]];
  for (let i = pts.length - 1; i > 0; i--) { const c = pts[i], p = end(pts[i - 1]); out.push(c[0] === "C" ? ["C", c[3], c[4], c[1], c[2], ...p] : ["L", ...p]); }
  return sub.at(-1)[0] === "Z" ? [...out, ["Z"]] : out;
}
// Shapes here fill nonzero. An even-odd path draws the same once its contours alternate direction by how deep they sit; a nonzero one is only turned so its
// biggest contour runs clockwise, which lets two shapes of one colour be joined without cancelling out.
function orient(cmds, evenodd) {
  const subs = split(cmds), P = subs.map(points), A = P.map(area);
  if (evenodd && subs.length > 1) return subs.flatMap((s, i) => { const deep = P.filter((q, j) => j !== i && Math.abs(A[j]) > Math.abs(A[i]) && inside(P[i][0], q)).length; return A[i] > 0 === (deep % 2 === 0) ? s : reverse(s); });
  const big = A.reduce((b, a, i) => (Math.abs(a) > Math.abs(A[b]) ? i : b), 0);
  return A[big] < 0 ? subs.flatMap(reverse) : subs.flat();
}
// A rect (rounded or not) or an ellipse, when that's what the path is: easier to edit than a path.
function plain(cmds, [x0, y0, x1, y1]) {
  const w = x1 - x0, h = y1 - y0, tol = Math.max(w, h) * 0.004 + 0.02, near = (a, b) => Math.abs(a - b) <= tol, cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
  if (cmds.at(-1)?.[0] !== "Z" || cmds.filter((c) => c[0] === "M").length > 1 || w < 0.05 || h < 0.05) return null;
  const segs = []; let p = end(cmds[0]);
  for (const c of [...cmds.slice(1, -1), ["L", ...end(cmds[0])]]) { const q = end(c); if (!near(p[0], q[0]) || !near(p[1], q[1])) segs.push([c, p, q]); p = q; }
  const L = segs.filter((s) => s[0][0] === "L"), C = segs.filter((s) => s[0][0] === "C"), R = [0, 0, 0, 0];
  if (L.length > 4 || L.some(([, a, b]) => !(near(a[0], b[0]) && (near(a[0], x0) || near(a[0], x1))) && !(near(a[1], b[1]) && (near(a[1], y0) || near(a[1], y1))))) return null;
  if (!C.length) return L.length === 4 ? { type: "rect" } : null;
  for (const [c, a, b] of C) {
    const vx = near(a[0], x0) ? x0 : near(a[0], x1) ? x1 : null, k = [near(b[0], x0) ? x0 : near(b[0], x1) ? x1 : vx, near(a[1], y0) ? y0 : near(a[1], y1) ? y1 : near(b[1], y0) ? y0 : y1]; // the corner it rounds
    if (vx === null && !near(b[0], x0) && !near(b[0], x1)) return null;
    const corner = vx !== null && !near(a[1], y0) && !near(a[1], y1) ? [vx, near(b[1], y0) ? y0 : near(b[1], y1) ? y1 : NaN] : k;
    if (![0, 1].every((i) => near(c[1 + i], a[i] + 0.5523 * (corner[i] - a[i])) && near(c[3 + i], b[i] + 0.5523 * (corner[i] - b[i])))) return null;
    const rx = Math.abs(a[0] - b[0]), ry = Math.abs(a[1] - b[1]);
    if (!L.length) { if (C.length !== 4 || !near(rx, w / 2) || !near(ry, h / 2)) return null; }
    else if (!near(rx, ry)) return null;
    R[corner[1] < cy ? (corner[0] < cx ? 0 : 1) : corner[0] > cx ? 2 : 3] = +((rx + ry) / 2).toFixed(2);
  }
  if (!L.length) return { type: "ellipse" };
  return R.every((r) => near(r, R[0])) ? { type: "rect", radius: R[0] } : { type: "rect", radii: R };
}
const MAX_D = 8000;
function pieces(cmds, note) { // path data within a layer's limit: rounder numbers, then a layer per few contours (holes stay with their shape), then fewer points
  const data = (c) => { const d = fromCmds(c); return d.length <= MAX_D ? d : c.map((s) => [s[0], ...s.slice(1).map((v) => +v.toFixed(1))].join(" ")).join(" "); };
  const d = data(cmds);
  if (d.length <= MAX_D) return [d];
  const subs = split(cmds), P = subs.map(points), A = P.map((p) => Math.abs(area(p))), top = subs.map((_, i) => { let r = i; P.forEach((q, j) => { if (A[j] > A[r] && inside(P[i][0], q)) r = j; }); return r; });
  const out = [];
  for (const r of new Set(top)) {
    let c = subs.filter((_, i) => top[i] === r).flat(), s = data(c);
    if (s.length > MAX_D) note("a very detailed path was simplified to fit");
    for (let tol = 0.5; s.length > MAX_D; tol *= 1.5) {
      let last = null;
      c = c.filter((x) => { if (x[0] === "Z") return true; const e = end(x); if (x[0] === "M" || !last || Math.hypot(e[0] - last[0], e[1] - last[1]) >= tol) return (last = e), true; return false; }), (s = data(c));
    }
    out.length && out.at(-1).length + s.length < MAX_D ? (out[out.length - 1] += " " + s) : out.push(s);
  }
  return out;
}

// ---- paint ----
const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)), hex = (c) => "#" + c.map((v) => Math.round(v).toString(16).padStart(2, "0")).join("");
function ramp(stops, t) { // a gradient's colour and opacity at t
  const S = stops.map((s) => ({ o: parseFloat(s.at.offset) || 0, c: rgb(s.at["stop-color"] ?? "#000000"), a: +(s.at["stop-opacity"] ?? 1) }));
  const j = S.findIndex((s) => s.o >= t), b = S[j < 0 ? S.length - 1 : j], a = S[j < 0 ? S.length - 1 : Math.max(0, j - 1)], k = b.o > a.o ? Math.min(1, Math.max(0, (t - a.o) / (b.o - a.o))) : 0;
  return { c: a.c.map((v, i) => v + (b.c[i] - v) * k), a: a.a + (b.a - a.a) * k };
}
const fit = (stops, t0, t1) => { // the two ends of the straight blend closest to the gradient between t0 and t1: exact for a plain two-colour one
  const S = Array.from({ length: 17 }, (_, i) => { const { c, a } = ramp(stops, t0 + ((t1 - t0) * i) / 16); return [...c, a]; });
  const at = [0, 1, 2, 3].map((k) => { const mean = S.reduce((n, s) => n + s[k], 0) / 17, slope = S.reduce((n, s, i) => n + (i / 16 - 0.5) * (s[k] - mean), 0) / S.reduce((n, _, i) => n + (i / 16 - 0.5) ** 2, 0); return [mean - slope / 2, mean + slope / 2]; });
  return [0, 1].map((e) => ({ c: hex(at.slice(0, 3).map((v) => Math.min(255, Math.max(0, v[e])))), a: +Math.min(1, Math.max(0, at[3][e])).toFixed(3) }));
};
function paint(v, defs, local, m, box, note) { // the layer's fill: {fill, fillType, …, a: its opacity}
  if (!v || v === "none") return null;
  if (HEX.test(v)) return { fill: v, a: 1 };
  const G = defs.get(/#([^)]+)\)/.exec(v)?.[1]), stops = G?.kids.filter((k) => k.tag === "stop") ?? [];
  if (!stops.length) return note("a pattern fill became flat grey"), { fill: "#cccccc", a: 1 };
  const w = box[2] - box[0] || 1, h = box[3] - box[1] || 1, gt = matrixOf(G.at.gradientTransform), n = (k, d) => (Number.isFinite(parseFloat(G.at[k])) ? parseFloat(G.at[k]) : d);
  const at = (x, y) => { let p = apply(gt, x, y); if (G.at.gradientUnits !== "userSpaceOnUse") p = [local[0] + p[0] * (local[2] - local[0]), local[1] + p[1] * (local[3] - local[1])]; p = apply(m, ...p); return [(p[0] - box[0]) / w, (p[1] - box[1]) / h]; };
  let A, B, o;
  if (G.tag === "linearGradient") {
    // how far along the gradient a point of the box is: a flat slope across it, so the angle and both ends are exact at any shape, turn or gradientTransform
    const x1 = n("x1", 0), y1 = n("y1", 0), vx = n("x2", 1) - x1, vy = n("y2", 0) - y1, un = invert(m), ug = invert(gt), t = (u, v) => {
      let p = apply(un, box[0] + u * w, box[1] + v * h);
      if (G.at.gradientUnits !== "userSpaceOnUse") p = [(p[0] - local[0]) / (local[2] - local[0] || 1), (p[1] - local[1]) / (local[3] - local[1] || 1)];
      p = apply(ug, ...p);
      return ((p[0] - x1) * vx + (p[1] - y1) * vy) / (vx * vx + vy * vy || 1);
    };
    const mid = t(0.5, 0.5), sx = t(1, 0.5) - t(0, 0.5), sy = t(0.5, 1) - t(0.5, 0), half = Math.hypot(sx, sy) / 2;
    ([A, B] = fit(stops, mid - half, mid + half)), (o = { fillType: "linear", angle: Math.round((Math.atan2(sy, sx) * 180) / Math.PI) });
  } else {
    const c = at(n("cx", 0.5), n("cy", 0.5)), e = at(n("cx", 0.5) + n("r", 0.5), n("cy", 0.5)), f = at(n("cx", 0.5), n("cy", 0.5) + n("r", 0.5)), r = (Math.hypot(e[0] - c[0], e[1] - c[1]) + Math.hypot(f[0] - c[0], f[1] - c[1])) / 2 || 1;
    const [gx, gy] = c.map((v) => Math.min(0.5, Math.max(-0.5, v - 0.5)));
    ([A, B] = fit(stops, 0, (0.5 + Math.hypot(gx, gy)) / r)), (o = { fillType: "radial", gx: +gx.toFixed(3), gy: +gy.toFixed(3) });
  }
  if (stops.length > 2) note("a gradient of more than two colours became the closest two");
  if (A.a !== B.a) note("a gradient that fades to transparent became evenly see-through");
  return { ...o, fill: A.c, fill2: B.c, a: (A.a + B.a) / 2 };
}

// ---- an SVG as layers for doc d. place: { x, y (centre), w } on the canvas, else its own size, shrunk to fit and centred (a small one in a blank scene fills 60% of it) ----
export async function fromSvg(source, d, { x, y, w, name } = {}, getFont) {
  const counts = new Map(), note = (s) => counts.set(s, (counts.get(s) ?? 0) + 1), empty = !d.layers.length;
  let src = source.slice(Math.max(0, source.search(/<(?:svg:)?svg[\s>]/i))); // past any prolog, doctype or HTML before it
  if (!/^<(?:svg:)?svg[\s>]/i.test(src)) throw new Error("That isn't an SVG: it has no <svg> element");
  for (const [, n, a, b] of source.matchAll(/<!ENTITY\s+(\w+)\s+(?:"([^"]*)"|'([^']*)')/g)) src = src.replaceAll(`&${n};`, a ?? b); // Illustrator's namespaces
  if (src.length > 4 * source.length + 1e5) throw new Error("That SVG expands to far more than its size");
  const head = /^<[^>]*>/.exec(src)?.[0] ?? "", ns = (k, v) => (head.includes(`${k}=`) ? "" : ` ${k}="${v}"`);
  src = src.replace(/^<[\w:]+/, (t) => t + (t.includes(":") ? "" : ns("xmlns", "http://www.w3.org/2000/svg")) + ns("xmlns:xlink", "http://www.w3.org/1999/xlink"));
  const T = markText(src, note), has = (re) => all(T.tree, (n) => re.test(n.tag)).length;
  if (has(/^(animate\w*|set)$/) || /@keyframes/.test(src)) note("its animation wasn't brought in, only how it looks still");
  if (has(/^foreignObject$/)) note("HTML inside the SVG was left out");
  if (all(T.tree, (n) => n.tag === "image" && !/^data:/.test(n.at.href ?? n.at["xlink:href"] ?? "data:")).length) note("a linked picture was left out: only pictures embedded in the file come in");
  let out;
  try { out = parse(await simplify(T.svg)).kids.find((k) => k.tag === "svg"); all(out, (n) => ((n.kids = n.kids.filter((k) => k.tag !== "#")), false)); } catch (e) { throw new Error(`That SVG can't be read: ${String(e.message ?? e).slice(0, 200)}`); }
  const defs = new Map(all(out, (n) => n.up?.tag === "defs").map((n) => [n.at.id, n]));
  const W = +out.at.width, H = +out.at.height, vb = out.at.viewBox?.split(/[\s,]+/).map(Number) ?? [0, 0, W, H];
  const fills = empty && w === undefined && x === undefined && y === undefined && W >= 100 && H >= 100; // a whole design in a blank scene: the canvas takes its size
  if (fills) { const k = Math.min(1, 2000 / W, 2000 / H); (d.w = Math.max(100, Math.round(W * k))), (d.h = Math.max(100, Math.round(H * k))); if (k < 1) note(`it was ${Math.round(W)}×${Math.round(H)}, scaled to fit the largest canvas (2000 px)`); }
  const size = w ? w / W : empty && !fills ? Math.min((d.w * 0.6) / W, (d.h * 0.6) / H) : Math.min(1, d.w / W, d.h / H), k = size * Math.min(W / vb[2], H / vb[3]), root = [k, 0, 0, k, (x ?? d.w / 2) - (vb[0] + vb[2] / 2) * k, (y ?? d.h / 2) - (vb[1] + vb[3] / 2) * k];

  const shape = (N, m, a, nm) => {
    const raw = toCmds(N.at.d), local = hull(points(raw)), run = T.runs[local[3] - MARK], abs = move(raw, m), b = hull(points(abs)), fo = +(N.at["fill-opacity"] ?? 1), so = +(N.at["stroke-opacity"] ?? 1);
    if (!Number.isFinite(b[0] + b[2])) return [];
    if (b[2] - b[0] === 0 && b[3] - b[1] === 0 && !run) return [];
    const F = paint(N.at.fill ?? "#000000", defs, local, m, b, note), S = paint(N.at.stroke, defs, local, m, b, note), sw = S ? +(N.at["stroke-width"] ?? 1) * scaleOf(m) : 0;
    if (S?.fillType) note("a gradient outline took one of its colours");
    if (S && N.at["stroke-dasharray"]) note("a dashed line became solid");
    if (S && !run && sw > 4 && N.at["stroke-linecap"] !== "round" && raw.at(-1)[0] !== "Z") note("a thick line's square ends became round");
    const base = { name: nm ?? N.at.id, b }, line = S && { stroke: S.fill, strokeWidth: +sw.toFixed(2) };
    if (run) { // about where the words sit, for its group's box: from the baseline up, not the marker's square
      const em = local[2] - local[0], long = em * 0.55 * run.text.length, x = local[0] - ({ middle: 0.5, end: 1 }[run.anchor] ?? 0) * long;
      base.b = hull([[x, local[1] - em * 0.8], [x + long, local[1] - em * 0.8], [x, local[1] + em * 0.2], [x + long, local[1] + em * 0.2]].map((p) => apply(m, ...p)));
    }
    if (run) return [{ ...base, name: run.name ?? nm ?? run.text, run, m, at: apply(m, local[0], local[1]), px: (local[2] - local[0]) * Math.hypot(m[0], m[1]), a: a * fo * (F?.a ?? 1), look: { fill: F?.fill ?? "#000000", ...(!F && { fillType: "none" }), ...line } }];
    if (!F && !S) return [];
    const cmds = orient(abs, N.at["fill-rule"] === "evenodd"), one = (look, o) => ({ ...base, cmds, look, a: a * o }), { a: fa, ...fill } = F ?? { a: 1, fillType: "none", fill: "#000000" };
    if (F && S && fo * fa !== so * S.a) return [one(fill, fo * fa), one({ fill: "#000000", fillType: "none", ...line }, so * S.a)]; // two opacities: two layers
    return [one({ ...fill, ...line }, F ? fo * fa : so * S.a)];
  };
  const clipOf = (ref, kids, m, b) => { // a clip or a plain mask, as a shape that clips what's attached to it; null when it cuts nothing
    const C = defs.get(/#([^)]+)\)/.exec(ref)?.[1]), mask = C?.tag === "mask";
    if (!C) return null;
    const ps = all(C, (n) => n.tag === "path"), units = mask ? C.at.maskContentUnits : C.at.clipPathUnits;
    if (units === "objectBoundingBox" || C.at["clip-path"] || C.at.mask || (mask && ps.some((p) => !/^#f{6}$/i.test(p.at.fill ?? "#000000") && (C.at["mask-type"] ?? "") !== "alpha"))) return note(mask ? "a soft or shaded mask was left out" : "a complex clip was left out"), null;
    const cmds = ps.flatMap((p) => { let t = matrixOf(p.at.transform); for (let n = p.up; n && n !== C; n = n.up) t = mul(matrixOf(n.at.transform), t); return orient(move(toCmds(p.at.d), mul(mul(m, matrixOf(C.at.transform)), t)), (p.at["clip-rule"] ?? p.at["fill-rule"]) === "evenodd"); });
    if (!cmds.length) return null;
    const cb = hull(points(cmds)), box = plain(cmds, cb);
    if (box?.type === "rect" && !box.radius && !box.radii && cb[0] <= b[0] + 0.5 && cb[1] <= b[1] + 0.5 && cb[2] >= b[2] - 0.5 && cb[3] >= b[3] - 0.5) return null;
    return { cmds, b: cb, kids, clip: true, a: 1, look: { fill: "#000000", fillType: "none" } };
  };
  const reach = (I) => (I.look?.strokeWidth ? [I.b[0] - I.look.strokeWidth / 2, I.b[1] - I.look.strokeWidth / 2, I.b[2] + I.look.strokeWidth / 2, I.b[3] + I.look.strokeWidth / 2] : I.b), around = (items) => hull(items.flatMap((I) => { const b = reach(I); return [[b[0], b[1]], [b[2], b[3]]]; }));
  const walk = (N, m0, a, depth, nm) => N.kids.flatMap((K) => {
    if (K.tag === "path") return shape(K, mul(m0, matrixOf(K.at.transform)), a, K.at.id ?? nm);
    if (K.tag === "image") return picture(K, mul(m0, matrixOf(K.at.transform)), a, K.at.id ?? nm);
    if (K.tag !== "g") return [];
    const m = mul(m0, matrixOf(K.at.transform)), o = +(K.at.opacity ?? 1), id = K.at.id ?? (N.kids.length === 1 ? nm : undefined), F = defs.get(/#([^)]+)\)/.exec(K.at.filter ?? "")?.[1]);
    let kids = walk(K, m, 1, depth + 1, id), deep = depth > 8;
    if (!kids.length) return [];
    if (F) { const soft = F.kids.length === 1 && F.kids[0].tag === "feGaussianBlur"; const blur = (I) => { I.kids ? I.kids.forEach(blur) : (I.blur = Math.min(50, (parseFloat(F.kids[0].at.stdDeviation) || 0) * scaleOf(m))); }; soft ? kids.forEach(blur) : note("a shadow or filter effect was left out"); }
    for (const ref of [K.at.mask, K.at["clip-path"]]) if (ref && !deep) { const C = clipOf(ref, kids, m, around(kids)); if (C) kids = [C]; }
    if (K.at["mix-blend-mode"] || /mix-blend-mode/.test(K.at.style ?? "")) note("a blend mode was left out");
    if (kids.length === 1) return (kids[0].a *= o * a), (kids[0].name = K.at.id ?? kids[0].name), kids;
    if (!K.at.id || deep) return kids.map((I) => ((I.a *= o * a), I));
    return [{ kids, name: id, a: o * a, b: around(kids) }];
  });
  const picture = (N, m, a, nm) => {
    const url = (N.at["xlink:href"] ?? N.at.href ?? "").replace(/\s+/g, "");
    if (/^data:image\/raw/.test(url)) return []; // what a link turns into: noted already
    if (!/^data:image\/(png|jpeg|webp|gif);base64,/.test(url)) return note("a picture that isn't PNG, JPEG, WebP or GIF was left out"), [];
    let iw = +N.at.width, ih = +N.at.height, ix = +(N.at.x ?? 0), iy = +(N.at.y ?? 0);
    const real = imageSize(Uint8Array.from(atob(url.slice(url.indexOf(",") + 1)), (c) => c.charCodeAt(0)));
    if (real && !/none/.test(N.at.preserveAspectRatio ?? "")) { const f = Math.min(iw / real[0], ih / real[1]); (ix += (iw - real[0] * f) / 2), (iy += (ih - real[1] * f) / 2), (iw = real[0] * f), (ih = real[1] * f); if (/slice/.test(N.at.preserveAspectRatio ?? "")) note("a cropped picture came in whole"); }
    const b = hull([[ix, iy], [ix + iw, iy], [ix, iy + ih], [ix + iw, iy + ih]].map((p) => apply(m, ...p)));
    return [{ name: nm ?? "image", b, a, image: { src: url, w: iw * Math.hypot(m[0], m[1]), h: ih * Math.hypot(m[2], m[3]), rotation: (Math.atan2(m[1], m[0]) * 180) / Math.PI, ...(m[0] * m[3] - m[1] * m[2] < 0 && { sy: -1 }) } }];
  };
  let items = walk(out, root, 1, 0);
  const first = items[0];
  if (fills && first?.cmds && first.a === 1 && !first.look.fillType && !first.look.strokeWidth && plain(first.cmds, first.b)?.type === "rect" && !plain(first.cmds, first.b).radius && first.b[0] <= 0.5 && first.b[1] <= 0.5 && first.b[2] >= d.w - 0.5 && first.b[3] >= d.h - 0.5) (d.bg = first.look.fill), items.shift(); // a full backdrop is the canvas colour
  if (!items.length) { if (fills && first) return { layers: [], notes: ["it was only a flat background: the canvas colour"] }; throw new Error("Nothing in that SVG can be drawn here"); }
  const count = (l) => l.reduce((n, I) => n + 1 + (I.kids ? count(I.kids) : 0), 0);
  if (d.layers.length + count(items) >= MAX_LAYERS) { const was = count(items); items = merge(items); const now = count(items); if (now < was) note(`${was} shapes were joined into ${now} (same colour, not overlapping anything between them) to fit ${MAX_LAYERS} layers`); }
  if (!empty && items.length > 1) items = [{ kids: items, name: name ?? "Imported", a: 1, b: around(items) }]; // beside other things, it moves as one
  else if (name && items.length === 1) items[0].name = name;

  const taken = new Set(d.layers.map((L) => L.id)), layers = [], idFor = (nm) => { const s = String(nm ?? "").replace(/[^\w-]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40), id = s && !taken.has(s) ? s : uid(); taken.add(id); return id; }, r = (v) => +v.toFixed(2);
  const push = (type, I, cx, cy, P, props) => { const id = idFor(I.run ? I.run.name : I.name), L = layer(type, { id, name: String(I.name ?? type).slice(0, 60), x: r(cx - (P?.x ?? 0)), y: r(cy - (P?.y ?? 0)), parent: P?.id ?? "", opacity: +I.a.toFixed(3), ...(I.blur && { blur: r(I.blur) }), ...props }); layers.push(L); return { id, x: cx, y: cy }; };
  const texts = [];
  const emit = (I, P) => {
    const [x0, y0, x1, y1] = I.b, cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, box = { w: r(x1 - x0), h: r(y1 - y0) };
    if (I.image) { const { src, w: iw, h: ih, rotation, sy } = I.image; push("image", I, cx, cy, P, { src, w: r(iw), h: r(ih), rotation: r(rotation), ...(sy && { sy }) }); return; }
    if (I.run) {
      const R = I.run, fam = (R.font ?? "").split(",").map((f) => f.trim().replace(/^["']|["']$/g, "")), mine = [...Object.keys(FAMILIES), ...(d.fonts ?? []).map((f) => f.family)], font = fam.map((f) => mine.find((x) => x.toLowerCase() === f.toLowerCase())).find(Boolean) ?? "Inter";
      if (fam[0] && fam[0].toLowerCase() !== font.toLowerCase()) note(`text in ${fam[0]} is set in ${font} (add_font brings in your own)`);
      if (R.italic) note("italic text came in upright");
      const wt = { normal: 400, bold: 700, bolder: 700, lighter: 300 }[R.weight] ?? (+R.weight || 400), ls = parseFloat(R.ls) || 0;
      if (I.px < 4) note("text under 4 px was enlarged to 4");
      push("text", I, 0, 0, P, { text: R.text, size: r(Math.min(400, Math.max(4, I.px))), font, weight: wt, lineHeight: 1.2, letterSpacing: r(ls && (/em$/.test(R.ls) ? ls * I.px : ls * scaleOf(I.m))), align: { middle: "center", end: "right" }[R.anchor] ?? "left", rotation: r((Math.atan2(I.m[1], I.m[0]) * 180) / Math.PI), ...I.look });
      texts.push([layers.at(-1), I, P]);
      return;
    }
    if (!I.cmds) { const me = push("group", I, cx, cy, P, box); I.kids.forEach((K) => emit(K, me)); return; }
    const big = Math.max(1, (I.look.strokeWidth ?? 0) / 100); // a line past the 100 px limit: the layer is drawn smaller and scaled up
    const as = big === 1 && plain(I.cmds, I.b), here = move(I.cmds, [1 / big, 0, 0, 1 / big, -cx / big, -cy / big]);
    const parts = as ? [null] : I.clip ? [fromCmds(here)] : pieces(here, note);
    if (parts[0]?.length > MAX_D) return note("a very detailed clip was left out"), I.kids.forEach((K) => emit(K, P));
    const me = parts.map((data) => push(as?.type ?? "path", I, cx, cy, P, { ...I.look, ...box, ...(big > 1 && { scale: r(big), strokeWidth: 100 }), ...as, ...(data && { d: data }), ...(I.clip && { clip: true }) }))[0];
    I.kids?.forEach((K) => emit(K, me));
  };
  items.forEach((I) => emit(I, null));
  // text sits by its first letter's baseline in SVG, by its middle here: measured with the real font
  const probe = { ...d, layers };
  await loadFonts(expand(probe), getFont);
  for (const [L, I, P] of texts) {
    const lay = layoutText(probe, L), H = hull(points(toCmds(layoutText(probe, { ...L, text: "H" }).d))), up = Number.isFinite(H[1]) ? H : [0, 0, 0, L.size * 0.36], base = I.run.base, drop = /^(middle|central)$/.test(base) ? (up[1] + up[3]) / 2 : /hanging|before|top/.test(base ?? "") ? up[1] : up[3];
    const dx = L.align === "left" ? lay.w / 2 : L.align === "right" ? -lay.w / 2 : 0, th = Math.atan2(I.m[1], I.m[0]), c = Math.cos(th), s = Math.sin(th);
    (L.x = r(I.at[0] + c * dx + s * drop - (P?.x ?? 0))), (L.y = r(I.at[1] + s * dx - c * drop - (P?.y ?? 0))), (L.w = r(lay.w)), (L.h = r(lay.h));
  }
  return { layers, notes: [...counts].map(([s, n]) => (n > 1 ? `${s} (×${n})` : s)) };
}
// Too many shapes: join the ones that look the same into one path, wherever nothing drawn between them would end up on the wrong side.
function merge(items) {
  const out = [], apart = (a, b) => a[2] < b[0] || b[2] < a[0] || a[3] < b[1] || b[3] < a[1], key = (I) => I.cmds && !I.clip && !I.kids && !I.name && !I.blur && !I.look.strokeWidth && !I.look.fillType && I.a === 1 && I.look.fill;
  for (const I of items) {
    if (I.kids) I.kids = merge(I.kids);
    const same = key(I);
    let j = out.length - 1;
    if (same) for (; j >= 0; j--) { if (key(out[j]) === same && out[j].len + I.cmds.length < 180) break; const b = out[j].b, s = (out[j].look?.strokeWidth ?? 0) + 3 * (out[j].blur ?? 0); if (!apart([b[0] - s, b[1] - s, b[2] + s, b[3] + s], I.b)) { j = -1; break; } }
    if (same && j >= 0) { const J = out[j]; (J.cmds = [...J.cmds, ...I.cmds]), (J.len += I.cmds.length), (J.b = [Math.min(J.b[0], I.b[0]), Math.min(J.b[1], I.b[1]), Math.max(J.b[2], I.b[2]), Math.max(J.b[3], I.b[3])]); }
    else out.push(Object.assign(I, same && { len: I.cmds.length }));
  }
  return out;
}

// ---- a scene as JSON, the shape get_scene answers with: strict, so nothing is quietly changed ----
const SETTINGS = ["w", "h", "ch", "ui", "bg", "duration", "loop", "poster"];
export function fromDoc(src, d, shape) {
  const list = src?.layers ?? src?.layers_bottom_to_top;
  if (!Array.isArray(list)) throw new Error('The JSON needs a layers list, bottom to top: {"layers": [{"id", "type", "x", "y", …}]}');
  const seen = new Set(d.layers.map((L) => L.id)), bad = [];
  const layers = list.map((it, i) => { // {type, id, props} as in add_layers works too
    const { props, ...rest } = it ?? {}, L = { id: uid(), ...rest, ...shape(props ?? {}) }, id = String(L.id);
    if (L.keys && typeof L.keys === "object") L.keys = Object.fromEntries(Object.entries(L.keys).map(([p, ks]) => [p, Array.isArray(ks) ? [...ks].sort((a, b) => a?.t - b?.t) : ks]));
    if (seen.has(id)) bad.push(`layer ${i + 1}: there's already a layer "${id}"`);
    return seen.add(id), { ...L, id };
  });
  if (!d.layers.length) for (const k of SETTINGS) if (src[k] !== undefined) d[k] = src[k];
  for (const k of ["colors", "components"]) if (src[k]) d[k] = { ...d[k], ...src[k] };
  if (src.fonts) d.fonts = [...(d.fonts ?? []), ...src.fonts];
  // clean() is what every save goes through: anything it would change is a mistake to report, not to fix behind the agent's back
  const full = { ...d, layers: [...d.layers, ...layers] }, out = clean(full), made = new Map(out.layers.map((L) => [L.id, L]));
  const same = (a, b) => (a && typeof a === "object" ? (Array.isArray(a) ? Array.isArray(b) && a.length === b.length : b && typeof b === "object") && Object.keys(a).every((k) => same(a[k], b[k])) : a === b || (!a && !b)), show = (v) => (v === undefined ? "nothing" : JSON.stringify(v).slice(0, 60));
  for (const L of layers.slice(0, MAX_LAYERS)) {
    const M = made.get(L.id);
    if (!M) { bad.push(`${L.id}: no layer type ${show(L.type)}`); continue; }
    if (L.type === "instance" && !out.components?.[L.component]) bad.push(`${L.id}: no component ${show(L.component)} in this file`);
    if (L.parent && !made.has(L.parent)) bad.push(`${L.id}: no layer "${L.parent}" to attach it to`);
    else for (const p in L) if (!same(L[p], M[p])) bad.push(p in M ? `${L.id}.${p}: ${show(L[p])} isn't allowed (it would become ${show(M[p])})` : `${L.id}: a ${L.type} has no "${p}", or not this value`);
  }
  for (const k of SETTINGS) if (!d.layers.length && src[k] !== undefined && !same(src[k], out[k])) bad.push(`${k}: ${show(src[k])} isn't allowed (it would become ${show(out[k])})`);
  if (bad.length) throw new Error(`Nothing was imported. ${bad.length} thing${bad.length > 1 ? "s" : ""} to fix:\n${bad.slice(0, 25).map((b) => `- ${b}`).join("\n")}${bad.length > 25 ? `\n- and ${bad.length - 25} more` : ""}`);
  return { layers, notes: [] };
}
