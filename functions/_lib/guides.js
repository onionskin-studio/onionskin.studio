// Smart guides for the agent: what Figma's red lines tell a designer, as numbers. Worked out from the layers' geometry
// (real text metrics, auto layout, copies unpacked), no rendering, so an edit can answer with them instead of a picture.
import { expand, matrix, box } from "../../core.js";
import { layoutText } from "../../fonts.js";

const NEAR = 6; // px: closer than this but not equal reads as a mistake, not a choice
const r1 = (v) => Math.round(v * 10) / 10;

// Every layer's box on the canvas at time t ([x0, y0, x1, y1], a group or copy the union of its parts), and the unpacked doc.
export function rects(doc, t = 0) {
  const D = expand(doc.ch > doc.h ? { ...doc, flat: true } : doc), by = new Map(D.layers.map((L) => [L.id, L])), R = new Map();
  const grow = (id, b) => { const o = R.get(id); R.set(id, o ? [Math.min(o[0], b[0]), Math.min(o[1], b[1]), Math.max(o[2], b[2]), Math.max(o[3], b[3])] : b); }, own = new Map();
  for (const K of D.layers) {
    if (["group", "instance", "camera"].includes(K.type) || K.hidden || K.blur > 0) continue; // a blurred layer (a shadow, a glow) has no edge anyone lines up
    const m = matrix(D, K, t), T = K.type === "text" && layoutText(D, K), [a, b, c, d] = box(K, t, T ? T.w : K.w, T ? T.h : K.h), xs = [], ys = [];
    for (const [u, v] of [[a, b], [c, b], [c, d], [a, d]]) xs.push(m[0] * u + m[2] * v + m[4]), ys.push(m[1] * u + m[3] * v + m[5]);
    own.set(K.id, [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)]);
  }
  for (const [id, q0] of own) { // what a clipping layer masks is only as big as the mask
    let q = q0;
    for (let p = by.get(by.get(id).parent), n = 0; p && n < 30; p = by.get(p.parent), n++) { const c = p.clip && own.get(p.id); if (c) q = [Math.max(q[0], c[0]), Math.max(q[1], c[1]), Math.min(q[2], c[2]), Math.min(q[3], c[3])]; }
    if (q[2] < q[0] || q[3] < q[1]) continue;
    for (let p = by.get(id), n = 0; p && n < 30; p = by.get(p.parent), n++) grow(p.id, q);
  }
  return { D, by, R };
}

const EDGES = { x: [["left", 0], ["centerX", 0.5], ["right", 1]], y: [["top", 0], ["centerY", 0.5], ["bottom", 1]] };
const at = (b, ax, f) => (ax === "x" ? b[0] + (b[2] - b[0]) * f : b[1] + (b[3] - b[1]) * f);
const span = (b, ax) => (ax === "x" ? b[2] - b[0] : b[3] - b[1]), MIN = 12; // a part thinner than this on an axis (a stripe, a glyph) has no edges worth lining up there
const same = (a, b) => a && b && a.every((v, i) => Math.abs(v - b[i]) < 0.5);
const overlapShare = (a, b) => { const w = Math.min(a[2], b[2]) - Math.max(a[0], b[0]), h = Math.min(a[3], b[3]) - Math.max(a[1], b[1]); return w > 0 && h > 0 ? (w * h) / Math.max(1, Math.min(span(a, "x") * span(a, "y"), span(b, "x") * span(b, "y"))) : 0; };
const contains = (a, b) => a[0] <= b[0] + 0.5 && a[1] <= b[1] + 0.5 && a[2] >= b[2] - 0.5 && a[3] >= b[3] - 0.5;

// One layer's guides: its box, where it sits in its parent, near misses with its neighbours, gaps, uneven rhythm, problems.
export function guide(doc, G, id) {
  const { D, by, R } = G, L = by.get(id), b = R.get(id);
  if (!L || !b) return null;
  const P = L.parent && by.get(L.parent), pb = P && R.get(P.id), out = { layer: id, name: L.name, box: { x: r1(b[0]), y: r1(b[1]), w: r1(b[2] - b[0]), h: r1(b[3] - b[1]) } };
  if (pb && P.type !== "group" && contains(pb, b)) { // a group is just its parts' union: no padding to speak of
    out.inParent = { parent: P.id, pad: [b[1] - pb[1], pb[2] - b[2], pb[3] - b[3], b[0] - pb[0]].map(r1), dx: r1((b[0] + b[2] - pb[0] - pb[2]) / 2), dy: r1((b[1] + b[3] - pb[1] - pb[3]) / 2), ...(!D.layers.some((K) => K.id !== id && K.parent === L.parent && !K.hidden && R.get(K.id)) && { only: true }) }; // only: nothing else in it (a label in its button), so it's meant to be centred
  }
  // neighbours: the layers beside it (same parent), not the ones it sits on or that sit on it
  const sib = D.layers.filter((K) => K.id !== id && (K.parent || "") === (L.parent || "") && K.type !== "camera" && !K.hidden && R.get(K.id)).map((K) => [K, R.get(K.id)]).filter(([, s]) => !contains(s, b) && !contains(b, s));
  const miss = [], ax2 = { x: "y", y: "x" };
  for (const [K, s] of sib) for (const ax of ["x", "y"]) {
    const o = ax2[ax], apart = Math.max(at(s, o, 0) - at(b, o, 1), at(b, o, 0) - at(s, o, 1)); // how far apart across the axis: guides only to what's nearby
    if (span(b, ax) < MIN || span(s, ax) < MIN || apart > 160 || overlapShare(b, s) > 0.5) continue; // layered ones (a label on its pill) aren't neighbours
    const offs = EDGES[ax].map(([e, f]) => [e, at(b, ax, f) - at(s, ax, f)]);
    if (offs.some(([, o]) => Math.abs(o) < 0.5)) continue; // lined up by one edge or the centre already: the others differ only by size
    for (const [e, off] of offs) if (Math.abs(off) >= 1 && Math.abs(off) <= NEAR) miss.push({ with: K.id, edge: e, off: r1(off) });
  }
  for (const ax of ["x", "y"]) { // a centre line two or more neighbours share (a centred hero): off it by a little is a slip
    const o = ax2[ax], lines = new Map(), boxOf = Object.fromEntries(sib.map(([K, s]) => [K.id, s]));
    for (const [K, s] of sib) if (span(s, ax) >= MIN && span(s, ax) < (ax === "x" ? doc.w : doc.ch || doc.h) * 0.98) { const c = Math.round(at(s, ax, 0.5) * 2) / 2; lines.set(c, [...(lines.get(c) ?? []), K.id]); }
    // side by side with others (two buttons in a row): it's the row that's centred, not each
    const row = [b, ...sib.map(([, s]) => s).filter((s) => at(s, o, 0) < at(b, o, 1) && at(s, o, 1) > at(b, o, 0) && span(s, ax) < (ax === "x" ? doc.w : doc.ch || doc.h) * 0.98)];
    const u = row.reduce((p, q) => [Math.min(p[0], q[0]), Math.min(p[1], q[1]), Math.max(p[2], q[2]), Math.max(p[3], q[3])]), c = at(u, ax, 0.5);
    const covers = (ids) => { const m = ids.map((id) => boxOf[id]); return Math.min(...m.map((s) => at(s, ax, 0))) <= at(u, ax, 0) + 1 && Math.max(...m.map((s) => at(s, ax, 1))) >= at(u, ax, 1) - 1; }; // the line's layers span over it: it's in their column
    const best = [...lines].filter(([v, ids]) => ids.length >= 2 && covers(ids) && Math.abs(c - v) >= 1 && Math.abs(c - v) <= (ax === "x" ? 160 : 2 * NEAR)).sort((p, q) => Math.abs(c - p[0]) - Math.abs(c - q[0]))[0];
    const edged = sib.some(([, s]) => Math.abs(at(s, ax, 0) - at(u, ax, 0)) < 0.5 || Math.abs(at(s, ax, 1) - at(u, ax, 1)) < 0.5); // lined up by an edge instead: left-aligned, not centred
    if (best && !edged && ![...lines].some(([v, ids]) => ids.length >= 2 && Math.abs(c - v) < 1)) miss.push({ with: best[1].slice(0, 3).join(","), edge: ax === "x" ? "centerX" : "centerY", off: r1(c - best[0]), line: best[0], ...(row.length > 1 && { asRow: true }) });
  }
  if (miss.length) out.nearMiss = miss.sort((p, q) => Math.abs(p.off) - Math.abs(q.off)).slice(0, 4);
  const gap = (dir) => { // to the nearest neighbour on that side whose span overlaps it
    let best = null;
    for (const [K, s] of sib) {
      const ov = dir === "left" || dir === "right" ? s[1] < b[3] && s[3] > b[1] : s[0] < b[2] && s[2] > b[0];
      const g = { left: b[0] - s[2], right: s[0] - b[2], up: b[1] - s[3], down: s[1] - b[3] }[dir];
      if (ov && g >= 0 && (!best || g < best.gap)) best = { with: K.id, gap: r1(g) };
    }
    return best;
  };
  const gaps = Object.fromEntries(["left", "right", "up", "down"].map((d) => [d, gap(d)]).filter(([, g]) => g));
  if (Object.keys(gaps).length) out.gaps = gaps;
  const rhythm = [];
  for (const ax of ["x", "y"]) { // a row (same top) or column (same left) of 3+ with it: are the gaps one size?
    const i0 = ax === "x" ? 1 : 0, line = [[L, b], ...sib].filter(([, s]) => Math.abs(s[i0] - b[i0]) <= 2).sort((p, q) => p[1][ax === "x" ? 0 : 1] - q[1][ax === "x" ? 0 : 1]);
    if (line.length < 3) continue;
    const gs = line.slice(1).map(([, s], i) => r1(ax === "x" ? s[0] - line[i][1][2] : s[1] - line[i][1][3]));
    if (gs.some((g) => g < 0) || Math.max(...gs) - Math.min(...gs) < 0.5 || Math.max(...gs) - Math.min(...gs) > 8) continue; // gaps far apart are a choice (sections), nearly equal ones a slip
    const mode = gs.toSorted((p, q) => gs.filter((g) => g === q).length - gs.filter((g) => g === p).length)[0];
    rhythm.push({ axis: ax === "x" ? "row" : "column", layers: line.map(([K]) => K.id), gaps: gs, odd: gs.findIndex((g) => g !== mode) });
  }
  if (rhythm.length) out.rhythm = rhythm;
  const issues = [];
  if (pb && P.type !== "group" && !contains(pb, b)) issues.push({ kind: "overflow", of: P.id, by: r1(Math.max(pb[0] - b[0], b[2] - pb[2], pb[1] - b[1], b[3] - pb[3])) });
  const off = Math.max(-b[0], -b[1], b[2] - doc.w, b[3] - (doc.ch || doc.h)); // a scrolling page is ch tall
  if (off > 0.5) issues.push({ kind: "offFrame", by: r1(off) });
  for (const [K, s] of sib) if (span(b, "x") >= MIN && span(b, "y") >= MIN && span(s, "x") >= MIN && span(s, "y") >= MIN) { const w = Math.min(b[2], s[2]) - Math.max(b[0], s[0]), h = Math.min(b[3], s[3]) - Math.max(b[1], s[1]); if (w >= 1 && h >= 1 && Math.min(w, h) <= 2 * NEAR && !(L.type === "text" && K.type === "text" && h < 3)) issues.push({ kind: "overlap", with: K.id, by: r1(Math.min(w, h)) }); }
  if (issues.length) out.issues = issues.slice(0, 4);
  return out;
}

const worth = (g) => g && (g.nearMiss || g.rhythm || g.issues || (g.inParent?.only && (Math.abs(g.inParent.dx) >= 0.5 && Math.abs(g.inParent.dx) <= NEAR || Math.abs(g.inParent.dy) >= 0.5 && Math.abs(g.inParent.dy) <= NEAR)));
const wrapper = (G, K) => same(G.R.get(K.id), G.R.get(K.parent)); // a copy's own root: the same box as the copy
// After an edit: the layers it changed (or added) and their parts (through a copy's root), ids as in the doc.
export function guidesFor(doc, ids, t = 0) {
  const G = rects(doc, t), all = new Set(ids);
  for (let n = 0; n < 2; n++) for (const K of G.D.layers) if (all.has(K.parent) && (n === 0 || wrapper(G, G.by.get(K.parent)))) all.add(K.id);
  return [...all].filter((id) => !wrapper(G, G.by.get(id) ?? {})).map((id) => guide(doc, G, id)).filter(Boolean).slice(0, 12);
}
// check_layout: every layer in the frame with something worth fixing.
export const checkLayout = (doc, t = 0) => { const G = rects(doc, t); return G.D.layers.map((K) => K.type !== "camera" && !wrapper(G, K) && guide(doc, G, K.id)).filter(worth).slice(0, 40); };

// Snap: a near miss (or a near-centre in its parent) moved onto the guide, for a layer whose position isn't animated and isn't turned.
export function snapMoves(doc, gs) {
  const moves = [];
  for (const g of gs) {
    const L = doc.layers.find((x) => x.id === g.layer);
    if (!L || L.keys?.x?.length || L.keys?.y?.length || L.rotation || (L.parent && doc.layers.find((x) => x.id === L.parent)?.flow)) continue;
    let dx = 0, dy = 0, to = {};
    const c = g.inParent;
    if (c && Math.abs(c.dx) >= 0.5 && Math.abs(c.dx) <= NEAR && Math.abs(c.pad[1] - c.pad[3]) <= 2 * NEAR) (dx = -c.dx), (to.x = `centre of ${c.parent}`);
    if (c && Math.abs(c.dy) >= 0.5 && Math.abs(c.dy) <= NEAR && Math.abs(c.pad[0] - c.pad[2]) <= 2 * NEAR) (dy = -c.dy), (to.y = `centre of ${c.parent}`);
    for (const m of g.nearMiss ?? []) { const ax = /left|right|centerX/.test(m.edge) ? "x" : "y"; if (!to[ax]) ax === "x" ? (dx = -m.off) : (dy = -m.off), (to[ax] = `${m.edge} of ${m.with}`); }
    if (dx || dy) moves.push({ layer: L.id, dx: r1(dx), dy: r1(dy), to });
  }
  return moves;
}

export const GUIDE_SCHEMA = { type: "object", properties: {
  layer: { type: "string" }, name: { type: "string" },
  box: { type: "object", description: "on the canvas, px", properties: { x: { type: "number" }, y: { type: "number" }, w: { type: "number" }, h: { type: "number" } } },
  inParent: { type: "object", description: "pad: [top, right, bottom, left] inside the parent; dx/dy: its centre minus the parent's (0 = centred)", properties: { parent: { type: "string" }, pad: { type: "array", items: { type: "number" } }, dx: { type: "number" }, dy: { type: "number" } } },
  nearMiss: { type: "array", description: `an edge or centre within ${NEAR}px of a neighbour's but not on it, or up to 160px off a vertical centre line (12px off a horizontal one) two or more neighbours share (line: where it is; asRow: it and what's beside it are off together, move them as one); off: how far (move by -off to align)`, items: { type: "object", properties: { with: { type: "string" }, edge: { type: "string" }, off: { type: "number" } } } },
  gaps: { type: "object", description: "to the nearest neighbour on each side, px", additionalProperties: { type: "object", properties: { with: { type: "string" }, gap: { type: "number" } } } },
  rhythm: { type: "array", description: "a row or column of 3+ whose gaps differ; odd: the index of the gap that's off", items: { type: "object", properties: { axis: { type: "string" }, layers: { type: "array", items: { type: "string" } }, gaps: { type: "array", items: { type: "number" } }, odd: { type: "number" } } } },
  issues: { type: "array", description: "overflow (past its parent), offFrame, overlap (with a neighbour); by: px", items: { type: "object", properties: { kind: { type: "string" }, with: { type: "string" }, of: { type: "string" }, by: { type: "number" } } } },
} };
