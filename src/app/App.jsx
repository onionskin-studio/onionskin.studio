import { useEngine } from "./use-engine";
import { Toolbar } from "./Toolbar";
import { LayersPanel } from "./LayersPanel";
import { Stage } from "./Stage";
import { Inspector } from "./Inspector";
import { AgentPanel } from "./AgentPanel";
import { Timeline } from "./Timeline";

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
  return (
    <div className="grid h-full grid-rows-[auto_minmax(0,1fr)_auto] max-md:h-auto max-md:min-h-full">
      <Toolbar s={s} />
      <main className="grid min-h-0 grid-cols-[15rem_minmax(0,1fr)_18rem] max-lg:grid-cols-[13rem_minmax(0,1fr)_16rem] max-md:grid-cols-1">
        <LayersPanel s={s} />
        <Stage s={s} />
        <aside className="flex min-h-0 flex-col border-l bg-card max-md:border-l-0 max-md:border-t">
          <Inspector s={s} />
          <AgentPanel s={s} />
        </aside>
      </main>
      <Timeline s={s} />
    </div>
  );
}
