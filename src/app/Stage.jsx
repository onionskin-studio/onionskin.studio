import { LayerMenu } from "./LayerMenu";
import { useEffect, useMemo, useRef, useState } from "react";
import { Maximize, Minus, Plus } from "lucide-react";
import * as E from "@/engine";

const HINT = {
  pen: "Click for a corner, drag for a curve. Click the first point to close; Enter or double-click finishes a line.",
  edit: "Drag points and handles. Alt-drag a handle for a corner, or a point to pull out handles. Double-click the outline to add a point; Delete removes one. Esc when done.",
};
const SHADOW = "shadow-[0_1px_2px_rgb(0_0_0/0.06),0_8px_32px_rgb(0_0_0/0.08)]";

// A frame's name above it, the same size at any zoom; drag it to move the frame, click to edit that frame.
function Label({ r, s, active, drag, setDrag }) {
  const down = (e) => {
    e.stopPropagation(), e.currentTarget.setPointerCapture(e.pointerId);
    const x0 = e.clientX, y0 = e.clientY;
    e.currentTarget.onpointermove = (m) => setDrag({ id: r.id, dx: (m.clientX - x0) / s.zoom, dy: (m.clientY - y0) / s.zoom });
    e.currentTarget.onpointerup = (u) => {
      u.currentTarget.onpointermove = u.currentTarget.onpointerup = null, setDrag(null);
      const dx = (u.clientX - x0) / s.zoom, dy = (u.clientY - y0) / s.zoom;
      Math.hypot(dx, dy) * s.zoom > 3 ? E.placeFrame(r.id, r.bx + dx, r.by + dy) : !active && E.openScene(r.id);
    };
  };
  const at = drag?.id === r.id ? drag : { dx: 0, dy: 0 };
  return <button type="button" onPointerDown={down} onDoubleClick={() => E.renameScene(r)} title="Drag to move, double-click to rename"
    style={{ left: r.bx + at.dx, top: r.by + at.dy, transform: `scale(${1 / s.zoom}) translateY(-100%)`, transformOrigin: "0 0" }}
    className={`absolute cursor-grab whitespace-nowrap pb-1 text-xs touch-none ${active ? "font-medium text-primary" : "text-muted-foreground hover:text-foreground"}`}>{r.name}</button>;
}
function Other({ r, d, t, drag }) { // another frame on the page, drawn at the playhead's time
  const src = useMemo(() => E.frameSvg_(d, t), [d, t]), at = drag?.id === r.id ? drag : { dx: 0, dy: 0 };
  return <img src={src} alt={`${r.name} (click to edit)`} onClick={() => E.openScene(r.id)} draggable={false}
    style={{ left: r.bx + at.dx, top: r.by + at.dy, width: d.w, height: d.h }} className={`absolute max-w-none cursor-pointer rounded-sm bg-white ${SHADOW} hover:outline hover:outline-2 hover:outline-primary/40`} />;
}

export function Stage({ s }) {
  const ref = useRef(null), boardRef = useRef(null), [drag, setDrag] = useState(null), [still, setStill] = useState(s.T);
  const page = E.pageOf(s.sceneId), frames = E.framesOf(page), me = frames.find((r) => r.id === s.sceneId) ?? { bx: 0, by: 0, name: "" };
  useEffect(() => (E.attachBoard(boardRef.current), E.attach(ref.current)), []);
  useEffect(() => { requestAnimationFrame(() => E.fit()); }, [page?.id, s.home]); // a page opens fitted to the frame being edited
  useEffect(() => { if (!s.playing) setStill(s.T); }, [s.T, s.playing]); // the other frames follow the playhead when it stops
  useEffect(() => { // pinch (or Ctrl/⌘ + scroll) zooms about the pointer; scrolling pans
    const el = boardRef.current, wheel = (e) => {
      e.preventDefault();
      if (e.ctrlKey || e.metaKey) E.setZoom(E.view().zoom * Math.exp(-Math.max(-25, Math.min(25, e.deltaY * (e.deltaMode ? 20 : 1))) * 0.01), [e.clientX, e.clientY]); // a pinch sends small steps, a wheel notch at most ×1.28
      else E.panBy(e.shiftKey && !e.deltaX ? e.deltaY : e.deltaX, e.shiftKey && !e.deltaX ? 0 : e.deltaY);
    };
    el.addEventListener("wheel", wheel, { passive: false });
    return () => el.removeEventListener("wheel", wheel);
  }, []);
  const hint = s.pen ? HINT.pen : s.editing ? HINT.edit : null, at = drag?.id === s.sceneId ? drag : { dx: 0, dy: 0 };
  return (
    <section ref={boardRef} aria-label="Canvas: the page's frames" className="relative min-h-0 overflow-hidden bg-stage [background-image:radial-gradient(var(--border)_1px,transparent_1px)] [background-size:16px_16px] max-md:order-1 max-md:h-[62vh]">
      <div className="absolute left-0 top-0 origin-top-left" style={{ transform: `translate(${s.pan[0]}px, ${s.pan[1]}px) scale(${s.zoom})` }}>
        {frames.filter((r) => r.id !== s.sceneId && s.board[r.id]).map((r) => <Other key={r.id} r={r} d={s.board[r.id]} t={Math.min(still, s.board[r.id].duration)} drag={drag} />)}
        <LayerMenu s={s}><canvas ref={ref} width="640" height="400" aria-label="Animation canvas. Drag a layer to move it; the corner handle scales and the top handle rotates. Double-click a path to edit its points."
          style={{ left: me.bx + at.dx, top: me.by + at.dy, width: s.doc.w, height: s.doc.h }} className={`absolute max-w-none touch-none max-md:pointer-events-none rounded-sm bg-white ${SHADOW} ${frames.length > 1 ? "outline outline-2 outline-primary/60" : ""}`} /></LayerMenu>
        {frames.length > 1 && frames.map((r) => <Label key={r.id} r={r} s={s} active={r.id === s.sceneId} drag={drag} setDrag={setDrag} />)}
      </div>
      <div className="absolute bottom-3 right-3 flex items-center rounded-md border bg-card/95 text-xs shadow-sm backdrop-blur max-md:hidden">{/* − / the zoom (click: fit this frame) / + / all frames */}
        <button type="button" aria-label="Zoom out" title="Zoom out (⌘−)" className="grid size-7 place-items-center rounded-l-md hover:bg-muted" onClick={() => E.setZoom(s.zoom / 1.25)}><Minus className="size-3.5" /></button>
        <button type="button" aria-label="Fit this frame" title="Fit this frame (⌘0)" className="h-7 min-w-12 px-1 tabular-nums hover:bg-muted" onClick={E.fit}>{Math.round(s.zoom * 100)}%</button>
        <button type="button" aria-label="Zoom in" title="Zoom in (⌘+)" className="grid size-7 place-items-center hover:bg-muted" onClick={() => E.setZoom(s.zoom * 1.25)}><Plus className="size-3.5" /></button>
        <button type="button" aria-label="Show every frame" title="Every frame on the page (⌘1)" className="grid size-7 place-items-center rounded-r-md border-l hover:bg-muted" onClick={E.fitAll}><Maximize className="size-3.5" /></button>
      </div>
      {hint && <p role="status" className="absolute inset-x-0 bottom-3 mx-auto w-fit max-w-[90%] rounded-full border bg-card/95 px-3 py-1.5 text-center text-xs text-muted-foreground shadow-sm backdrop-blur">{hint}</p>}
    </section>
  );
}
