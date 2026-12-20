import { Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import * as E from "@/engine";

export function AgentPanel({ s }) {
  if (!s.user) return null;
  return (
    <section aria-labelledby="agent-h" className="shrink-0 border-t p-3">
      <h2 id="agent-h" className="mb-2 flex items-center gap-1.5 text-xs font-medium text-muted-foreground"><Sparkles className="size-3.5 text-primary" aria-hidden /> Animation director</h2>
      <p className="mb-2.5 text-xs leading-relaxed text-muted-foreground">
        {s.agentOn ? "Your agent is on. Ask it in the chat bar for a critique, or to animate something for you." : "Turn on the agent to get critiques. It runs on your own Claude account; setup takes a couple of minutes."}
      </p>
      {s.agentOn
        ? <Button variant="outline" size="sm" className="w-full" onClick={() => confirm("Turn off the agent? This deletes its chat history and sign-ins; turning it on again starts fresh.") && E.turnOff()}>Turn off the agent</Button>
        : <Button size="sm" className="w-full" onClick={E.turnOn}><Sparkles /> Turn on the agent</Button>}
    </section>
  );
}
