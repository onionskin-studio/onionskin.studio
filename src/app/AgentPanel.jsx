import { LogOut, Plus, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import * as E from "@/engine";
import { Tip } from "./Tip";

export function AgentPanel({ s }) {
  if (!s.user) return null;
  return (
    <section aria-labelledby="agent-h" className="shrink-0 border-t p-3">
      <h2 id="agent-h" className="mb-2 flex items-center gap-1.5 text-xs font-medium text-muted-foreground"><Sparkles className="size-3.5 text-primary" aria-hidden /> Animation director</h2>
      <div className="mb-3 flex items-center gap-1">
        <Select value={s.sceneId ?? undefined} onValueChange={E.openScene}>
          <SelectTrigger size="sm" aria-label="Scene" className="h-8 min-w-0 flex-1 text-[13px] shadow-none"><SelectValue placeholder="Scene" /></SelectTrigger>
          <SelectContent>{s.scenes.map((r) => <SelectItem key={r.id} value={r.id}>{r.name}</SelectItem>)}</SelectContent>
        </Select>
        <Tip label="New scene"><Button variant="ghost" size="icon-sm" aria-label="New scene" onClick={() => E.newScene(prompt("Name the new scene", "Untitled"))}><Plus /></Button></Tip>
        <Tip label="Sign out"><Button variant="ghost" size="icon-sm" aria-label="Sign out" onClick={E.signOut}><LogOut /></Button></Tip>
      </div>
      <p className="mb-2.5 text-xs leading-relaxed text-muted-foreground">
        {s.agentOn ? "Your agent is on. Ask it in the chat bar for a critique, or to animate something for you." : "Turn on the agent to get critiques. It runs on your own Claude account; setup takes a couple of minutes."}
      </p>
      {s.agentOn
        ? <Button variant="outline" size="sm" className="w-full" onClick={() => confirm("Turn off the agent? This deletes its chat history and sign-ins; turning it on again starts fresh.") && E.turnOff()}>Turn off the agent</Button>
        : <Button size="sm" className="w-full" onClick={E.turnOn}><Sparkles /> Turn on the agent</Button>}
    </section>
  );
}
