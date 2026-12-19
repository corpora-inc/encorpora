// The entry: connect, then start.

import { connect } from "../../../kit/src/index.ts"
import { startFoldfox } from "./game/app.ts"
import "./style.css"

const root = document.getElementById("app")
if (!root) throw new Error("foldfox: #app is missing from index.html")

const arcade = await connect(root)
if (arcade) startFoldfox(arcade, root)
