import { useRef } from "react";
import { Clapperboard, Diamond, Pause, Play, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { cn } from "@/lib/utils";
import * as E from "@/engine";
import { LiveInput } from "./fields";

const CUSTOM = "__custom";

export function Timeline({ s }) {
  const ruler = useRef(null), act = useRef(null), { doc, T } = s, pct = (t) => `${(t / doc.duration) * 100}%`;
  const tAt = (e) => { const r = ruler.current.getBoundingClientRect(); return Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)) * doc.duration; };
  const down = (e) => { if (!e.target.closest("[data-lane]")) return; (act.current = { scrub: true }), e.currentTarget.setPointerCapture(e.pointerId), E.seek(tAt(e)); };
  const move = (e) => { const a = act.current; if (a?.scrub) E.seek(tAt(e)); else if (a?.k) E.dragKey(a.k, a.ks, tAt(e)); };
  const up = () => ((act.current = null), E.endKeyDrag());
  const ticks = [];
  for (let t = 0; t <= doc.duration + 1e-6; t += doc.duration > 6 ? 1 : 0.5) ticks.push(+t.toFixed(2));
  const ease = s.selKey?.k.ease, eases = ease && !E.EASE_LIST.includes(ease) ? [...E.EASE_LIST, ease] : E.EASE_LIST;
  const lane = (children, cls) => <div data-lane className={cn("relative h-full", cls)}>{children}</div>;
  return (
    <footer aria-label="Timeline" className="border-t bg-card max-md:order-2 max-md:border-b">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b px-3 py-2">
        <Button size="icon-sm" className="rounded-full max-md:size-11" aria-label={s.playing ? "Pause" : "Play"} onClick={E.play}>{s.playing ? <Pause className="fill-current" /> : <Play className="fill-current" />}</Button>
        {E.framesOf(E.pageOf()).length > 1 && <Button variant="outline" size="sm" className="h-7 text-xs max-md:h-11" onClick={E.playPage}><Clapperboard /> Play page</Button>}
        <output className="w-24 font-mono text-xs tabular-nums text-muted-foreground"><span className="text-foreground">{T.toFixed(2)}</span> / {doc.duration.toFixed(2)}s</output>
        <label className="flex items-center gap-2 text-xs max-md:hidden text-muted-foreground">Duration
          <LiveInput number value={doc.duration} onValue={E.setDuration} step={0.1} min={0.2} max={20} className="w-16" aria-label="Duration in seconds" />
        </label>
        <Select value={String(E.SIZES.findIndex(([, w, h]) => w === doc.w && h === doc.h)).replace("-1", "")} onValueChange={(i) => E.setSize(E.SIZES[+i])}>
          <SelectTrigger size="sm" aria-label="Canvas size" className="h-7 w-auto gap-1.5 text-xs shadow-none max-md:hidden"><SelectValue placeholder={`${doc.w}×${doc.h}`} /></SelectTrigger>
          <SelectContent>{E.SIZES.map(([n, w, h], i) => <SelectItem key={n} value={i + ""} className="text-xs">{n} <span className="text-muted-foreground">{w}×{h}</span></SelectItem>)}</SelectContent>
        </Select>
        <Select value={String(doc.on ?? 1)} onValueChange={(v) => E.setHold(+v)}>
          <SelectTrigger size="sm" aria-label="Drawings: smooth, or each held for 2 or 3 frames, like anime" className="h-7 w-auto gap-1.5 text-xs shadow-none max-md:hidden"><SelectValue /></SelectTrigger>
          <SelectContent>{[["1", "Smooth"], ["2", "On twos"], ["3", "On threes"]].map(([v, n]) => <SelectItem key={v} value={v} className="text-xs">{n}</SelectItem>)}</SelectContent>
        </Select>
        <div className="flex items-center gap-2 max-md:hidden"><Checkbox id="loop" checked={doc.loop} onCheckedChange={(v) => E.setLoop(!!v)} /><Label htmlFor="loop" className="text-xs font-normal">Loop</Label></div>
        <div className="flex items-center gap-2"><Checkbox id="onion" checked={s.onion} onCheckedChange={(v) => E.setOnion(!!v)} /><Label htmlFor="onion" className="text-xs font-normal">Onion skin</Label></div>
        {s.selKey && (
          <div className="ml-auto flex items-center gap-2 rounded-md bg-accent/60 py-0.5 pl-3 pr-0.5">
            <span className="text-xs text-accent-foreground">Ease into key</span>
            <Select value={ease} onValueChange={async (v) => {
              if (v !== CUSTOM) return E.setEase(v);
              const c = (await E.askFor("cubic-bezier(x1, y1, x2, y2), x values 0–1", "cubic-bezier(0.3,0,0.2,1)", { ok: "Use" }))?.replace(/\s/g, "");
              if (c) E.setEase(c);
            }}>
              <SelectTrigger size="sm" aria-label="Ease into this key" className="h-7 w-52 bg-card text-xs shadow-none"><SelectValue /></SelectTrigger>
              <SelectContent>
                {eases.map((x) => <SelectItem key={x} value={x} className="font-mono text-xs">{x}</SelectItem>)}
                <SelectItem value={CUSTOM} className="text-xs">Custom cubic-bezier…</SelectItem>
              </SelectContent>
            </Select>
            <Button variant="ghost" size="icon-sm" aria-label="Delete key" onClick={E.delKey}><Trash2 /></Button>
          </div>
        )}
      </div>
      <div className="relative max-h-52 touch-none select-none overflow-y-auto pb-2 pr-4 text-xs max-md:px-4" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
        <div className="sticky top-0 z-10 grid h-6 grid-cols-[9rem_1fr] bg-card max-md:h-10 max-md:grid-cols-[0_1fr]">
          <span />
          <div data-lane ref={ruler} className="relative h-full cursor-ew-resize border-b">
            {ticks.map((t) => <span key={t} className="absolute top-1 -translate-x-1/2 font-mono text-[10px] text-muted-foreground first:translate-x-0 last:-translate-x-full" style={{ left: pct(t) }}>{t}s</span>)}
          </div>
        </div>
        {[...doc.layers].reverse().map((L) => {
          const on = L.id === s.sel, times = [...new Set(Object.values(L.keys).flat().map((k) => k.t))];
          return (
            <div key={L.id} className="max-md:hidden">
              <div className={cn("grid h-7 grid-cols-[9rem_1fr] items-center", on && "bg-accent/50")}>
                <button type="button" onClick={() => E.select(L.id)} className={cn("h-full truncate px-3 text-left outline-none focus-visible:ring-2 focus-visible:ring-ring", on ? "font-medium text-accent-foreground" : "text-muted-foreground hover:text-foreground")}>{L.name}</button>
                {lane(times.map((t) => <i key={t} className="absolute top-1/2 size-1.5 -translate-1/2 rounded-full bg-muted-foreground/50" style={{ left: pct(t) }} />), "cursor-ew-resize border-b border-border/60")}
              </div>
              {on && E.PROPS.filter((p) => L.keys[p]?.length).map((p) => (
                <div key={p} className="grid h-6 grid-cols-[9rem_1fr] items-center bg-accent/25">
                  <span className="pl-6 font-mono text-[11px] text-muted-foreground">{p}</span>
                  {lane(L.keys[p].map((k) => (
                    <button key={k.t + p} type="button" aria-label={`${L.name} ${p} key at ${k.t.toFixed(2)}s, ${k.ease}`} aria-pressed={s.selKey?.k === k}
                      onPointerDown={(e) => { e.stopPropagation(), E.pickKey(L, p, k), (act.current = { k, ks: L.keys[p] }), e.currentTarget.closest("[data-lane]").parentElement.parentElement.parentElement.setPointerCapture(e.pointerId); }}
                      onClick={() => E.pickKey(L, p, k)}
                      className="group absolute top-1/2 grid size-5 -translate-1/2 cursor-grab place-items-center outline-none" style={{ left: pct(k.t) }}>
                      <Diamond className="size-3 fill-card text-primary group-aria-pressed:fill-primary group-focus-visible:ring-2 group-focus-visible:ring-ring" />
                    </button>
                  )), "cursor-ew-resize")}
                </div>
              ))}
            </div>
          );
        })}
        <div aria-hidden className="pointer-events-none absolute inset-y-0 left-36 right-4 max-md:left-4">
          <div className="absolute inset-y-0 w-px bg-playhead" style={{ left: pct(T) }}><span className="absolute -left-1 top-0 size-2 rotate-45 rounded-[1px] bg-playhead" /></div>
        </div>
      </div>
    </footer>
  );
}
