// What a game imports. Nothing else in the kit is for games.
//
//     import { connect } from "../../kit/src/index.ts"
//
//     const arcade = await connect(document.getElementById("app"))
//     if (!arcade) return   // the "cannot start here" card is already drawn
//
// See the kit's README for the whole interface.

export { connect } from "./guest.ts"
export type { Arcade, ArcadeEvents, Room } from "./guest.ts"
export type {
  AwardRefusal,
  AwardResult,
  BurnRate,
  Clock,
  EndReason,
  Insets,
  Json,
  LoadResult,
  Member,
  ProblemOutcome,
  ProblemReason,
  ProblemResult,
  ProblemsState,
  RoomScope,
  Save,
  Settings,
  SpendResult,
  StoreResult,
  WarningSeconds,
} from "./contract.ts"
export { AWARD_REFUSALS, MAX_BURN_RATE, PROBLEM_REASONS, ROOM_SCOPES, ROOM_STATE_MAX, SAVE_MAX_BYTES } from "./contract.ts"
