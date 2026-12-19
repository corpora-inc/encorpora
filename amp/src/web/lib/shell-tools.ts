import { createContext, useContext } from "react";
import { useShellSlots } from "./shell-slots";

/** A layer with a bar of its own (a problem over a paused game,
 * features/practice-overlay) gives the screen inside it that bar's tools
 * slot. Kept out of the app's entry: only practice's screen and its points
 * badge read it. */
const LayerTools = createContext<HTMLElement | null | undefined>(undefined);
export const LayerToolsProvider = LayerTools.Provider;

/** The tools slot of the bar over this screen: the layer's own bar's, else
 * the app frame's while it shows practice; otherwise null. */
export function useShellTools() {
  const layer = useContext(LayerTools);
  const frame = useShellSlots((state) => state.tools);
  return layer === undefined ? frame : layer;
}
