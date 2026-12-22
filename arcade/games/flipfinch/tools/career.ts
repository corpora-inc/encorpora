#!/usr/bin/env node
// A child's hundred sessions, with no points and no problems: what is new, and
// when. Each session loads the save the last one stored (arcade/parts/career).
//
//     node tools/career.ts            JSON, as the acceptance check reads it
//     node tools/career.ts --table    the table for the README
//     node tools/career.ts --child=careless --sessions=30 --table

import { printCareer } from "../../../parts/career/index.ts"
import type { ChildId } from "../src/core/rivals.ts"
import { live } from "../src/game/career.ts"

const arg = (name: string) => process.argv.find((a) => a.startsWith(`--${name}=`))?.split("=")[1]
printCareer(await live((arg("child") ?? "middle") as ChildId, Number(arg("sessions") ?? 100)), { game: "flipfinch", session: "about six minutes, three matches" })
