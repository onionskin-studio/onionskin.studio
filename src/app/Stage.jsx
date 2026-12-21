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
// The frame snaps (within 8 screen px) to the others' edges and to the 120 px gap new frames are placed with, so a board stays in tidy rows;
// while dragging, guides show what it snapped to: a line along the shared edge, or the gap with its size.
const GAP = 120;
function Guides({ g, zoom }) {
  const t = 1 / zoom;
  return g.map((l, i) => <div key={i} className="pointer-events-none absolute bg-rose-500" style={{ left: Math.min(l[0], l[2]), top: Math.min(l[1], l[3]), width: Math.abs(l[2] - l[0]) || t, height: Math.abs(l[3] - l[1]) || t }}>
    {l[4] && <span className="absolute left-1/2 top-1/2 rounded bg-rose-500 px-1 text-[10px] text-white" style={{ transform: `translate(-50%, -50%) scale(${t})` }}>{l[4]}</span>}</div>);
}
function Label({ r, s, frames, active, drag, setDrag }) {
  const size = (q) => (q.id === s.sceneId ? [s.doc.w, s.viewH] : s.board[q.id] ? [s.board[q.id].w, s.board[q.id].h] : null);
  const snap = (dx, dy) => {
    const [w, h] = size(r) ?? [0, 0], tol = 8 / s.zoom, others = frames.filter((o) => o.id !== r.id && size(o));
    // per axis (0: x, 1: y): the nearest candidate within reach, as { v: where the frame goes, o: the frame it lines up with, k: 0 start, 1 end, 2 gap after, 3 gap before }
    const best = (axis, v) => { const len = axis ? h : w; let b = null;
      for (const o of others) { const p = axis ? o.by : o.bx, ol = size(o)[axis]; [p, p + ol - len, p + ol + GAP, p - GAP - len].forEach((c, k) => Math.abs(c - v) < tol && (!b || Math.abs(c - v) < Math.abs(b.v - v)) && (b = { v: c, o, k })); }
      return b; };
    const sx = best(0, r.bx + dx), sy = best(1, r.by + dy), X = sx ? sx.v : r.bx + dx, Y = sy ? sy.v : r.by + dy, me = [X, Y, w, h], g = [];
    for (const [S, axis] of [[sx, 0], [sy, 1]]) if (S) {
      const [ow, oh] = size(S.o), o = [S.o.bx, S.o.by, ow, oh], A = axis, B = 1 - axis; // A: the snapped axis, B: across it
      const lo = Math.min(o[B], me[B]), hi = Math.max(o[B] + o[B + 2], me[B] + me[B + 2]);
      const at = S.k === 0 ? o[A] : S.k === 1 ? o[A] + o[A + 2] : null, mid = (Math.max(o[B], me[B]) + Math.min(o[B] + o[B + 2], me[B] + me[B + 2])) / 2;
      const seg = at !== null ? [at, lo, at, hi] : S.k === 2 ? [o[A] + o[A + 2], mid, S.v, mid, GAP] : [S.v + me[A + 2], mid, o[A], mid, GAP];
      g.push(A ? [seg[1], seg[0], seg[3], seg[2], seg[4]] : seg);
    }
    return { dx: X - r.bx, dy: Y - r.by, g };
  };
  const down = (e) => {
    e.stopPropagation(), e.currentTarget.setPointerCapture(e.pointerId);
    const x0 = e.clientX, y0 = e.clientY;
    e.currentTarget.onpointermove = (m) => setDrag({ id: r.id, ...snap((m.clientX - x0) / s.zoom, (m.clientY - y0) / s.zoom) });
    e.currentTarget.onpointerup = (u) => {
      u.currentTarget.onpointermove = u.currentTarget.onpointerup = null, setDrag(null);
      const raw = Math.hypot(u.clientX - x0, u.clientY - y0), { dx, dy } = snap((u.clientX - x0) / s.zoom, (u.clientY - y0) / s.zoom);
      raw > 3 ? E.placeFrame(r.id, r.bx + dx, r.by + dy) : !active && E.openScene(r.id);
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
    // touch: two fingers pinch-zoom and pan the canvas (not the whole page); one finger on the empty board pans
    const pts = new Map(), mid = () => { const [a, b = a] = [...pts.values()]; return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, Math.hypot(a[0] - b[0], a[1] - b[1])]; };
    const down = (e) => { if (e.pointerType !== "touch" || (!pts.size && e.target.closest("button, canvas:not(.pointer-events-none)"))) return; pts.set(e.pointerId, [e.clientX, e.clientY]); };
    const move = (e) => {
      if (!pts.has(e.pointerId)) return;
      const [x0, y0, d0] = mid(); pts.set(e.pointerId, [e.clientX, e.clientY]); const [x, y, d] = mid();
      if (pts.size > 1 && d0) E.setZoom(E.view().zoom * (d / d0), [x, y]);
      E.panBy(x0 - x, y0 - y);
    };
    const up = (e) => pts.delete(e.pointerId), stop = (e) => e.preventDefault();
    el.addEventListener("wheel", wheel, { passive: false });
    el.addEventListener("pointerdown", down, true), el.addEventListener("pointermove", move), el.addEventListener("pointerup", up), el.addEventListener("pointercancel", up);
    el.addEventListener("gesturestart", stop); // Safari's own page pinch
    return () => { el.removeEventListener("wheel", wheel), el.removeEventListener("pointerdown", down, true), el.removeEventListener("pointermove", move), el.removeEventListener("pointerup", up), el.removeEventListener("pointercancel", up), el.removeEventListener("gesturestart", stop); };
  }, []);
  const hint = s.pen ? HINT.pen : s.editing ? HINT.edit : null, at = drag?.id === s.sceneId ? drag : { dx: 0, dy: 0 };
  return (
    <section ref={boardRef} aria-label="Canvas: the page's frames" className="relative min-h-0 touch-none overflow-hidden bg-stage [background-image:radial-gradient(var(--border)_1px,transparent_1px)] [background-size:16px_16px] max-md:order-1 max-md:h-[62vh]">
      <div className="absolute left-0 top-0 origin-top-left" style={{ transform: `translate(${s.pan[0]}px, ${s.pan[1]}px) scale(${s.zoom})` }}>
        {frames.filter((r) => r.id !== s.sceneId && s.board[r.id]).map((r) => <Other key={r.id} r={r} d={s.board[r.id]} t={Math.min(still, s.board[r.id].duration)} drag={drag} />)}
        <LayerMenu s={s}><canvas ref={ref} width="640" height="400" aria-label="Animation canvas. Drag a layer to move it; the corner handle scales and the top handle rotates. Double-click a path to edit its points."
          style={{ left: me.bx + at.dx, top: me.by + at.dy, width: s.doc.w, height: s.viewH }} className={`absolute max-w-none touch-none max-md:pointer-events-none rounded-sm bg-white ${SHADOW} ${frames.length > 1 ? "outline outline-2 outline-primary/60" : ""}`} /></LayerMenu>
        {drag?.g && <Guides g={drag.g} zoom={s.zoom} />}
        {frames.length > 1 && frames.map((r) => <Label key={r.id} r={r} s={s} frames={frames} active={r.id === s.sceneId} drag={drag} setDrag={setDrag} />)}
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
