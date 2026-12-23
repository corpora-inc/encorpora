// The README's table of who gets how far: `node tools/players.ts`.

import { childTable } from "../../../parts/children/index.ts"
import { players } from "../src/players.ts"

console.log(childTable(players(200)))
