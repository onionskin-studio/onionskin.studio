// Renders a published scene's embed (/embed/<share>) off the main thread: an animated SVG takes a second or more, too heavy for the editor's UI or a Worker's CPU.
import { expand, embedSvgs } from "../core.js";
import { loadFonts } from "../fonts.js";
onmessage = async ({ data: { scene, doc, id } }) => {
  await loadFonts(expand(doc), (u) => fetch(new URL(u, location.origin)).then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(String(r.status))))));
  postMessage({ scene, ...(await embedSvgs(doc, id)) });
};
