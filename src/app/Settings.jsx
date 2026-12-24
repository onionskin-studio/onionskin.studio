import { useEffect, useState } from "react";
import { Copy, Plus, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import * as E from "@/engine";

const MCP = "https://onionskin.studio/mcp";
const H = ({ children }) => <h3 className="mb-1 text-sm font-medium">{children}</h3>;

// /settings: account, the agent's on/off, and connecting Onionskin to other AI apps, kept out of the studio until you need them.
export function Settings({ s }) {
  const [apps, setApps] = useState([]), [tok, setTok] = useState(null), load = () => E.connectedApps().then(setApps);
  const label = (n) => n.replace(/^(oauth|token):/, ""), make = async () => {
    const n = (await E.askFor("Name the token (where you'll use it, e.g. my-laptop)", "", { ok: "Create" }))?.trim().replace(/[^\w .-]/g, "").slice(0, 40);
    if (!n) return;
    if (apps.some((a) => a.name === `token:${n}`) && !(await E.sure(`Replace the token "${n}"? The old one stops working.`, { ok: "Replace", danger: true }))) return;
    const t = await E.newToken(n);
    if (t) setTok(t), load();
  };
  useEffect(() => { if (s.user) load(); }, [s.user]);
  const apps_ = apps.filter((a) => a.name.startsWith("oauth:")), tokens = apps.filter((a) => !a.name.startsWith("oauth:"));
  return (
    <main className="min-h-0 overflow-y-auto px-4 pb-36 pt-6 sm:px-8">
      <div className="mx-auto max-w-xl">
        <h2 className="text-xl font-semibold tracking-tight">Settings</h2>
        <p className="mb-6 text-sm text-muted-foreground">Signed in as {s.user?.email ?? "…"}</p>
        <div className="rounded-xl border bg-card px-5 [&>section:first-child]:border-t-0">
          <section className="border-t py-4">
            <H>Use Onionskin from your own AI</H>
            <p className="mb-3 text-xs leading-relaxed text-muted-foreground">Claude, Muse, ChatGPT, Cursor or any agent that uses MCP can open, edit and render your scenes. Connect as many apps and computers as you like.</p>
            <Button asChild size="sm" className="mb-3"><a href="/start"><Sparkles /> Connect your AI</a></Button>
            <p className="mb-1.5 text-xs text-muted-foreground">Or add this address yourself, as a custom connector (MCP server):</p>
            <div className="flex items-center gap-1 rounded-md border bg-muted/50 py-0.5 pl-3 pr-0.5">
              <code className="flex-1 truncate text-xs">{MCP}</code>
              <Button variant="ghost" size="icon-sm" aria-label="Copy the connector URL" onClick={() => navigator.clipboard.writeText(MCP).then(() => toast("Copied"))}><Copy /></Button>
            </div>
            {!!apps_.length && <>
              <h4 className="mb-1 mt-4 text-xs font-medium text-muted-foreground">Connected apps</h4>
              <Keys list={apps_} label={label} load={load} what="app" />
            </>}
          </section>

          <section className="border-t py-4">
            <H><Sparkles className="mr-1.5 inline size-3.5 text-primary" aria-hidden />Chat inside the studio</H>
            <p className="mb-3 text-xs leading-relaxed text-muted-foreground">
              {s.agentOn ? "On. It answers in the chat bar and runs on your own Claude account." : "Off. Turn it on to ask for critiques and animation without leaving the studio. It runs on your own Claude account and needs a Fly.io account."}
            </p>
            {s.agentOn
              ? <Button variant="outline" size="sm" onClick={async () => (await E.sure("Turn off the agent? This deletes its chat history and sign-ins; turning it on again starts fresh.", { ok: "Turn off", danger: true })) && E.turnOff()}>Turn off the agent</Button>
              : <Button size="sm" variant="outline" onClick={E.turnOn}><Sparkles /> Turn on the agent</Button>}
          </section>

          <section className="border-t py-4">
            <H>Personal access tokens</H>
            <p className="mb-3 text-xs leading-relaxed text-muted-foreground">For scripts and tools that can't sign in: send it as <code>Authorization: Bearer &lt;token&gt;</code> to the URL above. It acts as you, so keep it secret.</p>
            {tok && <div className="mb-3 rounded-md border border-primary/40 bg-primary/5 p-2.5">
              <p className="mb-1.5 text-xs font-medium">Copy it now: you won't see it again.</p>
              <div className="flex items-center gap-1 rounded-md border bg-card py-0.5 pl-3 pr-0.5">
                <code className="flex-1 truncate text-xs">{tok}</code>
                <Button variant="ghost" size="icon-sm" aria-label="Copy the token" onClick={() => navigator.clipboard.writeText(tok).then(() => toast("Copied"))}><Copy /></Button>
              </div>
            </div>}
            {!!tokens.length && <div className="mb-3"><Keys list={tokens} label={label} load={load} what="token" /></div>}
            <Button variant="outline" size="sm" onClick={make}><Plus /> New token</Button>
          </section>

          <section className="border-t py-4">
            <H>Published links</H>
            {s.scenes.some((r) => r.share) ? <ul className="divide-y rounded-md border">
              {s.scenes.filter((r) => r.share).map((r) => (
                <li key={r.id} className="flex items-center gap-1 py-1 pl-3 pr-1 text-sm">
                  <span className="min-w-0 flex-1 truncate">{r.name}</span>
                  <Button variant="ghost" size="icon-sm" aria-label={`Copy the link to ${r.name}`} onClick={() => navigator.clipboard.writeText(E.shareUrl(r)).then(() => toast("Copied"))}><Copy /></Button>
                  <Button variant="ghost" size="sm" onClick={() => E.unpublish(r.id)}>Unpublish</Button>
                </li>
              ))}
            </ul> : <p className="text-xs text-muted-foreground">None. Share → Publish in the studio makes a link anyone can watch; unpublish it here or there.</p>}
          </section>
        </div>
      </div>
    </main>
  );
}

const Keys = ({ list, label, load, what }) => (
  <ul className="divide-y rounded-md border">
    {list.map((a) => (
      <li key={a.name} className="flex items-center gap-2 py-1 pl-3 pr-1 text-sm">
        <span className="min-w-0 flex-1 truncate">{label(a.name)}{a.keys > 1 && <span className="text-muted-foreground"> · {a.keys} sign-ins</span>}</span>
        <Button variant="ghost" size="sm" onClick={async () => (await E.sure(what === "app" ? `Disconnect ${label(a.name)}? Everywhere it's signed in will have to sign in again.` : `Revoke the token "${label(a.name)}"? Anything using it stops working.`, { ok: what === "app" ? "Disconnect" : "Revoke", danger: true })) && E.disconnectApp(a.name).then(load)}>{what === "app" ? "Disconnect" : "Revoke"}</Button>
      </li>
    ))}
  </ul>
);
