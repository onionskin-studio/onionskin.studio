import { ChevronDown, ChevronUp, Circle, Eye, EyeOff, Image, Spline, Square, Trash2, Type, Video } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import { cn } from "@/lib/utils";
import * as E from "@/engine";

const ICON = { rect: Square, ellipse: Circle, path: Spline, text: Type, image: Image, camera: Video };
const depth = (doc, L) => { let n = 0; for (let p = L; p?.parent && n < 6; p = doc.layers.find((x) => x.id === p.parent)) n++; return n; };

export function LayersPanel({ s }) {
  const list = [...s.doc.layers].reverse();
  return (
    <aside aria-labelledby="layers-h" className="flex min-h-0 flex-col border-r bg-card max-md:hidden">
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
                  <Icon className="size-3.5 shrink-0 opacity-70" aria-hidden />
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
