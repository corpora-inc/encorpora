import type { Way } from "../../../public-arcade/asks";
import { ARCADE } from "../../../public-arcade/page-contract";
import { keepSignUpIntent } from "../../lib/program-choice";
import { takeAlong } from "./kept";

/** Where a way leads. Sign-up and sign-in are AMP's own; the rest are links on
 * the page the player is over (public-arcade/pages.tsx `WAYS`), read from it so
 * that no script here names another site. */
export function wayHref(way: Way): string {
  if (way === "account") return "/sign-up";
  if (way === "sign-in") return "/sign-in";
  const href = document
    .querySelector(`[${ARCADE.way}="${way}"]`)
    ?.getAttribute("href");
  if (!href) throw new Error(`The page has no link for ${way}`);
  return href;
}

/** A link to sign-up was taken: what this browser keeps goes along, and the
 * tab knows why it signs up, for its words and its count
 * (lib/program-choice.ts). Those words say right answers earn play, so where
 * they do not, this is a plain free start. */
export function signingUp(earns: boolean) {
  takeAlong();
  keepSignUpIntent({ entry: earns ? "pitch-arcade" : "pitch-try", free: true });
}
