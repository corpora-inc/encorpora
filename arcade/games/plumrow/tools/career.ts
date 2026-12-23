#!/usr/bin/env node
// Prints the simulated career in the shape every game's does (../README.md).

import { careerReport } from "../../../kit/src/career.ts"
import { career } from "./sessions.ts"

console.log(JSON.stringify(careerReport({ game: "plumrow", session: "ten minutes: five or six games and puzzles", sessions: 100, news: career("middle", 100, 1).named }), null, 2))
