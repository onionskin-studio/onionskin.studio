import { useSyncExternalStore } from "react";
import * as E from "@/engine";

// The engine mutates its document in place and bumps a version on every change: components re-render and read it fresh.
export const useEngine = () => (useSyncExternalStore(E.subscribe, E.getVersion), E.S());
