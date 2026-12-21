import { useState } from "react";
import { useEngine } from "./use-engine";
import { Toolbar } from "./Toolbar";
import { LayersPanel } from "./LayersPanel";
import { Stage } from "./Stage";
import { Inspector } from "./Inspector";
import { AgentPanel } from "./AgentPanel";
import { Timeline } from "./Timeline";
import { Home } from "./Home";
import { Settings } from "./Settings";
import { Catalog } from "./Catalog";
import { Market } from "./Market";

// A side panel's width, dragged at its inner edge (or nudged with the arrow keys) and remembered.
function usePanel(key, def) {
  const [w, setW] = useState(() => +localStorage.getItem(key) || def), set = (v) => { v = Math.round(Math.min(480, Math.max(180, v))); setW(v), localStorage.setItem(key, v); };
  return [w, set];
}
function Resizer({ w, set, side, label }) {
  const drag = (e) => {
    const x0 = e.clientX, w0 = w, move = (m) => set(w0 + (side === "left" ? m.clientX - x0 : x0 - m.clientX));
    e.currentTarget.setPointerCapture(e.pointerId), (e.currentTarget.onpointermove = move), (e.currentTarget.onpointerup = (u) => (u.currentTarget.onpointermove = null));
  };
  return <div role="separator" aria-orientation="vertical" aria-label={label} aria-valuenow={w} aria-valuemin={180} aria-valuemax={480} tabIndex={0} onPointerDown={drag} onDoubleClick={() => set(side === "left" ? 240 : 288)}
    onKeyDown={(e) => (e.key === "ArrowLeft" || e.key === "ArrowRight") && (e.preventDefault(), set(w + ((e.key === "ArrowRight") === (side === "left") ? 16 : -16)))}
    className={`absolute inset-y-0 z-10 w-1.5 cursor-col-resize touch-none outline-none transition-colors hover:bg-primary/30 focus-visible:bg-primary/40 max-md:hidden ${side === "left" ? "-right-[3px]" : "-left-[3px]"}`} />;
}

export default function App() {
  const s = useEngine(), [left, setLeft] = usePanel("onion:layersW", 240), [right, setRight] = usePanel("onion:inspectorW", 288);
  if (s.viewer && s.marketOpen) return <div className="h-full bg-stage"><Market s={s} /></div>; // the marketplace, browsed signed out
  if (s.viewer) // a share link opened signed out: just the animation, playing
    return (
      <div className="grid h-full grid-rows-[auto_1fr_auto]">
        <Toolbar s={s} />
        <Stage s={s} />
        <Timeline s={s} />
      </div>
    );
  if (s.home)
    return (
      <div className="grid h-full grid-rows-[auto_minmax(0,1fr)]">
        <Toolbar s={s} />
        {s.settings ? <Settings s={s} /> : <Home s={s} />}
        {s.marketOpen && <Market s={s} />}
      </div>
    );
  // phones: watch, scrub, share and export; editing happens in the chat bar, so the editing panels are desktop-only
  return (
    <div className="grid h-full grid-rows-[auto_minmax(0,1fr)_auto] max-md:flex max-md:h-auto max-md:min-h-full max-md:flex-col max-md:pb-36">
      <Toolbar s={s} />
      <main className="grid min-h-0 max-md:contents" style={{ gridTemplateColumns: `${left}px minmax(0,1fr) ${right}px` }}>
        <div className="relative flex min-h-0 flex-col max-md:hidden"><LayersPanel s={s} /><Resizer w={left} set={setLeft} side="left" label="Resize the layers panel" /></div>
        <Stage s={s} />
        <aside className="relative flex min-h-0 flex-col border-l bg-card max-md:order-3 max-md:border-0">
          <Resizer w={right} set={setRight} side="right" label="Resize the inspector" />
          <div className="contents max-md:hidden"><Inspector s={s} /></div>
          <AgentPanel s={s} />
        </aside>
      </main>
      <Timeline s={s} />
      {s.catalog && <Catalog s={s} />}
      {s.marketOpen && <Market s={s} />}
    </div>
  );
}
