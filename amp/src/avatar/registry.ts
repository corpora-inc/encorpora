/**
 * Which look draws avatars (docs/avatar.md, "Changing the look").
 *
 * Lantern Night draws every avatar until Bloom, the soft animated-film look
 * being built beside it, has every item. Changing the look is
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

const bloom: LookEntry = {
  id: "bloom",
  name: "Bloom",
  load3D: () => import("./looks/bloom").then((module) => module.bloomLook),
  loadFlat: () => import("./looks/bloom/flat").then((module) => module.bloomFlat),
};

/** Every look, for comparing them side by side (the development page). */
export const looks: readonly LookEntry[] = [lantern, bloom];
export const lookById = (id: string) => looks.find((look) => look.id === id);

/** The look every avatar is drawn in. `#avatar-look=bloom` in the page's
 * address, when it loads, draws with another look (for previews). */
const asked = typeof location === "undefined" ? null : new URLSearchParams(location.hash.slice(1)).get("avatar-look");
export const currentLook: LookEntry = (asked && lookById(asked)) || lantern;
