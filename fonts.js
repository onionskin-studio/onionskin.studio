// Text as outlines: the editor, the agent's pictures and every export draw the same glyph shapes from the same font files, laid out by this code,
// so wrapping, spacing and size match everywhere. Shared by the editor (engine.js) and the server (functions/mcp.js), like core.js.
// Fonts are TrueType (.ttf, or .otf with TrueType outlines): the built-in families are OFL files in public/fonts; a user's own (licensed) fonts are in Storage.

// The selectable families: their files, and the CSS stack the CSS export names.
export const FAMILIES = {
  Inter: { stack: "Inter, system-ui, sans-serif", file: "inter" },
  "Space Grotesk": { stack: '"Space Grotesk", system-ui, sans-serif', file: "space-grotesk" },
  Nunito: { stack: "Nunito, ui-rounded, system-ui, sans-serif", file: "nunito" },
  Lora: { stack: "Lora, Georgia, serif", file: "lora" },
  "Playfair Display": { stack: '"Playfair Display", Georgia, serif', file: "playfair-display" },
  "JetBrains Mono": { stack: '"JetBrains Mono", ui-monospace, monospace', file: "jetbrains-mono" },
  "Instrument Serif": { stack: '"Instrument Serif", Georgia, serif', file: "instrument-serif", weights: [400] },
  "Instrument Sans": { stack: '"Instrument Sans", system-ui, sans-serif', file: "instrument-sans" },
  "Bricolage Grotesque": { stack: '"Bricolage Grotesque", system-ui, sans-serif', file: "bricolage-grotesque" },
  Syne: { stack: "Syne, system-ui, sans-serif", file: "syne" },
  Fraunces: { stack: "Fraunces, Georgia, serif", file: "fraunces" },
  Geist: { stack: "Geist, system-ui, sans-serif", file: "geist" },
  "Inter Tight": { stack: '"Inter Tight", Inter, system-ui, sans-serif', file: "inter-tight" },
  Manrope: { stack: "Manrope, system-ui, sans-serif", file: "manrope" },
  "Plus Jakarta Sans": { stack: '"Plus Jakarta Sans", system-ui, sans-serif', file: "plus-jakarta-sans" },
  "Schibsted Grotesk": { stack: '"Schibsted Grotesk", system-ui, sans-serif', file: "schibsted-grotesk" },
  "Hanken Grotesk": { stack: '"Hanken Grotesk", system-ui, sans-serif', file: "hanken-grotesk" },
  Onest: { stack: "Onest, system-ui, sans-serif", file: "onest" },
};
export const weightsOf = (family) => FAMILIES[family]?.weights ?? WEIGHTS;
export const WEIGHTS = [400, 500, 600, 700], ALIGNS = ["left", "center", "right"];
const FALLBACK = "Inter";

// ---- reading a TrueType font: metrics, the character map, advances and outlines ----
export function parseFont(buf) {
  const v = new DataView(buf), u16 = (o) => v.getUint16(o), i16 = (o) => v.getInt16(o), u32 = (o) => v.getUint32(o), T = {};
  const tag = u32(0);
  if (tag !== 0x00010000 && tag !== 0x74727565) throw new Error(tag === 0x4f54544f ? "This font has PostScript (CFF) outlines; use a TrueType .ttf" : tag === 0x774f4646 || tag === 0x774f4632 ? "Upload the .ttf or .otf, not a web font (.woff/.woff2)" : "Not a TrueType font file");
  for (let i = 0, n = u16(4); i < n; i++) { const r = 12 + i * 16; T[String.fromCharCode(v.getUint8(r), v.getUint8(r + 1), v.getUint8(r + 2), v.getUint8(r + 3))] = u32(r + 8); }
  for (const t of ["head", "hhea", "hmtx", "maxp", "cmap", "loca", "glyf"]) if (T[t] === undefined) throw new Error(`Not a usable TrueType font (no ${t} table)`);
  const upm = u16(T.head + 18), longLoca = i16(T.head + 50) === 1, nH = u16(T.hhea + 34), nG = u16(T.maxp + 4);
  const asc = i16(T.hhea + 4), desc = i16(T.hhea + 6);
  // the character map: format 12 (all of Unicode) if there is one, else format 4
  let cmap = null;
  const subs = Array.from({ length: u16(T.cmap + 2) }, (_, i) => { const r = T.cmap + 4 + i * 8; return { p: u16(r), e: u16(r + 2), o: T.cmap + u32(r + 4) }; });
  const s12 = subs.find((s) => u16(s.o) === 12 && (s.p === 3 || s.p === 0)), s4 = subs.find((s) => u16(s.o) === 4 && (s.p === 3 || s.p === 0));
  if (s12) { const n = u32(s12.o + 12); cmap = (c) => { for (let i = 0; i < n; i++) { const g = s12.o + 16 + i * 12, a = u32(g), b = u32(g + 4); if (c >= a && c <= b) return u32(g + 8) + c - a; } return 0; }; }
  else if (s4) {
    const o = s4.o, seg = u16(o + 6) / 2, ends = o + 14, starts = ends + seg * 2 + 2, deltas = starts + seg * 2, ranges = deltas + seg * 2;
    cmap = (c) => {
      if (c > 0xffff) return 0;
      for (let i = 0; i < seg; i++) {
        if (u16(ends + i * 2) < c) continue;
        const st = u16(starts + i * 2); if (st > c) return 0;
        const d = i16(deltas + i * 2), ro = u16(ranges + i * 2);
        if (!ro) return (c + d) & 0xffff;
        const g = u16(ranges + i * 2 + ro + 2 * (c - st));
        return g ? (g + d) & 0xffff : 0;
      }
      return 0;
    };
  } else throw new Error("This font has no Unicode character map");
  const adv = (g) => u16(T.hmtx + 4 * Math.min(g, nH - 1)), loca = (g) => (longLoca ? u32(T.loca + g * 4) : u16(T.loca + g * 2) * 2);
  const contours = (g, depth = 0) => { // [[{x, y, on}]] in font units, y up
    if (g >= nG || depth > 8) return [];
    const at = T.glyf + loca(g);
    if (loca(g + 1) === loca(g)) return [];
    const nc = i16(at);
    if (nc >= 0) {
      const endPts = Array.from({ length: nc }, (_, i) => u16(at + 10 + i * 2)), n = nc ? endPts[nc - 1] + 1 : 0;
      let p = at + 10 + nc * 2; p += 2 + u16(p);
      const flags = [];
      while (flags.length < n) { const f = v.getUint8(p++); flags.push(f); if (f & 8) for (let r = v.getUint8(p++); r > 0; r--) flags.push(f); }
      const coord = (short, same) => { let c = 0; return flags.map((f) => { if (f & short) { const d = v.getUint8(p++); c += f & same ? d : -d; } else if (!(f & same)) { c += i16(p); p += 2; } return c; }); };
      const xs = coord(2, 16), ys = coord(4, 32), out = [];
      let s = 0;
      for (const e of endPts) { out.push(flags.slice(s, e + 1).map((f, k) => ({ x: xs[s + k], y: ys[s + k], on: !!(f & 1) }))); s = e + 1; }
      return out;
    }
    const out = []; // a composite: other glyphs, moved (and maybe scaled) into place, like an accent over a letter
    let p = at + 10, more = true;
    while (more) {
      const f = u16(p), gi = u16(p + 2); p += 4;
      let dx, dy;
      if (f & 1) (dx = i16(p)), (dy = i16(p + 2)), (p += 4); else (dx = v.getInt8(p)), (dy = v.getInt8(p + 1)), (p += 2);
      let a = 1, b = 0, c = 0, d = 1;
      const f2 = (o) => i16(o) / 16384;
      if (f & 8) (a = d = f2(p)), (p += 2); else if (f & 0x40) (a = f2(p)), (d = f2(p + 2)), (p += 4); else if (f & 0x80) (a = f2(p)), (b = f2(p + 2)), (c = f2(p + 4)), (d = f2(p + 6)), (p += 8);
      if (!(f & 2)) (dx = 0), (dy = 0); // point-matched placement: rare, left in place
      for (const ct of contours(gi, depth + 1)) out.push(ct.map((q) => ({ x: a * q.x + c * q.y + dx, y: b * q.x + d * q.y + dy, on: q.on })));
      more = !!(f & 0x20);
    }
    return out;
  };
  return { upm, asc, desc, glyph: cmap, adv, contours };
}

// One glyph's outline as path data: x, y the pen (baseline), s the scale (px per font unit). Off-curve points between two others imply an on-curve midpoint.
const n2 = (x) => +x.toFixed(2);
function glyphPath(F, g, x, y, s) {
  let d = "";
  for (const ct of F.contours(g)) {
    if (!ct.length) continue;
    const P = (q) => `${n2(x + q.x * s)} ${n2(y - q.y * s)}`, mid = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, on: true });
    let k = ct.findIndex((q) => q.on);
    const start = k >= 0 ? ct[k] : mid(ct[0], ct[1]), pts = k >= 0 ? [...ct.slice(k + 1), ...ct.slice(0, k)] : ct.slice(1).concat(ct[0]);
    d += `M${P(start)}`;
    let ctrl = null;
    for (const q of [...pts, start]) {
      if (q.on) { d += ctrl ? `Q${P(ctrl)} ${P(q)}` : `L${P(q)}`; ctrl = null; }
      else { if (ctrl) d += `Q${P(ctrl)} ${P(mid(ctrl, q))}`; ctrl = q; }
    }
    d += "Z";
  }
  return d;
}

// ---- loading: the same files in the editor and on the server ----
const loaded = new Map(); // url → parsed font, or an Error (a failed load is reported, not retried every frame)
const pending = new Map();
const near = (ws, w) => ws.reduce((a, b) => (Math.abs(b - w) < Math.abs(a - w) || (Math.abs(b - w) === Math.abs(a - w) && b > a) ? b : a));
// Which file draws family at weight: a user's own font, else a built-in family; the nearest weight it has. why: set when it isn't what was asked for.
export function resolve(doc, family, weight) {
  const own = (doc.fonts ?? []).filter((f) => f.family === family);
  if (own.length) { const w = near(own.map((f) => f.weight), weight); return { url: own.find((f) => f.weight === w).url, family, weight: w }; }
  const F = FAMILIES[family], fam = F ? family : FALLBACK, w = near(weightsOf(fam), weight);
  return { url: `/fonts/${FAMILIES[fam].file}-${w}.ttf`, family: fam, weight: w };
}
const want = (doc) => { const u = new Set(); for (const L of doc.layers) if (L.type === "text") { const r = resolve(doc, L.font ?? FALLBACK, L.weight ?? 700); u.add(r.url), u.add(resolve(doc, FALLBACK, r.weight).url); } return u; };
export const fontsReady = (doc) => [...want(doc)].every((u) => loaded.has(u));
// Load the fonts the scene's text needs. get(url) → ArrayBuffer (fetch in the editor; the site's own assets on the server).
export async function loadFonts(doc, get) {
  await Promise.all([...want(doc)].filter((u) => !loaded.has(u)).map((u) => {
    if (!pending.has(u)) pending.set(u, get(u).then(parseFont).then((f) => loaded.set(u, f), (e) => loaded.set(u, e instanceof Error ? e : new Error(String(e)))).finally(() => pending.delete(u)));
    return pending.get(u);
  }));
}
const fontAt = (u) => { const f = loaded.get(u); return f && !(f instanceof Error) ? f : null; };

// ---- layout: lines wrapped to the layer's width (wrap) or its own text's width, aligned, spaced; then outlines ----
const cache = new Map();
export function layoutText(doc, L) {
  const fam = L.font ?? FALLBACK, wt = L.weight ?? 700, r = resolve(doc, fam, wt), fb = resolve(doc, FALLBACK, r.weight);
  let F = fontAt(r.url), why = r.family !== fam ? `"${fam}" isn't available` : r.weight !== wt ? `${fam} has no weight ${wt}` : "";
  if (!F) { const e = loaded.get(r.url); if (e) why = `${r.family} ${r.weight} didn't load (${e.message})`; F = fontAt(fb.url); }
  const G = fontAt(fb.url), size = L.size ?? 36, lh = (L.lineHeight ?? 1.2) * size, ls = L.letterSpacing ?? 0, align = ALIGNS.includes(L.align) ? L.align : "center", wrapW = L.wrap && L.w > 0 ? L.w : Infinity;
  const key = [r.url, fontAt(r.url) ? 1 : F ? 2 : 0, G ? 1 : 0, L.text, size, lh, ls, align, wrapW].join("\u0001");
  let out = cache.get(key);
  if (out) return { ...out, why: out.why || why };
  if (!F) return { d: "", glyphs: [], w: 0, h: 0, lines: [], missing: [], why: why || "loading", loading: !loaded.has(r.url) || !loaded.has(fb.url) };
  const s = size / F.upm, missing = new Set();
  const glyph = (ch) => { // the font's glyph, else the fallback's, else the font's empty box (reported)
    const c = ch.codePointAt(0), g = F.glyph(c);
    if (g || c < 32) return { f: F, g };
    const h = G && G !== F && G.glyph(c);
    if (h) return { f: G, g: h };
    missing.add(ch);
    return { f: F, g: 0 };
  };
  const width = (str) => { const cs = [...str]; return cs.reduce((a, ch) => { const { f, g } = glyph(ch); return a + f.adv(g) * (size / f.upm); }, 0) + ls * Math.max(0, cs.length - 1); };
  const lines = [];
  for (const para of String(L.text ?? "").split("\n")) { // greedy wrap at spaces; a word longer than the line breaks between letters
    let line = "";
    for (const word of para.split(/(?<= )/)) {
      if (width(line + word.trimEnd()) <= wrapW || !line) line += word;
      else lines.push(line.trimEnd()), (line = word);
      while (width(line.trimEnd()) > wrapW && [...line.trimEnd()].length > 1) {
        const cs = [...line]; let k = cs.length - 1;
        while (k > 1 && width(cs.slice(0, k).join("")) > wrapW) k--;
        lines.push(cs.slice(0, k).join("")), (line = cs.slice(k).join(""));
      }
    }
    lines.push(line.trimEnd());
  }
  const ws = lines.map(width), W = wrapW < Infinity ? wrapW : Math.max(0, ...ws), H = lines.length * lh, top = (lh - (F.asc - F.desc) * s) / 2 + F.asc * s;
  let d = "", word = 0;
  const glyphs = []; // each visible letter: its outline, line, word and span (text animation moves them by letter, word or line)
  lines.forEach((ln, i) => {
    let x = align === "left" ? -W / 2 : align === "right" ? W / 2 - ws[i] : -ws[i] / 2;
    const y = -H / 2 + i * lh + top;
    for (const ch of ln) {
      const { f, g } = glyph(ch), k = size / f.upm, gd = glyphPath(f, g, x, y, k), a = f.adv(g) * k;
      d += gd;
      if (/\s/.test(ch)) word++;
      else if (gd) glyphs.push({ d: gd, line: i, word, x0: x, x1: x + a, y0: -H / 2 + i * lh, y1: -H / 2 + (i + 1) * lh });
      x += a + ls;
    }
    word++;
  });
  out = { d, glyphs, w: W, h: H, lines, missing: [...missing], why, used: F === fontAt(r.url) ? `${r.family} ${r.weight}` : `${FALLBACK} ${fb.weight}` };
  if (cache.size > 300) cache.clear();
  cache.set(key, out);
  return out;
}
// What didn't render as asked, layer by layer: a fallback font or weight, or characters no font here has.
export function fontIssues(doc) {
  return doc.layers.filter((L) => L.type === "text").flatMap((t) => {
    const T = layoutText(doc, t), out = [];
    if (T.why && !T.loading) out.push(`${t.name}: ${T.why}, drawn in ${T.used ?? FALLBACK} instead`);
    if (T.missing.length) out.push(`${t.name}: no glyph for ${T.missing.map((c) => JSON.stringify(c)).join(" ")} in any font here`);
    return out;
  });
}
