#!/usr/bin/env node
// A middling child who only ever presses Play, ten minutes a visit, for a
// hundred visits: what each visit brought that was new (src/career.ts). The
// acceptance check's `career` rule reads it; `--table` is the README's.
//
//     node tools/career.ts [--table]

import { printCareer } from "../../../parts/career/index.ts"
import { career } from "../src/career.ts"

printCareer((await career()).career, { game: "peekaburrow", session: "ten minutes, about eight rounds, by a child who only presses Play" })
