import { Atom } from "lucide-react";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Component, Group, MousePointer2, Palette, Plus, Scan, Spline, Trash2, Ungroup, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import * as E from "@/engine";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { ColorInput, KeyButton, LiveInput } from "./fields";
import { useRef } from "react";

const GROUPS = [["Layer", ["name", "parent", "on", "fixed", "clip", "d"]], ["Text", ["text", "font", "weight", "size", "lineHeight", "letterSpacing", "align", "wrap"]], ["Transform", ["x", "y", "w", "h", "rotation", "scale", "sx", "sy", "rx", "ry", "z", "px", "py", "opacity"]], ["Appearance", ["fillType", "fill", "fill2", "angle", "stroke", "strokeWidth", "trimStart", "trimEnd", "radius", "blur", "lens"]], ["Auto layout", ["flow", "gap", "pad", "padY", "flowAlign", "fixW", "fixH", "growCenter", "free"]]];
const UNIT = new Set(["opacity", "trimStart", "trimEnd"]); // 0 to 1
const PAIRS = new Set(["x", "y", "w", "h", "rotation", "scale", "sx", "sy", "rx", "ry"]); // short numbers sit two to a row
const SHORT = { x: "X", y: "Y", w: "W", h: "H", rotation: "°", scale: "×", sx: "↔", sy: "↕" };
const FILLS = { solid: "Solid", linear: "Linear gradient", radial: "Radial gradient", none: "None (outline only)" };
const NONE = "__none", UPLOAD = "__upload", ALIGN = { left: "Left", center: "Centre", right: "Right" };
const Pick = ({ label, value, set, items }) => (
  <Select value={String(value)} onValueChange={set}>
    <SelectTrigger size="sm" aria-label={label} className="h-7 w-full min-w-0 text-[13px] shadow-none"><SelectValue /></SelectTrigger>
    <SelectContent>{items.map(([v, t]) => <SelectItem key={v} value={String(v)}>{t}</SelectItem>)}</SelectContent>
  </Select>
);

function Field({ s, L, f }) {
  const fontFile = useRef(null);
  const [p, label, type] = f, animatable = E.PROPS.includes(p), v = animatable ? E.at(L, p, s.T) : L[p];
  const set = (x) => E.setProp(L, p, x, type), key = animatable && (
    <KeyButton on={!!E.keyAt(L, p)} animated={!!L.keys[p]?.length} label={`${E.keyAt(L, p) ? "Remove" : "Add"} ${label} keyframe at ${s.T.toFixed(2)}s`} onClick={() => E.toggleKey(L, p)} />
  );
  let control;
  if (p === "parent")
    control = (
      <Select value={L.parent || NONE} onValueChange={(x) => set(x === NONE ? "" : x)}>
        <SelectTrigger size="sm" aria-label={label} className="h-7 w-full min-w-0 text-[13px] shadow-none"><SelectValue /></SelectTrigger>
        <SelectContent>
          <SelectItem value={NONE}>Nothing</SelectItem>
          {s.doc.layers.filter((x) => !E.isUnder(x, L.id)).map((x) => <SelectItem key={x.id} value={x.id}>{x.name}</SelectItem>)}
        </SelectContent>
      </Select>
    );
  else if (p === "fillType")
    control = (
      <Select value={L.fillType} onValueChange={set}>
        <SelectTrigger size="sm" aria-label={label} className="h-7 w-full min-w-0 text-[13px] shadow-none"><SelectValue /></SelectTrigger>
        <SelectContent>{E.FILL_TYPES.map((t) => <SelectItem key={t} value={t}>{FILLS[t]}</SelectItem>)}</SelectContent>
      </Select>
    );
  else if (p === "font") { // the built-in families, the user's own, and a way to add one
    const own = [...new Set((s.doc.fonts ?? []).map((f) => f.family))].filter((x) => !E.FAMILIES[x]);
    control = <><Pick label={label} value={L.font ?? "Inter"} set={(x) => (x === UPLOAD ? fontFile.current.click() : set(x))}
      items={[...Object.keys(E.FAMILIES), ...own, ...(L.font && !E.FAMILIES[L.font] && !own.includes(L.font) ? [L.font] : [])].map((x) => [x, x]).concat([[UPLOAD, "Upload a font…"]])} />
      <input ref={fontFile} type="file" accept=".ttf,.otf,font/ttf,font/otf" hidden onChange={(e) => (E.uploadFont(L, e.target.files[0]), (e.target.value = ""))} /></>;
  }
  else if (p === "weight") {
    const ws = E.FAMILIES[L.font ?? "Inter"] ? E.weightsOf(L.font ?? "Inter") : (s.doc.fonts ?? []).filter((f) => f.family === L.font).map((f) => f.weight);
    control = <Pick label={label} value={L.weight ?? 700} set={set} items={[...new Set([...ws, L.weight ?? 700])].sort((a, b) => a - b).map((w) => [w, `${w}${{ 400: " Regular", 500: " Medium", 600: " Semibold", 700: " Bold" }[w] ?? ""}`])} />;
  }
  else if (p === "on") control = <Pick label="Drawings: as the scene, smooth, or held for 2 or 3 frames" value={L.on ?? NONE} set={(x) => set(x === NONE ? undefined : +x)} items={[[NONE, "As the scene"], [1, "Smooth"], [2, "On twos"], [3, "On threes"]]} />;
  else if (p === "flow") control = <Pick label="Auto layout direction" value={L.flow || NONE} set={(x) => set(x === NONE ? "" : x)} items={[[NONE, "Off"], ["row", "Row →"], ["col", "Column ↓"]]} />;
  else if (p === "flowAlign") control = <Pick label="Align items" value={L.flowAlign ?? "center"} set={set} items={[["start", L.flow === "row" ? "Top" : "Left"], ["center", "Centre"], ["end", L.flow === "row" ? "Bottom" : "Right"]]} />;
  else if (p === "align") control = <Pick label={label} value={L.align ?? "center"} set={set} items={E.ALIGNS.map((a) => [a, ALIGN[a]])} />;
  else if (type === "check") control = <Checkbox checked={!!L[p]} onCheckedChange={(x) => set(!!x)} aria-label={label} />;
  else if (type === "textarea") control = <LiveInput multiline value={v} onValue={set} aria-label={label} />;
  else if (type === "color") { // with colour variables: which one it follows (or none)
    const names = Object.keys(s.doc.colors ?? {}), link = L[p + "Var"];
    control = !names.length || !["fill", "stroke"].includes(p) ? <ColorInput value={v} onValue={set} label={label} /> : <div className="grid min-w-0 gap-1"><ColorInput value={v} onValue={set} label={label} />
      <div className="min-w-0"><Pick label={`${label}: colour variable`} value={link ?? NONE} set={(x) => E.linkColor(L, p, x === NONE ? "" : x)} items={[[NONE, "No variable"], ...names.map((n) => [n, `Variable: ${n}`])]} /></div></div>;
  }
  else if (p === "radius") { // one radius, or each corner (top-left, top-right, bottom-right, bottom-left)
    const each = <button type="button" onClick={() => E.setRadii(L, L.radii ? null : [v, v, v, v])} aria-pressed={!!L.radii} aria-label="Set each corner's radius" title="Each corner"
      className="grid size-7 shrink-0 place-items-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground aria-pressed:bg-accent aria-pressed:text-accent-foreground"><Scan className="size-3.5" /></button>;
    control = <div className="flex min-w-0 items-start gap-0.5">{L.radii ? <div className="grid min-w-0 flex-1 grid-cols-2 gap-0.5">{[0, 1, 3, 2].map((i) => <LiveInput key={i} number value={L.radii[i]} min={0} className="min-w-0" // laid out as the corners sit
      onValue={(x) => E.setRadii(L, L.radii.map((y, j) => (j === i ? x : y)))} aria-label={`${["Top-left", "Top-right", "Bottom-right", "Bottom-left"][i]} corner radius`} title={["Top-left", "Top-right", "Bottom-right", "Bottom-left"][i]} />)}</div>
      : <LiveInput number value={v} min={0} onValue={set} aria-label={label} />}{each}</div>;
  }
  else control = <LiveInput value={v} number={type === "number"} onValue={(x) => set(UNIT.has(p) ? Math.min(1, Math.max(0, x)) : x)} aria-label={label}
      step={UNIT.has(p) || ["scale", "sx", "sy"].includes(p) ? 0.05 : 1} min={UNIT.has(p) ? 0 : undefined} max={UNIT.has(p) ? 1 : undefined}
      valid={p === "d" ? (x) => E.PATH.test(x) : undefined} className={p === "d" ? "font-mono text-xs" : undefined} />;
  if (PAIRS.has(p))
    return (
      <div className="flex min-w-0 items-center gap-1">
        <span aria-hidden title={label} className="w-3.5 shrink-0 text-center text-xs text-muted-foreground">{SHORT[p]}</span>
        <div className="min-w-0 flex-1">{control}</div>{key || <span className="w-6 shrink-0" />}
      </div>
    );
  return (
    <div className="col-span-2 grid grid-cols-[5.5rem_minmax(0,1fr)_1.5rem] items-center gap-1">
      <span className="truncate text-xs text-muted-foreground">{label}</span>{control}{key || <span />}
    </div>
  );
}

// Text animation: an entrance and/or an exit, by letter, word or line, the text staying one editable layer
const BY = { letter: "Letter", word: "Word", line: "Line" }, ORDER = { ltr: "Left to right", rtl: "Right to left", center: "From the centre", random: "Random" }, MOVE = { "": "None", up: "Up", down: "Down", left: "Left", right: "Right" };
function TextAnimBox({ L, dur }) {
  const list = L.textAnim ?? [], set = (i, k, v, burst) => E.setTextAnim(L, list.map((a, j) => (j === i ? { ...a, [k]: v } : a)), burst && `${i}${k}`);
  const has = (d) => list.some((a) => a.dir === d), add = (a) => E.setTextAnim(L, [...list, a].sort((a, b) => (a.dir === "in" ? -1 : 1)));
  const row = (label, control) => <div className="col-span-2 grid grid-cols-[5.5rem_minmax(0,1fr)] items-center gap-1"><span className="truncate text-xs text-muted-foreground">{label}</span>{control}</div>;
  const num = (i, k, label, step, min, max) => row(label, <LiveInput number value={list[i][k]} step={step} min={min} max={max} aria-label={`${list[i].dir === "in" ? "Entrance" : "Exit"} ${label}`} onValue={(x) => set(i, k, x, true)} />);
  return (
    <div className="col-span-2 mt-2 grid grid-cols-2 gap-x-2 gap-y-1.5 border-t pt-2">
      <p className="col-span-2 text-[11px] font-medium uppercase tracking-wider text-muted-foreground">Text animation</p>
      {list.map((a, i) => (
        <fieldset key={a.dir} className="col-span-2 grid grid-cols-2 gap-x-2 gap-y-1.5 rounded-md bg-muted/40 p-2">
          <legend className="sr-only">{a.dir === "in" ? "Entrance" : "Exit"}</legend>
          <div className="col-span-2 flex items-center justify-between text-xs font-medium">{a.dir === "in" ? "Entrance" : "Exit"}
            <button type="button" onClick={() => E.setTextAnim(L, list.filter((_, j) => j !== i))} aria-label={`Remove the ${a.dir === "in" ? "entrance" : "exit"}`} className="grid size-7 place-items-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring outline-none"><X className="size-3.5" /></button></div>
          {row("By", <Pick label="Animate by" value={a.by} set={(x) => set(i, "by", x)} items={Object.entries(BY)} />)}
          {row("Order", <Pick label="Order" value={a.order} set={(x) => set(i, "order", x)} items={Object.entries(ORDER)} />)}
          {num(i, "at", "Starts at (s)", 0.1, 0)}{num(i, "dur", "Length (s)", 0.1, 0)}{num(i, "overlap", "Overlap 0–1", 0.1, 0, 1)}
          {row("Easing", <Pick label="Easing" value={a.ease} set={(x) => set(i, "ease", x)} items={[...new Set([...E.EASE_LIST, a.ease])].map((x) => [x, x])} />)}
          {row(a.dir === "in" ? "Comes from" : "Leaves", <Pick label={a.dir === "in" ? "Moves in going" : "Moves out going"} value={a.move || NONE} set={(x) => set(i, "move", x === NONE ? "" : x)} items={Object.entries(MOVE).map(([k, v]) => [k || NONE, v])} />)}
          {a.move && num(i, "distance", "Distance", 1, 0)}
          {row("Fade", <Checkbox checked={a.fade} onCheckedChange={(x) => set(i, "fade", !!x)} aria-label="Fade" className="size-5" />)}
          {num(i, "scale", "Scale from", 0.05, 0)}{num(i, "rotate", "Rotate °", 1)}{num(i, "blur", "Blur", 1, 0)}
        </fieldset>
      ))}
      {!has("in") && <Button variant="outline" size="sm" className="h-8 text-xs" onClick={() => add(E.textAnimDefault("in"))}><Plus /> Entrance</Button>}
      {!has("out") && <Button variant="outline" size="sm" className="h-8 text-xs" onClick={() => add({ ...E.textAnimDefault("out"), at: Math.max(0, +(dur - 0.8).toFixed(2)) })}><Plus /> Exit</Button>}
      {!has("in") && <Button variant="ghost" size="sm" className="col-span-2 h-8 text-xs" onClick={() => add({ ...E.textAnimDefault("in"), by: "letter", overlap: 0, move: "", ease: "linear", dur: Math.min(2, 0.06 * [...(L.text ?? "")].length) })}>Typewriter entrance</Button>}
    </div>
  );
}

// Said whenever the text isn't drawn as set: a missing font or weight, or characters no font here has.
function FontNote({ doc, L }) {
  const T = E.layoutText(doc, L), msg = [T.why && !T.loading && `${T.why}: showing ${T.used}.`, T.missing.length > 0 && `No font here has ${T.missing.join(" ")}.`].filter(Boolean).join(" ");
  return msg ? <p role="status" className="col-span-2 rounded-md bg-amber-500/10 px-2 py-1 text-xs text-amber-800 dark:text-amber-300">{msg}</p> : null;
}

// Components: make one from a layer (it and what's attached to it), or for a copy (instance), its overrides and detach.
function ComponentBox({ s, L }) {
  if (L.type === "camera") return null;
  const btn = "col-span-2 mt-1 h-7 text-xs";
  const ug = L.type === "group" && <Button variant="outline" size="sm" className={btn} onClick={() => E.ungroup(L)}><Ungroup /> Ungroup <kbd className="ml-auto text-[10px] text-muted-foreground">⇧⌘G</kbd></Button>;
  if (L.type !== "instance") return <>{ug}{L.component
    ? <div className="col-span-2 mt-1 flex items-center gap-2 rounded-md bg-primary/5 px-2 py-1.5 text-xs"><Component className="size-3.5 shrink-0 text-primary" aria-hidden /><span className="flex-1">Main component: its copies follow every change</span><Button variant="ghost" size="sm" className="h-6 px-2 text-xs" onClick={() => E.unmakeComponent(L)}>Unmake</Button></div>
    : <Button variant="outline" size="sm" className={btn} onClick={() => E.makeComponent(L)}><Component /> Make component</Button>}</>;
  const C = s.doc.components?.[L.component], main = s.doc.layers.find((x) => x.component === L.component && x.type !== "instance");
  if (!C) return <p className="col-span-2 text-xs text-muted-foreground">This copy's component is missing.</p>;
  const variants = E.variantsOf(s.doc, L.component), props = variants.every(([, c]) => E.variantProps(c.name)) && E.variantProps(C.name), o = L.overrides ?? {}, drawn = (c) => c.type === "text" || ["rect", "ellipse", "path"].includes(c.type);
  const parts = C.layers.flatMap((c) => drawn(c) ? [c] : c.type === "instance" ? (s.doc.components?.[c.component]?.layers ?? []).filter(drawn).map((p) => ({ ...p, ...c.overrides?.[p.id], id: `${c.id}/${p.id}`, name: `${c.name} › ${p.name}` })) : []); // with the parts of copies inside it (a card's button label)
  return <>
    <p className="col-span-2 mt-1 flex items-center gap-1.5 text-xs text-muted-foreground"><Component className="size-3.5 text-primary" aria-hidden /> Copy of <span className="font-medium text-foreground">{props ? C.name.split(" / ")[0] : C.name}</span>: overrides</p>
    {variants.length > 1 && (props ? Object.keys(props).map((k) => (
      <div key={k} className="col-span-2 grid grid-cols-[5.5rem_minmax(0,1fr)] items-center gap-1">
        <span className="truncate text-xs text-muted-foreground">{k}</span>
        <Pick label={`Variant: ${k}`} value={props[k]} set={(v) => { const id = E.pickVariant(s.doc, L.component, k, v); id && E.setVariant(L, id); }} items={[...new Set(variants.map(([, c]) => E.variantProps(c.name)?.[k]).filter(Boolean))].map((v) => [v, v])} />
      </div>))
    : <div className="col-span-2 grid grid-cols-[5.5rem_minmax(0,1fr)] items-center gap-1">
      <span className="text-xs text-muted-foreground">Variant</span>
      <Pick label="Variant" value={L.component} set={(v) => E.setVariant(L, v)} items={variants.map(([id, c]) => [id, c.name.split(" / ").slice(1).join(" / ")])} />
    </div>)}
    <div className="col-span-2 grid grid-cols-[5.5rem_minmax(0,1fr)_auto] items-center gap-1" title="Delays this copy's motion (seconds): stagger copies, e.g. 0, 0.1, 0.2">
      <span className="text-xs text-muted-foreground">Starts at</span>
      <LiveInput number value={L.start ?? 0} onValue={(v) => E.setProp(L, "start", Math.min(60, Math.max(-60, v)))} aria-label="Starts at (seconds)" step="0.05" />
      <span className="text-xs text-muted-foreground">s</span>
    </div>
    <div className="col-span-2 grid grid-cols-[5.5rem_minmax(0,1fr)_auto] items-center gap-1" title="Show the component frozen at this moment of its motion (empty: it plays), e.g. a logo in a nav">
      <span className="text-xs text-muted-foreground">Stops at</span>
      <Input type="number" step="0.1" min="0" placeholder="plays" value={L.still ?? ""} onChange={(e) => E.setStill(L, e.target.value)} aria-label="Stops at (seconds: plays its motion until then, then holds; empty plays it all)" className="h-7 rounded-md px-2 text-[13px] shadow-none md:text-[13px]" />
      <span className="text-xs text-muted-foreground">s</span>
    </div>
    {parts.map((c) => (
      <div key={c.id} className="col-span-2 grid grid-cols-[5.5rem_minmax(0,1fr)] items-center gap-1">
        <span className="truncate text-xs text-muted-foreground">{c.name}</span>
        {c.type === "text" ? <LiveInput value={o[c.id]?.text ?? c.text} onValue={(v) => E.setOverride(L, c.id, "text", v)} aria-label={`${c.name} text`} />
          : <ColorInput value={o[c.id]?.fill ?? c.fill} onValue={(v) => E.setOverride(L, c.id, "fill", v)} label={`${c.name} colour`} />}
      </div>))}
    <div className="col-span-2 mt-1 flex gap-1">
      {main && <Button variant="outline" size="sm" className="h-7 flex-1 text-xs" onClick={() => E.select(main.id)}>Edit main</Button>}
      <Button variant="outline" size="sm" className="h-7 flex-1 text-xs" onClick={() => E.detach(L)}>Detach</Button>
    </div>
  </>;
}

// Nothing selected: the frame itself, like Figma: its name, size (any, or a preset) and background.
function FramePanel({ s }) {
  const r = s.scenes.find((x) => x.id === s.sceneId), d = s.doc, preset = E.SIZES.findIndex(([, w, h]) => w === d.w && h === d.h);
  const Row = ({ label, children }) => <div className="col-span-2 grid grid-cols-[5.5rem_minmax(0,1fr)] items-center gap-1"><span className="text-xs text-muted-foreground">{label}</span>{children}</div>;
  return (
    <div className="space-y-4 px-3 pb-4">
      <fieldset className="grid grid-cols-2 gap-x-2 gap-y-1.5">
        <legend className="mb-1.5 text-[11px] font-medium uppercase tracking-wider text-muted-foreground">Frame</legend>
        <Row label="Name"><button type="button" onClick={() => r && E.renameScene(r)} className="h-7 truncate rounded-md border px-2 text-left text-[13px] hover:bg-muted">{r?.name ?? "Frame"}</button></Row>
        <Row label="Size"><Pick label="Size preset" value={preset < 0 ? "custom" : preset} set={(i) => i !== "custom" && E.setSize(E.SIZES[+i])}
          items={[...(preset < 0 ? [["custom", "Custom"]] : []), ...E.SIZES.map(([n, w, h], i) => [i, `${n} ${w}×${h}`])]} /></Row>
        <div className="flex min-w-0 items-center gap-1"><span aria-hidden className="w-3.5 text-center text-xs text-muted-foreground">W</span><LiveInput number value={d.w} onValue={(v) => E.setFrame("w", v)} aria-label="Frame width" /></div>
        <div className="flex min-w-0 items-center gap-1"><span aria-hidden className="w-3.5 text-center text-xs text-muted-foreground">H</span><LiveInput number value={d.h} onValue={(v) => E.setFrame("h", v)} aria-label="Frame height" /></div>
        <Row label="Page height"><LiveInput number value={d.ch ?? 0} onValue={(v) => E.setFrame("ch", v)} aria-label="Page height: taller than the frame makes it scroll" title="Taller than H makes it a scrolling page (0: no scrolling)" /></Row>
        {d.ch > d.h && <p className="col-span-2 text-xs text-muted-foreground">Scrolls with the Scroll camera's Y keys. Paused, you see the whole page; playing, the screen. Set the nav to Ignore camera to keep it on top.</p>}
        <Row label="Background"><ColorInput value={d.bg} onValue={(v) => E.setFrame("bg", v)} label="Frame background" /></Row>
      </fieldset>
      <fieldset className="grid gap-1.5">
        <legend className="mb-1.5 flex w-full items-center text-[11px] font-medium uppercase tracking-wider text-muted-foreground"><span className="flex-1">Colours</span>
          <Button variant="ghost" size="icon-sm" className="-mr-1 size-6" aria-label="Add a colour variable" title="Add a colour" onClick={E.addColor}><Plus /></Button></legend>
        {Object.entries(d.colors ?? {}).map(([n, c]) => (
          <div key={n} className="grid grid-cols-[5.5rem_minmax(0,1fr)_1.5rem] items-center gap-1">
            <span className="truncate text-xs text-muted-foreground" title={n}>{n}</span><ColorInput value={c} onValue={(v) => E.setColor(n, v)} label={`Colour ${n}`} />
            <button type="button" onClick={() => E.removeColor(n)} aria-label={`Remove colour ${n}`} title="Remove (its layers keep the colour)" className="grid size-6 place-items-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground"><X className="size-3.5" /></button>
          </div>))}
        {!Object.keys(d.colors ?? {}).length && <p className="flex items-start gap-2 text-xs text-muted-foreground"><Palette className="mt-0.5 size-3.5 shrink-0 opacity-60" aria-hidden />Named colours: link a layer's fill or stroke to one, and changing it repaints them all.</p>}
      </fieldset>
      <p className="flex items-start gap-2 text-xs text-muted-foreground"><MousePointer2 className="mt-0.5 size-3.5 shrink-0 opacity-60" aria-hidden />Select a layer to edit it. The ◆ next to a property adds a keyframe at the playhead.</p>
    </div>
  );
}

export function Inspector({ s }) {
  const L = s.cur;
  if (s.more.length) return ( // several selected: what you can do with them together
    <section aria-labelledby="insp-h" className="flex min-h-0 flex-1 flex-col px-3 py-3">
      <h2 id="insp-h" className="mb-2 text-sm font-medium">{s.more.length + 1} layers selected</h2>
      <p className="mb-3 text-xs text-muted-foreground">Drag any of them to move them together. Shift-click adds or takes one away.</p>
      <div className="grid gap-1.5">
        <Button variant="outline" size="sm" className="justify-start" onClick={E.group}><Group /> Group <kbd className="ml-auto text-[10px] text-muted-foreground">⌘G</kbd></Button>
        <Button variant="outline" size="sm" className="justify-start" onClick={E.componentFromSelection}><Component /> Make component <kbd className="ml-auto text-[10px] text-muted-foreground">⌥⌘K</kbd></Button>
        <Button variant="outline" size="sm" className="justify-start text-destructive" onClick={() => E.remove(L)}><Trash2 /> Delete all</Button>
      </div>
    </section>
  );
  return (
    <section aria-labelledby="insp-h" className="flex min-h-0 flex-1 flex-col">
      <h2 id="insp-h" className="flex h-10 shrink-0 items-center px-3 text-xs font-medium text-muted-foreground"><span className="flex-1 truncate">{L ? L.name : "Inspector"}</span>
        {L && <DropdownMenu>
          <DropdownMenuTrigger asChild><Button variant="ghost" size="sm" className="-mr-2 h-7 text-xs"><Atom /> Physics</Button></DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-72">
            <DropdownMenuLabel className="text-xs font-normal text-muted-foreground">Simulate, then bake into keyframes (Undo takes it back)</DropdownMenuLabel>
            {Object.entries(E.SIMS).map(([k, about]) => (
              <DropdownMenuItem key={k} disabled={k === "follow" ? !L.parent : k === "drop" ? !!L.parent : false} onSelect={() => E.simulateCur(k)} className="flex-col items-start gap-0.5">
                <span className="font-medium">{{ drop: "Drop and bounce", follow: "Follow-through (spring)", settle: "Settle (spring)", sway: "Sway (pendulum)" }[k]}</span>
                <span className="text-xs text-muted-foreground">{about.split(/[.:]/)[0].replace(/^\w/, (c) => c.toUpperCase())}.</span>
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>}
      </h2>
      <ScrollArea className="min-h-0 flex-1">
        {!L ? <FramePanel s={s} /> : (
          <div className="space-y-4 px-3 pb-4">
            {GROUPS.map(([title, ps]) => {
              const fs = ps.map((p) => E.FIELDS.find((f) => f[0] === p)).filter((f) => f && (!f[3] || E.ONLY[f[3]](L)));
              return !fs.length ? null : (
                <fieldset key={title} className="grid grid-cols-2 gap-x-2 gap-y-1.5">
                  <legend className="mb-1.5 text-[11px] font-medium uppercase tracking-wider text-muted-foreground">{title}</legend>
                  {fs.map((f) => <Field key={f[0]} s={s} L={L} f={f} />)}
                  {title === "Text" && <FontNote doc={s.doc} L={L} />}
                  {title === "Text" && <TextAnimBox L={L} dur={s.doc.duration} />}
                  {title === "Layer" && <ComponentBox s={s} L={L} />}
                  {title === "Layer" && L.type === "path" && (
                    <Button variant={s.editing ? "secondary" : "outline"} size="sm" className="col-span-2 mt-1 h-7 text-xs" onClick={() => (s.editing ? E.stopEditing() : E.editPoints(L))}>
                      <Spline /> {s.editing ? "Done editing points" : "Edit points"}
                    </Button>
                  )}
                  {title === "Layer" && (L.type === "rect" || L.type === "ellipse") && (
                    <Button variant="outline" size="sm" className="col-span-2 mt-1 h-7 text-xs" onClick={() => E.convertToPath(L)}><Spline /> Convert to path</Button>
                  )}
                </fieldset>
              );
            })}
          </div>
        )}
      </ScrollArea>
    </section>
  );
}
