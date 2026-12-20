import { Atom } from "lucide-react";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { MousePointer2, Spline } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import * as E from "@/engine";
import { ColorInput, KeyButton, LiveInput } from "./fields";

const GROUPS = [["Layer", ["name", "parent", "text", "size", "d"]], ["Transform", ["x", "y", "w", "h", "rotation", "scale", "sx", "sy", "rx", "ry", "z", "px", "py", "opacity"]], ["Appearance", ["fillType", "fill", "fill2", "angle", "stroke", "strokeWidth", "radius", "blur"]]];
const PAIRS = new Set(["x", "y", "w", "h", "rotation", "scale", "sx", "sy", "rx", "ry"]); // short numbers sit two to a row
const SHORT = { x: "X", y: "Y", w: "W", h: "H", rotation: "°", scale: "×", sx: "↔", sy: "↕" };
const FILLS = { solid: "Solid", linear: "Linear gradient", radial: "Radial gradient", none: "None (outline only)" };
const NONE = "__none";

function Field({ s, L, f }) {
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
  else if (type === "color") control = <ColorInput value={v} onValue={set} label={label} />;
  else control = <LiveInput value={v} number={type === "number"} onValue={(x) => set(p === "opacity" ? Math.min(1, Math.max(0, x)) : x)} aria-label={label}
      step={["opacity", "scale", "sx", "sy"].includes(p) ? 0.05 : 1} min={p === "opacity" ? 0 : undefined} max={p === "opacity" ? 1 : undefined}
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

export function Inspector({ s }) {
  const L = s.cur;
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
        {!L ? (
          <div className="flex flex-col items-center gap-2 px-6 py-10 text-center text-sm text-muted-foreground">
            <MousePointer2 className="size-5 opacity-60" aria-hidden />
            Select a layer to edit it. The ◆ next to a property adds a keyframe at the playhead.
          </div>
        ) : (
          <div className="space-y-4 px-3 pb-4">
            {GROUPS.map(([title, ps]) => {
              const fs = ps.map((p) => E.FIELDS.find((f) => f[0] === p)).filter((f) => f && (!f[3] || E.ONLY[f[3]](L)));
              return !fs.length ? null : (
                <fieldset key={title} className="grid grid-cols-2 gap-x-2 gap-y-1.5">
                  <legend className="mb-1.5 text-[11px] font-medium uppercase tracking-wider text-muted-foreground">{title}</legend>
                  {fs.map((f) => <Field key={f[0]} s={s} L={L} f={f} />)}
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
