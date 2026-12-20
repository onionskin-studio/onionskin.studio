// Onionskin: a small animation editor (layers, keyframes, easings) whose agent critiques the motion.
import { FPS, PROPS, FILL_TYPES, PATH, clamp, easeOf, EASE_LIST, layer, demo, clean, at, matrix, box, grad, toCmds, fromCmds, anchors, insertPoint, deletePoint, curvePoint, SUPABASE_URL, SUPABASE_KEY } from "/core.js?v=6";
import { createClient } from "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.120.1/+esm";
const $ = (s) => document.querySelector(s);
let doc = clean(JSON.parse(localStorage.getItem("onionskin:doc") || "null")) ?? demo();
let sel = null, selKey = null, T = 0, playing = false, pe = null; // pe: editing a path's points { id, n: the selected anchor or -1 }
const cur = () => doc.layers.find((L) => L.id === sel);

// ---- drawing ----
const imgs = new Map(), textBox = new WeakMap(), dims = (L) => (L.type === "text" && textBox.get(L)) || [L.w, L.h];
const img = (src) => { let i = imgs.get(src); if (!i) { i = new Image(); i.onload = () => paint(); i.src = src; imgs.set(src, i); } return i; };
const lbox = (L, t) => box(L, t, ...dims(L)); // [x0, y0, x1, y1] in the layer's own coordinates
function shape(L, t) { // rect, ellipse and path as one Path2D in the layer's own coordinates
  if (L.type === "path") return new Path2D(at(L, "d", t));
  const p = new Path2D();
  L.type === "ellipse" ? p.ellipse(0, 0, L.w / 2, L.h / 2, 0, 0, 2 * Math.PI) : p.roundRect(-L.w / 2, -L.h / 2, L.w, L.h, Math.min(L.radius, Math.abs(L.w) / 2, Math.abs(L.h) / 2));
  return p;
}
function draw(g, t, s = 1, ghost) {
  g.setTransform(s, 0, 0, s, 0, 0);
  if (!ghost) (g.fillStyle = doc.bg), g.fillRect(0, 0, doc.w, doc.h);
  for (const L of doc.layers) {
    if (L.hidden) continue;
    g.save();
    const m = matrix(doc, L, t);
    g.transform(...m);
    g.globalAlpha = clamp(at(L, "opacity", t), 0, 1) * (ghost ?? 1);
    if (L.blur > 0) g.filter = `blur(${L.blur * s * Math.sqrt(Math.abs(m[0] * m[3] - m[1] * m[2]))}px)`; // filters work in device pixels
    (g.fillStyle = at(L, "fill", t)), (g.strokeStyle = L.stroke), (g.lineWidth = L.strokeWidth), (g.lineJoin = g.lineCap = "round");
    if (L.type === "text") {
      (g.font = `700 ${L.size}px system-ui, sans-serif`), (g.textAlign = "center"), (g.textBaseline = "middle");
      textBox.set(L, [Math.ceil(g.measureText(L.text).width) || 10, Math.round(L.size * 1.2)]); // measured, never saved
      if (L.fillType !== "none") g.fillText(L.text, 0, 0);
      if (L.strokeWidth > 0) g.strokeText(L.text, 0, 0);
    } else if (L.type === "image") {
      const i = L.src && img(L.src);
      if (i?.complete && i.naturalWidth) g.drawImage(i, -L.w / 2, -L.h / 2, L.w, L.h);
    } else {
      const p = shape(L, t);
      if (L.fillType === "linear" || L.fillType === "radial") { // the gradient in the box's 0-1 units, as SVG's objectBoundingBox does
        const [x0, y0, x1, y1] = lbox(L, t), w = x1 - x0 || 1, h = y1 - y0 || 1, G = grad(L), u = new Path2D();
        const gr = L.fillType === "linear" ? g.createLinearGradient(G.x1, G.y1, G.x2, G.y2) : g.createRadialGradient(G.cx, G.cy, 0, G.cx, G.cy, G.r);
        gr.addColorStop(0, at(L, "fill", t)), gr.addColorStop(1, L.fill2), u.addPath(p, new DOMMatrix([1 / w, 0, 0, 1 / h, -x0 / w, -y0 / h]));
        g.save(), g.translate(x0, y0), g.scale(w, h), (g.fillStyle = gr), g.fill(u), g.restore();
      } else if (L.fillType !== "none") g.fill(p);
      if (L.strokeWidth > 0) g.stroke(p);
    }
    g.restore();
  }
}
const cv = $("#stage"), g = cv.getContext("2d"), DPR = Math.min(2, devicePixelRatio || 1);
(cv.width = 640 * DPR), (cv.height = 400 * DPR);
const wrapT = (t) => (doc.loop ? ((t % doc.duration) + doc.duration) % doc.duration : clamp(t, 0, doc.duration));
const apply = (m, u, v) => [m[0] * u + m[2] * v + m[4], m[1] * u + m[3] * v + m[5]];
const invert = (m) => { const det = m[0] * m[3] - m[1] * m[2] || 1e-9; return [m[3] / det, -m[1] / det, -m[2] / det, m[0] / det, (m[2] * m[5] - m[3] * m[4]) / det, (m[1] * m[4] - m[0] * m[5]) / det]; };
function handles(L) { // the selection box's corners and handles, on the canvas
  const m = matrix(doc, L, T), [x0, y0, x1, y1] = lbox(L, T), corners = [[x0, y0], [x1, y0], [x1, y1], [x0, y1]].map(([u, v]) => apply(m, u, v));
  const top = apply(m, (x0 + x1) / 2, y0), mid = apply(m, (x0 + x1) / 2, (y0 + y1) / 2), up = Math.hypot(top[0] - mid[0], top[1] - mid[1]) || 1;
  return { m, corners, top, scale: corners[2], rotate: [top[0] + ((top[0] - mid[0]) / up) * 28, top[1] + ((top[1] - mid[1]) / up) * 28] };
}
function paint() {
  draw(g, T, DPR);
  if ($("#onion").checked && !playing) for (const d of [-1 / 6, 1 / 6]) draw(g, wrapT(T + d), DPR, 0.18);
  if (pen) return drawPen();
  const L = cur();
  if (!L || playing || L.hidden) return;
  if (editing()) return drawPoints(L);
  const h = handles(L);
  g.setTransform(DPR, 0, 0, DPR, 0, 0), (g.globalAlpha = 1), (g.filter = "none");
  (g.strokeStyle = "#7b4bd6"), (g.lineWidth = 1.5), g.setLineDash([5, 4]), g.beginPath(), h.corners.forEach(([x, y]) => g.lineTo(x, y)), g.closePath(), g.stroke(), g.setLineDash([]);
  g.beginPath(), g.moveTo(...h.top), g.lineTo(...h.rotate), g.stroke();
  g.fillStyle = "#fff";
  for (const [u, v] of [h.scale, h.rotate]) g.beginPath(), g.arc(u, v, 6, 0, 2 * Math.PI), g.fill(), g.stroke();
}

// ---- editing: undo, keyframes ----
let past = [], future = [], lastTag = "", lastAt = 0;
function snap(tag = "") {
  const now = Date.now();
  if (tag && tag === lastTag && now - lastAt < 1000) return void (lastAt = now); // one undo step per burst of typing
  (lastTag = tag), (lastAt = now), past.push(JSON.stringify(doc)), (future = []);
  if (past.length > 200) past.shift();
}
function swap(from, to) {
  if (!from.length) return;
  to.push(JSON.stringify(doc)), (doc = JSON.parse(from.pop())), (selKey = null), (lastTag = "");
  if (!cur()) sel = null;
  T = clamp(T, 0, doc.duration), rebuild();
}
const keyAt = (L, p) => L.keys[p]?.find((k) => Math.abs(k.t - T) < 1e-3);
function put(L, p, v) { // set a value at the playhead: a key if the property is animated, else the base value
  const ks = PROPS.includes(p) && L.keys[p];
  if (!ks?.length) return void (L[p] = v);
  const k = keyAt(L, p);
  k ? (k.value = v) : (ks.push({ t: T, value: v, ease: "ease" }), ks.sort((a, b) => a.t - b.t));
}
function toggleKey(L, p) {
  snap();
  const k = keyAt(L, p);
  if (k) {
    const ks = L.keys[p];
    ks.splice(ks.indexOf(k), 1), (L[p] = k.value);
    if (!ks.length) delete L.keys[p];
    if (selKey?.k === k) selKey = null;
  } else (L.keys[p] ??= []).push({ t: T, value: at(L, p, T), ease: "ease" }), L.keys[p].sort((a, b) => a.t - b.t);
  changed();
}
let saveTimer = 0;
function changed() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => { try { localStorage.setItem("onionskin:doc", JSON.stringify(doc)); } catch { toast("Couldn't save locally: the images may be too big"); } }, 300);
  clearTimeout(cloudTimer), (cloudTimer = setTimeout(cloudSave, 600));
  paint(), refresh(), drawLayers(), drawTracks();
}
function rebuild() { ($("#duration").value = doc.duration), ($("#loop").checked = doc.loop), buildInspector(), changed(); }
function select(id) { if (sel !== id) (sel = id), (selKey = pe = null), rebuild(); }
function add(L) {
  snap(), (L.name = `${L.name[0].toUpperCase() + L.name.slice(1)} ${doc.layers.filter((l) => l.type === L.type).length + 1}`);
  doc.layers.push(L), (sel = L.id), (selKey = null), rebuild();
}
document.querySelectorAll("[data-add]").forEach((b) => (b.onclick = () => add(layer(b.dataset.add, b.dataset.add === "text" ? { text: "Hello", size: 48, fill: "#1a1a1a" } : {}))));
$("#imgfile").onchange = async (e) => {
  const f = e.target.files[0];
  e.target.value = "";
  if (!f) return;
  try {
    const bm = await createImageBitmap(f), s = Math.min(1, 480 / Math.max(bm.width, bm.height)), c = document.createElement("canvas");
    (c.width = Math.round(bm.width * s)), (c.height = Math.round(bm.height * s)), c.getContext("2d").drawImage(bm, 0, 0, c.width, c.height);
    const fit = Math.min(1, 240 / Math.max(c.width, c.height));
    add(layer("image", { src: c.toDataURL("image/webp", 0.85), w: Math.round(c.width * fit), h: Math.round(c.height * fit) }));
  } catch { toast("That image couldn't be read"); }
};
$("#undo").onclick = () => swap(past, future);
$("#redo").onclick = () => swap(future, past);
$("#new").onclick = () => { if (confirm("Start over with the demo? You can undo this.")) snap(), (doc = demo()), (sel = selKey = null), (T = 0), rebuild(); };

// ---- the canvas: select, move, scale, rotate ----
const pt = (e) => { const r = cv.getBoundingClientRect(); return [((e.clientX - r.left) * doc.w) / r.width, ((e.clientY - r.top) * doc.h) / r.height]; };
const hc = document.createElement("canvas").getContext("2d");
function hit(px, py) {
  for (const L of [...doc.layers].reverse()) {
    if (L.hidden) continue;
    const [u, v] = apply(invert(matrix(doc, L, T)), px, py), [x0, y0, x1, y1] = lbox(L, T);
    if (L.type === "path" || L.type === "ellipse") { hc.lineWidth = Math.max(L.strokeWidth, 10); const p = shape(L, T); if ((L.fillType !== "none" && hc.isPointInPath(p, u, v)) || hc.isPointInStroke(p, u, v)) return L; }
    else if (u >= Math.min(x0, -4) && u <= Math.max(x1, 4) && v >= Math.min(y0, -4) && v <= Math.max(y1, 4)) return L;
  }
}
let drag = null;
cv.onpointerdown = (e) => {
  const [px, py] = pt(e), tol = (14 * doc.w) / cv.getBoundingClientRect().width;
  if (pen) return penDown(Math.round(px), Math.round(py), tol), cv.setPointerCapture(e.pointerId);
  pause(), (drag = null);
  const E = editing(), ph = E && pointAt(E, px, py, tol);
  if (ph && !ph.h && e.altKey) pathAll(E, (c) => curvePoint(c, ph.n)), (ph.h = "pull"), (ph.c = toCmds(at(E, "d", T))); // Alt-drag an anchor: pull out smooth handles
  if (ph) return (pe.n = ph.n), (drag = { k: "pt", L: E, h: ph.h, px, py, c0: ph.c, inv: invert(matrix(doc, E, T)), smooth: smooth(ph.c, anchors(ph.c)[ph.n]), moved: false }), cv.setPointerCapture(e.pointerId), paint();
  if (E) pe.n = -1;
  const S = cur();
  if (S && !S.hidden && !E) { const h = handles(S); for (const k of ["rotate", "scale"]) if (Math.hypot(px - h[k][0], py - h[k][1]) < tol) drag = { k, L: S }; }
  if (!drag) { const L = hit(px, py); select(L?.id ?? null); if (L) drag = { k: "move", L }; }
  if (!drag) return;
  const L = drag.L, m = matrix(doc, L, T), [CX, CY] = [m[4], m[5]], P = doc.layers.find((p) => p.id === L.parent);
  Object.assign(drag, { px, py, X: at(L, "x", T), Y: at(L, "y", T), CX, CY, inv: P ? invert(matrix(doc, P, T)) : [1, 0, 0, 1, 0, 0], S: at(L, "scale", T), R: at(L, "rotation", T), d0: Math.hypot(px - CX, py - CY) || 1, a0: Math.atan2(py - CY, px - CX), moved: false });
  cv.setPointerCapture(e.pointerId);
};
cv.onpointermove = (e) => {
  if (pen) return penMove(...pt(e).map(Math.round));
  if (!drag) return;
  const [px, py] = pt(e), d = drag, L = d.L;
  if (!d.moved) snap(), (d.moved = true);
  if (d.k === "move") { const [dx, dy] = [px - d.px, py - d.py], i = d.inv; put(L, "x", Math.round(d.X + i[0] * dx + i[2] * dy)), put(L, "y", Math.round(d.Y + i[1] * dx + i[3] * dy)); } // in the parent's coordinates
  if (d.k === "pt") movePoint(d, ...apply(d.inv, px, py), e.altKey);
  if (d.k === "scale") put(L, "scale", +((d.S * Math.hypot(px - d.CX, py - d.CY)) / d.d0).toFixed(3));
  if (d.k === "rotate") { const r = d.R + ((Math.atan2(py - d.CY, px - d.CX) - d.a0) * 180) / Math.PI; put(L, "rotation", e.shiftKey ? Math.round(r / 15) * 15 : Math.round(r)); }
  changed();
};
cv.onpointerup = cv.onpointercancel = () => (drag = null) || (pen && (pen.down = false));
cv.ondblclick = (e) => {
  if (pen) return penDone(false);
  const [px, py] = pt(e), E = editing();
  if (!E) return editPoints(hit(px, py));
  const s = segAt(E, px, py, (10 * doc.w) / cv.getBoundingClientRect().width);
  if (s) pathAll(E, (c) => insertPoint(c, s.i, s.t)), (pe.n = anchors(toCmds(E.d)).findIndex((a) => a.i === s.i)), changed();
};

// ---- the pen: click for a corner point, drag for a smooth one; click the first point to close, Enter or double-click to finish ----
let pen = null; // { pts: [{ x, y, ix, iy, ox, oy }] (canvas coordinates), at: the pointer, down }
function penTool(on) {
  if (!on) pen = null;
  else pause(), select(null), (pen = { pts: [], at: null, down: false });
  $("#pen").setAttribute("aria-pressed", on), (cv.style.cursor = on ? "crosshair" : ""), paint();
}
$("#pen").onclick = () => (pen ? penDone(false) : penTool(true));
function penDown(x, y, tol) {
  const P = pen.pts, f = P[0], l = P.at(-1);
  if (P.length > 2 && Math.hypot(x - f.x, y - f.y) < tol) return penDone(true);
  if (l && Math.hypot(x - l.x, y - l.y) < 3) return; // a double-click's second press
  P.push({ x, y, ix: x, iy: y, ox: x, oy: y }), (pen.down = true), paint();
}
function penMove(x, y) {
  const l = pen.pts.at(-1);
  if (pen.down && l) (l.ox = x), (l.oy = y), (l.ix = 2 * l.x - x), (l.iy = 2 * l.y - y); // drag out mirrored handles
  (pen.at = [x, y]), paint();
}
function penCmds(P, closed) { // canvas coordinates, shifted by -cx, -cy: a straight side where both handles sit on their points
  const seg = (a, b) => (a.ox === a.x && a.oy === a.y && b.ix === b.x && b.iy === b.y ? ["L", b.x, b.y] : ["C", a.ox, a.oy, b.ix, b.iy, b.x, b.y]), c = [["M", P[0].x, P[0].y]];
  for (let i = 1; i < P.length; i++) c.push(seg(P[i - 1], P[i]));
  return closed ? [...c, seg(P.at(-1), P[0]), ["Z"]] : c;
}
function penDone(closed) {
  const P = pen.pts;
  penTool(false);
  if (P.length < 2) return;
  const c = penCmds(P, closed), n = c.flatMap((s) => s.slice(1)), xs = n.filter((_, i) => i % 2 === 0), ys = n.filter((_, i) => i % 2);
  const cx = Math.round((Math.min(...xs) + Math.max(...xs)) / 2), cy = Math.round((Math.min(...ys) + Math.max(...ys)) / 2);
  for (const s of c) for (let i = 1; i < s.length; i += 2) (s[i] -= cx), (s[i + 1] -= cy);
  add(layer("path", { x: cx, y: cy, d: fromCmds(c), ...(!closed && { fillType: "none", strokeWidth: 4, stroke: "#1a1a1a" }) })); // an open line is drawn, not filled
}
function drawPen() {
  const P = pen.pts, l = P.at(-1);
  g.setTransform(DPR, 0, 0, DPR, 0, 0), (g.globalAlpha = 1), (g.filter = "none"), (g.strokeStyle = "#7b4bd6"), (g.lineWidth = 1.5);
  if (!l) return;
  const c = penCmds(P, false);
  if (pen.at && !pen.down) c.push(["C", l.ox, l.oy, ...pen.at, ...pen.at]); // the next side, following the pointer
  g.beginPath();
  for (const s of c) s[0] === "M" ? g.moveTo(s[1], s[2]) : s[0] === "L" ? g.lineTo(s[1], s[2]) : g.bezierCurveTo(...s.slice(1));
  g.stroke(), (g.fillStyle = "#fff");
  if (l.ox !== l.x || l.oy !== l.y) for (const [hx, hy] of [[l.ix, l.iy], [l.ox, l.oy]]) g.beginPath(), g.moveTo(l.x, l.y), g.lineTo(hx, hy), g.stroke(), g.beginPath(), g.arc(hx, hy, 3.5, 0, 2 * Math.PI), g.fill(), g.stroke();
  P.forEach((q, i) => { (g.fillStyle = i === 0 && P.length > 2 ? "#7b4bd6" : "#fff"), g.fillRect(q.x - 4, q.y - 4, 8, 8), g.strokeRect(q.x - 4, q.y - 4, 8, 8); });
}

// ---- a path's points (double-click it): drag anchors and handles, double-click the outline to add a point, Delete removes the selected one ----
function editing() { const L = cur(); return pe && L?.id === pe.id && !L.hidden ? L : null; }
function pathAll(L, fn) { // the same change to the shape and every key of it, so a morph still lines up
  const ks = L.keys.d ?? [], v = [L.d, ...ks.map((k) => k.value)].map((d) => fromCmds(fn(toCmds(d))));
  snap(), (L.d = v[0]), ks.forEach((k, i) => (k.value = v[i + 1]));
}
function editPoints(L) {
  if (L?.type !== "path" || L.hidden) return;
  if (sel !== L.id) select(L.id);
  pathAll(L, (c) => c), (pe = { id: L.id, n: -1 }), changed(), buildInspector(); // absolute commands: each point is just numbers
}
function pointAt(L, px, py, tol) { // the anchor or handle under the pointer: the selected anchor's handles first
  const m = matrix(doc, L, T), c = toCmds(at(L, "d", T)), A = anchors(c), near = (u, v) => { const [x, y] = apply(m, u, v); return Math.hypot(x - px, y - py) < tol; };
  const hs = (n) => ["in", "out"].filter((h) => A[n][h] && near(c[A[n][h][0]][A[n][h][1]], c[A[n][h][0]][A[n][h][1] + 1])).map((h) => ({ n, h, c }));
  if (pe.n >= 0 && A[pe.n] && hs(pe.n)[0]) return hs(pe.n)[0];
  const n = A.findIndex((a) => near(a.x, a.y));
  if (n >= 0) return { n, h: null, c };
  for (let k = 0; k < A.length; k++) if (hs(k)[0]) return hs(k)[0];
}
const smooth = (c, A) => { // in and out handles on one line: dragging one swings the other
  if (!A?.in || !A.out) return false;
  const [ax, ay] = [c[A.in[0]][A.in[1]] - A.x, c[A.in[0]][A.in[1] + 1] - A.y], [bx, by] = [c[A.out[0]][A.out[1]] - A.x, c[A.out[0]][A.out[1] + 1] - A.y];
  return Math.abs(ax * by - ay * bx) < 0.05 * Math.hypot(ax, ay) * Math.hypot(bx, by) && ax * bx + ay * by < 0;
};
function movePoint(d, u, v, alt) { // u, v: the pointer in the layer's own coordinates
  const [u0, v0] = apply(d.inv, d.px, d.py), du = u - u0, dv = v - v0, c = d.c0.map((x) => [...x]), A = anchors(c)[pe.n], mv = ([i, k]) => ((c[i][k] += du), (c[i][k + 1] += dv));
  if (!d.h) A.at.forEach(mv), A.in && mv(A.in), A.out && mv(A.out);
  else if (d.h === "pull") { if (A.out) (c[A.out[0]][A.out[1]] = A.x + du), (c[A.out[0]][A.out[1] + 1] = A.y + dv); if (A.in) (c[A.in[0]][A.in[1]] = A.x - du), (c[A.in[0]][A.in[1] + 1] = A.y - dv); }
  else {
    const [i, k] = A[d.h], o = A[d.h === "in" ? "out" : "in"];
    mv([i, k]);
    if (o && d.smooth && !alt) { const hx = c[i][k] - A.x, hy = c[i][k + 1] - A.y, r = Math.hypot(c[o[0]][o[1]] - A.x, c[o[0]][o[1] + 1] - A.y) / (Math.hypot(hx, hy) || 1); (c[o[0]][o[1]] = A.x - hx * r), (c[o[0]][o[1] + 1] = A.y - hy * r); }
  }
  put(d.L, "d", fromCmds(c));
}
function segAt(L, px, py, tol) { // the nearest spot on the outline: { i: its segment, t }
  const m = matrix(doc, L, T), c = toCmds(at(L, "d", T));
  let best = null;
  c.forEach((s, i) => {
    if (!/^[LC]$/.test(s[0])) return;
    const p = c[i - 1].slice(-2), q = s[0] === "L" ? [p, p, s.slice(1), s.slice(1)] : [p, s.slice(1, 3), s.slice(3, 5), s.slice(5)];
    for (let j = 1; j < 40; j++) {
      const t = j / 40, w = [(1 - t) ** 3, 3 * (1 - t) ** 2 * t, 3 * (1 - t) * t * t, t ** 3], [x, y] = apply(m, ...[0, 1].map((a) => q.reduce((z, P, b) => z + w[b] * P[a], 0)));
      const dd = Math.hypot(x - px, y - py);
      if (dd < tol && !(best?.dd < dd)) best = { i, t, dd };
    }
  });
  return best;
}
function drawPoints(L) {
  const m = matrix(doc, L, T), c = toCmds(at(L, "d", T)), P = (u, v) => apply(m, u, v);
  g.setTransform(DPR, 0, 0, DPR, 0, 0), (g.globalAlpha = 1), (g.filter = "none"), (g.strokeStyle = "#7b4bd6"), (g.lineWidth = 1), g.beginPath();
  for (const s of c) s[0] === "M" ? g.moveTo(...P(s[1], s[2])) : s[0] === "L" ? g.lineTo(...P(s[1], s[2])) : s[0] === "C" ? g.bezierCurveTo(...P(s[1], s[2]), ...P(s[3], s[4]), ...P(s[5], s[6])) : g.closePath();
  g.stroke();
  anchors(c).forEach((A, n) => {
    const [x, y] = P(A.x, A.y);
    for (const h of [A.in, A.out]) {
      if (!h) continue;
      const [hx, hy] = P(c[h[0]][h[1]], c[h[0]][h[1] + 1]);
      if (Math.hypot(hx - x, hy - y) < 1) continue;
      g.beginPath(), g.moveTo(x, y), g.lineTo(hx, hy), g.stroke(), (g.fillStyle = "#fff"), g.beginPath(), g.arc(hx, hy, 3.5, 0, 2 * Math.PI), g.fill(), g.stroke();
    }
    (g.fillStyle = n === pe.n ? "#7b4bd6" : "#fff"), g.fillRect(x - 4, y - 4, 8, 8), g.strokeRect(x - 4, y - 4, 8, 8);
  });
}
function delPoint() {
  try { pathAll(editing(), (c) => deletePoint(c, pe.n)), (pe.n = -1), changed(); } catch (err) { toast(err.message); }
}

// ---- layers panel ----
function drawLayers() {
  const ul = $("#layers");
  ul.replaceChildren(...[...doc.layers].reverse().map((L) => {
    const li = document.createElement("li"), i = doc.layers.indexOf(L);
    li.className = L.id === sel ? "sel" : "";
    const b = (txt, label, fn, cls = "") => { const x = document.createElement("button"); (x.type = "button"), (x.textContent = txt), (x.className = cls), x.setAttribute("aria-label", label), (x.onclick = fn); return x; };
    const name = b(L.name, `Select ${L.name}`, () => select(L.id), "name" + (L.hidden ? " hid" : ""));
    name.removeAttribute("aria-label"), name.setAttribute("aria-pressed", L.id === sel);
    const move = (d) => () => { const j = i + d; if (j < 0 || j >= doc.layers.length) return; snap(), ([doc.layers[i], doc.layers[j]] = [doc.layers[j], doc.layers[i]]), changed(); };
    li.append(name, b(L.hidden ? "◌" : "●", L.hidden ? `Show ${L.name}` : `Hide ${L.name}`, () => { snap(), (L.hidden = !L.hidden), changed(); }),
      b("↑", `Move ${L.name} up`, move(1)), b("↓", `Move ${L.name} down`, move(-1)), b("×", `Delete ${L.name}`, () => remove(L)));
    return li;
  }));
}
function remove(L) { snap(), doc.layers.splice(doc.layers.indexOf(L), 1); if (sel === L.id) sel = null; selKey = null, rebuild(); }

// ---- inspector ----
const ONLY = { text: (L) => L.type === "text", box: (L) => !["text", "path"].includes(L.type), path: (L) => L.type === "path", rect: (L) => L.type === "rect",
  nonimage: (L) => L.type !== "image", shape: (L) => ["rect", "ellipse", "path"].includes(L.type), linear: (L) => L.fillType === "linear", grad: (L) => ["linear", "radial"].includes(L.fillType) && L.type !== "text" };
const FIELDS = [["name", "Name", "text"], ["parent", "Attached to", "select"], ["text", "Text", "text", "text"], ["size", "Font size", "number", "text"], ["d", "Path", "text", "path"], ["x", "X", "number"], ["y", "Y", "number"],
  ["w", "Width", "number", "box"], ["h", "Height", "number", "box"], ["radius", "Corner radius", "number", "rect"], ["rotation", "Rotation °", "number"], ["scale", "Scale", "number"], ["opacity", "Opacity", "number"],
  ["fillType", "Fill type", "select", "nonimage"], ["fill", "Fill", "color", "nonimage"], ["fill2", "Gradient to", "color", "grad"], ["angle", "Gradient angle", "number", "linear"],
  ["stroke", "Stroke", "color", "nonimage"], ["strokeWidth", "Stroke width", "number", "nonimage"], ["blur", "Blur", "number"]];
const isUnder = (L, id) => { for (let p = L, n = 0; p && n < 20; p = doc.layers.find((x) => x.id === p.parent), n++) if (p.id === id) return true; return false; };
function reparent(L, pid) { // attach without a jump: keep where it is on the canvas, now in the new parent's coordinates
  const w = matrix(doc, L, T), P = doc.layers.find((p) => p.id === pid), pm = P ? matrix(doc, P, T) : [1, 0, 0, 1, 0, 0], [x, y] = apply(invert(pm), w[4], w[5]);
  const ang = (m) => (Math.atan2(m[1], m[0]) * 180) / Math.PI, sc = (m) => Math.hypot(m[0], m[1]);
  (L.parent = pid), put(L, "x", Math.round(x)), put(L, "y", Math.round(y)), put(L, "rotation", Math.round(ang(w) - ang(pm))), put(L, "scale", +(sc(w) / sc(pm)).toFixed(3));
}
let rows = [];
function buildInspector() {
  const f = $("#inspector"), L = cur();
  rows = [];
  if (!L) return void (f.innerHTML = '<p class="hint">Select a layer to edit it. ◆ adds a keyframe at the playhead.</p>');
  f.replaceChildren(...FIELDS.filter(([, , , only]) => !only || ONLY[only](L)).map(([p, label, type]) => {
    const row = document.createElement("label"), span = document.createElement("span"), input = document.createElement(type === "select" ? "select" : "input");
    span.textContent = label;
    if (type === "select") input.append(...(p === "parent" ? [new Option("Nothing", ""), ...doc.layers.filter((x) => !isUnder(x, L.id)).map((x) => new Option(x.name, x.id))] : FILL_TYPES.map((t) => new Option(t, t))));
    else input.type = type;
    if (type === "number") input.step = p === "opacity" || p === "scale" ? 0.05 : 1;
    if (p === "opacity") (input.min = 0), (input.max = 1);
    input.oninput = () => {
      let v = input.value;
      if (type === "number") { v = +v; if (!Number.isFinite(v) || input.value === "") return; }
      if (p === "opacity") v = clamp(v, 0, 1);
      if (p === "d" && !PATH.test(v)) return input.setCustomValidity("SVG path data, e.g. M 0 0 C 20 -40 60 -40 80 0 Z"), input.reportValidity();
      if (p === "d") input.setCustomValidity("");
      if (type === "select") return snap(), p === "parent" ? reparent(L, v) : (L[p] = v), rebuild(); // the fields that apply change
      snap(L.id + p), put(L, p, v), changed();
    };
    row.append(span, input);
    let kb = null;
    if (PROPS.includes(p)) {
      kb = document.createElement("button");
      (kb.type = "button"), (kb.className = "kf"), (kb.textContent = "◆"), (kb.onclick = () => toggleKey(L, p));
    }
    row.append(kb ?? document.createElement("span")), rows.push([input, p, kb, type]);
    return row;
  }));
  if (L.type !== "path") return;
  const b = document.createElement("button"), hint = document.createElement("p");
  (b.type = "button"), (b.textContent = editing() ? "Done editing points" : "Edit points"), (b.onclick = () => (editing() ? ((pe = null), paint(), buildInspector()) : editPoints(L)));
  (hint.className = "hint"), (hint.textContent = editing() ? "Drag a point or handle. Alt-drag a handle to make a sharp corner, or a point to pull out curve handles. Double-click the outline to add a point; Delete removes the selected one. Esc when done." : "Or double-click the path on the canvas.");
  f.append(b, hint);
}
function refresh() {
  const L = cur();
  if (!L) return;
  for (const [input, p, kb, type] of rows) {
    const v = PROPS.includes(p) ? at(L, p, T) : L[p];
    if (input !== document.activeElement) input.value = type === "number" ? Math.round(v * 100) / 100 : v ?? "";
    if (!kb) continue;
    const on = !!keyAt(L, p), anim = !!L.keys[p]?.length;
    kb.className = "kf" + (on ? " on" : anim ? " anim" : "");
    kb.setAttribute("aria-label", `${on ? "Remove" : "Add"} ${p} keyframe at ${T.toFixed(2)}s`), kb.setAttribute("aria-pressed", on);
  }
}

// ---- timeline ----
const tracks = $("#tracks"), easeSel = $("#ease");
easeSel.replaceChildren(...[...EASE_LIST, "Custom cubic-bezier…"].map((e) => new Option(e, e)));
$("#duration").onchange = (e) => { const v = +e.target.value; if (!Number.isFinite(v)) return; snap(), (doc.duration = clamp(v, 0.2, 20)), (T = clamp(T, 0, doc.duration)), changed(); };
$("#loop").onchange = (e) => { snap(), (doc.loop = e.target.checked), changed(); };
$("#onion").onchange = paint;
easeSel.onchange = () => {
  if (!selKey) return;
  let e = easeSel.value;
  if (e.startsWith("Custom")) { e = prompt("cubic-bezier(x1, y1, x2, y2), x values 0–1", "cubic-bezier(0.3,0,0.2,1)")?.replace(/\s/g, ""); if (!e || !easeOf(e)) return toast("That isn't a valid cubic-bezier"), drawTracks(); }
  snap(), (selKey.k.ease = e), changed();
};
$("#delkey").onclick = () => delKey();
function delKey() {
  if (!selKey) return;
  const { L, p, k } = selKey, ks = L.keys[p];
  snap(), ks.splice(ks.indexOf(k), 1), (L[p] = k.value);
  if (!ks.length) delete L.keys[p];
  (selKey = null), changed();
}
const pct = (t) => `${(t / doc.duration) * 100}%`;
function drawTracks() {
  const row = (cls, label, onLabel) => {
    const r = document.createElement("div"), l = document.createElement(onLabel ? "button" : "div"), lane = document.createElement("div");
    (r.className = "trow " + cls), (l.className = "lbl"), (l.textContent = label), (lane.className = "lane");
    if (onLabel) (l.type = "button"), (l.onclick = onLabel);
    return r.append(l, lane), tracks.append(r), lane;
  };
  tracks.replaceChildren();
  const ruler = row("", "");
  ruler.classList.add("ruler");
  for (let s = 0; s <= doc.duration + 1e-6; s += doc.duration > 6 ? 1 : 0.5) { const sp = document.createElement("span"); (sp.style.left = pct(s)), (sp.textContent = s + "s"), ruler.append(sp); }
  for (const L of [...doc.layers].reverse()) {
    const lane = row(L.id === sel ? "cur" : "", L.name, () => select(L.id));
    for (const t of new Set(Object.values(L.keys).flat().map((k) => k.t))) { const d = document.createElement("i"); (d.className = "dot"), (d.style.left = pct(t)), lane.append(d); }
    if (L.id !== sel) continue;
    for (const p of PROPS) {
      if (!L.keys[p]?.length) continue;
      const pl = row("prop", p);
      for (const k of L.keys[p]) {
        const b = document.createElement("button");
        (b.type = "button"), (b.className = "key" + (selKey?.k === k ? " sel" : "")), (b.style.left = pct(k.t));
        b.setAttribute("aria-label", `${L.name} ${p} key at ${k.t.toFixed(2)}s, ${k.ease}`);
        b.onpointerdown = (e) => { e.stopPropagation(), pause(), (selKey = { L, p, k }), (T = k.t), (keyDrag = { k, ks: L.keys[p], moved: false }), changed(); };
        b.onclick = () => { (selKey = { L, p, k }), (T = k.t), changed(); };
        pl.append(b);
      }
    }
  }
  const ph = document.createElement("div");
  (ph.id = "playhead"), (ph.style.left = `calc(120px + (100% - 136px) * ${T / doc.duration})`), tracks.append(ph);
  $("#time").textContent = T.toFixed(2) + "s";
  $("#keybar").hidden = !selKey;
  if (selKey) easeSel.value = EASE_LIST.includes(selKey.k.ease) ? selKey.k.ease : (easeSel.querySelector(`option[value="${CSS.escape(selKey.k.ease)}"]`) ?? easeSel.appendChild(new Option(selKey.k.ease, selKey.k.ease))).value;
}
let keyDrag = null, scrub = false;
const timeAt = (e) => { const r = tracks.querySelector(".lane").getBoundingClientRect(); return Math.round(clamp((e.clientX - r.left) / r.width, 0, 1) * doc.duration * FPS) / FPS; };
tracks.onpointerdown = (e) => { if (e.target.closest(".lane")) pause(), (scrub = true), (T = timeAt(e)), changed(); };
addEventListener("pointermove", (e) => {
  if (scrub) (T = timeAt(e)), changed();
  if (!keyDrag) return;
  const t = timeAt(e);
  if (t === keyDrag.k.t || keyDrag.ks.some((k) => k !== keyDrag.k && Math.abs(k.t - t) < 1e-3)) return; // keys never share a time
  if (!keyDrag.moved) snap(), (keyDrag.moved = true);
  (keyDrag.k.t = T = t), keyDrag.ks.sort((a, b) => a.t - b.t), changed();
});
addEventListener("pointerup", () => (scrub = false, keyDrag = null));

// ---- playback ----
let raf = 0, last = 0;
function play() {
  if (playing) return pause();
  if (!doc.loop && T >= doc.duration) T = 0;
  (playing = true), (last = performance.now()), ($("#play").textContent = "❚❚"), $("#play").setAttribute("aria-label", "Pause");
  const step = (now) => {
    T += (now - last) / 1000, (last = now);
    if (T >= doc.duration) doc.loop ? (T %= doc.duration) : ((T = doc.duration), pause());
    paint(), refresh(), drawTracks();
    if (playing) raf = requestAnimationFrame(step);
  };
  raf = requestAnimationFrame(step);
}
function pause() {
  if (!playing) return;
  (playing = false), cancelAnimationFrame(raf), ($("#play").textContent = "▶"), $("#play").setAttribute("aria-label", "Play"), paint();
}
$("#play").onclick = play;
addEventListener("keydown", (e) => {
  const el = e.composedPath()[0]; // the real target, even inside the chat bar's shadow DOM
  if (el.getRootNode?.() !== document || el.isContentEditable || el.closest?.("input, select, textarea")) return;
  const mod = e.metaKey || e.ctrlKey, k = e.key.toLowerCase();
  if (pen && (e.key === "Enter" || e.key === "Escape")) return e.preventDefault(), penDone(false);
  if (pen && (e.key === "Delete" || e.key === "Backspace")) return e.preventDefault(), pen.pts.pop(), paint();
  if (mod && k === "z") e.preventDefault(), e.shiftKey ? swap(future, past) : swap(past, future);
  else if (mod && k === "y") e.preventDefault(), swap(future, past);
  else if (e.key === " " && !el.closest?.("button")) e.preventDefault(), play();
  else if (e.key === "Escape" && pe) (pe = null), paint(), buildInspector();
  else if (e.key === "Delete" || e.key === "Backspace") selKey ? delKey() : editing() && pe.n >= 0 ? delPoint() : cur() && remove(cur());
});

// ---- export: GIF (no library; adapted from the Pop Art Studio), video, share link ----
const toast = (msg) => { const t = $("#toast"); (t.textContent = msg), t.classList.add("show"), clearTimeout(toast.t), (toast.t = setTimeout(() => t.classList.remove("show"), 2500)); };
const download = (blob, name) => { const a = document.createElement("a"); (a.href = URL.createObjectURL(blob)), (a.download = name), a.click(), setTimeout(() => URL.revokeObjectURL(a.href), 5000); };
function frames(fps, s = 1) {
  const c = document.createElement("canvas"), gg = c.getContext("2d", { willReadFrequently: true }), n = Math.max(1, Math.round(doc.duration * fps)) + (doc.loop ? 0 : 1);
  (c.width = doc.w * s), (c.height = doc.h * s);
  return { c, list: [...Array(n).keys()].map((i) => (draw(gg, Math.min(doc.duration, i / fps), s), gg.getImageData(0, 0, c.width, c.height).data)) };
}
async function gif(frames, W, H, ms) {
  const n = new Uint32Array(32768), sum = new Float64Array(32768 * 3), key = (d, i) => ((d[i] >> 3) << 10) | ((d[i + 1] >> 3) << 5) | (d[i + 2] >> 3);
  for (const d of frames) for (let i = 0; i < d.length; i += 4) { const k = key(d, i); n[k]++, (sum[k * 3] += d[i]), (sum[k * 3 + 1] += d[i + 1]), (sum[k * 3 + 2] += d[i + 2]); }
  const used = [...n.keys()].filter((k) => n[k]), avg = (k) => [0, 1, 2].map((c) => Math.round(sum[k * 3 + c] / n[k]));
  const pal = used.sort((a, b) => n[b] - n[a]).slice(0, 256).map(avg), map = new Uint8Array(32768);
  for (const k of used) {
    const [r, gr, b] = avg(k);
    let best = 0, bd = Infinity;
    pal.forEach(([pr, pg, pb], j) => { const d = (pr - r) ** 2 + (pg - gr) ** 2 + (pb - b) ** 2; if (d < bd) (bd = d), (best = j); });
    map[k] = best;
  }
  let out = new Uint8Array(1 << 22), o = 0;
  const put = (...b) => { if (o + b.length > out.length) { const x = new Uint8Array(out.length * 2); x.set(out), (out = x); } for (const v of b) out[o++] = v; };
  const u16 = (v) => put(v & 255, v >> 8), ascii = (t) => put(...[...t].map((c) => c.charCodeAt(0)));
  ascii("GIF89a"), u16(W), u16(H), put(0xf7, 0, 0);
  for (let j = 0; j < 256; j++) put(...(pal[j] ?? [0, 0, 0]));
  put(0x21, 0xff, 11), ascii("NETSCAPE2.0"), put(3, 1, 0, 0, 0);
  let lastIx = null;
  for (const d of frames) {
    await new Promise((r) => setTimeout(r));
    const ix = new Uint8Array(W * H);
    for (let p = 0; p < W * H; p++) ix[p] = map[key(d, p * 4)];
    let [x0, y0, x1, y1] = lastIx ? [W, H, -1, -1] : [0, 0, W - 1, H - 1];
    if (lastIx) for (let p = 0; p < W * H; p++) if (ix[p] !== lastIx[p]) { const x = p % W, y = (p / W) | 0; x < x0 && (x0 = x), x > x1 && (x1 = x), y < y0 && (y0 = y), y > y1 && (y1 = y); }
    if (x1 < 0) x0 = y0 = x1 = y1 = 0;
    const w = x1 - x0 + 1, h = y1 - y0 + 1, px = new Uint8Array(w * h);
    for (let y = 0; y < h; y++) px.set(ix.subarray((y0 + y) * W + x0, (y0 + y) * W + x0 + w), y * w);
    lastIx = ix;
    put(0x21, 0xf9, 4, 4), u16(Math.round(ms / 10)), put(0, 0, 0x2c), u16(x0), u16(y0), u16(w), u16(h), put(0, 8);
    const dict = new Map(), bytes = [];
    let size = 9, next = 258, acc = 0, bits = 0, prev = px[0];
    const emit = (c) => { acc |= c << bits, (bits += size); while (bits >= 8) bytes.push(acc & 255), (acc >>>= 8), (bits -= 8); };
    emit(256);
    for (let p = 1; p < w * h; p++) {
      const k = px[p], c = dict.get((prev << 8) | k);
      if (c !== undefined) { prev = c; continue; }
      emit(prev);
      if (next >= 4096) emit(256), dict.clear(), (size = 9), (next = 258);
      else { if (next >= 1 << size) size++; dict.set((prev << 8) | k, next++); }
      prev = k;
    }
    emit(prev), emit(257);
    if (bits) bytes.push(acc & 255);
    for (let i = 0; i < bytes.length; i += 255) { const b = bytes.slice(i, i + 255); put(b.length); for (const v of b) put(v); }
    put(0);
  }
  return put(0x3b), out.slice(0, o);
}
const busy = async (btn, label, fn) => { const t = btn.textContent; (btn.disabled = true), (btn.textContent = label); try { await fn(); } catch (e) { toast(e.message || "Something went wrong"); } finally { (btn.disabled = false), (btn.textContent = t); } };
$("#gif").onclick = (e) => busy(e.currentTarget, "Making GIF…", async () => {
  pause();
  const { c, list } = frames(20);
  download(new Blob([await gif(list, c.width, c.height, 50)], { type: "image/gif" }), "onionskin.gif");
});
$("#video").onclick = (e) => busy(e.currentTarget, "Recording…", async () => {
  const type = ["video/mp4;codecs=avc1", "video/mp4", "video/webm;codecs=vp9", "video/webm"].find((t) => window.MediaRecorder?.isTypeSupported(t));
  if (!type) throw new Error("This browser can't record video; try Export GIF");
  pause();
  const c = document.createElement("canvas"), gg = c.getContext("2d"), chunks = [];
  (c.width = doc.w * 2), (c.height = doc.h * 2), draw(gg, 0, 2);
  const rec = new MediaRecorder(c.captureStream(30), { mimeType: type, videoBitsPerSecond: 6e6 }), done = new Promise((r) => (rec.onstop = r));
  (rec.ondataavailable = (ev) => chunks.push(ev.data)), rec.start();
  const t0 = performance.now();
  await new Promise((res) => { const step = () => { const t = (performance.now() - t0) / 1000; draw(gg, Math.min(t, doc.duration), 2); t < doc.duration ? requestAnimationFrame(step) : res(); }; requestAnimationFrame(step); });
  rec.stop(), await done;
  download(new Blob(chunks, { type }), `onionskin.${type.includes("mp4") ? "mp4" : "webm"}`);
});
const b64url = (b) => { let s = ""; for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000)); return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""); };
$("#share").onclick = async () => {
  const z = new Uint8Array(await new Response(new Blob([JSON.stringify(doc)]).stream().pipeThrough(new CompressionStream("deflate-raw"))).arrayBuffer());
  const url = `${location.origin}${location.pathname}#d=${b64url(z)}`;
  try { await navigator.clipboard.writeText(url), toast(url.length > 60000 ? "Link copied (it's long: images make links big)" : "Share link copied"); }
  catch { prompt("Copy this link", url); }
};
const shareHash = location.hash.startsWith("#d=") ? location.hash : sessionStorage.getItem("remix") ?? ""; // a share link, or one being remixed after signing up
sessionStorage.removeItem("remix");
async function fromLink() {
  const m = /#d=([\w-]+)/.exec(shareHash);
  if (!m) return false;
  try {
    const bin = Uint8Array.from(atob(m[1].replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
    const d = clean(JSON.parse(await new Response(new Blob([bin]).stream().pipeThrough(new DecompressionStream("deflate-raw"))).text()));
    if (!d) throw 0;
    snap(), (doc = d), (sel = selKey = null), (T = 0), rebuild(), toast("Opened a shared animation");
    return true;
  } catch { toast("That share link is broken"); return false; }
  finally { if (location.hash) history.replaceState(null, "", location.pathname); }
}

// ---- accounts and saved scenes (Supabase), and the agent (anymcp.chat, whose tools are our /mcp) ----
const sb = createClient(SUPABASE_URL, SUPABASE_KEY, { auth: { flowType: "pkce" } });
let user = null, sceneId = null, savedJSON = "", cloudTimer = 0, channel = null;
async function cloudSave() { // the user's edit: saved, and the agent's critique rounds start over
  if (!user || !sceneId) return;
  const j = JSON.stringify(doc);
  if (j === savedJSON) return;
  savedJSON = j;
  const { error } = await sb.from("scenes").update({ doc, crit: {}, history: [], updated_at: new Date().toISOString() }).eq("id", sceneId);
  if (error) (savedJSON = ""), toast("Couldn't save: " + error.message);
}
async function pull(id = sceneId, touch = false) { // open a scene, or take the agent's change to it
  if (!id) return;
  const { data } = await sb.from("scenes").select("id,doc").eq("id", id).maybeSingle();
  const d = clean(data?.doc);
  if (!d) return toast("Couldn't open that scene");
  const j = JSON.stringify(d), fresh = sceneId === id;
  (sceneId = id), (savedJSON = j);
  if (j !== JSON.stringify(doc)) {
    clearTimeout(cloudTimer), pause(), snap(), (doc = d), (selKey = null);
    if (!cur()) sel = null;
    (T = clamp(T, 0, doc.duration)), rebuild();
    if (fresh) toast("The agent changed the scene (Undo takes it back)");
  }
  if (touch) await sb.from("scenes").update({ updated_at: new Date().toISOString() }).eq("id", id); // the agent works on the most recent scene
}
async function listScenes() {
  const { data } = await sb.from("scenes").select("id,name").order("updated_at", { ascending: false });
  $("#scenes").replaceChildren(...(data ?? []).map((r) => new Option(r.name, r.id, false, r.id === sceneId)));
  return data ?? [];
}
async function signedIn(session) {
  const u = session?.user;
  if (!u) return shareHash ? document.body.classList.add("viewer") : location.replace("/login?next=" + encodeURIComponent(location.pathname)); // the studio is for members; share links play for anyone
  if (u.id === user?.id) return;
  (user = u), ($("#signedin").hidden = false);
  const shared = await linked;
  let list = await listScenes();
  if (!list.length || shared) await sb.from("scenes").insert({ name: shared ? "Shared animation" : "My first scene", doc }), (list = await listScenes()); // a share link opened signed in becomes a scene of yours
  await pull(list[0].id), listScenes();
  channel = sb.channel("scenes").on("postgres_changes", { event: "*", schema: "public", table: "scenes", filter: `user_id=eq.${user.id}` }, sync).subscribe();
  loadBar();
}
sb.auth.onAuthStateChange((e, s) => e === "SIGNED_OUT" ? location.replace("/") : setTimeout(() => signedIn(s)));
$("#remix").onclick = () => sessionStorage.setItem("remix", shareHash);
$("#signout").onclick = () => sb.auth.signOut();
$("#scenes").onchange = (e) => pull(e.target.value, true);
$("#newscene").onclick = async () => {
  const name = prompt("Name the new scene", "Untitled")?.trim();
  if (!name) return;
  const { data, error } = await sb.from("scenes").insert({ name: name.slice(0, 80), doc: { ...demo(), layers: [] } }).select("id").single();
  if (error) return toast(error.message);
  await pull(data.id), listScenes();
};
function loadBar() {
  window.anymcp = Object.assign(window.anymcp || {}, { token: async () => (await sb.auth.getSession()).data.session?.access_token ?? null });
  if (document.querySelector("script[data-anymcp]")) return window.anymcp.refresh?.();
  const s = Object.assign(document.createElement("script"), { src: "https://anymcp.chat/bar.js?v=2", defer: true });
  Object.assign(s.dataset, { anymcp: "", accent: "#7b4bd6", label: "Ask for a critique" });
  document.body.append(s);
}
async function turnOn() { // a fresh token for the agent's calls to /mcp (making one revokes the old)
  const { data, error } = await sb.rpc("token_create", { name: "anymcp" });
  if (error) return toast(error.message);
  window.anymcp?.enable?.(data);
}
addEventListener("anymcp:enable-request", turnOn);
async function sync(p) { // the agent (or another tab) changed your scenes: a new one opens, edits to this one come in
  const list = await listScenes(), id = p?.eventType === "INSERT" ? p.new.id : p && list.some((r) => r.id === sceneId) ? sceneId : list[0]?.id; // after an agent turn: the scene it worked on is the most recent
  if (id && id !== sceneId) toast(`Opened “${list.find((r) => r.id === id)?.name ?? "scene"}”`);
  if (id) await pull(id), ($("#scenes").value = sceneId);
}
addEventListener("anymcp:changed", () => sync());
addEventListener("anymcp:status", (e) => {
  const on = !!e.detail?.on;
  ($("#agenton").hidden = on), ($("#agentoff").hidden = !on);
  $("#agentstate").textContent = on ? "Your agent is on. Ask it in the chat bar for a critique, or to animate something for you." : AGENT_OFF;
});
const AGENT_OFF = "Turn on the agent to get critiques. It runs on your own Claude account; setup takes a couple of minutes.";
$("#agentstate").textContent = AGENT_OFF;
$("#agenton").onclick = turnOn;
$("#agentoff").onclick = async () => { if (confirm("Turn off the agent? This deletes its chat history and sign-ins; turning it on again starts fresh.")) await window.anymcp?.disable?.(), await sb.rpc("token_revoke", { name: "anymcp" }); };

rebuild();
const linked = fromLink();
