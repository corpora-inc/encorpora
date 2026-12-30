// The entry: connect, then start.

import { connect } from "../../../kit/src/index.ts"
import { startPeekaburrow } from "./game/app.ts"
import "../../../parts/shell/shell.css"
import "./style.css"

const root = document.getElementById("app")
if (!root) throw new Error("peekaburrow: #app is missing from index.html")

const arcade = await connect(root)
if (arcade) startPeekaburrow(arcade, root)
