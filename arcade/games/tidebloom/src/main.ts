// The entry: connect, then start.

import { connect } from "../../../kit/src/index.ts"
import { startTidebloom } from "./game/app.ts"
import "./style.css"

const root = document.getElementById("app")
if (!root) throw new Error("tidebloom: #app is missing from index.html")

const arcade = await connect(root)
if (arcade) startTidebloom(arcade, root)
