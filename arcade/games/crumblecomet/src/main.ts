// The entry: connect, then start.

import { connect } from "../../../kit/src/index.ts"
import "../../../parts/shell/shell.css"
import { startGame } from "./game/app.ts"
import "./style.css"

const root = document.getElementById("app")
if (!root) throw new Error("crumblecomet: #app is missing from index.html")

const arcade = await connect(root)
if (arcade) startGame(arcade, root)
