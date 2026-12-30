// The entry: connect, then start.

import { connect } from "../../../kit/src/index.ts"
import { startLatticelark } from "./game/app.ts"
import "./style.css"

const root = document.getElementById("app")
if (!root) throw new Error("latticelark: #app is missing from index.html")

const arcade = await connect(root)
if (arcade) startLatticelark(arcade, root)
