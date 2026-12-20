import { useState } from "react";
import { Diamond } from "lucide-react";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

const round = (v) => Math.round(v * 100) / 100;

// An input that keeps what you're typing while focused and shows the live value otherwise (it changes as the playhead moves).
export function LiveInput({ value, onValue, valid = () => true, number, multiline, className, ...rest }) {
  const [txt, setTxt] = useState(null), shown = number ? String(round(+value || 0)) : (value ?? "");
  const ok = txt === null || valid(txt);
  const props = { ...rest, value: txt ?? shown, "aria-invalid": !ok || undefined, onFocus: () => setTxt(shown), onBlur: () => setTxt(null),
    onChange: (e) => {
      const t = e.target.value;
      setTxt(t);
      if (number) { const v = +t; if (t !== "" && Number.isFinite(v)) onValue(v); }
      else if (valid(t)) onValue(t);
    } };
  if (multiline) return <textarea {...props} rows={Math.min(6, Math.max(2, String(props.value).split("\n").length))} className={cn("w-full resize-y rounded-md border bg-transparent px-2 py-1 text-[13px] outline-none focus-visible:ring-2 focus-visible:ring-ring/50", className)} />; // Enter makes a new line
  return <Input {...props} type={number ? "number" : "text"} className={cn("h-7 rounded-md px-2 text-[13px] shadow-none md:text-[13px]", number && "tabular-nums", className)} />;
}

export function KeyButton({ on, animated, label, onClick }) {
  return (
    <button type="button" onClick={onClick} aria-pressed={on} aria-label={label} title={label}
      className={cn("grid size-6 shrink-0 place-items-center rounded-md text-muted-foreground/50 outline-none hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring",
        animated && "text-primary/60", on && "text-primary")}>
      <Diamond className={cn("size-3", on && "fill-current")} />
    </button>
  );
}

export function ColorInput({ value, onValue, label }) {
  return (
    <label className="flex h-7 min-w-0 flex-1 items-center gap-2 rounded-md border border-input bg-transparent px-1 text-[13px] focus-within:ring-2 focus-within:ring-ring/50">
      <span className="relative size-5 shrink-0 overflow-hidden rounded-[4px] ring-1 ring-black/10" style={{ background: value }}>
        <input type="color" value={value} onChange={(e) => onValue(e.target.value)} aria-label={label} className="absolute inset-0 size-full cursor-pointer opacity-0" />
      </span>
      <span className="font-mono text-xs uppercase text-muted-foreground">{value}</span>
    </label>
  );
}
