/**
 * Lantern Night's hair: every style in the catalog, built in the skull's
 * space (the head's centre is the origin, the face looks down +z). Textured
 * hair is real geometry (lumps, strands, braids), never painted on. Each
 * style says where a hat sits on it (`rig.crown`).
 */
import * as THREE from "three";
import type { ItemFor } from "../../../rewards/catalog";
import type { LookContext } from "../../look";
import {
  capsule,
  finish,
  lathe,
  lumpy,
  merge,
  seeded,
  shell,
  sphere,
  star,
  torus,
} from "../../kit/shapes";
import { sparkles } from "../../kit/fx";
import { FINE, HEAD, type Rig } from "./body";
import { flowMat, mat, shade, type MatSpec } from "./materials";

const HAIR = { seg: 10, flat: true };

/** The scalp: a cap tilted back so the hairline sits above the brows and
 * the back reaches the nape. */
function scalp(R: number, grow = 1.045, theta = Math.PI * 0.53, tilt = -0.56) {
  const g = shell(HAIR, R * grow, 0, Math.PI * 2, 0, theta);
  g.scale(1, 0.98, 0.97);
  g.rotateX(tilt);
  return g;
}

function curly(r: number, scale: readonly [number, number, number], seed: number, detail = 1) {
  const g = new THREE.IcosahedronGeometry(r, detail);
  g.scale(...scale);
  return finish(HAIR, lumpy(g, r * 0.12, (9 / r) * 0.62, seed));
}

/** Where hanging strands start, round the back and sides, never over the
 * face: one transform per strand. */
function placements(R: number, count: number, spread: number, startY: number, tilt: number) {
  return Array.from({ length: count }, (_, i) => {
    const a = -spread / 2 + (i / Math.max(1, count - 1)) * spread;
    return (g: THREE.BufferGeometry) => {
      g.rotateX(tilt);
      g.rotateY(-a + Math.PI);
      g.translate(Math.sin(a) * R * 0.98, startY, -Math.cos(a) * R * 0.95);
      return g;
    };
  });
}

export function buildHair(context: LookContext, rig: Rig, hair: ItemFor<"hair">) {
  const R = rig.dims.headR;
  const { skull } = rig;
  const art = hair.art;
  const color = art.colors.main;
  const spec: MatSpec = { color, rough: 0.82 };
  const H = mat(context, spec);
  const H2 = mat(context, { ...spec, side: THREE.DoubleSide });
  const Hdeep = mat(context, { color: shade(color, -0.04), rough: 0.85 });
  const accent = art.colors.accent ?? "#f2c14e";
  const glowing = art.glow > 0;
  const A = mat(context, glowing
    ? { color: accent, emissive: accent, glow: 1.2 + art.glow * 0.4 }
    : { color: accent, rough: 0.4, metal: 0.3 });
  const group = new THREE.Group();
  skull.add(group);
  const add = (g: THREE.BufferGeometry, m: THREE.Material = H) => {
    const mesh = new THREE.Mesh(g, m);
    group.add(mesh);
    return mesh;
  };
  // Hanging hair swings on a spring (motion/performer.ts): it lags a
  // turn of the head and falls toward the ground as the head tips.
  let hanging = 0;
  const swaying = (g: THREE.BufferGeometry, m: THREE.Material, pivotY: number, amount = 1) => {
    const pivot = new THREE.Group();
    pivot.name = `dangle:hair:${hanging++}`;
    pivot.position.y = pivotY;
    const mesh = new THREE.Mesh(g, m);
    mesh.position.y = -pivotY;
    pivot.add(mesh);
    group.add(pivot);
    rig.keep.add(pivot);
    rig.dangles.push({ node: pivot, kind: "swing", stiffness: 70, damping: 8, gain: 0.55 * amount, hang: 0.35 * amount, limit: 0.4 });
    return pivot;
  };
  const crown = (y: number, scale = 1) => {
    rig.crown = { y: R * y, scale };
  };

  switch (art.shape) {
    case "buzz": {
      add(scalp(R, 1.022, Math.PI * 0.5, -0.6), H2);
      crown(1.02, 1.0);
      break;
    }
    case "crop": {
      add(scalp(R, 1.05), H2);
      const fringe = add(sphere(HAIR, R * 0.62, [1.45, 0.46, 0.82]));
      fringe.position.set(0.03, 0.135, 0.1);
      fringe.rotation.z = -0.22;
      for (const side of [-1, 1]) {
        const tuft = add(sphere(HAIR, R * 0.32, [0.6, 1, 0.9]));
        tuft.position.set(side * R * 0.9, 0.06, 0.02);
      }
      crown(1.1, 1.04);
      break;
    }
    case "coils": {
      add(lumpy(scalp(R, 1.1), R * 0.07, 34, 3), H2);
      const top = add(curly(R * 0.86, [1.08, 0.62, 1], 2));
      top.position.set(0, 0.1, -0.035);
      if (art.trim === "tips") {
        const random = seeded(11);
        const tips: THREE.BufferGeometry[] = [];
        for (let i = 0; i < 26; i++) {
          const u = random() * Math.PI * 2;
          const v = random() * 0.9;
          const p = new THREE.Vector3(Math.sin(v) * Math.cos(u), Math.cos(v), Math.sin(v) * Math.sin(u) * 0.95 - 0.12);
          p.normalize().multiplyScalar(R * 1.17);
          p.y += 0.035;
          if (p.z > 0.12 && p.y < 0.15) continue;
          const g = new THREE.IcosahedronGeometry(0.018, 0);
          g.translate(p.x, p.y, p.z);
          tips.push(g);
        }
        add(finish(HAIR, merge(tips)), mat(context, { color: accent, rough: 0.6 }));
      }
      crown(1.22, 1.1);
      break;
    }
    case "afro": {
      add(lumpy(scalp(R, 1.08), R * 0.06, 34, 5), H2);
      const cloud = add(curly(R * 1.42, [1.04, 0.9, 1], 4, 2));
      cloud.position.set(0, 0.125, -0.12);
      crown(1.62, 1.34);
      break;
    }
    case "puffs": {
      add(lumpy(scalp(R, 1.06), R * 0.05, 34, 7), H2);
      for (const side of [-1, 1]) {
        const puff = add(curly(0.112, [1, 0.94, 0.94], side * 3 + 1));
        puff.position.set(side * 0.16, 0.16, -0.045);
        const tie = add(torus(FINE, 0.058, 0.016, Math.PI * 2, 0.8), A);
        tie.position.set(side * 0.118, 0.11, -0.03);
        tie.rotation.set(0, Math.PI / 2, side * 0.85);
      }
      crown(1.08, 1.16);
      break;
    }
    case "locs": {
      add(lumpy(scalp(R, 1.06), R * 0.04, 30, 9), H2);
      const g = merge(
        placements(R, 17, Math.PI * 1.25, 0.06, 0.14).map((place, i) => {
          const length = 0.22 + 0.04 * Math.sin(i * 2.3);
          const s = capsule(FINE, 0.021, length, 0.9);
          s.translate(0, -length / 2, 0);
          return place(s);
        }),
      );
      swaying(finish(HAIR, g), H, 0.06);
      if (art.trim === "stars") {
        const cuffs: THREE.BufferGeometry[] = [];
        for (let i = 0; i < 17; i += 2) {
          const a = -Math.PI * 0.625 + (i / 16) * Math.PI * 1.25;
          const s = star(FINE, 5, 0.024, 0.011, 0.01);
          s.rotateY(-a + Math.PI);
          s.translate(Math.sin(a) * R * 1.02, 0.06 - 0.1 - (i % 3) * 0.03, -Math.cos(a) * R * 1.0);
          cuffs.push(s);
        }
        swaying(merge(cuffs), A, 0.06);
        const sp = sparkles({
          count: 18 * context.settings.particles,
          radius: R * 1.3,
          height: 0.45,
          colors: [accent, "#ffffff"],
          size: 0.05,
          speed: 0.18,
          shape: "star",
          seed: 21,
          time: context.time,
          pixelRatio: context.pixelRatio,
        });
        sp.position.y = -0.25;
        group.add(sp);
      }
      crown(1.1, 1.06);
      break;
    }
    case "braids": {
      add(scalp(R, 1.045), H2);
      const random = seeded(5);
      const braids: THREE.BufferGeometry[] = [];
      const beads: THREE.BufferGeometry[] = [];
      placements(R, 23, Math.PI * 1.35, 0.07, 0.1).forEach((place, i) => {
        const n = Math.round((0.3 + random() * 0.05) / 0.024);
        const parts: THREE.BufferGeometry[] = [];
        for (let k = 0; k < n; k++) {
          const b = new THREE.SphereGeometry(0.02, 5, 4);
          b.scale(1, 1.15, 1);
          b.translate((k % 2 ? 1 : -1) * 0.004, -k * 0.024, 0);
          parts.push(b);
        }
        braids.push(place(merge(parts)));
        // A bead at the end of every other braid; every braid for beads.
        if (i % 2 === 0 || art.trim === "beads") {
          const bead = new THREE.IcosahedronGeometry(0.021, 0);
          bead.scale(1, 1.25, 1);
          bead.translate(0, -n * 0.024 - 0.012, 0);
          beads.push(place(bead));
        }
      });
      const g = merge(braids);
      const placed = beads;
      swaying(finish(HAIR, g), H, 0.07, 0.8);
      if (placed.length) swaying(finish(HAIR, merge(placed)), A, 0.07, 0.8);
      crown(1.08, 1.06);
      break;
    }
    case "straight":
    case "wavy": {
      const long = art.shape === "straight";
      add(scalp(R, 1.05), H2);
      const length = long ? 0.36 : 0.24;
      // A curtain round the back and sides, open at the face.
      const curtain = new THREE.CylinderGeometry(R * 1.06, R * (long ? 1.16 : 1.2), length, 14, long ? 3 : 4, true, Math.PI * 0.32, Math.PI * 1.36);
      curtain.translate(0, -length / 2 + 0.02, -0.012);
      const c = long ? finish(HAIR, curtain) : finish(HAIR, lumpy(curtain, 0.014, 28, 2));
      swaying(c, H2, 0.02, 0.6);
      // A swept fringe.
      const fringe = add(sphere(HAIR, R * 0.7, [1.4, 0.42, 0.78]));
      fringe.position.set(-0.025, 0.135, 0.1);
      fringe.rotation.z = 0.16;
      crown(1.1, 1.06);
      break;
    }
    case "bob": {
      add(scalp(R, 1.06, Math.PI * 0.45, -0.25), H2);
      const g = new THREE.SphereGeometry(R * 1.1, 13, 9, Math.PI / 2 + 0.95, Math.PI * 2 - 1.9, 0, Math.PI * 0.66);
      g.scale(1.05, 1.02, 1);
      const skirt = add(finish(HAIR, g), H2);
      skirt.position.set(0, 0.005, -0.012);
      const fringe = add(sphere(HAIR, R * 0.72, [1.38, 0.42, 0.75]));
      fringe.position.set(-0.02, 0.135, 0.1);
      fringe.rotation.z = 0.12;
      crown(1.1, 1.08);
      break;
    }
    case "ponytail": {
      add(scalp(R, 1.05), H2);
      const tie = add(torus(FINE, 0.04, 0.014, Math.PI * 2, 0.8), A);
      tie.position.set(0, 0.11, -0.19);
      tie.rotation.x = 0.9;
      const comet = art.glow >= 3;
      const tailMat = comet
        ? flowMat(context, color, art.colors.second ?? accent, accent, "#ffffff", 0.9, 14)
        : H;
      const tail = curly(0.085, [0.88, 1.9, 0.88], 6);
      tail.translate(0, -0.13, 0);
      const pivot = new THREE.Group();
      pivot.name = "dangle:ponytail";
      pivot.position.set(0, 0.1, -0.21);
      pivot.rotation.x = 0.45;
      const mesh = new THREE.Mesh(tail, tailMat);
      pivot.add(mesh);
      group.add(pivot);
      rig.keep.add(pivot);
      rig.dangles.push({ node: pivot, kind: "swing", stiffness: 38, damping: 4.5, gain: 1.1, hang: 0.75, limit: 0.9 });
      if (comet) {
        const sp = sparkles({
          count: 26 * context.settings.particles,
          radius: 0.08,
          height: 0.4,
          colors: [accent, art.colors.second ?? accent, "#ffffff"],
          size: 0.06,
          speed: -0.35,
          swirl: 0.3,
          shape: "star",
          seed: 4,
          time: context.time,
          pixelRatio: context.pixelRatio,
        });
        sp.position.y = -0.38;
        pivot.add(sp);
      }
      crown(1.1, 1.06);
      break;
    }
    case "bun": {
      add(scalp(R, 1.05), H2);
      const bun = add(curly(0.088, [1, 0.88, 1], 4));
      bun.position.set(0, 0.235, -0.07);
      crown(1.15, 1.06);
      break;
    }
    case "headscarf": {
      // A scarf that frames the face, covers the hair and neck and drapes
      // over the shoulders.
      const C = mat(context, { color, rough: 0.85, side: THREE.DoubleSide });
      const Cedge = mat(context, { color: shade(color, 0.08), rough: 0.85 });
      const wrap = new THREE.SphereGeometry(R * 1.07, 16, 11, Math.PI / 2 + 0.98, Math.PI * 2 - 1.96, 0, Math.PI * 0.82);
      wrap.scale(1.02, 1.04, 1);
      add(finish(HEAD, wrap), C);
      const top = add(sphere(HEAD, R * 1.09, [1, 0.62, 0.98]), C);
      top.position.set(0, 0.085, -0.012);
      // The edge round the face.
      const edge = add(torus(FINE, R * 0.93, 0.014, Math.PI * 2, 1.4), Cedge);
      edge.scale.set(0.92, 1.12, 1);
      edge.position.set(0, -0.012, 0.115);
      // Under the chin and down to the shoulders.
      const chin = add(sphere(HEAD, R * 0.86, [1.08, 0.62, 0.9]), C);
      chin.position.set(0, -0.12, 0.0);
      const drape = add(
        lathe(HEAD, [[0.1, -0.13], [0.13, -0.2], [0.18, -0.27], [0.21, -0.31], [0.215, -0.325]], 0.78, 1, 8),
        C,
      );
      drape.position.z = -0.01;
      crown(1.18, 1.1);
      break;
    }
  }
  return group;
}

/** The brows take the hair's colour; a scarf's wearer gets dark brows. */
export function browColor(hair: ItemFor<"hair">) {
  return hair.art.shape === "headscarf" ? "#2a1a12" : shade(hair.art.colors.main, -0.02);
}

