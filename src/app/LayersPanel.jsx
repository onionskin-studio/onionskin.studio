import { LayerMenu } from "./LayerMenu";
import { useEffect, useRef, useState } from "react";
import { Preview, useClock } from "./Catalog";
import { Component, Group, LayoutGrid, Library, Store, Sparkles, X, RefreshCw, Upload, Copy, Pencil, Plus, ChevronDown, ChevronUp, Circle, Eye, EyeOff, Image, Spline, Square, Trash2, Type, Video } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuSub, DropdownMenuSubContent, DropdownMenuSubTrigger, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { ScrollArea } from "@/components/ui/scroll-area";
import { cn } from "@/lib/utils";
import * as E from "@/engine";

const ICON = { rect: Square, ellipse: Circle, path: Spline, text: Type, image: Image, camera: Video, instance: Component, group: Group };
const depth = (doc, L) => { let n = 0; for (let p = L; p?.parent && n < 6; p = doc.layers.find((x) => x.id === p.parent)) n++; return n; };

const Row = ({ on, name, open, rename, more, label }) => (
  <li className={cn("group flex h-7 items-center rounded-md pr-1 text-sm", on ? "bg-accent font-medium text-accent-foreground" : "hover:bg-muted")}>
    <button type="button" aria-current={on ? "page" : undefined} onClick={() => !on && open()} onDoubleClick={rename} className="h-full min-w-0 flex-1 truncate rounded-md pl-2 text-left outline-none focus-visible:ring-2 focus-visible:ring-ring">{name}</button>
    <div className="flex opacity-0 transition-opacity group-hover:opacity-100 group-focus-within:opacity-100">
      <Button variant="ghost" size="icon-xs" aria-label={`Rename ${label}`} onClick={rename}><Pencil /></Button>{more}
    </div>
  </li>
);
const Section = ({ id, title, add, addLabel, children }) => (
  <nav aria-labelledby={id} className="shrink-0 border-b pb-1.5">
    <h2 id={id} className="flex h-9 items-center justify-between pl-3 pr-1.5 text-xs font-medium text-muted-foreground">{title} <Button variant="ghost" size="icon-xs" aria-label={addLabel} onClick={add}><Plus /></Button></h2>
    <ul className="max-h-36 overflow-y-auto px-1.5">{children}</ul>
  </nav>
);

// A component's little preview in the list: still, and playing its motion while hovered.
function Thumb({ cid, c }) {
  const [on, setOn] = useState(false), t = useClock(on);
  return <span onMouseEnter={() => setOn(true)} onMouseLeave={() => setOn(false)} className="ml-1 grid size-6 shrink-0 place-items-center overflow-hidden rounded border bg-white"><Preview cid={cid} c={c} t={on ? t : -1} className="max-h-full max-w-full" /></span>;
}

// The component the selection belongs to: a copy's, a main's, or the main a part sits in
const compOf = (doc, L) => { for (let p = L, n = 0; p && n < 30; p = p.parent && doc.layers.find((x) => x.id === p.parent), n++) if (p.component) return p.component; return null; };

export function LayersPanel({ s }) {
  const panel = useRef(null), cid = compOf(s.doc, s.cur);
  useEffect(() => { for (const q of [`[data-layer="${CSS.escape(s.sel ?? "")}"]`, `[data-comp="${CSS.escape(cid ?? "")}"]`]) panel.current?.querySelector(q)?.scrollIntoView({ block: "nearest" }); }, [s.sel, cid]); // selected on the canvas: shown in the lists
  const list = [...s.doc.layers].reverse(), page = E.pageOf(s.sceneId), pages = E.pagesOf(E.fileOf(s.sceneId)), frames = E.framesOf(page);
  return (
    <aside ref={panel} aria-labelledby="layers-h" className="flex min-h-0 flex-1 flex-col border-r bg-card">
      {page && <>{/* the file's pages, then the frames on this one (each frame: its own size, layers and timeline) */}
        <Section id="pages-h" title="Pages" add={E.addPage} addLabel="Add a page">
          {pages.map((p) => <Row key={p.id} on={p.id === page.id} name={p.name} label={p.name} open={() => E.openPage(p)} rename={() => E.renamePage(p)}
            more={<Button variant="ghost" size="icon-xs" aria-label={`Delete ${p.name}`} onClick={() => E.deletePage(p)}><Trash2 /></Button>} />)}
        </Section>
        <Section id="frames-h" title="Frames" add={E.addFrame} addLabel="Add a frame">
          {frames.map((r) => <Row key={r.id} on={r.id === s.sceneId} name={r.name} label={r.name} open={() => E.openScene(r.id)} rename={() => E.renameScene(r)}
            more={<><Button variant="ghost" size="icon-xs" aria-label={`Duplicate ${r.name}`} onClick={() => E.duplicateScene(r)}><Copy /></Button><Button variant="ghost" size="icon-xs" aria-label={`Delete ${r.name}`} onClick={() => E.deleteScene(r)}><Trash2 /></Button></>} />)}
        </Section>
      </>}
      {page && <nav aria-labelledby="comps-h" className="shrink-0 border-b pb-1.5">{/* the file's components, ones from libraries, and publishing this file as one */}
        <h2 id="comps-h" className="flex h-9 items-center justify-between pl-3 pr-1.5 text-xs font-medium text-muted-foreground">Components
          <span className="flex items-center gap-0.5">
          <Button variant="ghost" size="icon-xs" aria-label="Open the components catalog" title="Catalog: every component, playing" onClick={() => E.openCatalog()}><LayoutGrid /></Button>
          <DropdownMenu>
            <DropdownMenuTrigger asChild><Button variant="ghost" size="icon-xs" aria-label="Libraries" title="Libraries"><Library /></Button></DropdownMenuTrigger>
            <DropdownMenuContent align="start" className="max-h-[60vh] w-64 overflow-y-auto">
              <DropdownMenuItem onSelect={E.publishLibrary}><Upload /> Publish this file as a library</DropdownMenuItem>
              <DropdownMenuItem onSelect={() => E.openMarket()}><Store /> Browse the marketplace</DropdownMenuItem>
              {s.market.some((l) => l.id === E.fileOf(s.sceneId)?.id) ? <DropdownMenuItem onSelect={E.unlistFromMarket}><X /> Take it off the marketplace</DropdownMenuItem>
                : <DropdownMenuSub><DropdownMenuSubTrigger><Sparkles /> List as a design system</DropdownMenuSubTrigger>
                  <DropdownMenuSubContent><DropdownMenuLabel className="text-xs font-normal text-muted-foreground">Its style</DropdownMenuLabel>
                    {Object.entries(E.STYLES).map(([k, v]) => <DropdownMenuItem key={k} onSelect={() => E.listInMarket(k)}>{v}</DropdownMenuItem>)}</DropdownMenuSubContent></DropdownMenuSub>}
              {s.libs.filter((l) => l.id !== E.fileOf(s.sceneId)?.id).map((l) => <div key={l.id}>
                <DropdownMenuSeparator />
                <DropdownMenuLabel className="text-xs font-normal text-muted-foreground">From {l.name}</DropdownMenuLabel>
                {Object.entries(l.library.components ?? {}).map(([cid, c]) => <DropdownMenuItem key={cid} onSelect={() => E.placeFromLibrary(l.id, cid)}><Component className="text-primary" /> {c.name}</DropdownMenuItem>)}
              </div>)}
              {!s.libs.some((l) => l.id !== E.fileOf(s.sceneId)?.id) && <DropdownMenuLabel className="text-xs font-normal text-muted-foreground">No other file is published as a library yet.</DropdownMenuLabel>}
            </DropdownMenuContent>
          </DropdownMenu>
          </span>
        </h2>
        {E.libUpdates().length > 0 && <button type="button" onClick={E.updateFromLibraries} className="mx-1.5 mb-1 flex w-[calc(100%-0.75rem)] items-center gap-1.5 rounded-md bg-primary/10 px-2 py-1 text-left text-xs text-primary hover:bg-primary/15"><RefreshCw className="size-3" /> Library updates: {E.libUpdates().length}. Update</button>}
        <ul className="max-h-32 overflow-y-auto px-1.5">
          {Object.entries(s.doc.components ?? {}).map(([id, c]) => (
            <li key={id} data-comp={id} aria-current={id === cid || undefined} className={cn("group flex h-7 items-center rounded-md pr-1 text-sm", id === cid ? "bg-accent text-accent-foreground" : "hover:bg-muted")}>
              <Thumb cid={id} c={c} /><span className="ml-2 min-w-0 flex-1 truncate">{c.name}{c.lib && <span className="text-xs text-muted-foreground"> · {(s.libs.find((l) => l.id === c.lib) ?? s.market.find((l) => l.id === c.lib))?.name ?? "library"}</span>}</span>
              <Button variant="ghost" size="icon-xs" aria-label={`Place a copy of ${c.name}`} onClick={() => E.placeComponent(id)}><Plus /></Button>
            </li>))}
          {!Object.keys(s.doc.components ?? {}).length && <li className="px-2 py-1 text-xs text-muted-foreground">None yet: select layers and press ⌥⌘K, or take one from a library.</li>}
        </ul>
      </nav>}
      <h2 id="layers-h" className="flex h-10 shrink-0 items-center justify-between px-3 text-xs font-medium text-muted-foreground">
        Layers <span className="tabular-nums">{list.length}</span>
      </h2>
      <ScrollArea className="min-h-0 flex-1 max-md:max-h-56">
        {!list.length && <p className="px-3 py-2 text-sm text-muted-foreground">Nothing here yet. Add a shape from the toolbar, or ask your agent to build a scene.</p>}
        <ul className="px-1.5 pb-2">
          {list.map((L) => {
            const Icon = ICON[L.type] ?? Square, on = L.id === s.sel || s.more.includes(L.id);
            return (
              <li key={L.id} data-layer={L.id} className={cn("group flex h-8 items-center rounded-md pr-1 text-sm", on ? "bg-accent text-accent-foreground" : "hover:bg-muted")}>
                <LayerMenu s={s}><button type="button" aria-pressed={on} onClick={(e) => E.select(L.id, e.shiftKey)} onContextMenu={() => !on && E.select(L.id)} style={{ paddingLeft: 8 + depth(s.doc, L) * 14 }}
                  className={cn("flex h-full min-w-0 flex-1 items-center gap-2 rounded-md text-left outline-none focus-visible:ring-2 focus-visible:ring-ring", L.hidden && "opacity-45")}>
                  {L.component && L.type !== "instance" ? <Component className="size-3.5 shrink-0 text-primary" aria-label="Main component" /> : <Icon className={cn("size-3.5 shrink-0 opacity-70", L.type === "instance" && "text-primary opacity-100")} aria-hidden />}
                  <span className="truncate">{L.name}</span>
                </button></LayerMenu>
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
