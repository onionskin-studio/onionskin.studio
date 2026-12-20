import { ContextMenu as M } from "radix-ui";
import { Component, Group, Ungroup, Trash2 } from "lucide-react";
import * as E from "@/engine";

// Right-click on the canvas or a layer: what you can do with the selection
const item = "flex cursor-default select-none items-center gap-2 rounded-sm px-2 py-1.5 text-sm outline-none data-[highlighted]:bg-accent data-[disabled]:opacity-50 [&_svg]:size-4 [&_svg]:text-muted-foreground";
export function LayerMenu({ s, children }) {
  const L = s.cur, many = s.more.length > 0;
  return (
    <M.Root modal={false}>
      <M.Trigger asChild>{children}</M.Trigger>
      <M.Portal>
        {L && <M.Content className="z-50 min-w-48 rounded-md border bg-popover p-1 text-popover-foreground shadow-md">
          <M.Item className={item} onSelect={E.group}><Group /> Group <kbd className="ml-auto text-xs text-muted-foreground">⌘G</kbd></M.Item>
          {!many && L.type === "group" && <M.Item className={item} onSelect={() => E.ungroup()}><Ungroup /> Ungroup <kbd className="ml-auto text-xs text-muted-foreground">⇧⌘G</kbd></M.Item>}
          <M.Item className={item} disabled={!many && (!!L.component || L.type === "instance")} onSelect={E.componentFromSelection}><Component /> Make component <kbd className="ml-auto text-xs text-muted-foreground">⌥⌘K</kbd></M.Item>
          <M.Separator className="-mx-1 my-1 h-px bg-border" />
          <M.Item className={item + " text-destructive [&_svg]:text-destructive"} onSelect={() => E.remove(L)}><Trash2 /> {many ? "Delete all" : "Delete"} <kbd className="ml-auto text-xs text-muted-foreground">⌫</kbd></M.Item>
        </M.Content>}
      </M.Portal>
    </M.Root>
  );
}
