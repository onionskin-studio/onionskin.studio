import { Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import * as E from "@/engine";

export function AgentPanel({ s }) {
  if (!s.user || s.agentOn !== false) return null; // once it's on, the chat bar is the agent; turning it off lives in Settings
  return (
    <section aria-labelledby="agent-h" className="shrink-0 border-t p-3">
      <h2 id="agent-h" className="mb-2 flex items-center gap-1.5 text-xs font-medium text-muted-foreground"><Sparkles className="size-3.5 text-primary" aria-hidden /> Animation director</h2>
      <p className="mb-2.5 text-xs leading-relaxed text-muted-foreground">
        Turn on the agent to get critiques and animate by asking. It runs on your own Claude account; setup takes a couple of minutes.
      </p>
      <Button size="sm" className="w-full" onClick={E.turnOn}><Sparkles /> Turn on the agent</Button>
    </section>
  );
}
