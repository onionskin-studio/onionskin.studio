import { useEffect, useState } from "react";
import { Check, Copy, ExternalLink } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import * as E from "@/engine";

// Claude's own install link: it opens "Add custom connector" filled in, for them to confirm.
const ADD = "https://claude.ai/customize/connectors?modal=add-custom-connector&connectorName=Onionskin&connectorUrl=" + encodeURIComponent("https://onionskin.studio/mcp");
const prompt = (who, kind, ref) => `Use the Onionskin connector to make an animated ${kind} for ${who}.

First ask me who it's from, and two or three quick questions about ${who}: what they look like, what they love, what we do together.
${ref ? `
Match the quality and mood of this card, but draw a new scene for ${who}, without its people, names or logo: ${ref} (use it with set_reference).
` : ""}
Keep the words to three short lines: "To ${who}", the greeting, and who it's from. Name the scene with the greeting and ${who}'s name.

Read Onionskin's guides before you draw. Improve the drawing until every critique_design score is 8 or more, then animate it, critique the motion and run check_playback. When it's ready, give me the share_link.`;

const Step = ({ n, title, children }) => (
  <li className="flex gap-3 border-t py-5 first:border-t-0">
    <span aria-hidden className="grid size-6 shrink-0 place-items-center rounded-full bg-accent text-xs font-semibold text-accent-foreground">{n}</span>
    <div className="min-w-0 flex-1"><h2 className="mb-2 font-medium">{title}</h2>{children}</div>
  </li>
);

// /app?make=<share slug>: where "Make your own card" on a shared card leads. Their own Claude makes it, so there's nothing to learn here first.
export function Make({ s }) {
  const [who, setWho] = useState(""), [added, setAdded] = useState(false), { link } = s, here = link && !link.gone;
  const text = prompt(who.trim() || "my friend", E.cardKind(link?.name) ?? "greeting card", here && `${location.origin}/og/${s.making}.png`);
  const copy = () => navigator.clipboard.writeText(text).then(() => toast("Copied"), () => toast("Couldn't copy: select the text and copy it"));
  useEffect(() => { document.title = "Make your own card · onionskin.studio"; }, []);
  useEffect(() => { // ticks step 2 when they come back from Claude
    if (!s.user) return;
    const look = () => E.connectedApps().then((l) => setAdded(l.some((a) => /^oauth:claude(?! code)/i.test(a.name))));
    look(), addEventListener("focus", look), document.addEventListener("visibilitychange", look);
    return () => { removeEventListener("focus", look), document.removeEventListener("visibilitychange", look); };
  }, [s.user]);
  return (
    <div className="h-full overflow-y-auto">
      <header className="flex h-14 items-center justify-between border-b bg-card px-4">
        <a href="/" aria-label="onionskin.studio home" className="flex h-11 items-center gap-2 text-sm font-semibold tracking-tight"><img src="/mark.svg" alt="" className="mark size-5" /><span>onionskin<span className="font-medium text-muted-foreground">.studio</span></span></a>
        <Button asChild variant="ghost" className="h-11"><a href="/app">Your files</a></Button>
      </header>
      <main className="mx-auto max-w-xl px-4 pb-36 pt-6">
        {here && <img src={`/og/${s.making}.png`} alt={link.name} width="1200" height="630" className="mb-6 h-auto w-full rounded-xl border bg-muted" />}
        <h1 className="text-2xl font-semibold tracking-tight">Make your own card</h1>
        <p className="mt-1 text-muted-foreground">Claude draws and animates it. You answer a few questions.</p>
        <ol className="mt-5 rounded-xl border bg-card px-4 sm:px-5">
          <Step n="1" title={<label htmlFor="who">Who is it for?</label>}>
            <Input id="who" value={who} onChange={(e) => setWho(e.target.value)} maxLength={40} autoComplete="off" placeholder="Their first name" className="h-11 md:text-base" />
          </Step>
          <Step n="2" title="Add Onionskin to Claude">
            <p className="mb-3 text-sm text-muted-foreground">Confirm it in Claude, then press Connect and Allow. Claude's free plan works. On a work account, an admin may have to add it.</p>
            <div role="status">{added && <p className="mb-3 flex items-center gap-2 text-sm font-medium"><Check className="size-4 text-primary" aria-hidden /> Claude is connected</p>}</div>
            <Button asChild variant={added ? "outline" : "default"} className="h-11"><a href={ADD} target="_blank" rel="noopener">{added ? "Add it again" : "Add to Claude"} <ExternalLink aria-hidden /><span className="sr-only">(opens a new tab)</span></a></Button>
          </Step>
          <Step n="3" title="Send Claude this">
            <p tabIndex={0} role="group" aria-label="The prompt for Claude" className="mb-3 max-h-56 select-text overflow-y-auto whitespace-pre-wrap break-words rounded-md border bg-muted/50 p-3 text-sm leading-relaxed">{text}</p>
            <div className="flex flex-wrap gap-2">
              <Button asChild className="h-11"><a href={"https://claude.ai/new?q=" + encodeURIComponent(text)} target="_blank" rel="noopener" onClick={copy}>Copy and open Claude <ExternalLink aria-hidden /><span className="sr-only">(opens a new tab)</span></a></Button>
              <Button variant="outline" className="h-11" onClick={copy}><Copy /> Copy</Button>
            </div>
            <p className="mt-3 text-sm text-muted-foreground">If the message box is empty, paste it in. If Claude can't find Onionskin, press +, then Connectors, and switch it on.</p>
          </Step>
        </ol>
        <div className="mt-3 flex flex-wrap gap-x-5 text-sm [&>a]:flex [&>a]:h-11 [&>a]:items-center [&>a]:underline [&>a]:underline-offset-4">
          {here && <a href="/app" onClick={E.remix}>Edit a copy of this card yourself</a>}
          <a href="/docs#setup">Use ChatGPT or Cursor instead</a>
        </div>
      </main>
    </div>
  );
}
