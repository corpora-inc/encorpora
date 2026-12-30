// `npm run --silent career`: a middling child's hundred sessions. `--table` for people.
import { printCareer } from "../../../parts/career/index.ts"
import { career } from "../src/career.ts"

printCareer(await career("middling"), { game: "deepswarm", session: "ten minutes, two to six dives" })
