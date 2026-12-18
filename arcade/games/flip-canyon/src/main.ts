// The entry: connect, then start.

import { connect } from "../../../kit/src/index.ts"
import { startFlipCanyon } from "./game/app.ts"
import "./style.css"

const root = document.getElementById("app")
if (!root) throw new Error("flip canyon: #app is missing from index.html")

const arcade = await connect(root)
if (arcade) startFlipCanyon(arcade, root)
