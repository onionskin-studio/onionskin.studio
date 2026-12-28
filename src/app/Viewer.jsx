import { useEffect, useRef } from "react";
import { LoaderCircle, Play, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import * as E from "@/engine";
import { outside } from "@/inapp";

// A share link: only the artwork, filling the screen on its own background colour. It starts by itself (a play button if the visitor prefers reduced motion); a tap anywhere pauses or plays.
// The way into the studio appears once it has played through.
export function Viewer({ s }) {
  const box = useRef(null), ref = useRef(null), { doc, link, playing } = s;
  const ended = !doc.loop && s.T >= doc.duration, ready = link && !link.gone, bg = ready ? doc.bg : "";
  const make = "/app?make=" + location.pathname.match(/^\/s\/([a-z0-9]+)/)?.[1];
  // signing up from inside an app: in the phone's own browser, or on our sign-in page here (it says what to do) if the app won't let go
  const signup = (next) => { const to = "/login?next=" + encodeURIComponent(next), out = outside(to); return out ? { href: out, onClick: () => setTimeout(() => document.hidden || location.assign(to), 1500) } : { href: to }; };
  useEffect(() => {
    E.attachBoard(box.current), E.attach(ref.current);
    const ro = new ResizeObserver(E.fit); // first layout, a phone turned on its side, the browser's bars sliding away
    return ro.observe(box.current), () => ro.disconnect();
  }, []);
  useEffect(() => { document.body.style.background = bg; }, [bg]); // phone browsers tint their bars with it
  useEffect(() => { if (link?.name) document.title = link.name; }, [link]);
  return (
    <main ref={box} className="fixed inset-x-0 top-0 h-dvh overflow-hidden bg-background" style={{ background: bg }}>
      <canvas ref={ref} aria-hidden className={`absolute max-w-none ${ready ? "" : "invisible"} ${ended && link?.rest != null ? "animate-in fade-in duration-500 motion-reduce:animate-none" : ""}`} style={{ left: s.pan[0], top: s.pan[1], width: doc.w * s.zoom, height: s.viewH * s.zoom }} />
      {!link && <LoaderCircle role="status" aria-label="Loading" className="absolute inset-0 m-auto size-6 animate-spin text-muted-foreground motion-reduce:animate-none" />}
      {link?.gone && <div className="grid h-full place-content-center justify-items-center gap-4 p-6 text-center"><h1>{link.gone}</h1><Button asChild variant="outline"><a href="/">Go to onionskin.studio</a></Button></div>}
      {ready && <>
        <h1 className="sr-only">{link.name || "Shared animation"}</h1>
        <button type="button" onClick={E.play} aria-label={playing ? "Pause" : ended ? "Play again" : "Play"} className="group peer absolute inset-0 grid size-full cursor-pointer touch-manipulation place-items-center outline-none [-webkit-tap-highlight-color:transparent]">
          <span className={`grid size-20 place-items-center rounded-full bg-white/90 text-neutral-900 shadow-[0_4px_24px_rgb(0_0_0/0.25)] ring-primary transition duration-200 group-hover:scale-105 group-focus-visible:ring-4 ${playing ? "scale-90 opacity-0" : s.played ? "hidden" : ""}`}>
            <Play className="ml-1 size-8 fill-current" />
          </span>
        </button>
        {s.played && (doc.loop || !playing) && (
          <div className="pointer-events-none absolute inset-0 m-auto flex size-fit animate-in flex-col gap-3 fade-in zoom-in-95 duration-500 motion-reduce:animate-none *:pointer-events-auto *:flex *:h-13 *:items-center *:justify-center *:gap-2.5 *:rounded-full *:bg-white *:px-7 *:text-base *:font-semibold *:text-neutral-900 *:shadow-[0_4px_24px_rgb(0_0_0/0.3)] *:ring-primary *:outline-none *:hover:bg-neutral-100 *:focus-visible:ring-4 peer-focus-visible:[&>button]:ring-4 [&>a]:bg-primary [&>a]:text-primary-foreground [&>a]:ring-white [&>a]:hover:bg-[color-mix(in_oklab,var(--primary),black_12%)]">
            <button type="button" onClick={E.play}>{ended ? <><RotateCcw className="size-5" /> Play again</> : <><Play className="size-5 fill-current" /> Play</>}</button>
            {link.mine ? <a href={"/app?s=" + link.mine}><img src="/mark.svg" alt="" className="size-5" /> Open in the studio</a>
              : E.cardKind(link.name) ? <a {...(s.user ? { href: make } : signup(make))}><img src="/mark.svg" alt="" className="size-5" /> Make your own card</a>
              : <a {...(s.user || !outside("/") ? { href: s.user ? "/app" : "/login?next=%2Fapp", onClick: E.remix } : signup(location.pathname))}><img src="/mark.svg" alt="" className="size-5" /> {s.user ? "Remix this" : "Sign up to remix this"}</a>}
          </div>
        )}
      </>}
    </main>
  );
}
