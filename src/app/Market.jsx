import { useEffect, useState } from "react";
import { ArrowLeft, Plus, Sparkles, Store, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import * as E from "@/engine";
import { Preview, useClock } from "./Catalog";

// The marketplace: design systems listed for everyone, by style. Open one to see its example screens and components playing; use it all (a file of your own with its
// foundations, components and a wireframe to start from) or place one of its components in the file you're in.
export function Market({ s }) {
  const [style, setStyle] = useState(""), [open, setOpen] = useState(E.marketKit), [busy, setBusy] = useState("");
  const L = open && s.market.find((l) => l.id === open), t = useClock(!!L), here = !s.home && s.sceneId;
  useEffect(() => { L && E.loadScreens(L.id); }, [L]);
  const items = s.market.filter((l) => !style || l.style === style), count = (l) => Object.keys(l.library.components ?? {}).length;
  const use = async (id) => { setBusy(id); try { await E.useSystem(id); } finally { setBusy(""); } };
  const useBtn = (l, cls = "") => <div className={"flex gap-2 [&>*]:h-8 [&>*]:flex-1 [&>*]:text-xs max-sm:[&>*]:h-11 " + cls}><Button size="sm" disabled={!!busy} onClick={() => use(l.id)}><Plus /> {busy === l.id ? "Making your copy…" : "Use this system"}</Button>{s.user && <Button asChild size="sm" variant="outline"><a href={"/start?kit=" + l.id}><Sparkles /> Use with your AI</a></Button>}</div>;
  const meta = (l) => `${E.STYLES[l.style]} · ${count(l)} component${count(l) === 1 ? "" : "s"} · by ${l.author || "someone"}${l.uses ? ` · used ${l.uses} time${l.uses === 1 ? "" : "s"}` : ""}`;
  const tab = (k, v) => <button key={k} type="button" aria-pressed={style === k} onClick={() => setStyle(k)} className="shrink-0 rounded-full border px-3 py-1 text-xs aria-pressed:border-primary aria-pressed:bg-primary aria-pressed:text-primary-foreground">{v}</button>;
  return (
    <div role="dialog" aria-modal="true" aria-labelledby="market-h" className="fixed inset-0 z-50 grid place-items-center bg-black/30 p-4 max-sm:p-2" onClick={(e) => e.target === e.currentTarget && E.openMarket(false)}>
      <div className="flex max-h-[88vh] w-full min-w-0 max-w-5xl flex-col rounded-xl border bg-card shadow-xl">
        <div className="flex items-center gap-2 border-b px-5 py-3 max-sm:px-3">
          {L ? <Button variant="ghost" size="icon-sm" aria-label="Back to all systems" onClick={() => setOpen(null)}><ArrowLeft /></Button> : <Store className="size-4 text-primary" aria-hidden />}
          <h2 id="market-h" className="mr-auto min-w-0 truncate text-sm font-medium">{L ? L.name : <>Marketplace <span className="font-normal text-muted-foreground max-sm:hidden">· design systems to wireframe your site with</span></>}</h2>
          {L && useBtn(L, "max-sm:hidden")}
          <Button variant="ghost" size="icon-sm" aria-label="Close" onClick={() => E.openMarket(false)}><X /></Button>
        </div>
        {L ? <div className="overflow-y-auto">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2 border-b px-5 py-2.5 max-sm:px-3"><p className="mr-auto min-w-0 text-xs text-muted-foreground">{meta(L)} · everything here plays as it moves</p>{useBtn(L, "sm:hidden w-full")}</div>
          {!!L.screens?.length && <ul aria-label="Example screens" className="grid grid-cols-[repeat(auto-fit,minmax(24rem,1fr))] gap-4 p-5 pb-0 max-sm:grid-cols-1 max-sm:p-3 max-sm:pb-0">
            {L.screens.map((g, i) => (
              <li key={i} className="overflow-hidden rounded-lg border">
                <div className="flex gap-2 bg-muted p-2">
                  {g.shots.map((x, j) => <div key={j} className="min-w-0 overflow-hidden rounded-sm" style={{ flex: x.w / x.h, aspectRatio: `${x.w}/${x.h}`, background: x.bg }}>{x.img && <img src={x.img} alt={g.name + (x.w < 600 ? ", on a phone" : "")} className="size-full" />}</div>)}
                </div>
                <p className="min-h-9 truncate border-t px-3 py-2 text-sm font-medium">{g.name}</p>
              </li>
            ))}
          </ul>}
          <ul aria-label="Components" className="grid auto-rows-max grid-cols-[repeat(auto-fill,minmax(15rem,1fr))] gap-4 p-5 max-sm:grid-cols-1 max-sm:p-3">
            {Object.entries(L.library.components ?? {}).sort(([, a], [, b]) => a.w * a.h - b.w * b.h).map(([cid, c]) => ( /* small to large: buttons first, page sections last */
              <li key={cid} className="flex flex-col overflow-hidden rounded-lg border">
                <div className="h-40 p-3" style={{ background: L.cover?.bg ?? "#ffffff" }}><Preview cid={cid} c={c} t={t} comps={L.library.components} bg={L.cover?.bg} className="size-full object-contain" /></div>
                <div className="flex items-center gap-2 border-t px-3 py-2">
                  <p className="mr-auto truncate text-sm font-medium">{c.name}</p>
                  {here && <Button variant="outline" size="sm" className="h-7 text-xs" onClick={() => (E.placeFromLibrary(L.id, cid), E.openMarket(false))}><Plus /> Place here</Button>}
                </div>
              </li>
            ))}
          </ul>
        </div> : <>
        <div role="group" aria-label="Style" className="flex shrink-0 gap-1.5 overflow-x-auto border-b px-5 py-2.5 max-sm:px-3">{tab("", "All")}{Object.entries(E.STYLES).map(([k, v]) => tab(k, v))}</div>
        {!items.length ? <p className="p-8 text-center text-sm text-muted-foreground">{s.market.length ? "Nothing in this style yet." : "Loading…"}</p> :
        <ul className="grid auto-rows-max grid-cols-[repeat(auto-fill,minmax(18rem,1fr))] gap-4 overflow-y-auto p-5 max-sm:grid-cols-1 max-sm:p-3">
          {items.map((l) => (
            <li key={l.id} className="flex flex-col overflow-hidden rounded-lg border">
              <button type="button" onClick={() => setOpen(l.id)} aria-label={`Preview ${l.name}`} className="group relative aspect-[16/10] border-b bg-muted text-left">
                {l.img && <img src={l.img} alt="" className="size-full object-cover object-top" />}
                <span className="absolute bottom-2 right-2 rounded-full bg-black/70 px-2.5 py-1 text-xs text-white group-hover:bg-black/85">Preview</span>
              </button>
              <div className="px-3 py-2.5">
                <p className="truncate text-sm font-medium">{l.name}</p>
                <p className="truncate text-xs text-muted-foreground">{meta(l)}</p>
                {useBtn(l, "mt-2")}
              </div>
            </li>
          ))}
        </ul>}</>}
      </div>
    </div>
  );
}
