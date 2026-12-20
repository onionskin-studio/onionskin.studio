import { Copy, MoreHorizontal, Pencil, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import * as E from "@/engine";
import { AgentPanel } from "./AgentPanel";

const rtf = new Intl.RelativeTimeFormat(undefined, { numeric: "auto", style: "short" });
const ago = (iso) => {
  const s = (Date.parse(iso) - Date.now()) / 1000;
  for (const [u, n] of [["year", 31536e3], ["month", 2592e3], ["week", 604800], ["day", 86400], ["hour", 3600], ["minute", 60]]) if (Math.abs(s) >= n) return rtf.format(Math.round(s / n), u);
  return "just now";
};

// Your scenes as a grid, like Figma's files: open one, start one, or rename, duplicate and delete.
export function Home({ s }) {
  return (
    <main className="min-h-0 overflow-y-auto px-4 pb-36 pt-6 sm:px-8">
      <div className="mx-auto max-w-6xl">
        <div className="mb-5 flex items-center gap-3">
          <h2 className="mr-auto text-xl font-semibold tracking-tight">Your scenes <span className="ml-1 text-xs font-normal text-muted-foreground">last opened first</span></h2>
          <DropdownMenu>
            <DropdownMenuTrigger asChild><Button><Plus /> New scene</Button></DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onSelect={() => E.newScene(prompt("Name the new scene", "Untitled"))}>Blank scene…</DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuLabel className="text-xs font-normal text-muted-foreground">Start from an example</DropdownMenuLabel>
              {Object.entries(E.EXAMPLES).map(([k, x]) => <DropdownMenuItem key={k} onSelect={() => E.newScene(x.name, k)}>{x.name}</DropdownMenuItem>)}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
        {!s.agentOn && s.user && <div className="mb-6 overflow-hidden rounded-xl border bg-card sm:[&_button]:w-auto [&>section]:border-0">
          <AgentPanel s={s} />
        </div>}
        {!s.user ? <p className="text-sm text-muted-foreground">Loading your scenes…</p>
          : !s.scenes.length ? <p className="text-sm text-muted-foreground">No scenes yet. Start one, or ask the agent in the chat bar to make one.</p>
          : <ul className="grid grid-cols-[repeat(auto-fill,minmax(10rem,1fr))] gap-4 sm:grid-cols-[repeat(auto-fill,minmax(14rem,1fr))] sm:gap-6">
            {s.scenes.map((r) => (
              <li key={r.id} className="group relative">
                <button type="button" onClick={() => E.openScene(r.id)} className="block w-full rounded-lg text-left outline-none focus-visible:ring-2 focus-visible:ring-ring">
                  <div className="aspect-[16/10] overflow-hidden rounded-lg border bg-white transition-shadow group-hover:shadow-md">
                    {s.thumbs[r.id] ? <img src={s.thumbs[r.id]} alt="" className="size-full object-contain" /> : <div className="size-full animate-pulse bg-muted" />}
                  </div>
                  <p className="mt-2 truncate pr-8 text-sm font-medium">{r.name}</p>
                  <p className="pr-8 text-xs text-muted-foreground">Edited {ago(r.updated_at)}{Date.parse(r.opened_at) - Date.parse(r.updated_at) > 60e3 && ` · opened ${ago(r.opened_at)}`}</p>
                </button>
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button variant="ghost" size="icon-sm" aria-label={`More for ${r.name}`} className="absolute bottom-1.5 right-0 opacity-0 group-hover:opacity-100 focus-visible:opacity-100 data-[state=open]:opacity-100 max-md:opacity-100"><MoreHorizontal /></Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end">
                    <DropdownMenuItem onSelect={() => E.renameScene(r)}><Pencil /> Rename…</DropdownMenuItem>
                    <DropdownMenuItem onSelect={() => E.duplicateScene(r)}><Copy /> Duplicate</DropdownMenuItem>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem variant="destructive" onSelect={() => E.deleteScene(r)}><Trash2 /> Delete</DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </li>
            ))}
          </ul>}
      </div>
    </main>
  );
}
