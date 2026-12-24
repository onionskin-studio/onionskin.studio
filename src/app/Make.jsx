import { useEffect, useState } from "react";
import { Check, Copy, ExternalLink } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import * as E from "@/engine";
import { outside } from "@/inapp";

const MCP = "https://onionskin.studio/mcp", q = encodeURIComponent;
// for agents that connect themselves: sign-in by device code (functions/oauth/[action].js), spelled out so nobody has to find it in an error message
const connect = (name, how) => `${how} ${MCP} (streamable HTTP).

To sign me in, POST {"client_name": "${name}"} to https://onionskin.studio/oauth/device and show me the verification_uri_complete link it returns. I'll open it and click Allow. Meanwhile, every 3 seconds, POST {"grant_type": "urn:ietf:params:oauth:grant-type:device_code", "device_code": "<the device_code>"} to https://onionskin.studio/oauth/token until it returns access_token. Store that as a secret, never in our chat, and send it as Authorization: Bearer.

Tell me when you can list Onionskin's tools.`;
// Each AI's shortest way in. add: a link that sets it up; paste: what to copy first; open: a new chat with the prompt filled in (undocumented for Claude and ChatGPT, so it's copied too).
const AIS = {
  Claude: { how: "Confirm it in Claude, then press Connect and Allow. Claude's free plan works. On a work account, an admin may have to add it.", add: `https://claude.ai/customize/connectors?modal=add-custom-connector&connectorName=Onionskin&connectorUrl=${q(MCP)}`,
    open: (t) => "https://claude.ai/new?q=" + q(t), stuck: "If the message box is empty, paste it in. If Claude can't find Onionskin, press +, then Connectors, and switch it on." },
  Muse: { how: "Muse connects itself. Send it this message, then open the link it shows you and click Allow.", add: "https://muse.ai", paste: connect("Muse", "Build a custom connector for Onionskin, an animation studio, and save it as a skill. Its MCP server is"),
    open: () => "https://muse.ai", stuck: "Paste it into the same chat, once Muse says it's connected." },
  ChatGPT: { how: "On the Plugins page, press +, choose Add custom MCP server and paste this address. Then create it, sign in and click Allow. Not every plan allows it.", add: "https://chatgpt.com/plugins", paste: MCP,
    open: (t) => "https://chatgpt.com/?q=" + q(t), stuck: "If the message box is empty, paste it in. If ChatGPT can't find Onionskin, type @ and pick it." },
  Cursor: { how: "Cursor opens with it filled in. Install it, then sign in and click Allow.", add: `cursor://anysphere.cursor-deeplink/mcp/install?name=onionskin&config=${q(btoa(JSON.stringify({ url: MCP })))}`,
    open: (t) => "https://cursor.com/link/prompt?text=" + q(t), stuck: "If the message box is empty, paste it in." },
  "Claude Code": { how: "Run this in your terminal. Then type /mcp in Claude Code and pick onionskin to sign in.", paste: `claude mcp add --transport http onionskin ${MCP}` },
  "Another AI": { how: "Any agent that can use MCP works. Send it this message, then open the link it shows you and click Allow.", paste: connect("My agent", "Connect to Onionskin, an animation studio. Its MCP server is") },
};
const rules = (ready) => `Read Onionskin's guides before you draw. Improve the drawing until every critique_design score is 8 or more, then animate it, critique the motion and run check_playback. When it's ready, give me the share_link${ready}.`;
const cardPrompt = (who, kind, ref) => `Use Onionskin to make an animated ${kind} for ${who}.

First ask me who it's from, and two or three quick questions about ${who}: what they look like, what they love, what we do together.
${ref ? `
Match the quality and mood of this card, but draw a new scene for ${who}, without its people, names or logo: ${ref} (use it with set_reference).
` : ""}
Keep the words to three short lines: "To ${who}", the greeting, and who it's from. Name the scene with the greeting and ${who}'s name.

${rules("")}`;
const prompt = (what, kit) => `Use Onionskin to make this${kit ? ` with the ${kit.name}` : ", in a new scene"}: ${what}.
${kit ? `
Start with new_scene and system "${kit.id}": it puts the design system in my files. Then add a new frame on one of its pages and build with its components and colours.
` : ""}
First ask me two or three quick questions about it.

${rules(", and the CSS if it's for a website or an app")}`;
const IDEAS = { "Waving character": "A character who waves hello", "Birthday card": "A birthday card for a friend", "Springy button": "A button that springs when pressed", "Logo reveal": "A logo that draws itself" };
const KIT_IDEAS = { "Pricing page": "A pricing page", "Sign-in page": "A sign-in page", "Settings page": "A settings page", "Landing page": "A landing page" };
const copy = (t) => navigator.clipboard.writeText(t).then(() => toast("Copied"), () => toast("Couldn't copy: select the text and copy it"));

const Step = ({ n, title, children }) => (
  <li className="flex gap-3 border-t py-5 first:border-t-0">
    <span aria-hidden className="grid size-6 shrink-0 place-items-center rounded-full bg-accent text-xs font-semibold text-accent-foreground">{n}</span>
    <div className="min-w-0 flex-1"><h2 className="mb-2 font-medium">{title}</h2>{children}</div>
  </li>
);

const Out = ({ href, children, ...p }) => ( // cursor:// opens the app, so there's no tab to open
  <Button asChild className="h-11" {...p}><a href={href} {...(href.startsWith("http") && { target: "_blank", rel: "noopener" })}>{children} <ExternalLink aria-hidden />{href.startsWith("http") && <span className="sr-only">(opens a new tab)</span>}</a></Button>
);
const Text = ({ label, children }) => <p tabIndex={0} role="group" aria-label={label} className="mb-3 max-h-56 select-text overflow-y-auto whitespace-pre-wrap break-words rounded-md border bg-muted/50 p-3 text-sm leading-relaxed">{children}</p>;

// /start: where new people begin, making something with the AI they already have. Open to anyone: connecting is what signs them up.
// /start?kit=<id> is the same from a design system in the marketplace, and /app?make=<share slug> for a card like the one they were sent.
export function Make({ s }) {
  const [what, setWhat] = useState(""), [ai, setAi] = useState("Claude"), [apps, setApps] = useState([]), { link, making, kit } = s, here = making && link && !link.gone;
  const A = AIS[ai], name = ai === "Another AI" ? "your AI" : ai, out = outside(location.pathname + location.search);
  const ideas = kit ? KIT_IDEAS : IDEAS, first = Object.values(ideas)[0], title = making ? "Make your own card" : kit ? `Start from the ${kit.name ?? "design system"}` : "Start with your AI";
  const text = making ? cardPrompt(what.trim() || "my friend", E.cardKind(link?.name) ?? "greeting card", here && `${location.origin}/og/${making}.png`) : prompt(what.trim().replace(/\.$/, "") || first, kit?.id && kit);
  useEffect(() => { document.title = `${title} · onionskin.studio`; }, [title]);
  useEffect(() => { // shows what's connected when they come back from their AI
    if (!s.user) return;
    const look = () => E.connectedApps().then((l) => setApps([...new Set(l.filter((a) => a.name.startsWith("oauth:")).map((a) => a.name.slice(6)))]));
    look(), addEventListener("focus", look), document.addEventListener("visibilitychange", look);
    return () => { removeEventListener("focus", look), document.removeEventListener("visibilitychange", look); };
  }, [s.user]);
  return (
    <div className="h-full overflow-y-auto">
      <header className="flex h-14 items-center justify-between border-b bg-card px-4">
        <a href="/" aria-label="onionskin.studio home" className="flex h-11 items-center gap-2 text-sm font-semibold tracking-tight"><img src="/mark.svg" alt="" className="mark size-5" /><span>onionskin<span className="font-medium text-muted-foreground">.studio</span></span></a>
        <Button asChild variant="ghost" className="h-11"><a href="/app">{making ? "Your files" : "Open studio"}</a></Button>
      </header>
      <main className="mx-auto max-w-xl px-4 pb-36 pt-6">
        {here && <img src={`/og/${making}.png`} alt={link.name} width="1200" height="630" className="mb-6 h-auto w-full rounded-xl border bg-muted" />}
        {kit && <div className="mb-6 aspect-[16/10] overflow-hidden rounded-xl border bg-muted">{kit.img && <img src={kit.img} alt={`The ${kit.name}: its colours and type`} className="size-full object-cover object-top" />}</div>}
        <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
        <p className="mt-1 text-muted-foreground">{making ? "Your AI draws and animates it. You answer a few questions." : kit ? "Say what you want. The AI you already use puts a copy in your files and builds with its components." : "Say what you want. The AI you already use draws and animates it in Onionskin."}</p>
        {out && <p className="mt-4 rounded-xl border bg-card p-4 text-sm">You're in an app's own browser, where signing in may not work. <a href={out} className="mt-1 flex h-11 items-center font-medium underline underline-offset-4">Open this page in my browser</a></p>}
        <ol className="mt-5 rounded-xl border bg-card px-4 sm:px-5">
          <Step n="1" title={<label htmlFor="what">{making ? "Who is it for?" : "What do you want to make?"}</label>}>
            <Input id="what" value={what} onChange={(e) => setWhat(e.target.value)} maxLength={making ? 40 : 200} autoComplete="off" placeholder={making ? "Their first name" : first} className="h-11 md:text-base" />
            {!making && <div className="mt-2 flex flex-wrap gap-2">{Object.entries(ideas).map(([k, v]) => <Button key={k} type="button" variant="outline" className="h-11 px-3 font-normal" onClick={() => setWhat(v)}>{k}</Button>)}</div>}
          </Step>
          <Step n="2" title="Connect your AI">
            <fieldset className="mb-3 grid grid-cols-2 gap-2 sm:grid-cols-3"><legend className="sr-only">Which AI do you use?</legend>
              {Object.keys(AIS).map((k) => <label key={k} className="relative flex h-11 cursor-pointer items-center justify-center rounded-md border px-2 text-sm has-checked:border-primary has-checked:bg-accent has-checked:font-medium has-checked:text-accent-foreground has-focus-visible:ring-2 has-focus-visible:ring-ring">
                <input type="radio" name="ai" value={k} checked={ai === k} onChange={() => setAi(k)} className="sr-only" />{k}</label>)}
            </fieldset>
            <p className="mb-3 text-sm text-muted-foreground">{A.how}{!s.user && " New here? You make your account as you connect."}</p>
            <div role="status">{!!apps.length && <p className="mb-3 flex items-center gap-2 text-sm font-medium"><Check className="size-4 shrink-0 text-primary" aria-hidden /> Connected: {apps.join(", ")}</p>}</div>
            {A.paste && <Text label={`What to give ${name}`}>{A.paste}</Text>}
            <div className="flex flex-wrap gap-2">
              {A.add && <Out href={A.add} variant={apps.includes(ai) ? "outline" : "default"} onClick={() => A.paste && copy(A.paste)}>{A.paste ? `Copy and open ${name}` : `Add to ${name}`}</Out>}
              {A.paste && <Button variant={A.add ? "outline" : "default"} className="h-11" onClick={() => copy(A.paste)}><Copy /> Copy</Button>}
            </div>
          </Step>
          <Step n="3" title={`Send ${name} this`}>
            <Text label={`The prompt for ${name}`}>{text}</Text>
            <div className="flex flex-wrap gap-2">
              {A.open && <Out href={A.open(text)} onClick={() => copy(text)}>Copy and open {name}</Out>}
              <Button variant={A.open ? "outline" : "default"} className="h-11" onClick={() => copy(text)}><Copy /> Copy</Button>
            </div>
            {A.stuck && <p className="mt-3 text-sm text-muted-foreground">{A.stuck}</p>}
          </Step>
        </ol>
        <div className="mt-3 flex flex-wrap gap-x-5 text-sm [&>a]:flex [&>a]:h-11 [&>a]:items-center [&>a]:underline [&>a]:underline-offset-4">
          {here && <a href="/app" onClick={E.remix}>Edit a copy of this card yourself</a>}
          {!making && <a href="/app" onClick={() => kit?.id && E.kitInStudio()}>{kit ? "Open it in the studio instead" : "Animate it yourself in the studio"}</a>}
          <a href="/docs#setup">Setup for other apps</a>
        </div>
      </main>
    </div>
  );
}
