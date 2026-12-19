/**
 * Bloom's child as the motion system sees it (look.ts `Puppet`): its bones,
 * its limb lengths, and where on it a hand reaches or an eye looks. Anchors
 * sit where a palm's centre goes to touch: a hand's thickness off the
 * surface (hair and hats included, from `crown`).
 */
import * as THREE from "three";
import type { Slot } from "../../../rewards/catalog";
import type { Puppet } from "../../look";
import type { AnchorName } from "../../motion/types";
import { front, type Rig } from "./body";

export function makePuppet(rig: Rig, friend: THREE.Object3D, hasFriend: boolean): Puppet {
  const d = rig.dims;
  const R = d.headR;
  const t = d.t;
  // The face's places scale with the head (a smaller head on an older build).
  const k = R / 0.19;
  const crown = rig.crown;
  const hatR = R * Math.max(1, crown.scale);
  const neckTop = d.torso[7]![1];
  const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
  const at = (bone: THREE.Object3D, v: THREE.Vector3) => ({ bone, at: v });
  const sides = (fn: (s: number) => ReturnType<typeof at>) => [fn(-1), fn(1)] as const;
  const hand = d.palm * 0.55 + 0.02;
  const [templeL, templeR] = sides((s) => at(rig.skull, V(s * (hatR * 1.02 + hand), R * 0.36 + (crown.y - R) * 0.4, R * 0.18)));
  const [earL, earR] = sides((s) => at(rig.skull, V(s * (hatR * 1.04 + hand), -0.01 * k, -0.02 * k)));
  const [cheekL, cheekR] = sides((s) => at(rig.skull, V(s * 0.1 * k, -0.055 * k, R * 0.92 + hand)));
  const collarY = neckTop - 0.03;
  const [collarL, collarR] = sides((s) => at(rig.torso, V(s * 0.08, collarY, front(d, collarY) + hand)));
  const [hemL, hemR] = sides((s) => at(rig.torso, V(s * d.waist * 0.72, 0.01, front(d, 0.01) * 0.82 + hand + 0.01)));
  const [hipL, hipR] = sides((s) => at(rig.pelvis, V(s * (d.waist + hand), 0.02, 0)));
  const anchors: Record<AnchorName, { bone: THREE.Object3D; at: THREE.Vector3 }> = {
    crown: at(rig.skull, V(0, crown.y + hand, -0.02)),
    brow: at(rig.skull, V(0, R * 0.55 + (crown.y - R) * 0.45, hatR * 0.95 + hand)),
    eyes: at(rig.skull, V(0, -0.012 * k, R * 0.93)),
    mouth: at(rig.skull, V(0, -0.074 * k, R * 0.86)),
    chin: at(rig.skull, V(0, -0.15 * k, R * 0.66)),
    nape: at(rig.skull, V(0, -0.09 * k, -R * 1.02)),
    templeL,
    templeR,
    earL,
    earR,
    cheekL,
    cheekR,
    collar: at(rig.torso, V(0, collarY, front(d, collarY) + hand)),
    collarL,
    collarR,
    chest: at(rig.torso, V(0, 0.22 * t, front(d, 0.22 * t) + hand + 0.01)),
    heart: at(rig.torso, V(0.06, 0.23 * t, front(d, 0.23 * t) + hand + 0.005)),
    belly: at(rig.torso, V(0, 0.08 * t, front(d, 0.08 * t) + hand + 0.015)),
    hemL,
    hemR,
    hipL,
    hipR,
    kneeL: at(rig.legL.mid, V(0, 0, d.knee + hand)),
    kneeR: at(rig.legR.mid, V(0, 0, d.knee + hand)),
    footL: at(rig.legL.end, V(0, -d.ground + 0.07, 0.09)),
    footR: at(rig.legR.end, V(0, -d.ground + 0.07, 0.09)),
    back: at(rig.back, V(0, 0, -0.11)),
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
    // The palm's centre, below the elbow.
    arm: { upper: d.upperArm, reach: d.forearm + d.wrist * 0.5 + d.palm * 0.9 },
    leg: { upper: d.kneeDrop, lower: d.ankleDrop, foot: 0.2 },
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
