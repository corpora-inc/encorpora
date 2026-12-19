/**
 * Two-bone IK: a hand to a hat's brim, a foot to its spot on the floor.
 * Analytic, no iteration. The chain hangs along -y in the upper bone's
 * space and bends about the lower bone's local x.
 */
import * as THREE from "three";

const v1 = new THREE.Vector3();
const v2 = new THREE.Vector3();
const v3 = new THREE.Vector3();
const v4 = new THREE.Vector3();
const q1 = new THREE.Quaternion();
const q2 = new THREE.Quaternion();
const q3 = new THREE.Quaternion();
const parentQ = new THREE.Quaternion();
const X = new THREE.Vector3(1, 0, 0);

/**
 * Turn `upper` and bend `lower` so the chain's end reaches `target`
 * (world), the middle joint toward `pole` (a world direction). `bendSign`
 * is -1 for an elbow (the forearm bends forward), +1 for a knee. `weight`
 * blends from the bones' current rotations. Returns the distance left
 * between the end and the target (0 when reachable).
 */
export function reach(
  upper: THREE.Object3D,
  lower: THREE.Object3D,
  a: number,
  b: number,
  target: THREE.Vector3,
  pole: THREE.Vector3,
  bendSign: 1 | -1,
  weight = 1,
): number {
  const parent = upper.parent;
  if (!parent || weight <= 0) return 0;
  parent.updateWorldMatrix(true, false);
  const local = parent.worldToLocal(v1.copy(target)).sub(upper.position);
  parent.getWorldQuaternion(parentQ);
  const poleLocal = v2.copy(pole).applyQuaternion(parentQ.invert());
  const want = local.length();
  const d = Math.min(a + b - 1e-4, Math.max(Math.abs(a - b) + 1e-4, want));
  const cosInner = (a * a + b * b - d * d) / (2 * a * b);
  const bend = Math.PI - Math.acos(Math.max(-1, Math.min(1, cosInner)));
  const phi = bendSign * bend;
  // The end, in the upper bone's own space, with that bend.
  const end = v3.set(0, -a - b * Math.cos(phi), -b * Math.sin(phi));
  const dir = local.normalize();
  q1.setFromUnitVectors(end.normalize(), dir);
  // Turn about the reach so the joint points toward the pole.
  const joint = v4.set(0, -a, 0).applyQuaternion(q1);
  joint.addScaledVector(dir, -joint.dot(dir));
  poleLocal.addScaledVector(dir, -poleLocal.dot(dir));
  if (joint.lengthSq() > 1e-10 && poleLocal.lengthSq() > 1e-10) {
    const angle = Math.atan2(joint.clone().cross(poleLocal).dot(dir), joint.dot(poleLocal));
    q2.setFromAxisAngle(dir, angle);
    q1.premultiply(q2);
  }
  upper.quaternion.slerp(q1, weight);
  q3.setFromAxisAngle(X, phi);
  lower.quaternion.slerp(q3, weight);
  return Math.max(0, want - (a + b));
}
