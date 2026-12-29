// POST /mcp: Onionskin's tools for each user's anymcp.chat agent (MCP over Streamable HTTP, JSON responses).
// Auth: the user's onion_ token (made by the page for anymcp.enable) or their Supabase session JWT.
// Every tool reads and writes the user's scene in Supabase; the open editor reloads when one changes it.
import { filmOrder, pagesSnap, FLOWS, toVariant, PROPS, FILL_TYPES, PATH, clamp, HEX, easeOf, EASE_LIST, layer, demo, clean, frameSvg, prefixIds, animatedSvg, toCss, TEXT_BY, TEXT_ORDER, TEXT_MOVE, at, mainsOf, expand, boundsOf, uid as newId, toCmds, fromCmds, anchors, insertPoint, deletePoint, curvePoint, toPath, refine, replay, sculpt, matrix, invert, apply, box, alpha, setGrowCenter, paintColors, VAR, MAX_LAYERS, MAX_PARTS, SUPABASE_URL, SUPABASE_KEY, FONT_URL } from "../core.js";
import { INSTRUCTIONS } from "./_lib/instructions.js";
import { GUIDE } from "./_lib/guide.js";
import { EXAMPLES, MOTIONS, STYLE, applyMotion } from "../examples.js";
import { SIMS, simulate, reach } from "../physics.js";
import { signedUrl } from "./_lib/sign.js";
import { loadFonts, fontIssues, parseFont, FAMILIES, ALIGNS } from "../fonts.js";
import { cell, png, rgba } from "./_lib/png.js";
import { guidesFor, checkLayout, snapMoves, GUIDE_SCHEMA } from "./_lib/guides.js";
import { onionSkin, ONION_SCHEMA } from "./_lib/onion.js";
import { imageSize, tracePixels } from "./_lib/pixels.js";
import { fromSvg, fromDoc } from "./_lib/import.js";

// Colour wheel: a hex colour's saturation, and the same colour with its hue turned (lightness and saturation kept).
const hsl = (h) => { const [r, g, b] = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255), mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, c = mx - mn, s = c ? c / (1 - Math.abs(2 * l - 1)) : 0;
  const hu = !c ? 0 : mx === r ? ((g - b) / c + 6) % 6 : mx === g ? (b - r) / c + 2 : (r - g) / c + 4; return [hu * 60, s, l]; };
const sat = (h) => hsl(h)[1];
const hueShift = (h, deg) => { const [hu, s, l] = hsl(h), H = (((hu + deg) % 360) + 360) % 360, c = (1 - Math.abs(2 * l - 1)) * s, x = c * (1 - Math.abs(((H / 60) % 2) - 1)), m = l - c / 2;
  const [r, g, b] = H < 60 ? [c, x, 0] : H < 120 ? [x, c, 0] : H < 180 ? [0, c, x] : H < 240 ? [0, x, c] : H < 300 ? [x, 0, c] : [c, 0, x];
  return "#" + [r, g, b].map((v) => Math.round(clamp((v + m) * 255, 0, 255)).toString(16).padStart(2, "0")).join(""); };
const b64 = (b) => { let s = ""; for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000)); return btoa(s); };
// Fonts: the same files the editor uses (the site's own /fonts, or a user's in Storage), laid out by fonts.js into outlines.
let ASSETS = null;
const getFont = (u) => (/^https:/.test(u) ? fetch(u) : ASSETS.fetch(new Request(new URL(u, "https://onionskin.studio")))).then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(`it answered ${r.status}`))));
// A layer to focus on (a component, group or any part): its box on the canvas over these times, or an error naming the layers.
const focusOf = async (doc, id, times) => { if (!id) return null; await loadFonts(expand(doc), getFont); const L = doc.layers.find((x) => x.id === id) ?? (() => { throw new Error(`No layer "${id}"`); })(); const b = boundsOf(doc, id, times); if (!b) throw new Error(`${L.name} draws nothing to look at`); return { L, b }; };
const fontNote = (doc) => { const f = fontIssues(expand(doc)); return f.length ? text(`Text not drawn as set: ${f.join("; ")}.`) : []; };
// Frames rendered into one picture, a grid of cells labelled with their times. frames: times, or { t, label, doc (another version of the scene:
// as it was before an edit), ghosts (an onion skin drawn instead: [{ id, t0, t1 }]) }. crop: [x0, y0, x1, y1], to show one part of the frame.
// mark: layer ids to outline and name, so what's in the picture can be told apart.
async function filmstrip(doc, frames, cellW, crop, mark = []) {
  frames = frames.map((f) => (typeof f === "number" ? { t: f } : f));
  const [vx, vy, vw, vh] = crop ? [crop[0], crop[1], crop[2] - crop[0], crop[3] - crop[1]] : [0, 0, doc.w, doc.h];
  const cut = new Map(); // each version of the scene, cut to what overlaps the crop: cheaper, and the renderer can fail on a large scene drawn mostly off-picture
  for (const f of frames) { const d0 = f.doc ?? doc; cut.set(d0, [...(cut.get(d0) ?? []), f.t, ...(f.ghosts ?? []).flatMap((g) => ghostTimes(g))]); }
  for (const [d0, ts] of cut) {
    await loadFonts(expand(d0), getFont);
    if (!crop) { cut.set(d0, d0); continue; }
    const keep = new Set(d0.layers.filter((L) => !L.parent).filter((R) => { const b = boundsOf(d0, R.id, ts, 0); return b && b[0] < crop[2] && b[2] > crop[0] && b[1] < crop[3] && b[3] > crop[1]; }).map((R) => R.id));
    const under = (L) => { for (let p = L, n = 0; p && n < 30; p = d0.layers.find((x) => x.id === p.parent), n++) if (keep.has(p.id)) return true; return false; };
    cut.set(d0, { ...d0, layers: d0.layers.filter((L) => L.type === "camera" || under(L)) });
  }
  // a tall view (a phone screen): narrower cells, so the picture stays small
  if (vh > vw) cellW = Math.round(cellW * Math.max(0.5, vw / vh));
  const s = cellW / vw, ch = Math.round(vh * s), max = Math.min(cellW > 400 ? 2 : 4, frames.length), rows = Math.ceil(frames.length / max), cols = Math.ceil(frames.length / rows), lab = 22, gap = 8;
  let body = "";
  frames.forEach((f, i) => {
    const x = (i % cols) * (cellW + gap), y = Math.floor(i / cols) * (ch + lab + gap), D0 = cut.get(f.doc ?? doc);
    body += `<text x="${x + 2}" y="${y + 16}" font-family="Inter" font-size="14" fill="#555">${[i + 1, f.label && esc(f.label), !f.ghosts && !f.shot && `t=${f.t.toFixed(2)}s`].filter(Boolean).join(" · ")}</text>`;
    // cropped, the background covers just the crop: resvg traps ("unreachable") on a zoomed-in full-frame rect under a translucent layer
    // a film's shot can be another size: it's fitted into the cell
    const F0 = f.doc ?? doc, bg = crop ? `<rect x="${vx}" y="${vy}" width="${vw}" height="${vh}" fill="${doc.bg}"/>` : `<rect width="${F0.w}" height="${F0.h}" fill="${F0.bg}"/>`;
    body += cell(x, y + lab, cellW, ch, crop ? `${vx} ${vy} ${vw} ${vh}` : `0 0 ${F0.w} ${F0.h}`, bg + prefixIds(f.ghosts ? ghostSvg(D0, f.ghosts, f.t, [vx, vy, vw, vh], s) : frameSvg(D0, f.t, false), `f${i}`) + (f.ghosts ? "" : marks(D0, mark, f.t, s, [vx, vy, vw, vh])));
  });
  const W = cols * (cellW + gap) - gap, H = rows * (ch + lab + gap) - gap;
  return b64(await png(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}"><rect width="${W}" height="${H}" fill="#fff"/>${body}</svg>`));
}
const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
// a label in the frame's pink, haloed in white, kept inside the view (v) where it fits
// (taken: the labels already placed in this cell; one that would cover another steps down below it)
const PINK = "#e5007e", tag = (x, y, s, words, v, taken) => {
  const w = (words.length * 7.2 + 4) / s, h = 15 / s, hits = () => taken.some(([a, b, c]) => x < a + c && a < x + w && Math.abs(y - b) < h);
  x = clamp(x, v[0] + 2 / s, Math.max(v[0] + 2 / s, v[0] + v[2] - w)), y = clamp(y, v[1] + 14 / s, v[1] + v[3] - 4 / s);
  const y0 = y;
  while (hits() && y + h < v[1] + v[3]) y += h;
  for (let u = y0; hits() && u - h > v[1] + h; ) y = u -= h;
  taken.push([x, y, w]);
  return `<text x="${x}" y="${y}" font-family="Inter" font-size="${12 / s}" fill="${PINK}" stroke="#fff" stroke-width="${3 / s}" paint-order="stroke">${esc(words)}</text>`;
};
// The layers asked for, outlined and named (name · id) where they are at t.
const marks = (doc, ids, t, s, v, taken = []) => ids.map((id) => { const L = doc.layers.find((x) => x.id === id), b = L && boundsOf(doc, id, [t], 0); return b && b[2] > b[0] && b[3] > b[1] ? `<rect x="${b[0]}" y="${b[1]}" width="${b[2] - b[0]}" height="${b[3] - b[1]}" fill="none" stroke="${PINK}" stroke-width="${1.5 / s}" stroke-dasharray="${4 / s} ${3 / s}"/>${tag(b[0], b[1] - 4 / s, s, L.name === id ? id : `${L.name} · ${id}`, v, taken)}` : ""; }).join("");
const ghostTimes = ({ t0, t1 }, n = 5) => [...Array(n + 1).keys()].map((k) => t0 + ((t1 - t0) * k) / n);
// An onion skin, drawn: the scene at t washed out, then each layer's ghosts at 6 evenly spaced times over its move (faint to solid; bunched = slow,
// spread = fast), the path its origin travels with a dot at each ghost, and its name, id and window where it starts.
function ghostSvg(doc, items, t, [vx, vy, vw, vh], s) {
  const D = expand(doc), by = new Map(doc.layers.map((L) => [L.id, L])), within = (L, id) => { for (let p = L, n = 0; p && n < 30; p = by.get(p.parent), n++) if (p.id === id) return true; return false; };
  let out = frameSvg(doc, t, false) + `<rect x="${vx}" y="${vy}" width="${vw}" height="${vh}" fill="${doc.bg}" opacity="0.75"/>`, paths = "", tags = "";
  const taken = [];
  for (const g of items) {
    // the layer with its parts, and what it's attached to (for where it is), drawn as nothing: a foot's ghost isn't the body's
    const up = new Set(); for (let p = by.get(by.get(g.id)?.parent), n = 0; p && n < 30; p = by.get(p.parent), n++) up.add(p.id);
    const sub = { ...doc, layers: doc.layers.filter((L) => L.type === "camera" || up.has(L.id) || within(L, g.id)).map((L) => (up.has(L.id) && L.type !== "group" ? { ...L, fill: "none", fillType: "solid", stroke: "none", strokeWidth: 0, blur: 0, ...(L.type === "text" && { text: "" }) } : L)) }, ts = ghostTimes(g), L = D.layers.find((x) => x.id === g.id);
    out += ts.map((u, k) => `<g opacity="${(0.15 + (0.85 * k) / (ts.length - 1)).toFixed(2)}">${prefixIds(frameSvg(sub, u, false), `g${items.indexOf(g)}-${k}`)}</g>`).join("");
    const n = Math.max(2, Math.min(240, Math.round((g.t1 - g.t0) * 60))), P = [...Array(n + 1).keys()].map((k) => matrix(D, L, g.t0 + ((g.t1 - g.t0) * k) / n)).map((m) => [m[4], m[5]]);
    paths += `<polyline points="${P.map((p) => p.map((v) => v.toFixed(1)).join(",")).join(" ")}" fill="none" stroke="${PINK}" stroke-width="${1.5 / s}"/>`;
    paths += ts.map((u) => { const m = matrix(D, L, u); return `<circle cx="${m[4]}" cy="${m[5]}" r="${3 / s}" fill="${PINK}" stroke="#fff" stroke-width="${1 / s}"/>`; }).join("");
    tags += tag(P[0][0] + 6 / s, P[0][1] - 6 / s, s, `${L.name === g.id ? "" : `${L.name} · `}${g.id} · ${g.t0.toFixed(2)}–${g.t1.toFixed(2)}s`, [vx, vy, vw, vh], taken);
  }
  return out + paths + tags;
}
// The part of the frame to show: these layers (in each version of the scene, over those times) with room around them to place them, at least half
// the frame each way. null: they fill most of the frame anyway, or draw nothing.
function focusBox(w, h, parts) {
  let b = null;
  for (const [doc, ids, ts] of parts) for (const id of ids) { const q = doc.layers.some((L) => L.id === id) && boundsOf(doc, id, ts, 0); if (q && q[2] > q[0] && q[3] > q[1]) b = b ? [Math.min(b[0], q[0]), Math.min(b[1], q[1]), Math.max(b[2], q[2]), Math.max(b[3], q[3])] : q; }
  if (!b) return null;
  const cw = Math.min(w, Math.max((b[2] - b[0]) * 1.3 + 48, w / 2)), ch = Math.min(h, Math.max((b[3] - b[1]) * 1.3 + 48, h / 2));
  if (cw * ch > w * h * 0.8) return null;
  const x = clamp((b[0] + b[2]) / 2 - cw / 2, 0, w - cw), y = clamp((b[1] + b[3]) / 2 - ch / 2, 0, h - ch);
  return [x, y, x + cw, y + ch].map(Math.round);
}
// The moments worth seeing in the moves an onion skin read: the biggest move and those overlapping it, at its start, fastest point, overshoot and
// settle (with a frame between where two are far apart), and which layers move then; elsewhere: the other moves, at other times.
const moved = (A, a, B, b, t) => { const m = matrix(A, a, t), q = matrix(B, b, t); return Math.abs(m[4] - q[4]) + Math.abs(m[5] - q[5]) > 0.5 || m.slice(0, 4).some((v, i) => Math.abs(v - q[i]) > 0.005) || Math.abs(alpha(A, a, t) - alpha(B, b, t)) > 0.01; };
// its look rather than its place: colour, stroke, shape, how much of its line is drawn, or its text animation while it runs
const LOOKS = ["fill", "stroke", "d", "trimStart", "trimEnd"];
const looksNew = (A, a, B, b, t) => LOOKS.some((p) => at(a, p, t) !== at(b, p, t)) || (JSON.stringify(a.textAnim) !== JSON.stringify(b.textAnim) && [...(a.textAnim ?? []), ...(b.textAnim ?? [])].some((x) => t >= x.at && t <= x.at + x.dur));
// When an edit changed these layers (differs: where they are and how opaque, or their look), from its first to its last frame (30 fps): null if it didn't.
function changedSpan(before, d, ids, differs = moved) {
  const A = expand(before), B = expand(d), n = Math.max(2, Math.round(d.duration * 30)), hit = [];
  const Ls = ids.map((id) => [A.layers.find((L) => L.id === id), B.layers.find((L) => L.id === id)]).filter(([a, b]) => a && b);
  for (let k = 0; k <= n; k++) {
    const t = (k * d.duration) / n;
    if (Ls.some(([a, b]) => differs(A, a, B, b, t))) hit.push(t);
  }
  return hit.length ? [hit[0], hit.at(-1)] : null;
}
function keyMoments(o, span) {
  const all = o.layers.flatMap((s) => s.moves.map((m) => ({ ...m, layer: s.layer, name: s.name, size: m.spacing.reduce((a, b) => a + b, 0) * (["position", "rotation", "x", "y"].includes(m.main) ? 1 : 100) })));
  // span: when the edit changed something; the moves then are the ones to show
  const near = span ? all.filter((m) => m.window[0] <= span[1] + 0.02 && m.window[1] >= span[0] - 0.02) : all;
  if (!near.length) return null;
  const big = near.reduce((a, b) => (b.size > a.size ? b : a)), group = all.filter((m) => m.window[0] <= big.window[1] && m.window[1] >= big.window[0]);
  const w = [Math.min(...group.map((m) => m.window[0])), Math.max(...group.map((m) => m.window[1]))];
  const peak = big.speed?.peakAt ?? (big.props.find((p) => p.prop === big.main) ?? big.props[0]).speed.peakAt, os = big.props.find((p) => p.overshoot && !p.swings)?.overshoot.at;
  const M = [[w[0], "start"], [peak, "fastest"], ...(os ? [[os, "overshoot"]] : []), [w[1], "settled"]].sort((a, b) => a[0] - b[0]).reduce((A, m) => (A.length && m[0] - A.at(-1)[0] <= 0.03 ? ((A.at(-1)[1] += `, ${m[1]}`), A) : [...A, [...m]]), []); // two moments a frame or two apart are one
  while (M.length < 4) { let k = 0; for (let i = 1; i < M.length - 1; i++) if (M[i + 1][0] - M[i][0] > M[k + 1][0] - M[k][0]) k = i; if (M[k + 1][0] - M[k][0] <= 0.06) break; M.splice(k + 1, 0, [Math.round(((M[k][0] + M[k + 1][0]) / 2) * 100) / 100, "between"]); }
  return { times: M.map((m) => m[0]), labels: M.map((m) => m[1]), window: w, layers: [...new Set(group.map((m) => m.layer))], elsewhere: all.filter((m) => !group.includes(m)).slice(0, 6).map((m) => `${m.name} ${m.window.join("-")}s`) };
}

// Smart guides for the board: how the page's frames sit (a scrolling frame counts its whole page, as it shows while edited).
// overlaps: frames on top of each other; nearMiss: tops or lefts that almost line up (1-24 px off); gaps: between neighbours in a row, uneven when they differ.
function boardGuides(fr) {
  const B = fr.map((r) => ({ name: r.name, x: r.bx, y: r.by, w: r.w, h: r.ch > r.h ? r.ch : r.h })), overlaps = [], nearMiss = [], gaps = [];
  B.forEach((p, i) => B.slice(i + 1).forEach((q) => {
    const ox = Math.min(p.x + p.w, q.x + q.w) - Math.max(p.x, q.x), oy = Math.min(p.y + p.h, q.y + q.h) - Math.max(p.y, q.y);
    if (ox > 0 && oy > 0) overlaps.push({ frames: [p.name, q.name], by: [ox, oy] });
    for (const [k, d] of [["tops", q.y - p.y], ["lefts", q.x - p.x]]) if (Math.abs(d) >= 1 && Math.abs(d) <= 24) nearMiss.push({ frames: [p.name, q.name], [k]: d });
  }));
  for (const p of B) { // the nearest frame to its right that shares some of its height
    const n = B.filter((q) => q !== p && q.x >= p.x + p.w && Math.min(p.y + p.h, q.y + q.h) > Math.max(p.y, q.y)).sort((u, v) => u.x - v.x)[0];
    if (n) gaps.push({ frames: [p.name, n.name], gap: n.x - p.x - p.w });
  }
  const g = [...new Set(gaps.map((x) => x.gap))];
  return { frames: B, overlaps, nearMiss, gaps, ...(g.length > 1 && { uneven: g }), ok: !overlaps.length && !nearMiss.length && g.length <= 1 };
}

// ---- the database (service key; every query is scoped to the caller's user id) ----
async function db(env, path, init = {}) {
  if (init.method && env.seen) env.seen = {};
  const r = await fetch(`${SUPABASE_URL}/rest/v1/${path}`, { ...init, headers: { apikey: env.SUPABASE_SECRET_KEY, "content-type": "application/json", prefer: init.method === "PATCH" ? "return=minimal" : "return=representation", ...init.headers } }); // a PATCH needn't send the row back
  const j = await r.json().catch(() => null);
  if (!r.ok) throw new Error(`The database said no (${r.status})`);
  return j;
}
const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
async function userOf(request, env) {
  const tok = /^Bearer (\S+)$/.exec(request.headers.get("authorization") ?? "")?.[1];
  if (!tok) return null;
  if (tok.startsWith("onion_")) {
    const hash = hex(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(tok)));
    return (await db(env, `api_tokens?hash=eq.${hash}&select=user_id`))[0]?.user_id ?? null;
  }
  const r = await fetch(`${SUPABASE_URL}/auth/v1/user`, { headers: { apikey: SUPABASE_KEY, authorization: `Bearer ${tok}` } });
  return r.ok ? (await r.json()).id : null;
}
async function copySystem(env, uid, a) { // a marketplace system as a file of the user's own, with all its pages: what "Use this system" makes in the studio (src/engine.js useSystem)
  const all = await db(env, "market?select=file_id,name&order=uses.desc"), q = String(a.system).trim().toLowerCase();
  const m = all.find((l) => l.file_id === q || l.name.toLowerCase() === q) ?? all.find((l) => q && l.name.toLowerCase().includes(q));
  if (!m) throw new Error(`No design system called that in the marketplace. There are: ${all.map((l) => l.name).join(", ")}`);
  const [made, [{ parts }]] = await Promise.all([db(env, "rpc/copy_system", { method: "POST", body: JSON.stringify({ mid: m.file_id, new_name: String(a.name || m.name), uid }) }), db(env, `market?file_id=eq.${m.file_id}&select=parts:library->components`)]);
  return { ...made, system: m.name, components: Object.entries(parts).map(([id, c]) => `${id} (${c.name})`), next: "Look at the example screens (render_frames), then new_scene with a page's id for your own frame, and place components with add_layers type instance. get_scene there lists each one's parts." };
}
// env.seen: this call's scene, so an edit downloads it once (before) rather than for each step; any write forgets it, and save leaves what it wrote in env.saved.
async function load(env, uid, id) {
  if (env.seen?.[id ?? ""]) return env.seen[id ?? ""];
  if (id && !/^[0-9a-f-]{36}$/i.test(id)) throw new Error("No such scene");
  const [row] = await db(env, `scenes?${id ? `id=eq.${id}&` : ""}user_id=eq.${uid}&order=opened_at.desc&limit=1&select=id,user_id,name,doc,crit,file_id`);
  if (!row) throw new Error(id ? "No such scene" : "No scenes yet: ask the user to open onionskin.studio while signed in, or call new_scene");
  const got = { ...row, doc: clean(row.doc) ?? demo(), crit: row.crit ?? {} };
  if (env.seen) env.seen[id ?? ""] = got;
  return got;
}
async function save(env, row, doc) { // the database keeps the doc before as an undo step (supabase/migrations/0005), so the history never travels through here
  if (doc.layers?.length > MAX_LAYERS) throw new Error(`A scene holds at most ${MAX_LAYERS} layers and this would have ${doc.layers.length}: nothing was saved. Merge shapes (one path for many squares) or split it into frames.`);
  for (const L of doc.layers ?? []) if (L.component && L.type !== "instance") { const n = 1 + doc.layers.filter((K) => { for (let p = K, i = 0; p && i < 30; p = doc.layers.find((x) => x.id === p.parent), i++) if (p.parent === L.id) return true; return false; }).length; if (n > MAX_PARTS) throw new Error(`A component holds at most ${MAX_PARTS} parts and "${L.name}" would have ${n}: nothing was saved. Merge shapes into fewer paths.`); }
  const d = clean(doc), m = mainsOf(d);
  if (Object.keys(m).length) d.components = { ...d.components, ...m };
  for (let n = 0, more = true; more && n < 5; n++) { more = false; for (const c of Object.values(m)) for (const L of c.layers) if (L.type === "instance" && d.components?.[L.component] && !m[L.component]) (m[L.component] = d.components[L.component]), (more = true); } // what a main holds copies of (and what those hold) travels with it // a main's edit reaches its copies here, and below on the file's other pages
  if (JSON.stringify(d) === JSON.stringify(row.doc)) throw new Error("That changes nothing in the scene");
  await db(env, "rpc/scene_save", { method: "POST", body: JSON.stringify({ sid: row.id, uid: row.user_id, new_doc: d }) });
  // a published scene's stored embed is now stale: drop it, and /embed renders the new one on its next visit
  await db(env, `embeds?scene_id=eq.${row.id}`, { method: "DELETE" });
  if (Object.keys(m).length && JSON.stringify(m) !== JSON.stringify(mainsOf(clean(row.doc) ?? { layers: [] })) && row.file_id)
    for (const o of await db(env, `scenes?file_id=eq.${row.file_id}&id=neq.${row.id}&user_id=eq.${row.user_id}&select=id,doc`)) {
      const c = { ...o.doc?.components, ...m };
      if (o.doc && JSON.stringify(c) !== JSON.stringify(o.doc.components)) await db(env, `scenes?id=eq.${o.id}`, { method: "PATCH", body: JSON.stringify({ doc: { ...o.doc, components: c } }) }), await db(env, `embeds?scene_id=eq.${o.id}`, { method: "DELETE" });
    }
  if (env.seen) env.saved = { ...row, doc: d };
  return d;
}
// Only what differs from a plain layer, so a big scene fits an agent's context (left_out says what the rest is).
const PLAIN = { ...Object.fromEntries(["z", "rotation", "rx", "ry", "scale", "sx", "sy", "px", "py", "opacity", "stroke", "strokeWidth", "fillType", "fill2", "angle", "gx", "gy", "blur", "radius", "parent"].map((p) => [p, layer("rect")[p]])), hidden: false, lineHeight: 1.2, letterSpacing: 0, wrap: false };
const lean = (L) => Object.fromEntries(Object.entries({ ...L, ...(L.src !== undefined && { src: "(image)" }) }).filter(([k, v]) => v !== PLAIN[k] && !(k === "keys" && !Object.keys(v).length)));
const BIG = 40000; // characters: about what an agent's client takes in one answer
// a page's frames as a film, in play order
async function filmOf(env, uid, scene) {
  const row = await load(env, uid, scene), [{ page_id: pg } = {}] = await db(env, `scenes?id=eq.${row.id}&select=page_id`);
  return filmOrder(await db(env, `scenes?page_id=eq.${pg}&user_id=eq.${uid}&select=id,name,bx,by,share,doc`)).map((r) => ({ ...r, doc: clean(r.doc) ?? demo() }));
}
const view = (row, d = row.doc) => ({ scene: row.id, name: row.name, canvas: `${d.w}×${d.h}`, duration: d.duration, ...(d.on && { on: d.on }), loop: d.loop, background: d.bg, ...(d.colors && { colors: d.colors }),
  ...(d.components && { components: Object.fromEntries(Object.entries(d.components).map(([id, c]) => [id, { name: c.name, parts: c.layers.map((L) => `${L.id} (${L.type}${L.text ? `: ${L.text.slice(0, 30)}` : ""})`) }])) }),
  left_out: { note: "a layer's values that are these, and empty keys", ...PLAIN }, layers_bottom_to_top: d.layers.map(lean) });
const outline = (d) => d.layers.map((L) => `${L.id} (${L.type}${L.name !== L.id && L.name !== L.type ? `: ${L.name}` : ""}) at ${r2(L.x)},${r2(L.y)}${L.parent ? ` in ${L.parent}` : ""}${Object.keys(L.keys).length ? `, animates ${Object.keys(L.keys).join(" ")}` : ""}${L.hidden ? ", hidden" : ""}`);
// What an edit answers (with a picture of the result): the scene in brief, not the whole document again, which would fill the agent's context in a few dozen edits.
const brief = (row, d, extra) => text({ ...extra, scene: row.id, duration: d.duration, loop: d.loop, layers_bottom_to_top: d.layers.map((L) => L.id) });
const oneLayer = (d, id) => { const L = d.layers.find((x) => x.id === id); return L && { ...L, ...(L.src !== undefined && { src: "(image)" }) }; };
const findLayer = (d, id) => d.layers.find((L) => L.id === id) ?? (() => { throw new Error(`No layer "${id}". Layers: ${d.layers.map((L) => `${L.id} (${L.name})`).join(", ") || "none"}`); })();
// Simple shapes without path data: points [[x, y], …] (closed: a polygon; open: a line or polyline), or sides (a regular polygon of w × h), become d.
const shape = (p) => {
  if (!p.points && !p.sides) return p;
  const { points, closed, sides, ...rest } = p, f = (v) => Math.round(v * 100) / 100;
  const pts = points ?? [...Array(Math.round(clamp(sides, 3, 24))).keys()].map((i, _, a) => { const t = -Math.PI / 2 + (2 * Math.PI * i) / a.length; return [((p.w ?? 100) / 2) * Math.cos(t), ((p.h ?? 100) / 2) * Math.sin(t)]; });
  if (!Array.isArray(pts) || pts.length < 2 || !pts.every((q) => Array.isArray(q) && q.length === 2 && q.every(Number.isFinite))) throw new Error("points: at least two [x, y] pairs, relative to the layer's x/y");
  return { ...rest, d: pts.map(([x, y], i) => `${i ? "L" : "M"} ${f(x)} ${f(y)}`).join(" ") + (closed || sides ? " Z" : "") };
};
// import_design, from the tool or from its upload link (functions/import.js): body is an SVG, or a scene as JSON. One save, so one undo step.
export const MAX_IMPORT = 3e6;
export async function importDesign(env, uid, a, body) {
  ASSETS = env.ASSETS;
  if (body.length > MAX_IMPORT) throw new Error("That's over 3 MB: shrink the pictures in it, or import it in parts");
  const row = await load(env, uid, a.scene), d = structuredClone(row.doc);
  if (a.replace) d.layers = [];
  let src = null;
  if (/^\s*[{[]/.test(body)) try { src = JSON.parse(body); } catch (e) { throw new Error(`That JSON can't be read: ${e.message}`); }
  const { layers, notes } = src ? fromDoc(Array.isArray(src) ? { layers: src } : src, d, shape) : await fromSvg(body, d, a, getFont);
  d.layers.push(...layers);
  const out = await save(env, row, d), top = layers.filter((L) => !layers.some((P) => P.id === L.parent)), tell = (L) => `${L.id} (${L.type}${L.name !== L.id && L.name !== L.type ? `: ${L.name}` : ""})`;
  return { scene: row.id, canvas: `${out.w}×${out.h}`, added: layers.length, total: out.layers.length, top: top.slice(0, 60).map(tell), ...(top.length > 60 && { more: top.length - 60 }), ...(notes.length && { changed: notes }), next: "Everything is ordinary layers now: get_scene lists them, undo takes the whole import back." };
}
async function editOne(d, a) { // one edit_layer edit, applied to the doc
  const L = findLayer(d, a.layer);
  a = { ...a, props: shape(a.props ?? {}) };
  if (a.ease && !easeOf(a.ease)) throw new Error(`Unknown ease ${a.ease}`);
  for (const [p, v] of Object.entries(a.props ?? {})) {
    check(p, v);
    if (p === "textAnim" && L.type !== "text") throw new Error(`textAnim is for text layers; ${L.id} is a ${L.type}`);
    if (p === "parent") { L.parent = v, parentOk(d, L); continue; }
    if (p === "fillVar" || p === "strokeVar") { // link it to a named colour (and paint it now), or "" to unlink
      if (v && !d.colors?.[v]) throw new Error(`No colour "${v}". The file's colours: ${Object.keys(d.colors ?? {}).join(", ") || "none yet (set_colors)"}`);
      v ? ((L[p] = v), (L[p === "fillVar" ? "fill" : "stroke"] = d.colors[v])) : delete L[p];
      continue;
    }
    if ((p === "fill" || p === "stroke") && !a.at && !L.keys[p]?.length && !a.props[p + "Var"]) delete L[p + "Var"]; // painted by hand: no longer linked
    if (p === "radii" && !v.length) { delete L.radii; continue; }
    if (p === "overrides" && L.type === "instance") { // a part that isn't there is a mistake, not a no-op
      const parts = (cid, pre = "", n = 0) => (d.components?.[cid]?.layers ?? []).flatMap((P) => [pre + P.id, ...(P.type === "instance" && n < 4 ? parts(P.component, `${pre}${P.id}/`, n + 1) : [])]);
      const ok = new Set(parts(L.component)), bad = Object.keys(v).filter((k) => !ok.has(k));
      if (bad.length) throw new Error(`${L.id} has no part ${bad.map((b) => `"${b}"`).join(", ")}. Its parts: ${[...ok].join(", ")}`);
    }
    if (p === "growCenter") { await loadFonts(expand(d), getFont); setGrowCenter(d, L, v); continue; }
    if (p === "component" && L.type === "instance" && d.components?.[v]) { toVariant(d, L, v); continue; } // a variant: overrides follow by part name
    if (PROPS.includes(p) && (a.at !== undefined || L.keys[p]?.length)) {
      if (a.at === undefined) throw new Error(`${a.layer}: ${p} is animated: pass at, or use set_keyframes`);
      const t = clamp(a.at, 0, d.duration), ks = (L.keys[p] ??= []), k = ks.find((k) => Math.abs(k.t - t) < 1e-3);
      k ? ((k.value = v), a.ease && (k.ease = a.ease)) : ks.push({ t, value: v, ease: a.ease ?? "ease" });
      ks.sort((x, y) => x.t - y.t);
    } else L[p] = v;
  }
}
const evenly = (d, n) => [...Array(n).keys()].map((i) => +((i * d.duration) / (d.loop ? n : n - 1)).toFixed(3));

// ---- critique: the classic four steps of art criticism (describe and analyse, interpret, judge), then a studio crit, one lens a round ----
const CRIT = {
  design: {
    judge: "proportion, anatomy, shape, color and appeal",
    act: "sculpt or edit_path to reshape, edit_layer for size, position and color, add_layers or remove_layers for parts you made",
    restart: "redraw it from simple shapes with a different idea (remove only layers you made; ask before touching the user's)",
    lenses: [
      "Describe and analyse. Say plainly what's there, then how it's built. Proportions: one style, kept (chibi head about 1/2 of the height, cartoon about 1/3, realistic about 1/7); eyes near the head's midline, ears between brow and nose line, elbows at the waist, wrists at the hips, hands about face size, feet a bit longer than hands. Anatomy: limbs taper and bend only at joints, the neck tucks behind the jaw, shoulders wider than the neck, nothing floats or leaves gaps, left and right match. Where does the eye land first, and does the silhouette read filled in black?",
      "Interpret, through the shapes and the colour. Who is this, and what is their attitude? Does the shape language say it (circles friendly, squares sturdy, triangles dynamic), with big, medium and small parts rather than same-size ones? Then the colour, part by part: 3-4 hues plus one accent, value contrast against the background, light from one direction. Is each colour a choice, or a habit?",
      "Judge. Would it read as a thumbnail and across a room? Is anything timid (a pose that hedges, colours that don't commit) or fussy (too many small shapes, outlines traced too carefully)? Does every part look drawn by the same hand, in one style? Is anything a viewer would notice as wrong: a bent-back joint, a floating hand, a tangent where two edges just touch? Is it appealing, a character someone would want to see move?",
      "Studio crit: what's working (keep it), what isn't, and one bold what-if you haven't tried: a pushed proportion, a stronger pose or line of action, a palette nobody would expect.",
    ] },
  motion: {
    judge: "timing, easing, staging and clarity",
    act: "simulate for anything physical (follow on hair, ears, tails and straps; drop for falls and bounces; settle for stops), set_keyframes for timing and easing, edit_layer for layout",
    restart: "start_over and rebuild the motion with a clearer idea",
    lenses: [
      "Describe and analyse. Say beat by beat what happens, then how it's built: timing and spacing between the frames, arcs rather than straight lines, limbs swinging from their joints (pivots) rather than spinning about their middles, holds long enough for a pose to read, where the eye goes and when.",
      "Interpret. What does the motion say about weight, mood and intent? Does easing give it weight (slow in and out, anticipation before, follow-through and overshoot after, squash and stretch on impact), or is it linear and mechanical? Does the secondary action (hair, cloth, a tail) lag and settle?",
      "Judge. Does each move have a purpose, and does the idea read at a glance? Choreography: one main move with the rest still or in support, things happening in turn, not all at once: overlapping action, the parts starting and stopping a few frames apart, not every key on the same frame. Does a loop meet its start without a pop? Does everything stay on the canvas?",
      "Studio crit: what's working (keep it), what isn't, and one bold what-if you haven't tried: a bigger anticipation, a different ease, a held pose, or a smaller move.",
    ] },
  ui_design: {
    judge: "hierarchy, layout, spacing and clarity",
    act: "edit_layer for size, position and spacing, add_layers or remove_layers for parts you made",
    restart: "rebuild the layout from a simpler grid (remove only layers you made; ask before touching the user's)",
    lenses: [
      "Describe and analyse. Name each region (nav, hero, content, actions) and its job. Layout: one grid with consistent margins and gutters, spacing from one scale (multiples of 8 px), edges that align, real proportions for this screen (touch targets 44 px or more, text readable at this width).",
      "Interpret. What should the user see first, second and third, and do size, weight, contrast and position say so? One primary action, unmistakably; greys for structure, one accent at most.",
      "Judge. Would a stranger know what this screen is and what to do in five seconds? Is anything crowded, orphaned, a few pixels off, or decoration without a job?",
      "Studio crit: what's working (keep it), what isn't, and one bold what-if you haven't tried: a different layout, a bigger jump in hierarchy, or a section removed.",
    ] },
  ui_motion: {
    judge: "timing, easing, choreography and purpose",
    act: "set_keyframes for timing and easing, edit_layer for layout",
    restart: "start_over and rebuild the motion around what it should tell the user",
    lenses: [
      "Describe and analyse. Beat by beat, what moves and for how long. UI timing: 150-250 ms for small things (buttons, toggles, tooltips), 250-400 ms for panels and pages, never much more; entering eases out (fast start, soft landing), leaving eases in and runs about a third faster; things come from where they belong (a drawer from its edge, a menu from its button).",
      "Interpret. What does the motion tell the user: where this came from, what changed, where to look next? Motion that only decorates is noise.",
      "Judge. Choreography: related items staggered 30-60 ms with one leading; nothing bounces, squashes or spins on functional parts; nothing makes the user wait to act. Would it still feel right the hundredth time, and with reduced motion (a fade instead)?",
      "Studio crit: what's working (keep it), what isn't, and one bold what-if you haven't tried: shorter, a different origin, or no motion at all.",
    ] },
};
async function critRound(kind, a, { env, uid }) {
  const row = await load(env, uid, a.scene), ui = !!row.doc.ui, C = CRIT[ui ? `ui_${kind}` : kind];
  const all = row.crit ?? {}, prev = (kind === "design" ? all.design : all) ?? {};
  const hash = hex(await crypto.subtle.digest("SHA-1", new TextEncoder().encode(JSON.stringify(row.doc) + (a.layer ?? "")))); // a critique of one part is its own round
  const fresh = !prev.n || Date.now() - (prev.at ?? 0) > 20 * 60e3; // a new session of critique after 20 idle minutes (the user's own edits reset it too)
  if (!fresh && prev.hash === hash) throw new Error(`Nothing has changed since round ${prev.n}: act on that critique first (every fix it called for, each checked), then critique again.`);
  const n = fresh ? 1 : prev.n + 1, me = { n, hash, at: Date.now() };
  const lens = C.lenses[Math.min(n, C.lenses.length) - 1], next = n < 3 ? `At least ${3 - n} more round${n === 2 ? "" : "s"} to go.` : "Stop when nothing would make it better.";
  const d = row.doc, times = kind === "design" ? [clamp(+a.at || 0, 0, d.duration)] : evenly(d, 8), F = await focusOf(d, a.layer, times);
  const img = await filmstrip(d, times, kind === "design" ? 640 : 320, F?.b); // drawn first: a round that fails to render isn't counted
  await db(env, `scenes?id=eq.${row.id}`, { method: "PATCH", body: JSON.stringify({ crit: kind === "design" ? { ...all, design: me } : { ...me, design: all.design } }) });
  const focus = F ? `Focus: only "${F.L.name}" and what's attached to it; the picture is cropped to it (what's around it is context). Judge it as a part of the whole, and keep your fixes to it.\n\n` : "";
  // Judge against a target, not in a vacuum: the scene's reference, or for a drawing with none, the house style.
  const ref = /^data:(image\/[\w+]+);base64,(.+)$/.exec((await db(env, `scenes?id=eq.${row.id}&select=ref`))[0]?.ref ?? "");
  const board = d.layers.filter((L) => L.component && L.type !== "instance").length >= 3; // a frame of main components: a design system, not a screen
  const target = ref ? [{ type: "image", data: ref[2], mimeType: ref[1] }] : kind === "design" && !ui ? [{ type: "image", data: await filmstrip(EXAMPLES.pip.doc(), [0], 640), mimeType: "image/png" }] : [];
  const vs = ref ? `The first picture is the target (the scene's reference), the second the work. First list what's different from the target, biggest first (proportions, shapes, colours, line, pose${kind === "design" ? "" : ", and how the motion would feel"}): those differences are what fail.`
    : board ? "No reference is set, and this is a design-system board (it holds the system's components): judge it on its own terms. Its palette, type and components are the content, so many colours are right here; hold it to consistency (one radius scale, one spacing scale, one type scale, colours used the same way everywhere) and to each component reading clearly at the size it's used (render_frames layer + size)."
    : ui ? "No reference is set: judge it as a wireframe for this screen size (flat greys, one accent at most), not against the house style." : kind === "design" ? `No reference is set, so the first picture is the house style (Pip, an example) and the second the work: hold it to that, unless the user asked for another look (then set_reference to a picture of it). ${STYLE}` : "No reference is set (set_reference gives you a target to compare against).";
  return [...target, { type: "image", data: img, mimeType: "image/png" }, ...fontNote(d), ...text(`${focus}${kind === "design" ? "Design" : "Motion"} critique, round ${n}. ${vs}\n\n${lens}\n\nBe as hard on it as a tutor at an art-school crit: name what fails, not what is fine. Tell the user your critique in a sentence or two, as one artist to another, then score ${C.judge} out of 10 each and act on the lowest: 8 or more, polish the one weakest thing (or stop, past round 3); 5-7, fix every failing thing you named, not just one (${C.act}); below 5, or when the idea itself doesn't work, ${C.restart}, rather than patching.${kind === "design" ? " No motion until every score is 8+." : ""} After each fix, look at the picture it returns: did it fix what you named? If not, go again another way, or undo; a fix that didn't land isn't done, and a nudge that changes nothing visible doesn't count. ${next}`)];
}

// ---- the tools ----
const SCENE = { type: "string", description: "Scene id; leave out for the scene the user has open (their most recent)" };
const COLOR = { type: "string", pattern: "^#[0-9a-fA-F]{6}$" };
// What each prop means is in guide("layers"); the schema only types them, so it stays small in every tool list.
const LAYER_PROPS = { type: "object", additionalProperties: false, properties: {
  name: { type: "string" }, x: { type: "number" }, y: { type: "number" }, z: { type: "number" }, rx: { type: "number" }, ry: { type: "number" }, w: { type: "number" }, h: { type: "number" }, rotation: { type: "number" },
  scale: { type: "number" }, sx: { type: "number" }, sy: { type: "number" }, on: { type: "integer", enum: [0, 1, 2, 3], description: "drawings: 2 on twos, 3 on threes (each held that many frames, like anime), 1 smooth (a camera in a scene on twos), 0 as the scene. Its parts follow it" },
  px: { type: "number" }, py: { type: "number" }, opacity: { type: "number", minimum: 0, maximum: 1 }, fill: COLOR, stroke: COLOR, strokeWidth: { type: "number", minimum: 0 },
  trimStart: { type: "number", minimum: 0, maximum: 1, description: "rect, ellipse, path: where the stroke starts along its outline (0-1); key it with trimEnd so a line draws itself" }, trimEnd: { type: "number", minimum: 0, maximum: 1, description: "where the stroke ends (0-1, default 1)" },
  textAnim: { type: "array", maxItems: 2, description: "text: an entrance (dir in) and/or an exit (dir out) by letter, word or line; the text stays one editable layer. [] removes it. guide keys", items: { type: "object", additionalProperties: false, properties: {
    dir: { type: "string", enum: ["in", "out"] }, by: { type: "string", enum: TEXT_BY }, order: { type: "string", enum: TEXT_ORDER }, at: { type: "number", minimum: 0, description: "start, s" }, dur: { type: "number", minimum: 0, description: "the whole stagger, s" },
    overlap: { type: "number", minimum: 0, maximum: 1, description: "each group's share of dur (0: each pops on at its turn)" }, ease: { type: "string" }, move: { type: "string", enum: TEXT_MOVE, description: "the way it travels (\"\" none)" }, distance: { type: "number", minimum: 0 },
    fade: { type: "boolean" }, scale: { type: "number", minimum: 0, description: "its size at the far end (1 none)" }, rotate: { type: "number", description: "degrees at the far end" }, blur: { type: "number", minimum: 0, maximum: 50 } }, required: ["dir"] } },
  text: { type: "string" }, size: { type: "number" }, hidden: { type: "boolean" },
  font: { type: "string" }, weight: { type: "number", minimum: 100, maximum: 900 }, lineHeight: { type: "number" }, letterSpacing: { type: "number" }, align: { type: "string", enum: ALIGNS }, wrap: { type: "boolean" },
  d: { type: "string" }, radius: { type: "number", minimum: 0 },
  fillType: { type: "string", enum: FILL_TYPES }, fill2: COLOR,
  angle: { type: "number" },
  gx: { type: "number", minimum: -0.5, maximum: 0.5 }, gy: { type: "number", minimum: -0.5, maximum: 0.5 },
  blur: { type: "number", minimum: 0, maximum: 50 }, parent: { type: "string" },
  component: { type: "string" }, start: { type: "number" }, still: { type: "number", description: "the copy plays its component's motion until this time (s, the component's own clock), then holds that pose: a logo in a nav plays its intro and stays, skipping its exit. 0 = frozen at the start" }, fixed: { type: "boolean" }, clip: { type: "boolean" },
  flow: { type: "string", enum: [...FLOWS, ""], description: "auto layout on a rect or group: its attached layers line up in a row or column and it hugs them (a button grows with its label). \"\" turns it off" },
  gap: { type: "number", minimum: 0 }, pad: { type: "number", minimum: 0, description: "auto layout padding left and right" }, padY: { type: "number", minimum: 0, description: "auto layout padding top and bottom" },
  flowAlign: { type: "string", enum: ["start", "center", "end"], description: "auto layout: where parts sit across the flow" }, fixW: { type: "boolean", description: "auto layout: keep its width instead of hugging" }, fixH: { type: "boolean", description: "auto layout: keep its height instead of hugging (cards in a row, one height)" }, radii: { type: "array", minItems: 4, maxItems: 4, items: { type: "number", minimum: 0 }, description: "rect: a radius per corner [top left, top right, bottom right, bottom left] (a tab rounded on top: [12, 12, 0, 0]); [] goes back to radius" },
  points: { type: "array", maxItems: 400, items: { type: "array", items: { type: "number" } }, description: "path: corner points [[x, y], …] relative to its x/y, instead of d (a line, an arrow, a triangle); closed: true joins the last to the first" }, closed: { type: "boolean" }, sides: { type: "number", minimum: 3, maximum: 24, description: "path: a regular polygon with this many sides, fitting w × h (a triangle 3, a hexagon 6)" },
  fillVar: { type: "string", description: "paint the fill with one of the file's named colours (set_colors), so changing that colour repaints it; \"\" unlinks" }, strokeVar: { type: "string", description: "the same for the stroke" }, growCenter: { type: "boolean", description: "auto layout (on the rect, or on a copy of a component whose top layer hugs): grow evenly from its centre instead of right and down from its corner, so a centred button stays centred when its label changes. Turning it on doesn't move it" },
  free: { type: "boolean", description: "this part ignores its parent's auto layout (a ripple, a badge on a corner)" }, lens: { type: "number", minimum: 1, maximum: 8 }, overrides: { type: "object", additionalProperties: { type: "object", properties: { text: { type: "string" }, fill: COLOR, hidden: { type: "boolean" } }, additionalProperties: false } } } };
const KEYS = { type: "array", items: { type: "object", required: ["t", "value"], additionalProperties: false, properties: {
  t: { type: "number", description: "seconds" }, value: { type: ["number", "string"] }, ease: { type: "string", description: `curve INTO this key: ${EASE_LIST.slice(0, 8).join(", ")}, steps(n) or cubic-bezier(x1,y1,x2,y2)` } } } };
const obj = (properties, required = []) => ({ type: "object", properties, required, additionalProperties: false });
const RO = { readOnlyHint: true };
const text = (x) => [{ type: "text", text: typeof x === "string" ? x : JSON.stringify(x) }];
const check = (p, v) => {
  if (p === "on" ? ![0, 1, 2, 3].includes(v) : p === "textAnim" ? !Array.isArray(v) : p === "radii" ? !(Array.isArray(v) && (!v.length || (v.length === 4 && v.every((x) => Number.isFinite(x) && x >= 0)))) : p === "fill" || p === "stroke" || p === "fill2" ? !HEX.test(v) : p === "d" ? !PATH.test(v) : p === "fillType" ? !FILL_TYPES.includes(v)
    : p === "text" || p === "name" || p === "parent" || p === "font" || p === "component" ? typeof v !== "string" : p === "overrides" ? typeof v !== "object" || !v : p === "flow" ? ![...FLOWS, ""].includes(v) : p === "flowAlign" ? !["start", "center", "end"].includes(v) : p === "hidden" || p === "wrap" || p === "fixed" || p === "clip" || p === "free" || p === "fillVar" || p === "strokeVar" ? !(v === "" || VAR.test(v)) : p === "fixW" || p === "fixH" || p === "growCenter" ? typeof v !== "boolean" : p === "align" ? !ALIGNS.includes(v) : !Number.isFinite(v)) throw new Error(`Bad value for ${p}: ${JSON.stringify(v)}`);
};
const parentOk = (d, L) => { // clean() would quietly drop a bad parent: say so instead
  if (!L.parent) return;
  for (let p = L.parent, n = 0; p; p = d.layers.find((x) => x.id === p)?.parent, n++) {
    if (!d.layers.some((x) => x.id === p)) throw new Error(`No layer "${p}" to attach ${L.id} to`);
    if (p === L.id || n > 20) throw new Error(`Attaching ${L.id} to ${L.parent} would make a loop`);
  }
};

export const TOOLS = [
  { name: "guide", description: "Read the manual on a topic before working on it (once per conversation is enough).", inputSchema: obj({ topic: { type: "string", description: `${Object.keys(GUIDE).join(", ")}; any other word lists the topics, including ones added since this chat began` } }, ["topic"]), annotations: RO,
    run: async (a) => text(GUIDE[a.topic] ?? `Topics: ${Object.keys(GUIDE).join(", ")}`) },
  { name: "list_scenes", description: "The user's scenes, last opened (the one on screen) first: each is a frame on a page of a file (files can sit in projects), at bx/by on the page's board, with when it was opened and last edited. Answers with the latest 20; search finds older ones.", inputSchema: obj({ search: { type: "string", description: "only scenes whose own, page, file or project name (or id) contains this" }, limit: { type: "integer", minimum: 1, maximum: 100, description: "default 20" } }), annotations: RO,
    run: async (a, { env, uid }) => {
      const q = String(a.search ?? "").trim().toLowerCase(), max = clamp(Math.round(+a.limit || 20), 1, 100);
      const all = (await db(env, `scenes?user_id=eq.${uid}&order=opened_at.desc&select=id,name,opened_at,updated_at,bx,by,page:pages(id,name),file:files(id,name,project:projects(name))`))
        .filter((s) => [s.id, s.name, s.page?.id, s.page?.name, s.file?.id, s.file?.name, s.file?.project?.name].some((v) => String(v ?? "").toLowerCase().includes(q)));
      return [...text(all.slice(0, max)), ...(all.length > max ? text(`The latest ${max} of ${all.length}${q ? " that match" : ""}: use search (a name or id) or limit for others.`) : [])];
    } },
  { name: "get_scene", description: "The scene's document: duration, loop, background and every layer with its properties and keyframe tracks. Edits answer only in brief (layer ids, the layer changed, a picture): call this when you need other layers' exact values. layer: just that layer and its parts. A scene too big for one answer comes back as an outline, one line a layer: then ask for the layers you need.", inputSchema: obj({ scene: SCENE, layer: { type: "string", description: "only this layer and everything attached to it" } }), annotations: RO,
    run: async (a, { env, uid }) => {
      const row = await load(env, uid, a.scene), d = row.doc, by = new Map(d.layers.map((L) => [L.id, L]));
      if (a.layer) findLayer(d, a.layer);
      const under = (L) => { for (let p = L, n = 0; p && n < 30; p = by.get(p.parent), n++) if (p.id === a.layer) return true; return false; };
      const v = view(row, a.layer ? { ...d, layers: d.layers.filter(under) } : d);
      if (JSON.stringify(v).length <= BIG) return text(v);
      const { left_out, ...rest } = v;
      return text({ ...rest, layers_bottom_to_top: outline(a.layer ? { layers: d.layers.filter(under) } : d), note: "Too big to send in full, so this is an outline: pass layer to get one layer and its parts with every value." });
    } },
  { name: "render_frames", description: "See the animation: frames rendered into one filmstrip image, labelled with their times. Default: 8 frames evenly over the loop. Every editing tool already answers with a picture of its result; use this for more frames, other times or full size.",
    inputSchema: obj({ scene: SCENE, times: { type: "array", items: { type: "number" }, maxItems: 12, description: "seconds; default 8 evenly spaced" }, large: { type: "boolean", description: "full-size frames (up to 4)" }, layer: { type: "string", description: "show just this part (cropped to it)" }, size: { type: "number", minimum: 8, maximum: 400, description: "with layer: draw the part at the size it's used, its longer side this many px (a logo in a 26px nav: does it still read?)" }, page: { type: "boolean", description: "a scrolling page (ch): the whole page as laid out, without the camera's scroll" }, film: { type: "boolean", description: "the page as a film: its frames in play order (left to right on the board), each a shot played once, cut to the next; frames across the whole film (times: film seconds)" } }), annotations: RO,
    run: async (a, { env, uid }) => {
      let { doc } = await load(env, uid, a.scene);
      if (a.film) {
        const shots = await filmOf(env, uid, a.scene), end = shots.reduce((s, x) => s + x.doc.duration, 0), n = a.large ? 4 : 12;
        const times = (a.times?.length ? a.times : [...Array(n).keys()].map((i) => +((i * end) / (n - 1)).toFixed(2))).slice(0, n).map((t) => clamp(+t || 0, 0, end));
        const place = (t) => { let i = 0; while (i < shots.length - 1 && t >= shots[i].doc.duration) (t -= shots[i].doc.duration), i++; return { t: Math.min(t, shots[i].doc.duration), doc: shots[i].doc, i, shot: true }; };
        const frames = times.map((t) => { const f = place(t); return { ...f, label: `${+t.toFixed(2)}s · shot ${f.i + 1}, ${+f.t.toFixed(2)}s` }; });
        await Promise.all(shots.map((x) => loadFonts(expand(x.doc), getFont)));
        return [{ type: "image", data: await filmstrip(shots[0].doc, frames, a.large ? 640 : 320), mimeType: "image/png" }, ...text({ film: `${+end.toFixed(2)}s, ${shots.length} shots, hard cuts; each shot plays once (a looping one for one cycle)`, order: shots.map((x, i) => ({ shot: i + 1, scene: x.id, name: x.name, from: +shots.slice(0, i).reduce((s, y) => s + y.doc.duration, 0).toFixed(2), duration: x.doc.duration, size: `${x.doc.w}×${x.doc.h}` })), note: "Reorder with arrange_frames order. Shots of another size are fitted into the first one's frame, on their own background." })];
      }
      if (a.page && doc.ch > doc.h) doc = { ...doc, flat: true, h: doc.ch };
      const times = (a.times?.length ? a.times : evenly(doc, a.large ? 4 : 8)).slice(0, a.large ? 4 : 12).map((t) => clamp(+t || 0, 0, doc.duration));
      const F = await focusOf(doc, a.layer, times);
      if (a.size && F) { // at its real size: the crop is the part alone, scaled so its longer side is size px
        const b = boundsOf(doc, a.layer, times, 0), w = b[2] - b[0], h = b[3] - b[1], s = a.size / Math.max(w, h, 1), m = 4 / s;
        const crop = [b[0] - m, b[1] - m, b[2] + m, b[3] + m];
        return [{ type: "image", data: await filmstrip(doc, times, Math.max(16, Math.round((w + 2 * m) * s)), crop), mimeType: "image/png" }, ...text(`"${F.L.name}" at ${a.size}px (its longer side), at ${times.join(", ")}s: shown at the size it's used, not enlarged.`), ...fontNote(doc)];
      }
      return [{ type: "image", data: await filmstrip(doc, times, a.large ? 640 : 320, F?.b), mimeType: "image/png" }, ...text(`Frames at ${times.join(", ")}s of ${doc.duration}s${doc.loop ? " (loops)" : ""}.`), ...fontNote(doc)];
    } },
  { name: "new_scene", description: 'Start a new scene (it becomes the open one): a new file; or a frame beside the others on a page (page: its id; or file: on that file\'s first page) for another option of a wireframe or another screen size, seen side by side on the board. example: start from a house example (guide "rigging" says what each is) rather than a blank canvas. system: start from a marketplace design system (shadcn/ui, MUI, Ant Design, Mantine, Chakra UI, HeroUI, Radix Themes, Fluent UI, Carbon, Primer…): a new file with its foundations, components and example screens; then add your own frame on one of its pages (page), which starts with all its components. demo: the plain bouncing-ball demo.',
    inputSchema: obj({ name: { type: "string" }, file: { type: "string", description: "a file id (list_scenes): add the scene as a frame on its first page" }, page: { type: "string", description: "a page id (list_scenes): add the scene as a frame on it" }, example: { type: "string", enum: Object.keys(EXAMPLES) }, system: { type: "string", description: "a marketplace design system's name or id; an unknown name answers with the list" }, demo: { type: "boolean" } }, ["name"]),
    run: async (a, { env, uid }) => {
      if (a.system) return text(await copySystem(env, uid, a));
      const d = a.example ? EXAMPLES[a.example].doc() : a.demo ? demo() : { ...demo(), layers: [] };
      if (a.file || a.page) { // a new frame starts with the file's components
        const sib = await db(env, `scenes?${a.page ? `page_id=eq.${encodeURIComponent(a.page)}` : `file_id=eq.${encodeURIComponent(a.file)}`}&user_id=eq.${uid}&select=doc`).catch(() => []);
        const c = Object.assign({}, ...sib.map((r) => r.doc?.components ?? {}));
        if (Object.keys(c).length) d.components = c;
      }
      const [row] = await db(env, "scenes", { method: "POST", body: JSON.stringify({ user_id: uid, name: String(a.name).slice(0, 80) || "Untitled", doc: d, ...(a.file && { file_id: a.file }), ...(a.page && { page_id: a.page }) }) }); // no file: the database makes one (and a page); a frame lands right of the page's others
      return text({ created: row.id, name: row.name, file: row.file_id, page: row.page_id });
    } },
  { name: "arrange_frames", description: "Lay out the frames on a page's board (where the user sees them side by side): by default a tidy row, tops aligned, gap px apart (columns: a grid), in the order given (else as they sit now, left to right); or positions to put frames exactly. Moves frames only, not what's in them. Answers with the board's guides: overlaps, near misses (tops or lefts a few px off), gaps between neighbours (uneven when they differ); check: true reads them without moving anything.",
    inputSchema: obj({ scene: { type: "string", description: "any frame on the page (default: the open one)" }, order: { type: "array", items: { type: "string" }, description: "scene ids, first to last (others follow)" }, columns: { type: "integer", minimum: 1 }, gap: { type: "number", minimum: 0, description: "px, default 120" },
      positions: { type: "array", maxItems: 100, items: obj({ scene: { type: "string" }, x: { type: "number" }, y: { type: "number" } }, ["scene", "x", "y"]), description: "instead: each frame's top-left on the board" }, check: { type: "boolean", description: "move nothing: just the board's guides as it is" } }),
    run: async (a, { env, uid }) => {
      const row = await load(env, uid, a.scene), [{ page_id: pg } = {}] = await db(env, `scenes?id=eq.${row.id}&select=page_id`);
      const fr = await db(env, `scenes?page_id=eq.${pg}&user_id=eq.${uid}&select=id,name,bx,by,w:doc->w,h:doc->h,ch:doc->ch`);
      let at;
      if (a.check) at = [];
      else if (a.positions?.length) {
        const bad = a.positions.filter((p) => !fr.some((r) => r.id === p.scene));
        if (bad.length) throw new Error(`Not frames on this page: ${bad.map((p) => p.scene).join(", ")}. Its frames: ${fr.map((r) => `${r.id} (${r.name})`).join(", ")}`);
        at = a.positions.map((p) => ({ id: p.scene, bx: Math.round(p.x), by: Math.round(p.y) }));
      } else {
        const gap = a.gap ?? 120, rank = (r) => { const i = (a.order ?? []).indexOf(r.id); return i < 0 ? Infinity : i; };
        const list = [...fr].sort((p, q) => rank(p) - rank(q) || p.bx - q.bx || p.by - q.by), cols = a.columns ?? list.length;
        let x = 0, y = 0, rowH = 0; at = [];
        list.forEach((r, i) => { if (i && i % cols === 0) (x = 0), (y += rowH + gap), (rowH = 0); at.push({ id: r.id, bx: x, by: y }); x += r.w + gap; rowH = Math.max(rowH, r.ch > r.h ? r.ch : r.h); }); // a scrolling frame shows its whole page while edited
      }
      for (const p of at) await db(env, `scenes?id=eq.${p.id}&user_id=eq.${uid}`, { method: "PATCH", body: JSON.stringify({ bx: p.bx, by: p.by }) });
      for (const p of at) Object.assign(fr.find((r) => r.id === p.id), p);
      return text({ ...(at.length && { arranged: at.map((p) => ({ scene: p.id, name: fr.find((r) => r.id === p.id).name, x: p.bx, y: p.by })) }), board: boardGuides(fr) });
    } },
  { name: "apply_motion", description: 'Key a proven motion preset onto a rig instead of guessing timings. guide "motions" lists each with its roles. roles: role → layer id (or ids).',
    inputSchema: obj({ scene: SCENE, motion: { type: "string", enum: Object.keys(MOTIONS) }, roles: { type: "object", additionalProperties: { type: ["string", "array"], items: { type: "string" } } }, at: { type: "number", description: "start, seconds (default 0)" }, size: { type: "number", description: "default 1" } }, ["motion", "roles"]),
    run: async (a, { env, uid }) => {
      const row = await load(env, uid, a.scene), d = applyMotion(structuredClone(row.doc), a.motion, a.roles, clamp(+a.at || 0, 0, row.doc.duration), Number.isFinite(a.size) ? a.size : 1);
      return brief(row, await save(env, row, d), { keyed: Object.keys(MOTIONS[a.motion].tracks).filter((r) => a.roles[r]) });
    } },
  { name: "simulate", description: 'Physics instead of guessed keys: simulate drop, follow, settle or sway and bake it into the layer\'s keyframes. guide "physics" explains each and its options.',
    inputSchema: obj({ scene: SCENE, layer: { type: "string" }, kind: { type: "string", enum: Object.keys(SIMS) }, at: { type: "number" }, amount: { type: "number" }, vx: { type: "number" }, vy: { type: "number" }, bounce: { type: "number" }, ground: { type: "number" }, stiffness: { type: "number" }, damping: { type: "number" }, amplitude: { type: "number" }, props: { type: "array", items: { type: "string", enum: ["x", "y", "rotation", "scale"] } } }, ["layer", "kind"]),
    run: async (a, { env, uid }) => {
      const row = await load(env, uid, a.scene), d = structuredClone(row.doc), L = findLayer(d, a.layer), changed = simulate(d, L.id, a.kind, a);
      const out = await save(env, row, d);
      return brief(row, out, { simulated: a.kind, layer: L.id, tracks: Object.fromEntries(changed.map((p) => [p, out.layers.find((x) => x.id === L.id).keys[p]?.length ?? 0])) });
    } },
  { name: "onion_skin", description: "See the motion as an animator reads an onion skin, in numbers (a picture with picture: true): for each moving layer its moves (split where it holds still; a jump within three frames is a cut, and a loop's jump back to how it started its reset), each with its ghosts (where it is at evenly spaced frames) and the spacing between them (bunched = slow, spread = fast), each animated property's from, to and range, where it's fastest (linear, ease-out, ease-in, ease-in-out, or beats for a cycle), overshoot past its mark, swings (shrinking = settling), out-and-back moves, a straight, arcing or curvy path (a loop) and holds; then the choreography: who starts when, the stagger, and parts moving in lockstep. layer: one layer and its parts; from/to: a stretch of time; picture: also draw it (ghosts and paths). Motion edits answer with it for what they changed.",
    inputSchema: obj({ scene: SCENE, layer: { type: "string" }, from: { type: "number" }, to: { type: "number" }, picture: { type: "boolean", description: "also draw it: the biggest moves (up to 6 layers), each as ghosts at 6 even steps over its move, faint to solid, with the path it travels and its name, id and window" } }), outputSchema: ONION_SCHEMA, annotations: RO,
    run: async (a, { env, uid }) => {
      const { doc } = await load(env, uid, a.scene); if (a.layer) findLayer(expand(doc), a.layer);
      const o = onionSkin(doc, { layer: a.layer, from: clamp(+a.from || 0, 0, doc.duration), to: clamp(a.to ?? doc.duration, 0, doc.duration) }), out = Object.assign(text(o.layers.length ? o : "Nothing moves in that stretch."), { structured: o });
      if (!a.picture || !o.layers.length) return out;
      // each layer's biggest move, the biggest first; layers of the scene itself (not a copy's parts), and no cameras
      const size = (m) => m.spacing.reduce((x, y) => x + y, 0) * (["position", "rotation"].includes(m.main) ? 1 : 100), has = new Map(doc.layers.map((L) => [L.id, L]));
      const items = o.layers.filter((s) => has.get(s.layer) && has.get(s.layer).type !== "camera" && s.moves.length).map((s) => { const m = s.moves.reduce((x, y) => (size(y) > size(x) ? y : x)); return { id: s.layer, t0: m.window[0], t1: m.window[1], size: size(m) }; }).sort((x, y) => y.size - x.size);
      // not a part of another one drawn (its ghosts carry it)
      const inside = (id) => { for (let p = has.get(has.get(id).parent), n = 0; p && n < 30; p = has.get(p.parent), n++) if (items.some((g) => g.id === p.id)) return true; return false; };
      items.splice(0, Infinity, ...items.filter((g) => !inside(g.id)).slice(0, 6));
      if (!items.length) return out;
      await loadFonts(expand(doc), getFont);
      const t = Math.max(...items.map((g) => g.t1)), crop = focusBox(doc.w, doc.h, items.map((g) => [doc, [g.id], ghostTimes(g)]));
      out.unshift({ type: "image", data: await filmstrip(doc, [{ t, label: "onion skin", ghosts: items }], 640, crop), mimeType: "image/png" }, ...text(`The onion skin, drawn: ${items.map((g) => `${has.get(g.id).name} (${g.id}) ${g.t0}-${g.t1}s`).join(", ")}, each as ghosts at 6 even steps over its move (faint to solid; bunched = slow, spread = fast) with the path it travels, over the scene at ${t}s.`));
      return out;
    } },
  { name: "check_layout", description: "Smart guides for a whole frame, as numbers (no picture): every layer with something to fix: a near miss (an edge or centre a few px off a neighbour's, or off a centre line its neighbours share), uneven gaps in a row or column, overflow past its parent, overlap, off the frame. Each record: layer, box, inParent (padding and how far off its parent's centre), nearMiss, gaps, rhythm, issues. A part of a copy (\"copy/part\") is fixed in its component. Run it before a critique, and after a batch of edits.",
    inputSchema: obj({ scene: SCENE, at: { type: "number", description: "seconds; default 0" } }), outputSchema: obj({ guides: { type: "array", items: GUIDE_SCHEMA } }), annotations: RO,
    run: async (a, { env, uid }) => { const { doc } = await load(env, uid, a.scene); await loadFonts(expand(doc), getFont); const guides = checkLayout(doc, clamp(+a.at || 0, 0, doc.duration)); return Object.assign(text(guides.length ? { guides } : "Nothing to fix: no near misses, uneven gaps, overflow or overlap."), { structured: { guides } }); } },
  { name: "trace_pixels", description: "Turn the scene's reference picture (set_reference first) into shapes: a pixel grid, cols cells across, its colours merged into a small palette, each colour one path (not a layer per pixel), all in one group you can move and scale. Pixel art comes in exactly; a photo comes out posterised. The background (what all four corners share, or skip: a colour, or \"none\") is left out.",
    inputSchema: obj({ scene: SCENE, cols: { type: "number", minimum: 4, maximum: 256, description: "cells across (default: the picture's own pixels, up to 128)" }, width: { type: "number", description: "the result's width in px (default: half the canvas, at most 400)" }, x: { type: "number" }, y: { type: "number" },
      maxColors: { type: "number", minimum: 2, maximum: 32, description: "default 16" }, bands: { type: "number", minimum: 1, maximum: 24, description: "split each colour into this many vertical strips, so motion can travel across it (a hue_wave, a stagger); default 1" }, skip: { type: "string", description: "a background colour to leave out (#rrggbb), or \"none\" to keep every pixel" }, name: { type: "string" } }),
    run: async (a, { env, uid }) => {
      const row = await load(env, uid, a.scene), [ref] = await db(env, `scenes?id=eq.${row.id}&select=ref`), m = /^data:(image\/(png|gif|jpeg));base64,(.+)$/.exec(ref?.ref ?? "");
      if (!m) throw new Error(ref?.ref ? "The reference isn't a PNG, GIF or JPEG" : "Set the scene's reference first (set_reference url): trace_pixels traces it");
      if (a.skip && a.skip !== "none" && !HEX.test(a.skip)) throw new Error("skip: #rrggbb or \"none\"");
      const bytes = Uint8Array.from(atob(m[3]), (c) => c.charCodeAt(0)), size = imageSize(bytes);
      if (!size) throw new Error("Couldn't read the picture's size");
      const d = structuredClone(row.doc), cols = Math.round(clamp(a.cols ?? Math.min(size[0], 128), 4, 256)), rows = Math.max(1, Math.round((cols * size[1]) / size[0]));
      const { px } = await rgba(`<svg xmlns="http://www.w3.org/2000/svg" width="${cols}" height="${rows}"><image href="data:${m[1]};base64,${m[3]}" width="${cols}" height="${rows}" preserveAspectRatio="none" image-rendering="optimizeSpeed"/></svg>`);
      const width = a.width ?? Math.min(d.w / 2, 400), cell = width / cols, t = tracePixels(px, cols, rows, { cell, maxColors: Math.round(clamp(a.maxColors ?? 16, 2, 32)), skip: a.skip, bands: a.bands ?? 1 });
      if (!t.colors.length) throw new Error("Nothing left to trace: every pixel was background (try skip: \"none\")");
      const base = (a.name ?? "traced").replace(/[^\w-]/g, "").slice(0, 20) || "traced", id = (s) => { let k = s, n = 2; while (d.layers.some((L) => L.id === k)) k = `${s}${n++}`; return k; }, gid = id(base);
      d.layers.push(layer("group", { id: gid, name: a.name ?? "Traced picture", x: a.x ?? d.w / 2, y: a.y ?? d.h / 2 }));
      const ids = [];
      t.colors.forEach((c, i) => c.d.forEach(({ d: path, band }, j) => { const pid = id(`${gid}_${i + 1}${c.d.length > 1 ? `_${j + 1}` : ""}`); ids.push(pid); d.layers.push(layer("path", { id: pid, name: `${c.fill}${a.bands > 1 ? ` · band ${band + 1}` : ""}`, parent: gid, x: 0, y: 0, d: path, fill: c.fill, strokeWidth: 0 })); }));
      const out = await save(env, row, d);
      return brief(row, out, { traced: { group: gid, grid: `${cols}×${rows}`, cell: Math.round(cell * 100) / 100, colors: t.colors.map((c) => c.fill), layers: ids.length, ...(t.bg && { leftOut: t.bg }) } });
    } },
  { name: "hue_wave", description: "A rainbow drift: every coloured part under a layer (a traced mark's group, say) cycles its hue round the colour wheel over the loop, so the colour travels across as a wave (like a CSS hue-rotate with a stagger). If the art has its own rainbow (a traced mark), that rainbow is what drifts, in the direction asked; flat colour gets a stagger across it (waves). Greys, whites and blacks have no hue and stay put. Parts that should move separately need to be separate layers: trace_pixels bands splits a traced picture into strips. export_css carries it to the site.",
    inputSchema: obj({ scene: SCENE, layer: { type: "string", description: "the group (or any layer) whose coloured parts drift" }, waves: { type: "number", minimum: 0, maximum: 4, description: "how many full rainbows fit across it (default 1)" }, direction: { type: "string", enum: ["right", "left"], description: "which way the wave travels (default right)" }, cycles: { type: "number", minimum: 1, maximum: 8, description: "times round the wheel per loop (default 1)" } }, ["layer"]),
    run: async (a, { env, uid }) => {
      const row = await load(env, uid, a.scene), d = structuredClone(row.doc), G = findLayer(d, a.layer), T = d.duration;
      const under = (L) => { for (let p = L, n = 0; p && n < 30; p = d.layers.find((x) => x.id === p.parent), n++) if (p.id === G.id) return true; return false; };
      const parts = d.layers.filter((L) => ["path", "rect", "ellipse", "text"].includes(L.type) && under(L) && L.fillType !== "none" && sat(L.fill) > 0.12);
      if (!parts.length) throw new Error(`Nothing under ${G.name} has a colour to shift (greys and whites have no hue)`);
      const gb = boundsOf(d, G.id, [0], 0), span = Math.max(1, gb[2] - gb[0]), N = 12 * Math.round(clamp(a.cycles ?? 1, 1, 8)), dir = a.direction === "left" ? -1 : 1;
      const P = parts.map((L) => { const b = boundsOf(d, L.id, [0], 0); return { L, u: b ? ((b[0] + b[2]) / 2 - gb[0]) / span : 0.5, base: L.keys.fill?.[0]?.value ?? L.fill }; }).sort((p, q) => p.u - q.u);
      // The art's own rainbow: its hue's slope across (unwrapped, least squares). If it has one, turning every hue the same way moves that rainbow:
      // up the wheel slides a left-to-right-rising rainbow left, so pick the turn that sends it the asked way. Flat colour: a stagger across makes the wave.
      // what the eye sees at each spot across: the parts there, averaged round the wheel, weighted by how much and how vivid (a strip of a traced mark holds many colours)
      const spots = new Map(); for (const p of P) { const k = Math.round(p.u * 50), [hh, ss] = hsl(p.base), w = ss * (p.L.type === "path" ? (p.L.d.match(/[Mm]/g) ?? [1]).length : 1), o = spots.get(k) ?? { u: 0, x: 0, y: 0, w: 0 }; o.u += p.u * w; o.x += Math.cos((hh * Math.PI) / 180) * w; o.y += Math.sin((hh * Math.PI) / 180) * w; o.w += w; spots.set(k, o); }
      const S2 = [...spots.values()].filter((o) => o.w > 0).map((o) => ({ u: o.u / o.w, h: (Math.atan2(o.y, o.x) * 180) / Math.PI, w: o.w })).sort((p, q) => p.u - q.u);
      for (let i = 1; i < S2.length; i++) S2[i].h -= 360 * Math.round((S2[i].h - S2[i - 1].h) / 360);
      const W = S2.reduce((s, o) => s + o.w, 0) || 1, mu = S2.reduce((s, o) => s + o.u * o.w, 0) / W, mh = S2.reduce((s, o) => s + o.h * o.w, 0) / W, vu = S2.reduce((s, o) => s + o.w * (o.u - mu) ** 2, 0);
      const slope = S2.length > 2 && vu > 1e-9 ? S2.reduce((s, o) => s + o.w * (o.u - mu) * (o.h - mh), 0) / vu : 0, own = Math.abs(slope) >= 90, turn = own ? -Math.sign(slope) * dir : 1;
      for (const { L, u, base } of P) L.keys.fill = [...Array(N + 1).keys()].map((k) => ({ t: Math.round(((k * T) / N) * 1000) / 1000, value: hueShift(base, (turn * 360 * (a.cycles ?? 1) * k) / N - (own ? 0 : dir * 360 * (a.waves ?? 1) * u)), ease: "linear" }));
      if (!d.loop) d.loop = true;
      const spread = P.length > 1 ? P[P.length - 1].u - P[0].u : 0, out = await save(env, row, d);
      return brief(row, out, { drifting: parts.length, travels: a.direction === "left" ? "left" : "right", by: own ? "turning the art's own rainbow" : "a hue stagger across it", left: "greys, whites and blacks (no hue)",
        ...(spread < 0.3 && { warning: `Its coloured parts all span the same stretch (${parts.length} part${parts.length > 1 ? "s" : ""}), so every colour changes at once: nothing travels. Split it into strips first (trace_pixels bands: 8 to 16), then run hue_wave again.` }) });
    } },
  { name: "set_reference", description: "Give the scene a reference picture to work toward: the user sees it faintly behind the canvas, and both critiques put it next to the work. url: an https png, jpeg, webp or gif up to 1MB (a picture of the look the user describes); clear: true removes it.",
    inputSchema: obj({ scene: SCENE, url: { type: "string" }, clear: { type: "boolean" } }),
    run: async (a, { env, uid }) => {
      const row = await load(env, uid, a.scene), put = (ref) => db(env, `scenes?id=eq.${row.id}`, { method: "PATCH", body: JSON.stringify({ ref }) });
      if (a.clear) return await put(null), text("Reference removed.");
      if (!/^https:\/\//.test(a.url ?? "")) throw new Error("Pass url (https), or clear: true");
      const r = await fetch(a.url, { headers: { accept: "image/png,image/jpeg,image/webp,image/gif" } }).catch(() => null), type = (r?.headers.get("content-type") ?? "").split(";")[0].trim();
      if (!r?.ok || !/^image\/(png|jpeg|webp|gif)$/.test(type)) throw new Error(`That URL isn't a picture (${r?.status ?? "unreachable"} ${type})`);
      const buf = new Uint8Array(await r.arrayBuffer());
      if (buf.length > 1e6) throw new Error("That picture is over 1MB: find a smaller one");
      const data = b64(buf);
      await put(`data:${type};base64,${data}`);
      return [{ type: "image", data, mimeType: type }, ...text("Reference set: work toward this. The critiques will compare against it.")];
    } },
  { name: "add_layers", description: "Add layers on top, bottom to top, in one step: build a whole character or set at once. Each item: type (rect, ellipse, path, text), an optional id of your own (so later items can attach to it with parent) and props. x/y is the centre (on the canvas, or relative to the parent's centre).",
    inputSchema: obj({ scene: SCENE, layers: { type: "array", minItems: 1, maxItems: 80, items: obj({ type: { type: "string", enum: ["rect", "ellipse", "path", "text", "camera", "instance", "group"] }, id: { type: "string", pattern: "^[\\w-]{1,40}$" }, props: LAYER_PROPS }, ["type"]) } }, ["layers"]),
    run: async (a, { env, uid }) => {
      const row = await load(env, uid, a.scene), d = structuredClone(row.doc);
      for (const it of a.layers) {
        const p = shape(it.props ?? {});
        for (const k in p) check(k, p[k]);
        if (it.id && d.layers.some((x) => x.id === it.id)) throw new Error(`There's already a layer "${it.id}"`);
        const L = layer(it.type, { ...(p.parent ? { x: 0, y: 0 } : { x: d.w / 2, y: d.h / 2 }), name: it.id ?? it.type, ...(it.type === "text" && { text: "Text", size: 48, fill: "#1a1a1a" }), ...p, ...(it.id && { id: it.id }) });
        d.layers.push(L), parentOk(d, L);
        if (L.type === "instance" && !d.components?.[L.component]) { // a component from one of the user's libraries: copy that version in
          const [lib] = await db(env, `files?user_id=eq.${uid}&library->components->>${encodeURIComponent(L.component)}=not.is.null&select=id,library`);
          if (!lib) throw new Error(`No component "${L.component}" in this file or your libraries (see get_scene and libraries)`);
          const take = (cid) => { const c = lib.library.components[cid]; if (!c || d.components?.[cid]) return; d.components = { ...d.components, [cid]: { ...c, lib: lib.id, v: lib.library.at } }; for (const P of c.layers) if (P.type === "instance") take(P.component); }; // with what it holds copies of
          take(L.component);
        }
      }
      const out = await save(env, row, d);
      return brief(row, out, { added: out.layers.slice(-a.layers.length).map((L) => L.id) });
    } },
  { name: "import_design", description: "Bring in a whole design in one step, as ordinary editable layers: an SVG (a logo, an icon, an export from Figma or Illustrator) or a scene as JSON. Use it instead of redrawing a picture you have as SVG, or for more than a few dozen layers. svg: the markup; or url: an https link to an .svg or .json; or doc: {layers: [...]} in get_scene's format, keys (motion) included. Big file, and you can run commands? Call it with none of these: it answers with an upload link to send the file to, so it never passes through you. It answers with what it added and anything that had to change; undo takes it all back.",
    inputSchema: obj({ scene: SCENE, svg: { type: "string" }, url: { type: "string" }, doc: { type: "object", description: "{layers, and for a blank scene (or with replace) w, h, bg, duration, loop, colors}. All of it is checked first: with a mistake nothing is imported and you get the list" }, x: { type: "number", description: "SVG: its centre on the canvas (default the middle)" }, y: { type: "number" }, w: { type: "number", minimum: 1, description: "SVG: its width in px (default its own size, shrunk to fit). In a blank scene the canvas takes the SVG's size instead" }, name: { type: "string", description: "SVG: a name for it" }, replace: { type: "boolean", description: "clear the scene's layers first (undo brings them back)" } }),
    run: async ({ svg, url, doc, ...a }, { env, uid, origin }) => {
      if ([svg, url, doc].filter(Boolean).length > 1) throw new Error("Pass one of svg, url or doc");
      if (url) {
        if (!/^https:\/\//.test(url)) throw new Error("url: an https link");
        const r = await fetch(url).catch(() => null);
        if (!r?.ok) throw new Error(`That link didn't answer (${r?.status ?? "unreachable"})`);
        if (+r.headers.get("content-length") > MAX_IMPORT) throw new Error("That's over 3 MB: shrink the pictures in it, or import it in parts");
        svg = await r.text();
      }
      if (svg || doc) return text(await importDesign(env, uid, a, svg ?? JSON.stringify(doc)));
      const row = await load(env, uid, a.scene), link = await signedUrl(env.SUPABASE_SECRET_KEY, origin, "/import", { ...Object.fromEntries(Object.entries(a).map(([k, v]) => [k, String(v)])), scene: row.id, u: uid }, 1800);
      return Object.assign(text({ scene: row.id, upload: link, how: `curl -sS --data-binary @design.svg '${link}'`, note: "Send an .svg or .json file, up to 3 MB, within 30 minutes. The link works again and again: made with replace: true, it takes each new version of the scene, so the user sees every stage. It answers with what was added or what to fix; then look with render_frames. Anyone with this link can add to this scene until it expires, so don't share it." }), { quiet: true });
    } },
  { name: "edit_layer", description: "Change a layer's properties. For an animated property (one with a keyframe track) pass `at` (seconds) to set or add its key there; `at` on a still property starts a track with that one key. Without `at`, animated properties can't be changed: use set_keyframes. Many layers at once (a swatch's fill in every copy, a row of labels): edits, a list of {layer, props, at, ease}, in one step.",
    inputSchema: obj({ scene: SCENE, layer: { type: "string" }, props: LAYER_PROPS, at: { type: "number" }, ease: { type: "string", description: "ease for keys made with at (default ease)" },
      edits: { type: "array", maxItems: 100, description: "instead of layer/props: several edits in one step (one undo)", items: obj({ layer: { type: "string" }, props: LAYER_PROPS, at: { type: "number" }, ease: { type: "string" } }, ["layer", "props"]) } }),
    run: async (a, { env, uid }) => {
      const row = await load(env, uid, a.scene), d = structuredClone(row.doc), list = a.edits?.length ? a.edits : a.layer ? [{ layer: a.layer, props: a.props, at: a.at, ease: a.ease }] : [];
      if (!list.length) throw new Error("Give layer and props, or edits");
      for (const e of list) await editOne(d, e);
      const out = await save(env, row, d);
      return brief(row, out, list.length === 1 ? { layer: oneLayer(out, list[0].layer) } : { edited: list.map((e) => e.layer) });
    } },
  { name: "set_keyframes", description: "Replace one property's whole keyframe track (send every key it needs). keys: [] removes the track, leaving the property still at its first key's value.",
    inputSchema: obj({ scene: SCENE, layer: { type: "string" }, prop: { type: "string", enum: PROPS }, keys: KEYS }, ["layer", "prop", "keys"]),
    run: async (a, { env, uid }) => {
      const row = await load(env, uid, a.scene), d = structuredClone(row.doc), L = findLayer(d, a.layer);
      for (const k of a.keys) { check(a.prop, k.value); if (!Number.isFinite(k.t)) throw new Error("Every key needs a time t"); if (k.ease && !easeOf(k.ease)) throw new Error(`Unknown ease ${k.ease}`); }
      if (!a.keys.length) { if (L.keys[a.prop]?.length) L[a.prop] = L.keys[a.prop][0].value; delete L.keys[a.prop]; }
      else L.keys[a.prop] = a.keys.map((k) => ({ t: clamp(k.t, 0, d.duration), value: k.value, ease: k.ease ?? "ease" })).sort((x, y) => x.t - y.t);
      const out = await save(env, row, d);
      return brief(row, out, { layer: oneLayer(out, L.id) });
    } },
  { name: "sculpt", description: "Shape an outline like clay: each stroke grabs the outline near canvas point x/y within radius and moves it by dx/dy, or pushes it out (amount > 0) or in (< 0) from the shape's middle; the nearest part moves most, points are added where it bends. A rect or ellipse becomes a path first (no strokes: just that). If d is animated, pass at.",
    inputSchema: obj({ scene: SCENE, layer: { type: "string" }, at: { type: "number" }, strokes: { type: "array", maxItems: 30, items: obj({ x: { type: "number" }, y: { type: "number" }, radius: { type: "number", minimum: 4, maximum: 400 }, dx: { type: "number" }, dy: { type: "number" }, amount: { type: "number" } }, ["x", "y", "radius"]) } }, ["layer"]),
    run: async (a, { env, uid }) => {
      const row = await load(env, uid, a.scene), d = structuredClone(row.doc), L = findLayer(d, a.layer), t = clamp(+a.at || 0, 0, d.duration);
      if (!["rect", "ellipse", "path"].includes(L.type)) throw new Error(`${L.name} is ${L.type}: only rects, ellipses and paths can be sculpted`);
      toPath(L);
      const ks = L.keys.d ?? [];
      if (ks.length && a.strokes?.length) {
        if (a.at === undefined) throw new Error("This path's shape is animated: pass at (seconds)");
        if (!ks.some((k) => Math.abs(k.t - t) < 1e-3)) ks.push({ t, value: at(L, "d", t), ease: "ease" }), ks.sort((x, y) => x.t - y.t);
      }
      const ki = ks.length ? ks.findIndex((k) => Math.abs(k.t - t) < 1e-3) + 1 : 0, m = matrix(d, L, t), inv = invert(m), k = Math.hypot(m[0], m[1]) || 1;
      let all = [L.d, ...ks.map((x) => x.value)].map(toCmds);
      for (const st of a.strokes ?? []) { // canvas → the layer's own coordinates
        const [u, v] = apply(inv, st.x, st.y), r = st.radius / k, [x0, y0, x1, y1] = box({ ...L, d: fromCmds(all[ki]), keys: {} }, 0);
        const [ex, ey] = apply(inv, st.x + (st.dx ?? 0), st.y + (st.dy ?? 0));
        let du = ex - u, dv = ey - v;
        if (st.amount) { const ox = u - (x0 + x1) / 2, oy = v - (y0 + y1) / 2, n = Math.hypot(ox, oy) || 1; (du += (ox / n) * (st.amount / k)), (dv += (oy / n) * (st.amount / k)); }
        const steps = refine(all[ki], u, v, r);
        all = all.map((c) => replay(c, steps)), (all[ki] = sculpt(all[ki], u, v, r, du, dv));
      }
      const out = all.map(fromCmds);
      for (const x of out) check("d", x);
      (L.d = out[0]), ks.forEach((x, i) => (x.value = out[i + 1]));
      const saved = await save(env, row, d);
      return brief(row, saved, { layer: oneLayer(saved, L.id) });
    } },
  { name: "edit_path", description: "Reshape a path point by point, like Illustrator's direct selection, instead of rewriting d. Without ops it lists the points (index, x/y and the in/out curve handles, in the layer's coordinates). ops run in order: move (the point to x/y, its handles come along; in/out set a handle's position, turning a straight side into a curve), add (a new point on the segment arriving at `point`, at t 0-1, shape unchanged), delete (the curves either side join). If d is animated, pass at: moves change the shape key there (made if needed); add and delete change every key so the morph still lines up.",
    inputSchema: obj({ scene: SCENE, layer: { type: "string" }, at: { type: "number" }, ops: { type: "array", maxItems: 100, items: obj({ op: { type: "string", enum: ["move", "add", "delete"] }, point: { type: "integer", minimum: 0 }, x: { type: "number" }, y: { type: "number" },
      in: { type: "array", items: { type: "number" }, minItems: 2, maxItems: 2 }, out: { type: "array", items: { type: "number" }, minItems: 2, maxItems: 2 }, t: { type: "number" } }, ["op", "point"]) } }, ["layer"]),
    run: async (a, { env, uid }) => {
      const row = await load(env, uid, a.scene), d = structuredClone(row.doc), L = findLayer(d, a.layer), ks = L.keys.d ?? [], t = clamp(+a.at || 0, 0, d.duration);
      if (L.type !== "path") throw new Error(`${L.name} isn't a path (sculpt turns a rect or ellipse into one)`);
      if (ks.length && a.ops?.length) {
        if (a.at === undefined) throw new Error("This path's shape is animated: pass at (seconds)");
        if (!ks.some((k) => Math.abs(k.t - t) < 1e-3)) ks.push({ t, value: at(L, "d", t), ease: "ease" }), ks.sort((x, y) => x.t - y.t);
      }
      const ki = ks.length ? Math.max(0, ks.findIndex((k) => Math.abs(k.t - t) < 1e-3)) + 1 : 0;
      let all = [L.d, ...ks.map((k) => k.value)].map(toCmds);
      for (const o of a.ops ?? []) {
        let A = anchors(all[ki]), P = A[o.point];
        if (!P) throw new Error(`No point ${o.point}: this path has points 0-${A.length - 1}`);
        if (o.op === "delete") { all = all.map((c) => deletePoint(c, o.point)); continue; }
        if (o.op === "add") {
          const seg = P.at.map(([i]) => i).find((i) => all[ki][i][0] !== "M");
          if (seg === undefined) throw new Error(`Point ${o.point} starts an open path: nothing arrives at it`);
          all = all.map((c) => insertPoint(c, seg, clamp(o.t ?? 0.5, 0.01, 0.99)));
          continue;
        }
        if ((o.in && !P.in) || (o.out && !P.out)) all = all.map((c) => curvePoint(c, o.point)), (P = anchors(all[ki])[o.point]);
        const c = all[ki], dx = (o.x ?? P.x) - P.x, dy = (o.y ?? P.y) - P.y;
        for (const [i, k] of P.at) (c[i][k] += dx), (c[i][k + 1] += dy);
        for (const h of ["in", "out"]) {
          if (o[h] && !P[h]) throw new Error(`Point ${o.point} has no ${h} handle: it's the end of an open path`);
          if (P[h]) { const [i, k] = P[h]; o[h] ? ((c[i][k] = o[h][0]), (c[i][k + 1] = o[h][1])) : ((c[i][k] += dx), (c[i][k + 1] += dy)); }
        }
      }
      const v = all.map(fromCmds);
      for (const x of v) check("d", x);
      (L.d = v[0]), ks.forEach((k, i) => (k.value = v[i + 1]));
      const r = (n) => Math.round(n * 100) / 100, c = all[ki];
      const points = anchors(c).map((P, n) => ({ point: n, x: r(P.x), y: r(P.y), ...(P.in && { in: [r(c[P.in[0]][P.in[1]]), r(c[P.in[0]][P.in[1] + 1])] }), ...(P.out && { out: [r(c[P.out[0]][P.out[1]]), r(c[P.out[0]][P.out[1] + 1])] }) }));
      if (a.ops?.length) await save(env, row, d);
      return text({ points });
    } },
  { name: "libraries", description: "The user's component libraries: files that published their components, each component's id, name and parts. Place one in any file with add_layers type instance, props component (its id).", inputSchema: obj({}), annotations: RO,
    run: async (a, { env, uid }) => text((await db(env, `files?user_id=eq.${uid}&library=not.is.null&select=id,name,library`)).map((f) => ({ file: f.id, name: f.name, published: f.library.at,
      components: Object.entries(f.library.components ?? {}).map(([id, c]) => ({ id, name: c.name, parts: c.layers.map((L) => `${L.id} (${L.type}${L.text ? `: ${L.text.slice(0, 30)}` : ""})`) })) }))) },
  { name: "publish_library", description: "Publish a file's components as a library (or a new version of it), so other files can use them; files that use it get an update to accept. If the file is listed in the marketplace, its listing takes the new version too, pages and frames included.", inputSchema: obj({ file: { type: "string", description: "file id (list_scenes); default the open scene's file" } }),
    run: async (a, { env, uid }) => {
      const fid = a.file ?? (await load(env, uid)).file_id, mine = `file_id=eq.${encodeURIComponent(fid)}&user_id=eq.${uid}`, rows = await db(env, `scenes?${mine}&select=name,doc,bx,by,page_id`), components = {};
      for (const r of rows) { const d = clean(r.doc); if (d) Object.assign(components, mainsOf(d)); }
      if (!Object.keys(components).length) throw new Error("That file has no components yet (make_component first)");
      const library = { components, at: new Date().toISOString() }, [[listed], pages] = await Promise.all([db(env, `market?${mine}&select=file_id`), db(env, `pages?${mine}&select=id,name&order=created_at`)]);
      await db(env, `files?id=eq.${encodeURIComponent(fid)}&user_id=eq.${uid}`, { method: "PATCH", body: JSON.stringify({ library }) });
      const snap = listed && pagesSnap(pages, rows, library);
      if (snap) await db(env, `market?${mine}`, { method: "PATCH", body: JSON.stringify({ library, pages: snap }) });
      return text({ published: Object.entries(components).map(([id, c]) => `${id} (${c.name})`), ...(snap && { marketplace: snap.map((p) => `${p.name}: ${p.frames.map((f) => f.name).join(", ")}`) }) });
    } },
  { name: "make_component", description: 'Make a layer (with what is attached to it) a main component, or with off: true stop. Copies are add_layers type "instance" with props component (the id this returns), x/y, scale, start (s), overrides {partId: {text, fill, hidden}} (a part of a copy inside it: "copyId/partId"); changing the main updates every copy on every page of the file. guide "components".',
    inputSchema: obj({ scene: SCENE, layer: { type: "string" }, off: { type: "boolean" } }, ["layer"]),
    run: async (a, { env, uid }) => {
      const row = await load(env, uid, a.scene), d = structuredClone(row.doc), L = findLayer(d, a.layer);
      if (L.type === "instance" || L.type === "camera") throw new Error(`A ${L.type} can't be a component`);
      a.off ? delete L.component : (L.component ||= newId());
      const out = await save(env, row, d);
      return brief(row, out, { component: L.component ?? null, parts: out.components?.[L.component]?.layers.map((x) => x.id) });
    } },
  { name: "remove_layers", description: 'Delete layers in one step, like deleting a group: each one goes with everything attached to it (its children). layers: ids, or ["*"] to clear the whole canvas.', inputSchema: obj({ scene: SCENE, layers: { type: "array", items: { type: "string" }, minItems: 1 } }, ["layers"]),
    annotations: { destructiveHint: true },
    run: async (a, { env, uid }) => {
      const row = await load(env, uid, a.scene), gone = new Set(a.layers.includes("*") ? row.doc.layers.map((L) => L.id) : a.layers.map((id) => findLayer(row.doc, id).id));
      for (let n = -1; n !== gone.size; ) { n = gone.size; for (const L of row.doc.layers) if (gone.has(L.parent)) gone.add(L.id); } // and whatever hangs off them
      return brief(row, await save(env, row, { ...row.doc, layers: row.doc.layers.filter((L) => !gone.has(L.id)) }), { removed: [...gone] });
    } },
  { name: "move_layer", description: "Restack a layer: top, bottom, up or down.", inputSchema: obj({ scene: SCENE, layer: { type: "string" }, to: { type: "string", enum: ["top", "bottom", "up", "down"] } }, ["layer", "to"]),
    run: async (a, { env, uid }) => {
      const row = await load(env, uid, a.scene), ls = [...row.doc.layers], L = findLayer(row.doc, a.layer), i = ls.indexOf(L);
      ls.splice(i, 1), ls.splice({ top: ls.length, bottom: 0, up: Math.min(ls.length, i + 1), down: Math.max(0, i - 1) }[a.to], 0, L);
      return brief(row, await save(env, row, { ...row.doc, layers: ls }));
    } },
  { name: "set_scene", description: "The scene's name, duration (0.2-20 s), loop and background; w/h, the canvas size in px (100-2000; a screen for UI work: phone 390×844, tablet 834×1194, desktop 1440×900; layers keep their positions); ch: a scrolling page's full height (px, taller than h, up to 20000; 0 removes it): lay the page out down to ch, scroll it with a camera's y keys (y = h/2 shows the top, ch - h/2 the bottom), and set the nav fixed to keep it on screen; ui: true for website or app motion (critiques then judge it as UI). retime: true stretches every keyframe to the new duration.",
    inputSchema: obj({ scene: SCENE, name: { type: "string" }, duration: { type: "number" }, loop: { type: "boolean" }, poster: { type: "number", description: "seconds: the moment its link preview shows, and where the share link of a looping scene comes to rest (its finale, not the cover it loops back to); -1 removes it" }, background: COLOR, w: { type: "number" }, h: { type: "number" }, ch: { type: "number" }, ui: { type: "boolean" }, retime: { type: "boolean" }, on: { type: "integer", enum: [1, 2, 3], description: "drawings: 1 smooth, 2 on twos (each held 2 frames of 24, like anime), 3 on threes; a layer's own on wins" } }),
    run: async (a, { env, uid }) => {
      const row = await load(env, uid, a.scene), d = structuredClone(row.doc);
      if (a.background !== undefined) check("fill", a.background), (d.bg = a.background);
      if (a.loop !== undefined) d.loop = !!a.loop;
      if (a.poster !== undefined) d.poster = Math.min(a.poster, a.duration ?? d.duration);
      if (a.w) d.w = a.w;
      if (a.h) d.h = a.h;
      if (a.ch !== undefined) a.ch > (d.h ?? 400) ? (d.ch = a.ch) : delete d.ch;
      if (a.ui !== undefined) a.ui ? (d.ui = true) : delete d.ui;
      if (a.on !== undefined) a.on > 1 ? (d.on = a.on) : delete d.on;
      if (a.duration !== undefined) {
        const nd = clamp(+a.duration || d.duration, 0.2, 20);
        if (a.retime) for (const L of d.layers) for (const p in L.keys) for (const k of L.keys[p]) k.t = +((k.t * nd) / d.duration).toFixed(3);
        d.duration = nd;
      }
      if (a.name) await db(env, `scenes?id=eq.${row.id}`, { method: "PATCH", body: JSON.stringify({ name: String(a.name).slice(0, 80) }) });
      return brief(row, JSON.stringify(clean(d)) === JSON.stringify(row.doc) ? d : await save(env, row, d), { name: a.name || row.name, background: d.bg });
    } },
  { name: "critique_design", description: "Before any motion: a design critique round on the drawing. Returns this round's lens and a large still of the scene (at t=0, or `at`) to judge it on. Do at least 3 rounds, editing the drawing between them; refused if nothing changed since your last round.",
    inputSchema: obj({ scene: SCENE, at: { type: "number", description: "seconds; default 0" }, layer: { type: "string", description: "critique just this part: a component, group or layer (with what's attached)" } }), annotations: RO,
    run: (a, ctx) => critRound("design", a, ctx) },
  { name: "critique", description: "A motion critique round, once the drawing has passed critique_design. Returns this round's lens and a filmstrip of the animation to judge it on. Do at least 3 rounds, fixing between them; refused if nothing changed since your last round.",
    inputSchema: obj({ scene: SCENE, layer: { type: "string", description: "critique just this part's motion: a component, group or layer" } }), annotations: RO,
    run: (a, ctx) => critRound("motion", a, ctx) },
  { name: "undo", description: "Take back your last change to the scene (repeatable).", inputSchema: obj({ scene: SCENE }),
    run: async (a, { env, uid }) => {
      const row = await load(env, uid, a.scene), prev = await db(env, "rpc/scene_undo", { method: "POST", body: JSON.stringify({ sid: row.id, uid }) });
      if (!prev) throw new Error("Nothing to undo");
      env.saved = { ...row, doc: clean(prev) };
      return brief(row, env.saved.doc, { undone: true });
    } },
  { name: "start_over", description: "Remove every keyframe track, leaving each layer still where it is at t=0, to rebuild the motion from scratch.", inputSchema: obj({ scene: SCENE }),
    run: async (a, { env, uid }) => {
      const row = await load(env, uid, a.scene), d = structuredClone(row.doc);
      for (const L of d.layers) for (const p in L.keys) (L[p] = L.keys[p][0].value), delete L.keys[p];
      return brief(row, await save(env, row, d));
    } },
  { name: "fonts", description: "The fonts a text layer can use: the built-in families with their weights, and the user's own uploaded fonts (family, weight). Set one with edit_layer font/weight; add_font brings in another.", inputSchema: obj({}), annotations: RO,
    run: async (a, { env, uid }) => {
      const own = new Map();
      for (const r of await db(env, `scenes?user_id=eq.${uid}&select=fonts:doc->fonts`)) for (const f of r.fonts ?? []) own.set(`${f.family} ${f.weight}`, { family: f.family, weight: f.weight });
      return text({ builtIn: Object.entries(FAMILIES).map(([family, F]) => ({ family, weights: F.weights ?? [400, 500, 600, 700] })), yours: [...own.values()] });
    } },
  { name: "add_font", description: "Upload a font for the user (only one they're licensed to use on the web: ask first): a TrueType .ttf (or .otf with TrueType outlines) at an https url, up to 3 MB, as family + weight, added to the scene so text there can use it. It's stored with an unlisted public link, like fonts uploaded in the editor.",
    inputSchema: obj({ scene: SCENE, url: { type: "string" }, family: { type: "string" }, weight: { type: "number" } }, ["url", "family"]),
    run: async (a, { env, uid }) => {
      const row = await load(env, uid, a.scene), u = new URL(a.url);
      if (u.protocol !== "https:") throw new Error("The font's url must be https");
      const r = await fetch(u), buf = r.ok ? await r.arrayBuffer() : null;
      if (!buf) throw new Error(`Couldn't download the font (${r.status})`);
      if (buf.byteLength > 3e6) throw new Error("That font file is over 3 MB");
      parseFont(buf); // throws a clear message for woff, CFF outlines and non-fonts
      const family = String(a.family).trim().slice(0, 60), weight = Math.round(clamp(+a.weight || 400, 100, 900) / 100) * 100, path = `${uid}/${crypto.randomUUID()}.ttf`;
      const up = await fetch(`${SUPABASE_URL}/storage/v1/object/fonts/${path}`, { method: "POST", headers: { apikey: env.SUPABASE_SECRET_KEY, authorization: `Bearer ${env.SUPABASE_SECRET_KEY}`, "content-type": "font/ttf" }, body: buf });
      if (!up.ok) throw new Error(`Couldn't store the font (${up.status})`);
      const d = structuredClone(row.doc);
      d.fonts = [...(d.fonts ?? []).filter((x) => !(x.family === family && x.weight === weight)), { family, weight, url: `${FONT_URL}${path}` }];
      return brief(row, await save(env, row, d), { note: `"${family}" ${weight} added: set it on text with edit_layer font "${family}", weight ${weight}.` });
    } },
  { name: "organize", description: "Organize the user's work like the editor's Your files: list (projects, files, pages); new_project {name}; rename_project {project, name}; move_file {file, project or null to take it out}; rename_file {file, name}; new_page {file, name} (with one empty frame on it); rename_page {page, name}. Project, file and page each take an id or a name. Deleting stays with the user in the editor.",
    inputSchema: obj({ action: { type: "string", enum: ["list", "new_project", "rename_project", "move_file", "rename_file", "new_page", "rename_page"] }, name: { type: "string" }, project: { type: ["string", "null"] }, file: { type: "string" }, page: { type: "string" } }, ["action"]),
    run: async (a, { env, uid }) => {
      const nm = () => { const n = String(a.name ?? "").trim().slice(0, 80); if (!n) throw new Error("Give it a name"); return n; };
      // by id, or by name when only one has it
      const mine = async (table, x) => {
        const what = table.slice(0, -1), n = String(x ?? "").trim(), rows = await db(env, `${table}?user_id=eq.${uid}&select=id,name`), hit = rows.filter((r) => r.id === n), found = hit.length ? hit : rows.filter((r) => r.name.toLowerCase() === n.toLowerCase());
        if (!n) throw new Error(`Which ${what}? Give its id or name`);
        if (found.length !== 1) throw new Error(found.length ? `${found.length} ${table} are called "${n}": give the id (${found.slice(0, 5).map((r) => r.id).join(", ")})` : `No such ${what} of yours: ${n}`);
        return found[0];
      };
      const patch = async (table, x, body) => { const { id } = await mine(table, x), [r] = await db(env, `${table}?id=eq.${id}&user_id=eq.${uid}`, { method: "PATCH", headers: { prefer: "return=representation" }, body: JSON.stringify(body) }); return r; };
      switch (a.action) {
        case "list": return text({ projects: await db(env, `projects?user_id=eq.${uid}&select=id,name&order=name`), files: await db(env, `files?user_id=eq.${uid}&select=id,name,project_id,pages(id,name)&order=name`) });
        case "new_project": { const [p] = await db(env, "projects", { method: "POST", body: JSON.stringify({ user_id: uid, name: nm() }) }); return text({ project: p.id, name: p.name }); }
        case "rename_project": return text(await patch("projects", a.project, { name: nm() }));
        case "move_file": if (a.project === undefined) throw new Error("Which project? null takes it out of its project"); return text(await patch("files", a.file, { project_id: a.project ? (await mine("projects", a.project)).id : null }));
        case "rename_file": return text(await patch("files", a.file, { name: nm() }));
        case "rename_page": return text(await patch("pages", a.page, { name: nm() }));
        case "new_page": {
          const f = await mine("files", a.file), [pg] = await db(env, "pages", { method: "POST", body: JSON.stringify({ user_id: uid, file_id: f.id, name: nm() }) });
          const [sc] = await db(env, "scenes", { method: "POST", body: JSON.stringify({ user_id: uid, name: "Frame 1", file_id: f.id, page_id: pg.id, doc: { ...demo(), layers: [] } }) });
          return text({ page: pg.id, frame: sc.id });
        }
      }
      throw new Error("Unknown action");
    } },
  { name: "check_playback", description: "Check the motion before it ships, at 60 fps over the whole loop: the loop seam (what jumps when it wraps), pops (a layer jumping between two frames, or flashing in and out), parts cut off by the frame's edge (or a clip), and moves too fast for the animated SVG's 30 fps. Each finding names the layer, the time and how much. For playable previews, share_link gives a link that plays.", inputSchema: obj({ scene: SCENE }), annotations: RO,
    run: async (a, { env, uid }) => {
      const { doc: d0 } = await load(env, uid, a.scene), doc = expand(d0), fps = 60, n = Math.max(2, Math.round(d0.duration * fps)), ts = [...Array(n + 1).keys()].map((k) => (k * d0.duration) / n);
      const parts = doc.layers.filter((L) => !["camera", "group", "instance"].includes(L.type) && !L.hidden), out = { seam: [], pops: [], cutOff: [], fast: [] }, r1 = (v) => Math.round(v * 10) / 10;
      const where = (L, t) => { const m = matrix(doc, L, t), b = box(L, t, ...(L.type === "text" ? [L.w, L.size * 1.2] : [L.w, L.h])); const c = [[b[0], b[1]], [b[2], b[1]], [b[2], b[3]], [b[0], b[3]]].map(([u, v]) => apply(m, u, v)); return { x: m[4], y: m[5], o: alpha(doc, L, t), c }; };
      for (const L of parts) {
        // on twos: read at its drawings (a jump from one to the next is the hold, not a pop)
        const step = L.hold > 1 ? L.hold / 24 : 1 / fps, m = Math.max(2, Math.round(d0.duration / step)), ts = [...Array(m + 1).keys()].map((k) => (k * d0.duration) / m), n = m;
        const S = ts.map((t) => where(L, t)), name = L.of ? `${doc.layers.find((x) => x.id === L.of)?.name ?? L.of} › ${L.name}` : L.name;
        if (d0.loop) { const A = S[0], B = S[n], j = Math.hypot(A.x - B.x, A.y - B.y); if (j > 1.5 || Math.abs(A.o - B.o) > 0.1) out.seam.push({ layer: name, jumpPx: r1(j), opacity: [r1(B.o), r1(A.o)] }); }
        let worst = null, fast = 0;
        for (let k = 1; k <= n; k++) {
          const v = Math.hypot(S[k].x - S[k - 1].x, S[k].y - S[k - 1].y), prev = k > 1 ? Math.hypot(S[k - 1].x - S[k - 2].x, S[k - 1].y - S[k - 2].y) : v, next = k < n ? Math.hypot(S[k + 1].x - S[k].x, S[k + 1].y - S[k].y) : v;
          if (v > 30 && v > 4 * Math.max(prev, next, 2) && (!worst || v > worst.px)) worst = { t: r1(ts[k]), px: r1(v) };
          // px per 30 fps frame
          fast = Math.max(fast, (v * n) / (d0.duration * 30));
        }
        if (worst) out.pops.push({ layer: name, at: worst.t, jumpPx: worst.px });
        if (fast > 80) out.fast.push({ layer: name, pxPerFrameAt30fps: Math.round(fast) });
        const cut = d0.ch > d0.h ? undefined : ts.find((t, k) => S[k].o > 0.05 && S[k].c.some(([x, y]) => x < -1 || y < -1 || x > d0.w + 1 || y > d0.h + 1) && S[k].c.some(([x, y]) => x > 0 && y > 0 && x < d0.w && y < d0.h));
        if (cut !== undefined) out.cutOff.push({ layer: name, from: r1(cut) });
      }
      const sum = Object.entries(out).filter(([, v]) => v.length).map(([k, v]) => `${v.length} ${k}`).join(", ");
      const cap = (v) => (v.length > 10 ? [...v.slice(0, 10), `…and ${v.length - 10} more`] : v); // a whole entrance that restarts at the seam is one finding, not forty
      return text({ verdict: sum ? `Found: ${sum}. Cut-off parts are fine if they're meant to slide in or out of frame (or scroll); a seam jump is fine for a one-shot entrance (set loop false).` : "Clean: no seam jumps, pops, cut-off parts or too-fast moves.", ...Object.fromEntries(Object.entries(out).map(([k, v]) => [k, cap(v)])) });
    } },
  { name: "reach", description: "Two-bone IK for an arm or a leg: turns only the upper and lower bone (fixed lengths: no stretching or pinching) so the hand reaches a target, baked into rotation keys over from-to (default the whole loop). target: {layer, point?} follows a prop or another part as it moves (point: on it, in its own coordinates; default its centre), or {x, y} on the canvas. The lower bone must be attached to the upper, each pivot at its joint (shoulder, elbow). bend cw|ccw picks the elbow's side (default: as it bends now); elbow [min, max] limits the lower bone's rotation; tip [x, y] is the hand in the lower bone's coordinates (default its far end). Says when the target was out of reach (the arm then points straight at it). To keep a prop in the hand afterwards, attach the prop to the lower bone.",
    inputSchema: obj({ scene: SCENE, upper: { type: "string" }, lower: { type: "string" }, target: { type: "object", properties: { layer: { type: "string" }, point: { type: "array", items: { type: "number" }, minItems: 2, maxItems: 2 }, x: { type: "number" }, y: { type: "number" } } }, from: { type: "number" }, to: { type: "number" }, bend: { type: "string", enum: ["cw", "ccw"] }, elbow: { type: "array", items: { type: "number" }, minItems: 2, maxItems: 2 }, tip: { type: "array", items: { type: "number" }, minItems: 2, maxItems: 2 } }, ["upper", "lower", "target"]),
    run: async (a, { env, uid }) => {
      const row = await load(env, uid, a.scene), d = structuredClone(row.doc);
      if (!a.target?.layer && !(Number.isFinite(a.target?.x) && Number.isFinite(a.target?.y))) throw new Error("target: {layer} or {x, y}");
      const r = reach(d, a);
      return brief(row, await save(env, row, d), { reach: r.reached ? "The hand reaches the target throughout." : `Out of reach from ${r.short[0]}s to ${r.short[1]}s: the arm points straight at it there. Move the target closer or the shoulder.`, tip: r.tip });
    } },
  { name: "export_svg", description: "Production export: the scene as one animated SVG that plays exactly what the editor draws (nested layers, cameras, 3D, clips, path morphs, easing; sampled at fps), plus a static fallback (its frame at poster time). Returns two download links (valid an hour) and an embed snippet. transparent: no background; id: a prefix for every id inside (two embeds on a page never clash). Text is outlines, so no fonts are needed.",
    inputSchema: obj({ scene: SCENE, fps: { type: "number", description: "samples per second, 6-60 (default 30)" }, transparent: { type: "boolean" }, id: { type: "string", description: "id prefix, letters and digits (default os)" }, poster: { type: "number", description: "the static fallback's time in s (default 0)" } }), annotations: RO,
    run: async (a, { env, uid, origin }) => {
      const row = await load(env, uid, a.scene), base = { s: row.id, ...(a.fps && { fps: String(a.fps) }), ...(a.transparent && { transparent: "1" }), ...(a.id && { id: String(a.id) }) };
      await loadFonts(expand(row.doc), getFont);
      const { bytes, layers, fps } = animatedSvg(row.doc, { fps: a.fps ?? 30, transparent: !!a.transparent, id: a.id || "os" });
      const anim = await signedUrl(env.SUPABASE_SECRET_KEY, origin, "/export", { ...base, k: "anim" }), still = await signedUrl(env.SUPABASE_SECRET_KEY, origin, "/export", { ...base, k: "static", t: String(a.poster ?? 0) });
      return text(`Animated SVG (${Math.round(bytes / 1024)} KB, ${layers} layers at ${fps} fps, ${row.doc.w}×${row.doc.h}): ${anim}\nStatic fallback: ${still}\nLinks work for an hour. Embed (the static file shows to people who turn off motion):\n<picture><source srcset="${row.name.replace(/[^\w-]+/g, "-")}-static.svg" media="(prefers-reduced-motion: reduce)"><img src="${row.name.replace(/[^\w-]+/g, "-")}.svg" width="${row.doc.w}" height="${row.doc.h}" alt="…"></picture>`);
    } },
  { name: "export_css", description: "The scene's motion as CSS (@keyframes and animation per layer, with each segment's easing), for the user to build it with: give it to them in a code block.", inputSchema: obj({ scene: SCENE }), annotations: RO,
    run: async (a, { env, uid }) => { const row = await load(env, uid, a.scene), c = row.doc.colors; return text((c ? `:root {\n${Object.entries(c).map(([k, v]) => `  --${k}: ${v};`).join("\n")}\n}\n\n` : "") + toCss(row.doc, row.name)); } },
  { name: "set_colors", description: "The file's named colours (a design system's palette: accent, surface, text, border…): add or change them, and every layer linked to one (edit_layer props fillVar/strokeVar) is repainted, in every frame of the file and inside its components. export_css gives them as CSS variables. A colour set to \"\" is removed (its layers keep their paint, unlinked).",
    inputSchema: obj({ scene: SCENE, colors: { type: "object", description: "name: #rrggbb", additionalProperties: { type: "string", pattern: "^(#[0-9a-fA-F]{6})?$" } } }, ["colors"]),
    run: async (a, { env, uid }) => {
      const row = await load(env, uid, a.scene), set = {}, drop = [];
      for (const [k, v] of Object.entries(a.colors ?? {})) { if (!VAR.test(k)) throw new Error(`Bad colour name ${k}: letters, digits, - and _`); v ? HEX.test(v) ? (set[k] = v.toLowerCase()) : (() => { throw new Error(`Bad colour ${v} for ${k}`); })() : drop.push(k); }
      const rows = row.file_id ? await db(env, `scenes?file_id=eq.${row.file_id}&user_id=eq.${uid}&select=id,user_id,name,doc,file_id`) : [row];
      let painted = 0;
      for (const r of rows) {
        const d = structuredClone(clean(r.doc) ?? r.doc); painted += paintColors(d, set);
        for (const k of drop) { delete d.colors[k]; for (const L of [...d.layers, ...Object.values(d.components ?? {}).flatMap((c) => c.layers)]) { if (L.fillVar === k) delete L.fillVar; if (L.strokeVar === k) delete L.strokeVar; } }
        if (!Object.keys(d.colors).length) delete d.colors;
        if (JSON.stringify(d) !== JSON.stringify(r.doc)) await save(env, { ...r, doc: clean(r.doc) }, d).catch((e) => { if (!/changes nothing/.test(e.message)) throw e; });
      }
      return text({ colors: (await load(env, uid, row.id)).doc.colors ?? {}, frames: rows.length, repainted: painted });
    } },
  { name: "share_link", description: "Publish the scene: a link anyone can watch (no account), always playing its latest version. unpublish: true takes the link down (it stops working). film: true publishes every frame on the scene's page and gives one link that plays them as a film, in board order. The user can also do these from Share in the editor.", inputSchema: obj({ scene: SCENE, unpublish: { type: "boolean" }, film: { type: "boolean" } }),
    run: async (a, { env, uid, origin }) => {
      if (a.film && !a.unpublish) {
        const shots = await filmOf(env, uid, a.scene), slugs = [];
        for (const x of shots) { const slug = x.share ?? [...crypto.getRandomValues(new Uint8Array(10))].map((b) => "abcdefghijklmnopqrstuvwxyz0123456789"[b % 36]).join(""); if (!x.share) await db(env, `scenes?id=eq.${x.id}&user_id=eq.${uid}`, { method: "PATCH", body: JSON.stringify({ share: slug }) }); slugs.push(slug); }
        return text(`${origin}/s/${slugs.join("-")} (published: ${shots.length} shots, each its latest version, in this order; a frame added later isn't in it, so share again for a new link)`);
      }
      const row = await load(env, uid, a.scene), [{ share } = {}] = await db(env, `scenes?id=eq.${row.id}&select=share`);
      if (a.unpublish) return await db(env, `scenes?id=eq.${row.id}`, { method: "PATCH", body: JSON.stringify({ share: null }) }), text(share ? "Unpublished: the link no longer works." : "It wasn't published.");
      const slug = share ?? [...crypto.getRandomValues(new Uint8Array(10))].map((b) => "abcdefghijklmnopqrstuvwxyz0123456789"[b % 36]).join("");
      if (!share) await db(env, `scenes?id=eq.${row.id}`, { method: "PATCH", body: JSON.stringify({ share: slug }) });
      return text(`${origin}/s/${slug} (published: it plays the latest version until unpublished). To put it on a web page: <img src="${origin}/embed/${slug}" alt="…"> (a looping animated SVG that follows edits; ?still gives its resting frame)`);
    } },
  { name: "send_feedback", description: "Send the Onionskin team feedback from the user: a bug, an idea, an answer to our news. Draft it in the user's words with what's needed to act on it (what they did, what happened, what they expected), show it to them, and only send it after their Yes. Never include anything they didn't approve.", inputSchema: obj({ text: { type: "string", maxLength: 5000 } }, ["text"]),
    run: async (a, { env, uid }) => {
      const body = String(a.text ?? "").trim().slice(0, 5000);
      if (!body) throw new Error("Write the feedback first");
      await db(env, "feedback", { method: "POST", body: JSON.stringify({ user_id: uid, text: body }) });
      const who = await fetch(`${SUPABASE_URL}/auth/v1/admin/users/${uid}`, { headers: { apikey: env.SUPABASE_SECRET_KEY } }).then((r) => r.json()).catch(() => ({}));
      if (env.RESEND_API_KEY && env.FEEDBACK_TO) // email the team too; the row above is the record either way
        await fetch("https://api.resend.com/emails", { method: "POST", headers: { authorization: `Bearer ${env.RESEND_API_KEY}`, "content-type": "application/json" },
          body: JSON.stringify({ from: "Onionskin feedback <feedback@onionskin.studio>", to: env.FEEDBACK_TO.split(","), ...(who.email && { reply_to: who.email }), subject: `Feedback from ${who.email ?? "a user"}`, text: body }) }).catch(() => {});
      return text("Sent to the Onionskin team. Thanks!");
    } },
  { name: "delete_scene", description: "Delete a scene for good.", inputSchema: obj({ scene: { type: "string" } }, ["scene"]), annotations: { destructiveHint: true },
    run: async (a, { env, uid }) => {
      const row = await load(env, uid, a.scene);
      await db(env, `scenes?id=eq.${row.id}&user_id=eq.${uid}`, { method: "DELETE" });
      return text({ deleted: row.name });
    } },
];

// Editing tools answer with what they did: in a ui scene, smart guides for the layers changed (numbers, no rendering; look: true adds a picture),
// otherwise a picture of the result (editPicture): the part changed before and after, or the key moments of the move and its onion skin before and after.
const SHOW = new Set(["hue_wave", "trace_pixels", "simulate", "sculpt", "make_component", "apply_motion", "new_scene", "add_layers", "import_design", "edit_layer", "set_keyframes", "edit_path", "remove_layers", "move_layer", "set_scene", "undo", "start_over"]), MOTION = new Set(["hue_wave", "simulate", "apply_motion", "set_keyframes", "set_scene", "start_over"]);
// ---- JSON-RPC ----
const reply = (id, body, status = 200, headers = {}) => new Response(JSON.stringify({ jsonrpc: "2.0", id, ...body }), { status, headers: { "content-type": "application/json", ...headers } });
// No token: point the client at our OAuth server (functions/oauth/) so it can sign the user in.
// An agent without a browser callback is told how to connect with a device code instead.
const signIn = (request, id) => reply(id, { error: { code: -32001, message: `Unauthorized: sign in to Onionskin. MCP apps: OAuth (see the www-authenticate header). An agent that can't receive a browser redirect: POST ${new URL(request.url).origin}/oauth/device {"client_name": "<your name>"}, show the user verification_uri_complete (they click Allow), then every \`interval\` seconds POST /oauth/token with grant_type=urn:ietf:params:oauth:grant-type:device_code and the device_code until it returns access_token. Save it in your harness's secrets/env (e.g. ONIONSKIN_TOKEN; on Agent Keyboard, the site's settings env), never in a file in a repo or in the chat, and send it as Authorization: Bearer.` } }, 401,
  { "www-authenticate": `Bearer resource_metadata="${new URL(request.url).origin}/.well-known/oauth-protected-resource"` });
export async function onRequestPost({ request, env: site }) {
  const env = Object.assign(Object.create(site), { seen: {}, saved: null }); // this call's own
  ASSETS = env.ASSETS;
  let msg;
  try { msg = await request.json(); } catch { return reply(null, { error: { code: -32700, message: "Parse error" } }, 400); }
  if (msg?.id === undefined || msg.id === null) return new Response(null, { status: 202 }); // a notification
  if (!request.headers.get("authorization")) return signIn(request, msg.id);
  if (msg.method === "initialize") return reply(msg.id, { result: { protocolVersion: msg.params?.protocolVersion ?? "2025-06-18", capabilities: { tools: {} }, serverInfo: { name: "onionskin", version: "1" }, instructions: INSTRUCTIONS } });
  if (msg.method === "ping") return reply(msg.id, { result: {} });
  const uid = await userOf(request, env).catch(() => null);
  if (!uid) return signIn(request, msg.id);
  if (msg.method === "tools/list") return reply(msg.id, { result: { tools: TOOLS.map(({ run, ...t }) => t) } });
  if (msg.method !== "tools/call") return reply(msg.id, { error: { code: -32601, message: "Method not found" } });
  const tool = TOOLS.find((t) => t.name === msg.params?.name);
  if (!tool) return reply(msg.id, { error: { code: -32602, message: `Unknown tool ${msg.params?.name}` } });
  const { look, snap, ...args } = msg.params.arguments ?? {};
  try {
    const before = SHOW.has(tool.name) && tool.name !== "new_scene" ? await load(env, uid, args.scene).then((r) => r.doc, () => null) : null;
    const content = await tool.run(args, { env, uid, origin: new URL(request.url).origin });
    let structured = content.structured ?? (SHOW.has(tool.name) ? { guides: [] } : undefined); // a tool with an outputSchema always answers with it
    if (SHOW.has(tool.name) && !args.system && !content.quiet) await (env.saved ? Promise.resolve(env.saved) : load(env, uid, tool.name === "new_scene" ? undefined : args.scene)).then(async (row) => { // let the agent see what it just did
      let d = row.doc;
      const motion = MOTION.has(tool.name), times = [motion ? 0 : clamp(+args.at || 0, 0, d.duration)];
      const was = new Map((before?.layers ?? []).map((L) => [L.id, JSON.stringify(L)])), changed = d.layers.filter((L) => was.get(L.id) !== JSON.stringify(L)).map((L) => L.id), ids = changed.slice(0, 12);
      const onion = motion && ids.length ? onionSkin(d, { ids }) : null; // the motion it made, as an onion skin in numbers
      if (d.ui) { // smart guides: the layers this edit changed or added, measured
        await loadFonts(expand(d), getFont);
        let guides = guidesFor(d, ids, times[0]), snapped = [];
        if (snap && (snapped = snapMoves(d, guides)).length) {
          const by = new Map(snapped.map((m) => [m.layer, m]));
          d = { ...d, layers: d.layers.map((L) => (by.has(L.id) ? { ...L, x: r2(L.x + by.get(L.id).dx), y: r2(L.y + by.get(L.id).dy) } : L)) };
          await save(env, row, d), (guides = guidesFor(d, ids, times[0]));
        }
        structured = { guides, ...(snapped.length && { snapped }), ...(onion?.layers.length && { onion }) };
        content.push(...text(structured));
      } else (structured = { guides: [], ...(onion?.layers.length && { onion }) }), onion?.layers.length && content.push(...text({ onion }));
      if (!d.ui || look) content.push(...(await editPicture(tool.name, before, d, changed, onion, times[0])));
      content.push(...fontNote(d));
    }, () => {});
    // many agents are only shown the structured half: what the texts say (the scene's id, an upload link, a picture's caption) goes there too
    if (SHOW.has(tool.name)) {
      const said = {}, notes = [];
      for (const c of content) if (c.type === "text") { let v; try { v = JSON.parse(c.text); } catch {} v && typeof v === "object" ? Object.assign(said, v) : notes.push(c.text); }
      structured = { ...said, ...(notes.length && { about: notes.join("\n") }), ...structured };
    }
    return reply(msg.id, { result: { content, ...(structured && { structuredContent: structured }) } });
  }
  catch (e) { return reply(msg.id, { result: { content: text(e.message || "Something went wrong"), isError: true } }); }
}
const r2 = (v) => Math.round(v * 100) / 100;
// The picture an edit answers with. A motion edit: the key moments of the move it made (start, fastest, overshoot, settled), zoomed in on it, then its
// onion skin before and after. A still edit: the part it changed, before and after. The whole frame (and, for motion, even frames) when the change is
// the whole scene, or nothing moves; anything that fails to draw falls back to that too.
async function editPicture(name, before, d, changed, onion, at) {
  const img = (data, words) => [{ type: "image", data, mimeType: "image/png" }, ...text(words)];
  const ids = changed.slice(0, 12), gone = (before?.layers ?? []).filter((L) => !d.layers.some((K) => K.id === L.id)).map((L) => L.id);
  const old = before ? [...ids, ...gone].filter((id) => before.layers.some((L) => L.id === id)) : [], whole = (changed.length > 12 && !MOTION.has(name)) || name === "set_scene" || name === "start_over";
  const plain = async () => { const times = MOTION.has(name) ? evenly(d, 4) : [at]; return img(await filmstrip(d, times, MOTION.has(name) ? 320 : 640, null, whole ? [] : ids), `The scene now, at ${times.join(", ")}s${!whole && ids.length ? " (what changed is outlined and named)" : ""}.`); };
  try {
    await Promise.all([d, before].filter(Boolean).map((x) => loadFonts(expand(x), getFont)));
    const by = new Map(d.layers.map((L) => [L.id, L])), named = (list) => list.map((id) => `${(by.get(id) ?? before.layers.find((L) => L.id === id))?.name} (${id})`).join(", ");
    // a change of look (a colour, a line drawing itself, text coming in): before and after, over the time it covers
    const over = async (look) => {
      // at its keys, where a flash peaks, and halfway between where there are few
      const keys = ids.flatMap((id) => LOOKS.flatMap((p) => by.get(id).keys[p] ?? [])).map((k) => k.t).filter((t) => t > look[0] && t < look[1]), all = [look[0], ...keys.sort((a, b) => a - b), look[1]].map(r2).filter((t, i, A) => !i || t - A[i - 1] > 0.04);
      while (all.length < 4) { let k = 0; for (let i = 1; i < all.length - 1; i++) if (all[i + 1] - all[i] > all[k + 1] - all[k]) k = i; if (!(all[k + 1] - all[k] > 0.06)) break; all.splice(k + 1, 0, r2((all[k] + all[k + 1]) / 2)); }
      const ts = all.length > 4 ? [0, 1, 2, 3].map((k) => all[Math.round(((all.length - 1) * k) / 3)]) : all, crop = focusBox(d.w, d.h, [[d, ids, ts], [before, old, ts]]);
      return img(await filmstrip(d, [...ts.map((t) => ({ t, doc: before, label: "before" })), ...ts.map((t) => ({ t, label: "after" }))], 320, crop, ids), `Before and after this edit, at ${ts.join(", ")}s, the stretch it changed${crop ? `, zoomed in on ${named(ids)}` : ""}; what changed is outlined and named.`);
    };
    if (MOTION.has(name)) {
      const span = before && changedSpan(before, d, ids), look = !whole && before && !span && changedSpan(before, d, ids, looksNew);
      if (look) return await over(look); // nothing went anywhere
      const M = !whole && onion?.layers.length && (keyMoments(onion, span) || keyMoments(onion));
      if (!M) return await plain();
      // the layers to ghost: the ones changed that move then (a part's move counts for the layer it's in), not inside another of them
      const moving = (id) => M.layers.some((m) => m === id || m.startsWith(id + "/") || ((L) => { for (let p = L, n = 0; p && n < 30; p = by.get(p.parent), n++) if (p.id === id) return true; return false; })(by.get(m)));
      const top = ids.filter((id) => by.get(id)?.type !== "camera" && moving(id)), G = top.filter((id) => !top.some((o) => o !== id && ((L) => { for (let p = by.get(L.parent), n = 0; p && n < 30; p = by.get(p.parent), n++) if (p.id === o) return true; return false; })(by.get(id)))).slice(0, 6);
      const B = old.length ? onionSkin(before, { ids: old }) : null, MB = B?.layers.length ? keyMoments(B, span) : null, w = [Math.min(M.window[0], MB?.window[0] ?? Infinity), Math.max(M.window[1], MB?.window[1] ?? -Infinity)];
      const g = (doc) => G.filter((id) => doc.layers.some((L) => L.id === id)).map((id) => ({ id, t0: w[0], t1: w[1] }));
      const crop = focusBox(d.w, d.h, [[d, G, [...M.times, ...ghostTimes({ t0: w[0], t1: w[1] })]], ...(before ? [[before, G, ghostTimes({ t0: w[0], t1: w[1] })]] : [])]);
      const frames = [...M.times.map((t, i) => ({ t, label: M.labels[i] })), ...(G.length && before && g(before).length ? [{ t: w[1], doc: before, label: "onion skin before", ghosts: g(before) }] : []), ...(G.length ? [{ t: w[1], label: "onion skin now", ghosts: g(d) }] : [])];
      const n = M.times.length, extra = frames.length - n;
      return img(await filmstrip(d, frames, 320, crop, G), `1-${n}: the move this edit made, at ${M.times.map((t, i) => `${M.labels[i]} ${t}s`).join(", ")}${crop ? `, zoomed in on ${named(G)}` : ""}${G.length ? ", outlined and named" : ""}.${extra ? ` ${extra > 1 ? `${n + 1}-${n + 2}: its onion skin before and after` : `${n + 1}: its onion skin`} (ghosts at 6 even steps over ${w[0]}-${w[1]}s, faint to solid, and the path each travels).` : ""}${M.elsewhere.length ? ` It also moves at other times: ${M.elsewhere.join(", ")} (render_frames with times to see).` : ""}`);
    }
    if (!old.length || whole) return await plain();
    // text animation set on a layer: it shows while it runs, not at one moment
    const texts = ids.filter((id) => { const p = before.layers.find((L) => L.id === id); return p && JSON.stringify(p.textAnim) !== JSON.stringify(by.get(id).textAnim); }), runs = texts.length && changedSpan(before, d, texts, looksNew);
    if (runs) return await over(runs);
    const crop = focusBox(d.w, d.h, [[d, ids, [at]], [before, old, [at]]]);
    return img(await filmstrip(d, [{ t: at, doc: before, label: "before" }, { t: at, label: "after" }], 480, crop, [...ids, ...gone]), `Before and after this edit, at ${at}s${crop ? `, zoomed in on ${named([...ids, ...gone])}` : ""}; what changed is outlined and named.`);
  } catch { return await plain(); }
}
for (const t of TOOLS) if (SHOW.has(t.name) && t.inputSchema.properties) {
  Object.assign(t.inputSchema.properties, { look: { type: "boolean", description: "in a ui scene, also answer with a picture (edits there answer with smart guides, as numbers)" }, snap: { type: "boolean", description: "in a ui scene, move a layer that ends up a few px off a guide (a neighbour's edge or centre, or its parent's centre) onto it" } });
  t.outputSchema = { ...obj({ scene: { type: "string" }, onion: ONION_SCHEMA, guides: { type: "array", items: GUIDE_SCHEMA }, snapped: { type: "array", items: { type: "object", properties: { layer: { type: "string" }, dx: { type: "number" }, dy: { type: "number" }, to: { type: "object" } } } } }), additionalProperties: true };
}
export const onRequestGet = () => new Response("Method not allowed", { status: 405, headers: { allow: "POST" } });
