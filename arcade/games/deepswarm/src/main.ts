// The entry: connect, then mount the Dynawalla game in its arcade mode.

import { connect } from "../../../kit/src/index.ts"
import { mountInArcade } from "../../../../dynawalla/games/horde/src/arcade.ts"
import { hostFor, playFor } from "./adapter.ts"
import "./style.css"

const root = document.getElementById("app")
if (!root) throw new Error("deepswarm: #app is missing from index.html")

const arcade = await connect(root)
if (arcade) mountInArcade(root, hostFor(arcade), playFor(arcade))
