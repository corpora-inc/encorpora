// The simulated career of a middling child, in the arcade's one shape.
//
//     npm run --silent career

import { careerReport } from "../../../kit/src/career.ts"
import { career } from "../src/career.ts"
import { CHILDREN } from "../src/sim/child.ts"

const SESSIONS = 100
const { news } = await career(CHILDREN.middling, SESSIONS)
console.log(JSON.stringify(careerReport({ game: "foldfox", session: "about six minutes, five runs", sessions: SESSIONS, news }), null, 2))
