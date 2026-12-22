#!/usr/bin/env node
// A child's hundred visits, with no points and no problems: what is new, and
// when. Each loads the save the last one stored (arcade/parts/career).
//
//     node tools/career.ts                       JSON, as the acceptance check reads it
//     node tools/career.ts --table [careless]    the table for the README

import { printCareer } from "../../../parts/career/index.ts"
import { career } from "../src/career.ts"
import { CHILDREN } from "../src/core/children.ts"

const who = (Object.keys(CHILDREN) as (keyof typeof CHILDREN)[]).find((k) => process.argv.includes(k)) ?? "middling"
printCareer(await career(who, 100), { game: "beatbloom", session: "about two minutes, one pot" })
