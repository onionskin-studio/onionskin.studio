import { useRef } from "react";
import { Circle, Download, FilePlus2, ImagePlus, Link2, PenTool, Redo2, Spline, Square, Type, Undo2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import * as E from "@/engine";
import { Tip } from "./Tip";

const SHAPES = [["rect", "Rectangle", Square], ["ellipse", "Ellipse", Circle], ["path", "Path", Spline]];
const run = (label, fn) => toast.promise(fn(), { loading: label, success: "Downloaded", error: (e) => e.message || "Something went wrong" });

export function Toolbar({ s }) {
  const file = useRef(null), mod = /Mac|iP/.test(navigator.platform) ? "⌘" : "Ctrl+";
  return (
    <header className="flex h-12 items-center gap-1 border-b bg-card px-3">
      <h1 className="mr-3"><a href="/" className="flex items-center gap-2 text-[15px] font-semibold tracking-tight">
        <span aria-hidden className="relative size-4"><span className="absolute inset-0 rounded-full bg-primary/25" /><span className="absolute inset-[3px] rounded-full bg-primary" /></span>
        onionskin
      </a></h1>
      {s.viewer ? (
        <Button asChild size="sm" className="ml-auto"><a href="/login?next=%2Fapp" onClick={E.remix}>Sign up to remix this</a></Button>
      ) : (
        <>
          <div role="toolbar" aria-label="Add a layer" className="flex items-center gap-0.5">
            {SHAPES.map(([t, label, Icon]) => (
              <Tip key={t} label={label}><Button variant="ghost" size="icon-sm" aria-label={`Add ${label.toLowerCase()}`} onClick={() => E.addShape(t)}><Icon /></Button></Tip>
            ))}
            <Tip label="Pen" keys="click, drag, Enter"><Button variant="ghost" size="icon-sm" aria-label="Pen tool" aria-pressed={!!s.pen} className="aria-pressed:bg-accent aria-pressed:text-accent-foreground" onClick={E.togglePen}><PenTool /></Button></Tip>
            <Tip label="Text"><Button variant="ghost" size="icon-sm" aria-label="Add text" onClick={() => E.addShape("text")}><Type /></Button></Tip>
            <Tip label="Image"><Button variant="ghost" size="icon-sm" aria-label="Add image" onClick={() => file.current.click()}><ImagePlus /></Button></Tip>
            <input ref={file} type="file" accept="image/*" hidden onChange={(e) => (E.addImage(e.target.files[0]), (e.target.value = ""))} />
          </div>
          <Separator orientation="vertical" className="mx-2 !h-5" />
          <Tip label="Undo" keys={`${mod}Z`}><Button variant="ghost" size="icon-sm" aria-label="Undo" disabled={!s.canUndo} onClick={E.undo}><Undo2 /></Button></Tip>
          <Tip label="Redo" keys={`${mod}⇧Z`}><Button variant="ghost" size="icon-sm" aria-label="Redo" disabled={!s.canRedo} onClick={E.redo}><Redo2 /></Button></Tip>
          <div className="ml-auto flex items-center gap-1.5">
            <Tip label="Start over with the demo"><Button variant="ghost" size="sm" onClick={() => confirm("Start over with the demo? You can undo this.") && E.newDoc()}><FilePlus2 /> <span className="max-sm:sr-only">New</span></Button></Tip>
            <Button variant="outline" size="sm" onClick={E.copyShare}><Link2 /> <span className="max-sm:sr-only">Share</span></Button>
            <DropdownMenu>
              <DropdownMenuTrigger asChild><Button size="sm"><Download /> <span className="max-sm:sr-only">Export</span></Button></DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem onSelect={() => run("Making GIF…", E.exportGif)}>Animated GIF</DropdownMenuItem>
                <DropdownMenuItem onSelect={() => run("Recording video…", E.exportVideo)}>Video (MP4 or WebM)</DropdownMenuItem>
                <DropdownMenuItem onSelect={E.exportSvg}>This frame as SVG</DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </>
      )}
    </header>
  );
}
