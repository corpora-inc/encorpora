// A career with a hole in it: nothing new from session 21 to session 32.

import { careerReport } from "../../../kit/src/career.ts"

const news = Array.from({ length: 100 }, (_, i) => i + 1)
  .filter((session) => session <= 20 || session > 32)
  .map((session) => ({ session, what: `thing ${session}` }))
console.log(JSON.stringify(careerReport({ game: "career", session: "one round", sessions: 100, news }), null, 2))
