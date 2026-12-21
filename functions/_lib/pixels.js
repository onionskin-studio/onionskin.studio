// trace_pixels: a picture (the scene's reference) as a pixel grid of shapes. Sampled at the grid's size with nearest-neighbour
// (so pixel art stays crisp), its colours merged into a small palette, each colour drawn as one path of runs (one layer per colour,
// not one per pixel), all attached to a group so it moves and scales as one.

// The picture's own size, from its header (PNG, GIF or JPEG).
export function imageSize(b) {
  if (b[0] === 0x89 && b[1] === 0x50) return [(b[16] << 24) | (b[17] << 16) | (b[18] << 8) | b[19], (b[20] << 24) | (b[21] << 16) | (b[22] << 8) | b[23]];
  if (b[0] === 0x47 && b[1] === 0x49) return [b[6] | (b[7] << 8), b[8] | (b[9] << 8)];
  if (b[0] === 0xff && b[1] === 0xd8) for (let i = 2; i + 9 < b.length; ) {
    if (b[i] !== 0xff) { i++; continue; }
    const m = b[i + 1], len = (b[i + 2] << 8) | b[i + 3];
    if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) return [(b[i + 7] << 8) | b[i + 8], (b[i + 5] << 8) | b[i + 6]];
    i += 2 + len;
  }
  return null;
}

const hex = (c) => "#" + c.map((v) => Math.round(v).toString(16).padStart(2, "0")).join("");
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

// px: RGBA bytes, cols × rows. Returns the palette and, per colour, its path data (runs of cells), centred on (0, 0), cell px each.
export function tracePixels(px, cols, rows, { cell, maxColors = 16, skip, bands = 1 } = {}) { // bands: split each colour into that many vertical strips (to stagger motion across it)
  const at = (x, y) => { const i = (y * cols + x) * 4; return [px[i], px[i + 1], px[i + 2], px[i + 3]]; };
  // the background: what all four corners share (unless told), left out like transparent pixels
  const corners = [at(0, 0), at(cols - 1, 0), at(0, rows - 1), at(cols - 1, rows - 1)];
  const bg = skip === "none" ? null : skip ? [parseInt(skip.slice(1, 3), 16), parseInt(skip.slice(3, 5), 16), parseInt(skip.slice(5, 7), 16)]
    : corners.every((c) => c[3] >= 128 && dist(c, corners[0]) < 12) ? corners[0] : null;
  const cells = [];
  for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) { const c = at(x, y); if (c[3] >= 128 && !(bg && dist(c, bg) < 24)) cells.push({ x, y, c }); }
  // a small palette: greedy clusters, widened until it fits
  let tol = 18, pal;
  for (;;) {
    pal = [];
    for (const k of cells) { const p = pal.find((p) => dist(p.c, k.c) < tol); p ? ((p.sum[0] += k.c[0]), (p.sum[1] += k.c[1]), (p.sum[2] += k.c[2]), p.n++) : pal.push({ c: k.c, sum: [...k.c.slice(0, 3)], n: 1 }); }
    if (pal.length <= maxColors || tol > 200) break;
    tol *= 1.4;
  }
  for (const p of pal) p.c = p.sum.map((v) => v / p.n);
  const grid = new Map(cells.map((k) => { let best = 0; pal.forEach((p, i) => dist(p.c, k.c) < dist(pal[best].c, k.c) && (best = i)); return [k.y * cols + k.x, best]; }));
  // runs per row, per colour, as path data (split so no path passes the editor's 8000-character limit)
  const f = (v) => Math.round(v * 100) / 100, x0 = (-cols * cell) / 2, y0 = (-rows * cell) / 2, B = Math.max(1, Math.min(Math.round(bands), cols)), band = (x) => Math.min(B - 1, Math.floor((x * B) / cols));
  const out = pal.map((p) => ({ fill: hex(p.c), n: p.n, bands: [...Array(B)].map(() => [""]) }));
  for (let y = 0; y < rows; y++) for (let x = 0; x < cols; ) {
    const i = grid.get(y * cols + x);
    if (i === undefined) { x++; continue; }
    let e = x + 1; while (e < cols && grid.get(y * cols + e) === i && band(e) === band(x)) e++; // a run stays in its band
    const seg = `M${f(x0 + x * cell)} ${f(y0 + y * cell)}h${f((e - x) * cell)}v${f(cell)}h${f(-(e - x) * cell)}z`, D = out[i].bands[band(x)];
    D[D.length - 1].length + seg.length > 7900 ? D.push(seg) : (D[D.length - 1] += seg);
    x = e;
  }
  for (const o of out) o.d = o.bands.flatMap((D, b) => D.filter(Boolean).map((d) => ({ d, band: b }))); // one path per (band, part)
  return { bg: bg && hex(bg), colors: out.filter((o) => o.n).sort((a, b) => b.n - a.n) };
}
