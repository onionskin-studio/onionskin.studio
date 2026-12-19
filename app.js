// Onionskin: a small animation editor (layers, keyframes, easings) whose agent critiques the motion.
import { FPS, PROPS, clamp, easeOf, EASE_LIST, layer, demo, clean, at, SUPABASE_URL, SUPABASE_KEY } from "/core.js?v=4";
import { createClient } from "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.120.1/+esm";
const $ = (s) => document.querySelector(s);
let doc = clean(JSON.parse(localStorage.getItem("onionskin:doc") || "null")) ?? demo();
let sel = null, selKey = null, T = 0, playing = false;
const cur = () => doc.layers.find((L) => L.id === sel);

// ---- drawing ----
const imgs = new Map(), textBox = new WeakMap(), dims = (L) => (L.type === "text" && textBox.get(L)) || [L.w, L.h];
const img = (src) => { let i = imgs.get(src); if (!i) { i = new Image(); i.onload = () => paint(); i.src = src; imgs.set(src, i); } return i; };
function draw(g, t, s = 1, ghost) {
  g.setTransform(s, 0, 0, s, 0, 0);
  if (!ghost) (g.fillStyle = doc.bg), g.fillRect(0, 0, doc.w, doc.h);
  for (const L of doc.layers) {
    if (L.hidden) continue;
    g.save();
    g.translate(at(L, "x", t), at(L, "y", t)), g.rotate((at(L, "rotation", t) * Math.PI) / 180);
    const sc = at(L, "scale", t);
    g.scale(sc, sc);
    g.globalAlpha = clamp(at(L, "opacity", t), 0, 1) * (ghost ?? 1);
    (g.fillStyle = at(L, "fill", t)), (g.strokeStyle = L.stroke), (g.lineWidth = L.strokeWidth), (g.lineJoin = "round");
    if (L.type === "text") {
      (g.font = `700 ${L.size}px system-ui, sans-serif`), (g.textAlign = "center"), (g.textBaseline = "middle");
      textBox.set(L, [Math.ceil(g.measureText(L.text).width) || 10, Math.round(L.size * 1.2)]); // measured, never saved
      g.fillText(L.text, 0, 0);
      if (L.strokeWidth > 0) g.strokeText(L.text, 0, 0);
    } else if (L.type === "image") {
      const i = L.src && img(L.src);
      if (i?.complete && i.naturalWidth) g.drawImage(i, -L.w / 2, -L.h / 2, L.w, L.h);
    } else {
      g.beginPath();
      L.type === "ellipse" ? g.ellipse(0, 0, L.w / 2, L.h / 2, 0, 0, 2 * Math.PI) : g.rect(-L.w / 2, -L.h / 2, L.w, L.h);
      g.fill();
      if (L.strokeWidth > 0) g.stroke();
    }
    g.restore();
  }
}
const cv = $("#stage"), g = cv.getContext("2d"), DPR = Math.min(2, devicePixelRatio || 1);
(cv.width = 640 * DPR), (cv.height = 400 * DPR);
const wrapT = (t) => (doc.loop ? ((t % doc.duration) + doc.duration) % doc.duration : clamp(t, 0, doc.duration));
function handles(L) {
  const x = at(L, "x", T), y = at(L, "y", T), a = (at(L, "rotation", T) * Math.PI) / 180, sc = at(L, "scale", T), [w, h] = dims(L), hw = (w * sc) / 2, hh = (h * sc) / 2;
  const p = (u, v) => [x + u * Math.cos(a) - v * Math.sin(a), y + u * Math.sin(a) + v * Math.cos(a)];
  return { x, y, a, hw, hh, scale: p(hw, hh), rotate: p(0, -hh - 28) };
}
function paint() {
  draw(g, T, DPR);
  if ($("#onion").checked && !playing) for (const d of [-1 / 6, 1 / 6]) draw(g, wrapT(T + d), DPR, 0.18);
  const L = cur();
  if (!L || playing || L.hidden) return;
  const h = handles(L);
  g.save(), g.translate(h.x, h.y), g.rotate(h.a);
  (g.strokeStyle = "#7b4bd6"), (g.lineWidth = 1.5), g.setLineDash([5, 4]), g.strokeRect(-h.hw, -h.hh, h.hw * 2, h.hh * 2), g.setLineDash([]);
  g.beginPath(), g.moveTo(0, -h.hh), g.lineTo(0, -h.hh - 28), g.stroke();
  g.fillStyle = "#fff";
  for (const [u, v] of [[h.hw, h.hh], [0, -h.hh - 28]]) g.beginPath(), g.arc(u, v, 6, 0, 2 * Math.PI), g.fill(), g.stroke();
  g.restore();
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
function select(id) { if (sel !== id) (sel = id), (selKey = null), rebuild(); }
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
function hit(px, py) {
  for (const L of [...doc.layers].reverse()) {
    if (L.hidden) continue;
    const dx = px - at(L, "x", T), dy = py - at(L, "y", T), a = (-at(L, "rotation", T) * Math.PI) / 180, sc = at(L, "scale", T) || 1e-6;
    const u = (dx * Math.cos(a) - dy * Math.sin(a)) / sc, v = (dx * Math.sin(a) + dy * Math.cos(a)) / sc;
    const [w, h] = dims(L);
    if (L.type === "ellipse" ? (u / (w / 2)) ** 2 + (v / (h / 2)) ** 2 <= 1 : Math.abs(u) <= Math.max(w / 2, 4) && Math.abs(v) <= Math.max(h / 2, 4)) return L;
  }
}
let drag = null;
cv.onpointerdown = (e) => {
  const [px, py] = pt(e), tol = (14 * doc.w) / cv.getBoundingClientRect().width;
  pause(), (drag = null);
  const S = cur();
  if (S && !S.hidden) { const h = handles(S); for (const k of ["rotate", "scale"]) if (Math.hypot(px - h[k][0], py - h[k][1]) < tol) drag = { k, L: S }; }
  if (!drag) { const L = hit(px, py); select(L?.id ?? null); if (L) drag = { k: "move", L }; }
  if (!drag) return;
  const L = drag.L, X = at(L, "x", T), Y = at(L, "y", T);
  Object.assign(drag, { px, py, X, Y, S: at(L, "scale", T), R: at(L, "rotation", T), d0: Math.hypot(px - X, py - Y) || 1, a0: Math.atan2(py - Y, px - X), moved: false });
  cv.setPointerCapture(e.pointerId);
};
cv.onpointermove = (e) => {
  if (!drag) return;
  const [px, py] = pt(e), d = drag, L = d.L;
  if (!d.moved) snap(), (d.moved = true);
  if (d.k === "move") put(L, "x", Math.round(d.X + px - d.px)), put(L, "y", Math.round(d.Y + py - d.py));
  if (d.k === "scale") put(L, "scale", +((d.S * Math.hypot(px - d.X, py - d.Y)) / d.d0).toFixed(3));
  if (d.k === "rotate") { const r = d.R + ((Math.atan2(py - d.Y, px - d.X) - d.a0) * 180) / Math.PI; put(L, "rotation", e.shiftKey ? Math.round(r / 15) * 15 : Math.round(r)); }
  changed();
};
cv.onpointerup = cv.onpointercancel = () => (drag = null);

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
const FIELDS = [["name", "Name", "text"], ["text", "Text", "text", "text"], ["size", "Font size", "number", "text"], ["x", "X", "number"], ["y", "Y", "number"],
  ["w", "Width", "number", "box"], ["h", "Height", "number", "box"], ["rotation", "Rotation °", "number"], ["scale", "Scale", "number"], ["opacity", "Opacity", "number"],
  ["fill", "Fill", "color", "nonimage"], ["stroke", "Stroke", "color", "nonimage"], ["strokeWidth", "Stroke width", "number", "nonimage"]];
let rows = [];
function buildInspector() {
  const f = $("#inspector"), L = cur();
  rows = [];
  if (!L) return void (f.innerHTML = '<p class="hint">Select a layer to edit it. ◆ adds a keyframe at the playhead.</p>');
  f.replaceChildren(...FIELDS.filter(([, , , only]) => !only || (only === "text" ? L.type === "text" : only === "box" ? L.type !== "text" : L.type !== "image")).map(([p, label, type]) => {
    const row = document.createElement("label"), span = document.createElement("span"), input = document.createElement("input");
    (span.textContent = label), (input.type = type);
    if (type === "number") input.step = p === "opacity" || p === "scale" ? 0.05 : 1;
    if (p === "opacity") (input.min = 0), (input.max = 1);
    input.oninput = () => {
      let v = input.value;
      if (type === "number") { v = +v; if (!Number.isFinite(v) || input.value === "") return; }
      if (p === "opacity") v = clamp(v, 0, 1);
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
  if (mod && k === "z") e.preventDefault(), e.shiftKey ? swap(future, past) : swap(past, future);
  else if (mod && k === "y") e.preventDefault(), swap(future, past);
  else if (e.key === " " && !el.closest?.("button")) e.preventDefault(), play();
  else if (e.key === "Delete" || e.key === "Backspace") selKey ? delKey() : cur() && remove(cur());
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
