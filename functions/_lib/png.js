// An SVG as PNG bytes or pixels (resvg): the agent's pictures and a share link's preview image.
import { Resvg, initWasm } from "./resvg.mjs";
import wasm from "./resvg.wasm";
import font from "./inter700.bin";

let ready;
export async function png(svg) {
  await (ready ??= initWasm(wasm).catch((e) => ((ready = null), Promise.reject(e))));
  const r = new Resvg(svg, { font: { fontBuffers: [new Uint8Array(font)], defaultFontFamily: "Inter", loadSystemFonts: false } }), img = r.render(), out = img.asPng();
  img.free?.(), r.free?.();
  return out;
}
export async function rgba(svg) { // the same renderer, for its pixels
  await (ready ??= initWasm(wasm).catch((e) => ((ready = null), Promise.reject(e))));
  const r = new Resvg(svg), img = r.render(), out = { px: img.pixels, w: img.width, h: img.height };
  img.free?.(), r.free?.();
  return out;
}
// A scene's frame placed in a larger picture, cut to its box. The no-op filter does the cutting: with a plain nested <svg> (or a clip), resvg sizes the layer
// to everything in it, drawn or not, and with content far off the frame it cuts that layer short and traps ("unreachable") on any translucent shape inside.
export const cell = (x, y, w, h, viewBox, body) => `<filter id="cell${x}-${y}" filterUnits="userSpaceOnUse" x="${x}" y="${y}" width="${w}" height="${h}" color-interpolation-filters="sRGB"><feOffset/></filter><g filter="url(#cell${x}-${y})"><svg x="${x}" y="${y}" width="${w}" height="${h}" viewBox="${viewBox}" overflow="visible">${body}</svg></g>`;
// An SVG boiled down to groups, paths, images and defs, with styles, <use>, units and shapes worked out (import_design reads this).
export async function simplify(svg) {
  await (ready ??= initWasm(wasm).catch((e) => ((ready = null), Promise.reject(e))));
  const r = new Resvg(svg), out = r.toString();
  r.free?.();
  return out;
}
