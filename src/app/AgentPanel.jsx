import { Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import * as E from "@/engine";

export function AgentPanel({ s }) {
  if (!s.user || s.agentOn !== false) return null; // once it's on, the chat bar is the agent; turning it off lives in Settings
  return (
    <section aria-labelledby="agent-h" className="shrink-0 border-t p-3">
      <h2 id="agent-h" className="mb-2 flex items-center gap-1.5 text-xs font-medium text-muted-foreground"><Sparkles className="size-3.5 text-primary" aria-hidden /> Animate by asking</h2>
      <p className="mb-2.5 text-xs leading-relaxed text-muted-foreground">
        Connect Claude, Muse, ChatGPT or Cursor and say what you want. Its changes show up here as it works.
      </p>
      <div className="flex flex-wrap gap-2 [&>*]:flex-1 sm:[&>*]:flex-none md:[aside_&>*]:flex-1">
        <Button asChild size="sm"><a href="/start"><Sparkles /> Use your own AI</a></Button>
        <Button size="sm" variant="outline" onClick={E.turnOn}>Set up a chat here</Button>
      </div>
    </section>
  );
}
