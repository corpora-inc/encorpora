// The simulated career of a middling child who only taps Run, in the arcade's
// one shape. `--table` prints it for people.
//
//     npm run --silent career

import { printCareer } from "../../../parts/career/index.ts"
import { life, SESSION } from "../src/career.ts"
import { CHILDREN } from "../src/sim/child.ts"

printCareer((await life(CHILDREN.middling, 100)).career, { game: "foldfox", session: SESSION })
