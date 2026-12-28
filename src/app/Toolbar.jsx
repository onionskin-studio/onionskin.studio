import { useRef, useState } from "react";
import { ChevronDown, ChevronLeft, LayoutGrid, Circle, Download, Plus, FilePlus2, Frame, ImagePlus, Link2, PenTool, Hand, Video, LogOut, Settings, Pencil, Redo2, Spline, Square, Type, Undo2, Pentagon, Star, Minus } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import MARK from "./mark-intro.svg?raw";
import * as E from "@/engine";
import { Tip } from "./Tip";

const SHAPES = [["rect", "Rectangle", Square], ["ellipse", "Ellipse", Circle], ["polygon", "Polygon", Pentagon], ["star", "Star", Star], ["line", "Line", Minus], ["path", "Path", Spline]];
const run = (label, fn) => toast.promise(fn(), { loading: label, success: "Downloaded", error: (e) => e.message || "Something went wrong" });

export function Toolbar({ s }) {
  const [noPic, setNoPic] = useState(false);
  const pic = s.user?.user_metadata?.avatar_url || s.user?.user_metadata?.picture; // a Google sign-in's profile photo
  const file = useRef(null), refFile = useRef(null), mod = /Mac|iP/.test(navigator.platform) ? "⌘" : "Ctrl+";
  const me = s.user && ( // the account menu: where to go, then sign out
    <DropdownMenu>
      <DropdownMenuTrigger asChild><Button variant="ghost" size="icon-sm" aria-label="Account menu" className="ml-1 overflow-hidden rounded-full bg-primary/10 font-semibold uppercase text-primary hover:bg-primary/20">{pic && !noPic ? <img src={pic} alt="" referrerPolicy="no-referrer" onError={() => setNoPic(true)} className="size-full rounded-full object-cover" /> : s.user.email?.[0] ?? "?"}</Button></DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-56">
        <DropdownMenuLabel className="truncate text-xs font-normal text-muted-foreground">{s.user.email}</DropdownMenuLabel>
        <DropdownMenuSeparator />
        {(!s.home || s.settings) && <DropdownMenuItem onSelect={E.goHome}><LayoutGrid /> Your files</DropdownMenuItem>}
        {!s.settings && <DropdownMenuItem onSelect={E.openSettings}><Settings /> Settings</DropdownMenuItem>}
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={E.signOut}><LogOut /> Sign out</DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
  const studio = s.user && !s.home, scene = s.scenes.find((r) => r.id === s.sceneId), theFile = E.fileOf(s.sceneId), pages = E.pagesOf(theFile), page = E.pageOf(s.sceneId), film = E.framesOf(page).length > 1;
  // home: the bar lines up with the files below (max-w-6xl)
  return (
    <header className={`flex h-12 items-center gap-1 border-b bg-card ${s.home ? "px-4 sm:px-[max(2rem,calc((100%_-_72rem)/2))]" : "px-3"}`}>
      <h1 className="mr-1"><a href={studio ? "/app" : "/"} aria-label={studio ? "All files" : "onionskin.studio home"} onClick={studio ? (e) => (e.preventDefault(), E.goHome()) : undefined} className="flex items-center gap-2 text-sm font-semibold tracking-tight">
        {studio && <ChevronLeft aria-hidden className="-mr-1 size-4 md:hidden" />}
        {/* the landing's intro (its canvas has room around the mark for the overshoot) */}
        <span className="mark -m-[3.5px] block size-[27px] [&>svg]:size-full [&>svg]:overflow-visible" dangerouslySetInnerHTML={{ __html: MARK }} />
        <span className={studio ? "max-md:hidden" : ""}>onionskin<span className="font-medium text-muted-foreground">.studio</span></span>
      </a></h1>
      {studio && ( // the scene's name up top, like a file name: switch scenes or start one
        <DropdownMenu>
          <DropdownMenuTrigger asChild><Button variant="ghost" size="sm" className="mr-2 min-w-0 max-w-80 max-md:max-w-40"><span aria-hidden className="text-muted-foreground max-md:hidden">/</span><span className="truncate">{theFile?.name ?? "File"}</span>{pages.length > 1 && <span className="truncate text-muted-foreground max-md:hidden">/ {page?.name}</span>}<ChevronDown className="opacity-60" /></Button></DropdownMenuTrigger>
          <DropdownMenuContent align="start" className="max-h-[60vh] w-72 overflow-y-auto">
            <DropdownMenuLabel className="text-xs font-normal text-muted-foreground">Pages in {theFile?.name ?? "this file"}</DropdownMenuLabel>
            <DropdownMenuRadioGroup value={page?.id ?? ""} onValueChange={(id) => E.openPage(pages.find((p) => p.id === id))}>
              {pages.map((p) => <DropdownMenuRadioItem key={p.id} value={p.id}><span className="truncate">{p.name}</span></DropdownMenuRadioItem>)}
            </DropdownMenuRadioGroup>
            <DropdownMenuItem onSelect={E.addPage}><Plus /> New page</DropdownMenuItem>
            <DropdownMenuSeparator />
            {theFile && <DropdownMenuItem onSelect={() => E.renameFile(theFile)}><Pencil /> Rename file…</DropdownMenuItem>}
            <DropdownMenuItem onSelect={E.goHome}><LayoutGrid /> All files</DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      )}
      {s.home ? (
        <div className="ml-auto flex">{me}</div>
      ) : (
        <>
          <div role="toolbar" aria-label="Add a layer" className="max-md:hidden flex items-center gap-0.5">
            {SHAPES.map(([t, label, Icon]) => (
              <Tip key={t} label={label}><Button variant="ghost" size="icon-sm" aria-label={`Add ${label.toLowerCase()}`} onClick={() => E.addShape(t)}><Icon /></Button></Tip>
            ))}
            <Tip label="Pen" keys="click, drag, Enter"><Button variant="ghost" size="icon-sm" aria-label="Pen tool" aria-pressed={!!s.pen} className="aria-pressed:bg-accent aria-pressed:text-accent-foreground" onClick={E.togglePen}><PenTool /></Button></Tip>
            <Tip label="Sculpt" keys="drag an outline; [ ] size"><Button variant="ghost" size="icon-sm" aria-label="Sculpt brush" aria-pressed={!!s.brush} className="aria-pressed:bg-accent aria-pressed:text-accent-foreground" onClick={E.toggleSculpt}><Hand /></Button></Tip>
            <Tip label="Text"><Button variant="ghost" size="icon-sm" aria-label="Add text" onClick={() => E.addShape("text")}><Type /></Button></Tip>
            <Tip label="Image"><Button variant="ghost" size="icon-sm" aria-label="Add image" onClick={() => file.current.click()}><ImagePlus /></Button></Tip>
            <Tip label="Camera" keys="pan, dolly, orbit"><Button variant="ghost" size="icon-sm" aria-label="Add a camera" onClick={E.addCamera}><Video /></Button></Tip>
            <input ref={file} type="file" accept="image/*" hidden onChange={(e) => (E.addImage(e.target.files[0]), (e.target.value = ""))} />
          </div>
          <Separator orientation="vertical" className="mx-2 !h-5 max-md:hidden" />
          <Tip label="Undo" keys={`${mod}Z`}><Button variant="ghost" size="icon-sm" aria-label="Undo" className="max-md:hidden" disabled={!s.canUndo} onClick={E.undo}><Undo2 /></Button></Tip>
          <Tip label="Redo" keys={`${mod}⇧Z`}><Button variant="ghost" size="icon-sm" aria-label="Redo" className="max-md:hidden" disabled={!s.canRedo} onClick={E.redo}><Redo2 /></Button></Tip>
          <div className="ml-auto flex items-center gap-1.5">
            <DropdownMenu>
              <DropdownMenuTrigger asChild><Button variant="ghost" size="sm" aria-label="Reference image" className="max-md:hidden"><Frame /> <span className="max-sm:sr-only">Reference</span></Button></DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuLabel className="max-w-56 text-xs font-normal text-muted-foreground">A picture to work toward: shown faintly behind the canvas, and the agent compares against it.</DropdownMenuLabel>
                <DropdownMenuItem onSelect={() => refFile.current.click()}>{s.ref ? "Replace" : "Choose"} reference image…</DropdownMenuItem>
                <DropdownMenuItem disabled={!s.ref} onSelect={() => E.setRef(null)}>Remove reference</DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
            <input ref={refFile} type="file" accept="image/*" hidden onChange={(e) => (E.setRef(e.target.files[0]), (e.target.value = ""))} />
            <DropdownMenu>
              <DropdownMenuTrigger asChild><Button variant="ghost" size="sm" className="max-md:hidden"><FilePlus2 /> <span className="max-sm:sr-only">New</span></Button></DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuLabel className="text-xs font-normal text-muted-foreground">Start over from (you can undo this)</DropdownMenuLabel>
                <DropdownMenuItem onSelect={() => E.newDoc()}>The bouncing-ball demo</DropdownMenuItem>
                <DropdownMenuSeparator />
                {Object.entries(E.EXAMPLES).map(([k, x]) => <DropdownMenuItem key={k} onSelect={() => E.newDoc(k)}>{x.name}</DropdownMenuItem>)}
              </DropdownMenuContent>
            </DropdownMenu>
            <DropdownMenu>
              <DropdownMenuTrigger asChild><Button variant="outline" size="sm"><Link2 /> <span className="max-sm:sr-only">Share</span>{scene?.share && <span aria-label="(published)" className="size-1.5 rounded-full bg-primary" />}</Button></DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-64">
                <DropdownMenuLabel className="text-xs font-normal text-muted-foreground">{scene?.share ? "Published: anyone with the link can watch the latest version." : "Publish a link anyone can watch, no account needed. It always plays the latest version, and you can unpublish it any time."}</DropdownMenuLabel>
                <DropdownMenuItem onSelect={() => E.publish()}>{scene?.share ? "Copy link" : "Publish and copy link"}</DropdownMenuItem>
                {scene?.share && <DropdownMenuItem onSelect={() => E.copyEmbed()}>Copy embed code</DropdownMenuItem>}
                {scene?.share && <DropdownMenuItem variant="destructive" onSelect={() => E.unpublish()}>Unpublish</DropdownMenuItem>}
                {film && <><DropdownMenuSeparator /><DropdownMenuItem onSelect={E.publishFilm}>Publish page as a film, copy link</DropdownMenuItem></>}
              </DropdownMenuContent>
            </DropdownMenu>
            <DropdownMenu>
              <DropdownMenuTrigger asChild><Button size="sm"><Download /> <span className="max-sm:sr-only">Export</span></Button></DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem onSelect={() => run("Making GIF…", E.exportGif)}>Animated GIF</DropdownMenuItem>
                <DropdownMenuItem onSelect={() => run("Recording video…", E.exportVideo)}>Video (MP4 or WebM)</DropdownMenuItem>
                {film && <DropdownMenuItem onSelect={() => run("Recording the film…", () => E.exportVideo(true))}>Page as a film (video)</DropdownMenuItem>}
                <DropdownMenuItem onSelect={E.exportAnimatedSvg}>Animated SVG + static fallback</DropdownMenuItem>
                <DropdownMenuItem onSelect={E.exportSvg}>This frame as SVG</DropdownMenuItem>
                <DropdownMenuItem onSelect={E.exportCss}>CSS code (@keyframes)</DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
            {me}
          </div>
        </>
      )}
    </header>
  );
}
