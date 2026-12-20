import { useEffect, useState } from "react";
import { Dialog } from "radix-ui";
import { Copy, LogOut, Sparkles, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import * as E from "@/engine";

const MCP = "https://onionskin.studio/mcp";
const H = ({ children }) => <h3 className="mb-1 text-sm font-medium">{children}</h3>;

// Account, the agent's on/off, and connecting Onionskin to other AI apps: kept out of the studio until you need them.
export function Settings({ s, open, onOpenChange }) {
  const [apps, setApps] = useState([]), load = () => E.connectedApps().then(setApps);
  useEffect(() => { if (open) load(); }, [open]);
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/30" />
        <Dialog.Content className="fixed left-1/2 top-1/2 z-50 max-h-[90vh] w-[min(28rem,calc(100vw-2rem))] -translate-1/2 overflow-y-auto rounded-xl border bg-card p-5 shadow-xl">
          <Dialog.Title className="text-base font-semibold">Settings</Dialog.Title>
          <Dialog.Description className="mb-4 text-xs text-muted-foreground">Signed in as {s.user?.email}</Dialog.Description>
          <Dialog.Close asChild><Button variant="ghost" size="icon-sm" aria-label="Close" className="absolute right-3 top-3"><X /></Button></Dialog.Close>

          <section className="border-t py-4">
            <H><Sparkles className="mr-1.5 inline size-3.5 text-primary" aria-hidden />Animation director</H>
            <p className="mb-3 text-xs leading-relaxed text-muted-foreground">
              {s.agentOn ? "On. It answers in the chat bar and runs on your own Claude account." : "Off. Turn it on to get critiques and animate by asking; it runs on your own Claude account and setup takes a couple of minutes."}
            </p>
            {s.agentOn
              ? <Button variant="outline" size="sm" onClick={() => confirm("Turn off the agent? This deletes its chat history and sign-ins; turning it on again starts fresh.") && E.turnOff()}>Turn off the agent</Button>
              : <Button size="sm" onClick={() => (onOpenChange(false), E.turnOn())}><Sparkles /> Turn on the agent</Button>}
          </section>

          <section className="border-t py-4">
            <H>Use Onionskin from Claude, ChatGPT or Cursor</H>
            <p className="mb-3 text-xs leading-relaxed text-muted-foreground">Add this as a custom connector (MCP server) in the app's settings, then sign in when it asks. It can open, edit and render your scenes. Connect as many apps and computers as you like.</p>
            <div className="flex items-center gap-1 rounded-md border bg-muted/50 py-0.5 pl-3 pr-0.5">
              <code className="flex-1 truncate text-xs">{MCP}</code>
              <Button variant="ghost" size="icon-sm" aria-label="Copy the connector URL" onClick={() => navigator.clipboard.writeText(MCP).then(() => toast("Copied"))}><Copy /></Button>
            </div>
            {!!apps.length && <>
              <h4 className="mb-1 mt-4 text-xs font-medium text-muted-foreground">Connected apps</h4>
              <ul className="divide-y rounded-md border">
                {apps.map((a) => (
                  <li key={a.name} className="flex items-center gap-2 py-1 pl-3 pr-1 text-sm">
                    <span className="min-w-0 flex-1 truncate">{a.name}{a.keys > 1 && <span className="text-muted-foreground"> · {a.keys} sign-ins</span>}</span>
                    <Button variant="ghost" size="sm" onClick={() => confirm(`Disconnect ${a.name}? Everywhere it's signed in will have to sign in again.`) && E.disconnectApp(a.name).then(load)}>Disconnect</Button>
                  </li>
                ))}
              </ul>
            </>}
          </section>

          <section className="border-t pt-4">
            <Button variant="ghost" size="sm" className="-ml-2" onClick={E.signOut}><LogOut /> Sign out</Button>
          </section>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
