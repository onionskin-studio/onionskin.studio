import { useEffect, useRef } from "react";
import { Minus, Plus } from "lucide-react";
import * as E from "@/engine";

const HINT = {
  pen: "Click for a corner, drag for a curve. Click the first point to close; Enter or double-click finishes a line.",
  edit: "Drag points and handles. Alt-drag a handle for a corner, or a point to pull out handles. Double-click the outline to add a point; Delete removes one. Esc when done.",
};

export function Stage({ s }) {
  const ref = useRef(null);
  useEffect(() => E.attach(ref.current), []);
  useEffect(() => { // pinch (or Ctrl/⌘ + scroll) zooms about the pointer; scrolling pans
    const el = ref.current.parentElement, wheel = (e) => {
      e.preventDefault();
      if (e.ctrlKey || e.metaKey) E.setZoom(E.view().zoom * Math.exp(-Math.max(-25, Math.min(25, e.deltaY * (e.deltaMode ? 20 : 1))) * 0.01), [e.clientX, e.clientY]); // a pinch sends small steps, a wheel notch at most ×1.28
      else E.panBy(e.shiftKey && !e.deltaX ? e.deltaY : e.deltaX, e.shiftKey && !e.deltaX ? 0 : e.deltaY);
    };
    el.addEventListener("wheel", wheel, { passive: false });
    return () => el.removeEventListener("wheel", wheel);
  }, []);
  const hint = s.pen ? HINT.pen : s.editing ? HINT.edit : null;
  return (
    <section aria-label="Canvas" className="relative flex min-h-0 items-center justify-center overflow-hidden bg-stage p-6 [background-image:radial-gradient(var(--border)_1px,transparent_1px)] [background-size:16px_16px] max-md:order-1 max-md:p-3">
      <canvas ref={ref} width="640" height="400" aria-label="Animation canvas. Drag a layer to move it; the corner handle scales and the top handle rotates. Double-click a path to edit its points."
        style={{ aspectRatio: `${s.doc.w} / ${s.doc.h}`, transform: `translate(${s.pan[0]}px, ${s.pan[1]}px) scale(${s.zoom})` }} className="max-h-full max-md:max-h-[70vh] max-w-full touch-none max-md:pointer-events-none rounded-sm bg-white shadow-[0_1px_2px_rgb(0_0_0/0.06),0_8px_32px_rgb(0_0_0/0.08)]" />
      <div className="absolute bottom-3 right-3 flex items-center rounded-md border bg-card/95 text-xs shadow-sm backdrop-blur max-md:hidden">{/* zoom: − / the zoom (click to fit) / + */}
        <button type="button" aria-label="Zoom out" title="Zoom out (⌘−)" className="grid size-7 place-items-center rounded-l-md hover:bg-muted" onClick={() => E.setZoom(s.zoom / 1.25)}><Minus className="size-3.5" /></button>
        <button type="button" aria-label="Fit the canvas" title="Fit (⌘0)" className="h-7 min-w-12 px-1 tabular-nums hover:bg-muted" onClick={E.fit}>{Math.round(s.zoom * 100)}%</button>
        <button type="button" aria-label="Zoom in" title="Zoom in (⌘+)" className="grid size-7 place-items-center rounded-r-md hover:bg-muted" onClick={() => E.setZoom(s.zoom * 1.25)}><Plus className="size-3.5" /></button>
      </div>
      {hint && <p role="status" className="absolute inset-x-0 bottom-3 mx-auto w-fit max-w-[90%] rounded-full border bg-card/95 px-3 py-1.5 text-center text-xs text-muted-foreground shadow-sm backdrop-blur">{hint}</p>}
    </section>
  );
}
