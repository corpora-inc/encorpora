/**
 * Lantern Night's child as the motion system sees it (look.ts `Puppet`):
 * its bones, its limb lengths, and where on it a hand reaches or an eye
 * looks. Anchors sit where a palm's centre goes to touch: a hand's width
 * off the surface.
 */
import * as THREE from "three";
import type { Slot } from "../../../rewards/catalog";
import type { Puppet } from "../../look";
import type { AnchorName } from "../../motion/types";
import type { Rig } from "./body";

/** The torso's half-depth at a height, from its profile. */
function front(rig: Rig, y: number) {
  const profile = rig.dims.torso;
  let r = profile[0]![0];
  for (let i = 1; i < profile.length; i++) {
    const [r0, y0] = profile[i - 1]!;
    const [r1, y1] = profile[i]!;
    if (y >= y0 && y <= y1) {
      r = r0 + ((r1 - r0) * (y - y0)) / Math.max(1e-6, y1 - y0);
      break;
    }
  }
  return r * rig.dims.torsoZ;
}

export function makePuppet(rig: Rig, friend: THREE.Object3D, hasFriend: boolean): Puppet {
  const d = rig.dims;
  const R = d.headR;
  const t = Math.sqrt(d.h);
  const crown = rig.crown;
  const hatR = R * Math.max(1, crown.scale);
  const neckTop = d.torso[7]![1];
  const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
  const at = (bone: THREE.Object3D, v: THREE.Vector3) => ({ bone, at: v });
  const ground = -(d.hipY - d.kneeDrop - d.ankleDrop);
  const palm = d.wrist * 1.38;
  const sides = (fn: (s: number) => ReturnType<typeof at>) => [fn(-1), fn(1)] as const;
  const [templeL, templeR] = sides((s) => at(rig.skull, V(s * (hatR * 0.98 + 0.035), R * 0.38 + (crown.y - R) * 0.4, R * 0.2)));
  const [earL, earR] = sides((s) => at(rig.skull, V(s * (hatR * 1.02 + 0.03), 0.0, -0.02)));
  const [cheekL, cheekR] = sides((s) => at(rig.skull, V(s * 0.115, -0.05, R * 0.9 + 0.03)));
  const collarY = neckTop - 0.035;
  const [collarL, collarR] = sides((s) => at(rig.torso, V(s * 0.085, collarY, front(rig, collarY) + 0.035)));
  const [hemL, hemR] = sides((s) => at(rig.torso, V(s * d.waist * 0.72, 0.01, front(rig, 0.01) * 0.8 + 0.045)));
  const [hipL, hipR] = sides((s) => at(rig.pelvis, V(s * (d.waist + 0.045), 0.03, 0)));
  const anchors: Record<AnchorName, { bone: THREE.Object3D; at: THREE.Vector3 }> = {
    crown: at(rig.skull, V(0, crown.y + 0.05, -0.02)),
    brow: at(rig.skull, V(0, R * 0.55 + (crown.y - R) * 0.45, hatR * 0.95 + 0.04)),
    eyes: at(rig.skull, V(0, -0.004, R * 0.92)),
    mouth: at(rig.skull, V(0, -0.082, R * 0.88)),
    chin: at(rig.skull, V(0, -0.16, R * 0.7)),
    nape: at(rig.skull, V(0, -0.1, -R * 1.0)),
    templeL,
    templeR,
    earL,
    earR,
    cheekL,
    cheekR,
    collar: at(rig.torso, V(0, collarY, front(rig, collarY) + 0.035)),
    collarL,
    collarR,
    chest: at(rig.torso, V(0, 0.25 * t, front(rig, 0.25 * t) + 0.045)),
    heart: at(rig.torso, V(0.065, 0.26 * t, front(rig, 0.26 * t) + 0.04)),
    belly: at(rig.torso, V(0, 0.1 * t, front(rig, 0.1 * t) + 0.05)),
    hemL,
    hemR,
    hipL,
    hipR,
    kneeL: at(rig.legL.mid, V(0, 0, d.knee + 0.045)),
    kneeR: at(rig.legR.mid, V(0, 0, d.knee + 0.045)),
    footL: at(rig.legL.end, V(0, ground + 0.08, 0.1)),
    footR: at(rig.legR.end, V(0, ground + 0.08, 0.1)),
    back: at(rig.back, V(0, 0, -0.12)),
    friend: at(friend, V(0, 0, 0)),
  };
  return {
    bones: {
      root: rig.root,
      pelvis: rig.pelvis,
      spine: rig.torso,
      neck: rig.neck,
      head: rig.head,
      shoulderL: rig.armL.root,
      elbowL: rig.armL.mid,
      handL: rig.armL.end,
      shoulderR: rig.armR.root,
      elbowR: rig.armR.mid,
      handR: rig.armR.end,
      hipL: rig.legL.root,
      kneeL: rig.legL.mid,
      ankleL: rig.legL.end,
      hipR: rig.legR.root,
      kneeR: rig.legR.mid,
      ankleR: rig.legR.end,
    },
    arm: { upper: d.upperArm, reach: d.forearm + d.wrist * 0.6 + palm * 0.55 },
    leg: { upper: d.kneeDrop, lower: d.ankleDrop, foot: 0.3 },
    anchors,
    face: rig.face.rig,
    dangles: rig.dangles,
    friend: hasFriend,
    parts(slot: Slot) {
      const found: THREE.Object3D[] = [];
      rig.root.traverse((o) => {
        if (o.userData.slot === slot && o.parent?.userData.slot !== slot) found.push(o);
      });
      return found;
    },
  };
}
