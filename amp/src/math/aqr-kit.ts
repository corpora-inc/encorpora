import type { Random } from "./variation/axes";
import type { Scene } from "./scene/spec";

export { ledger, bars } from "./discrete-visual";

export interface QuantitativeTask {
  id: string;
  skill: string;
  diagram?: boolean;
  level: -1 | 0 | 1;
  title: string;
  goal: string;
  transfer: string;
  opening: string;
  headline: string;
  bridge: string;
  method: string[];
  watch: string;
  limit: string;
  rule: string;
  coach: string;
  targets: [string, string];
  make: (
    r: Random,
    alternate: boolean,
  ) => {
    prompt: string;
    label: string;
    hint: string;
    answer: number;
    explanation: string[];
    walkthrough: Scene;
    diagram?: Scene;
  };
}
