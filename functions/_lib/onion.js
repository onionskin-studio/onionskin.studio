// onion_skin: the animator's onion skin, as numbers. Each moving layer's ghosts (where it is at evenly spaced frames) and the
// spacing between them (bunched = slow, spread = fast), read the way an animator reads them: where it's fastest (the ease),
// whether it passes its mark and comes back (overshoot), whether it travels in an arc, where it holds; then the choreography.
// From the keyframes at 60 fps, no rendering.
import { expand, matrix, at, alpha } from "../../core.js";

const FPS = 60, r1 = (v) => Math.round(v * 10) / 10, r2 = (v) => Math.round(v * 100) / 100;
const CH = { x: 1, y: 1, rotation: 1, scale: 100, sx: 100, sy: 100, opacity: 30, z: 1, rx: 1, ry: 1 }; // what a unit of each is worth, in px-ish
const nameOf = (D, L) => (L.of ? `${D.layers.find((x) => x.id === L.of)?.name ?? L.of} › ${L.name}` : L.name);

function skin(D, L, dur, from, to) {
  const props = Object.keys(L.keys ?? {}).filter((p) => CH[p] && L.keys[p].length > 1);
  if (!props.length) return null;
  const n = Math.max(2, Math.round((to - from) * FPS)), ts = [...Array(n + 1).keys()].map((k) => from + ((to - from) * k) / n);
  const val = (p, t) => at(L, p, t);
  // the window: from the first frame anything changes to the last
  const moving = (k) => props.some((p) => Math.abs(val(p, ts[k]) - val(p, ts[k - 1])) * CH[p] > 0.05);
  let a = 1; while (a <= n && !moving(a)) a++;
  let b = n; while (b >= 1 && !moving(b)) b--;
  if (a > b) return null;
  const t0 = ts[a - 1], t1 = ts[b], T = ts.slice(a - 1, b + 1);
  // per property: its own window, where it's fastest (the ease) and whether it passes its mark and comes back (overshoot)
  const read = (p) => {
    const r1 = CH[p] >= 30 ? (x) => Math.round(x * 1000) / 1000 : (x) => Math.round(x * 10) / 10; // scale and opacity live between 0 and ~1
    const vs = T.map((t) => val(p, t)), v = vs.slice(1).map((x, k) => Math.abs(x - vs[k])), vmax = Math.max(...v);
    if (!(vmax * CH[p] > 0.01)) return null;
    let i = 0; while (i < v.length && v[i] * CH[p] <= 0.05) i++;
    let j = v.length - 1; while (j > i && v[j] * CH[p] <= 0.05) j--;
    const w = v.slice(i, j + 1), peak = w.indexOf(vmax), mean = w.reduce((s, x) => s + x, 0) / w.length, sd = Math.sqrt(w.reduce((s, x) => s + (x - mean) ** 2, 0) / w.length);
    const beats = []; for (let k = 0, on = false; k < w.length; k++) { const go = w[k] > vmax * 0.15; if (go && !on) beats.push(k); on = go; }
    const q = w.length > 1 ? peak / (w.length - 1) : 0.5, from = vs[i], to = vs[j + 1], lo = Math.min(...vs), hi = Math.max(...vs);
    const o = { prop: p, from: r1(from), to: r1(to), ...((lo < Math.min(from, to) - 0.05 || hi > Math.max(from, to) + 0.05) && { range: [r1(lo), r1(hi)] }), window: [r2(T[i]), r2(T[j + 1])],
      speed: { peakAt: r2(T[i + peak + 1]), shape: beats.length > 2 ? `${beats.length} beats` : sd < 0.15 * mean ? "linear" : q < 0.3 ? "ease-out" : q > 0.7 ? "ease-in" : "ease-in-out" } };
    if (beats.length > 2) { // a cycle (a walk, a bob) or a wobble: its swings are the story. Shrinking swings settle; even ones keep going
      const ext = vs.filter((x, k) => k > 0 && k < vs.length - 1 && (x - vs[k - 1]) * (vs[k + 1] - x) < 0 && Math.abs(x - to) * CH[p] > 0.05), amps = ext.map((x) => r1(Math.abs(x - to)));
      o.swings = { count: amps.length, sizes: amps.slice(0, 8), settles: amps.length > 1 && amps.every((a, k) => k === 0 || a <= amps[k - 1] * 1.02) };
    }
    const dir = Math.abs(to - from) > (hi - lo) * 0.05 ? Math.sign(to - from) : 0, tr = Math.abs(to - from) || hi - lo, d = vs.slice(i, j + 2).map((x) => (x - to) * (dir || 1));
    const past = dir ? Math.max(...d) : 0, crosses = d.slice(1).filter((x, k) => Math.sign(x) !== Math.sign(d[k]) && Math.abs(x - d[k]) > tr * 0.01).length;
    if (dir && past > tr * 0.02) o.overshoot = { by: r1(past), wobbles: crosses };
    else if (!dir && !o.swings) { const far = Math.abs(hi - to) > Math.abs(lo - to) ? hi : lo; o.outAndBack = { to: r1(far), at: r2(T[vs.indexOf(far)]) }; } // out and back to where it was: a glance, a wave, a wobble
    return o;
  };
  const out = { layer: L.id, name: nameOf(D, L), window: [r2(t0), r2(t1)], moves: props.map(read).filter(Boolean) };
  // the main channel, for the ghosts' spacing: where it is, if it travels; else what changes most (an arm's swing, a fade)
  const here = (t) => (L.parent ? [val("x", t), val("y", t)] : (({ 4: x, 5: y }) => [x, y])(matrix(D, L, t))); // a part moves in its parent's space (a leg swings, the walk is the body's)
  const pos = T.map(here);
  const far = Math.max(...pos.map(([x, y]) => Math.hypot(x - pos[0][0], y - pos[0][1])));
  const travel = (p) => { const vs = T.map((t) => val(p, t)); return (Math.max(...vs) - Math.min(...vs)) * CH[p]; };
  const own = props.filter((p) => p !== "x" && p !== "y").sort((p, q) => travel(q) - travel(p))[0];
  const main = far >= 4 && !(own && travel(own) > far) ? "position" : own ?? "position", at2 = here;
  out.main = main;
  const rp = CH[main] >= 30 ? (x) => Math.round(x * 1000) / 1000 : r1;
  // ghosts: 8 evenly spaced frames across the window, and the spacing between them on the main channel (px for position)
  const G = 8, gt = [...Array(G + 1).keys()].map((k) => t0 + ((t1 - t0) * k) / G);
  out.ghosts = gt.map((t) => { const [x, y] = here(t); return { t: r2(t), x: r1(x), y: r1(y), ...(main !== "position" && { [main]: rp(val(main, t)) }), o: r2(alpha(D, L, t)) }; });
  out.spacing = gt.slice(1).map((t, k) => (main === "position" ? r1 : rp)(main === "position" ? Math.hypot(at2(t)[0] - at2(gt[k])[0], at2(t)[1] - at2(gt[k])[1]) : Math.abs(val(main, t) - val(main, gt[k]))));
  const v = T.slice(1).map((t, k) => (main === "position" ? Math.hypot(pos[k + 1][0] - pos[k][0], pos[k + 1][1] - pos[k][1]) : Math.abs(val(main, t) - val(main, T[k])) * CH[main]));
  if (main === "position") { const vmax = Math.max(...v), pk = v.indexOf(vmax), q = v.length > 1 ? pk / (v.length - 1) : 0.5; out.speed = { peakAt: r2(T[pk + 1]), pxPerFrame: r1(vmax) }; } // how fast it travels, at 60 fps
  // the path: an arc or a straight line (how far the middle bows off the line from start to end)
  const [A, B] = [pos[0], pos[pos.length - 1]], len = Math.hypot(B[0] - A[0], B[1] - A[1]);
  if (len > 4) { const dev = Math.max(...pos.map(([x, y]) => Math.abs((B[0] - A[0]) * (A[1] - y) - (A[0] - x) * (B[1] - A[1])) / len)); out.path = dev > Math.max(3, len * 0.08) ? { arc: r1(dev) } : "straight"; }
  // holds: still for a beat (0.15 s or more) inside the window
  const holds = []; for (let k = 0, h = null; k <= v.length; k++) { const still = k < v.length && v[k] < 0.05 && props.every((q) => Math.abs(val(q, T[k + 1]) - val(q, T[k])) * CH[q] < 0.05); if (still && h === null) h = k; if (!still && h !== null) { if (T[k] - T[h] >= 0.15) holds.push([r2(T[h]), r2(T[k])]); h = null; } }
  if (holds.length) out.holds = holds.slice(0, 6);
  return out;
}

// The whole scene (or one layer and what's attached to it), from..to seconds.
export function onionSkin(doc, { layer, ids, from = 0, to = doc.duration } = {}) { // ids: just these layers (what an edit changed) and their parts
  const D = expand(doc), want = ids ? new Set(ids) : layer && new Set([layer]), under = (L) => { if (!want) return true; for (let p = L, n = 0; p && n < 30; p = D.layers.find((x) => x.id === p.parent), n++) if (want.has(p.id)) return true; return false; };
  const layers = D.layers.filter((L) => L.type !== "camera" && !L.hidden && under(L)).map((L) => skin(D, L, doc.duration, from, to)).filter(Boolean).sort((p, q) => p.window[0] - q.window[0]);
  // choreography: who moves when; parts that start and stop on the very same frames move in lockstep (no overlapping action)
  const order = layers.map((s) => ({ layer: s.layer, start: s.window[0], end: s.window[1] }));
  const groups = new Map(); for (const o of order) { const k = `${o.start}-${o.end}`; groups.set(k, [...(groups.get(k) ?? []), o.layer]); }
  const lockstep = [...groups].filter(([k, ids]) => ids.length >= 3 && (k.split("-")[1] - k.split("-")[0]) < doc.duration * 0.9) // a cycle running the whole loop isn't lockstep.map(([k, ids]) => ({ window: k.split("-").map(Number), layers: ids.slice(0, 8), count: ids.length }));
  const starts = [...new Set(order.map((o) => o.start))].sort((a, b) => a - b), stagger = starts.slice(1).map((s, i) => r2(s - starts[i]));
  return { duration: doc.duration, loop: !!doc.loop, layers: layers.slice(0, 24), ...(layers.length > 24 && { more: layers.length - 24 }),
    choreography: { order: order.slice(0, 40), ...(stagger.length && { stagger }), ...(lockstep.length && { lockstep }) } };
}

export const ONION_SCHEMA = { type: "object", properties: {
  duration: { type: "number" }, loop: { type: "boolean" }, more: { type: "number" },
  layers: { type: "array", items: { type: "object", properties: {
    layer: { type: "string" }, name: { type: "string" }, window: { type: "array", items: { type: "number" }, description: "[first, last] second anything about it changes" },
    main: { type: "string", description: "what the ghosts' spacing is read on: position (px) if it travels, else the property that changes most" },
    moves: { type: "array", items: { type: "object" }, description: "each animated property: from, to, range (when it goes past them), window, speed {peakAt, shape: linear, ease-out (fast start), ease-in, ease-in-out or N beats (a cycle)}, overshoot {by, wobbles: times it crosses back}, outAndBack {to, at}: it ends where it started (a glance, a wave), swings {count, sizes (each swing's distance from where it ends), settles: the swings shrink}: a cycle or a wobble" },
    ghosts: { type: "array", items: { type: "object" }, description: "where it is at 9 evenly spaced frames across its window: x, y (on the canvas; a part attached to another, in its parent's space), the main property, opacity" },
    spacing: { type: "array", items: { type: "number" }, description: "change in the main property between ghosts: small = slow, large = fast" },
    path: { description: '"straight", or { arc: px the path bows off the straight line }' },
    holds: { type: "array", items: { type: "array", items: { type: "number" } }, description: "still stretches of 0.15 s or more, [from, to]" } } } },
  choreography: { type: "object", description: "order: each layer's start and end; stagger: gaps between successive starts; lockstep: 3+ layers that start and stop on the same frames" },
} };
