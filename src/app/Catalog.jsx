import { useEffect, useState } from "react";
import { Component, Pencil, Plus, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import * as E from "@/engine";

// A clock for previews: ticking (about 15 fps) while on, else still.
export function useClock(on) {
  const [t, setT] = useState(0);
  useEffect(() => {
    if (!on) return;
    let raf, last = 0;
    const t0 = performance.now(), loop = (now) => { if (now - last > 66) (last = now), setT((now - t0) / 1000); raf = requestAnimationFrame(loop); };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [on]);
  return t;
}
// One component, drawn in a little scene of its own (the same renderer as everything else), playing its motion.
export function Preview({ cid, c, t, comps, bg, className }) {
  const p = E.preview(cid, c, t, comps, bg);
  return <img src={p.src} alt="" draggable={false} className={className} />;
}

// Every component of this file and your libraries: how it looks, how it moves, where it's from, how many copies; place one or edit its main.
export function Catalog({ s }) {
  const t = useClock(true), comps = Object.entries(E.allComponents()), mine = E.fileOf(s.sceneId)?.id;
  return (
    <div role="dialog" aria-modal="true" aria-labelledby="cat-h" className="fixed inset-0 z-50 grid place-items-center bg-black/30 p-4" onClick={(e) => e.target === e.currentTarget && E.openCatalog(false)}>
      <div className="flex max-h-[85vh] w-full max-w-5xl flex-col rounded-xl border bg-card shadow-xl">
        <div className="flex items-center gap-2 border-b px-5 py-3">
          <Component className="size-4 text-primary" aria-hidden /><h2 id="cat-h" className="mr-auto text-sm font-medium">Components <span className="font-normal text-muted-foreground">· {comps.length}, playing</span></h2>
          <Button variant="ghost" size="icon-sm" aria-label="Close" onClick={() => E.openCatalog(false)}><X /></Button>
        </div>
        {!comps.length ? <p className="p-8 text-center text-sm text-muted-foreground">No components yet. Select layers and press ⌥⌘K, or publish a file as a library.</p> :
        <ul className="grid grid-cols-[repeat(auto-fill,minmax(15rem,1fr))] gap-4 overflow-y-auto p-5">
          {comps.map(([cid, c]) => {
            const lib = c.lib && s.libs.find((l) => l.id === c.lib), inFile = !!s.doc.components?.[cid] || !c.lib, n = E.copiesOf(cid);
            return (
              <li key={cid} className="flex flex-col overflow-hidden rounded-lg border">
                <div className="grid h-40 place-items-center bg-white p-3 [background-image:radial-gradient(var(--border)_1px,transparent_1px)] [background-size:12px_12px]"><Preview cid={cid} c={c} t={t} className="max-h-full max-w-full object-contain" /></div>
                <div className="border-t px-3 py-2">
                  <p className="truncate text-sm font-medium">{c.name}</p>
                  <p className="truncate text-xs text-muted-foreground">{lib ? `From ${lib.name}` : c.lib ? "From a library" : "This file"} · {n} cop{n === 1 ? "y" : "ies"} on this page · {c.layers.length} parts</p>
                  <div className="mt-2 flex gap-1.5">
                    <Button size="sm" className="h-7 flex-1 text-xs" onClick={() => (inFile && s.doc.components?.[cid] ? E.placeComponent(cid) : E.placeFromLibrary(c.lib, cid), E.openCatalog(false))}><Plus /> Place</Button>
                    {(!c.lib || c.lib === mine) && <Button variant="outline" size="sm" className="h-7 flex-1 text-xs" onClick={() => E.editMain(cid)}><Pencil /> Edit main</Button>}
                  </div>
                </div>
              </li>
            );
          })}
        </ul>}
      </div>
    </div>
  );
}
