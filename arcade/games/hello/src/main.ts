// The entry: connect, then start. A game's whole start-up is these lines.

import { connect } from "../../../kit/src/index.ts"
import manifest from "../game.json"
import { startStarCatch } from "./game.ts"
import "./style.css"

const root = document.getElementById("app")
if (!root) throw new Error("star catch: #app is missing from index.html")

const arcade = await connect(root)
if (arcade) startStarCatch(arcade, root, { roundSeconds: manifest.roundSeconds })
