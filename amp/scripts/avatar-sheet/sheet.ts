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
 */
import { catalog, catalogItem, slots, type RewardItem } from "../../src/rewards/catalog";
import { resolveOutfit, type Outfit } from "../../src/rewards/outfit";
import { avatarEngine } from "../../src/avatar/engine";
import { currentLook } from "../../src/avatar/registry";
import type { ViewKind } from "../../src/avatar/look";

declare global {
  interface Window {
    __sheet: { ready: boolean; error?: string; stats?: unknown };
  }
}
window.__sheet = { ready: false };

const params = new URLSearchParams(location.hash.slice(1));
const mode = params.get("mode") ?? "avatars";
const frozen = params.has("t");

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
  const flat = await currentLook.loadFlat();
  const probe = () => people[4]!;
  if (mode === "flat") {
    for (const person of people) {
      const canvas = cell(260, 400);
      flat.drawAvatar(canvas.getContext("2d")!, person, { width: canvas.width, height: canvas.height, kind: "studio", t: 1.2 });
    }
    window.__sheet.ready = true;
    return;
  }
  const engine = await avatarEngine(probe);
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
      setTimeout(() => view.setOutfit(person, "big"), 300);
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
  await new Promise((r) => setTimeout(r, frozen ? 600 : 1200));
  window.__sheet.stats = engine.stats();
  window.__sheet.ready = true;
}

function cell(w: number, h: number, label?: string) {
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
  root.append(figure);
  return canvas;
}

main().catch((error) => {
  window.__sheet.error = String(error?.stack ?? error);
  console.error(error);
});
