#!/usr/bin/env node
// A child's hundred visits, with no points and no problems, tapping only Play.
//
//     node tools/career.ts                     JSON, as the acceptance check reads it
//     node tools/career.ts --table [child]     the table for the README

import { printCareer } from "../../../parts/career/index.ts"
import { type KidId, KIDS } from "../src/core/kids.ts"
import { visits } from "../src/visits.ts"

const asked = process.argv[3]
const who: KidId = asked !== undefined && asked in KIDS ? (asked as KidId) : "middling"
printCareer(await visits(who, 100), { game: "snowscuffle", session: "about three minutes, three rounds" })
