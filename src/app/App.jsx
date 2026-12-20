import { useEngine } from "./use-engine";
import { Toolbar } from "./Toolbar";
import { LayersPanel } from "./LayersPanel";
import { Stage } from "./Stage";
import { Inspector } from "./Inspector";
import { AgentPanel } from "./AgentPanel";
import { Timeline } from "./Timeline";
import { Home } from "./Home";
import { Settings } from "./Settings";

export default function App() {
  const s = useEngine();
  if (s.viewer) // a share link opened signed out: just the animation, playing
    return (
      <div className="grid h-full grid-rows-[auto_1fr_auto]">
        <Toolbar s={s} />
        <Stage s={s} />
        <Timeline s={s} />
      </div>
    );
  if (s.home)
    return (
      <div className="grid h-full grid-rows-[auto_minmax(0,1fr)]">
        <Toolbar s={s} />
        {s.settings ? <Settings s={s} /> : <Home s={s} />}
      </div>
    );
  // phones: watch, scrub, share and export; editing happens in the chat bar, so the editing panels are desktop-only
  return (
    <div className="grid h-full grid-rows-[auto_minmax(0,1fr)_auto] max-md:flex max-md:h-auto max-md:min-h-full max-md:flex-col max-md:pb-36">
      <Toolbar s={s} />
      <main className="grid min-h-0 grid-cols-[15rem_minmax(0,1fr)_18rem] max-lg:grid-cols-[13rem_minmax(0,1fr)_16rem] max-md:contents">
        <LayersPanel s={s} />
        <Stage s={s} />
        <aside className="flex min-h-0 flex-col border-l bg-card max-md:order-3 max-md:border-0">
          <div className="contents max-md:hidden"><Inspector s={s} /></div>
          <AgentPanel s={s} />
        </aside>
      </main>
      <Timeline s={s} />
    </div>
  );
}
