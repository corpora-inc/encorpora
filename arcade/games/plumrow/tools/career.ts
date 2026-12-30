#!/usr/bin/env node
// Prints the simulated career in the shape every game's does (../README.md):
// a child who only taps Play, every game really played (rounds.ts). The
// careless one, who wins least and so waits longest for something new.
// `--table` for the README's.

import { printCareer } from "../../../parts/career/index.ts"
import { rounds } from "./rounds.ts"

const { career } = await rounds("careless", 100, 1)
printCareer(career, { game: "plumrow", session: "ten minutes: six games and puzzles, tapping only Play and the big button" })
