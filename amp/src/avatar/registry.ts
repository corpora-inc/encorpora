/**
 * Which look draws avatars (docs/avatar.md, "Changing the look").
 *
 * Three looks were sketched (Sunny Clay, Lantern Night, Comic Ink) and one
 * will be chosen. Lantern Night stands in until then. Changing the look is
 * this one line plus a module beside `looks/lantern` that implements the
 * same two interfaces (look.ts). Nothing else names a look.
 */
import type { AvatarLook, FlatLook } from "./look";

export type LookEntry = {
  readonly id: string;
  readonly name: string;
  /** The three.js half: its own chunk, with three. */
  readonly load3D: () => Promise<AvatarLook>;
  /** The canvas half: small, no three. */
  readonly loadFlat: () => Promise<FlatLook>;
};

const lantern: LookEntry = {
  id: "lantern",
  name: "Lantern Night",
  load3D: () => import("./looks/lantern").then((module) => module.lanternLook),
  loadFlat: () =>
    import("./looks/lantern/flat").then((module) => module.lanternFlat),
};

/** Every look, for comparing them side by side (the development page). */
export const looks: readonly LookEntry[] = [lantern];
export const lookById = (id: string) => looks.find((look) => look.id === id);

/** The look every avatar is drawn in. */
export const currentLook: LookEntry = lantern;
