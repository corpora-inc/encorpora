import type { Random } from "./variation/axes";
export type { Random };
export interface DiscreteInstance {
  walkthrough?: import("./scene/spec").Scene;
  figure?: import("./variation/compose").Surface["figure"];
  prompt: string;
  answer: number;
  hint: string;
  explanation: string[];
}
export interface DiscreteTask {
  scene?: boolean;
  id: string;
  skill: string;
  benchmark: string;
  title: string;
  goal: string;
  /** The full reference adds a transfer goal and a second misconception. */
  reasonGoal: string;
  secondWatch: string;
  opening: string;
  /** A small concrete case before the generated problem. */
  headline: string;
  bridge: string;
  terms?: string[];
  method: string[];
  watch: string;
  principle: string;
  coach: string;
  targets: [string, string];
  make: (r: Random, alternate: boolean) => DiscreteInstance;
}
