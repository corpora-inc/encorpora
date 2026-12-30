// The entry: connect, then mount the Dynawalla game in its arcade mode.

import { connect } from "../../../kit/src/index.ts"
import { mountInArcade } from "../../../../dynawalla/games/horde/src/arcade.ts"
import { hostFor, playFor } from "./adapter.ts"
import "./style.css"

const root = document.getElementById("app")
if (!root) throw new Error("deepswarm: #app is missing from index.html")

const arcade = await connect(root)
if (arcade) {
  const mounted = mountInArcade(root, hostFor(arcade), playFor(arcade))
  // The way in for tools/layout.ts, which puts every screen up and measures it (arcade/parts/layout-tool).
  Object.assign(globalThis, {
    arcadeTest: {
      game: mounted.game(),
      relayout: () => mounted.place((globalThis as { arcadeInsets?: typeof arcade.settings.safeArea }).arcadeInsets ?? arcade.settings.safeArea),
    },
  })
}
