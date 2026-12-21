import { ChevronRight, Copy, Folder, FolderOutput, FolderPlus, MoreHorizontal, Pencil, Plus, Store, Trash2 } from "lucide-react";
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

// Your files, like Figma's: projects (folders) first, then files (each with its pages); open one, start one, rename, move, duplicate, delete.
export function Home({ s }) {
  const P = s.projects.find((p) => p.id === s.project), inHere = (f) => (f.project_id ?? null) === (P?.id ?? null);
  const card = (f) => { const ps = s.scenes.filter((r) => r.file_id === f.id); return { f, ps, top: ps[0], edited: ps.reduce((a, r) => (r.updated_at > a ? r.updated_at : a), ""), opened: ps[0]?.opened_at ?? "" }; };
  const list = s.files.filter(inHere).map(card).filter((c) => c.top).sort((a, b) => (a.opened < b.opened ? 1 : -1));
  return (
    <main className="min-h-0 overflow-y-auto px-4 pb-36 pt-6 sm:px-8">
      <div className="mx-auto max-w-6xl">
        <div className="mb-5 flex items-center gap-3">
          <h2 className="mr-auto flex min-w-0 items-center gap-1 text-xl font-semibold tracking-tight">
            {P ? <><button type="button" className="shrink-0 whitespace-nowrap text-muted-foreground hover:text-foreground" onClick={() => E.openProject(null)}>Your files</button><ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden /><span className="truncate">{P.name}</span>
              <DropdownMenu><DropdownMenuTrigger asChild><Button variant="ghost" size="icon-sm" aria-label={`More for ${P.name}`}><MoreHorizontal /></Button></DropdownMenuTrigger>
                <DropdownMenuContent align="start"><DropdownMenuItem onSelect={() => E.renameProject(P)}><Pencil /> Rename project…</DropdownMenuItem><DropdownMenuItem variant="destructive" onSelect={() => E.deleteProject(P)}><Trash2 /> Delete project</DropdownMenuItem></DropdownMenuContent></DropdownMenu></>
              : <>Your files <span className="ml-1 text-xs font-normal text-muted-foreground max-sm:hidden">last opened first</span></>}
          </h2>
          <Button variant="outline" onClick={() => E.openMarket()} aria-label="Marketplace"><Store /> <span className="max-sm:hidden">Marketplace</span></Button>
          <DropdownMenu>{/* one button for everything new: a file (blank or from an example), or a project */}
            <DropdownMenuTrigger asChild><Button aria-label="New"><Plus /> <span className="max-sm:hidden">New</span></Button></DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-56">
              <DropdownMenuItem onSelect={() => E.newScene()}><Plus /> Blank file…</DropdownMenuItem>
              {!P && <DropdownMenuItem onSelect={E.newProject}><FolderPlus /> Project…</DropdownMenuItem>}
              <DropdownMenuItem onSelect={() => E.openMarket()}><Store /> From the marketplace…</DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuLabel className="text-xs font-normal text-muted-foreground">Start from an example</DropdownMenuLabel>
              {Object.entries(E.EXAMPLES).map(([k, x]) => <DropdownMenuItem key={k} onSelect={() => E.newScene(x.name, k)}>{x.name}</DropdownMenuItem>)}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
        {s.agentOn === false && s.user && <div className="mb-6 overflow-hidden rounded-xl border bg-card sm:[&_button]:w-auto [&>section]:border-0">
          <AgentPanel s={s} />
        </div>}
        {!P && s.projects.length > 0 && <ul aria-label="Projects" className="mb-8 grid grid-cols-[repeat(auto-fill,minmax(10rem,1fr))] gap-3 sm:grid-cols-[repeat(auto-fill,minmax(14rem,1fr))]">
          {s.projects.map((p) => { const n = s.files.filter((f) => f.project_id === p.id).length; return (
            <li key={p.id}><button type="button" onClick={() => E.openProject(p.id)} className="flex w-full items-center gap-3 rounded-lg border bg-card p-3 text-left outline-none transition-shadow hover:shadow-md focus-visible:ring-2 focus-visible:ring-ring data-[over]:border-primary data-[over]:bg-primary/5 data-[over]:ring-2 data-[over]:ring-primary/30"
              onDragOver={(e) => e.dataTransfer.types.includes("x-onionskin-file") && (e.preventDefault(), (e.currentTarget.dataset.over = ""))} onDragLeave={(e) => delete e.currentTarget.dataset.over}
              onDrop={(e) => { delete e.currentTarget.dataset.over; const f = s.files.find((x) => x.id === e.dataTransfer.getData("x-onionskin-file")); f && f.project_id !== p.id && E.moveFile(f, p.id); }}>
              <Folder className="size-5 shrink-0 text-primary" aria-hidden /><span className="min-w-0"><span className="block truncate text-sm font-medium">{p.name}</span><span className="text-xs text-muted-foreground">{n} file{n === 1 ? "" : "s"}</span></span>
            </button></li>); })}
        </ul>}
        {!s.user ? <p className="text-sm text-muted-foreground">Loading your files…</p>
          : !list.length ? <p className="text-sm text-muted-foreground">{P ? "No files in this project yet. Start one here, or move one in from Your files." : "No files yet. Start one, or ask the agent in the chat bar to make one."}</p>
          : <ul aria-label="Files" className="grid grid-cols-[repeat(auto-fill,minmax(10rem,1fr))] gap-4 sm:grid-cols-[repeat(auto-fill,minmax(14rem,1fr))] sm:gap-6">
            {list.map(({ f, ps, top, edited, opened }) => (
              <li key={f.id} className="group relative">
                <button type="button" onClick={() => E.openScene(top.id)} draggable={s.projects.length > 0} onDragStart={(e) => e.dataTransfer.setData("x-onionskin-file", f.id)} className="block w-full rounded-lg text-left outline-none focus-visible:ring-2 focus-visible:ring-ring">
                  <div className="aspect-[16/10] overflow-hidden rounded-xl border bg-white transition-shadow group-hover:shadow-md">
                    {s.thumbs[top.id] ? <img src={s.thumbs[top.id]} alt="" className="size-full object-contain" /> : <div className="size-full animate-pulse bg-muted" />}
                  </div>
                  <p className="mt-2 truncate pr-8 text-sm font-medium">{f.name}</p>
                  <p className="pr-8 text-xs text-muted-foreground">{ps.length > 1 && `${ps.length} frames · `}Edited {ago(edited)}{Date.parse(opened) - Date.parse(edited) > 60e3 && ` · opened ${ago(opened)}`}</p>
                </button>
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button variant="ghost" size="icon-sm" aria-label={`More for ${f.name}`} className="absolute bottom-1.5 right-0 opacity-0 group-hover:opacity-100 focus-visible:opacity-100 data-[state=open]:opacity-100 max-md:opacity-100"><MoreHorizontal /></Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end">
                    <DropdownMenuItem onSelect={() => E.renameFile(f)}><Pencil /> Rename…</DropdownMenuItem>
                    <DropdownMenuItem onSelect={() => E.duplicateFile(f)}><Copy /> Duplicate</DropdownMenuItem>
                    {(s.projects.length > 0 || f.project_id) && <>
                      <DropdownMenuSeparator />
                      <DropdownMenuLabel className="text-xs font-normal text-muted-foreground">Move to</DropdownMenuLabel>
                      {f.project_id && <DropdownMenuItem onSelect={() => E.moveFile(f, null)}><FolderOutput /> Out of the project</DropdownMenuItem>}
                      {s.projects.filter((p) => p.id !== f.project_id).map((p) => <DropdownMenuItem key={p.id} onSelect={() => E.moveFile(f, p.id)}><Folder /> {p.name}</DropdownMenuItem>)}
                    </>}
                    <DropdownMenuSeparator />
                    <DropdownMenuItem variant="destructive" onSelect={() => E.deleteFile(f)}><Trash2 /> Delete</DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </li>
            ))}
          </ul>}
      </div>
    </main>
  );
}
