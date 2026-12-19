/**
 * Bloom's companions and auras.
 *
 * A companion is a small friend (about a hand's span) that floats beside the
 * child: smooth, soft forms, a face with glinting eyes where it has one, and
 * its own idle life (flapping, bobbing, blinking). Its group's origin is
 * where it floats.
 *
 * An aura stands round the child (about 1.3 m tall, on the floor at the
 * origin): light on the floor, a soft glow behind, rising motes, never in
 * front of the face. Everything scales with the tier: fewer segments and
 * fewer particles on low.
 */
import * as THREE from "three";
import type { ItemFor, RewardItem } from "../../../rewards/catalog";
import type { LookContext } from "../../look";
import { glowSprite, groundGlow, sparkles } from "../../kit/fx";
import { box, seeded } from "../../kit/shapes";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { ball, limb, puffed, ring, soft, stroke, turned } from "./forms";
import { facets, mat, shade } from "./materials";

export type Animated = { group: THREE.Group; update(t: number, dt: number): void };

/* A companion is small on screen: on the low tier its parts are built
   from a handful of triangles each, the whole friend a few hundred. */

/** A round part: a body, a part (an eye, a fin) or a tiny one (a glint). */
function orb(context: LookContext, r: number, scale: readonly [number, number, number] = [1, 1, 1], size: "body" | "part" | "tiny" = "part", segMul = 1) {
  if (context.tier !== "low") return ball(facets(context, "fine"), r, scale, segMul);
  const g = size === "tiny" ? new THREE.IcosahedronGeometry(r, 0) : size === "part" ? new THREE.SphereGeometry(r, 7, 5) : new THREE.SphereGeometry(r, 9, 6);
  g.scale(...scale);
  return soft(g);
}
/** A thin drawn line: a smile, a stalk. */
function line(context: LookContext, points: THREE.Vector3[], radius: number) {
  if (context.tier !== "low") return stroke(facets(context, "fine"), points, radius);
  return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), 5, radius, 4, false);
}
/** A flat shape with soft edges: a wing, a fluke, a star. */
function slab(context: LookContext, shape: THREE.Shape, depth: number, bevel: number) {
  if (context.tier !== "low") return puffed(facets(context, "fine"), shape, depth, bevel);
  const g = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel * 0.8, bevelSegments: 1, curveSegments: 3 });
  g.translate(0, 0, -depth / 2);
  g.computeVertexNormals();
  return g;
}
/** A tapered rod from radius r0 at the origin to r1 at `length` up. */
function stick(context: LookContext, r0: number, r1: number, length: number, segMul = 1) {
  if (context.tier !== "low") return limb(facets(context, "fine"), r0, r1, length, segMul);
  const g = new THREE.CylinderGeometry(r1, r0, length, 6);
  g.translate(0, length / 2, 0);
  return soft(g);
}
/** A flat shape with no thickness on the low tier: a screen, a small star. */
function face(context: LookContext, shape: THREE.Shape, depth: number, bevel: number) {
  return context.tier === "low" ? new THREE.ShapeGeometry(shape, 2) : puffed(facets(context, "fine"), shape, depth, bevel);
}
/** A thin hoop: a lantern's rib or handle. */
function hoop(context: LookContext, r: number, tube: number, arc = Math.PI * 2) {
  if (context.tier !== "low") return ring(facets(context, "fine"), r, tube, [1, 1, 1], arc);
  const g = new THREE.TorusGeometry(r, tube, 3, 8, arc);
  g.rotateX(Math.PI / 2);
  return g;
}

type Ctx = LookContext;
type Companion = ItemFor<"companion">;
type Aura = ItemFor<"aura">;

/** Two glossy eyes with glints, looking along +z from `at`. Returns the
 * eye groups (scale their y to blink). */
function eyes(context: Ctx, parent: THREE.Object3D, at: THREE.Vector3, gap: number, r: number, color = "#1b1020") {
  const dark = mat(context, { color, stuff: "gloss", rough: 0.15 });
  const shine = mat(context, { color: "#ffffff", stuff: "flat" });
  return [-1, 1].map((side) => {
    const eye = new THREE.Group();
    eye.position.set(at.x + side * gap, at.y, at.z);
    eye.add(new THREE.Mesh(orb(context, r, [1, 1.15, 0.55]), dark));
    const glint = new THREE.Mesh(orb(context, r * 0.34, [1, 1, 0.5], "tiny", 0.6), shine);
    glint.position.set(r * 0.32, r * 0.4, r * 0.42);
    eye.add(glint);
    parent.add(eye);
    return eye;
  });
}

/** A blink every few seconds, from a seed: returns 0..1 eye openness. */
function blinker(seed: number) {
  const r = seeded(seed);
  const gaps = Array.from({ length: 8 }, () => 2.2 + r() * 3);
  const total = gaps.reduce((a, b) => a + b, 0);
  return (t: number) => {
    let u = (t + seed * 0.37) % total;
    for (const g of gaps) {
      if (u < g) return u > g - 0.14 ? Math.abs((u - (g - 0.07)) / 0.07) : 1;
      u -= g;
    }
    return 1;
  };
}

/** The starter: a folded paper bird, soft at every fold, flapping. */
function paperBird(context: Ctx, item: Companion): Animated {
  const FINE = facets(context, "fine");
  const g = new THREE.Group();
  const body = new THREE.Group();
  body.scale.setScalar(1.2);
  g.add(body);
  const c = item.art.colors;
  const paper = mat(context, { color: c.main, stuff: "cloth", rough: 0.8 });
  const fold = mat(context, { color: shade(c.main, -0.08), stuff: "cloth", rough: 0.8 });
  const beakColor = mat(context, { color: c.second ?? "#ff8f6b", stuff: "plastic", rough: 0.45 });
  const chest = new THREE.Mesh(orb(context, 0.06, [0.85, 0.8, 1.15], "body"), paper);
  body.add(chest);
  const head = new THREE.Group();
  head.position.set(0, 0.05, 0.045);
  body.add(head);
  head.add(new THREE.Mesh(orb(context, 0.042, [1, 1, 1], "body"), paper));
  const beak = new THREE.Mesh(stick(context, 0.014, 0.002, 0.028), beakColor);
  beak.rotation.x = Math.PI / 2;
  beak.position.set(0, -0.004, 0.034);
  head.add(beak);
  // On the head's surface, turned out a little: seen from the side too.
  const lids = eyes(context, head, new THREE.Vector3(0, 0.01, 0.036), 0.021, 0.0092);
  for (const e of lids) e.rotation.y = e.position.x > 0 ? 0.5 : -0.5;
  // Cheeks: a warm dot each side.
  for (const s of [-1, 1]) {
    const cheek = new THREE.Mesh(orb(context, 0.007, [1, 0.7, 0.4], "tiny"), beakColor);
    cheek.position.set(s * 0.027, -0.008, 0.03);
    head.add(cheek);
  }
  // Wings: a puffed, folded triangle each side, hinged at the shoulder.
  const wingShape = new THREE.Shape();
  wingShape.moveTo(0, 0.025);
  wingShape.quadraticCurveTo(0.05, 0.05, 0.085, 0.012);
  wingShape.quadraticCurveTo(0.05, -0.012, 0, -0.03);
  wingShape.closePath();
  const wings = [-1, 1].map((s) => {
    const hinge = new THREE.Group();
    hinge.position.set(s * 0.04, 0.01, 0);
    const wing = new THREE.Mesh(slab(context, wingShape, 0.007, 0.005), s < 0 ? fold : paper);
    // Tilted toward the viewer, so the wing reads as a shape, not an edge.
    wing.rotation.set(Math.PI / 2 - 0.9, 0, 0);
    wing.scale.x = s;
    hinge.add(wing);
    body.add(hinge);
    return { hinge, s };
  });
  // A fanned tail, the second colour at its tip.
  const tailShape = new THREE.Shape();
  tailShape.moveTo(-0.012, 0);
  tailShape.lineTo(-0.03, -0.06);
  tailShape.quadraticCurveTo(0, -0.07, 0.03, -0.06);
  tailShape.lineTo(0.012, 0);
  tailShape.closePath();
  const tail = new THREE.Mesh(slab(context, tailShape, 0.005, 0.003), fold);
  tail.rotation.x = -Math.PI / 2 - 0.5;
  tail.position.set(0, 0.0, -0.06);
  body.add(tail);
  const blink = blinker(3);
  return {
    group: g,
    update(t) {
      const flap = Math.sin(t * 9);
      for (const w of wings) w.hinge.rotation.z = w.s * (0.55 + 0.5 * flap);
      body.position.y = Math.sin(t * 2.2) * 0.012 - flap * 0.004;
      body.rotation.z = Math.sin(t * 1.1) * 0.08;
      head.rotation.set(Math.sin(t * 0.7) * 0.12, Math.sin(t * 0.45) * 0.35, Math.sin(t * 1.3) * 0.12);
      const open = blink(t);
      for (const e of lids) e.scale.y = Math.max(0.1, open);
    },
  };
}

/** A round little firefly with a glowing tail and see-through wings. */
function firefly(context: Ctx, item: Companion): Animated {
  const FINE = facets(context, "fine");
  const g = new THREE.Group();
  const body = new THREE.Group();
  g.add(body);
  const c = item.art.colors;
  const accent = c.accent ?? "#fff27a";
  const shell = mat(context, { color: c.main, stuff: "plastic", rough: 0.35 });
  body.add(new THREE.Mesh(orb(context, 0.05, [1, 0.95, 1], "body"), shell));
  const glowMat = mat(context, { color: accent, emissive: accent, glow: 1.6 + item.art.glow * 0.4, stuff: "plastic" });
  const tail = new THREE.Mesh(orb(context, 0.042, [0.95, 0.9, 1.1], "body"), glowMat);
  tail.position.set(0, -0.012, -0.055);
  body.add(tail);
  const halo = glowSprite(accent, 0.34, 0.55);
  halo.position.copy(tail.position);
  body.add(halo);
  const lids = eyes(context, body, new THREE.Vector3(0, 0.012, 0.044), 0.02, 0.011);
  const smile = new THREE.Mesh(
    line(context, [-1, 0, 1].map((u) => new THREE.Vector3(u * 0.008, -0.004 * (1 - u * u), 0)), 0.0022),
    mat(context, { color: "#1b1020", stuff: "plastic" }),
  );
  smile.position.set(0, -0.01, 0.049);
  body.add(smile);
  for (const s of [-1, 1]) {
    const stalk = new THREE.Mesh(
      line(context, [new THREE.Vector3(s * 0.012, 0.045, 0.02), new THREE.Vector3(s * 0.022, 0.07, 0.03), new THREE.Vector3(s * 0.03, 0.082, 0.02)], 0.0025),
      shell,
    );
    body.add(stalk);
    const tip = new THREE.Mesh(orb(context, 0.007, [1, 1, 1], "tiny"), glowMat);
    tip.position.set(s * 0.03, 0.082, 0.02);
    body.add(tip);
  }
  // Wings of light: two teardrops a side, see-through and glowing faintly
  // in the tail's colour, brighter where they overlap.
  // Clear in the middle, bright at the rim, a vein down the centre: the
  // light reads as a wing, the child shows through it.
  const wingMat = new THREE.ShaderMaterial({
    uniforms: { uC: { value: new THREE.Color(accent).lerp(new THREE.Color("#ffffff"), 0.6) }, uO: { value: 1 } },
    vertexShader: `varying vec2 vS; void main(){ vS = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uC; uniform float uO; varying vec2 vS;
      void main(){
        vec2 q = (vS - vec2(0.024, 0.036)) / vec2(0.022, 0.036);
        float r = length(q);
        float rim = smoothstep(0.5, 0.95, r);
        float vein = exp(-pow((q.x - q.y * 0.35) * 7.0, 2.0)) * smoothstep(1.0, 0.2, r);
        float a = (0.14 + 0.55 * rim + 0.4 * vein) * uO;
        gl_FragColor = vec4(uC, a);
        #include <colorspace_fragment>
      }`,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  wingMat.userData.own = true;
  const teardrop = new THREE.Shape();
  teardrop.moveTo(0, 0);
  teardrop.bezierCurveTo(0.032, 0.004, 0.056, 0.046, 0.032, 0.066);
  teardrop.bezierCurveTo(0.012, 0.078, -0.006, 0.034, 0, 0);
  const wingGeo = new THREE.ShapeGeometry(teardrop, context.tier === "low" ? 3 : 8).rotateX(-Math.PI / 2);
  const wings = [-1, 1].map((s) => {
    const hinge = new THREE.Group();
    hinge.position.set(s * 0.02, 0.042, -0.006);
    for (const [size, sweep, tilt] of [[1.4, 0.35, 0.25], [1, 0.95, 0.1]] as const) {
      const wing = new THREE.Mesh(wingGeo, wingMat);
      wing.scale.set(s * size, size, size);
      wing.rotation.set(tilt, s * sweep, 0);
      wing.renderOrder = 3;
      hinge.add(wing);
    }
    // A soft light around each pair, so the wings read as glowing.
    const shine = glowSprite(accent, 0.2, 0.35);
    shine.position.set(s * 0.05, 0.02, -0.03);
    hinge.add(shine);
    body.add(hinge);
    return { hinge, s };
  });
  const blink = blinker(5);
  return {
    group: g,
    update(t) {
      for (const w of wings) w.hinge.rotation.z = w.s * (0.3 + 0.4 * Math.sin(t * 24));
      wingMat.uniforms.uO!.value = 0.85 + 0.15 * Math.sin(t * 3 + 1);
      body.position.set(Math.sin(t * 0.9) * 0.02, Math.sin(t * 2.6) * 0.014, 0);
      body.rotation.y = Math.sin(t * 0.6) * 0.4;
      const pulse = 0.5 + 0.5 * Math.sin(t * 3);
      halo.material.opacity = 0.35 + 0.35 * pulse;
      tail.scale.setScalar(0.96 + 0.06 * pulse);
      const open = blink(t);
      for (const e of lids) e.scale.y = Math.max(0.1, open);
    },
  };
}

/** A soft rounded robot with a screen face and a glowing antenna. */
function cubeBot(context: Ctx, item: Companion): Animated {
  const FINE = facets(context, "fine");
  const g = new THREE.Group();
  const body = new THREE.Group();
  g.add(body);
  const c = item.art.colors;
  const accent = c.accent ?? "#43f0ff";
  const shellMat = mat(context, { color: c.main, stuff: "plastic", rough: 0.32 });
  const head = new THREE.Mesh(context.tier === "low" ? new RoundedBoxGeometry(0.12, 0.1, 0.1, 1, 0.0299) : box({ seg: FINE.seg, flat: false }, 0.12, 0.1, 0.1, 0.03), shellMat);
  body.add(head);
  const screenShape = new THREE.Shape();
  screenShape.moveTo(-0.04, -0.028);
  screenShape.lineTo(0.04, -0.028);
  screenShape.quadraticCurveTo(0.048, -0.028, 0.048, -0.02);
  screenShape.lineTo(0.048, 0.02);
  screenShape.quadraticCurveTo(0.048, 0.028, 0.04, 0.028);
  screenShape.lineTo(-0.04, 0.028);
  screenShape.quadraticCurveTo(-0.048, 0.028, -0.048, 0.02);
  screenShape.lineTo(-0.048, -0.02);
  screenShape.quadraticCurveTo(-0.048, -0.028, -0.04, -0.028);
  const screen = new THREE.Mesh(face(context, screenShape, 0.003, 0.002), mat(context, { color: c.second ?? "#2a2350", stuff: "gloss" }));
  screen.position.z = 0.05;
  body.add(screen);
  const glow = mat(context, { color: accent, emissive: accent, glow: 1.5 + item.art.glow * 0.4, stuff: "plastic" });
  const lights = [-1, 1].map((s) => {
    const e = new THREE.Mesh(orb(context, 0.009, [1, 1.3, 0.5]), glow);
    e.position.set(s * 0.019, 0.004, 0.055);
    body.add(e);
    return e;
  });
  const mouth = new THREE.Mesh(line(context, [-1, 0, 1].map((u) => new THREE.Vector3(u * 0.01, -0.004 * (1 - u * u), 0)), 0.0026), glow);
  mouth.position.set(0, -0.013, 0.055);
  body.add(mouth);
  for (const s of [-1, 1]) {
    const ear = new THREE.Mesh(stick(context, 0.016, 0.016, 0.01), mat(context, { color: shade(c.main, -0.15), stuff: "plastic" }));
    ear.rotation.z = (s * Math.PI) / 2;
    ear.position.set(s * 0.06, 0, 0);
    body.add(ear);
  }
  const antenna = new THREE.Mesh(stick(context, 0.004, 0.004, 0.035), shellMat);
  antenna.position.y = 0.05;
  body.add(antenna);
  const bulb = new THREE.Mesh(orb(context, 0.011), glow);
  bulb.position.y = 0.09;
  body.add(bulb);
  const halo = glowSprite(accent, 0.16, 0.6);
  halo.position.y = 0.09;
  body.add(halo);
  // A little hover jet underneath.
  const jet = glowSprite(accent, 0.12, 0.4);
  jet.position.y = -0.065;
  body.add(jet);
  const blink = blinker(9);
  return {
    group: g,
    update(t) {
      body.position.y = Math.sin(t * 2) * 0.012;
      body.rotation.set(Math.sin(t * 0.8) * 0.06, Math.sin(t * 0.5) * 0.3, Math.sin(t * 1.2) * 0.05);
      const open = blink(t);
      for (const l of lights) l.scale.y = Math.max(0.15, open);
      halo.material.opacity = 0.4 + 0.3 * Math.sin(t * 4);
      jet.material.opacity = 0.25 + 0.15 * Math.sin(t * 17);
    },
  };
}

/** A paper lantern with a sleepy, glowing smile. */
function lantern(context: Ctx, item: Companion): Animated {
  const FINE = facets(context, "fine");
  const g = new THREE.Group();
  const body = new THREE.Group();
  g.add(body);
  const c = item.art.colors;
  const accent = c.accent ?? "#ff9a3c";
  const paper = mat(context, { color: c.main, emissive: accent, glow: 0.6 + item.art.glow * 0.25, stuff: "plastic", rough: 0.7 });
  const trim = mat(context, { color: c.second ?? "#3b2a5a", stuff: "plastic", rough: 0.5 });
  body.add(new THREE.Mesh(orb(context, 0.07, [1, 0.88, 1], "body", 1.2), paper));
  // Ribs round the paper.
  for (let i = 0; i < 3; i++) {
    const y = -0.03 + i * 0.03;
    const r = Math.sqrt(Math.max(0, 1 - (y / (0.07 * 0.88)) ** 2)) * 0.071;
    const rib = new THREE.Mesh(hoop(context, r, 0.0028), mat(context, { color: shade(c.main, -0.12), stuff: "plastic" }));
    rib.position.y = y;
    body.add(rib);
  }
  for (const s of [-1, 1]) {
    const cap = new THREE.Mesh(
      context.tier === "low" ? new THREE.CylinderGeometry(0.036, 0.034, 0.014, 8).translate(0, 0.007, 0) : turned(FINE, [[0, 0], [0.034, 0.0], [0.036, 0.012], [0, 0.014]], 1, 0.8, 6),
      trim,
    );
    cap.position.y = s > 0 ? 0.056 : -0.07;
    body.add(cap);
  }
  const handle = new THREE.Mesh(hoop(context, 0.02, 0.0035, Math.PI), trim);
  handle.rotation.set(Math.PI / 2, 0, 0);
  handle.position.y = 0.07;
  body.add(handle);
  const tassel = new THREE.Mesh(stick(context, 0.008, 0.003, 0.03), mat(context, { color: accent, stuff: "cloth" }));
  tassel.position.y = -0.1;
  body.add(tassel);
  const ink = mat(context, { color: c.second ?? "#3b2a5a", stuff: "plastic" });
  // Content, closed eyes and a small smile, drawn on the paper.
  const arcs = [-1, 1].map((s) => {
    const a = new THREE.Mesh(line(context, [-1, 0, 1].map((u) => new THREE.Vector3(u * 0.008, 0.004 * (1 - u * u), 0)), 0.0022), ink);
    // On the paper's surface (an ellipsoid 0.07 round, 0.88 tall).
    a.position.set(s * 0.02, 0.008, 0.0685);
    a.rotation.y = s * 0.3;
    body.add(a);
    return a;
  });
  const smile = new THREE.Mesh(line(context, [-1, 0, 1].map((u) => new THREE.Vector3(u * 0.009, -0.005 * (1 - u * u), 0)), 0.0022), ink);
  smile.position.set(0, -0.012, 0.0705);
  body.add(smile);
  const halo = glowSprite(accent, 0.42, 0.5);
  body.add(halo);
  return {
    group: g,
    update(t) {
      body.position.y = Math.sin(t * 1.4) * 0.014;
      body.rotation.z = Math.sin(t * 1.1) * 0.12;
      tassel.rotation.z = -Math.sin(t * 1.1 - 0.6) * 0.3;
      halo.material.opacity = 0.42 + 0.12 * Math.sin(t * 2.3);
      for (const a of arcs) a.scale.y = 1 + 0.2 * Math.sin(t * 0.8);
    },
  };
}

/** A small whale that swims in the air, stars on its back. */
function starWhale(context: Ctx, item: Companion): Animated {
  const FINE = facets(context, "fine");
  const g = new THREE.Group();
  const body = new THREE.Group();
  g.add(body);
  const c = item.art.colors;
  const accent = c.accent ?? "#ffe27a";
  const skin = mat(context, { color: c.main, stuff: "plastic", rough: 0.4 });
  const belly = mat(context, { color: c.second ?? "#9fd8ff", stuff: "plastic", rough: 0.45 });
  const main = new THREE.Mesh(orb(context, 0.065, [0.9, 0.82, 1.35], "body", 1.2), skin);
  body.add(main);
  const under = new THREE.Mesh(orb(context, 0.058, [0.78, 0.62, 1.2], "body"), belly);
  under.position.set(0, -0.018, 0.012);
  body.add(under);
  const tail = new THREE.Group();
  tail.position.set(0, 0.006, -0.08);
  body.add(tail);
  const stem = new THREE.Mesh(stick(context, 0.026, 0.014, 0.04), skin);
  stem.rotation.x = -Math.PI / 2;
  tail.add(stem);
  const fluke = new THREE.Shape();
  fluke.moveTo(0, 0);
  fluke.quadraticCurveTo(0.03, 0.006, 0.05, 0.03);
  fluke.quadraticCurveTo(0.03, 0.03, 0, 0.012);
  fluke.quadraticCurveTo(-0.03, 0.03, -0.05, 0.03);
  fluke.quadraticCurveTo(-0.03, 0.006, 0, 0);
  const flukes = new THREE.Mesh(slab(context, fluke, 0.006, 0.004), skin);
  flukes.rotation.x = -Math.PI / 2;
  flukes.position.z = -0.035;
  tail.add(flukes);
  const fins = [-1, 1].map((s) => {
    const fin = new THREE.Mesh(orb(context, 0.022, [1.3, 0.25, 0.7]), skin);
    fin.position.set(s * 0.06, -0.02, 0.02);
    fin.rotation.z = s * -0.5;
    body.add(fin);
    return { fin, s };
  });
  const lids = eyes(context, body, new THREE.Vector3(0, 0.008, 0.07), 0.034, 0.008);
  for (const e of lids) e.rotation.y = e.position.x > 0 ? 0.5 : -0.5;
  const starMat = mat(context, { color: accent, emissive: accent, glow: 1.4 + item.art.glow * 0.3, stuff: "plastic" });
  const starShape = new THREE.Shape();
  for (let i = 0; i <= 10; i++) {
    const a = (i / 10) * Math.PI * 2 + Math.PI / 2;
    const r = i % 2 === 0 ? 0.011 : 0.005;
    if (i === 0) starShape.moveTo(Math.cos(a) * r, Math.sin(a) * r);
    else starShape.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  const random = seeded(12);
  for (let i = 0; i < 5; i++) {
    const s = new THREE.Mesh(face(context, starShape, 0.002, 0.0015), starMat);
    const a = -0.6 + random() * 1.2;
    const z = -0.05 + i * 0.025;
    s.position.set(Math.sin(a) * 0.05, 0.048 - Math.abs(a) * 0.01, z);
    s.lookAt(s.position.clone().multiplyScalar(2).add(new THREE.Vector3(0, 0.05, 0)));
    s.scale.setScalar(0.7 + random() * 0.6);
    body.add(s);
  }
  if (item.art.glow > 0) {
    const halo = glowSprite(c.second ?? accent, 0.46, 0.28);
    body.add(halo);
    g.add(
      sparkles({
        count: 10 * context.settings.particles + 2,
        radius: 0.12,
        height: 0.2,
        colors: [accent, "#ffffff"],
        size: 0.03,
        speed: 0.18,
        shape: "star",
        seed: 21,
        time: context.time,
        pixelRatio: context.pixelRatio,
      }),
    );
  }
  body.rotation.y = 0.5;
  const blink = blinker(13);
  return {
    group: g,
    update(t) {
      body.position.y = Math.sin(t * 1.3) * 0.016;
      body.rotation.set(Math.sin(t * 1.3 + 0.8) * 0.12, 0.5 + Math.sin(t * 0.4) * 0.35, 0);
      tail.rotation.x = Math.sin(t * 2.6) * 0.35;
      for (const f of fins) f.fin.rotation.x = Math.sin(t * 2.6 + f.s) * 0.3;
      const open = blink(t);
      for (const e of lids) e.scale.y = Math.max(0.1, open);
    },
  };
}

export function buildCompanion(context: Ctx, item: RewardItem): Animated {
  const friend = item as Companion;
  const made = (() => {
    switch (friend.art.shape) {
      case "firefly":
        return firefly(context, friend);
      case "cube-bot":
        return cubeBot(context, friend);
      case "lantern":
        return lantern(context, friend);
      case "star-whale":
        return starWhale(context, friend);
      case "paper-bird":
      default:
        return paperBird(context, friend);
    }
  })();
  // A size up from a hand's span: a friend's face reads on a phone.
  made.group.scale.multiplyScalar(1.15);
  return made;
}

/* ---------- auras ---------- */

/** A soft column of light round the child, brightest at the floor and
 * fading upward, its bands drifting up. Open, double-sided, additive: it
 * tints the child's edges and never covers the face. */
function column(context: Ctx, a: THREE.ColorRepresentation, b: THREE.ColorRepresentation, strength: number) {
  const segs = context.tier === "low" ? 16 : 40;
  const g = new THREE.CylinderGeometry(0.42, 0.58, 1.9, segs, 1, true);
  g.translate(0, 0.95, 0);
  const m = new THREE.ShaderMaterial({
    uniforms: { uTime: context.time, uA: { value: new THREE.Color(a) }, uB: { value: new THREE.Color(b) }, uS: { value: strength } },
    vertexShader: `varying vec2 vUv; varying vec3 vN; varying vec3 vV;
      void main(){ vUv = uv; vec4 mv = modelViewMatrix * vec4(position,1.0); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }`,
    fragmentShader: /* glsl */ `uniform float uTime, uS; uniform vec3 uA, uB; varying vec2 vUv; varying vec3 vN; varying vec3 vV;
      void main(){
        float edge = pow(1.0 - abs(dot(vN, vV)), 2.0);
        float bands = 0.6 + 0.4 * sin(vUv.y * 14.0 - uTime * 1.6 + vUv.x * 12.566);
        float fade = pow(1.0 - vUv.y, 1.7);
        float a = fade * (0.05 + 0.32 * edge) * bands * uS;
        vec3 c = mix(uA, uB, clamp(vUv.y * 1.2 + 0.15 * sin(uTime * 0.7 + vUv.x * 6.283), 0.0, 1.0));
        gl_FragColor = vec4(c * a, a);
      }`,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
  });
  m.userData.own = true;
  const mesh = new THREE.Mesh(g, m);
  mesh.renderOrder = 4;
  return mesh;
}

/** Smooth, glossy crystals turning slowly up and round the child: one
 * instanced draw. */
function crystals(context: Ctx, count: number, radius: number, colors: THREE.ColorRepresentation[], seed: number) {
  const n = Math.max(4, Math.round(count * context.settings.particles));
  const FINE = facets(context, "fine");
  // On low a cut gem of eight faces; above it a smooth, rounded one.
  const geometry = context.tier === "low" ? new THREE.OctahedronGeometry(0.03, 0).scale(0.9, 1.4, 0.9) : limb(FINE, 0.03, 0.004, 0.08, 0.6).translate(0, -0.04, 0);
  const material = new THREE.MeshStandardMaterial({ color: "#ffffff", roughness: 0.15, metalness: 0.1, emissive: new THREE.Color(colors[0]!), emissiveIntensity: 0.6, transparent: true, opacity: 0.9 });
  material.userData.own = true;
  const inst = new THREE.InstancedMesh(geometry, material, n);
  inst.frustumCulled = false;
  const random = seeded(seed);
  const seeds = Array.from({ length: n }, () => [random(), random(), random()] as const);
  const tint = new THREE.Color();
  seeds.forEach(([, , c], i) => inst.setColorAt(i, tint.set(colors[Math.floor(c * colors.length) % colors.length]!)));
  const m4 = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const e = new THREE.Euler();
  const pos = new THREE.Vector3();
  const sc = new THREE.Vector3();
  const update = (t: number) => {
    seeds.forEach(([a, b, c], i) => {
      const life = (b + t * (0.05 + c * 0.04)) % 1;
      const ang = a * Math.PI * 2 + t * 0.5 + life * 2.4;
      // Keep clear of the front, where the face is: a gap round +z.
      const front = Math.cos(ang - Math.PI / 2);
      const rr = radius + 0.08 * Math.sin(a * 17 + t) + Math.max(0, front) * 0.12;
      pos.set(Math.cos(ang) * rr, 0.1 + life * 1.6, Math.sin(ang) * rr);
      e.set(t * (0.6 + c), t + a * 10, 0.4);
      q.setFromEuler(e);
      // Passing in front of the child they shrink away: nothing ever
      // crosses the face, at any framing.
      const ahead = THREE.MathUtils.smoothstep(Math.sin(ang), 0.05, 0.5);
      const s = (0.7 + c * 0.8) * Math.min(1, Math.sin(Math.PI * life) * 2.2) * (1 - ahead);
      sc.setScalar(s);
      m4.compose(pos, q, sc);
      inst.setMatrixAt(i, m4);
    });
    inst.instanceMatrix.needsUpdate = true;
  };
  update(0);
  return { mesh: inst, update };
}

/** Thin soft rays turning slowly behind the child. */
function rays(context: Ctx, color: THREE.ColorRepresentation) {
  const g = new THREE.Group();
  const m = new THREE.MeshBasicMaterial({ color, map: null, transparent: true, opacity: 0.12, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
  m.userData.own = true;
  const n = context.tier === "low" ? 6 : 12;
  for (let i = 0; i < n; i++) {
    const shape = new THREE.Shape();
    shape.moveTo(-0.01, 0.15);
    shape.lineTo(0.01, 0.15);
    shape.lineTo(0.05, 1.2);
    shape.lineTo(-0.05, 1.2);
    shape.closePath();
    const ray = new THREE.Mesh(new THREE.ShapeGeometry(shape), m);
    ray.rotation.z = (i / n) * Math.PI * 2;
    g.add(ray);
  }
  g.position.set(0, 0.95, -0.45);
  g.renderOrder = 3;
  return g;
}

export function buildAura(context: Ctx, item: RewardItem): Animated {
  const aura = item as Aura;
  const g = new THREE.Group();
  const c = aura.art.colors;
  const accent = c.accent ?? c.main;
  const second = c.second ?? accent;
  const updates: ((t: number) => void)[] = [];
  const glowBoost = 1 + aura.art.glow * 0.15;
  const motes = (count: number, options: Partial<Parameters<typeof sparkles>[0]>) => {
    const sp = sparkles({
      count: count * context.settings.particles,
      radius: 0.5,
      height: 1.6,
      colors: [c.main, accent, "#ffffff"],
      size: 0.07,
      time: context.time,
      pixelRatio: context.pixelRatio,
      ...options,
    });
    g.add(sp);
    return sp;
  };
  /** A soft glow behind the child, low enough to halo the shoulders. */
  const backGlow = (color: THREE.ColorRepresentation, size: number, opacity: number) => {
    const halo = glowSprite(color, size, opacity);
    halo.position.set(0, 0.8, -0.45);
    halo.renderOrder = 2;
    g.add(halo);
    return halo;
  };
  switch (aura.art.shape) {
    case "soft-glow": {
      g.add(groundGlow(accent, 0.75, context.time, 0.4));
      const halo = backGlow(c.main, 2.0, 0.4 * glowBoost);
      updates.push((t) => (halo.material.opacity = (0.36 + 0.1 * Math.sin(t * 1.2)) * glowBoost));
      motes(12, { shape: "dot", speed: 0.06, size: 0.06, radius: 0.55, fill: 0.8 });
      break;
    }
    case "fireflies": {
      g.add(groundGlow(accent, 0.8, context.time, 0.6));
      backGlow(accent, 1.4, 0.16 * glowBoost);
      motes(32, { shape: "dot", speed: 0.05, swirl: 0.3, size: 0.08, radius: 0.62, fill: 0.85, colors: [c.main, accent] });
      break;
    }
    case "crystal-column": {
      g.add(column(context, c.main, second, glowBoost));
      const s = crystals(context, 14, 0.52, [c.main, second], 4);
      g.add(s.mesh);
      updates.push(s.update);
      motes(24, { shape: "diamond", speed: 0.16, size: 0.08, colors: [c.main, second, "#ffffff"] });
      g.add(groundGlow(c.main, 0.9, context.time, 1));
      break;
    }
    case "prism":
    default: {
      g.add(column(context, c.main, second, 1.2 * glowBoost));
      const s = crystals(context, 22, 0.56, [c.main, second, accent], 9);
      g.add(s.mesh);
      updates.push(s.update);
      const r = rays(context, c.main);
      g.add(r);
      updates.push((t) => (r.rotation.z = t * 0.12));
      motes(40, { shape: "star", speed: 0.2, size: 0.09, colors: [c.main, second, accent, "#ffffff"] });
      g.add(groundGlow(c.main, 1.0, context.time, 1.2));
      backGlow(second, 2.1, 0.22 * glowBoost);
      break;
    }
  }
  return { group: g, update: (t) => updates.forEach((u) => u(t)) };
}
