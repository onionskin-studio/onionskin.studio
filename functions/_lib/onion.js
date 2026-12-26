// onion_skin: the animator's onion skin, as numbers. Each moving layer's moves (split where it holds still), each with its ghosts (where it is at
// evenly spaced frames) and the spacing between them (bunched = slow, spread = fast), read the way an animator reads them: where it's fastest
// (the ease), whether it passes its mark and comes back (overshoot), whether it travels in an arc or a curvy path; then the choreography.
// A jump over within three frames is a cut, not a move, and in a loop the jump back to how it started is the reset. From the keyframes at 60 fps, no rendering.
import { expand, matrix, at, alpha } from "../../core.js";
import { layoutText } from "../../fonts.js";

const FPS = 60, HOLD = 0.15, r1 = (v) => Math.round(v * 10) / 10, r2 = (v) => Math.round(v * 100) / 100;
const CH = { x: 1, y: 1, rotation: 1, scale: 100, sx: 100, sy: 100, opacity: 30, z: 1, rx: 1, ry: 1, trimStart: 100, trimEnd: 100 }; // what a unit of each is worth, in px-ish
const nameOf = (D, L) => (L.of ? `${D.layers.find((x) => x.id === L.of)?.name ?? L.of} › ${L.name}` : L.name);

function skin(D, L, from, to, loop) {
  const props = Object.keys(L.keys ?? {}).filter((p) => CH[p] && L.keys[p].length > 1);
  if (!props.length) return null;
  const n = Math.max(2, Math.round((to - from) * FPS)), ts = [...Array(n + 1).keys()].map((k) => from + ((to - from) * k) / n);
  const val = (p, t) => at(L, p, t);
  // the runs of change (step k is ts[k-1] to ts[k]), joined across stills shorter than a hold: each run one move, or a cut if it's over within three frames (50 ms)
  const runs = [];
  for (let k = 1; k <= n; k++) if (props.some((p) => Math.abs(val(p, ts[k]) - val(p, ts[k - 1])) * CH[p] > 0.05)) { const r = runs.at(-1); if (r && ts[k - 1] - ts[r[1]] < HOLD) r[1] = k; else runs.push([k, k]); }
  if (!runs.length) return null;
  const start = Object.fromEntries(props.map((p) => [p, val(p, ts[0])])), cut = ([a, b]) => b - a < 3;
  const cuts = [], resets = []; let moves = [];
  for (const r of runs) {
    if (!cut(r)) { moves.push(r); continue; }
    const t0 = ts[r[0] - 1], t1 = ts[r[1]], ch = Object.fromEntries(props.filter((p) => Math.abs(val(p, t1) - val(p, t0)) * CH[p] > 0.05).map((p) => [p, [r1x(p, val(p, t0)), r1x(p, val(p, t1))]]));
    // in a loop, a jump back to where it started is the reset that lets the loop begin again, not a move
    if (loop && props.every((p) => Math.abs(val(p, t1) - start[p]) * CH[p] <= 0.5)) resets.push(r2(t1)); else cuts.push({ at: r2(t1), ...ch });
  }
  if (moves.length > 4) moves = [[moves[0][0], moves.at(-1)[1]]]; // many short moves (a twinkle, a cycle with pauses): read as one, its holds listed
  const real = [...moves.map(([a, b]) => [ts[a - 1], ts[b]]), ...cuts.map((c) => [c.at, c.at])];
  if (!real.length) return null;
  const out = { layer: L.id, name: nameOf(D, L), window: [r2(Math.min(...real.map((w) => w[0]))), r2(Math.max(...real.map((w) => w[1])))], moves: moves.map(([a, b]) => read(D, L, props, ts.slice(a - 1, b + 1), moves.length > 1 ? 4 : 8)) };
  if (cuts.length) out.cuts = cuts.slice(0, 6);
  if (resets.length) out.resets = resets;
  return out;
}
const r1x = (p, x) => (CH[p] >= 30 ? Math.round(x * 1000) / 1000 : r1(x)); // scale and opacity live between 0 and ~1

// One move, over the times T: each property's reading, then the ghosts and spacing on its main channel, its speed, its path and any holds.
function read(D, L, props, T, G) {
  const val = (p, t) => at(L, p, t);
  const line = T.map((t) => [val("x", t), val("y", t)]), way = curve(line), follows = props.includes("rotation") && heads(line, T.map((t) => val("rotation", t)));
  // per property: its own window, where it's fastest (the ease) and whether it passes its mark and comes back (overshoot)
  const prop = (p) => {
    const rp = (x) => r1x(p, x), vs = T.map((t) => val(p, t)), v = vs.slice(1).map((x, k) => Math.abs(x - vs[k])), vmax = Math.max(...v);
    if (!(vmax * CH[p] > 0.01)) return null;
    let i = 0; while (i < v.length && v[i] * CH[p] <= 0.05) i++;
    let j = v.length - 1; while (j > i && v[j] * CH[p] <= 0.05) j--;
    const w = v.slice(i, j + 1), peak = w.indexOf(vmax), mean = w.reduce((s, x) => s + x, 0) / w.length, sd = Math.sqrt(w.reduce((s, x) => s + (x - mean) ** 2, 0) / w.length);
    const beats = []; for (let k = 0, on = false; k < w.length; k++) { const go = w[k] > vmax * 0.15; if (go && !on) beats.push(k); on = go; }
    const q = w.length > 1 ? peak / (w.length - 1) : 0.5, from = vs[i], to = vs[j + 1], lo = Math.min(...vs), hi = Math.max(...vs);
    const o = { prop: p, from: rp(from), to: rp(to), ...((lo < Math.min(from, to) - 0.05 || hi > Math.max(from, to) + 0.05) && { range: [rp(lo), rp(hi)] }), window: [r2(T[i]), r2(T[j + 1])],
      speed: { peakAt: r2(T[i + peak + 1]), shape: beats.length > 2 ? `${beats.length} beats` : sd < 0.15 * mean ? "linear" : q < 0.3 ? "ease-out" : q > 0.7 ? "ease-in" : "ease-in-out" } };
    // on a curvy path, x and y going back and forth is the path itself, and a rotation that points along the way is steering: no swings or overshoot to read
    const onPath = p === "x" || p === "y", steers = p === "rotation" && follows;
    if ((onPath && way) || steers) { delete o.speed.shape; o[steers ? "follows" : "along"] = "path"; }
    else if (beats.length > 2) { // a cycle (a walk, a bob) or a wobble: its swings are the story. Shrinking swings settle; even ones keep going
      const ext = vs.filter((x, k) => k > 0 && k < vs.length - 1 && (x - vs[k - 1]) * (vs[k + 1] - x) < 0 && Math.abs(x - to) * CH[p] > 0.05), amps = ext.map((x) => rp(Math.abs(x - to)));
      o.swings = { count: amps.length, sizes: amps.slice(0, 8), settles: amps.length > 1 && amps.every((a, k) => k === 0 || a <= amps[k - 1] * 1.02) };
    }
    const dir = Math.abs(to - from) > (hi - lo) * 0.05 ? Math.sign(to - from) : 0, tr = Math.abs(to - from) || hi - lo, d = vs.slice(i, j + 2).map((x) => (x - to) * (dir || 1));
    const past = dir ? Math.max(...d) : 0, crosses = d.slice(1).filter((x, k) => Math.sign(x) !== Math.sign(d[k]) && Math.abs(x - d[k]) > tr * 0.01).length;
    if (dir && past > tr * 0.02 && !steers && (!onPath || (passed(line, i + d.indexOf(past)) && !(way && bend(line, i + d.indexOf(past)))))) o.overshoot = { by: rp(past), at: r2(T[i + d.indexOf(past)]), wobbles: crosses };
    // out and back to where it was: a glance, a wave, a wobble
    else if (!dir && !o.swings && !o.along && !steers) { const far = Math.abs(hi - to) > Math.abs(lo - to) ? hi : lo; o.outAndBack = { to: rp(far), at: r2(T[vs.indexOf(far)]) }; }
    return o;
  };
  const out = { window: [r2(T[0]), r2(T.at(-1))], props: props.map(prop).filter(Boolean) };
  // the main channel, for the ghosts' spacing: where it is, if it travels; else what changes most (an arm's swing, a fade)
  // a part moves in its parent's space (a leg swings, the walk is the body's)
  const here = (t) => (L.parent || L.type === "camera" ? [val("x", t), val("y", t)] : (({ 4: x, 5: y }) => [x, y])(matrix(D, L, t))); // a camera: where it looks
  const pos = T.map(here);
  const far = Math.max(...pos.map(([x, y]) => Math.hypot(x - pos[0][0], y - pos[0][1])));
  const travel = (p) => { const vs = T.map((t) => val(p, t)); return (Math.max(...vs) - Math.min(...vs)) * CH[p]; };
  const own = props.filter((p) => p !== "x" && p !== "y").sort((p, q) => travel(q) - travel(p))[0];
  const main = far >= 4 && !(own && travel(own) > far) ? "position" : own ?? "position";
  out.main = main;
  const rp = (x) => r1x(main, x);
  // ghosts: evenly spaced frames across the move (9, or 5 each when it has several moves), and the spacing between them on the main channel (px for position)
  const gt = [...Array(G + 1).keys()].map((k) => T[0] + ((T.at(-1) - T[0]) * k) / G);
  out.ghosts = gt.map((t) => { const [x, y] = here(t); return { t: r2(t), x: r1(x), y: r1(y), ...(main !== "position" && { [main]: rp(val(main, t)) }), o: r2(alpha(D, L, t)) }; });
  out.spacing = gt.slice(1).map((t, k) => (main === "position" ? r1(Math.hypot(here(t)[0] - here(gt[k])[0], here(t)[1] - here(gt[k])[1])) : rp(Math.abs(val(main, t) - val(main, gt[k])))));
  const v = T.slice(1).map((t, k) => (main === "position" ? Math.hypot(pos[k + 1][0] - pos[k][0], pos[k + 1][1] - pos[k][1]) : Math.abs(val(main, t) - val(main, T[k])) * CH[main]));
  // how fast it travels, at 60 fps
  if (main === "position") { const vmax = Math.max(...v), pk = v.indexOf(vmax); out.speed = { peakAt: r2(T[pk + 1]), pxPerFrame: r1(vmax) }; }
  // the path: an arc or a straight line (how far the middle bows off the line from start to end)
  const [A, B] = [pos[0], pos.at(-1)], len = Math.hypot(B[0] - A[0], B[1] - A[1]);
  if (way) out.path = way;
  else if (len > 4) { const dev = Math.max(...pos.map(([x, y]) => Math.abs((B[0] - A[0]) * (A[1] - y) - (A[0] - x) * (B[1] - A[1])) / len)); out.path = dev > Math.max(3, len * 0.08) ? { arc: r1(dev) } : "straight"; }
  // holds: still for a beat (0.15 s or more) inside the move (only when many short moves are read as one)
  const holds = []; for (let k = 0, h = null; k <= v.length; k++) { const still = k < v.length && v[k] < 0.05 && props.every((q) => Math.abs(val(q, T[k + 1]) - val(q, T[k])) * CH[q] < 0.05); if (still && h === null) h = k; if (!still && h !== null) { if (T[k] - T[h] >= HOLD) holds.push([r2(T[h]), r2(T[k])]); h = null; } }
  if (holds.length) out.holds = holds.slice(0, 6);
  return out;
}

const angle = (u, w) => Math.abs(Math.atan2(u[0] * w[1] - u[1] * w[0], u[0] * w[0] + u[1] * w[1])) * 180 / Math.PI;
// going round a bend at step k, not back the way it came
const bend = (P, k) => { const a = P[Math.max(0, k - 3)], b = P[Math.min(P.length - 1, k + 3)]; return angle([P[k][0] - a[0], P[k][1] - a[1]], [b[0] - P[k][0], b[1] - P[k][1]]) < 145; };
// A curvy path (a loop, a circle, a winding flight): both x and y turn back mid-flight, where the layer keeps going round the bend instead of
// reversing. Its length and how far it turns in all; null for a line, an arc, or a wobble back and forth along one.
function curve(P) {
  const size = Math.max(...[0, 1].map((c) => Math.max(...P.map((p) => p[c])) - Math.min(...P.map((p) => p[c]))));
  if (size < 4) return null;
  const bends = (c) => { // the turns back on this axis worth 15% of the path, where it doesn't just reverse
    const ks = []; let dir = 0, k0 = 0;
    for (let k = 1; k < P.length; k++) { const d = P[k][c] - P[k0][c]; if (dir ? d * dir > 0 : Math.abs(d) > size * 0.15) { dir = Math.sign(d); k0 = k; } else if (dir && -d * dir > size * 0.15) { ks.push(k0); dir = -dir; k0 = k; } }
    return ks.some((k) => bend(P, k));
  };
  if (!bends(0) || !bends(1)) return null;
  const S = P.slice(1).map((p, k) => [p[0] - P[k][0], p[1] - P[k][1]]).filter((s) => Math.hypot(...s) > 0.05);
  return { curve: Math.round(S.reduce((n, s) => n + Math.hypot(...s), 0)), turns: Math.round(S.slice(1).reduce((n, s, k) => n + angle(S[k], s), 0)) };
}
// An overshoot goes past where it ends up, so by step k it has been near there already (a hop onto a ledge hasn't: its top is the path).
function passed(P, k) {
  const B = P.at(-1), off = Math.hypot(P[k][0] - B[0], P[k][1] - B[1]);
  return P.slice(1, k + 1).some((q, i) => { const p = P[i], u = [q[0] - p[0], q[1] - p[1]], f = Math.min(1, Math.max(0, ((B[0] - p[0]) * u[0] + (B[1] - p[1]) * u[1]) / (u[0] ** 2 + u[1] ** 2 || 1))); return Math.hypot(p[0] + f * u[0] - B[0], p[1] + f * u[1] - B[1]) < off / 2; });
}
// Whether the rotation R points along the way (a plane, a fish, a car): the angle between them hardly changes while the heading does.
function heads(P, R) {
  const S = P.slice(1).map((p, k) => [p[0] - P[k][0], p[1] - P[k][1], (R[k] + R[k + 1]) / 2]), top = Math.max(...S.map((s) => Math.hypot(s[0], s[1])));
  if (top < 0.5) return false;
  const G = S.filter((s) => Math.hypot(s[0], s[1]) > top * 0.1).map((s) => [Math.atan2(s[1], s[0]), (s[2] * Math.PI) / 180]);
  // how close together a set of angles is, 0 to 1
  const tight = (A) => Math.hypot(A.reduce((n, a) => n + Math.cos(a), 0), A.reduce((n, a) => n + Math.sin(a), 0)) / A.length;
  return tight(G.map(([h]) => h)) < 0.9 && tight(G.map(([h, a]) => h - a)) > 0.97;
}

// The whole scene (or one layer and what's attached to it), from..to seconds. ids: just these layers (what an edit changed; a copy with its parts).
export function onionSkin(doc, { layer, ids, from = 0, to = doc.duration } = {}) {
  const D = expand(doc), under = (L) => { if (ids) return ids.some((id) => L.id === id || L.id.startsWith(id + "/")); if (!layer) return true; for (let p = L, n = 0; p && n < 30; p = D.layers.find((x) => x.id === p.parent), n++) if (p.id === layer) return true; return false; };
  const loop = !!doc.loop && from <= 0 && to >= doc.duration;
  const layers = D.layers.filter((L) => !L.hidden && under(L)).map((L) => skin(D, L, from, to, loop)).filter(Boolean).sort((p, q) => p.window[0] - q.window[0]);
  // text animation (textAnim): each entrance or exit as its groups, the time each takes and the gap between their starts
  const texts = D.layers.filter((L) => !L.hidden && under(L) && L.type === "text" && L.textAnim?.length).flatMap((L) => {
    const G = layoutText(D, L).glyphs ?? [];
    return L.textAnim.filter((a) => a.at < to && a.at + a.dur > from).map((a) => {
      const n = new Set(G.map((g, j) => (a.by === "letter" ? j : a.by === "word" ? `${g.line}:${g.word}` : g.line))).size, each = a.dur * a.overlap;
      return { layer: L.id, name: L.name, [a.dir === "in" ? "enters" : "leaves"]: `by ${a.by}, ${{ ltr: "left to right", rtl: "right to left", center: "from the centre", random: "in random order" }[a.order]}`, window: [r2(a.at), r2(a.at + a.dur)], groups: n,
        each: r2(each), stagger: n > 1 ? r2((a.dur - each) / (n - 1)) : 0, ease: a.ease, does: [a.move && `moves ${a.move} ${a.distance}px`, a.fade && "fades", a.scale !== 1 && `scales from ${a.scale}`, a.rotate && `turns ${a.rotate}°`, a.blur && `blurs ${a.blur}px`].filter(Boolean).join(", ") || "nothing (no move, fade, scale, turn or blur)" };
    });
  });
  // choreography: who moves when; parts that start and stop on the very same frames move in lockstep (no overlapping action)
  const order = [...layers.map((s) => ({ layer: s.layer, start: s.window[0], end: s.window[1] })), ...texts.map((x) => ({ layer: x.layer, start: x.window[0], end: x.window[1] }))].sort((a, b) => a.start - b.start);
  const groups = new Map(); for (const o of order) { const k = `${o.start}-${o.end}`; groups.set(k, [...(groups.get(k) ?? []), o.layer]); }
  // a cycle running the whole loop isn't lockstep
  const lockstep = [...groups].filter(([k, ids]) => ids.length >= 3 && k.split("-")[1] - k.split("-")[0] < doc.duration * 0.9).map(([k, ids]) => ({ window: k.split("-").map(Number), layers: ids.slice(0, 8), count: ids.length }));
  const starts = [...new Set(order.map((o) => o.start))].sort((a, b) => a - b), stagger = starts.slice(1).map((s, i) => r2(s - starts[i]));
  return { duration: doc.duration, loop: !!doc.loop, layers: layers.slice(0, 24), ...(layers.length > 24 && { more: layers.length - 24 }), ...(texts.length && { text: texts.slice(0, 24) }),
    choreography: { order: order.slice(0, 40), ...(stagger.length && { stagger: stagger.slice(0, 40) }), ...(lockstep.length && { lockstep }) } };
}

export const ONION_SCHEMA = { type: "object", properties: {
  duration: { type: "number" }, loop: { type: "boolean" }, more: { type: "number" },
  layers: { type: "array", items: { type: "object", properties: {
    layer: { type: "string" }, name: { type: "string" }, window: { type: "array", items: { type: "number" }, description: "[first, last] second it moves (cuts count, the loop's reset doesn't)" },
    moves: { type: "array", items: { type: "object", properties: {
      window: { type: "array", items: { type: "number" } },
      props: { type: "array", items: { type: "object" }, description: "each animated property: from, to, range (when it goes past them), window, speed {peakAt, shape: linear, ease-out (fast start), ease-in, ease-in-out or N beats (a cycle)}, overshoot {by, at, wobbles: times it crosses back}, outAndBack {to, at}: it ends where it started (a glance, a wave), swings {count, sizes (each swing's distance from where it ends), settles: the swings shrink}: a cycle or a wobble. along: \"path\": x or y going round a curvy path (see path), and follows: \"path\": a rotation that points along the way; neither is an overshoot or a wobble to fix" },
      main: { type: "string", description: "what the ghosts' spacing is read on: position (px) if it travels, else the property that changes most" },
      ghosts: { type: "array", items: { type: "object" }, description: "where it is at 9 evenly spaced frames across the move (5 when the layer has several): x, y (on the canvas; a part attached to another, in its parent's space), the main property, opacity" },
      spacing: { type: "array", items: { type: "number" }, description: "change in the main property between ghosts: small = slow, large = fast" },
      speed: { type: "object", description: "position moves: peakAt (s) and pxPerFrame at 60 fps" },
      path: { description: '"straight", or { arc: px the path bows off the straight line }, or for a curvy path (a loop, a circle, a winding flight) { curve: its length in px, turns: degrees it turns in all, 360 for one loop }' },
      holds: { type: "array", items: { type: "array", items: { type: "number" } }, description: "still stretches of 0.15 s or more, [from, to] (many short moves read as one)" } } },
      description: "each move: a stretch of change, split from the next where it holds still 0.15 s or more" },
    cuts: { type: "array", items: { type: "object" }, description: "jumps over within three frames, 50 ms (a pop in, a cut): at, and each property's [before, after]" },
    resets: { type: "array", items: { type: "number" }, description: "in a loop, when it jumps back to how it started (the reset, not a move)" } } } },
  text: { type: "array", items: { type: "object" }, description: "text animation (textAnim): each entrance (enters) or exit (leaves): how it splits, window, groups (how many letters, words or lines), each (s one group takes), stagger (s between starts), ease and what each group does" },
  choreography: { type: "object", description: "order: each layer's start and end; stagger: gaps between successive starts; lockstep: 3+ layers that start and stop on the same frames ({window, layers, count})" },
} };
