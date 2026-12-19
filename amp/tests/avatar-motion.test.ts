/**
 * The avatar's motion (docs/avatar.md, "Motion"): how reactions are chosen,
 * and that the rig holds together while they play, on the Lantern look.
 */
import test from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import { catalog, catalogItem, slots, type Rarity, type Slot } from "../src/rewards/catalog.js";
import { resolveOutfit, type Outfit } from "../src/rewards/outfit.js";
import { AVOID_RECENT, choose, energyOf, evaluate, knobsOf, reactionKey, type Reaction } from "../src/avatar/motion/chooser.js";
import { flourishes, gestures, slotFocus, type Gesture } from "../src/avatar/motion/library.js";
import { emptyFrame, type Cue } from "../src/avatar/motion/types.js";
import { Performer } from "../src/avatar/motion/performer.js";
import { lanternLook } from "../src/avatar/looks/lantern/index.js";
import { bloomLook } from "../src/avatar/looks/bloom/index.js";
import type { AvatarLook } from "../src/avatar/look.js";
import type { CharacterHandle, LookContext } from "../src/avatar/look.js";

const rarities: Rarity[] = ["common", "uncommon", "rare", "epic", "legendary"];
const wearSlots = slots.filter((s) => s !== "background");

/** A run of reactions, each choice seeing the ones before it. */
function run(cues: readonly Cue[], options: { friend?: boolean } = {}) {
  const history: string[] = [];
  const flourishHistory: string[] = [];
  return cues.map((cue, i) => {
    const r = choose({ ...cue, seed: cue.seed ?? 9000 + i }, { history, flourishes: flourishHistory, friend: options.friend, visit: 200, recent: true });
    history.push(r.gesture.id);
    flourishHistory.push(r.flourish.id);
    return r;
  });
}

test("the library has dozens of distinct gestures, every slot covered", () => {
  const ids = new Set(gestures.map((g) => g.id));
  assert.equal(ids.size, gestures.length, "gesture ids are unique");
  const playable = gestures.filter((g) => g.pools.length);
  assert.ok(playable.length >= 40, `${playable.length} gestures`);
  for (const slot of slots) {
    const own = playable.filter((g) => g.pools.includes(slot));
    assert.ok(own.length >= 2, `${slot} has its own gestures (${own.length})`);
  }
  for (const pool of ["tap", "spin", "idle", "any"] as const)
    assert.ok(playable.some((g) => g.pools.includes(pool)), `${pool} has gestures`);
  assert.ok(flourishes.length >= 8);
});

test("a choice never repeats the last one, nor any of the last several where it can", () => {
  const cues: Cue[] = [];
  for (let i = 0; i < 600; i++) {
    const slot = wearSlots[i % wearSlots.length]!;
    const kind = (["try", "wear", "buy"] as const)[i % 3]!;
    cues.push({ kind, slot, rarity: rarities[(i * 7) % 5] });
  }
  const played = run(cues, { friend: true });
  for (let i = 1; i < played.length; i++) {
    assert.notEqual(played[i]!.gesture.id, played[i - 1]!.gesture.id, `cue ${i} repeats`);
    const recent = played.slice(Math.max(0, i - AVOID_RECENT), i).map((r) => r.gesture.id);
    // Anything-new gestures are always open, so a slot's cue can always
    // avoid the last six.
    assert.ok(!recent.includes(played[i]!.gesture.id), `cue ${i} (${played[i]!.gesture.id}) is one of the last ${AVOID_RECENT}`);
  }
});

test("the same seed and history replay the same reaction", () => {
  for (let seed = 1; seed < 60; seed++) {
    const cue: Cue = { kind: "buy", slot: wearSlots[seed % wearSlots.length], rarity: rarities[seed % 5], seed };
    const history = ["any.clap", "top.tug"];
    const a = choose(cue, { history });
    const b = choose(cue, { history });
    assert.equal(reactionKey(a), reactionKey(b));
    assert.equal(a.side, b.side);
    assert.equal(a.v, b.v);
  }
  const keys = new Set(Array.from({ length: 40 }, (_, seed) => reactionKey(choose({ kind: "try", slot: "top", seed }, { history: [] }))));
  assert.ok(keys.size > 15, `different seeds vary (${keys.size} of 40)`);
});

test("the slot that changed shapes the choice", () => {
  for (const slot of wearSlots) {
    let own = 0;
    const n = 300;
    for (let seed = 0; seed < n; seed++) {
      const item = catalog.find((c) => c.slot === slot)!;
      const r = choose({ kind: "try", slot, shape: item.art.shape, rarity: "common", seed }, { history: [], friend: true });
      if (r.gesture.pools.includes(slot)) own++;
    }
    assert.ok(own / n > 0.55, `${slot}: ${own} of ${n} reactions are its own`);
  }
  // Shapes: glasses get glasses gestures; a backpack never does.
  const glasses = Array.from({ length: 200 }, (_, seed) =>
    choose({ kind: "try", slot: "accessory", shape: "glasses-round", seed }, { history: [] }).gesture.id,
  );
  assert.ok(glasses.includes("extra.glasses-push"));
  const backpack = Array.from({ length: 200 }, (_, seed) =>
    choose({ kind: "try", slot: "accessory", shape: "backpack", seed }, { history: [] }).gesture.id,
  );
  assert.ok(!backpack.some((id) => id.startsWith("extra.glasses") || id === "extra.peek-over"));
  assert.ok(backpack.includes("extra.straps"));
});

test("rarity and a purchase raise the energy", () => {
  assert.equal(energyOf({ kind: "try", rarity: "common" }), 0);
  assert.equal(energyOf({ kind: "buy", rarity: "common" }), 1);
  assert.equal(energyOf({ kind: "buy", rarity: "legendary" }), 5);
  const size = (cue: Omit<Cue, "seed">) => {
    let accents = 0;
    let flourish = 0;
    let push = 0;
    for (let seed = 0; seed < 200; seed++) {
      const r = choose({ ...cue, seed }, { history: [] });
      accents += r.accents.length;
      flourish += r.flourish.from;
      push += r.push;
    }
    return { accents: accents / 200, flourish: flourish / 200, push: push / 200 };
  };
  let before = { accents: -1, flourish: -1, push: -1 };
  for (const rarity of rarities) {
    const now = size({ kind: "try", slot: "top", rarity });
    assert.ok(now.accents >= before.accents && now.flourish > before.flourish, `${rarity} is bigger than the one below`);
    before = now;
  }
  const tried = size({ kind: "try", slot: "top", rarity: "rare" });
  const bought = size({ kind: "buy", slot: "top", rarity: "rare" });
  assert.ok(bought.accents > tried.accents && bought.push > tried.push, "a purchase is bigger than a try-on");
  const legendary = choose({ kind: "buy", slot: "top", rarity: "legendary", seed: 3 }, { history: [] });
  assert.equal(legendary.flourish.id, "show");
  assert.ok(legendary.accents.some((a) => a.kind === "confetti") && legendary.accents.some((a) => a.kind === "flash"));
  assert.notEqual(legendary.orbit, 0);
  const common = choose({ kind: "try", slot: "top", rarity: "common", seed: 3 }, { history: [] });
  assert.equal(common.orbit, 0);
  assert.ok(!common.accents.some((a) => a.kind === "confetti" || a.kind === "flash"));
});

test("the camera frames what changed", () => {
  assert.equal(slotFocus("shoes"), "feet");
  assert.equal(slotFocus("headwear"), "head");
  assert.equal(slotFocus("hair"), "head");
  assert.equal(slotFocus("top"), "torso");
  assert.equal(slotFocus("bottom"), "legs");
  assert.equal(slotFocus("companion"), "friend");
  assert.equal(slotFocus("background"), "wide");
  for (let seed = 0; seed < 30; seed++) {
    // A slot's own gesture may frame itself (a jog shows the whole child);
    // anything else frames the slot.
    const r = choose({ kind: "try", slot: "shoes", seed }, { history: [] });
    assert.equal(r.focus, r.gesture.pools.includes("shoes") && r.gesture.focus ? r.gesture.focus : "feet", r.gesture.id);
    assert.equal(choose({ kind: "tap", zone: "head", seed }, { history: [] }).focus, "full");
  }
});

test("under reduced motion a reaction is the face alone", () => {
  for (const kind of ["try", "wear", "buy", "tap", "spin"] as const) {
    const r = choose({ kind, slot: "hair", rarity: "legendary", seed: 5 }, { history: [], reduced: true });
    assert.equal(r.calm, true);
    assert.equal(r.gesture.id, "calm.smile");
    assert.equal(r.flourish.id, "none");
    assert.deepEqual(r.accents, []);
    assert.equal(r.orbit, 0);
    assert.equal(r.push, 0);
    const f = emptyFrame();
    evaluate(r, r.dur / 2, f, knobsOf(r, "L", null));
    assert.deepEqual(f.pose, {}, "no body motion");
    assert.ok(f.faceWeight > 0.5 && (f.face.smile ?? 0) > 0.6, "a happy face");
  }
});

test("needs are respected: a companion to greet, a visit long enough to yawn", () => {
  for (let seed = 0; seed < 300; seed++) {
    const r = choose({ kind: "idle", seed }, { history: [], friend: false, visit: 30, recent: false });
    assert.ok(r.gesture.needs !== "friend" && r.gesture.needs !== "recent", r.gesture.id);
    assert.ok(!r.gesture.after || r.gesture.after <= 30, `${r.gesture.id} waits for its time`);
    const any = choose({ kind: "try", slot: "companion", seed }, { history: [], friend: false });
    assert.notEqual(any.gesture.needs, "friend");
  }
  const late = new Set(Array.from({ length: 300 }, (_, seed) => choose({ kind: "idle", seed }, { history: [], visit: 120 }).gesture.id));
  assert.ok(late.has("idle.yawn"), "a long visit can yawn");
});

test("reactions feel endless: a hundred try-ons in a row keep varying", () => {
  const played = run(Array.from({ length: 100 }, () => ({ kind: "try" as const, slot: "top" as Slot, rarity: "rare" as Rarity })));
  const keys = new Set(played.map(reactionKey));
  const gestureIds = new Set(played.map((r) => r.gesture.id));
  assert.ok(keys.size >= 80, `${keys.size} distinct reactions in 100`);
  assert.ok(gestureIds.size >= 12, `${gestureIds.size} gestures`);
});

/* ---------- the rig, on every look ---------- */

const allLooks: AvatarLook[] = [lanternLook, bloomLook];

const outfitOf = (ids: string[]): Outfit =>
  resolveOutfit(Object.fromEntries(ids.map((id) => [catalogItem(id)!.slot, id])), null);
const person = outfitOf(["skin-tone-chestnut", "build-middle", "face-cheeky", "hair-locs-black", "top-varsity", "bottom-glow-joggers", "shoes-glow-runners", "headwear-headphones", "companion-cube-bot"]);

async function character(outfit = person, look: AvatarLook = lanternLook) {
  const context: LookContext = { tier: "low", settings: look.tiers.low, time: { value: 0 }, pixelRatio: { value: 1 } };
  const handle = look.buildCharacter(outfit, context, "studio");
  const scene = new THREE.Scene();
  scene.add(handle.root);
  const camera = new THREE.PerspectiveCamera(30, 2 / 3, 0.05, 140);
  look.frame(camera, "studio", 2 / 3, handle);
  return { handle, camera };
}

function finite(root: THREE.Object3D) {
  let ok = true;
  root.traverse((o) => {
    for (const v of [...o.position.toArray(), ...o.quaternion.toArray(), ...o.scale.toArray()]) if (!Number.isFinite(v)) ok = false;
  });
  return ok;
}

const ankles = (h: CharacterHandle) => {
  const b = h.puppet.bones;
  b.root.updateWorldMatrix(true, true);
  return (["L", "R"] as const).map((s) => b.root.worldToLocal(b[`ankle${s}`].getWorldPosition(new THREE.Vector3())));
};

function angleFromRest(h: CharacterHandle, rest: Map<THREE.Object3D, THREE.Quaternion>) {
  let most = 0;
  for (const [bone, q] of rest) most = Math.max(most, bone.quaternion.angleTo(q));
  return most;
}

const cueFor = (g: Gesture, seed: number): Cue => {
  const pool = g.pools[0]!;
  if (pool === "tap" || pool === "spin" || pool === "idle") return { kind: pool, gesture: g.id, seed };
  return { kind: "try", slot: pool === "any" ? undefined : pool, shape: g.shapes?.[0], rarity: "rare", gesture: g.id, seed };
};

const usesFeet = (r: Reaction) => {
  for (let t = 0; t <= r.dur; t += 0.05) {
    const f = emptyFrame();
    evaluate(r, t, f, knobsOf(r, "L", "chest"));
    if (Object.keys(f.pose).some((k) => k.startsWith("foot") || k === "root.y" || k === "root.x" || k === "root.z" || k === "hips.y")) return true;
  }
  return false;
};

for (const look of allLooks) {
  test(`${look.name}: every gesture plays on the rig: finite, visible, feet planted, back to rest`, async () => {
    const { handle, camera } = await character(person, look);
    const bones = Object.values(handle.puppet.bones).filter((b) => b !== handle.puppet.bones.root);
    const signatures: number[][] = [];
    for (const [i, g] of gestures.filter((g) => g.pools.length).entries()) {
      const performer = new Performer(100 + i);
      performer.moments = false;
      performer.attach(handle.puppet);
      const rest = new Map(bones.map((b) => [b, b.quaternion.clone()] as const));
      let t = 0;
      const step = (seconds: number, each?: () => void) => {
        for (let k = 0; k < seconds * 60; k++) {
          t += 1 / 60;
          performer.update(t, 1 / 60, camera);
          handle.update(t, 1 / 60);
          each?.();
        }
      };
      step(0.5);
      const restAnkles = ankles(handle);
      const r = performer.cue(cueFor(g, 7 + i), t);
      assert.equal(r.gesture.id, g.id);
      const planted = !usesFeet(r);
      let moved = 0;
      const signature: number[] = [];
      let k = 0;
      step(r.dur, () => {
        assert.ok(finite(handle.root), `${g.id}: finite`);
        moved = Math.max(moved, angleFromRest(handle, rest));
        if (k++ % 12 === 0) for (const b of bones) signature.push(...b.quaternion.toArray());
        if (planted) {
          const now = ankles(handle);
          for (const s of [0, 1])
            assert.ok(now[s]!.distanceTo(restAnkles[s]!) < 0.02, `${g.id}: a foot slid ${now[s]!.distanceTo(restAnkles[s]!).toFixed(3)} m`);
        }
      });
      assert.ok(moved > 0.08, `${g.id} moves something (${moved.toFixed(3)} rad)`);
      signatures.push(signature);
      step(1.2);
      assert.equal(performer.current, null, `${g.id} ends`);
      assert.ok(angleFromRest(handle, rest) < 0.45, `${g.id} returns near rest (${angleFromRest(handle, rest).toFixed(2)} rad)`);
    }
    // No two gestures are the same motion.
    for (let a = 0; a < signatures.length; a++)
      for (let b = a + 1; b < signatures.length; b++) {
        const x = signatures[a]!;
        const y = signatures[b]!;
        const n = Math.min(x.length, y.length);
        let d = Math.abs(x.length - y.length);
        for (let i = 0; i < n; i++) d += Math.abs(x[i]! - y[i]!);
        assert.ok(d > 0.5, `${gestures[a]!.id} and ${gestures[b]!.id} are distinct`);
      }
  });

  test(`${look.name}: a hand gets to where each gesture reaches, on every build`, async () => {
    const reaching = gestures.filter((g) => g.pools.length);
    const short: string[] = [];
    for (const build of catalog.filter((c) => c.slot === "build")) {
      const { handle, camera } = await character({ ...person, build } as Outfit, look);
      for (const [i, g] of reaching.entries()) {
        const performer = new Performer(300 + i);
        performer.moments = false;
        performer.attach(handle.puppet);
        let t = 0;
        performer.update(t, 1 / 60, camera);
        const r = performer.cue(cueFor(g, 11 + i), t);
        let worst = 0;
        for (; t < r.dur; t += 1 / 60) {
          performer.update(t, 1 / 60, camera);
          worst = Math.max(worst, performer.reachError.L, performer.reachError.R);
        }
        if (worst >= 0.045) short.push(`${build.id} ${g.id} ${worst.toFixed(3)}`);
      }
    }
    assert.deepEqual(short, [], "hands that stop short");
  });

  test(`${look.name}: every build and outfit gives a puppet with its anchors and springs`, async () => {
    const context: LookContext = { tier: "low", settings: look.tiers.low, time: { value: 0 }, pixelRatio: { value: 1 } };
    for (const build of catalog.filter((c) => c.slot === "build")) {
      for (const hair of catalog.filter((c, i, all) => c.slot === "hair" && all.findIndex((o) => o.slot === "hair" && o.art.shape === c.art.shape) === i)) {
        const outfit = { ...person, build, hair } as Outfit;
        const h = look.buildCharacter(outfit, context, "studio");
        for (const [name, a] of Object.entries(h.puppet.anchors))
          assert.ok(a.bone && Number.isFinite(a.at.x + a.at.y + a.at.z), `${build.id} ${hair.id}: ${name}`);
        assert.ok(h.puppet.arm.upper > 0 && h.puppet.leg.upper > 0);
        assert.ok(h.puppet.parts("hair").length > 0, `${hair.id}: its parts are found`);
        assert.ok(h.puppet.parts("shoes").length > 0, "the shoes' parts are found");
        h.dispose();
      }
    }
    const withFriend = look.buildCharacter(person, context, "studio");
    assert.equal(withFriend.puppet.friend, true);
    assert.ok(withFriend.puppet.dangles.some((d) => d.kind === "follow"));
    withFriend.dispose();
  });
}

test("under reduced motion the body holds still", async () => {
  const { handle, camera } = await character();
  const performer = new Performer(4);
  performer.reduced = true;
  performer.attach(handle.puppet);
  const bones = Object.values(handle.puppet.bones);
  performer.update(0, 1 / 60, camera);
  const rest = new Map(bones.map((b) => [b, b.quaternion.clone()] as const));
  const r = performer.cue({ kind: "buy", slot: "top", rarity: "legendary" }, 0.1);
  assert.equal(r.calm, true);
  for (let t = 0.1; t < 3; t += 1 / 30) performer.update(t, 1 / 30, camera);
  assert.ok(angleFromRest(handle, rest) < 1e-6);
});
