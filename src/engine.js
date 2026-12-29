// Onionskin's editor engine: the document, undo, the canvas (draw, select, drag, pen, point editing), playback, export and the cloud.
// The React UI (src/app) reads it through useEngine() and calls its exported actions; every change notifies the UI.
import { EXAMPLES } from "../examples.js";
import { SIMS, simulate } from "../physics.js";
import { pagesSnap, paintColors, VAR, setGrowCenter, variantsOf, variantProps, pickVariant, toVariant, FPS, PROPS, FILL_TYPES, PATH, clamp, easeOf, EASE_LIST, layer, demo, clean, at, matrix, box, grad, toCmds, fromCmds, anchors, insertPoint, deletePoint, curvePoint, frameSvg, offFrame, toCss, SIZES, order, outline, alpha, expand, clippers, animatedSvg, staticSvg, mainsOf, uid, toPath, refine, replay, sculpt, apply, invert, textParts, trims, strokeD, textAnimDefault, cleanTextAnim, TEXT_BY, TEXT_ORDER, TEXT_MOVE, SUPABASE_URL, SUPABASE_KEY } from "../core.js";
import { createClient } from "@supabase/supabase-js";
import { toast } from "sonner";
import { ask as askFor, sure } from "./dialog.js";
export { askFor, sure };
import { layoutText, loadFonts, fontsReady, parseFont, FAMILIES, WEIGHTS, ALIGNS, weightsOf } from "../fonts.js";
export { SIMS, SIZES, FPS, PROPS, FILL_TYPES, PATH, EASE_LIST, EXAMPLES, at, easeOf, layer, variantsOf, variantProps, pickVariant, textAnimDefault };

let version = 0, onion = true;
const subs = new Set();
export const subscribe = (f) => (subs.add(f), () => subs.delete(f));
export const getVersion = () => version;
const notify = () => { version++; for (const f of subs) f(); };
let doc = clean(JSON.parse(localStorage.getItem("onionskin:doc") || "null")) ?? demo();
let sel = null, selKey = null, T = 0, playing = false, pe = null; // pe: editing a path's points { id, n: the selected anchor or -1 }
const cur = () => doc.layers.find((L) => L.id === sel);
let more = []; // the other selected layers (Shift-click), besides sel
const selected = () => [sel, ...more].map((id) => doc.layers.find((L) => L.id === id)).filter(Boolean);
const within = (L, id, D = doc) => { for (let p = L, n = 0; p && n < 20; p = D.layers.find((x) => x.id === p.parent), n++) if (p.id === id) return true; return false; };
export const S = () => ({ doc, sel, selKey, T, playing, pe, pen, brush: !!brush, onion, cur: cur(), editing: !!editing(), canUndo: past.length > 0, canRedo: future.length > 0, ref: !!refImg, user, scenes, sceneId, agentOn, viewer, link, played, viewH: viewH(), home, thumbs, settings, files, projects, project, zoom, pan, pages, board, more, libs, catalog, market, marketOpen, making, starting, kit: startKit });

// ---- drawing ----
const imgs = new Map(), dims = (L) => { if (L.type !== "text") return [L.w, L.h]; const T = layoutText(doc, L); return [Math.max(T.w, 10), Math.max(T.h, 10)]; };
// Fonts: the same .ttf files the server draws with (fonts.js lays text out and turns it into outlines, so the canvas and every export match)
const getFont = (u) => fetch(u).then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(`it answered ${r.status}`))));
export const fontsLoaded = (d = doc) => loadFonts(expand(d), getFont); // instances' text too
const paths = new Map(), path2d = (d) => { let p = paths.get(d); if (!p) { if (paths.size > 2000) paths.clear(); paths.set(d, (p = new Path2D(d))); } return p; };
const img = (src) => { let i = imgs.get(src); if (!i) { i = new Image(); i.onload = () => paint(); i.src = src; imgs.set(src, i); } return i; };
const lbox = (L, t) => (L.type === "group" || L.type === "instance" ? kidsBox(L, t) : box(L, t, ...dims(L))); // [x0, y0, x1, y1] in the layer's own coordinates
function kidsBox(G, t) { // a group's or instance's box: around everything inside it, in its own coordinates
  const D = expand(ED()), inv = invert(matrix(D, G, t)), xs = [], ys = [];
  for (const K of D.layers) if (K !== G && !["group", "instance", "camera"].includes(K.type) && !K.hidden && within(K, G.id, D)) {
    const m = matrix(D, K, t), [a, b, c, d] = box(K, t, ...dims(K));
    for (const [u, v] of [[a, b], [c, b], [c, d], [a, d]]) { const [x, y] = apply(inv, ...apply(m, u, v)); xs.push(x), ys.push(y); }
  }
  return xs.length ? [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)] : [-50, -50, 50, 50];
}
function shape(L, t, D = doc) { // rect, ellipse and path as one Path2D in the layer's own coordinates
  const o = outline(D, L, t);
  if (o || L.type === "path") return new Path2D(o ?? at(L, "d", t));
  const p = new Path2D();
  L.type === "ellipse" ? p.ellipse(0, 0, L.w / 2, L.h / 2, 0, 0, 2 * Math.PI) : p.roundRect(-L.w / 2, -L.h / 2, L.w, L.h, (L.radii ?? [L.radius]).map((r) => Math.min(r, Math.abs(L.w) / 2, Math.abs(L.h) / 2)));
  return p;
}
// A scrolling frame (ch: its page's height) shows the whole page while you edit it, the screen (through its Scroll camera) while it plays and in exports
export const pageView = () => !playing && !viewer && doc.ch > doc.h;
export const viewH = () => (pageView() ? doc.ch : doc.h);
const ED = () => (pageView() ? { ...doc, flat: true } : doc);
// d0: another doc (a film's next shot, in a video)
function draw(g, t, s = 1, ghost, d0 = doc) {
  g.setTransform(s, 0, 0, s, 0, 0);
  const D = expand(g.canvas === cv ? ED() : d0); // instances drawn as their component's layers
  if (!ghost) (g.fillStyle = d0.bg), g.fillRect(0, 0, d0.w, D.flat ? d0.ch : d0.h); // instances drawn as their component's layers
  const calm = playing && matchMedia("(prefers-reduced-motion: reduce)").matches, list = order(D, t).filter((L) => !(calm && L.flash)); // an impact flash: never for someone who prefers reduced motion
  list.forEach((L, k) => {
    if (L.lens > 1 && (D.flat || !offFrame(D, L, t))) { // the lens: what's drawn before it again, enlarged about its centre and cropped to it
      const m = matrix(D, L, t), N = L.lens, b = g.getTransform();
      g.save(), g.transform(...m), g.clip(shape(L, t, D)), g.setTransform(b), g.translate(m[4], m[5]), g.scale(N, N), g.translate(-m[4], -m[5]);
      if (!ghost) (g.fillStyle = d0.bg), g.fillRect(0, 0, d0.w, D.flat ? d0.ch : d0.h);
      list.slice(0, k).forEach(one), g.restore();
    }
    one(L);
  });
  function one(L) {
    g.save();
    for (const A of clippers(D, L)) { const b = g.getTransform(); g.transform(...matrix(D, A, t)), g.clip(shape(A, t, D)), g.setTransform(b); } // Clip content: cropped to the shapes it's attached to
    const m = matrix(D, L, t);
    g.transform(...m);
    g.globalAlpha = alpha(D, L, t) * (ghost ?? 1);
    const px = s * Math.sqrt(Math.abs(m[0] * m[3] - m[1] * m[2])); // filters work in device pixels
    if (L.blur > 0) g.filter = `blur(${L.blur * px}px)`;
    (g.fillStyle = at(L, "fill", t)), (g.strokeStyle = at(L, "stroke", t)), (g.lineWidth = L.strokeWidth), (g.lineJoin = g.lineCap = "round");
    if (L.type === "text") {
      const TP = textParts(D, L, t), a = g.globalAlpha;
      for (const P of TP && !TP.rest ? TP.parts : [{ d: layoutText(d0, L).d }]) { // animated text: each letter, word or line moved, faded and blurred on its own
        const p = path2d(P.d);
        if (P.m) g.save(), g.transform(...P.m), (g.globalAlpha = a * P.o), P.blur > 0 && (g.filter = `blur(${Math.hypot(L.blur, P.blur * Math.sqrt(Math.abs(P.m[0] * P.m[3] - P.m[1] * P.m[2]))) * px}px)`);
        if (L.fillType !== "none") g.fill(p);
        if (L.strokeWidth > 0) g.stroke(p);
        if (P.m) g.restore();
      }
    } else if (L.type === "image") {
      const i = L.src && img(L.src);
      if (i?.complete && i.naturalWidth) g.drawImage(i, -L.w / 2, -L.h / 2, L.w, L.h);
    } else {
      const p = shape(L, t, D);
      if (L.fillType === "linear" || L.fillType === "radial") { // the gradient in the box's 0-1 units, as SVG's objectBoundingBox does
        const [x0, y0, x1, y1] = lbox(L, t), w = x1 - x0 || 1, h = y1 - y0 || 1, G = grad(L), u = new Path2D();
        const gr = L.fillType === "linear" ? g.createLinearGradient(G.x1, G.y1, G.x2, G.y2) : g.createRadialGradient(G.cx, G.cy, 0, G.cx, G.cy, G.r);
        gr.addColorStop(0, at(L, "fill", t)), gr.addColorStop(1, L.fill2), u.addPath(p, new DOMMatrix([1 / w, 0, 0, 1 / h, -x0 / w, -y0 / h]));
        g.save(), g.translate(x0, y0), g.scale(w, h), (g.fillStyle = gr), g.fill(u), g.restore();
      } else if (L.fillType !== "none") g.fill(p);
      if (L.strokeWidth > 0) g.stroke(trims(L) ? path2d(strokeD(D, L, t)) : p); // trimmed: only part of the outline
    }
    g.restore();
  }
}
let cv = null, g = null;
const DPR = Math.min(2, devicePixelRatio || 1);
// Zoom and pan (the canvas element is scaled with CSS, so pointer maths, which reads its on-screen box, just works). RES: the canvas's pixels per scene px, sharp when zoomed in;
// K: scene px per screen px, so handles and outlines stay the same size on screen at any zoom.
let zoom = 1, pan = [0, 0], RES = DPR, K = 1;
export const view = () => ({ zoom, pan });
// The board: the page's frames laid out in scene px ("world"), seen at zoom, shifted by pan (screen px from the board's top-left).
let boardEl = null;
export const attachBoard = (el) => (boardEl = el);
const setView = (z, p) => { (zoom = clamp(z, 0.05, 16)), (pan = p), (RES = clamp(DPR * zoom, 0.25, 4096 / Math.max(doc.w, viewH()))), paint(), notify(); };
export function setZoom(z, at) { // at: [x, y] on screen to zoom about (else the middle)
  const box = boardEl?.getBoundingClientRect(), nz = clamp(z, 0.05, 16);
  if (!box) return;
  const m = at ?? [box.left + box.width / 2, box.top + box.height / 2], o = [box.left, box.top];
  setView(nz, pan.map((p, i) => m[i] - o[i] - (nz * (m[i] - o[i] - p)) / zoom));
}
export const panBy = (dx, dy) => ((pan = [pan[0] - dx, pan[1] - dy]), notify());
// (a shared animation fills the screen)
function fitBox(x0, y0, x1, y1) { const box = boardEl?.getBoundingClientRect(); if (!box) return; const m = viewer ? 0 : 64, z = Math.min((box.width - m) / (x1 - x0), (box.height - m) / (y1 - y0), viewer ? 16 : 2); setView(z, [(box.width - (x1 - x0) * z) / 2 - x0 * z, (box.height - (y1 - y0) * z) / 2 - y0 * z]); }
export const fit = () => { const r = scenes.find((x) => x.id === sceneId) ?? { bx: 0, by: 0 }; fitBox(r.bx, r.by, r.bx + doc.w, r.by + viewH()); }; // the frame you're editing
// Play brings the frame back when it's mostly out of view (panned away), not when you've zoomed in on a detail of it (it fills the view);
// a scrolling frame is refitted (it shrinks from its whole page to its screen)
const fitIfLost = () => { const box = boardEl?.getBoundingClientRect(), r = scenes.find((x) => x.id === sceneId) ?? { bx: 0, by: 0 }; if (!box) return;
  const x0 = pan[0] + r.bx * zoom, y0 = pan[1] + r.by * zoom, w = Math.max(0, Math.min(box.width, x0 + doc.w * zoom) - Math.max(0, x0)), h = Math.max(0, Math.min(box.height, y0 + viewH() * zoom) - Math.max(0, y0));
  if (doc.ch > doc.h || w * h < 0.5 * Math.min(box.width * box.height, doc.w * viewH() * zoom * zoom)) fit(); };
export const fitAll = () => { // every frame on the page
  const fs = framesOf(pageOf()).map((r) => { const d = r.id === sceneId ? doc : board[r.id]; return d && [r.bx, r.by, r.bx + d.w, r.by + d.h]; }).filter(Boolean);
  fs.length ? fitBox(Math.min(...fs.map((b) => b[0])), Math.min(...fs.map((b) => b[1])), Math.max(...fs.map((b) => b[2])), Math.max(...fs.map((b) => b[3]))) : fit();
};
export function attach(canvas) { // the stage canvas, once React has made it
  (cv = canvas), (g = cv.getContext("2d")), (cv.width = 640 * RES), (cv.height = 400 * RES);
  Object.assign(cv, { onpointerdown: onDown, onpointermove: onMove, onpointerup: onUp, onpointercancel: onUp, ondblclick: onDbl, onpointerleave: () => brush && ((brush.at = null), paint()) });
  paint();
}
const wrapT = (t) => (doc.loop ? ((t % doc.duration) + doc.duration) % doc.duration : clamp(t, 0, doc.duration));
function handles(L) { // the selection box's corners and handles, on the canvas
  const D = expand(ED()); L = D.layers.find((x) => x.id === L.id) ?? L; // as drawn: auto layout sizes and places it
  const m = matrix(D, L, T), [x0, y0, x1, y1] = lbox(L, T), corners = [[x0, y0], [x1, y0], [x1, y1], [x0, y1]].map(([u, v]) => apply(m, u, v));
  const top = apply(m, (x0 + x1) / 2, y0), mid = apply(m, (x0 + x1) / 2, (y0 + y1) / 2), up = Math.hypot(top[0] - mid[0], top[1] - mid[1]) || 1;
  return { m, corners, top, scale: corners[2], rotate: [top[0] + ((top[0] - mid[0]) / up) * 28 * K, top[1] + ((top[1] - mid[1]) / up) * 28 * K] };
}
function screenBox() { // the screen over the page: where the Scroll camera is at the playhead, the rest dimmed
  const C = doc.layers.find((L) => L.type === "camera" && !L.hidden && !L.parent), y = C ? at(C, "y", T) - doc.h / 2 : 0;
  g.setTransform(RES, 0, 0, RES, 0, 0), (g.globalAlpha = 1), (g.filter = "none"), (g.fillStyle = "#1a1a1a14");
  g.fillRect(0, 0, doc.w, Math.max(0, y)), g.fillRect(0, y + doc.h, doc.w, Math.max(0, doc.ch - y - doc.h));
  (g.strokeStyle = "#7b4bd6"), (g.lineWidth = 2 * K), g.strokeRect(0, y, doc.w, doc.h);
  (g.fillStyle = "#7b4bd6"), (g.font = `600 ${12 * K}px system-ui, sans-serif`), g.fillText(`Screen · scrolled ${Math.round(y)} px`, 8 * K, y + 18 * K);
}
function paint() {
  if (!g) return;
  if (!fontsReady(expand(doc))) fontsLoaded().then(() => (paint(), notify())); // draws with what's loaded meanwhile
  if (cv.width !== Math.round(doc.w * RES) || cv.height !== Math.round(viewH() * RES)) (cv.width = Math.round(doc.w * RES)), (cv.height = Math.round(viewH() * RES)); // the scene's size (a screen, for UI work), at the zoom's sharpness
  K = doc.w / (cv.getBoundingClientRect().width || doc.w);
  // a looping scene's share link, played through: it rests on its preview picture (its last frame is often the opening again, or empty)
  draw(g, viewer && !playing && T >= doc.duration ? link?.rest ?? T : T, RES);
  if (refImg?.complete) (g.globalAlpha = 0.25), g.drawImage(refImg, 0, 0, doc.w, doc.h), (g.globalAlpha = 1); // the scene's reference, faintly, to draw over (not exported)
  if (onion && !playing && !viewer) for (const d of [-1 / 6, 1 / 6]) draw(g, wrapT(T + d), RES, 0.18);
  if (pageView()) screenBox();
  if (pen) return drawPen();
  if (brush) return drawBrush();
  const L = cur();
  if (!L || playing || L.hidden || L.type === "camera") return;
  if (editing()) return drawPoints(L);
  const h = handles(L);
  g.setTransform(RES, 0, 0, RES, 0, 0), (g.globalAlpha = 1), (g.filter = "none");
  for (const O of selected().slice(1)) { const o = handles(O); (g.strokeStyle = "#7b4bd6"), (g.lineWidth = 1.5 * K), g.setLineDash([5 * K, 4 * K]), g.beginPath(), o.corners.forEach(([x, y]) => g.lineTo(x, y)), g.closePath(), g.stroke(), g.setLineDash([]); }
  (g.strokeStyle = "#7b4bd6"), (g.lineWidth = 1.5 * K), g.setLineDash([5 * K, 4 * K]), g.beginPath(), h.corners.forEach(([x, y]) => g.lineTo(x, y)), g.closePath(), g.stroke(), g.setLineDash([]);
  g.beginPath(), g.moveTo(...h.top), g.lineTo(...h.rotate), g.stroke();
  g.fillStyle = "#fff";
  for (const [u, v] of [h.scale, h.rotate]) g.beginPath(), g.arc(u, v, 6 * K, 0, 2 * Math.PI), g.fill(), g.stroke();
}

// ---- editing: undo, keyframes ----
let past = [], future = [], lastTag = "", lastAt = 0;
function snap(tag = "") {
  const now = Date.now();
  if (tag && tag === lastTag && now - lastAt < 1000) return void (lastAt = now); // one undo step per burst of typing
  (lastTag = tag), (lastAt = now), past.push({ scene: sceneId, json: JSON.stringify(doc) }), (future = []);
  if (past.length > 200) past.shift();
}
// One history for everything: a frame's edits ({ scene, json }: the frame before, so undo goes back to that frame first) and board and file actions ({ undo, redo }).
const record = (undo, redo) => { past.push({ undo, redo }), (future = []), past.length > 200 && past.shift(), notify(); };
let swapping = false;
async function swap(from, to) {
  const e = from[from.length - 1];
  if (!e || swapping) return;
  swapping = true;
  try {
    from.pop();
    if (e.json !== undefined) {
      if (e.scene && e.scene !== sceneId) await openScene(e.scene); // an edit to another frame: go there to undo it
      to.push({ scene: sceneId, json: JSON.stringify(doc) }), (doc = JSON.parse(e.json)), (selKey = null), (lastTag = "");
      if (!cur()) sel = null;
      (T = clamp(T, 0, doc.duration)), rebuild();
    } else await (from === past ? e.undo : e.redo)(), to.push(e), notify();
  } catch (err) { toast("Couldn't: " + (err.message ?? err)); } finally { swapping = false; }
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
  const m = mainsOf(doc); // a main component's edit reaches its instances on this page at once, the other pages on save
  if (Object.keys(m).length) doc.components = { ...doc.components, ...m };
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => { try { localStorage.setItem("onionskin:doc", JSON.stringify(doc)); } catch { toast("Couldn't save locally: the images may be too big"); } }, 300);
  clearTimeout(cloudTimer), (cloudTimer = setTimeout(() => cloudSave().then(flushColors), 600));
  paint(), notify();
}
const rebuild = () => changed();
export function select(id, add) { // add (Shift): toggle it in the selection
  if (add && id) {
    if (id === sel) sel = more.pop() ?? null;
    else if (more.includes(id)) more = more.filter((x) => x !== id);
    else sel && more.push(sel), (sel = id);
    return (selKey = pe = null), rebuild();
  }
  if (sel !== id || more.length) (sel = id), (more = []), (selKey = pe = null), rebuild();
}
function add(L) {
  snap(), (L.name = `${L.name[0].toUpperCase() + L.name.slice(1)} ${doc.layers.filter((l) => l.type === L.type).length + 1}`);
  doc.layers.push(L), (sel = L.id), (selKey = null), rebuild();
}
export const addCamera = () => { // the page's camera; with a clipping shape or a group selected, that layer's own (its shot moves only what's attached to it)
  const S = cur(), own = S && (S.clip || S.type === "group"), C = doc.layers.find((L) => L.type === "camera" && L.parent === (own ? S.id : ""));
  C ? select(C.id) : add(layer("camera", own ? { parent: S.id, x: 0, y: 0, w: 0, h: 0 } : { x: doc.w / 2, y: doc.h / 2, w: 0, h: 0 }));
};
// Shapes drawn as paths (editable point by point): a pentagon, a five-point star, a line (an outline, no fill)
const ring = (n, inner) => [...Array(inner ? 2 * n : n).keys()].map((i, _, a) => { const t = -Math.PI / 2 + (2 * Math.PI * i) / a.length, r = inner && i % 2 ? 60 * inner : 60; return `${i ? "L" : "M"} ${+(r * Math.cos(t)).toFixed(2)} ${+(r * Math.sin(t)).toFixed(2)}`; }).join(" ") + " Z";
const MADE = { polygon: { name: "Polygon", d: ring(5) }, star: { name: "Star", d: ring(5, 0.45) }, line: { name: "Line", d: "M -60 0 L 60 0", fillType: "none", strokeWidth: 4 } };
export const addShape = (type) => (pen && penTool(false), add(layer(MADE[type] ? "path" : type, { x: doc.w / 2, y: doc.h / 2, ...MADE[type], ...(type === "text" && { text: "Hello", size: 48, fill: "#1a1a1a", font: "Inter", weight: 700, lineHeight: 1.2, letterSpacing: 0, align: "center", wrap: false, w: 320 }) })));
export { FAMILIES, WEIGHTS, ALIGNS, layoutText, weightsOf };
// ---- components ----
export const makeComponent = (L) => (snap(), (L.component = uid()), changed(), toast(`“${L.name}” is a component: place it from Components, and changing it updates every copy`));
export const setStill = (L, v) => (snap(L.id + "still"), v === "" || !Number.isFinite(+v) ? delete L.still : (L.still = Math.max(0, +v)), changed());
export const unmakeComponent = (L) => (snap(), delete L.component, changed()); // copies keep its last version
export const placeComponent = (cid) => add(layer("instance", { component: cid, name: doc.components[cid]?.name ?? "Component", x: doc.w / 2, y: doc.h / 2, w: 0, h: 0, start: 0, overrides: {} }));
export const setVariant = (I, cid) => (snap(), toVariant(doc, I, cid), changed());
export function setOverride(I, id, k, v) { snap(I.id + id + k); I.overrides = { ...I.overrides, [id]: { ...I.overrides?.[id], [k]: v } }; changed(); }
export function detach(I) { // the instance becomes plain layers: an empty group with the component's layers in it
  const C = doc.components?.[I.component];
  if (!C) return;
  snap();
  const ids = new Map(C.layers.map((c) => [c.id, uid()])), o = I.overrides ?? {}, at_ = doc.layers.indexOf(I);
  const parts = C.layers.map((c) => ({ ...structuredClone(c), ...o[c.id], id: ids.get(c.id), parent: c.parent ? ids.get(c.parent) : I.id }));
  Object.assign(I, { type: "rect", w: 0, h: 0, fillType: "none", strokeWidth: 0 }), delete I.component, delete I.overrides, delete I.start;
  doc.layers.splice(at_ + 1, 0, ...parts), changed();
}
// A font of the user's own (one they're licensed to use on the web): checked here, stored in Storage with a public link (previews, exports and share links draw with it), then used on the layer.
export async function uploadFont(L, f) {
  if (!f || !user) return;
  let F;
  try { F = parseFont(await f.arrayBuffer()); } catch (e) { return toast(e.message); }
  const family = (await askFor("Font family name (as it should appear in the Font menu)", f.name.replace(/\.(ttf|otf)$/i, "").replace(/[-_](regular|bold|medium|semibold|light|black|thin|\d{3}).*$/i, "")))?.trim().slice(0, 60);
  if (!family) return;
  const w = await askFor("Its weight (100–900: 400 regular, 700 bold)", /bold/i.test(f.name) ? "700" : "400");
  if (w === null) return;
  const weight = Math.round(clamp(+w || 400, 100, 900) / 100) * 100;
  if (!(await sure(`Only upload fonts you're licensed to use on the web. "${family}" ${weight} will be stored with an unlisted public link, so previews, exports and share links can draw it. Continue?`, { ok: "Upload" }))) return;
  const path = `${user.id}/${crypto.randomUUID()}.ttf`, { error } = await sb.storage.from("fonts").upload(path, f, { contentType: "font/ttf" });
  if (error) return toast("Couldn't upload the font: " + error.message);
  snap(), (doc.fonts = [...(doc.fonts ?? []).filter((x) => !(x.family === family && x.weight === weight)), { family, weight, url: sb.storage.from("fonts").getPublicUrl(path).data.publicUrl }]);
  (L.font = family), (L.weight = weight), changed(), toast(`${family} ${weight} added${F.glyph(0x41) ? "" : " (it has no Latin letters)"}`);
}
export async function addImage(f) {
  if (!f) return;
  try {
    const bm = await createImageBitmap(f), s = Math.min(1, 480 / Math.max(bm.width, bm.height)), c = document.createElement("canvas");
    (c.width = Math.round(bm.width * s)), (c.height = Math.round(bm.height * s)), c.getContext("2d").drawImage(bm, 0, 0, c.width, c.height);
    const fit = Math.min(1, 240 / Math.max(c.width, c.height));
    add(layer("image", { src: c.toDataURL("image/webp", 0.85), w: Math.round(c.width * fit), h: Math.round(c.height * fit) }));
  } catch { toast("That image couldn't be read"); }
}
export const undo = () => swap(past, future);
export const redo = () => swap(future, past);
export const newDoc = (ex) => { snap(), (doc = EXAMPLES[ex]?.doc() ?? demo()), (sel = selKey = pe = null), (T = 0), rebuild(); };
// The reference: a picture the scene works toward (the agent's critiques compare against it), stored with the scene.
let refImg = null;
const showRef = (src) => { refImg = src ? Object.assign(new Image(), { src, onload: paint }) : null; notify(), paint(); };
export async function setRef(f) {
  if (!f && !refImg) return;
  if (!sceneId) return toast("Sign in to keep a reference with the scene");
  let src = null;
  if (f) try {
    const bm = await createImageBitmap(f), s = Math.min(1, 800 / Math.max(bm.width, bm.height)), c = document.createElement("canvas");
    (c.width = Math.round(bm.width * s)), (c.height = Math.round(bm.height * s)), c.getContext("2d").drawImage(bm, 0, 0, c.width, c.height);
    src = c.toDataURL("image/jpeg", 0.85);
  } catch { return toast("That image couldn't be read"); }
  const { error } = await sb.from("scenes").update({ ref: src }).eq("id", sceneId);
  error ? toast("Couldn't save the reference: " + error.message) : showRef(src);
}

// ---- the canvas: select, move, scale, rotate ----
const pt = (e) => { const r = cv.getBoundingClientRect(); return [((e.clientX - r.left) * doc.w) / r.width, ((e.clientY - r.top) * viewH()) / r.height]; };
const hc = document.createElement("canvas").getContext("2d");
function hit(px, py) { // the layer under the pointer; a part of an instance picks the instance, a part of a group the group (unless you're inside it already)
  const D = expand(ED()), top = (K) => {
    let L = K.of ? doc.layers.find((x) => x.id === K.of) : K;
    const chain = []; for (let p = L, n = 0; p && n < 20; p = doc.layers.find((x) => x.id === p.parent), n++) chain.push(p);
    const S = cur();
    if (S && chain.includes(S)) return S; // the selected group (or layer) stays selected: double-click goes in
    if (S?.parent && chain.some((x) => x.id === S.parent)) return chain.find((x) => x.parent === S.parent) ?? L; // inside a group already: its other parts
    return [...chain].reverse().find((x) => x.type === "group") ?? L; // the outermost group
  };
  for (const L of order(D, T).reverse()) {
    const [u, v] = apply(invert(matrix(D, L, T)), px, py), [x0, y0, x1, y1] = lbox(L, T);
    if (L.type === "path" || L.type === "ellipse") { hc.lineWidth = Math.max(L.strokeWidth, 10); const p = shape(L, T, D); if ((L.fillType !== "none" && hc.isPointInPath(p, u, v)) || hc.isPointInStroke(p, u, v)) return top(L); }
    else if (u >= Math.min(x0, -4) && u <= Math.max(x1, 4) && v >= Math.min(y0, -4) && v <= Math.max(y1, 4)) return top(L);
  }
}
function moveFrame(L) { // how its x/y move it on the canvas (through its parent, its depth and the camera), so a drag follows the pointer
  const k = { ...L.keys }, X = at(L, "x", T), Y = at(L, "y", T), o = (dx, dy) => matrix(ED(), { ...L, keys: k, x: X + dx, y: Y + dy }, T).slice(4);
  delete k.x, delete k.y;
  const [a, b, c] = [o(0, 0), o(1, 0), o(0, 1)];
  return [b[0] - a[0], b[1] - a[1], c[0] - a[0], c[1] - a[1], 0, 0];
}
let drag = null;
const onDown = (e) => {
  const [px, py] = pt(e), tol = (14 * doc.w) / cv.getBoundingClientRect().width;
  if (pen) return penDown(Math.round(px), Math.round(py), tol), cv.setPointerCapture(e.pointerId);
  pause(), (drag = null);
  if (brush) return sculptDown(px, py), drag && cv.setPointerCapture(e.pointerId);
  const E = editing(), ph = E && pointAt(E, px, py, tol);
  if (ph && !ph.h && e.altKey) pathAll(E, (c) => curvePoint(c, ph.n)), (ph.h = "pull"), (ph.c = toCmds(at(E, "d", T))); // Alt-drag an anchor: pull out smooth handles
  if (ph) return (pe.n = ph.n), (drag = { k: "pt", L: E, h: ph.h, px, py, c0: ph.c, inv: invert(matrix(ED(), E, T)), smooth: smooth(ph.c, anchors(ph.c)[ph.n]), moved: false }), cv.setPointerCapture(e.pointerId), paint();
  if (E) pe.n = -1;
  const S = cur();
  if (S && !S.hidden && !E) { const h = handles(S); for (const k of ["rotate", "scale"]) if (Math.hypot(px - h[k][0], py - h[k][1]) < tol) drag = { k, L: S }; }
  if (!drag) {
    const L = hit(px, py);
    if (e.button === 2) return L && !selected().includes(L) && select(L.id); // right-click: pick what's under it, keep a selection it's part of (the menu does the rest)
    if (e.shiftKey) return L && select(L.id, true); // Shift-click: add or take away
    if (!L || !selected().includes(L)) select(L?.id ?? null);
    if (L) drag = { k: "move", L, all: selected().filter((x) => !selected().some((y) => y !== x && within(x, y.id))).map((x) => ({ L: x, X: at(x, "x", T), Y: at(x, "y", T), inv: invert(moveFrame(x)) })) }; // all of them, once each
  }
  if (!drag) return;
  const L = drag.L, m = matrix(ED(), L, T), [CX, CY] = apply(m, L.px ?? 0, L.py ?? 0);
  Object.assign(drag, { px, py, X: at(L, "x", T), Y: at(L, "y", T), CX, CY, inv: invert(moveFrame(L)), S: at(L, "scale", T), R: at(L, "rotation", T), d0: Math.hypot(px - CX, py - CY) || 1, a0: Math.atan2(py - CY, px - CX), moved: false });
  cv.setPointerCapture(e.pointerId);
};
const onMove = (e) => {
  if (pen) return penMove(...pt(e).map(Math.round));
  if (brush && !drag) return (brush.at = pt(e)), paint();
  if (!drag) return;
  if (drag.k === "sculpt") return sculptMove(...pt(e));
  const [px, py] = pt(e), d = drag, L = d.L;
  if (!d.moved) snap(), (d.moved = true);
  if (d.k === "move") for (const { L: x, X, Y, inv: i } of d.all) { const [dx, dy] = [px - d.px, py - d.py]; put(x, "x", Math.round(X + i[0] * dx + i[2] * dy)), put(x, "y", Math.round(Y + i[1] * dx + i[3] * dy)); } // each in its parent's coordinates
  if (d.k === "pt") movePoint(d, ...apply(d.inv, px, py), e.altKey);
  if (d.k === "scale") put(L, "scale", +((d.S * Math.hypot(px - d.CX, py - d.CY)) / d.d0).toFixed(3));
  if (d.k === "rotate") { const r = d.R + ((Math.atan2(py - d.CY, px - d.CX) - d.a0) * 180) / Math.PI; put(L, "rotation", e.shiftKey ? Math.round(r / 15) * 15 : Math.round(r)); }
  changed();
};
const onUp = () => (drag = null) || (pen && (pen.down = false));
const onDbl = (e) => {
  if (pen) return penDone(false);
  if (brush) return;
  const [px, py] = pt(e), E = editing(), S = cur();
  if (!E && S?.type === "group") { // into the group: the part under the pointer, one level down
    const D = expand(ED());
    for (const K of order(D, T).reverse()) {
      if (!within(K, S.id, D) || K.of) continue;
      const [u, v] = apply(invert(matrix(D, K, T)), px, py), [x0, y0, x1, y1] = lbox(K, T);
      if (u >= x0 && u <= x1 && v >= y0 && v <= y1) { let c = K; while (c.parent && c.parent !== S.id) c = doc.layers.find((x) => x.id === c.parent); return select(c.id); }
    }
    return;
  }
  if (!E) return editPoints(hit(px, py));
  const s = segAt(E, px, py, (10 * doc.w) / cv.getBoundingClientRect().width);
  if (s) pathAll(E, (c) => insertPoint(c, s.i, s.t)), (pe.n = anchors(toCmds(E.d)).findIndex((a) => a.i === s.i)), changed();
};

// ---- the sculpt brush: drag the outline of a shape to push it in or pull it out, like clay; [ and ] size the brush ----
let brush = null; // { r: its radius (canvas px), at: the pointer }
export function toggleSculpt() {
  if (brush) brush = null;
  else pen && penTool(false), (pe = null), (brush = { r: 40, at: null }), cur() && !ONLY.shape(cur()) && select(null);
  cv && (cv.style.cursor = brush ? "none" : ""), paint(), notify();
}
const sculptable = (L) => L && !L.hidden && ONLY.shape(L);
function sculptDown(px, py) {
  const L = sculptable(cur()) ? cur() : hit(px, py);
  if (!sculptable(L)) return toast("Pick a shape to sculpt: a rectangle, ellipse or path");
  select(L.id), (drag = { k: "sculpt", L, px, py, moved: false });
}
function sculptMove(px, py) {
  const d = drag, L = d.L;
  if (!d.moved) { // the first move: one undo step that makes it a path and adds points under the brush, then the drag bends them
    const m = matrix(ED(), L, T);
    snap(), toPath(L), (d.moved = true), (d.inv = invert(m)), ([d.u0, d.v0] = apply(d.inv, d.px, d.py)), (d.r = brush.r / (Math.hypot(m[0], m[1]) || 1));
    try { const steps = refine(toCmds(at(L, "d", T)), d.u0, d.v0, d.r); pathAll(L, (c) => replay(c, steps), true); } catch {} // keys that don't line up: bend the points there are
    d.c0 = toCmds(at(L, "d", T));
  }
  const [u, v] = apply(d.inv, px, py);
  (brush.at = [px, py]), put(L, "d", fromCmds(sculpt(d.c0, d.u0, d.v0, d.r, u - d.u0, v - d.v0))), changed();
}
function drawBrush() {
  const L = cur();
  g.setTransform(RES, 0, 0, RES, 0, 0), (g.globalAlpha = 1), (g.filter = "none"), (g.strokeStyle = "#7b4bd6"), (g.lineWidth = 1.5 * K);
  if (sculptable(L)) { g.setLineDash([5 * K, 4 * K]), g.beginPath(); const h = handles(L); h.corners.forEach(([x, y]) => g.lineTo(x, y)), g.closePath(), g.stroke(), g.setLineDash([]); }
  if (brush.at) g.beginPath(), g.arc(...brush.at, brush.r, 0, 2 * Math.PI), g.stroke(), (g.fillStyle = "#7b4bd6"), g.beginPath(), g.arc(...brush.at, 2 * K, 0, 2 * Math.PI), g.fill();
}
export const convertToPath = (L) => (snap(), toPath(L), changed());

// ---- the pen: click for a corner point, drag for a smooth one; click the first point to close, Enter or double-click to finish ----
let pen = null; // { pts: [{ x, y, ix, iy, ox, oy }] (canvas coordinates), at: the pointer, down }
function penTool(on) {
  if (!on) pen = null;
  else pause(), select(null), (brush = null), (pen = { pts: [], at: null, down: false });
  cv && (cv.style.cursor = on ? "crosshair" : ""), paint(), notify();
}
export const togglePen = () => (pen ? penDone(false) : penTool(true));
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
  g.setTransform(RES, 0, 0, RES, 0, 0), (g.globalAlpha = 1), (g.filter = "none"), (g.strokeStyle = "#7b4bd6"), (g.lineWidth = 1.5 * K);
  if (!l) return;
  const c = penCmds(P, false);
  if (pen.at && !pen.down) c.push(["C", l.ox, l.oy, ...pen.at, ...pen.at]); // the next side, following the pointer
  g.beginPath();
  for (const s of c) s[0] === "M" ? g.moveTo(s[1], s[2]) : s[0] === "L" ? g.lineTo(s[1], s[2]) : g.bezierCurveTo(...s.slice(1));
  g.stroke(), (g.fillStyle = "#fff");
  if (l.ox !== l.x || l.oy !== l.y) for (const [hx, hy] of [[l.ix, l.iy], [l.ox, l.oy]]) g.beginPath(), g.moveTo(l.x, l.y), g.lineTo(hx, hy), g.stroke(), g.beginPath(), g.arc(hx, hy, 3.5 * K, 0, 2 * Math.PI), g.fill(), g.stroke();
  P.forEach((q, i) => { (g.fillStyle = i === 0 && P.length > 2 ? "#7b4bd6" : "#fff"), g.fillRect(q.x - 4 * K, q.y - 4 * K, 8 * K, 8 * K), g.strokeRect(q.x - 4 * K, q.y - 4 * K, 8 * K, 8 * K); });
}

// ---- a path's points (double-click it): drag anchors and handles, double-click the outline to add a point, Delete removes the selected one ----
function editing() { const L = cur(); return pe && L?.id === pe.id && !L.hidden ? L : null; }
function pathAll(L, fn, snapped) { // the same change to the shape and every key of it, so a morph still lines up
  const ks = L.keys.d ?? [], v = [L.d, ...ks.map((k) => k.value)].map((d) => fromCmds(fn(toCmds(d))));
  snapped || snap(), (L.d = v[0]), ks.forEach((k, i) => (k.value = v[i + 1]));
}
export function editPoints(L) {
  if (L?.type !== "path" || L.hidden) return;
  if (sel !== L.id) select(L.id);
  pathAll(L, (c) => c), (pe = { id: L.id, n: -1 }), changed(); // absolute commands: each point is just numbers
}
function pointAt(L, px, py, tol) { // the anchor or handle under the pointer: the selected anchor's handles first
  const m = matrix(ED(), L, T), c = toCmds(at(L, "d", T)), A = anchors(c), near = (u, v) => { const [x, y] = apply(m, u, v); return Math.hypot(x - px, y - py) < tol; };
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
  const m = matrix(ED(), L, T), c = toCmds(at(L, "d", T));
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
  const m = matrix(ED(), L, T), c = toCmds(at(L, "d", T)), P = (u, v) => apply(m, u, v);
  g.setTransform(RES, 0, 0, RES, 0, 0), (g.globalAlpha = 1), (g.filter = "none"), (g.strokeStyle = "#7b4bd6"), (g.lineWidth = K), g.beginPath();
  for (const s of c) s[0] === "M" ? g.moveTo(...P(s[1], s[2])) : s[0] === "L" ? g.lineTo(...P(s[1], s[2])) : s[0] === "C" ? g.bezierCurveTo(...P(s[1], s[2]), ...P(s[3], s[4]), ...P(s[5], s[6])) : g.closePath();
  g.stroke();
  anchors(c).forEach((A, n) => {
    const [x, y] = P(A.x, A.y);
    for (const h of [A.in, A.out]) {
      if (!h) continue;
      const [hx, hy] = P(c[h[0]][h[1]], c[h[0]][h[1] + 1]);
      if (Math.hypot(hx - x, hy - y) < 1) continue;
      g.beginPath(), g.moveTo(x, y), g.lineTo(hx, hy), g.stroke(), (g.fillStyle = "#fff"), g.beginPath(), g.arc(hx, hy, 3.5 * K, 0, 2 * Math.PI), g.fill(), g.stroke();
    }
    (g.fillStyle = n === pe.n ? "#7b4bd6" : "#fff"), g.fillRect(x - 4 * K, y - 4 * K, 8 * K, 8 * K), g.strokeRect(x - 4 * K, y - 4 * K, 8 * K, 8 * K);
  });
}
export const stopEditing = () => ((pe = null), paint(), notify());
function delPoint() {
  try { pathAll(editing(), (c) => deletePoint(c, pe.n)), (pe.n = -1), changed(); } catch (err) { toast(err.message); }
}

export function moveLayer(L, d) { const i = doc.layers.indexOf(L), j = i + d; if (j < 0 || j >= doc.layers.length) return; snap(), ([doc.layers[i], doc.layers[j]] = [doc.layers[j], doc.layers[i]]), changed(); }
export const toggleHidden = (L) => (snap(), (L.hidden = !L.hidden), changed());
export function remove(L) { // with others selected, they all go
  const all = more.length && selected().includes(L) ? selected() : [L];
  snap();
  for (const x of all) doc.layers.splice(doc.layers.indexOf(x), 1);
  if (all.some((x) => x.id === sel)) (sel = null), (more = []);
  (selKey = null), rebuild();
}
// ---- groups: layers wrapped in an empty layer that moves, scales, fades and animates them together (and can be a component) ----
export function group() {
  const list = selected();
  if (!list.length) return;
  const P = doc.layers.find((x) => x.id === list[0].parent), pts = list.flatMap((x) => handles(x).corners), xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
  const [x, y] = apply(P ? invert(matrix(ED(), P, T)) : [1, 0, 0, 1, 0, 0], (Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...ys) + Math.max(...ys)) / 2);
  snap();
  const G = layer("group", { name: `Group ${doc.layers.filter((l) => l.type === "group").length + 1}`, x: Math.round(x), y: Math.round(y), w: 0, h: 0, fillType: "none", parent: P?.id ?? "" });
  doc.layers.splice(Math.max(...list.map((l) => doc.layers.indexOf(l))) + 1, 0, G); // above its parts in the list (a group draws nothing itself)
  for (const l of list) reparent(l, G.id);
  (sel = G.id), (more = []), (selKey = null), rebuild();
  return G;
}
export function ungroup(G = cur()) {
  if (G?.type !== "group") return;
  snap();
  const kids = doc.layers.filter((l) => l.parent === G.id);
  for (const l of kids) reparent(l, G.parent);
  doc.layers.splice(doc.layers.indexOf(G), 1), (sel = kids[0]?.id ?? null), (more = kids.slice(1).map((l) => l.id)), rebuild();
}
export const componentFromSelection = () => { const L = more.length ? group() : cur(); L && !L.component && L.type !== "instance" && makeComponent(L); };

// ---- inspector ----
export const ONLY = { text: (L) => L.type === "text", box: (L) => (!L.flow || L.fixH) && !["text", "path", "camera", "instance", "group"].includes(L.type), drawn: (L) => L.type !== "camera", width: (L) => (L.type === "text" ? L.wrap : (!L.flow || L.fixW) && !["path", "camera", "instance", "group"].includes(L.type)),
  flows: (L) => ["rect", "group"].includes(L.type), flowing: (L) => !!L.flow, hugs: (L) => !!L.flow || L.type === "instance", inflow: (L) => !!doc.layers.find((P) => P.id === L.parent)?.flow, path: (L) => L.type === "path", rect: (L) => L.type === "rect",
  nonimage: (L) => !["image", "camera", "instance", "group"].includes(L.type), instance: (L) => L.type === "instance", camera: (L) => !L.parent && L.type !== "camera" && doc.layers.some((x) => x.type === "camera" && !x.parent), shape: (L) => ["rect", "ellipse", "path"].includes(L.type), linear: (L) => L.fillType === "linear", grad: (L) => ["linear", "radial"].includes(L.fillType) && L.type !== "text" };
export const FIELDS = [["name", "Name", "text"], ["parent", "Attached to", "select"], ["on", "Drawings", "select"], ["text", "Text", "textarea", "text"], ["font", "Font", "select", "text"], ["weight", "Weight", "select", "text"], ["size", "Font size", "number", "text"],
  ["lineHeight", "Line height", "number", "text"], ["letterSpacing", "Letter spacing", "number", "text"], ["align", "Align", "select", "text"], ["wrap", "Wrap to width", "check", "text"], ["d", "Path", "text", "path"], ["x", "X", "number"], ["y", "Y", "number"],
  ["w", "Width", "number", "width"], ["h", "Height", "number", "box"], ["radius", "Corner radius", "number", "rect"], ["z", "Depth Z", "number"], ["rotation", "Rotation °", "number"], ["rx", "Tilt X °", "number"], ["ry", "Tilt Y °", "number"], ["scale", "Scale", "number"], ["sx", "Stretch X", "number", "drawn"], ["sy", "Stretch Y", "number", "drawn"],
  ["px", "Pivot X", "number", "drawn"], ["py", "Pivot Y", "number", "drawn"], ["opacity", "Opacity", "number", "drawn"],
  ["fillType", "Fill type", "select", "nonimage"], ["fill", "Fill", "color", "nonimage"], ["fill2", "Gradient to", "color", "grad"], ["angle", "Gradient angle", "number", "linear"],
  ["stroke", "Stroke", "color", "nonimage"], ["strokeWidth", "Stroke width", "number", "nonimage"], ["trimStart", "Trim start", "number", "shape"], ["trimEnd", "Trim end", "number", "shape"], ["blur", "Blur", "number", "drawn"], ["start", "Starts at (s)", "number", "instance"], ["fixed", "Ignore camera", "check", "camera"], ["clip", "Clip content", "check", "shape"], ["lens", "Lens ×", "number", "shape"],
  ["flow", "Direction", "select", "flows"], ["gap", "Gap", "number", "flowing"], ["pad", "Padding ↔", "number", "flowing"], ["padY", "Padding ↕", "number", "flowing"], ["flowAlign", "Align", "select", "flowing"], ["fixW", "Fixed width", "check", "flowing"], ["fixH", "Fixed height", "check", "flowing"], ["growCenter", "Grow from centre", "check", "hugs"], ["free", "Ignore auto layout", "check", "inflow"]];
export const isUnder = (L, id) => { for (let p = L, n = 0; p && n < 20; p = doc.layers.find((x) => x.id === p.parent), n++) if (p.id === id) return true; return false; };
function reparent(L, pid) { // attach without a jump: keep where it is on the canvas, now in the new parent's coordinates
  const w = matrix(ED(), L, T), P = doc.layers.find((p) => p.id === pid), pm = P ? matrix(ED(), P, T) : [1, 0, 0, 1, 0, 0], [x, y] = apply(invert(pm), ...apply(w, L.px ?? 0, L.py ?? 0)).map((v, i) => v - ([L.px, L.py][i] ?? 0));
  const ang = (m) => (Math.atan2(m[1], m[0]) * 180) / Math.PI, sc = (m) => Math.hypot(m[0], m[1]);
  (L.parent = pid), put(L, "x", Math.round(x)), put(L, "y", Math.round(y)), put(L, "rotation", Math.round(ang(w) - ang(pm))), put(L, "scale", +(sc(w) / sc(pm)).toFixed(3));
}
// ---- inspector and timeline actions ----
export function setProp(L, p, v, type) { // an inspector field: a select applies at once, typing is one undo step per burst
  if ((p === "fill" || p === "stroke") && L[p + "Var"]) delete L[p + "Var"]; // painted by hand: no longer linked to a named colour
  if (p === "growCenter") return snap(), setGrowCenter(doc, L, v), changed(); // without a jump
  if (type === "select" || type === "check") return snap(), p === "parent" ? reparent(L, v) : (L[p] = p === "weight" ? +v : v), changed();
  snap(L.id + p), put(L, p, v), changed();
}
export { toggleKey, keyAt };
// Text animation (entrance and exit): burst groups typing into one undo step
export function setTextAnim(L, list, burst) {
  burst ? snap(L.id + "textAnim" + burst) : snap();
  list.length ? (L.textAnim = cleanTextAnim(list)) : delete L.textAnim;
  changed();
}
// Per-corner radius [top-left, top-right, bottom-right, bottom-left]; null: back to one radius for all four
export const setRadii = (L, r) => { snap(L.id + "radii"); r ? (L.radii = r.map((v) => Math.max(0, +v || 0))) : delete L.radii; changed(); };
// Colour variables: named colours a layer's fill or stroke can follow (changing one repaints every layer linked to it)
export const linkColor = (L, p, name) => { snap(); if (!name) delete L[p + "Var"]; else (L[p + "Var"] = name), put(L, p, doc.colors[name]); changed(); };
// A colour belongs to the file: a change here reaches its other frames too (and the components drawn there), as the agent's set_colors does.
// They go out right after the frame's own save (which may also update those frames' components), one write per frame for a burst of changes.
let colorOut = null;
const dropColor = (d, name) => { delete d.colors?.[name]; for (const L of [...d.layers, ...Object.values(d.components ?? {}).flatMap((c) => c.layers)]) for (const p of ["fill", "stroke"]) if (L[p + "Var"] === name) delete L[p + "Var"]; };
function colorsEverywhere(change) {
  const fid = fileOf()?.id;
  if (fid) colorOut = { fid, here: sceneId, c: { ...(colorOut?.fid === fid ? colorOut.c : {}), ...change } };
}
async function flushColors() {
  if (!colorOut) return;
  const { fid, here, c } = colorOut; colorOut = null;
  const { data } = await sb.from("scenes").select("id,doc").eq("file_id", fid).neq("id", here);
  for (const r of data ?? []) {
    if (!r.doc?.layers) continue;
    const before = JSON.stringify(r.doc);
    for (const [n, v] of Object.entries(c)) v ? paintColors(r.doc, { [n]: v }) : dropColor(r.doc, n);
    if (JSON.stringify(r.doc) !== before) await sb.from("scenes").update({ doc: r.doc }).eq("id", r.id);
  }
}
export const setColor = (name, hex) => { if (!/^#[0-9a-f]{6}$/i.test(hex)) return; snap("color " + name), paintColors(doc, { [name]: hex }), changed(), colorsEverywhere({ [name]: hex }); };
export const removeColor = (name) => { snap(), dropColor(doc, name), changed(), colorsEverywhere({ [name]: "" }); }; // its layers keep the colour, unlinked
export async function addColor() {
  const n = (await askFor("Name the colour (letters, digits, - or _)", ""))?.trim();
  if (!n) return;
  if (!VAR.test(n)) return toast("A colour's name starts with a letter: letters, digits, - and _ (up to 32)");
  if (doc.colors?.[n]) return toast(`There's already a colour called ${n}`);
  const L = cur(), hex = L && /^#[0-9a-f]{6}$/i.test(L.fill) ? L.fill : "#7b4bd6"; snap(), (doc.colors = { ...doc.colors, [n]: hex }), changed(), colorsEverywhere({ [n]: hex });
}
export const setDuration = (v) => { if (!Number.isFinite(v)) return; snap(), (doc.duration = clamp(v, 0.2, 20)), (T = clamp(T, 0, doc.duration)), changed(); };
export const simulateCur = (kind) => { // physics, baked into the selected layer's keyframes (Undo takes it back)
  const L = cur(), d = structuredClone(doc);
  try { simulate(d, L.id, kind); } catch (e) { return toast(e.message); }
  snap(), (doc = d), changed(), toast(`${kind[0].toUpperCase() + kind.slice(1)} baked into keyframes`);
};
export const setSize = ([, w, h, ui]) => (snap(), Object.assign(doc, { w, h }), ui ? (doc.ui = true) : delete doc.ui, changed());
export const setFrame = (k, v) => { // the frame panel: w, h (100–2000 px), background
  if (k === "bg") return /^#[0-9a-f]{6}$/i.test(v) && (snap("bg"), (doc.bg = v), changed());
  if (k === "ch") { // a scrolling page: taller than the screen, scrolled by a Scroll camera (added with a top-to-bottom scroll to start from)
    snap("ch");
    if (!(v > doc.h)) return delete doc.ch, (doc = clean(doc)), changed();
    doc.ch = Math.round(clamp(v, doc.h + 1, 20000));
    const S = doc.layers.find((L) => L.type === "camera" && !L.parent), ks = S?.name === "Scroll" && S.keys.y;
    if (ks?.length === 2) ks[1].value = doc.ch - doc.h / 2; // still the scroll it started with: to the new bottom
    if (!S) doc.layers.push(layer("camera", { name: "Scroll", x: doc.w / 2, y: doc.h / 2, w: 0, h: 0, keys: { y: [{ t: 0, value: doc.h / 2, ease: "ease-in-out" }, { t: doc.duration, value: doc.ch - doc.h / 2, ease: "ease-in-out" }] } }));
    return (doc = clean(doc)), changed(); // in its saved form, so the save coming back isn't taken for someone else's edit
  }
  if (!Number.isFinite(v)) return;
  snap("size" + k), (doc[k] = Math.round(clamp(v, 100, 2000))), changed();
};
// on twos or threes: the scene's drawings held for 2 or 3 frames (1: smooth)
export const setHold = (v) => (snap(), v > 1 ? (doc.on = v) : delete doc.on, changed());
export const setLoop = (on) => (snap(), (doc.loop = on), changed());
export const setOnion = (on) => ((onion = on), paint(), notify());
export const setEase = (e) => { if (!selKey || !easeOf(e)) return toast("That isn't a valid cubic-bezier"); snap(), (selKey.k.ease = e), changed(); };
export const seek = (t) => (pause(), (T = Math.round(clamp(t, 0, doc.duration) * FPS) / FPS), changed());
export const pickKey = (L, p, k) => (pause(), (selKey = { L, p, k }), (T = k.t), changed());
let keyDragged = false;
export function dragKey(k, ks, t) { // a key dragged along its track; keys never share a time
  t = Math.round(clamp(t, 0, doc.duration) * FPS) / FPS;
  if (t === k.t || ks.some((x) => x !== k && Math.abs(x.t - t) < 1e-3)) return;
  if (!keyDragged) snap(), (keyDragged = true);
  (k.t = T = t), ks.sort((a, b) => a.t - b.t), changed();
}
export const endKeyDrag = () => (keyDragged = false);
export function delKey() {
  if (!selKey) return;
  const { L, p, k } = selKey, ks = L.keys[p];
  snap(), ks.splice(ks.indexOf(k), 1), (L[p] = k.value);
  if (!ks.length) delete L.keys[p];
  (selKey = null), changed();
}
// ---- playback ----
let raf = 0, last = 0, played = false; // played: through to the end, at least once
let film = null, shot = 0; // a page played as a film: its frames' docs in board order, each once
const toShot = (i) => { (shot = i), (doc = film[i]), rebuild(), fit(); };
function play() {
  if (playing) return pause();
  if (!doc.loop && T >= doc.duration) (T = 0), film && shot && toShot(0);
  (playing = true), fitIfLost(), (last = performance.now()), notify();
  const step = (now) => {
    T += Math.min(now - last, 250) / 1000, (last = now); // capped: a tab opened or left in the background carries on where it was
    if (T >= doc.duration && film && shot < film.length - 1) (T -= doc.duration), toShot(shot + 1);
    if (T >= doc.duration) (played = true), doc.loop ? (T %= doc.duration) : ((T = doc.duration), pause());
    paint(), notify();
    if (playing) raf = requestAnimationFrame(step);
  };
  raf = requestAnimationFrame(step);
}
function pause() {
  if (!playing) return;
  (playing = false), cancelAnimationFrame(raf), paint(), notify();
}
export { play, pause };
addEventListener("keydown", (e) => {
  const el = e.composedPath()[0]; // the real target, even inside the chat bar's shadow DOM
  if (home || el.getRootNode?.() !== document || el.isContentEditable || el.closest?.("input, select, textarea")) return;
  const mod = e.metaKey || e.ctrlKey, k = e.key.toLowerCase();
  if (viewer) return void (e.key === " " && !el.closest?.("button, a") && link && !link.gone && (e.preventDefault(), play()));
  if (pen && (e.key === "Enter" || e.key === "Escape")) return e.preventDefault(), penDone(false);
  if (pen && (e.key === "Delete" || e.key === "Backspace")) return e.preventDefault(), pen.pts.pop(), paint();
  if (mod && e.code === "KeyG") e.preventDefault(), e.shiftKey ? ungroup() : group();
  else if (mod && e.altKey && e.code === "KeyK") e.preventDefault(), componentFromSelection();
  else if (mod && (k === "=" || k === "+")) e.preventDefault(), setZoom(zoom * 1.25);
  else if (mod && k === "-") e.preventDefault(), setZoom(zoom / 1.25);
  else if (mod && k === "0") e.preventDefault(), fit();
  else if (mod && k === "1") e.preventDefault(), fitAll();
  else if (mod && k === "z") e.preventDefault(), e.shiftKey ? swap(future, past) : swap(past, future);
  else if (mod && k === "y") e.preventDefault(), swap(future, past);
  else if (e.key === " " && !el.closest?.("button")) e.preventDefault(), play();
  else if (e.key === "Escape" && catalog) openCatalog(false);
  else if (e.key === "Escape" && pe) stopEditing();
  else if (e.key === "Escape" && sel && !brush) select(null);
  else if (e.key === "Escape" && brush) toggleSculpt();
  else if (brush && (e.key === "[" || e.key === "]")) (brush.r = clamp(brush.r * (e.key === "]" ? 1.25 : 0.8), 8, 300)), paint();
  else if (e.key === "Delete" || e.key === "Backspace") selKey ? delKey() : editing() && pe.n >= 0 ? delPoint() : cur() && remove(cur());
});

// ---- export: GIF (no library; adapted from the Pop Art Studio), video, share link ----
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
export const exportGif = async () => {
  pause(), await fontsLoaded();
  const { c, list } = frames(20);
  download(new Blob([await gif(list, c.width, c.height, 50)], { type: "image/gif" }), "onionskin.gif");
};
const svgOf = (d, t) => `<svg xmlns="http://www.w3.org/2000/svg" width="${d.w}" height="${d.h}" viewBox="0 0 ${d.w} ${d.h}">${frameSvg(d, t)}</svg>`; // text is outlines: no fonts needed to view it
export const exportCss = async () => { // the motion as CSS @keyframes, to build it with
  const name = scenes.find((r) => r.id === sceneId)?.name ?? "scene", css = toCss(doc, name);
  download(new Blob([css], { type: "text/css" }), "onionskin.css");
  await navigator.clipboard?.writeText(css).then(() => toast("CSS downloaded and copied"), () => {});
};
export const exportAnimatedSvg = async () => { // the animation as one SVG that plays what the editor draws, and its static fallback (the first frame)
  await fontsLoaded();
  const name = (scenes.find((r) => r.id === sceneId)?.name ?? "onionskin").replace(/[^\w-]+/g, "-").slice(0, 60), a = animatedSvg(doc, { id: "os" });
  download(new Blob([a.svg], { type: "image/svg+xml" }), `${name}.svg`);
  setTimeout(() => download(new Blob([staticSvg(doc, 0, { id: "os" })], { type: "image/svg+xml" }), `${name}-static.svg`), 400);
  toast(`Animated SVG (${Math.round(a.bytes / 1024)} KB) and its static fallback downloaded`);
};
export const exportSvg = async () => { // the frame at the playhead, as vector
  await fontsLoaded();
  const svg = svgOf(doc, T);
  download(new Blob([svg], { type: "image/svg+xml" }), `onionskin-${T.toFixed(2)}s.svg`);
};
export const exportVideo = async (asFilm) => {
  const shots = asFilm === true ? framesOf(pageOf()).map((r) => (r.id === sceneId ? doc : board[r.id])).filter(Boolean) : [doc], end = shots.reduce((a, d) => a + d.duration, 0);
  await Promise.all(shots.map((d) => fontsLoaded(d)));
  const type = ["video/mp4;codecs=avc1", "video/mp4", "video/webm;codecs=vp9", "video/webm"].find((t) => window.MediaRecorder?.isTypeSupported(t));
  if (!type) throw new Error("This browser can't record video; try Export GIF");
  pause();
  const c = document.createElement("canvas"), gg = c.getContext("2d"), chunks = [], o = document.createElement("canvas"), og = o.getContext("2d");
  const frame = (t) => { // the shot playing at t, drawn at its own size and fitted in
    let i = 0; while (i < shots.length - 1 && t >= shots[i].duration) (t -= shots[i].duration), i++;
    const d = shots[i], z = Math.min(c.width / d.w, c.height / d.h);
    if (shots.length === 1) return draw(gg, Math.min(t, d.duration), 2);
    (o.width = d.w * 2), (o.height = d.h * 2), draw(og, Math.min(t, d.duration), 2, undefined, d);
    gg.setTransform(1, 0, 0, 1, 0, 0), (gg.fillStyle = d.bg), gg.fillRect(0, 0, c.width, c.height), gg.drawImage(o, (c.width - d.w * z) / 2, (c.height - d.h * z) / 2, d.w * z, d.h * z);
  };
  (c.width = shots[0].w * 2), (c.height = shots[0].h * 2), frame(0);
  const rec = new MediaRecorder(c.captureStream(30), { mimeType: type, videoBitsPerSecond: 6e6 }), done = new Promise((r) => (rec.onstop = r));
  (rec.ondataavailable = (ev) => chunks.push(ev.data)), rec.start();
  const t0 = performance.now();
  await new Promise((res) => { const step = () => { const t = (performance.now() - t0) / 1000; frame(Math.min(t, end)); t < end ? requestAnimationFrame(step) : res(); }; requestAnimationFrame(step); });
  rec.stop(), await done;
  download(new Blob(chunks, { type }), `onionskin.${type.includes("mp4") ? "mp4" : "webm"}`);
};
const b64url = (b) => { let s = ""; for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000)); return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""); };
export const publishFilm = async () => {
  const list = framesOf(pageOf()), todo = list.filter((r) => !r.share);
  if (todo.length && !(await sure(`Publish all ${list.length} frames on this page as one film? Anyone with the link can watch them, each at its latest version.`, { ok: "Publish" }))) return;
  for (const r of todo) { const share = [...crypto.getRandomValues(new Uint8Array(10))].map((b) => "abcdefghijklmnopqrstuvwxyz0123456789"[b % 36]).join(""), { error } = await sb.from("scenes").update({ share }).eq("id", r.id); if (error) return toast(error.message); r.share = share; }
  await listScenes(), copy(`${location.origin}/s/${list.map((r) => r.share).join("-")}`, "Film link copied: it plays the page's frames in order");
};
export const playPage = () => location.assign("/app?film=" + pageOf()?.id);
export const shareUrl = (r) => `${location.origin}/s/${r.share}`;
const copy = async (url, msg) => { try { await navigator.clipboard.writeText(url), toast(msg); } catch { askFor("Copy this link", url, { ok: "Done" }); } };
export const publish = async (id = sceneId) => { // a link that plays this scene's latest version, until unpublished
  const r = scenes.find((x) => x.id === id);
  if (r?.share) return copy(shareUrl(r), "Link copied");
  const share = [...crypto.getRandomValues(new Uint8Array(10))].map((b) => "abcdefghijklmnopqrstuvwxyz0123456789"[b % 36]).join("");
  const { error } = await sb.from("scenes").update({ share }).eq("id", id);
  if (error) return toast(error.message);
  await listScenes(), refreshEmbed(), copy(shareUrl({ share }), "Published: link copied. It always plays the latest version.");
};
export const copyEmbed = () => { // HTML for any site: the published scene as a looping animated SVG, always the latest version; a still for people who turn off motion
  const r = scenes.find((x) => x.id === sceneId), u = `${location.origin}/embed/${r.share}`, alt = r.name.replace(/[&<"]/g, (c) => `&#${c.charCodeAt(0)};`);
  copy(`<picture><source srcset="${u}?still=0" media="(prefers-reduced-motion: reduce)"><img src="${u}" width="${doc.w}" height="${doc.h}" alt="${alt}" style="max-width:100%;height:auto"></picture>`, "Embed code copied: paste it into any web page");
};
let embedWk = null, embedTimer = 0;
const refreshEmbed = () => { // a published scene's embed follows its edits: rendered in a worker, kept in embeds for /embed/<share>
  const r = scenes.find((x) => x.id === sceneId);
  if (!user || !r?.share) return;
  const d = doc; // this scene's, even if you open another meanwhile
  clearTimeout(embedTimer), (embedTimer = setTimeout(() => {
    if (!embedWk) (embedWk = new Worker(new URL("./embedWorker.js", import.meta.url), { type: "module" })), (embedWk.onmessage = async ({ data: { scene, ...e } }) => {
      const { error } = await sb.from("embeds").upsert({ scene_id: scene, ...e, updated_at: new Date().toISOString() });
      if (error) console.warn("embed", error.message);
    });
    embedWk.postMessage({ scene: r.id, doc: d, id: "os" + r.share.slice(0, 8) });
  }, 2000));
};
export const unpublish = async (id = sceneId) => {
  const { error } = await sb.from("scenes").update({ share: null }).eq("id", id);
  error ? toast(error.message) : (await listScenes(), toast("Unpublished: the link no longer works"));
};
const filmPage = /^[0-9a-f-]{36}$/.exec(new URLSearchParams(location.search).get("film") ?? "")?.[0];
const opened = location.hash.startsWith("#d=") ? location.hash : /^\/s\/[a-z0-9]+(?:-[a-z0-9]+)*/.exec(location.pathname)?.[0] ?? (filmPage ? "/film" : ""); // a share link (/s/<id>, or an old #d= snapshot): it plays in the viewer, for anyone, whatever a chat app left on its end (a full stop, **)
const making = /^[a-z0-9]{8,24}$/.exec(new URLSearchParams(location.search).get("make") ?? "")?.[0]; // /app?make=<share slug>: making a card like that one (in the address, so it survives an email sign-in link opening in another tab or browser)
const starting = location.pathname === "/start"; // the steps for making something with your own AI: open to anyone, and where new accounts land
if (starting) localStorage.setItem("onion:started", "1");
const shareHash = opened || (making ? "/s/" + making : sessionStorage.getItem("remix") ?? ""); // or one being remixed after signing up
sessionStorage.removeItem("remix");
let mineShared = null, link = null; // mineShared: remixing your own link opens the scene itself; link: what the viewer shows ({ name, mine, gone }), once loaded
// a share link plays once, then offers Play again (the scene's own Loop setting stays for the studio, embeds and exports)
async function fromLink() {
  const slugs = /^\/s\/([a-z0-9]+(?:-[a-z0-9]+)+)$/.exec(shareHash)?.[1].split("-").slice(0, 40);
  if (slugs || (filmPage && shareHash === "/film")) {
    const rows = slugs ? await Promise.all(slugs.map((slug) => sb.rpc("shared_scene", { slug }).then((x) => x.data?.[0]))) : (await sb.from("scenes").select("id,name,doc,bx,by").eq("page_id", filmPage)).data?.sort((p, q) => p.bx - q.bx || p.by - q.by) ?? [];
    const ok = rows.filter((r) => clean(r?.doc));
    film = ok.map((r) => ({ ...clean(r.doc), loop: false })); // a looping shot plays once, then the cut
    if (!film.length) return (film = null), (doc = { ...demo(), layers: [] }), (link = { gone: "This film isn't shared anymore." }), rebuild(), false;
    await Promise.all(film.map((d) => fontsLoaded(d)));
    snap(), (doc = film[0]), (shot = 0), (sel = selKey = null), (T = 0), (link = { name: ok[0].name, mine: ok[0].id, film: film.length }), rebuild(), fit();
    return true;
  }
  const slug = /^\/s\/([a-z0-9]+)$/.exec(shareHash)?.[1];
  if (slug) {
    const { data, error } = await sb.rpc("shared_scene", { slug }), r = data?.[0], d = clean(r?.doc);
    if (!d) return (doc = { ...demo(), layers: [] }), (link = { gone: error ? "Couldn't open this animation. Check your connection and try again." : "This animation isn't shared anymore." }), rebuild(), opened || toast(link.gone), false;
    if (r.id && !opened && !making) return (mineShared = r.id), false;
    snap(), (doc = opened ? { ...d, loop: false } : d), (sel = selKey = null), (T = 0), (link = { name: r.name, mine: r.id, rest: d.loop ? d.poster : undefined }), rebuild(), fit(); // framed for the animation, not the placeholder it replaced
    return true;
  }
  const m = /#d=([\w-]+)/.exec(shareHash);
  if (!m) return false;
  try {
    const bin = Uint8Array.from(atob(m[1].replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
    const d = clean(JSON.parse(await new Response(new Blob([bin]).stream().pipeThrough(new DecompressionStream("deflate-raw"))).text()));
    if (!d) throw 0;
    snap(), (doc = opened ? { ...d, loop: false } : d), (sel = selKey = null), (T = 0), (link = { rest: d.loop ? d.poster : undefined }), rebuild(), fit();
    return true;
  } catch { (link = { gone: "That share link is broken." }), notify(), opened || toast(link.gone); return false; }
  finally { if (location.hash) history.replaceState(null, "", location.pathname); }
}

// ---- accounts and saved scenes (Supabase), and the agent (anymcp.chat, whose tools are our /mcp) ----
const sb = createClient(SUPABASE_URL, SUPABASE_KEY, { auth: { flowType: "pkce" } });
let user = null, sceneId = null, savedJSON = "", cloudTimer = 0, channel = null, scenes = [], files = [], projects = [], pages = [], project = new URLSearchParams(location.search).get("p"), agentOn = null, viewer = !!opened; // agentOn: null until we know (so the "turn it on" card doesn't flash)
let settings = location.pathname === "/settings", home = settings || (!/[?&]s=/.test(location.search) && !shareHash), thumbs = {}; // /app is your scenes, /app?s=<id> one of them in the studio
let mainsJSON = "", ours = []; // ours: our last saves, in their saved form
async function cloudSave() { // the user's edit: saved, and the agent's critique rounds start over
  if (!user || !sceneId) return;
  const j = JSON.stringify(doc);
  if (j === savedJSON) return;
  savedJSON = j, (ours = [...ours.slice(-9), JSON.stringify(clean(doc))]);
  const { error } = await sb.from("scenes").update({ doc, crit: {}, history: [], updated_at: new Date().toISOString() }).eq("id", sceneId);
  if (error) return (savedJSON = ""), toast("Couldn't save: " + error.message);
  refreshEmbed();
  const m = mainsOf(doc), here = sceneId;
  for (let n = 0, more = true; more && n < 5; n++) { more = false; for (const c of Object.values(m)) for (const L of c.layers) if (L.type === "instance" && doc.components?.[L.component] && !m[L.component]) (m[L.component] = doc.components[L.component]), (more = true); } // what a main holds copies of (and what those hold) travels with it
  const mj = JSON.stringify(m);
  if (mj === mainsJSON || !Object.keys(m).length) return;
  mainsJSON = mj;
  for (const r of scenes.filter((x) => x.file_id === fileOf(here)?.id && x.id !== here)) { // the file's other frames get the changed components
    const { data } = await sb.from("scenes").select("doc").eq("id", r.id).single(), c = { ...data?.doc?.components, ...m };
    if (data?.doc && JSON.stringify(c) !== JSON.stringify(data.doc.components)) await sb.from("scenes").update({ doc: { ...data.doc, components: c } }).eq("id", r.id);
  }
}
async function pull(id = sceneId, touch = false) { // open a scene, or take the agent's change to it
  if (!id) return;
  const { data } = await sb.from("scenes").select("id,doc,ref").eq("id", id).maybeSingle();
  const d = clean(data?.doc);
  if (!d) return toast("Couldn't open that scene");
  const j = JSON.stringify(d), fresh = sceneId === id;
  if (fresh && ours.includes(j)) return; // one of our own saves coming back (they can arrive late): newer edits stay
  (sceneId = id), (savedJSON = j), (mainsJSON = JSON.stringify(mainsOf(d)));
  if ((data.ref ?? null) !== (refImg?.src ?? null)) showRef(data.ref);
  if (j !== JSON.stringify(doc)) {
    clearTimeout(cloudTimer), pause(), fresh && snap(), (doc = d), (selKey = null);
    if (!cur()) sel = null;
    (T = clamp(T, 0, doc.duration)), rebuild();
    if (fresh) toast("The agent changed the scene (Undo takes it back)"), refreshEmbed();
  }
  if (touch) await sb.from("scenes").update({ opened_at: new Date().toISOString() }).eq("id", id); // opened, not edited: the agent works on the scene you last opened
}
async function listScenes() { // every page (scene), with the files and projects they live in
  const [a, b, c, d] = await Promise.all([sb.from("scenes").select("id,name,file_id,page_id,bx,by,updated_at,opened_at,share").order("opened_at", { ascending: false }),
    sb.from("files").select("id,name,project_id,created_at"), sb.from("projects").select("id,name").order("name"), sb.from("pages").select("id,name,file_id,created_at")]);
  return (scenes = a.data ?? []), (files = b.data ?? []), (projects = c.data ?? []), (pages = d.data ?? []), notify(), scenes;
}
async function signedIn(session) {
  const u = session?.user;
  if (!u && starting) return;
  if (!u) return shareHash && !making ? ((viewer = true), notify()) : wantsMarket ? ((viewer = true), openMarket()) : location.replace("/login?next=" + encodeURIComponent(location.pathname + location.search)); // the studio is for members; share links play for anyone, the marketplace is open to browse
  if (u.id === user?.id) return;
  (user = u), notify();
  if (opened || making || starting) return; // a share link: just the animation, until they remix it
  const shared = await linked;
  let list = await listScenes();
  const created = !list.length || shared;
  if (created || list.length === 1) onion = false; // a first look shows the picture clean, not between its neighbouring frames
  if (created) await sb.from("scenes").insert({ name: shared ? "Shared animation" : "My first scene", doc }), (list = await listScenes()); // a share link opened signed in becomes a scene of yours
  if (created && !shared && !settings && !wantsMarket && !localStorage.getItem(KIT) && !localStorage.getItem("onion:started")) return location.replace("/start"); // new here: begin with the AI they already use; the scene waits in their files (not if they came from there: they chose the studio)
  if (settings) return listScenes(), subscribe_(), loadBar(); // /settings: the studio waits until they go back
  const want = new URLSearchParams(location.search).get("s") ?? mineShared, id = created || shared ? list[0].id : list.find((r) => r.id === want)?.id;
  if (id) (home = false), history.replaceState(null, "", "/app?s=" + id), await pull(id), await listScenes(), loadBoard(), loadLibs();
  else (home = true), history.replaceState(null, "", "/app"), loadThumbs();
  subscribe_(), loadBar();
  const kit = localStorage.getItem(KIT); // chosen in the marketplace before signing in: start with it
  if (kit) localStorage.removeItem(KIT), await useSystem(kit);
  else if (wantsMarket) openMarket();
}
const subscribe_ = () => (channel ??= sb.channel("scenes").on("postgres_changes", { event: "*", schema: "public", table: "scenes", filter: `user_id=eq.${user.id}` }, sync).subscribe());
sb.auth.onAuthStateChange((e, s) => e === "SIGNED_OUT" ? location.replace("/") : setTimeout(() => signedIn(s)));
export const cardKind = (name) => { const m = /christmas|birthday|anniversary|new year|valentine/i.exec(name ?? ""); return m && m[0] + " card"; }; // a shared scene that's a greeting card, by its name
export const remix = () => sessionStorage.setItem("remix", shareHash);
export const signOut = () => sb.auth.signOut();
export const openScene = async (id) => {
  if (location.pathname + location.search !== "/app?s=" + id) history.pushState(null, "", "/app?s=" + id);
  if (sceneId && sceneId !== id) clearTimeout(cloudTimer), await cloudSave(), await flushColors(); // the frame you're leaving keeps its last edit
  (settings = home = false), notify(), await pull(id, true), await listScenes(), loadBoard(), loadLibs();
};
export const openSettings = () => { if (!settings) history.pushState(null, "", "/settings"); pause(), (settings = home = true), notify(); };
export const goHome = async () => {
  const to = project ? "/app?p=" + project : "/app";
  if (location.pathname + location.search !== to) history.pushState(null, "", to);
  pause(), (settings = false), (home = true), notify(), clearTimeout(cloudTimer), await cloudSave(), listScenes(), loadThumbs();
};
addEventListener("popstate", () => { const q = new URLSearchParams(location.search), id = q.get("s"); project = q.get("p"); if (user) location.pathname === "/settings" ? openSettings() : id ? openScene(id) : goHome(); });
const drawn = {}; // scene id → the updated_at its thumbnail was drawn from: only a scene that changed is downloaded again (a doc is about 300 KB)
async function loadThumbs() { // each file card's page (its last opened) at its middle frame, drawn here from its saved doc, a few at a time so they show as they come; only the files in the folder you're looking at
  const p = project, q = sb.from("files").select("id"), { data: fs } = await (p ? q.eq("project_id", p) : q.is("project_id", null));
  const { data: ls } = await sb.from("scenes").select("id,file_id,updated_at").in("file_id", (fs ?? []).map((f) => f.id)).order("opened_at", { ascending: false });
  const seen = new Set(), rows = (ls ?? []).filter((r) => !seen.has(r.file_id) && seen.add(r.file_id)); // the same page Home shows (its ps[0])
  for (let i = 0, some; i < rows.length; i += 4) {
    some = rows.slice(i, i + 4).filter((r) => drawn[r.id] !== r.updated_at);
    if (!some.length) continue;
    for (const r of some) drawn[r.id] = r.updated_at;
    const { data, error } = await sb.from("scenes").select("id,doc").in("id", some.map((r) => r.id));
    if (error) for (const r of some) delete drawn[r.id]; // try again next time
    for (const r of data ?? []) { const d = clean(r.doc); if (d) await fontsLoaded(d), (thumbs[r.id] = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svgOf(d, d.duration / 2))); }
    thumbs = { ...thumbs }, notify();
    if (p !== project) return; // they left the folder
  }
}
// A new file (its first page; the database makes the file), in the project you're in.
export const newScene = async (name, ex, d) => {
  name = (name ?? (await askFor("Name the new file", "Untitled", { ok: "Create" })))?.trim();
  if (!name) return;
  const { data, error } = await sb.from("scenes").insert({ name: name.slice(0, 80), doc: d ?? EXAMPLES[ex]?.doc() ?? { ...demo(), layers: [] } }).select("id,file_id").single();
  if (error) return toast(error.message);
  if (project) await sb.from("files").update({ project_id: project }).eq("id", data.file_id);
  await openScene(data.id);
};
// ---- files (pages inside) and projects (files inside), like Figma ----
export const fileOf = (id = sceneId) => files.find((f) => f.id === scenes.find((r) => r.id === id)?.file_id);
// A file has pages; a page is a board of frames (each frame a scene, at bx, by, with its own size, layers and timeline).
export const pagesOf = (f) => pages.filter((p) => p.file_id === f?.id).sort((a, b) => (a.created_at < b.created_at ? -1 : 1));
export const pageOf = (id = sceneId) => pages.find((p) => p.id === scenes.find((r) => r.id === id)?.page_id);
export const framesOf = (p) => scenes.filter((r) => r.page_id === p?.id).sort((a, b) => a.bx - b.bx || a.by - b.by);
export const openPage = (p) => { const r = scenes.find((x) => x.page_id === p.id); r && openScene(r.id); }; // its last-opened frame
const blank = () => ({ ...demo(), w: doc.w, h: doc.h, ...(doc.ui && { ui: true }), ...(doc.components && { components: doc.components }), layers: [] }); // same size, the file's components
export const addPage = async () => {
  const f = fileOf(), { data: pg, error } = await sb.from("pages").insert({ file_id: f.id, name: `Page ${pagesOf(f).length + 1}` }).select("id").single();
  if (error) return toast(error.message);
  const { data } = await sb.from("scenes").insert({ name: "Frame 1", file_id: f.id, page_id: pg.id, doc: blank() }).select("id").single();
  if (data) await openScene(data.id), made(data.id, true);
};
export const addFrame = async () => {
  const p = pageOf(), { data, error } = await sb.from("scenes").insert({ name: `Frame ${framesOf(p).length + 1}`, file_id: p.file_id, page_id: p.id, doc: blank() }).select("id").single();
  if (error) return toast(error.message);
  await openScene(data.id), made(data.id); // the database puts it right of the others
};
export const renamePage = async (p) => { const name = await ask("Rename the page", p.name), old = p.name; if (name && name !== old) await named("pages", p.id, name), record(() => named("pages", p.id, old), () => named("pages", p.id, name)); };
export const deletePage = async (p) => {
  const others = pagesOf(files.find((f) => f.id === p.file_id)).filter((x) => x.id !== p.id);
  if (!others.length) return toast("A file needs at least one page");
  if (!(await sure(`Delete the page “${p.name}” and its ${framesOf(p).length} frame(s)? Undo (⌘Z) brings them back.`, { ok: "Delete", danger: true }))) return;
  const page = (await sb.from("pages").select("*").eq("id", p.id).single()).data, rows = (await sb.from("scenes").select(ROW).eq("page_id", p.id)).data ?? [];
  const { error } = await sb.from("pages").delete().eq("id", p.id);
  if (!error) record(() => restore({ page, rows }), () => sb.from("pages").delete().eq("id", p.id).then(() => listScenes()).then(() => openPage(others[0])));
  if (error) return toast(error.message);
  await listScenes();
  if (pageOf() === undefined || p.id === scenes.find((r) => r.id === sceneId)?.page_id) openPage(others[0]);
};
export async function placeFrame(id, bx, by, again) { // dragged on the board (again: undo or redo, not recorded)
  const r = scenes.find((x) => x.id === id);
  if (!r) return;
  if (!again) { const [ox, oy] = [r.bx, r.by], [nx, ny] = [Math.round(bx), Math.round(by)]; record(() => placeFrame(id, ox, oy, true), () => placeFrame(id, nx, ny, true)); }
  (r.bx = Math.round(bx)), (r.by = Math.round(by)), notify();
  const { error } = await sb.from("scenes").update({ bx: r.bx, by: r.by }).eq("id", id);
  if (error) toast(error.message);
}
// Undoable creating, renaming and deleting of frames and pages: a deleted one comes back as it was (same id, contents and place)
const ROW = "id,user_id,name,doc,ref,file_id,page_id,bx,by,share";
const rowOf = async (id) => (await sb.from("scenes").select(ROW).eq("id", id).single()).data;
const named = (table, id, name) => sb.from(table).update({ name }).eq("id", id).then(() => listScenes());
const restore = async ({ file, page, rows }) => { // what a delete took away, put back
  if (file) await sb.from("files").upsert(file);
  if (page) await sb.from("pages").upsert(page);
  if (rows?.length) { const { error } = await sb.from("scenes").upsert(rows); if (error) throw error; }
  await listScenes();
  rows?.length && (await openScene(rows[0].id));
};
const unmake = async (ids, pageId) => { // a create, taken back
  if (pageId) await sb.from("pages").delete().eq("id", pageId); else await sb.from("scenes").delete().in("id", ids);
  await listScenes();
  if (ids.includes(sceneId)) { const r = scenes.find((x) => x.file_id && !ids.includes(x.id)); r ? await openScene(r.id) : goHome(); } else loadBoard();
};
const made = async (id, withPage) => { // record a create: undo takes it away, redo puts it back
  const row = await rowOf(id), page = withPage ? (await sb.from("pages").select("*").eq("id", row.page_id).single()).data : null;
  record(() => unmake([id], page?.id), () => restore({ page, rows: [row] }));
};
// ---- libraries: a file publishes its components; other files copy them in (lib, v) and take newer versions when they're published ----
let libs = [], market = [], marketOpen = false; // market: the libraries listed for everyone (id = their file's)
const libOf = (id) => libs.find((x) => x.id === id) ?? market.find((x) => x.id === id);
export async function loadLibs() {
  const [{ data }, m] = await Promise.all([sb.from("files").select("id,name,library").not("library", "is", null), sb.from("market").select("file_id,user_id,name,author,style,library,uses,cover:pages->0->frames->0->doc").order("uses", { ascending: false })]);
  (libs = data ?? []), (market = (m.data ?? []).map((r) => ({ ...r, id: r.file_id }))), notify();
  return libs;
}
export async function publishLibrary() { // and its marketplace listing, if it has one, takes the new version too
  const f = fileOf(), { data } = await sb.from("scenes").select("doc").eq("file_id", f.id), components = {};
  for (const r of data ?? []) { const d = clean(r.doc); if (d) Object.assign(components, mainsOf(d)); } // the file's own mains, not ones it uses from elsewhere
  if (!Object.keys(components).length) return toast("This file has no components to publish yet");
  const library = { components, at: new Date().toISOString() }, { error } = await sb.from("files").update({ library }).eq("id", f.id);
  if (error) return toast(error.message);
  if (market.some((l) => l.id === f.id)) await sb.from("market").update({ library, name: f.name, pages: await listingPages(f, library) }).eq("file_id", f.id);
  toast(`Published ${Object.keys(components).length} components: other files can use them now`), loadLibs();
  return library;
}
// ---- the marketplace: design systems anyone can use, by style; using one makes a file of your own with all its pages ----
export const STYLES = { minimal: "Minimal", friendly: "Friendly", corporate: "Corporate", developer: "Developer", dark: "Dark", expressive: "Expressive" };
const kitImg = async (l) => { const d = clean({ ...l.cover, components: { ...l.library.components, ...l.cover.components } }); if (d) return await fontsLoaded(d), "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svgOf(d, 0)); }; // its first frame
let startKit = starting ? /^[0-9a-f-]{36}$/.exec(new URLSearchParams(location.search).get("kit") ?? "")?.[0] && {} : null; // /start?kit=<id>: starting from that design system ({} while it loads, null if it's gone)
if (startKit) sb.from("market").select("file_id,name,library,cover:pages->0->frames->0->doc").eq("file_id", new URLSearchParams(location.search).get("kit")).maybeSingle().then(async ({ data: l }) => { (startKit = l && { id: l.file_id, name: l.name }), notify(); if (l?.cover) (startKit = { ...startKit, img: await kitImg(l) }), notify(); });
export const kitInStudio = () => localStorage.setItem(KIT, startKit.id); // then /app makes the copy, after signing in if need be
const wantsMarket = new URLSearchParams(location.search).has("market"), KIT = "onion:useKit"; // /app?market: the marketplace, open to anyone
export const marketKit = new URLSearchParams(location.search).get("market") || null; // /app?market=<id>: opened on that system's components
export const openMarket = async (on = true) => {
  if (!on && !user) return location.assign("/"); // browsing signed out: closing it goes back to the site
  (marketOpen = on), (catalog = false), notify();
  if (!on) return;
  await loadLibs();
  for (const l of market) if (l.cover && !l.img) l.img = await kitImg(l);
  notify();
};
// A system's example screens, for its preview: the frames on its Examples and Wireframe pages, newest first, each with its phone version.
// First frames at once, then playing, drawn off the main thread like an embed. Blank cards hold their place while they load.
export async function loadScreens(id) {
  const l = market.find((x) => x.id === id);
  if (!l || l.screens) return;
  const blank = () => ({ name: "", shots: [{ w: 1440, h: 900 }, { w: 390, h: 844 }] });
  l.screens = [blank(), blank()];
  const { data } = await sb.from("market").select("pages").eq("file_id", id).maybeSingle(), groups = {};
  for (const f of (data?.pages ?? []).filter((p) => /^(examples|wireframe)$/i.test(p.name)).flatMap((p) => p.frames)) {
    const doc = clean({ ...f.doc, components: { ...l.library.components, ...f.doc?.components } }), name = f.name.replace(/ — Mobile$/, "");
    if (doc) (groups[name] ??= []).push({ w: doc.w, h: doc.h, bg: doc.bg, doc });
  }
  l.screens = Object.entries(groups).map(([name, shots]) => ({ name, shots })).reverse(), notify();
  const shots = l.screens.flatMap((g) => g.shots);
  if (!shots.length) return;
  for (const x of shots) await fontsLoaded(x.doc), (x.img = frameSvg_(x.doc, 0)), notify();
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const wk = new Worker(new URL("./embedWorker.js", import.meta.url), { type: "module" });
  let left = shots.length;
  wk.onmessage = ({ data: { scene, svg } }) => { (shots[scene].img = URL.createObjectURL(new Blob([svg], { type: "image/svg+xml" }))), notify(), --left || wk.terminate(); };
  shots.forEach(({ doc }, scene) => wk.postMessage({ scene, doc, id: "s" }));
}
const listingPages = async (f, library) => pagesSnap(pagesOf(f), (await sb.from("scenes").select("name,doc,bx,by,page_id").eq("file_id", f.id)).data ?? [], library);
export async function useSystem(id) {
  if (!user) return location.assign("/start?kit=" + id); // signed out: with their own AI, or from there into the studio
  toast("Making your copy…");
  const { data, error } = await sb.rpc("copy_system", { mid: id, project });
  if (error) return toast(error.message);
  (marketOpen = false), await openScene(data.created);
}
export async function listInMarket(style) {
  const f = fileOf(), library = await publishLibrary();
  if (!library) return;
  const m = user.user_metadata ?? {}, { error } = await sb.from("market").upsert({ file_id: f.id, name: f.name, author: (m.full_name ?? m.name ?? user.email.split("@")[0]).slice(0, 60), style, library, pages: await listingPages(f, library) });
  error ? toast(error.message) : (toast(`Listed in the marketplace under ${STYLES[style]}`), loadLibs());
}
export async function unlistFromMarket() {
  const { error } = await sb.from("market").delete().eq("file_id", fileOf().id);
  error ? toast(error.message) : (toast("Taken off the marketplace (files that use it keep their copies)"), loadLibs());
}
export async function placeFromLibrary(lib, cid) {
  const L = libOf(lib), C = L?.library?.components?.[cid];
  if (!C) return;
  snap(), (doc.components = copyIn(L, cid, doc.components)), placeComponent(cid);
}
const copyIn = (L, cid, into = {}) => { // a library's component into a file's, with what it holds copies of
  const take = (id) => { const c = L.library.components[id]; if (!c || (into[id] && id !== cid)) return; into = { ...into, [id]: { ...structuredClone(c), lib: L.id, v: L.library.at } }; for (const P of c.layers) if (P.type === "instance") take(P.component); };
  return take(cid), into;
};
export const libUpdates = () => Object.entries(doc.components ?? {}).filter(([cid, c]) => { const L = c.lib && libOf(c.lib); return L?.library?.components?.[cid] && L.library.at > (c.v ?? ""); });
export async function updateFromLibraries() { // every frame of this file takes the newest published versions
  const f = fileOf(), { data } = await sb.from("scenes").select("id,doc").eq("file_id", f.id);
  const take = (d) => { let n = 0; for (const [cid, c] of Object.entries(d.components ?? {})) { const L = c.lib && libOf(c.lib), N = L?.library?.components?.[cid]; if (N && L.library.at > (c.v ?? "")) (d.components[cid] = { ...structuredClone(N), lib: c.lib, v: L.library.at }), n++; } return n; };
  snap(), take(doc), changed();
  for (const r of data ?? []) if (r.id !== sceneId && r.doc && take(r.doc)) await sb.from("scenes").update({ doc: r.doc }).eq("id", r.id);
  toast("Updated from the libraries"), loadBoard();
}
// ---- the components catalog: every component of this file and your libraries, each in a little scene of its own, playing ----
let catalog = false;
export const openCatalog = (on = true) => { catalog = on; if (on) { loadLibs(); fontsLoaded({ layers: [], components: allComponents() }); } notify(); };
export const allComponents = () => ({ ...Object.fromEntries(libs.flatMap((l) => Object.entries(l.library?.components ?? {}).map(([cid, c]) => [cid, { ...c, lib: l.id }]))), ...doc.components });
const previews = new Map(); // component → its preview scene (sized to what it draws)
export function preview(cid, C, t, comps = {}, bg = "#ffffff") { // comps: what it holds copies of
  let p = previews.get(cid);
  if (!p || p.C !== C) {
    const tmp = { w: 2000, h: 2000, bg, duration: 1, layers: [layer("instance", { id: "i", component: cid, x: 1000, y: 1000, w: 0, h: 0 })], components: { ...comps, [cid]: C } }, D = expand(tmp), xs = [], ys = [];
    const span = Math.max(1, ...C.layers.flatMap((L) => Object.values(L.keys).flatMap((k) => k.map((x) => x.t))));
    let loading = false; // a font still on its way: text measures nothing yet, so measure again next time rather than keep a crop too tight
    for (const t of [0, 0.2, 0.4, 0.6, 0.8, 1].map((f) => f * span)) for (const K of D.layers) if (!["instance", "group", "camera"].includes(K.type)) { const m = matrix(D, K, t), [a, b, c, d] = box(K, t, ...(K.type === "text" ? (() => { const T = layoutText(D, K); if (T.loading) loading = true; return [T.w, T.h]; })() : [K.w, K.h])); for (const [u, v] of [[a, b], [c, b], [c, d], [a, d]]) { const [x, y] = apply(m, u, v); xs.push(x), ys.push(y); } }
    const pad = 16, [x0, y0, x1, y1] = xs.length ? [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)] : [950, 950, 1050, 1050], dur = Math.max(1, ...C.layers.flatMap((L) => Object.values(L.keys).flatMap((k) => k.map((x) => x.t))));
    tmp.layers[0].x = 1000 - x0 + pad, tmp.layers[0].y = 1000 - y0 + pad;
    p = { C, doc: { ...tmp, w: Math.ceil(x1 - x0 + 2 * pad), h: Math.ceil(y1 - y0 + 2 * pad), duration: dur + 0.6, bg } };
    if (!loading) previews.set(cid, p);
  }
  // t < 0: a still from the middle
  return { src: frameSvg_(p.doc, t < 0 ? p.doc.duration / 2 : t % p.doc.duration), w: p.doc.w, h: p.doc.h, duration: p.doc.duration };
}
export const copiesOf = (cid) => [doc, ...Object.values(board)].reduce((n, d) => n + d.layers.filter((L) => L.type === "instance" && L.component === cid).length, 0);
export async function editMain(cid) { // go to the frame of this file where the main is, and select it
  const here = doc.layers.find((L) => L.component === cid && L.type !== "instance");
  if (here) return openCatalog(false), select(here.id);
  const { data } = await sb.from("scenes").select("id,doc").eq("file_id", fileOf()?.id);
  const r = (data ?? []).find((x) => x.doc?.layers?.some((L) => L.component === cid && L.type !== "instance"));
  if (!r) return toast("Its main is in another file (a library): open that file to change it");
  openCatalog(false), await openScene(r.id), select(r.doc.layers.find((L) => L.component === cid && L.type !== "instance").id);
}
// The page's other frames, to draw on the board around the one being edited
let board = {};
async function loadBoard() {
  const ids = framesOf(pageOf()).map((r) => r.id).filter((id) => id !== sceneId);
  if (!ids.length) return (board = {}), notify();
  const { data } = await sb.from("scenes").select("id,doc").in("id", ids), b = {};
  for (const x of data ?? []) { const d = clean(x.doc); if (d) await fontsLoaded(d), (b[x.id] = d); }
  (board = b), notify();
}
export const frameSvg_ = (d, t) => "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svgOf(d, t));
const ask = async (what, now) => (await askFor(what, now, { ok: "Save" }))?.trim().slice(0, 80);
export const renameFile = async (f) => { const name = await ask("Rename the file", f.name), old = f.name; if (name && name !== old) await named("files", f.id, name), !home && record(() => named("files", f.id, old), () => named("files", f.id, name)); };
export const moveFile = async (f, pid) => { const { error } = await sb.from("files").update({ project_id: pid }).eq("id", f.id); error ? toast(error.message) : (listScenes(), toast(pid ? `Moved to ${projects.find((p) => p.id === pid)?.name}` : "Moved out of the project")); };
export const deleteFile = async (f) => {
  if (!(await sure(`Delete “${f.name}” and its ${pagesOf(f).length} page(s)? This can't be undone.`, { ok: "Delete", danger: true }))) return;
  const { error } = await sb.from("files").delete().eq("id", f.id);
  error ? toast(error.message) : listScenes();
};
export const duplicateFile = async (f) => {
  const { data: nf, error } = await sb.from("files").insert({ name: `${f.name} copy`.slice(0, 80), project_id: f.project_id }).select("id").single();
  if (error) return toast(error.message);
  const { data } = await sb.from("scenes").select("name,doc,ref").eq("file_id", f.id);
  await sb.from("scenes").insert((data ?? []).map((p) => ({ ...p, file_id: nf.id })));
  listScenes(), loadThumbs();
};
export const openProject = (id) => { project = id; history.pushState(null, "", id ? "/app?p=" + id : "/app"); notify(), loadThumbs(); };
export const newProject = async () => { const name = await ask("Name the project", "Untitled project"); if (!name) return; const { data, error } = await sb.from("projects").insert({ name }).select("id").single(); error ? toast(error.message) : (await listScenes(), openProject(data.id)); };
export const renameProject = async (p) => { const name = await ask("Rename the project", p.name); if (name && name !== p.name) await sb.from("projects").update({ name }).eq("id", p.id), listScenes(); };
export const deleteProject = async (p) => { if (await sure(`Delete the project “${p.name}”? Its files stay, outside any project.`, { ok: "Delete", danger: true })) await sb.from("projects").delete().eq("id", p.id), project === p.id && openProject(null), listScenes(); };
export const renameScene = async (r) => {
  const name = (await askFor("Rename the frame", r.name, { ok: "Save" }))?.trim();
  if (!name || name === r.name) return;
  const old = r.name, nn = name.slice(0, 80), { error } = await sb.from("scenes").update({ name: nn }).eq("id", r.id);
  if (error) return toast(error.message);
  await listScenes(), !home && record(() => named("scenes", r.id, old), () => named("scenes", r.id, nn));
};
export const duplicateScene = async (r) => {
  const { data } = await sb.from("scenes").select("doc,ref").eq("id", r.id).single();
  const { data: dup, error } = await sb.from("scenes").insert({ name: `${r.name} copy`.slice(0, 80), doc: data?.doc, ref: data?.ref, file_id: r.file_id, page_id: r.page_id }).select("id").single(); // a frame's copy, beside it
  if (error) return toast(error.message);
  await listScenes(), loadBoard(), home ? loadThumbs() : made(dup.id);
};
export const deleteScene = async (r) => { // a frame; its page goes with its last one, the file with its last page
  const rest = scenes.filter((x) => x.file_id === r.file_id && x.id !== r.id).sort((a, b) => (a.page_id === r.page_id ? -1 : 1) - (b.page_id === r.page_id ? -1 : 1));
  if (!(await sure(rest.length ? `Delete the frame “${r.name}”?${home ? " This can't be undone." : " Undo (⌘Z) brings it back."}` : `“${r.name}” is the file's only frame: delete the file? This can't be undone.`, { ok: "Delete", danger: true }))) return;
  const row = await rowOf(r.id), page = (await sb.from("pages").select("*").eq("id", r.page_id).single()).data, file = (await sb.from("files").select("*").eq("id", r.file_id).single()).data;
  const { error } = await sb.from("scenes").delete().eq("id", r.id);
  if (error) return toast(error.message);
  if (rest.length) record(() => restore({ file, page, rows: [row] }), async () => { await sb.from("scenes").delete().eq("id", r.id), await listScenes(); sceneId === r.id && (await openScene(rest[0].id)); loadBoard(); });
  if (sceneId === r.id) return (sceneId = null), rest.length ? openScene(rest[0].id) : goHome();
  await listScenes(), loadBoard();
};
function loadBar() {
  window.anymcp = Object.assign(window.anymcp || {}, { token: async () => (await sb.auth.getSession()).data.session?.access_token ?? null });
  if (document.querySelector("script[data-anymcp]")) return window.anymcp.refresh?.();
  const s = Object.assign(document.createElement("script"), { src: "https://anymcp.chat/bar.js?v=2", defer: true });
  Object.assign(s.dataset, { anymcp: "", accent: "#7b4bd6", label: "Ask for a critique", logo: "data:image/svg+xml,%3Csvg xmlns=%22http://www.w3.org/2000/svg%22 viewBox=%22-96 -96 192 192%22%3E%3Ccircle r=%2296%22 fill=%22%23ebe3fb%22/%3E%3Ccircle cx=%22-11%22 cy=%2219.1%22 r=%2274%22 fill=%22%23cdbbf2%22/%3E%3Ccircle cx=%22-23%22 cy=%2239.8%22 r=%2250%22 fill=%22%23a888e6%22/%3E%3Ccircle cx=%22-35%22 cy=%2260.6%22 r=%2226%22 fill=%22%237b4bd6%22/%3E%3C/svg%3E" });
  document.body.append(s);
  sb.rpc("agent_on").then(({ data, error }) => ((dbOn = !error && !!data), agentOn === null && ((agentOn = dbOn), notify()))); // known before the bar loads
}
async function turnOn() { // a fresh token for the agent's calls to /mcp (making one revokes the old)
  const { data, error } = await sb.rpc("token_create", { name: "anymcp" });
  if (error) return toast(error.message);
  window.anymcp?.enable?.(data);
}
addEventListener("anymcp:enable-request", turnOn);
async function sync(p) { // an agent (or another tab) changed your scenes: what's in the file you're in shows at once; other files only update their lists
  if (p?.new?.doc) delete drawn[p.new.id]; // its picture changed, even when updated_at didn't (a colour or component changed across the file)
  if (home) return listScenes(), loadThumbs(); // on your files page they just show up there
  const mine = fileOf(sceneId)?.id;
  await listScenes();
  const row = p?.new?.id ? scenes.find((r) => r.id === p.new.id) : null;
  if (p?.eventType === "INSERT" && row && row.file_id !== mine) // a new file elsewhere: offer it, don't jump
    return toast(`New: “${files.find((f) => f.id === row.file_id)?.name ?? row.name}”`, { action: { label: "Open", onClick: () => openScene(row.id) } });
  if (!p || p.new?.id === sceneId || p.old?.id === sceneId) {
    if (scenes.some((r) => r.id === sceneId)) await pull(sceneId), notify();
    else { const next = scenes.find((r) => r.file_id === mine) ?? null; next ? await openScene(next.id) : goHome(); } // yours was deleted
  }
  if (!row || (row.file_id === mine && row.id !== sceneId)) loadBoard(); // the page's other frames, redrawn (not for each save of the one you're editing)
}
addEventListener("anymcp:changed", () => sync());
// The bar's status wins, except an "off" while it's still finding an agent the database says exists (it reports off first, then on)
let dbOn = null, barOn = false;
addEventListener("anymcp:status", (e) => {
  if (e.detail?.on) (agentOn = barOn = true), notify();
  else if (barOn || dbOn === false) (agentOn = false), (barOn = false), notify();
});
export { turnOn };
export const connectedApps = async () => (await sb.rpc("connected_apps")).data ?? [];
export const disconnectApp = (name) => sb.rpc("token_revoke", { name });
export const newToken = async (name) => { const { data, error } = await sb.rpc("token_create", { name: `token:${name}` }); if (error) toast(error.message); return data; }; // shown once
export const turnOff = async () => { await window.anymcp?.disable?.(), await sb.rpc("token_revoke", { name: "anymcp" }); };

rebuild();
const linked = fromLink();
if (opened) linked.then((ok) => ok && !playing && !matchMedia("(prefers-reduced-motion: reduce)").matches && play()); // a share link starts by itself; the play button stays for pausing, and for reduced motion
