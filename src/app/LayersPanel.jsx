import { Component, Copy, Pencil, Plus, ChevronDown, ChevronUp, Circle, Eye, EyeOff, Image, Spline, Square, Trash2, Type, Video } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import { cn } from "@/lib/utils";
import * as E from "@/engine";

const ICON = { rect: Square, ellipse: Circle, path: Spline, text: Type, image: Image, camera: Video, instance: Component };
const depth = (doc, L) => { let n = 0; for (let p = L; p?.parent && n < 6; p = doc.layers.find((x) => x.id === p.parent)) n++; return n; };

export function LayersPanel({ s }) {
  const list = [...s.doc.layers].reverse(), pages = E.pagesOf(E.fileOf(s.sceneId));
  return (
    <aside aria-labelledby="layers-h" className="flex min-h-0 flex-1 flex-col border-r bg-card">
      {pages.length > 0 && <nav aria-labelledby="pages-h" className="shrink-0 border-b pb-1.5">{/* the file's pages: options of a wireframe, a site's screens */}
        <h2 id="pages-h" className="flex h-9 items-center justify-between pl-3 pr-1.5 text-xs font-medium text-muted-foreground">
          Pages <Button variant="ghost" size="icon-xs" aria-label="Add a page" onClick={E.addPage}><Plus /></Button>
        </h2>
        <ul className="max-h-40 overflow-y-auto px-1.5">
          {pages.map((r) => { const on = r.id === s.sceneId; return (
            <li key={r.id} className={cn("group flex h-7 items-center rounded-md pr-1 text-sm", on ? "bg-accent font-medium text-accent-foreground" : "hover:bg-muted")}>
              <button type="button" aria-current={on ? "page" : undefined} onClick={() => !on && E.openScene(r.id)} onDoubleClick={() => E.renameScene(r)} className="h-full min-w-0 flex-1 truncate rounded-md pl-2 text-left outline-none focus-visible:ring-2 focus-visible:ring-ring">{r.name}</button>
              <div className="flex opacity-0 transition-opacity group-hover:opacity-100 group-focus-within:opacity-100">
                <Button variant="ghost" size="icon-xs" aria-label={`Rename ${r.name}`} onClick={() => E.renameScene(r)}><Pencil /></Button>
                <Button variant="ghost" size="icon-xs" aria-label={`Duplicate ${r.name}`} onClick={() => E.duplicateScene(r)}><Copy /></Button>
                <Button variant="ghost" size="icon-xs" aria-label={`Delete ${r.name}`} onClick={() => E.deleteScene(r)}><Trash2 /></Button>
              </div>
            </li>); })}
        </ul>
      </nav>}
      {Object.keys(s.doc.components ?? {}).length > 0 && <nav aria-labelledby="comps-h" className="shrink-0 border-b pb-1.5">{/* the file's components: place a copy */}
        <h2 id="comps-h" className="flex h-9 items-center pl-3 text-xs font-medium text-muted-foreground">Components</h2>
        <ul className="max-h-32 overflow-y-auto px-1.5">
          {Object.entries(s.doc.components).map(([id, c]) => (
            <li key={id} className="group flex h-7 items-center rounded-md pr-1 text-sm hover:bg-muted">
              <Component className="ml-2 size-3.5 shrink-0 text-primary" aria-hidden /><span className="ml-2 min-w-0 flex-1 truncate">{c.name}</span>
              <Button variant="ghost" size="icon-xs" aria-label={`Place a copy of ${c.name}`} onClick={() => E.placeComponent(id)}><Plus /></Button>
            </li>))}
        </ul>
      </nav>}
      <h2 id="layers-h" className="flex h-10 shrink-0 items-center justify-between px-3 text-xs font-medium text-muted-foreground">
        Layers <span className="tabular-nums">{list.length}</span>
      </h2>
      <ScrollArea className="min-h-0 flex-1 max-md:max-h-56">
        {!list.length && <p className="px-3 py-2 text-sm text-muted-foreground">Nothing here yet. Add a shape from the toolbar, or ask your agent to build a scene.</p>}
        <ul className="px-1.5 pb-2">
          {list.map((L) => {
            const Icon = ICON[L.type] ?? Square, on = L.id === s.sel;
            return (
              <li key={L.id} className={cn("group flex h-8 items-center rounded-md pr-1 text-sm", on ? "bg-accent text-accent-foreground" : "hover:bg-muted")}>
                <button type="button" aria-pressed={on} onClick={() => E.select(L.id)} style={{ paddingLeft: 8 + depth(s.doc, L) * 14 }}
                  className={cn("flex h-full min-w-0 flex-1 items-center gap-2 rounded-md text-left outline-none focus-visible:ring-2 focus-visible:ring-ring", L.hidden && "opacity-45")}>
                  {L.component && L.type !== "instance" ? <Component className="size-3.5 shrink-0 text-primary" aria-label="Main component" /> : <Icon className={cn("size-3.5 shrink-0 opacity-70", L.type === "instance" && "text-primary opacity-100")} aria-hidden />}
                  <span className="truncate">{L.name}</span>
                </button>
                <div className={cn("flex items-center opacity-0 transition-opacity group-hover:opacity-100 group-focus-within:opacity-100 max-md:opacity-100", (on || L.hidden) && "opacity-100")}>
                  <Button variant="ghost" size="icon-xs" aria-label={`${L.hidden ? "Show" : "Hide"} ${L.name}`} onClick={() => E.toggleHidden(L)}>{L.hidden ? <EyeOff /> : <Eye />}</Button>
                  <Button variant="ghost" size="icon-xs" aria-label={`Move ${L.name} up`} onClick={() => E.moveLayer(L, 1)}><ChevronUp /></Button>
                  <Button variant="ghost" size="icon-xs" aria-label={`Move ${L.name} down`} onClick={() => E.moveLayer(L, -1)}><ChevronDown /></Button>
                  <Button variant="ghost" size="icon-xs" aria-label={`Delete ${L.name}`} onClick={() => E.remove(L)}><Trash2 /></Button>
                </div>
              </li>
            );
          })}
        </ul>
      </ScrollArea>
    </aside>
  );
}
