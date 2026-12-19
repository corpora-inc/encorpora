/**
 * The avatar contact sheet: avatars and every item in the catalog, drawn by
 * the current look through the real engine (src/avatar). Never part of the
 * app. `npx tsx scripts/avatar-sheet.ts` serves it and takes screenshots.
 *
 *   #mode=avatars   six children in different outfits, studio views
 *   #mode=items     every item, slot by slot, as the studio's tiles draw it
 *   #mode=badges    badges at 48, 64 and 96 px
 *   #mode=flat      the flat (no WebGL) drawing of the same six
 *   #mode=one&outfit=<ids,comma-separated>&kind=studio
 *   #mode=reactions&page=0   every gesture as a strip of frames, on a manual
 *                            clock (motion/library.ts); `reduced` for calm
 *   #mode=idle               the idle layer and its unprompted moments
 *   #mode=camera             each slot's change: before, arriving, framed,
 *                            back
 *   #mode=sizes              96 px badge, 320 px portrait, a full-height
 *                            studio
 */
import { catalog, catalogItem, slots, type RewardItem } from "../../src/rewards/catalog";
import { resolveOutfit, type Outfit } from "../../src/rewards/outfit";
import { avatarEngine } from "../../src/avatar/engine";
import { currentLook, lookById } from "../../src/avatar/registry";
import type { ViewKind } from "../../src/avatar/look";
import type { AvatarView } from "../../src/avatar/engine";
import { gestures, type Gesture } from "../../src/avatar/motion/library";
import { neutralFace, type Cue } from "../../src/avatar/motion/types";
import { expressions } from "../../src/avatar/motion/faces";
import type { Rarity, Slot } from "../../src/rewards/catalog";

declare global {
  interface Window {
    __sheet: { ready: boolean; error?: string; stats?: unknown };
  }
}
window.__sheet = { ready: false };

const params = new URLSearchParams(location.hash.slice(1));
const mode = params.get("mode") ?? "avatars";
const frozen = params.has("t");
// `look=bloom` draws with another look than the current one.
const entry = lookById(params.get("look") ?? "") ?? currentLook;

const outfit = (ids: string[]): Outfit =>
  resolveOutfit(Object.fromEntries(ids.map((id) => [catalogItem(id)!.slot, id])), null);

export const people: Outfit[] = [
  outfit(["skin-tone-espresso", "build-middle", "face-bright", "hair-puffs-black", "top-lantern-jacket", "bottom-trousers-navy", "shoes-high-tops", "headwear-headphones", "companion-lantern", "aura-crystal"]),
  outfit(["skin-tone-almond", "build-slim", "face-gentle", "hair-headscarf-teal", "top-hoodie-rose", "bottom-skirt-plum", "shoes-sneakers-white", "accessory-glasses-round-gold"]),
  outfit(["skin-tone-chestnut", "build-sturdy", "face-cheeky", "hair-locs-black", "top-varsity", "bottom-glow-joggers", "shoes-glow-runners", "accessory-backpack", "companion-cube-bot"]),
  outfit(["skin-tone-peach", "build-tall", "face-freckles", "hair-straight-auburn", "top-tee-leaf", "bottom-shorts-denim", "shoes-boots-brown", "headwear-flowers", "companion-paper-bird"]),
  outfit(["skin-tone-ebony", "build-small", "face-star-eyes", "hair-braids-black", "top-aurora", "bottom-galaxy", "shoes-comet-boots", "headwear-tiara", "aura-prism", "background-galaxy", "accessory-wings"]),
  outfit(["skin-tone-honey", "build-middle", "face-sleepy", "hair-coils-dark-brown", "top-night-hoodie", "bottom-trousers-khaki", "shoes-sneakers-red", "headwear-wizard", "accessory-scarf", "companion-star-whale", "aura-fireflies", "background-aurora"]),
];

const root = document.getElementById("root")!;

async function main() {
  const flat = await entry.loadFlat();
  const probe = () => people[4]!;
  if (mode === "flat") {
    for (const person of people) {
      const canvas = cell(260, 400);
      flat.drawAvatar(canvas.getContext("2d")!, person, { width: canvas.width, height: canvas.height, kind: "studio", t: 1.2 });
    }
    window.__sheet.ready = true;
    return;
  }
  const engine = await avatarEngine(probe, entry);
  if (!engine) throw new Error("no WebGL");
  if (frozen) engine.setTier((params.get("tier") as never) ?? engine.tier);
  const views: ReturnType<typeof engine.createView>[] = [];
  const show = (person: Outfit, kind: ViewKind, w: number, h: number, label?: string) => {
    const canvas = cell(w, h, label);
    const view = engine.createView(canvas, kind, person, () => console.error("fallback"));
    view.setSize(w, h, devicePixelRatio);
    view.setVisible(true);
    if (params.has("reduced")) view.setReducedMotion(true);
    views.push(view);
    return view;
  };
  if (mode === "avatars") for (const person of people) show(person, "studio", 260, 400);
  if (mode === "one") {
    const ids = (params.get("outfit") ?? "").split(",").filter(Boolean);
    show(outfit(ids), (params.get("kind") as ViewKind) ?? "studio", Number(params.get("w") ?? 420), Number(params.get("h") ?? 640));
  }
  if (mode === "badges")
    for (const size of [48, 64, 96, 140])
      for (const person of people) show(person, size > 100 ? "portrait" : "badge", size, size);
  if (mode === "react") {
    for (const person of people.slice(0, 3)) {
      const view = show(person, "studio", 260, 400);
      setTimeout(() => view.play({ kind: "buy", rarity: "epic" }), 300);
    }
  }

  /* ---------- frame sequences, on a manual clock ---------- */
  let clock = 0;
  /** Run a view from now for `seconds` at 60 fps, copying the picture at
   * each of `at` (seconds from now) into a cell. */
  const film = (view: AvatarView, seconds: number, at: number[], cells: HTMLCanvasElement[]) => {
    const start = clock;
    let next = 0;
    for (let f = 0; f <= Math.ceil(seconds * 60); f++) {
      clock = start + f / 60;
      engine.renderAt(clock);
      while (next < at.length && clock - start >= at[next]! - 1e-6) {
        cells[next]!.getContext("2d")!.drawImage(view.canvas, 0, 0, cells[next]!.width, cells[next]!.height);
        next++;
      }
    }
  };
  const offscreen = (person: Outfit, kind: ViewKind, w: number, h: number, seed: number) => {
    const canvas = document.createElement("canvas");
    const view = engine.createView(canvas, kind, person, () => console.error("fallback"), seed);
    view.setSize(w, h, devicePixelRatio);
    view.setVisible(true);
    if (params.has("reduced")) view.setReducedMotion(true);
    return view;
  };
  const row = (title: string) => {
    const h = document.createElement("h2");
    h.textContent = title;
    h.className = "row";
    root.append(h);
  };
  const rarities: Rarity[] = ["common", "uncommon", "rare", "epic", "legendary"];
  /** The cue a gesture answers, for showing it. */
  const cueFor = (g: Gesture, i: number): Cue => {
    const pool = g.pools[0] ?? "any";
    const energy = Math.round((g.energy[0] + g.energy[1]) / 2);
    if (pool === "tap" || pool === "spin" || pool === "idle") return { kind: pool, gesture: g.id, seed: 1000 + i, zone: "body" };
    const slot = pool === "any" ? undefined : (pool as Slot);
    const shape = g.shapes?.[0];
    return { kind: energy >= 4 ? "buy" : "try", slot, shape, rarity: rarities[Math.min(4, energy)], gesture: g.id, seed: 1000 + i };
  };
  /** An outfit that has what a gesture needs (a companion, glasses...). */
  const personFor = (g: Gesture, i: number) => {
    const shape = g.shapes?.[0];
    if (shape) {
      const item = catalog.find((c) => c.art.shape === shape && (!g.pools[0] || g.pools[0] === c.slot));
      const base = people[i % people.length]!;
      if (item) return { ...base, [item.slot]: item } as Outfit;
    }
    if (g.needs === "friend") return people[0]!;
    const base = people[i % people.length]!;
    // A hat gesture wears a hat, a friend gesture a friend.
    const pool = g.pools[0] as Slot;
    if (slots.includes(pool) && !base[pool]) {
      const item = catalog.find((c) => c.slot === pool && c.rarity === "rare") ?? catalog.find((c) => c.slot === pool);
      if (item) return { ...base, [pool]: item } as Outfit;
    }
    return base;
  };
  if (mode === "reactions") {
    engine.manual = true;
    const per = Number(params.get("per") ?? 22);
    const page = Number(params.get("page") ?? 0);
    const frames = Number(params.get("frames") ?? 8);
    // `only=shoes.heel-click,top.twirl` films just those; `w` and `h` set
    // the stage's shape (the phone's pinned stage is wider than tall).
    const only = params.get("only")?.split(",");
    const w = Number(params.get("w") ?? 150);
    const h = Number(params.get("h") ?? 220);
    const playable = gestures.filter((g) => g.pools.length);
    const list = only ? playable.filter((g) => only.includes(g.id)) : playable.slice(page * per, page * per + per);
    for (const [j, g] of list.entries()) {
      const i = only ? playable.indexOf(g) : page * per + j;
      const cue = cueFor(g, i);
      row(`${g.id} · ${g.name} · ${cue.kind}${cue.rarity ? ` ${cue.rarity}` : ""}`);
      const strip = document.createElement("div");
      strip.className = "strip";
      root.append(strip);
      const view = offscreen(personFor(g, i), "studio", w, h, i + 1);
      film(view, 0.4, [], []);
      view.play(cue);
      const reaction = view.performer.current!;
      const dur = reaction.dur;
      const at = Array.from({ length: frames }, (_, k) => ((k + 0.5) / frames) * dur);
      const cells = at.map((t) => cell(w, h, `${t.toFixed(2)} s`, strip));
      film(view, dur + 0.05, at, cells);
      const info = document.createElement("p");
      info.className = "info";
      info.textContent = `${reaction.flourish.id} · ${reaction.face} · ${reaction.focus}${reaction.accents.length ? ` · ${reaction.accents.map((a) => a.kind).join(", ")}` : ""}`;
      strip.append(info);
      view.dispose();
    }
  }
  if (mode === "idle") {
    engine.manual = true;
    for (const [i, person] of people.slice(0, 3).entries()) {
      row(`idle ${i + 1}: 60 s, a frame every 3 s; unprompted moments on their own`);
      const strip = document.createElement("div");
      strip.className = "strip";
      root.append(strip);
      const view = offscreen(person, "studio", 120, 180, 7 + i);
      const at = Array.from({ length: 20 }, (_, k) => 1 + k * 3);
      const cells = at.map((t) => cell(120, 180, `${t} s`, strip));
      const played: string[] = [];
      const before = view.performer.history.length;
      film(view, 61, at, cells);
      played.push(...view.performer.history.slice(before));
      const info = document.createElement("p");
      info.className = "info";
      info.textContent = played.join(" → ");
      strip.append(info);
      view.dispose();
    }
  }
  if (mode === "faces") {
    // Close-ups of expressions, held: `outfit=` ids, `w`, `h`.
    engine.manual = true;
    const ids = (params.get("outfit") ?? "").split(",").filter(Boolean);
    const person = ids.length ? outfit(ids) : people[0]!;
    const w = Number(params.get("w") ?? 240);
    const h = Number(params.get("h") ?? 240);
    const names = (params.get("faces") ?? "calm,beam,delight,wow,wink,determined,shy,tongue").split(",");
    const strip = document.createElement("div");
    strip.className = "strip";
    root.append(strip);
    for (const [i, name] of names.entries()) {
      const view = offscreen(person, (params.get("kind") as ViewKind) ?? "badge", w, h, 5);
      const target = cell(w, h, name, strip);
      film(view, 0.4, [], []);
      // Hold the face: the performer stops, the expression is set.
      const performer = view.performer as unknown as { update: () => void; puppet?: { face: { set(f: unknown): void } } };
      const puppet = (view as unknown as { character: { puppet: { face: { set(f: unknown): void } } } }).character.puppet;
      performer.update = () => {};
      puppet.face.set({ ...neutralFace, ...expressions[name as keyof typeof expressions] });
      film(view, 0.05, [0.04], [target]);
      view.dispose();
      void i;
    }
  }
  if (mode === "camera") {
    engine.manual = true;
    const order: Slot[] = ["shoes", "bottom", "top", "hair", "headwear", "face", "accessory", "companion", "aura", "build", "skin", "background"];
    for (const [i, slot] of order.entries()) {
      const base = people[i % 2 === 0 ? 3 : 1]!;
      const current = base[slot]?.id;
      const item = catalog.find((c) => c.slot === slot && c.id !== current && (c.rarity === "rare" || c.rarity === "epic")) ?? catalog.find((c) => c.slot === slot && c.id !== current)!;
      row(`${slot}: ${item.name} (${item.rarity})`);
      const strip = document.createElement("div");
      strip.className = "strip";
      root.append(strip);
      const view = offscreen(base, "studio", 180, 280, 31 + i);
      const cells = ["before", "leaving", "arriving", "framed", "framed", "back"].map((label) => cell(180, 280, label, strip));
      film(view, 0.6, [0.55], [cells[0]!]);
      const next = { ...base, [slot]: item } as Outfit;
      view.setOutfit(next, { kind: "try", slot, rarity: item.rarity, shape: item.art.shape, seed: 77 + i });
      film(view, 0.36, [0.08, 0.34], [cells[1]!, cells[2]!]);
      const dur = view.performer.current?.dur ?? 2;
      film(view, dur + 1.8, [dur * 0.35, dur * 0.7, dur + 1.7], [cells[3]!, cells[4]!, cells[5]!]);
      view.dispose();
    }
  }
  if (mode === "sizes") {
    for (const person of [people[0]!, people[4]!]) {
      show(person, "badge", 96, 96, "96 px badge");
      show(person, "portrait", 320, 320, "320 px portrait");
      show(person, "studio", 420, 860, "studio, full height");
    }
  }
  if (mode === "items") {
    const only = params.get("slot");
    const skin = catalogItem(params.get("skin") ?? "skin-tone-caramel")!;
    for (const slot of slots) {
      if (only && slot !== only) continue;
      const seen = new Set<string>();
      for (const item of catalog.filter((i) => i.slot === slot)) {
        if (item.group && seen.has(item.group) && !params.has("all")) continue;
        if (item.group) seen.add(item.group);
        const canvas = cell(112, 112, `${item.name}${item.variant && params.has("all") ? ` · ${item.variant}` : ""}`);
        const out = await engine.thumbnail(item as RewardItem, skin, 224);
        canvas.getContext("2d")!.drawImage(out, 0, 0, canvas.width, canvas.height);
      }
    }
  }
  if (!engine.manual) await new Promise((r) => setTimeout(r, frozen ? 600 : 1200));
  window.__sheet.stats = engine.stats();
  window.__sheet.ready = true;
}

function cell(w: number, h: number, label?: string, into: HTMLElement = root) {
  const figure = document.createElement("figure");
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(w * devicePixelRatio);
  canvas.height = Math.round(h * devicePixelRatio);
  canvas.style.width = `${w}px`;
  canvas.style.height = `${h}px`;
  figure.append(canvas);
  if (label) {
    const caption = document.createElement("figcaption");
    caption.textContent = label;
    figure.append(caption);
  }
  into.append(figure);
  return canvas;
}

main().catch((error) => {
  window.__sheet.error = String(error?.stack ?? error);
  console.error(error);
});
