import { useEffect, useRef } from "react";
import * as E from "@/engine";

const HINT = {
  pen: "Click for a corner, drag for a curve. Click the first point to close; Enter or double-click finishes a line.",
  edit: "Drag points and handles. Alt-drag a handle for a corner, or a point to pull out handles. Double-click the outline to add a point; Delete removes one. Esc when done.",
};

export function Stage({ s }) {
  const ref = useRef(null);
  useEffect(() => E.attach(ref.current), []);
  const hint = s.pen ? HINT.pen : s.editing ? HINT.edit : null;
  return (
    <section aria-label="Canvas" className="relative flex min-h-0 items-center justify-center overflow-hidden bg-stage p-6 [background-image:radial-gradient(var(--border)_1px,transparent_1px)] [background-size:16px_16px] max-md:order-1 max-md:p-3">
      <canvas ref={ref} width="640" height="400" aria-label="Animation canvas. Drag a layer to move it; the corner handle scales and the top handle rotates. Double-click a path to edit its points."
        style={{ aspectRatio: `${s.doc.w} / ${s.doc.h}` }} className="max-h-full max-md:max-h-[70vh] max-w-full touch-none max-md:pointer-events-none rounded-sm bg-white shadow-[0_1px_2px_rgb(0_0_0/0.06),0_8px_32px_rgb(0_0_0/0.08)]" />
      {hint && <p role="status" className="absolute inset-x-0 bottom-3 mx-auto w-fit max-w-[90%] rounded-full border bg-card/95 px-3 py-1.5 text-center text-xs text-muted-foreground shadow-sm backdrop-blur">{hint}</p>}
    </section>
  );
}
