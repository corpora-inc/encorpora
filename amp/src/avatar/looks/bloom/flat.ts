/**
 * Bloom, flat: the same child drawn with canvas 2D, no three.js. It paints
 * at once while the 3D half loads, and stays wherever WebGL is missing or
 * lost, so an avatar is never blank. Same proportions (body.ts `dims`), the
 * same framing per view kind (index.ts `frame`), the same soft, round
 * shapes, lit from the upper left; much less detail.
 */
import { catalogItem, type RewardItem } from "../../../rewards/catalog";
import type { Outfit } from "../../../rewards/outfit";
import type { FlatLook, ViewKind } from "../../look";

type C = CanvasRenderingContext2D;
type P = (x: number, y: number) => [number, number];

const DAIS = 0.12;
const HEAD_R = 0.19;
/** How far the child turns toward the viewer's left, as the 3D one
 * stands: its far side (the viewer's left) narrows, its features shift
 * that way, and the near ear shows. Small, so a 48 px badge still reads. */
const TURN = 0.2;

/** World to pixels for a turned body: the far half narrower. */
const turned = (p: P): P => (x, y) => p(x < 0 ? x * (1 - 0.5 * TURN) : x * (1 + 0.12 * TURN), y);

/** How far the turned face's features sit from the head's middle. */
const faceShift = (hr: number) => -TURN * hr * 0.32;

/** Lighter (k > 0) or darker (k < 0): mixed toward white or black. Hex
 * in, hex out, so a tint can be tinted again. */
function tint(hex: string, k: number) {
  const n = parseInt(hex.slice(1, 7), 16);
  const ch = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => Math.round(k > 0 ? v + (255 - v) * k : v * (1 + k)));
  return `#${ch.map((v) => Math.max(0, Math.min(255, v)).toString(16).padStart(2, "0")).join("")}`;
}

/** Two colours mixed, k of the way from a to b. */
function mix(a: string, b: string, k: number) {
  const n = parseInt(a.slice(1, 7), 16);
  const m = parseInt(b.slice(1, 7), 16);
  const ch = [16, 8, 0].map((sh) => Math.round(((n >> sh) & 255) * (1 - k) + ((m >> sh) & 255) * k));
  return `#${ch.map((v) => v.toString(16).padStart(2, "0")).join("")}`;
}

/** The child's measures, from its build: body.ts `dims`, simplified and
 * kept in step with it (this half loads without three.js). Older builds
 * have longer legs, a longer torso and a smaller head. */
function measures(outfit: Outfit) {
  const h = outfit.build.art.height ?? 1;
  const age = Math.max(-1, Math.min(1, (h - 1) / 0.08));
  const older = Math.max(0, age);
  const younger = Math.max(0, -age);
  const b = Math.max(0, (outfit.build.art.build ?? 0.45) - 0.15 * older);
  const legs = h * (1 + 0.18 * older - 0.04 * younger);
  const t = Math.sqrt(h) * (1 + 0.09 * older - 0.02 * younger);
  const k = 1 - 0.14 * older + 0.03 * younger;
  const hr = HEAD_R * k;
  const hip = DAIS + 0.5 * legs;
  const neck = hip + 0.355 * t;
  const head = neck + 0.015 + 0.15 * k;
  const flat = new Set(["buzz", "crop", "headscarf"]);
  const hat: Record<string, number> = { beanie: 0.45, cap: 0.3, "flower-crown": 0.15, headphones: 0.2, wizard: 1.3, tiara: 0.4 };
  const worn = outfit.headwear ? (hat[outfit.headwear.art.shape] ?? 0) : 0;
  const top = Math.max(head + hr * (flat.has(outfit.hair.art.shape) ? 1.02 : 1.1), worn ? crown(outfit, head, hr) + hr * worn : 0);
  return { b, h, t, hr, older, hip, knee: hip - 0.22 * legs, ankle: hip - 0.42 * legs, shoulder: hip + 0.305 * t, neck, head, top, waist: 0.134 + 0.056 * b };
}

/** World to pixels, around the same focus the 3D camera frames. */
function view(kind: ViewKind, width: number, height: number, top: number, friend: boolean) {
  const aspect = width / height;
  const [focusY, spanW, spanH] =
    kind === "badge"
      ? [top - 0.25, 0.56, 0.58]
      : kind === "portrait"
        ? [top - 0.36, 0.8, 0.84]
        : [(top + 0.1) * 0.5 + 0.03, friend ? (aspect < 1 ? 1.34 : 1.5) : aspect < 0.7 ? 1.0 : aspect < 1 ? 1.24 : 1.5, (top + 0.1) * 1.04];
  const scale = Math.min(height / spanH, width / spanW);
  const p: P = (x, y) => [width / 2 + x * scale, height / 2 - (y - focusY) * scale];
  return { p, s: (w: number) => w * scale };
}

function blob(c: C, p: P, s: (w: number) => number, x: number, y: number, rx: number, ry: number, color: string, rot = 0) {
  const [px, py] = p(x, y);
  const g = c.createRadialGradient(px - s(rx) * 0.35, py - s(ry) * 0.4, 0, px, py, s(Math.max(rx, ry)) * 1.15);
  g.addColorStop(0, tint(color, 0.18));
  g.addColorStop(0.7, color);
  g.addColorStop(1, tint(color, -0.18));
  c.fillStyle = g;
  c.beginPath();
  c.ellipse(px, py, Math.max(0.5, s(rx)), Math.max(0.5, s(ry)), rot, 0, Math.PI * 2);
  c.fill();
}

/** A rounded limb from (x0, y0) to (x1, y1), radius r0 to r1. */
function limb(c: C, p: P, s: (w: number) => number, x0: number, y0: number, x1: number, y1: number, r0: number, r1: number, color: string) {
  const [ax, ay] = p(x0, y0);
  const [bx, by] = p(x1, y1);
  const a = Math.atan2(by - ay, bx - ax) + Math.PI / 2;
  const g = c.createLinearGradient(ax - Math.cos(a) * s(r0), ay, ax + Math.cos(a) * s(r0), ay);
  g.addColorStop(0, tint(color, 0.12));
  g.addColorStop(1, tint(color, -0.14));
  c.fillStyle = g;
  c.beginPath();
  c.arc(ax, ay, s(r0), a, a + Math.PI);
  c.arc(bx, by, s(r1), a + Math.PI, a + Math.PI * 2);
  c.closePath();
  c.fill();
}

/** Each place's colours as the 3D stage renders them (stage.ts `mood`,
 * after its haze and lights): sky top and horizon, floor far and near,
 * the dais rim and its ring. */
const PLACES: Record<string, { top: string; mid: string; floor: string; near: string; dais: string; ring: string }> = {
  "night-market": { top: "#3b2a60", mid: "#9a7493", floor: "#473263", near: "#5a4176", dais: "#f3dcc8", ring: "#ffc477" },
  "crystal-cave": { top: "#06202b", mid: "#1e6474", floor: "#1d5864", near: "#256874", dais: "#e4f4f2", ring: "#7ff0ff" },
  aurora: { top: "#141d46", mid: "#5a6f9e", floor: "#62769f", near: "#7d8fba", dais: "#eef3ff", ring: "#7dffb2" },
  "lantern-festival": { top: "#3a1438", mid: "#a8506a", floor: "#57284f", near: "#6a345e", dais: "#f6e2cf", ring: "#ffb35a" },
  galaxy: { top: "#08051f", mid: "#2a1a5c", floor: "#2b1b56", near: "#3a2766", dais: "#efe6ff", ring: "#ff8fe0" },
};

/** Scattered points, the same every frame. */
const scatter = (n: number, seed: number) =>
  Array.from({ length: n }, (_, i) => [((i * 0.6180339 + seed) % 1) * 2 - 1, (i * 0.3819661 + seed * 0.7) % 1] as const);

function stage(c: C, outfit: Outfit, kind: ViewKind, w: number, h: number, p: P, s: (v: number) => number) {
  const art = outfit.background.art;
  const { main, second = main, accent = second } = art.colors;
  const place = PLACES[art.shape] ?? {
    top: tint(second, 0.08),
    mid: mix(tint(second, 0.25), accent, 0.22),
    floor: tint(second, -0.3),
    near: tint(second, -0.12),
    dais: "#e9d3c2",
    ring: accent,
  };
  // The 3D camera looks a little down, so its floor meets the sky near the
  // child's shoulders: about a third of the way down a studio stage.
  const [, ground] = p(0, 0);
  const horizon = h * (kind === "studio" ? 0.35 : 0.52);
  const HORIZON = (ground - horizon) / s(1);
  const H = HORIZON;
  const sky = c.createLinearGradient(0, 0, 0, Math.max(1, horizon));
  sky.addColorStop(0, place.top);
  sky.addColorStop(1, place.mid);
  c.fillStyle = sky;
  c.fillRect(0, 0, w, h);
  const fill = (color: string, path: () => void, alpha = 1) => {
    c.globalAlpha = alpha;
    c.fillStyle = color;
    c.beginPath();
    path();
    c.fill();
    c.globalAlpha = 1;
  };
  const ellipse = (x: number, y: number, rx: number, ry: number, rot = 0) => () => {
    const [px, py] = p(x, y);
    c.ellipse(px, py, Math.max(0.5, s(rx)), Math.max(0.5, s(ry)), rot, 0, Math.PI * 2);
  };
  const poly = (pts: [number, number][]) => () => {
    for (const [i, [x, y]] of pts.entries()) {
      const [px, py] = p(x, y);
      if (i === 0) c.moveTo(px, py);
      else c.lineTo(px, py);
    }
    c.closePath();
  };
  const stars = (n: number, color: string, low = HORIZON + 0.1) => {
    for (const [i, [x, f]] of scatter(n, 0.13).entries()) fill(color, ellipse(x * 0.6, low + f * 0.6, 0.0035 + (i % 3) * 0.002, 0.0035 + (i % 3) * 0.002), 0.5 + (i % 4) * 0.12);
  };
  /** A sagging string of lights or lanterns across the sky. */
  const garland = (y: number, sag: number, n: number, draw: (x: number, y: number, i: number) => void) => {
    const at = (f: number) => [-0.62 + f * 1.24, y - sag * Math.sin(f * Math.PI)] as [number, number];
    wline(c, p, s, Array.from({ length: 17 }, (_, i) => at(i / 16)), "#2a1a2e", 0.004, 0.8);
    for (let i = 0; i < n; i++) draw(...at((i + 0.5) / n), i);
  };
  // What hangs in the sky.
  switch (art.shape) {
    case "night-market":
      for (const [y, sag] of [[H + 0.56, 0.05], [H + 0.47, 0.04]] as [number, number][])
        garland(y, sag, 9, (x, yy) => {
          wglow(c, p, s, x, yy - 0.01, 0.04, "#ffcf86", 0.5);
          fill("#fff4d6", ellipse(x, yy - 0.01, 0.008, 0.01));
        });
      break;
    case "crystal-cave":
      stars(36, "#bff6ff");
      break;
    case "aurora":
      stars(30, "#e8f6ff");
      // Curtains of light: green at the hem, violet above.
      c.save();
      c.globalCompositeOperation = "lighter";
      for (let i = 0; i < 44; i++) {
        const x = -0.66 + i * 0.03;
        const y0 = H + 0.3 + 0.05 * Math.sin(x * 5.5) + 0.02 * Math.sin(x * 14);
        const [px, pb] = p(x, y0);
        const [, pt] = p(x, y0 + 0.28 + 0.06 * Math.sin(x * 7));
        const g = c.createLinearGradient(0, pb, 0, pt);
        g.addColorStop(0, "rgba(125,255,178,0.55)");
        g.addColorStop(0.5, "rgba(125,255,178,0.22)");
        g.addColorStop(1, "rgba(180,156,255,0)");
        c.fillStyle = g;
        c.fillRect(px - s(0.017), pt, s(0.034), pb - pt);
      }
      c.restore();
      break;
    case "lantern-festival": {
      for (const [i, [x, f]] of scatter(40, 0.31).entries()) fill("#ffe2b0", ellipse(x * 0.6, H + 0.05 + f * 0.5, 0.003, 0.003), 0.35 + (i % 3) * 0.2);
      const lanterns = ["#ffe2b0", "#ffb35a", "#ff9fc4", "#ff8f6a"];
      const lantern = (x: number, y: number, r: number, color: string) => {
        wglow(c, p, s, x, y, r * 3, "#ffa05a", 0.5);
        const [px, py] = p(x - r, y + r * 1.25);
        const g = c.createLinearGradient(px, 0, px + s(r * 2), 0);
        g.addColorStop(0, tint(color, 0.3));
        g.addColorStop(1, tint(color, -0.12));
        c.fillStyle = g;
        c.beginPath();
        c.roundRect(px, py, s(r * 2), s(r * 2.5), s(r * 0.7));
        c.fill();
        for (const dy of [1.25, -1.25]) fill("#5a2a3a", ellipse(x, y + r * dy, r * 0.6, r * 0.14));
      };
      for (const [x, y, r] of [[-0.46, H + 0.12, 0.013], [0.47, H + 0.2, 0.012], [0.4, H + 0.04, 0.015]] as [number, number, number][]) lantern(x, y, r, "#ffb35a");
      for (const [row, y, sag] of [[0, H + 0.5, 0.04], [1, H + 0.42, 0.06]] as [number, number, number][])
        garland(y, sag, 8, (x, yy, i) => {
          if (Math.abs(x) < 0.2 && row === 1) return;
          const drop = 0.02 + ((i * 7 + row * 3) % 4) * 0.014;
          wline(c, p, s, [[x, yy], [x, yy - drop]], "#2a1a2e", 0.003);
          lantern(x, yy - drop - 0.03, 0.024, lanterns[(i + row * 2) % 4]!);
        });
      break;
    }
    case "galaxy": {
      stars(60, "#f2ecff", HORIZON);
      // The nebula band, low left to high right.
      c.save();
      c.globalCompositeOperation = "lighter";
      for (const [i, [x, y]] of ([[-0.6, H + 0.12], [-0.3, H + 0.22], [0, H + 0.3], [0.3, H + 0.38], [0.6, H + 0.46]] as [number, number][]).entries()) {
        const [px, py] = p(x, y);
        const g = c.createRadialGradient(px, py, 0, px, py, s(0.28));
        g.addColorStop(0, i % 2 ? "rgba(255,143,224,0.28)" : "rgba(180,156,255,0.3)");
        g.addColorStop(1, "rgba(0,0,0,0)");
        c.fillStyle = g;
        c.beginPath();
        c.ellipse(px, py, s(0.3), s(0.09), -0.3, 0, Math.PI * 2);
        c.fill();
      }
      c.restore();
      const planet = (x: number, y: number, r: number, base: string, band: string, ring: boolean) => {
        const ringPath = ellipse(x, y, r * 1.9, r * 0.42, -0.32);
        const [px, py] = p(x, y);
        c.save();
        c.beginPath();
        ellipse(x, y, r, r)();
        c.clip();
        const g = c.createRadialGradient(px - s(r * 0.4), py - s(r * 0.4), 0, px, py, s(r * 1.2));
        g.addColorStop(0, tint(base, 0.35));
        g.addColorStop(1, tint(base, -0.3));
        c.fillStyle = g;
        c.fillRect(px - s(r), py - s(r), s(r * 2), s(r * 2));
        for (let i = -3; i <= 3; i++) {
          c.save();
          c.translate(px, py);
          c.rotate(-0.32);
          c.globalAlpha = 0.35;
          c.fillStyle = band;
          c.fillRect(-s(r), s(i * r * 0.28), s(r * 2), s(r * 0.1));
          c.restore();
        }
        c.restore();
        if (!ring) return;
        c.strokeStyle = "rgba(232,214,255,0.7)";
        c.lineWidth = Math.max(1, s(r * 0.12));
        c.beginPath();
        ringPath();
        c.stroke();
      };
      planet(-0.5, H + 0.5, 0.17, "#b48ad8", "#f0c0e0", true);
      planet(0.44, H + 0.46, 0.075, "#3f7fd8", "#9fd8ff", true);
      planet(-0.28, H + 0.36, 0.025, "#e0a0b8", "#fff0f4", false);
      planet(-0.48, H + 0.27, 0.02, "#5a4ab0", "#9a8ae0", false);
      fill("#6a5a9a", ellipse(0.46, H + 0.18, 0.026, 0.022, 0.5));
      break;
    }
  }
  // Out-of-focus lights.
  for (let i = 0; i < 7; i++) {
    const x = ((i * 0.37 + 0.11) % 1) * w;
    const y = ((i * 0.23 + 0.07) % 0.6) * h;
    const r = (0.03 + ((i * 0.17) % 0.05)) * Math.max(w, h);
    const g = c.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, i % 2 ? accent : "#ffe7c2");
    g.addColorStop(1, "rgba(255,255,255,0)");
    c.globalAlpha = 0.22;
    c.fillStyle = g;
    c.fillRect(x - r, y - r, r * 2, r * 2);
  }
  c.globalAlpha = 1;
  if (kind === "badge") return;
  // On the horizon, behind the floor's edge.
  if (art.shape === "crystal-cave")
    for (const [x, wd] of [[-0.46, 0.16], [-0.14, 0.1], [0.2, 0.12], [0.48, 0.16]] as [number, number][]) {
      const [px, py] = p(x - wd / 2, H + 1);
      const g = c.createLinearGradient(px, 0, px + s(wd), 0);
      g.addColorStop(0, "rgba(9,40,50,0.7)");
      g.addColorStop(0.5, "rgba(20,70,84,0.55)");
      g.addColorStop(1, "rgba(9,40,50,0.7)");
      c.fillStyle = g;
      c.fillRect(px, py, s(wd), horizon - py);
    }
  if (art.shape === "aurora") {
    const hill = (x: number, y: number, rx: number, ry: number, color: string) => {
      const [px, py] = p(x, y);
      const g = c.createLinearGradient(0, py - s(ry), 0, py + s(ry));
      g.addColorStop(0, tint(color, 0.2));
      g.addColorStop(1, tint(color, -0.15));
      c.fillStyle = g;
      c.beginPath();
      ellipse(x, y, rx, ry)();
      c.fill();
    };
    hill(-0.42, H - 0.02, 0.5, 0.13, "#a9b8e0");
    hill(0.45, H - 0.04, 0.55, 0.16, "#bfccf3");
    for (const [x, y, ht] of [[-0.5, H + 0.06, 0.12], [-0.4, H + 0.08, 0.09], [0.46, H + 0.08, 0.13], [0.55, H + 0.05, 0.1]] as [number, number, number][]) {
      for (const k of [0, 0.35, 0.65]) fill("#26385e", poly([[x - ht * (0.42 - k * 0.25), y + ht * k], [x, y + ht * (k + 0.5)], [x + ht * (0.42 - k * 0.25), y + ht * k]]));
      fill("#eef3ff", poly([[x - ht * 0.1, y + ht * 1.0], [x, y + ht * 1.15], [x + ht * 0.1, y + ht * 1.0]]), 0.9);
    }
  }
  if (art.shape === "aurora") {
    // Snow below the hills: pale drifts on the floor.
    const floor = c.createLinearGradient(0, horizon, 0, h);
    floor.addColorStop(0, "#8f9fc8");
    floor.addColorStop(1, place.near);
    c.fillStyle = floor;
    c.fillRect(0, horizon, w, h);
    for (const [x, y, rx, ry] of [[-0.45, H - 0.2, 0.45, 0.07], [0.5, H - 0.32, 0.5, 0.08]] as [number, number, number, number][]) fill("#c9d4f4", ellipse(x, y, rx, ry), 0.55);
  }
  const floor = c.createLinearGradient(0, horizon, 0, h);
  floor.addColorStop(0, place.floor);
  floor.addColorStop(1, place.near);
  c.fillStyle = floor;
  if (art.shape !== "aurora") c.fillRect(0, horizon, w, h);
  // On the floor, either side of the child.
  if (art.shape === "night-market") {
    // Stalls as stage.ts places them: one behind the child, one either
    // side; a counter, two posts, a puffed awning with a cream trim and a
    // lamp under it.
    for (const [x, y, wd, color] of [[0.03, H + 0.17, 0.14, "#8fd3c7"], [-0.46, H + 0.28, 0.21, "#ff8f8f"], [0.5, H + 0.25, 0.2, "#ffc477"]] as [number, number, number, string][]) {
      const far = y < H + 0.2;
      const base = far ? H - 0.02 : H - 0.12;
      for (const sx of [-1, 1]) wline(c, p, s, [[x + sx * wd * 0.85, base], [x + sx * wd * 0.85, y]], "#5b3b4f", far ? 0.007 : 0.011);
      const glowY = y - 0.05;
      wglow(c, p, s, x, glowY, wd * 0.9, "#ffc477", 0.45);
      fill("#fff0c8", ellipse(x, glowY, 0.012, 0.012));
      const [cx, cy] = p(x, y);
      const g = c.createLinearGradient(0, cy - s(0.07), 0, cy + s(0.03));
      g.addColorStop(0, tint(color, 0.25));
      g.addColorStop(1, tint(color, -0.25));
      c.fillStyle = g;
      c.beginPath();
      c.ellipse(cx, cy, s(wd), s(wd * 0.36), 0, Math.PI, 0);
      c.ellipse(cx, cy, s(wd), s(wd * 0.1), 0, 0, Math.PI);
      c.fill();
      c.strokeStyle = "#fff3e6";
      c.lineWidth = Math.max(1, s(0.01));
      c.beginPath();
      c.ellipse(cx, cy, s(wd), s(wd * 0.1), 0, 0, Math.PI);
      c.stroke();
      // The counter, rounded, lit from the lamp above.
      const [kx, ky] = p(x, base + 0.05);
      const k = c.createRadialGradient(kx, ky - s(0.04), 0, kx, ky, s(wd));
      k.addColorStop(0, "#c482a8");
      k.addColorStop(1, "#6b4a62");
      c.fillStyle = k;
      c.beginPath();
      c.ellipse(kx, ky, s(wd * 0.85), s(far ? 0.04 : 0.075), 0, 0, Math.PI * 2);
      c.fill();
    }
  }
  if (art.shape === "crystal-cave") {
    const tones = ["#b9abf4", "#8fffd6", "#7ff0ff", "#c3a6ff"];
    for (const side of [-1, 1])
      for (let i = 0; i < 5; i++) {
        const x = side * (0.4 + i * 0.045 - (i % 2) * 0.04);
        const y = H - 0.3 + (i % 3) * 0.04;
        const ht = 0.22 + ((i * 7) % 5) * 0.06;
        const wd = 0.045 + (i % 2) * 0.02;
        const lean = side * (0.15 + (i % 3) * 0.1) * (i % 2 ? -1 : 1);
        const tone = tones[(i + (side > 0 ? 2 : 0)) % 4]!;
        wglow(c, p, s, x, y + ht * 0.4, ht * 0.7, tone, 0.25);
        const tip: [number, number] = [x + lean * ht * 0.5, y + ht];
        fill(tone, poly([[x - wd, y], [x - wd * 0.9, y + ht * 0.72], tip, [x + wd * 0.9, y + ht * 0.72], [x + wd, y]]), 0.85);
        fill("#ffffff", poly([[x - wd * 0.3, y + 0.01], [x - wd * 0.25, y + ht * 0.7], tip]), 0.35);
      }
  }
  // The dais: a rim in the place's pale stone round a top of its floor.
  const [dx, dy] = p(0, DAIS);
  const [, side] = p(0, DAIS - 0.03);
  c.fillStyle = tint(place.dais, -0.15);
  c.beginPath();
  c.ellipse(dx, side, s(0.7), s(0.14), 0, 0, Math.PI * 2);
  c.fill();
  c.fillStyle = place.dais;
  c.beginPath();
  c.ellipse(dx, dy, s(0.7), s(0.14), 0, 0, Math.PI * 2);
  c.fill();
  const top = c.createRadialGradient(dx, dy, 0, dx, dy, s(0.66));
  top.addColorStop(0, tint(place.near, 0.04));
  top.addColorStop(1, tint(place.floor, -0.15));
  c.fillStyle = top;
  c.beginPath();
  c.ellipse(dx, dy, s(0.64), s(0.12), 0, 0, Math.PI * 2);
  c.fill();
  c.strokeStyle = place.ring;
  c.lineWidth = Math.max(1, s(0.01));
  c.beginPath();
  c.ellipse(dx, dy, s(0.67), s(0.13), 0, 0, Math.PI * 2);
  c.stroke();
}

/** Hair behind the head (long styles), then over it. */
function hair(c: C, outfit: Outfit, p: P, s: (v: number) => number, head: number, front: boolean, R: number) {
  const shape = outfit.hair.art.shape;
  const color = outfit.hair.art.colors.main;
  const b = (x: number, y: number, rx: number, ry: number) => blob(c, p, s, x, y, rx, ry, color);
  if (!front) {
    if (shape === "straight" || shape === "wavy") {
      b(0, head - R * 0.3, R * 1.12, R * 1.05);
      for (const side of [-1, 1]) limb(c, p, s, side * R * 1.0, head - R * 1.85, side * R * 0.82, head + R * 0.3, R * 0.3, R * 0.36, color);
    }
    if (shape === "ponytail") limb(c, p, s, 0.12, head + 0.05, 0.2, head - 0.25, 0.05, 0.03, color);
    if (shape === "headscarf") b(0, head - 0.02, R * 1.24, R * 1.22);
    if (shape === "afro") b(0, head + 0.04, R * 1.45, R * 1.3);
    return;
  }
  switch (shape) {
    case "coils":
    case "afro":
      for (let i = 0; i < 9; i++) {
        const a = Math.PI * (0.05 + (0.9 * i) / 8);
        b(Math.cos(a) * R * 0.92, head + Math.sin(a) * R * 0.78 + 0.02, R * 0.34, R * 0.32);
      }
      b(0, head + R * 0.55, R * 0.9, R * 0.45);
      break;
    case "puffs":
      b(-R * 0.95, head + R * 0.75, R * 0.5, R * 0.5);
      b(R * 0.95, head + R * 0.75, R * 0.5, R * 0.5);
      b(0, head + R * 0.5, R * 1.0, R * 0.55);
      break;
    case "bun":
      b(0, head + R * 1.1, R * 0.42, R * 0.38);
      b(0, head + R * 0.48, R * 1.04, R * 0.6);
      break;
    case "buzz":
      b(0, head + R * 0.52, R * 0.98, R * 0.5);
      break;
    case "headscarf": {
      // The hood frames the face: over the brow, down both cheeks.
      b(0, head + R * 0.72, R * 1.14, R * 0.46);
      for (const side of [-1, 1]) b(side * R * 0.98, head - R * 0.12, R * 0.24, R * 0.82);
      blob(c, p, s, 0, head + R * 0.42, R * 0.86, R * 0.07, tint(color, 0.25));
      break;
    }
    default:
      // Straight, wavy, bob, crop, locs, braids, ponytail: a cap and a
      // fringe swept from a side part.
      b(0, head + R * 0.5, R * 1.06, R * 0.62);
      if (shape === "straight" || shape === "wavy") {
        blob(c, p, s, -R * 0.28, head + R * 0.36, R * 0.78, R * 0.3, color, 0.18);
        blob(c, p, s, R * 0.6, head + R * 0.42, R * 0.42, R * 0.26, color, -0.3);
        // The sides frame the face down to the jaw.
        for (const side of [-1, 1]) blob(c, p, s, side * R * 0.95, head - R * 0.15, R * 0.2, R * 0.62, color);
        break;
      }
      b(-R * 0.5, head + R * 0.25, R * 0.5, R * 0.3);
      b(R * 0.45, head + R * 0.3, R * 0.55, R * 0.28);
      if (shape === "bob") {
        b(-R * 0.95, head - R * 0.2, R * 0.3, R * 0.55);
        b(R * 0.95, head - R * 0.2, R * 0.3, R * 0.55);
      }
  }
}

function face(c: C, outfit: Outfit, p: P, s: (v: number) => number, head: number, hr: number) {
  const k = hr / 0.172;
  const shape = outfit.face.art.shape;
  const dx = faceShift(hr);
  const eh = (shape === "sleepy" ? 0.026 : shape === "gentle" ? 0.04 : 0.044) * k;
  for (const side of [-1, 1]) {
    const ew = 0.034 * k * (side < 0 ? 1 - TURN * 0.6 : 1);
    const [ex, ey] = p(dx + side * 0.064 * k, head - 0.012 * k);
    c.fillStyle = "#fffdf8";
    c.beginPath();
    c.ellipse(ex, ey, s(ew), s(eh), 0, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = outfit.face.art.colors.main;
    c.beginPath();
    c.ellipse(ex, ey + s(0.003), s(ew * 0.8), s(Math.min(eh * 0.86, ew * 0.95)), 0, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = "#120a14";
    c.beginPath();
    c.ellipse(ex, ey + s(0.002), s(ew * 0.38), s(ew * 0.46), 0, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = "#ffffff";
    c.beginPath();
    c.arc(ex + s(0.009 * k), ey - s(0.012 * k), s(0.0085 * k), 0, Math.PI * 2);
    c.fill();
    c.strokeStyle = "#2a1622";
    c.lineCap = "round";
    c.lineWidth = Math.max(1, s(0.006));
    c.beginPath();
    c.ellipse(ex, ey, s(ew * 1.05), s(eh * 1.03), 0, Math.PI * 1.08, Math.PI * 1.92);
    c.stroke();
    // Brows.
    const [bx, by] = p(dx + side * 0.068 * k, head + (-0.012 + 0.044 + 0.024) * k);
    c.strokeStyle = tint(outfit.hair.art.shape === "headscarf" ? "#2e1c16" : outfit.hair.art.colors.main, -0.15);
    c.lineWidth = Math.max(1, s(0.01));
    c.beginPath();
    c.moveTo(bx - s(0.02), by + s(0.003));
    c.quadraticCurveTo(bx, by - s(0.004), bx + s(0.02), by + s(0.003));
    c.stroke();
    // Blush.
    const [cx, cy] = p(dx + side * 0.1 * k, head - 0.058 * k);
    const g = c.createRadialGradient(cx, cy, 0, cx, cy, s(0.035));
    g.addColorStop(0, "rgba(255,90,120,0.45)");
    g.addColorStop(1, "rgba(255,90,120,0)");
    c.fillStyle = g;
    c.fillRect(cx - s(0.04), cy - s(0.04), s(0.08), s(0.08));
  }
  // A soft nose, then the mouth.
  const [nx, ny] = p(dx * 1.4, head - 0.04 * k);
  c.fillStyle = "rgba(120,50,40,0.22)";
  c.beginPath();
  c.ellipse(nx, ny, s(0.008 * k), s(0.006 * k), 0, 0, Math.PI * 2);
  c.fill();
  const [mx, my] = p(dx, head - 0.074 * k);
  c.strokeStyle = "#2a1622";
  c.lineWidth = Math.max(1, s(0.007));
  c.beginPath();
  c.moveTo(mx - s(0.022), my);
  c.quadraticCurveTo(mx, my + s(0.02), mx + s(0.022), my);
  c.stroke();
}

/** The torso from the hips to the neck: round shoulders, a soft belly,
 * the 3D body's profile in outline. */
function torso(c: C, p: P, s: (v: number) => number, m: ReturnType<typeof measures>, color: string) {
  const sw = 0.142 + 0.062 * m.b;
  const pts: [number, number][] = [
    [0.1 + 0.04 * m.b, m.hip - 0.07],
    [sw + 0.01, m.hip + 0.06 * m.t],
    [sw + 0.004, m.hip + 0.2 * m.t],
    [0.134 + 0.046 * m.b + 0.012, m.hip + 0.29 * m.t],
    [0.095 + 0.024 * m.b, m.hip + 0.338 * m.t],
    [0.05, m.hip + 0.36 * m.t],
  ];
  const path = () => {
    c.beginPath();
    const all = [...pts.map(([x, y]) => [x, y] as const), ...pts.map(([x, y]) => [-x, y] as const).reverse()];
    const first = p(all[0]![0], all[0]![1]);
    c.moveTo(first[0], first[1]);
    for (let i = 1; i < all.length - 1; i++) {
      const [ax, ay] = p(all[i]![0], all[i]![1]);
      const [bx, by] = p((all[i]![0] + all[i + 1]![0]) / 2, (all[i]![1] + all[i + 1]![1]) / 2);
      c.quadraticCurveTo(ax, ay, bx, by);
    }
    const last = p(all[all.length - 1]![0], all[all.length - 1]![1]);
    c.lineTo(last[0], last[1]);
    const [bx, by] = p(0, m.hip - 0.085);
    c.quadraticCurveTo(bx, by, first[0], first[1]);
    c.closePath();
  };
  const [cx, cy] = p(-0.05, m.hip + 0.22 * m.t);
  const g = c.createRadialGradient(cx, cy, 0, cx, cy, s(0.3));
  g.addColorStop(0, tint(color, 0.16));
  g.addColorStop(0.65, color);
  g.addColorStop(1, tint(color, -0.2));
  path();
  c.fillStyle = g;
  c.fill();
  return path;
}

/** A stroke through world points. */
function wline(c: C, p: P, s: (v: number) => number, pts: [number, number][], color: string, width: number, alpha = 1) {
  c.beginPath();
  for (const [i, [x, y]] of pts.entries()) {
    const [px, py] = p(x, y);
    if (i === 0) c.moveTo(px, py);
    else c.lineTo(px, py);
  }
  c.strokeStyle = color;
  c.globalAlpha = alpha;
  c.lineWidth = Math.max(1, s(width));
  c.lineCap = "round";
  c.lineJoin = "round";
  c.stroke();
  c.globalAlpha = 1;
}

/** A world-space glow, added over what is there. */
function wglow(c: C, p: P, s: (v: number) => number, x: number, y: number, r: number, color: string, strength: number) {
  const [px, py] = p(x, y);
  const g = c.createRadialGradient(px, py, 0, px, py, s(r));
  g.addColorStop(0, color);
  g.addColorStop(1, "rgba(0,0,0,0)");
  c.save();
  c.globalCompositeOperation = "lighter";
  c.globalAlpha = strength;
  c.fillStyle = g;
  c.fillRect(px - s(r), py - s(r), s(r) * 2, s(r) * 2);
  c.restore();
}

/** Where a hat sits: the top of the hair, which big hair raises. */
function crown(outfit: Outfit, head: number, hr: number) {
  const lift: Record<string, number> = { afro: 0.42, coils: 0.14, puffs: 0.06, bun: 0.12, headscarf: 0.1, buzz: 0, crop: 0.04 };
  return head + hr * (1 + (lift[outfit.hair.art.shape] ?? 0.08));
}

/** Braids or locs: strands hanging from the scalp past the shoulders,
 * in front of them at the sides. */
function strands(c: C, outfit: Outfit, p: P, s: (v: number) => number, head: number, R: number, front: boolean) {
  const { main: color, accent } = outfit.hair.art.colors;
  const braid = outfit.hair.art.shape === "braids";
  const w = braid ? 0.022 : 0.028;
  const ks = front ? [-1.02, -0.86, 0.86, 1.02] : [-0.75, -0.5, -0.25, 0, 0.25, 0.5, 0.75];
  for (const k of ks) {
    const x0 = k * R * (front ? 0.95 : 1.1);
    const x1 = k * R * (front ? 1.12 : 1.3);
    const y0 = head + (front ? 0.02 : 0.05);
    const y1 = head - R * (front ? 2.1 : 1.9);
    limb(c, p, s, x1, y1, x0, y0, w * 0.9, w, color);
    // Plaits or soft bands down each strand.
    const steps = braid ? 9 : 5;
    for (let i = 1; i < steps; i++) {
      const f = i / steps;
      const x = x0 + (x1 - x0) * f;
      const y = y0 + (y1 - y0) * f;
      if (braid) wline(c, p, s, [[x - w * 0.8, y + w * 0.5], [x, y - w * 0.2], [x + w * 0.8, y + w * 0.5]], tint(color, 0.45), w * 0.3, 0.7);
      else wline(c, p, s, [[x - w * 0.7, y + w * 0.15], [x + w * 0.7, y - w * 0.15]], tint(color, 0.3), w * 0.25, 0.45);
    }
    if (front && accent && outfit.hair.art.trim !== "none") {
      if (outfit.hair.art.glow > 0) wglow(c, p, s, x1, y1 - 0.01, 0.05, accent, 0.7);
      blob(c, p, s, x1, y1 - 0.01, 0.017, 0.017, accent);
    }
  }
}

/** The top's own marks, inside its outline: stripes, bands, pocket,
 * strings, star, buttons, zip and piping, stars. */
function topDetails(c: C, outfit: Outfit, p: P, s: (v: number) => number, m: ReturnType<typeof measures>, body: () => void) {
  const { shape, trim, glow: lit } = outfit.top.art;
  const { main, second = main, accent = second } = outfit.top.art.colors;
  const top = m.hip + 0.36 * m.t;
  const w = 0.16 + 0.06 * m.b;
  c.save();
  body();
  c.clip();
  if (trim === "stripes" && shape === "tee")
    for (let i = 0; i < 5; i++) {
      const y = m.hip + (0.04 + i * 0.065) * m.t;
      wline(c, p, s, [[-w * 1.2, y], [w * 1.2, y]], second, 0.03);
    }
  if (shape === "puffer")
    for (let i = 1; i < 5; i++) {
      const y = m.hip - 0.06 + i * ((top - m.hip + 0.06) / 5);
      wline(c, p, s, [[-w * 1.2, y + 0.008], [w * 1.2, y + 0.008]], tint(main, -0.3), 0.012, 0.6);
      wline(c, p, s, [[-w * 1.2, y - 0.01], [w * 1.2, y - 0.01]], tint(main, 0.35), 0.01, 0.4);
    }
  if (shape === "hoodie") {
    const [px, py] = p(-0.085, m.hip + 0.08 * m.t);
    c.fillStyle = tint(main, -0.12);
    c.beginPath();
    c.roundRect(px, py, s(0.17), s(0.08), s(0.025));
    c.fill();
    for (const x of [-0.035, 0.035]) wline(c, p, s, [[x, top - 0.02], [x * 1.1, top - 0.12]], second, 0.008);
  }
  if (shape === "varsity") {
    const [sx, sy] = p(-0.07, m.hip + 0.25 * m.t);
    c.fillStyle = accent;
    c.beginPath();
    for (let i = 0; i < 10; i++) {
      const a = -Math.PI / 2 + (i * Math.PI) / 5;
      const r = s(i % 2 ? 0.016 : 0.036);
      c.lineTo(sx + Math.cos(a) * r, sy + Math.sin(a) * r);
    }
    c.fill();
    for (let i = 0; i < 4; i++) blob(c, p, s, 0.012, m.hip + (0.06 + i * 0.07) * m.t, 0.007, 0.007, second);
    wline(c, p, s, [[-w * 1.2, m.hip - 0.045], [w * 1.2, m.hip - 0.045]], accent, 0.012);
  }
  if (shape === "jacket" || shape === "puffer") wline(c, p, s, [[0, top], [0, m.hip - 0.08]], shape === "jacket" ? second : accent, 0.007);
  if (trim === "piping")
    for (const x of [-0.07, 0.07]) {
      if (lit > 0) wglow(c, p, s, x, (top + m.hip) / 2, 0.08, accent, 0.4);
      wline(c, p, s, [[x, top - 0.02], [x * 1.1, m.hip - 0.08]], accent, 0.007);
    }
  if (trim === "stars")
    for (const [x, y] of [[-0.08, 0.22], [0.06, 0.12], [-0.03, 0.05], [0.09, 0.27]] as [number, number][]) {
      const [sx, sy] = p(x, m.hip + y * m.t);
      c.fillStyle = accent;
      c.beginPath();
      for (let i = 0; i < 10; i++) {
        const a = -Math.PI / 2 + (i * Math.PI) / 5;
        const r = s(i % 2 ? 0.006 : 0.014);
        c.lineTo(sx + Math.cos(a) * r, sy + Math.sin(a) * r);
      }
      c.fill();
    }
  // The hem.
  wline(c, p, s, [[-w * 1.2, m.hip - 0.062], [w * 1.2, m.hip - 0.062]], tint(shape === "varsity" ? second : main, -0.18), 0.022);
  c.restore();
}

/** Shoes: the upper in its colour, the sole, a boot's shaft, an accent. */
function shoe(c: C, outfit: Outfit, p: P, s: (v: number) => number, x: number, m: ReturnType<typeof measures>) {
  const { shape, trim, glow: lit } = outfit.shoes.art;
  const { main, second = main, accent = second } = outfit.shoes.art.colors;
  const tall = shape === "boots" || shape === "high-tops";
  if (tall) limb(c, p, s, x, DAIS + 0.04, x, m.ankle + (shape === "boots" ? 0.075 : 0.045), 0.05, 0.046, main);
  if (shape === "boots") blob(c, p, s, x, m.ankle + 0.075, 0.05, 0.016, trim === "sparkle" ? accent : "#f1e4cc");
  const sole = shape === "boots" ? second : shape === "runners" ? accent : "#f4f0e8";
  blob(c, p, s, x, DAIS + 0.014, 0.064, 0.02, sole);
  blob(c, p, s, x, DAIS + 0.038, 0.06, 0.036, main);
  if (shape === "high-tops") blob(c, p, s, x - Math.sign(x) * 0.022, m.ankle + 0.02, 0.014, 0.014, accent);
  if (shape === "sneakers" || shape === "high-tops" || shape === "runners") wline(c, p, s, [[x - 0.02, DAIS + 0.055], [x + 0.02, DAIS + 0.055]], shape === "sneakers" ? tint(main, -0.25) : second, 0.007);
  if (trim === "piping" || trim === "sparkle") {
    if (lit > 0) wglow(c, p, s, x, DAIS + 0.04, 0.07, accent, 0.45);
    wline(c, p, s, [[x - 0.05, DAIS + 0.03], [x + 0.05, DAIS + 0.045]], accent, 0.007);
  }
}

function drawChild(c: C, outfit: Outfit, flatP: P, s: (v: number) => number, breath: number) {
  const m = measures(outfit);
  const p = turned(flatP);
  const skin = outfit.skin.art.colors.main;
  const top = outfit.top.art.colors.main;
  const bottom = outfit.bottom.art.colors.main;
  const legX = 0.064 + 0.03 * m.b;
  // A soft contact shadow.
  const [sx, sy] = p(0, DAIS);
  const shadow = c.createRadialGradient(sx, sy, 0, sx, sy, s(0.3));
  shadow.addColorStop(0, "rgba(26,15,42,0.4)");
  shadow.addColorStop(1, "rgba(26,15,42,0)");
  c.fillStyle = shadow;
  c.beginPath();
  c.ellipse(sx, sy, s(0.3), s(0.07), 0, 0, Math.PI * 2);
  c.fill();
  const head = m.head + breath;
  const strung = outfit.hair.art.shape === "braids" || outfit.hair.art.shape === "locs";
  if (outfit.accessory?.art.shape === "wings") {
    const { main, second = main } = outfit.accessory.art.colors;
    for (const side of [-1, 1]) {
      c.globalAlpha = 0.85;
      blob(c, p, s, side * 0.2, m.shoulder + 0.06, 0.15, 0.1, main, side * -0.5);
      blob(c, p, s, side * 0.17, m.shoulder - 0.1, 0.1, 0.065, second, side * 0.45);
      c.globalAlpha = 1;
    }
    if (outfit.accessory.art.glow > 0) wglow(c, p, s, 0, m.shoulder, 0.3, main, 0.3);
  }
  // Hair turns with the head: centred a little toward the back.
  const hp: P = (x, y) => p(x + TURN * m.hr * 0.1, y);
  hair(c, outfit, hp, s, head, false, m.hr);
  if (strung) strands(c, outfit, p, s, head, m.hr, false);
  // Legs: trousers, shorts or a skirt over skin.
  const legShape = outfit.bottom.art.shape;
  for (const side of [-1, 1]) {
    const x = side * legX;
    limb(c, p, s, x, m.ankle, x, m.hip, 0.044 + 0.012 * m.b, 0.064 + 0.03 * m.b, skin);
    if (legShape === "shorts") limb(c, p, s, x, m.knee + 0.06, x, m.hip, 0.07, 0.078 + 0.03 * m.b, bottom);
    else if (legShape !== "skirt") limb(c, p, s, x, m.ankle + 0.03, x, m.hip, 0.05 + 0.012 * m.b, 0.074 + 0.03 * m.b, bottom);
    shoe(c, outfit, p, s, x, m);
  }
  if (legShape === "skirt") {
    const [l, t1] = p(-m.waist - 0.01, m.hip + 0.02);
    const [r] = p(m.waist + 0.01, 0);
    const [ll, b1] = p(-m.waist - 0.07, m.knee + 0.04);
    const [rr] = p(m.waist + 0.07, 0);
    c.fillStyle = bottom;
    c.beginPath();
    c.moveTo(l, t1);
    c.lineTo(r, t1);
    c.quadraticCurveTo(rr + s(0.01), b1, rr, b1);
    c.quadraticCurveTo((l + r) / 2, b1 + s(0.02), ll, b1);
    c.closePath();
    c.fill();
    if (outfit.bottom.art.trim === "stars") {
      const color = outfit.bottom.art.colors.accent ?? "#ffd76a";
      for (const [x, y] of [[-0.09, 0.35], [0.05, 0.6], [0.11, 0.25], [-0.03, 0.15], [-0.13, 0.7], [0.14, 0.75]] as [number, number][]) {
        const [sx, sy] = p(x * (1 + 0.4 * y), m.knee + 0.04 + (m.hip - m.knee - 0.02) * (1 - y));
        c.fillStyle = color;
        c.beginPath();
        for (let i = 0; i < 10; i++) {
          const a = -Math.PI / 2 + (i * Math.PI) / 5;
          const r = s(i % 2 ? 0.006 : 0.014);
          c.lineTo(sx + Math.cos(a) * r, sy + Math.sin(a) * r);
        }
        c.fill();
      }
    }
  } else blob(c, p, s, 0, m.hip - 0.02, m.waist + 0.012, 0.08, bottom);
  // Arms behind the body's edge, then the torso.
  const shoulderX = 0.148 + 0.055 * m.b + 0.012 * m.older;
  const arm = 0.355 * m.t + 0.03;
  const topArt = outfit.top.art;
  const long = topArt.shape !== "tee";
  const sleeve = topArt.shape === "varsity" ? (topArt.colors.second ?? top) : top;
  const cuff = topArt.trim === "piping" ? (topArt.colors.accent ?? top) : topArt.shape === "varsity" ? top : tint(top, -0.15);
  for (const side of [-1, 1]) {
    const x = side * (shoulderX + 0.01);
    limb(c, p, s, x + side * 0.04, m.shoulder - arm, x, m.shoulder, 0.036, 0.05, skin);
    if (long) {
      limb(c, p, s, x + side * 0.04, m.shoulder - arm + 0.03, x, m.shoulder, 0.045, 0.06, sleeve);
      limb(c, p, s, x + side * 0.04, m.shoulder - arm + 0.01, x + side * 0.039, m.shoulder - arm + 0.035, 0.044, 0.044, cuff);
    } else limb(c, p, s, x + side * 0.015, m.shoulder - 0.12, x, m.shoulder, 0.06, 0.06, sleeve);
    blob(c, p, s, x + side * 0.045, m.shoulder - arm - 0.04, 0.042, 0.05, skin);
  }
  if (topArt.shape === "hoodie") blob(c, p, s, 0, m.neck - 0.005, 0.1, 0.05, tint(top, -0.1));
  const body = torso(c, p, s, m, top);
  topDetails(c, outfit, p, s, m, body);
  if (outfit.accessory?.art.shape === "backpack") {
    const strap = tint(outfit.accessory.art.colors.main, -0.08);
    for (const side of [-1, 1]) limb(c, p, s, side * 0.1, m.hip + 0.12 * m.t, side * 0.105, m.shoulder + 0.03, 0.016, 0.018, strap);
  }
  if (outfit.hair.art.shape === "headscarf") {
    const scarf = outfit.hair.art.colors.main;
    blob(c, p, s, 0, m.shoulder - 0.065, 0.2 + 0.05 * m.b, 0.145, scarf);
    blob(c, p, s, 0, m.neck - 0.01, m.hr * 1.1, 0.08, scarf);
    wline(c, p, s, [[-0.1, m.shoulder - 0.02], [-0.05, m.shoulder - 0.13], [-0.06, m.shoulder - 0.19]], tint(scarf, -0.2), 0.008, 0.6);
    wline(c, p, s, [[0.12, m.shoulder - 0.03], [0.08, m.shoulder - 0.15]], tint(scarf, -0.2), 0.008, 0.6);
  }
  limb(c, p, s, 0, m.neck - 0.03, 0, m.neck + 0.03, 0.05, 0.045, skin);
  if (outfit.accessory?.art.shape === "scarf") {
    const { main, second = main } = outfit.accessory.art.colors;
    limb(c, p, s, 0.06, m.shoulder - 0.17, 0.05, m.neck - 0.02, 0.034, 0.036, tint(main, -0.08));
    for (const y of [0.07, 0.12]) wline(c, p, s, [[0.03, m.neck - y], [0.085, m.neck - y - 0.004]], second, 0.012);
    blob(c, p, s, 0, m.neck - 0.015, 0.11, 0.045, main);
    for (const x of [-0.05, 0, 0.05]) wline(c, p, s, [[x, m.neck - 0.05], [x, m.neck + 0.02]], second, 0.012, 0.9);
  }
  // The head, ears, then hair over it, then the face.
  blob(c, p, s, -m.hr * 0.98, head - 0.02, 0.016, 0.032, skin);
  blob(c, p, s, m.hr * 0.95, head - 0.025, 0.024, 0.037, skin);
  blob(c, p, s, TURN * m.hr * 0.08, head, m.hr * 1.05, m.hr * 0.97, skin);
  hair(c, outfit, hp, s, head, true, m.hr);
  if (strung) strands(c, outfit, p, s, head, m.hr, true);
  face(c, outfit, p, s, head, m.hr);
}

/* ---------- the studio's tiles: one item at 80 px ---------- */

/** Drawing space for a tile: x and y from -0.5 to 0.5, y up. */
type T = { c: C; w: number; h: number; u: number; X: (x: number) => number; Y: (y: number) => number };
type Box = [x: number, y: number, rx: number, ry: number];
type Pt = [number, number];

function luma(hex: string) {
  const n = parseInt(hex.slice(1, 7), 16);
  return (0.299 * ((n >> 16) & 255) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255;
}

/** Fill the current path softly lit from the upper left, with a thin edge
 * that keeps it apart from the tile: darker on light things, a lavender
 * rim on dark ones (the 3D look's rim light). */
function paint(t: T, path: () => void, color: string, box: Box, edge = true) {
  const { c, X, Y, u } = t;
  const [x, y, rx, ry] = box;
  const g = c.createLinearGradient(X(x - rx * 0.7), Y(y + ry * 0.8), X(x + rx * 0.6), Y(y - ry * 0.9));
  g.addColorStop(0, tint(color, 0.22));
  g.addColorStop(0.55, color);
  g.addColorStop(1, tint(color, -0.25));
  c.beginPath();
  path();
  c.fillStyle = g;
  c.fill();
  if (!edge) return;
  const dark = luma(color) < 0.22;
  c.strokeStyle = dark ? "rgba(196,176,240,0.55)" : tint(color, -0.42);
  c.globalAlpha = dark ? 1 : 0.55;
  c.lineWidth = Math.max(1, u * 0.011);
  c.lineJoin = "round";
  c.stroke();
  c.globalAlpha = 1;
}

const ell = (t: T, x: number, y: number, rx: number, ry: number, rot = 0) => () =>
  t.c.ellipse(t.X(x), t.Y(y), Math.max(0.5, rx * t.u), Math.max(0.5, ry * t.u), -rot, 0, Math.PI * 2);

/** A smooth closed (or open) curve through points. */
const curve = (t: T, pts: Pt[], closed = true) => () => {
  const { c, X, Y } = t;
  const n = pts.length;
  const mid = (a: Pt, b: Pt): Pt => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  if (!closed) {
    c.moveTo(X(pts[0]![0]), Y(pts[0]![1]));
    for (let i = 1; i < n - 1; i++) {
      const m = mid(pts[i]!, pts[i + 1]!);
      c.quadraticCurveTo(X(pts[i]![0]), Y(pts[i]![1]), X(m[0]), Y(m[1]));
    }
    c.lineTo(X(pts[n - 1]![0]), Y(pts[n - 1]![1]));
    return;
  }
  const start = mid(pts[n - 1]!, pts[0]!);
  c.moveTo(X(start[0]), Y(start[1]));
  for (let i = 0; i < n; i++) {
    const m = mid(pts[i]!, pts[(i + 1) % n]!);
    c.quadraticCurveTo(X(pts[i]![0]), Y(pts[i]![1]), X(m[0]), Y(m[1]));
  }
  c.closePath();
};

const rounded = (t: T, x: number, y: number, w: number, h: number, r: number) => () =>
  t.c.roundRect(t.X(x - w / 2), t.Y(y + h / 2), w * t.u, h * t.u, r * t.u);

function line(t: T, pts: Pt[], color: string, width: number, alpha = 1) {
  const { c, u } = t;
  c.beginPath();
  curve(t, pts, false)();
  c.strokeStyle = color;
  c.globalAlpha = alpha;
  c.lineWidth = Math.max(1, width * u);
  c.lineCap = "round";
  c.lineJoin = "round";
  c.stroke();
  c.globalAlpha = 1;
}

function dot(t: T, x: number, y: number, r: number, color: string, alpha = 1) {
  t.c.beginPath();
  ell(t, x, y, r, r)();
  t.c.fillStyle = color;
  t.c.globalAlpha = alpha;
  t.c.fill();
  t.c.globalAlpha = 1;
}

/** Light added over what is there. */
function glow(t: T, x: number, y: number, r: number, color: string, strength = 0.8) {
  const { c, X, Y, u } = t;
  const g = c.createRadialGradient(X(x), Y(y), 0, X(x), Y(y), r * u);
  g.addColorStop(0, color);
  g.addColorStop(1, "rgba(0,0,0,0)");
  c.save();
  c.globalCompositeOperation = "lighter";
  c.globalAlpha = strength;
  c.fillStyle = g;
  c.fillRect(X(x - r), Y(y + r), 2 * r * u, 2 * r * u);
  c.restore();
}

function star(t: T, x: number, y: number, r: number, color: string, points = 5, inner = 0.45) {
  const { c, X, Y, u } = t;
  c.beginPath();
  for (let i = 0; i < points * 2; i++) {
    const a = Math.PI / 2 + (i * Math.PI) / points;
    const k = i % 2 ? r * inner : r;
    const px = X(x + Math.cos(a) * k);
    const py = Y(y + Math.sin(a) * k);
    if (i === 0) c.moveTo(px, py);
    else c.lineTo(px, py);
  }
  c.closePath();
  c.fillStyle = color;
  c.fill();
  void u;
}

/** A four-pointed twinkle. */
const twinkle = (t: T, x: number, y: number, r: number, color: string) => star(t, x, y, r, color, 4, 0.22);

function shine(t: T, x: number, y: number, rx: number, ry: number, alpha = 0.32, rot = 0) {
  t.c.beginPath();
  ell(t, x, y, rx, ry, rot)();
  t.c.fillStyle = `rgba(255,255,255,${alpha})`;
  t.c.fill();
}

/* ---------- a head, three-quarter, for hair, faces and skin ---------- */

type Head = { x: number; y: number; r: number; turn: number };

/** Eyes, brows, nose, mouth and cheeks, turned with the head. */
function features(t: T, hd: Head, face: RewardItem | null, browColor: string) {
  const { x, y, r, turn } = hd;
  const shape = face?.art.shape ?? "bright";
  const trim = face?.art.trim ?? "none";
  const iris = face?.art.colors.main ?? "#24160f";
  const accent = face?.art.colors.accent ?? "#ff6f86";
  const cx = x - turn * r * 0.3;
  const eyes: [number, number][] = [
    [cx - r * 0.36, 0.86 + turn * 0.1],
    [cx + r * 0.36, 1 - turn * 0.25],
  ];
  const ey = y - r * 0.02;
  for (const [i, [ex, k]] of eyes.entries()) {
    const ew = r * 0.17 * k;
    const eh = r * (shape === "gentle" ? 0.19 : 0.23);
    if (shape === "sleepy" || (shape === "cheeky" && i === 1)) {
      // Closed: a happy arc (a wink on one side when cheeky).
      line(t, [[ex - ew, ey + eh * 0.05], [ex, ey + eh * 0.55], [ex + ew, ey + eh * 0.05]], "#2a1622", r * 0.05);
      continue;
    }
    paint(t, ell(t, ex, ey, ew, eh), "#fffdf8", [ex, ey, ew, eh], false);
    const ir = Math.min(ew * 0.86, eh * 0.8);
    const g = t.c.createRadialGradient(t.X(ex), t.Y(ey - eh * 0.1), 0, t.X(ex), t.Y(ey - eh * 0.1), ir * t.u);
    g.addColorStop(0, tint(iris === "#24160f" ? "#5a3a26" : iris, 0.25));
    g.addColorStop(1, iris);
    t.c.beginPath();
    ell(t, ex, ey - eh * 0.1, ir, ir * 1.12)();
    t.c.fillStyle = g;
    t.c.fill();
    dot(t, ex, ey - eh * 0.12, ir * 0.45, "#0d0710");
    if (shape === "star-eyes") star(t, ex, ey - eh * 0.1, ir * 0.75, accent);
    dot(t, ex + ir * 0.35, ey + eh * 0.25, ir * 0.32, "#ffffff");
    dot(t, ex - ir * 0.35, ey - eh * 0.42, ir * 0.14, "#ffffff", 0.85);
    // The lid line and a flick of lash.
    line(t, [[ex - ew * 1.08, ey + eh * 0.2], [ex, ey + eh * 1.08], [ex + ew * 1.08, ey + eh * 0.2]], "#2a1622", r * 0.04);
    if (shape === "gentle") line(t, [[ex - ew * 1.05, ey + eh * 0.35], [ex, ey + eh * 0.72], [ex + ew * 1.05, ey + eh * 0.35]], "#2a1622", r * 0.035, 0.7);
    // Brows.
    const lift = shape === "cheeky" && i === 0 ? r * 0.08 : 0;
    line(t, [[ex - ew * 0.9, ey + eh + r * 0.15 + lift], [ex, ey + eh + r * 0.22 + lift], [ex + ew * 0.9, ey + eh + r * 0.17 + lift]], browColor, r * 0.055);
  }
  // Cheeks.
  for (const [ex, k] of eyes) {
    const g = t.c.createRadialGradient(t.X(ex), t.Y(y - r * 0.38), 0, t.X(ex), t.Y(y - r * 0.38), r * 0.2 * k * t.u);
    g.addColorStop(0, trim === "paint" ? "rgba(0,0,0,0)" : "rgba(255,95,125,0.5)");
    g.addColorStop(1, "rgba(255,95,125,0)");
    t.c.fillStyle = g;
    t.c.fillRect(t.X(ex - r * 0.25), t.Y(y - r * 0.15), r * 0.5 * t.u, r * 0.5 * t.u);
  }
  if (trim === "freckles") {
    const glowing = (face?.art.glow ?? 0) > 0;
    for (const [ex] of eyes)
      for (const [dx, dy] of [[-0.06, -0.33], [0.03, -0.3], [0.09, -0.37], [-0.02, -0.4], [0.06, -0.44]] as Pt[]) {
        if (glowing) glow(t, ex + dx * r * 2, y + dy * r, r * 0.09, accent, 0.9);
        dot(t, ex + dx * r * 2, y + dy * r, r * 0.028, glowing ? "#ffffff" : accent, 0.9);
      }
  }
  if (trim === "paint")
    for (const [i, [ex]] of eyes.entries()) {
      const c2 = i ? accent : face?.art.colors.second ?? accent;
      line(t, [[ex - r * 0.12, y - r * 0.3], [ex + r * 0.1, y - r * 0.36]], c2, r * 0.05);
      line(t, [[ex - r * 0.1, y - r * 0.42], [ex + r * 0.12, y - r * 0.48]], c2, r * 0.05);
    }
  if (trim === "sparkle") twinkle(t, eyes[1]![0] + r * 0.32, y + r * 0.28, r * 0.12, accent);
  // Nose and mouth.
  dot(t, cx - turn * r * 0.06, y - r * 0.2, r * 0.05, "rgba(120,50,40,0.35)");
  const my = y - r * 0.45;
  if (shape === "star-eyes" || shape === "cheeky") {
    t.c.beginPath();
    curve(t, [[cx - r * 0.16, my + r * 0.04], [cx, my - r * 0.02], [cx + r * 0.16, my + r * 0.04], [cx, my - r * 0.2]])();
    t.c.fillStyle = "#5a1f2e";
    t.c.fill();
    dot(t, cx + r * 0.02, my - r * 0.1, r * 0.06, "#ff8fa8");
  } else line(t, [[cx - r * 0.14, my + r * 0.03], [cx, my - r * 0.07], [cx + r * 0.14, my + r * 0.03]], "#2a1622", r * 0.045);
}

/** Shoulders in a plain tee, the neck, the head and its far ear. */
function bust(t: T, hd: Head, skin: string, top = "#4aa3df") {
  const { x, y, r, turn } = hd;
  const sy = y - r * 1.3;
  paint(t, curve(t, [[x - 0.3, sy - 0.32], [x - 0.29, sy - 0.12], [x - 0.24, sy - 0.03], [x - 0.08, sy + 0.015], [x + 0.08, sy + 0.015], [x + 0.24, sy - 0.03], [x + 0.29, sy - 0.12], [x + 0.3, sy - 0.32]]), top, [x, sy - 0.1, 0.3, 0.15]);
  // The tee's neckline.
  paint(t, ell(t, x, sy + 0.005, r * 0.42, r * 0.12), tint(top, -0.3), [x, sy, r * 0.42, r * 0.12], false);
  paint(t, rounded(t, x, y - r * 0.95, r * 0.62, r * 0.6, r * 0.2), tint(skin, -0.08), [x, y - r, r * 0.3, r * 0.3], false);
  paint(t, ell(t, x + r * (0.94 - turn * 0.1), y - r * 0.08, r * 0.16, r * 0.24), skin, [x + r, y, r * 0.16, r * 0.24]);
  paint(t, ell(t, x, y, r, r * 0.95), skin, [x, y, r, r]);
}

/** A cap of hair over the crown, its edge a soft hairline above the brows. */
function cap(t: T, hd: Head, color: string, lift = 0, width = 1.06) {
  const { x, y, r, turn } = hd;
  const front = x - turn * r * 0.3;
  paint(
    t,
    curve(t, [
      [x - r * width, y + r * 0.05],
      [x - r * width * 0.95, y + r * 0.75],
      [x, y + r * (1.12 + lift)],
      [x + r * width * 0.95, y + r * 0.75],
      [x + r * width, y + r * 0.05],
      [x + r * 0.8, y + r * 0.2],
      [front + r * 0.3, y + r * 0.5],
      [front - r * 0.4, y + r * 0.42],
      [x - r * 0.9, y + r * 0.22],
    ]),
    color,
    [x, y + r * 0.6, r, r * 0.55],
  );
  // The shine band.
  line(t, [[x - r * 0.55, y + r * 0.85], [x - r * 0.1, y + r * 1.0], [x + r * 0.35, y + r * 0.95]], tint(color, 0.45), r * 0.08, 0.5);
}

/** A cloud of curls: bumps round a centre, each lit. */
function curls(t: T, x: number, y: number, rx: number, ry: number, size: number, color: string, count: number) {
  // The bumps first, edged, so the outline is bumpy; the body over their
  // inner halves; then curls inside, lit but unedged.
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2;
    const bx = x + Math.cos(a) * rx * 0.92;
    const by = y + Math.sin(a) * ry * 0.92;
    paint(t, ell(t, bx, by, size, size * 0.92), color, [bx, by, size, size]);
  }
  paint(t, ell(t, x, y, rx * 0.96, ry * 0.96), color, [x, y, rx, ry], false);
  for (let i = 0; i < count * 0.6; i++) {
    const a = i * 2.4;
    const k = 0.25 + ((i * 0.37) % 0.55);
    const bx = x + Math.cos(a) * rx * k;
    const by = y + Math.sin(a) * ry * k;
    paint(t, ell(t, bx, by, size * 0.9, size * 0.85), color, [bx, by, size, size], false);
    shine(t, bx - size * 0.3, by + size * 0.3, size * 0.3, size * 0.2, 0.12);
  }
}

/** A rope of hair (a loc or a braid), from the head down. */
function rope(t: T, pts: Pt[], width: number, color: string, braid: boolean) {
  line(t, pts, tint(color, -0.25), width * 1.25);
  line(t, pts, color, width);
  // Its segments: plaits for a braid, soft bands for a loc.
  const steps = braid ? 12 : 5;
  for (let i = 1; i < steps; i++) {
    const k = i / steps;
    const seg = Math.min(pts.length - 2, Math.floor(k * (pts.length - 1)));
    const f = k * (pts.length - 1) - seg;
    const a = pts[seg]!;
    const b = pts[seg + 1]!;
    const px = a[0] + (b[0] - a[0]) * f;
    const py = a[1] + (b[1] - a[1]) * f;
    if (braid) {
      // A plait: a V, lit.
      line(t, [[px - width * 0.55, py + width * 0.35], [px, py - width * 0.2], [px + width * 0.55, py + width * 0.35]], tint(color, 0.5), width * 0.28, 0.75);
    } else line(t, [[px - width * 0.45, py + width * 0.1], [px + width * 0.45, py - width * 0.1]], tint(color, 0.25), width * 0.18, 0.4);
  }
}

/** The hair items: each shape's own silhouette, on a turned head. */
function hairIcon(t: T, item: RewardItem, skin: string) {
  const shape = item.art.shape;
  const { main, second = main, accent = second } = item.art.colors;
  const glowing = item.art.glow > 0;
  const side = shape === "ponytail" || shape === "bun";
  const hd: Head = { x: side ? -0.05 : 0, y: shape === "afro" ? -0.07 : -0.02, r: shape === "afro" ? 0.16 : 0.18, turn: side ? 1 : 0.55 };
  const { x, y, r } = hd;
  const brow = shape === "headscarf" ? "#2e1c16" : tint(main, -0.1);
  const ends: Pt[] = [];
  // Behind the head.
  if (shape === "afro") curls(t, x + 0.01, y + r * 0.42, r * 1.5, r * 1.3, r * 0.34, main, 16);
  if (shape === "straight" || shape === "wavy") {
    const len = shape === "straight" ? 2.1 : 1.8;
    const pts: Pt[] = [];
    for (let i = 0; i <= 10; i++) {
      const k = i / 10;
      const wave = shape === "wavy" ? Math.sin(k * Math.PI * 4) * r * 0.1 : 0;
      pts.push([x - r * (1.12 + k * 0.18) + wave, y + r * 0.6 - k * r * (len + 0.6)]);
    }
    const bottom: Pt[] = [[x + r * 0.5, y - r * len - (shape === "wavy" ? r * 0.12 : 0)], [x - r * 0.5, y - r * len]];
    const right = pts.map(([px, py]) => [2 * x - px, py] as Pt).reverse();
    paint(t, curve(t, [[x, y + r * 1.15], ...right, ...bottom, ...pts]), main, [x, y - r, r * 1.3, r * 1.6]);
  }
  if (shape === "bob") paint(t, curve(t, [[x, y + r * 1.15], [x + r * 1.2, y + r * 0.6], [x + r * 1.28, y - r * 0.55], [x + r * 0.9, y - r * 0.92], [x - r * 0.9, y - r * 0.92], [x - r * 1.28, y - r * 0.55], [x - r * 1.2, y + r * 0.6]]), main, [x, y, r * 1.3, r * 1.1]);
  if (shape === "locs" || shape === "braids")
    for (let i = 0; i < 9; i++) {
      const k = i / 8 - 0.5;
      const top: Pt = [x + k * r * 2.1, y + r * (0.3 - Math.abs(k) * 0.3)];
      const end: Pt = [x + k * r * 2.6, y - r * (1.9 + Math.abs(k) * 0.1)];
      rope(t, [top, [top[0] + k * r * 0.2, (top[1] + end[1]) / 2], end], r * 0.15, main, shape === "braids");
      ends.push(end);
    }
  if (shape === "headscarf") {
    // The drape over the shoulders, then the hood round the face.
    paint(t, curve(t, [[-0.42, -0.62], [-0.4, -0.34], [-0.18, -0.22], [0, -0.2], [0.18, -0.22], [0.4, -0.34], [0.42, -0.62]]), main, [0, -0.4, 0.42, 0.2]);
    line(t, [[-0.2, -0.3], [-0.05, -0.42], [-0.02, -0.6]], tint(main, -0.2), 0.012, 0.7);
    line(t, [[0.22, -0.32], [0.12, -0.46]], tint(main, -0.2), 0.012, 0.7);
    paint(t, ell(t, x, y + r * 0.05, r * 1.32, r * 1.35), main, [x, y, r * 1.3, r * 1.35]);
    paint(t, ell(t, x - r * 0.12, y - r * 0.06, r * 0.98, r * 1.06), tint(main, 0.28), [x, y, r, r], false);
    paint(t, ell(t, x - r * 0.12, y - r * 0.1, r * 0.86, r * 0.92), skin, [x, y, r * 0.86, r * 0.92]);
    features(t, { ...hd, x: x - r * 0.06, r: r * 0.92 }, null, brow);
    line(t, [[x + r * 0.9, y + r * 0.9], [x + r * 1.15, y + r * 0.2], [x + r * 1.05, y - r * 0.6]], tint(main, -0.22), r * 0.06, 0.6);
    return;
  }
  if (shape === "ponytail") {
    // High at the back of the head, arcing out and down.
    const tie: Pt = [x + r * 0.82, y + r * 0.78];
    const tail: Pt[] = [tie, [x + r * 1.55, y + r * 0.95], [x + r * 1.85, y + r * 0.1], [x + r * 1.6, y - r * 0.9], [x + r * 1.3, y - r * 1.5]];
    line(t, tail, tint(main, -0.25), r * 0.62);
    line(t, tail, main, r * 0.5);
    if (item.art.colors.second) {
      line(t, tail.slice(2), second, r * 0.42, 0.85);
      for (const [px, py] of [[x + r * 2.1, y + r * 0.2], [x + r * 1.9, y - r * 1.2], [x + r * 2.2, y - r * 0.6]] as Pt[]) twinkle(t, px, py, r * 0.14, accent);
    }
    line(t, tail.slice(0, 3), tint(item.art.colors.second ? second : main, 0.4), r * 0.07, 0.5);
  }
  bust(t, hd, skin);
  // Over the head.
  switch (shape) {
    case "coils":
      curls(t, x, y + r * 0.62, r * 0.98, r * 0.5, r * 0.2, main, 14);
      if (item.art.trim === "tips")
        for (let i = 0; i < 9; i++) {
          const a = Math.PI * (0.12 + (0.76 * i) / 8);
          dot(t, x + Math.cos(a) * r * 1.0, y + r * 0.62 + Math.sin(a) * r * 0.55, r * 0.1, accent);
        }
      break;
    case "afro":
      paint(t, curve(t, [[x - r * 1.05, y + r * 0.1], [x - r * 0.7, y + r * 0.5], [x, y + r * 0.42], [x + r * 0.7, y + r * 0.5], [x + r * 1.05, y + r * 0.1], [x + r, y + r * 0.9], [x - r, y + r * 0.9]]), main, [x, y + r * 0.5, r, r * 0.4], false);
      break;
    case "puffs":
      cap(t, hd, main, -0.05);
      line(t, [[x - r * 0.05, y + r * 1.12], [x - r * 0.12, y + r * 0.5]], tint(skin, -0.2), r * 0.05, 0.8);
      for (const s of [-1, 1]) {
        curls(t, x + s * r * 0.95, y + r * 1.0, r * 0.5, r * 0.46, r * 0.17, main, 10);
        paint(t, ell(t, x + s * r * 0.72, y + r * 0.72, r * 0.16, r * 0.1, s * 0.7), accent, [x, y, r * 0.16, r * 0.1]);
      }
      break;
    case "locs":
    case "braids":
      cap(t, hd, main);
      if (shape === "braids") for (const k of [-0.35, 0.15, 0.6]) line(t, [[x + k * r, y + r * 1.08], [x + k * r * 1.1 - r * 0.1, y + r * 0.45]], tint(skin, -0.25), r * 0.035, 0.7);
      else for (let i = 0; i < 7; i++) dot(t, x + (i / 6 - 0.5) * r * 1.5, y + r * (0.78 + ((i * 0.31) % 0.25)), r * 0.13, tint(main, 0.2), 0.45);
      for (const [i, [ex, ey]] of ends.entries()) {
        if (item.art.trim === "beads") {
          if (glowing) glow(t, ex, ey, r * 0.3, accent, 0.7);
          dot(t, ex, ey, r * 0.1, accent);
        }
        if (item.art.trim === "stars" && i % 2 === 0) {
          if (glowing) glow(t, ex, ey, r * 0.3, accent, 0.6);
          star(t, ex, ey, r * 0.16, accent);
        }
      }
      break;
    case "straight":
    case "wavy":
      cap(t, hd, main);
      // A side part and the fringe swept across.
      paint(t, curve(t, [[x + r * 0.35, y + r * 1.05], [x + r * 0.05, y + r * 0.62], [x - r * 0.6, y + r * 0.45], [x - r * 1.05, y + r * 0.2], [x - r * 0.95, y + r * 0.8]]), main, [x, y + r * 0.6, r, r * 0.4], false);
      line(t, [[x + r * 0.35, y + r * 1.08], [x + r * 0.3, y + r * 0.75]], tint(skin, -0.2), r * 0.035, 0.7);
      break;
    case "bob":
      cap(t, hd, main, 0, 1.12);
      // Straight bangs across the forehead.
      paint(t, curve(t, [[x - r * 1.05, y + r * 0.85], [x - r * 1.0, y + r * 0.32], [x, y + r * 0.3], [x + r * 1.0, y + r * 0.32], [x + r * 1.05, y + r * 0.85], [x, y + r * 1.1]]), main, [x, y + r * 0.6, r, r * 0.4], false);
      for (const k of [-0.6, -0.2, 0.2, 0.6]) line(t, [[x + k * r, y + r * 0.7], [x + k * r, y + r * 0.36]], tint(main, -0.3), r * 0.03, 0.6);
      break;
    case "crop":
      // Tousled on top (under the cap's edge), a swoop at the front.
      for (const [k, h] of [[-0.6, 0.18], [-0.2, 0.26], [0.2, 0.24], [0.55, 0.16]] as Pt[])
        paint(t, curve(t, [[x + (k - 0.3) * r, y + r * 0.8], [x + (k - 0.4) * r, y + r * (1.0 + h)], [x + (k + 0.3) * r, y + r * 0.8]]), main, [x + k * r, y + r * 1.0, r * 0.3, r * 0.25]);
      cap(t, hd, main, -0.08, 1.02);
      paint(t, curve(t, [[x - r * 0.75, y + r * 0.85], [x - r * 0.85, y + r * 0.35], [x - r * 0.2, y + r * 0.6], [x + r * 0.2, y + r * 0.85]]), main, [x - r * 0.4, y + r * 0.6, r * 0.4, r * 0.3]);
      break;
    case "buzz":
      paint(t, curve(t, [[x - r * 1.0, y + r * 0.2], [x - r * 0.98, y + r * 0.7], [x, y + r * 1.02], [x + r * 0.98, y + r * 0.7], [x + r * 1.0, y + r * 0.2], [x + r * 0.7, y + r * 0.5], [x - r * 0.2, y + r * 0.62], [x - r * 0.8, y + r * 0.45]]), main, [x, y + r * 0.6, r, r * 0.4]);
      for (let i = 0; i < 26; i++) dot(t, x + (((i * 0.61) % 1) - 0.5) * r * 1.6, y + r * (0.62 + ((i * 0.37) % 0.35)), r * 0.025, tint(main, 0.35), 0.6);
      break;
    case "ponytail":
    case "bun": {
      // Pulled back: lines run to the tie at the back of the crown.
      cap(t, hd, main, 0.02);
      const tie: Pt = shape === "bun" ? [x + r * 0.5, y + r * 1.05] : [x + r * 0.82, y + r * 0.78];
      for (const k of [0.25, 0.55, 0.8]) line(t, [[x - r * 0.75, y + r * k * 0.7 + r * 0.25], [x, y + r * (0.7 + k * 0.3)], tie], tint(main, 0.3), r * 0.035, 0.45);
      if (shape === "bun") {
        curls(t, tie[0] + r * 0.12, tie[1] + r * 0.38, r * 0.46, r * 0.4, r * 0.12, main, 9);
        line(t, [[tie[0] - r * 0.15, tie[1] + r * 0.45], [tie[0] + r * 0.15, tie[1] + r * 0.6], [tie[0] + r * 0.35, tie[1] + r * 0.35]], tint(main, 0.35), r * 0.04, 0.6);
      }
      paint(t, ell(t, tie[0], tie[1], r * 0.13, r * 0.17, -0.6), shape === "bun" ? accent : item.art.colors.second ? accent : accent, [tie[0], tie[1], r * 0.13, r * 0.17]);
      break;
    }
  }
  // Long styles fall over the shoulders in front.
  if (shape === "straight" || shape === "wavy") {
    const len = shape === "straight" ? 2.25 : 1.95;
    for (const s of [-1, 1]) {
      const pts: Pt[] = [];
      for (let i = 0; i <= 8; i++) {
        const k = i / 8;
        const wave = shape === "wavy" ? Math.sin(k * Math.PI * 3) * r * 0.12 : 0;
        pts.push([x + s * (r * (0.98 + k * 0.12) + wave), y + r * 0.45 - k * r * (len + 0.45)]);
      }
      const inner = pts.map(([px, py], i): Pt => [px - s * r * (0.5 - (i / 8) * 0.12), py]).reverse();
      paint(t, curve(t, [...pts, ...inner]), main, [x + s * r, y - r, r * 0.3, r * 1.4]);
      line(t, pts.slice(1, 7).map(([px, py]): Pt => [px - s * r * 0.2, py]), tint(main, 0.4), r * 0.06, 0.45);
    }
  }
  if (shape === "locs" || shape === "braids")
    for (const s of [-1, 1])
      for (const k of [0.82, 1.02]) rope(t, [[x + s * r * k * 0.95, y + r * 0.2], [x + s * r * (k + 0.08), y - r * 0.8], [x + s * r * (k + 0.12), y - r * 2.15]], r * (shape === "braids" ? 0.13 : 0.18), main, shape === "braids");
  if (shape === "locs" || shape === "braids")
    for (const [i, [ex, ey]] of [[x - r * 1.14, y - r * 2.15], [x + r * 1.14, y - r * 2.15], [x - r * 0.94, y - r * 2.15], [x + r * 0.94, y - r * 2.15]].entries()) {
      if (item.art.trim === "beads") {
        if (glowing) glow(t, ex!, ey!, r * 0.3, accent, 0.7);
        dot(t, ex!, ey!, r * 0.1, accent);
      }
      if (item.art.trim === "stars" && i < 2) {
        if (glowing) glow(t, ex!, ey!, r * 0.3, accent, 0.6);
        star(t, ex!, ey!, r * 0.16, accent);
      }
    }
  features(t, hd, null, brow);
}

/** Faces and skin tones: a face filling the tile, short dark hair. */
function faceIcon(t: T, face: RewardItem | null, skin: RewardItem) {
  const hd: Head = { x: 0, y: 0.0, r: 0.235, turn: 0.35 };
  const tone = skin.art.colors.main;
  if (skin.art.glow > 0) glow(t, hd.x, hd.y, 0.42, skin.art.colors.accent ?? "#ffffff", 0.5);
  bust(t, hd, tone);
  // Short dark hair, the same on every face and skin tile.
  cap(t, hd, "#3a2418", -0.12, 1.02);
  features(t, hd, face, "#2a1a12");
  if (skin.art.trim === "sparkle")
    for (const [px, py] of [[-0.3, 0.25], [0.3, 0.3], [0.33, -0.1], [-0.32, -0.08]] as Pt[]) twinkle(t, px, py, 0.04, skin.art.colors.accent ?? "#ffffff");
}

/* ---------- clothes, things and places ---------- */

function topIcon(t: T, item: RewardItem) {
  const { main, second = main, accent = second } = item.art.colors;
  const shape = item.art.shape;
  const long = shape !== "tee";
  const sleeve = shape === "varsity" ? second : main;
  const glowing = item.art.glow > 0;
  // Sleeves, then the body over them.
  for (const s of [-1, 1]) {
    const pts: Pt[] = long
      ? [[s * 0.2, 0.26], [s * 0.36, 0.12], [s * 0.42, -0.24], [s * 0.3, -0.27], [s * 0.25, 0.0]]
      : [[s * 0.2, 0.26], [s * 0.38, 0.12], [s * 0.34, 0.0], [s * 0.22, 0.02]];
    paint(t, curve(t, pts), sleeve, [s * 0.3, 0, 0.12, 0.25]);
    if (long) paint(t, rounded(t, s * 0.37, -0.25, 0.13, 0.06, 0.03), shape === "varsity" ? main : tint(main, -0.1), [s * 0.37, -0.25, 0.07, 0.03]);
  }
  if (shape === "hoodie") paint(t, curve(t, [[-0.17, 0.22], [-0.15, 0.36], [0, 0.4], [0.15, 0.36], [0.17, 0.22], [0, 0.18]]), tint(main, -0.08), [0, 0.3, 0.17, 0.1]);
  const body: Pt[] = [[-0.22, 0.26], [-0.25, -0.25], [0, -0.28], [0.25, -0.25], [0.22, 0.26], [0, 0.22]];
  if (shape === "puffer") {
    for (let i = 0; i < 4; i++) {
      const y0 = 0.2 - i * 0.13;
      const color = i % 2 ? second : main;
      paint(t, rounded(t, 0, y0 - 0.06, 0.5 - i * 0.004, 0.14, 0.06), i === 3 ? tint(main, -0.1) : color === second ? tint(main, 0.15) : main, [0, y0 - 0.06, 0.25, 0.07]);
    }
    line(t, [[0, 0.27], [0, -0.3]], accent, 0.012);
    if (glowing) glow(t, 0, 0, 0.35, accent, 0.25);
  } else paint(t, curve(t, body), main, [0, 0, 0.24, 0.27]);
  // The neck, then what each shape carries.
  paint(t, ell(t, 0, 0.23, 0.09, 0.035), shape === "hoodie" ? tint(main, -0.35) : tint(main, -0.25), [0, 0.23, 0.09, 0.03], false);
  if (item.art.trim === "stripes" && shape === "tee")
    for (let i = 0; i < 4; i++) paint(t, rounded(t, 0, 0.13 - i * 0.11, 0.47, 0.045, 0.01), second, [0, 0.13 - i * 0.11, 0.23, 0.02], false);
  if (shape === "hoodie") {
    paint(t, curve(t, [[-0.13, -0.08], [-0.16, -0.2], [0.16, -0.2], [0.13, -0.08]]), tint(main, -0.12), [0, -0.14, 0.15, 0.06]);
    for (const s of [-1, 1]) line(t, [[s * 0.04, 0.2], [s * 0.05, 0.06]], second, 0.014);
    if (item.art.trim === "stars") for (const [px, py] of [[-0.14, 0.1], [0.12, 0.02], [-0.05, -0.02], [0.3, -0.12], [-0.32, 0.0]] as Pt[]) star(t, px, py, 0.03, accent);
  }
  if (shape === "varsity") {
    for (const y0 of [-0.22, -0.25]) line(t, [[-0.24, y0], [0.24, y0]], accent, 0.012);
    star(t, -0.11, 0.1, 0.055, accent);
    for (let i = 0; i < 4; i++) dot(t, 0.02, 0.16 - i * 0.1, 0.014, second);
  }
  if (shape === "jacket") {
    line(t, [[0, 0.22], [0, -0.27]], second, 0.014);
    for (const s of [-1, 1]) {
      if (glowing) glow(t, s * 0.13, 0, 0.12, accent, 0.4);
      line(t, [[s * 0.13, 0.22], [s * 0.15, -0.26]], accent, 0.012);
      line(t, [[s * 0.31, 0.1], [s * 0.36, -0.2]], second, 0.01, 0.8);
    }
    paint(t, curve(t, [[-0.1, 0.27], [0, 0.2], [0.1, 0.27], [0.06, 0.3], [-0.06, 0.3]]), second, [0, 0.26, 0.1, 0.04]);
  }
  if (shape !== "puffer") paint(t, rounded(t, 0, -0.26, 0.5, 0.05, 0.02), tint(main, -0.12), [0, -0.26, 0.25, 0.03], false);
  shine(t, -0.1, 0.12, 0.05, 0.03, 0.18);
}

function bottomIcon(t: T, item: RewardItem) {
  const { main, second = main, accent = second } = item.art.colors;
  const shape = item.art.shape;
  const glowing = item.art.glow > 0;
  if (shape === "skirt") {
    paint(t, curve(t, [[-0.17, 0.2], [-0.33, -0.2], [-0.1, -0.24], [0.1, -0.24], [0.33, -0.2], [0.17, 0.2]]), main, [0, 0, 0.3, 0.22]);
    for (const k of [-0.18, -0.06, 0.06, 0.18]) line(t, [[k * 0.6, 0.13], [k * 1.15, -0.21]], tint(main, -0.25), 0.01, 0.7);
    paint(t, rounded(t, 0, 0.2, 0.36, 0.06, 0.02), tint(main, -0.15), [0, 0.2, 0.18, 0.03]);
    if (item.art.trim === "stars") for (const [px, py] of [[-0.18, -0.12], [0.05, -0.05], [0.2, -0.15], [-0.05, -0.18], [0.12, 0.08]] as Pt[]) star(t, px, py, 0.03, accent);
    return;
  }
  const short = shape === "shorts";
  const slim = shape === "leggings";
  const end = short ? -0.06 : -0.38;
  for (const s of [-1, 1]) {
    const hem = slim ? 0.055 : shape === "joggers" ? 0.06 : 0.08;
    paint(t, curve(t, [[s * 0.01, 0.2], [s * 0.2, 0.22], [s * (0.13 + hem), end], [s * (0.13 - hem), end - 0.01], [s * 0.02, 0.06]]), slim && s > 0 ? tint(main, 0.05) : main, [s * 0.12, (0.2 + end) / 2, 0.12, 0.3]);
    if (short) paint(t, rounded(t, s * 0.15, end + 0.02, 0.2, 0.05, 0.02), tint(main, 0.18), [s * 0.15, end, 0.1, 0.03]);
    if (shape === "joggers") paint(t, rounded(t, s * 0.13, end + 0.01, 0.13, 0.05, 0.02), tint(main, -0.2), [s * 0.13, end, 0.07, 0.03], false);
    if (item.art.trim === "piping") {
      if (glowing) glow(t, s * 0.21, -0.1, 0.12, accent, 0.45);
      line(t, [[s * 0.2, 0.19], [s * 0.2, end + 0.04]], accent, 0.014);
    }
  }
  if (slim) {
    for (const [px, py] of [[-0.15, 0.0], [0.12, -0.1], [-0.1, -0.25], [0.16, 0.1], [0.1, -0.3], [-0.18, -0.15]] as Pt[]) dot(t, px, py, 0.012, accent);
    line(t, [[-0.2, -0.1], [-0.05, -0.2], [0.05, -0.05], [0.2, -0.15]], second, 0.03, 0.5);
  }
  paint(t, rounded(t, 0, 0.21, 0.42, 0.06, 0.02), tint(main, -0.12), [0, 0.21, 0.21, 0.03]);
  if (!slim) line(t, [[0, 0.18], [0.0, 0.07]], tint(main, -0.3), 0.01, 0.8);
  if (shape === "joggers") for (const s of [-1, 1]) line(t, [[s * 0.02, 0.19], [s * 0.04, 0.11]], "#f1ede6", 0.01);
}

function shoeIcon(t: T, item: RewardItem) {
  const { main, second = main, accent = second } = item.art.colors;
  const shape = item.art.shape;
  const tall = shape === "boots" || shape === "high-tops";
  const glowing = item.art.glow > 0;
  // A pair, one behind the other, turned to show the side.
  for (const [ox, oy, k] of [[0.08, 0.08, 0.85], [-0.06, -0.06, 1]] as [number, number, number][]) {
    const S = (x: number, y: number): Pt => [ox + x * k, oy + y * k];
    if (glowing) glow(t, ox, oy - 0.05, 0.2 * k, accent, 0.35);
    const shaft = tall ? 0.2 : 0.06;
    paint(t, curve(t, [S(-0.08, shaft), S(0.06, shaft), S(0.08, -0.02), S(0.24, -0.06), S(0.26, -0.12), S(-0.12, -0.12), S(-0.13, 0.0)]), main, [ox + 0.05, oy, 0.2 * k, 0.15 * k]);
    // Sole.
    paint(t, curve(t, [S(-0.14, -0.1), S(0.27, -0.1), S(0.26, -0.16), S(-0.13, -0.16)]), shape === "boots" ? second : shape === "runners" ? accent : "#f4f0e8", [ox + 0.06, oy - 0.13 * k, 0.2 * k, 0.03]);
    if (shape === "boots") {
      paint(t, rounded(t, ...S(-0.01, shaft), 0.22 * k, 0.07 * k, 0.03 * k), shape === "boots" && item.art.trim === "sparkle" ? accent : "#f1e4cc", [ox, oy + shaft * k, 0.1, 0.03]);
      if (item.art.trim === "sparkle") {
        line(t, [S(-0.08, 0.04), S(0.18, -0.06)], accent, 0.014 * k);
        twinkle(t, ...S(0.2, 0.12), 0.04 * k, accent);
      }
    } else {
      // Laces and the toe cap.
      paint(t, curve(t, [S(0.1, -0.03), S(0.25, -0.07), S(0.25, -0.11), S(0.1, -0.11)]), shape === "high-tops" || shape === "runners" ? second : tint(main, -0.06), [ox + 0.18, oy - 0.08, 0.08, 0.03], false);
      for (let i = 0; i < 3; i++) line(t, [S(-0.02 + i * 0.04, shaft - 0.03 - i * 0.03), S(0.04 + i * 0.04, shaft - 0.01 - i * 0.03)], tint(second, -0.1), 0.012 * k);
      if (shape === "high-tops") paint(t, ell(t, ...S(-0.05, 0.1), 0.035 * k, 0.035 * k), accent, [ox, oy, 0.03, 0.03]);
      if (shape === "runners") line(t, [S(-0.1, -0.04), S(0.1, -0.02), S(0.22, -0.08)], accent, 0.014 * k);
    }
  }
}

function headwearIcon(t: T, item: RewardItem) {
  const { main, second = main, accent = second } = item.art.colors;
  const glowing = item.art.glow > 0;
  switch (item.art.shape) {
    case "beanie":
      paint(t, curve(t, [[-0.26, -0.08], [-0.25, 0.12], [0, 0.26], [0.25, 0.12], [0.26, -0.08]]), main, [0, 0.08, 0.26, 0.18]);
      for (const k of [-0.16, -0.08, 0, 0.08, 0.16]) line(t, [[k * 1.2, -0.05], [k * 0.9, 0.2]], tint(main, -0.18), 0.012, 0.7);
      paint(t, rounded(t, 0, -0.11, 0.58, 0.12, 0.05), second, [0, -0.11, 0.29, 0.06]);
      for (let i = 0; i < 9; i++) line(t, [[-0.25 + i * 0.0625, -0.06], [-0.25 + i * 0.0625, -0.16]], tint(second, -0.15), 0.01, 0.7);
      paint(t, ell(t, 0.02, 0.3, 0.07, 0.065), second, [0, 0.3, 0.07, 0.07]);
      break;
    case "cap":
      paint(t, curve(t, [[0.05, -0.04], [-0.36, -0.08], [-0.38, -0.14], [0.05, -0.12]]), second, [-0.15, -0.1, 0.2, 0.05]);
      paint(t, curve(t, [[-0.24, -0.06], [-0.22, 0.12], [0.02, 0.22], [0.24, 0.12], [0.26, -0.08]]), main, [0, 0.06, 0.25, 0.16]);
      line(t, [[0.02, 0.21], [0.0, -0.06]], tint(main, -0.2), 0.01, 0.6);
      dot(t, 0.02, 0.22, 0.025, second);
      if (glowing) glow(t, -0.08, 0.05, 0.1, accent, 0.5);
      star(t, -0.08, 0.05, 0.05, accent);
      break;
    case "flower-crown": {
      line(t, Array.from({ length: 13 }, (_, i): Pt => [Math.cos((i / 12) * Math.PI * 2) * 0.3, Math.sin((i / 12) * Math.PI * 2) * 0.1]), tint(main, -0.15), 0.025);
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * Math.PI * 2 + 0.3;
        const px = Math.cos(a) * 0.3;
        const py = Math.sin(a) * 0.1;
        const back = Math.sin(a) > 0;
        if (i % 2) paint(t, ell(t, px, py, 0.05, 0.025, a + 1.2), main, [px, py, 0.05, 0.03]);
        else {
          const r = back ? 0.045 : 0.06;
          for (let p = 0; p < 5; p++) {
            const b = (p / 5) * Math.PI * 2;
            paint(t, ell(t, px + Math.cos(b) * r * 0.6, py + Math.sin(b) * r * 0.6, r * 0.5, r * 0.5), second, [px, py, r, r], false);
          }
          dot(t, px, py, r * 0.35, accent);
        }
      }
      break;
    }
    case "headphones":
      line(t, [[-0.26, -0.05], [-0.24, 0.18], [0, 0.3], [0.24, 0.18], [0.26, -0.05]], tint(main, -0.25), 0.075);
      line(t, [[-0.26, -0.05], [-0.24, 0.18], [0, 0.3], [0.24, 0.18], [0.26, -0.05]], main, 0.055);
      line(t, [[-0.2, 0.18], [0, 0.27], [0.2, 0.18]], accent, 0.012);
      for (const s of [-1, 1]) {
        paint(t, ell(t, s * 0.27, -0.1, 0.09, 0.13), main, [s * 0.27, -0.1, 0.09, 0.13]);
        paint(t, ell(t, s * 0.21, -0.1, 0.05, 0.11), second, [s * 0.21, -0.1, 0.05, 0.11], false);
        glow(t, s * 0.29, -0.1, 0.1, accent, 0.4);
        t.c.beginPath();
        ell(t, s * 0.28, -0.1, 0.06, 0.09)();
        t.c.strokeStyle = accent;
        t.c.lineWidth = t.u * 0.012;
        t.c.stroke();
      }
      break;
    case "wizard":
      if (glowing) glow(t, 0, 0.05, 0.4, accent, 0.25);
      paint(t, ell(t, 0, -0.18, 0.38, 0.09), second, [0, -0.18, 0.38, 0.09]);
      paint(t, curve(t, [[-0.2, -0.16], [-0.1, 0.1], [0.02, 0.3], [0.2, 0.38], [0.1, 0.26], [0.06, 0.06], [0.2, -0.16]]), main, [0, 0.08, 0.2, 0.25]);
      paint(t, curve(t, [[-0.2, -0.12], [0, -0.16], [0.2, -0.12], [0.19, -0.06], [0, -0.1], [-0.19, -0.06]]), accent, [0, -0.11, 0.2, 0.03], false);
      for (const [px, py, r] of [[-0.06, 0.02, 0.045], [0.06, 0.16, 0.035], [0.19, 0.37, 0.04], [-0.25, -0.2, 0.03]] as [number, number, number][]) star(t, px, py, r, accent);
      break;
    case "tiara":
      if (glowing) glow(t, 0, 0.05, 0.42, accent, 0.35);
      paint(t, curve(t, [[-0.3, -0.12], [-0.22, 0.02], [-0.14, -0.02], [-0.07, 0.12], [0, 0.0], [0.07, 0.12], [0.14, -0.02], [0.22, 0.02], [0.3, -0.12], [0, -0.16]]), main, [0, -0.02, 0.3, 0.14]);
      for (const [px, py, r] of [[0, 0.03, 0.05], [-0.15, -0.04, 0.035], [0.15, -0.04, 0.035]] as [number, number, number][]) {
        paint(t, ell(t, px, py, r * 0.8, r), accent, [px, py, r, r]);
        shine(t, px - r * 0.2, py + r * 0.3, r * 0.25, r * 0.2, 0.7);
      }
      for (const [px, py] of [[-0.3, 0.2], [0.28, 0.24], [0.05, 0.3]] as Pt[]) twinkle(t, px, py, 0.05, "#ffffff");
      break;
  }
}

function accessoryIcon(t: T, item: RewardItem, skin: string) {
  const { main, second = main, accent = second } = item.art.colors;
  const shape = item.art.shape;
  const glowing = item.art.glow > 0;
  if (shape.startsWith("glasses")) {
    const { c, u } = t;
    for (const s of [-1, 1]) {
      c.beginPath();
      if (shape === "glasses-round") ell(t, s * 0.17, 0, 0.13, 0.13)();
      else rounded(t, s * 0.17, 0, 0.27, 0.21, 0.04)();
      c.fillStyle = "rgba(200,230,255,0.22)";
      c.fill();
      c.strokeStyle = main === "#1f1a24" ? "#2b2433" : main;
      c.lineWidth = u * 0.045;
      c.stroke();
      c.strokeStyle = "rgba(196,176,240,0.6)";
      c.lineWidth = u * 0.008;
      c.stroke();
      shine(t, s * 0.17 - 0.05, 0.05, 0.03, 0.015, 0.5, 0.6);
    }
    line(t, [[-0.05, 0.02], [0, 0.05], [0.05, 0.02]], main === "#1f1a24" ? "#2b2433" : main, 0.04);
    return;
  }
  switch (shape) {
    case "backpack":
      for (const s of [-1, 1]) line(t, [[s * 0.12, 0.25], [s * 0.2, 0.0], [s * 0.15, -0.22]], tint(main, -0.3), 0.04);
      paint(t, rounded(t, 0, 0, 0.44, 0.52, 0.14), main, [0, 0, 0.22, 0.26]);
      paint(t, rounded(t, 0, -0.1, 0.32, 0.22, 0.08), second, [0, -0.1, 0.16, 0.11]);
      line(t, [[-0.14, -0.02], [0.14, -0.02]], tint(second, -0.3), 0.012);
      star(t, 0, -0.12, 0.05, accent);
      paint(t, rounded(t, 0, 0.29, 0.12, 0.06, 0.03), tint(main, -0.25), [0, 0.29, 0.06, 0.03], false);
      break;
    case "scarf": {
      // A wrapped loop with its two ends falling, striped.
      paint(t, curve(t, [[-0.28, 0.1], [-0.25, 0.22], [0, 0.26], [0.25, 0.22], [0.28, 0.1], [0, 0.0]]), main, [0, 0.14, 0.28, 0.12]);
      paint(t, curve(t, [[-0.05, 0.05], [0.12, 0.02], [0.16, -0.3], [0.02, -0.3]]), main, [0.08, -0.12, 0.08, 0.18]);
      paint(t, curve(t, [[0.06, 0.08], [0.2, 0.06], [0.26, -0.18], [0.14, -0.2]]), tint(main, -0.1), [0.18, -0.06, 0.07, 0.14]);
      for (const y0 of [-0.1, -0.2]) line(t, [[0.03, y0], [0.15, y0 + 0.005]], second, 0.03);
      for (const k of [-0.18, -0.06, 0.06, 0.18]) line(t, [[k, 0.04 + Math.abs(k) * 0.3], [k, 0.24 - Math.abs(k) * 0.12]], second, 0.03);
      for (let i = 0; i < 4; i++) line(t, [[0.03 + i * 0.04, -0.3], [0.03 + i * 0.04, -0.35]], second, 0.012);
      break;
    }
    case "visor":
      if (glowing) glow(t, 0, 0, 0.4, accent, 0.45);
      paint(t, curve(t, [[-0.36, 0.02], [-0.3, 0.12], [0, 0.15], [0.3, 0.12], [0.36, 0.02], [0.3, -0.1], [0, -0.12], [-0.3, -0.1]]), main, [0, 0, 0.36, 0.13]);
      paint(t, curve(t, [[-0.3, 0.02], [-0.25, 0.08], [0, 0.1], [0.25, 0.08], [0.3, 0.02], [0.25, -0.06], [0, -0.07], [-0.25, -0.06]]), accent, [0, 0.01, 0.3, 0.08], false);
      shine(t, -0.12, 0.05, 0.1, 0.018, 0.6);
      void skin;
      break;
    case "wings":
      if (glowing) glow(t, 0, 0.02, 0.42, main, 0.35);
      for (const s of [-1, 1]) {
        t.c.globalAlpha = 0.9;
        paint(t, curve(t, [[s * 0.03, 0.02], [s * 0.18, 0.28], [s * 0.4, 0.3], [s * 0.36, 0.1], [s * 0.14, -0.02]]), main, [s * 0.22, 0.14, 0.18, 0.15]);
        paint(t, curve(t, [[s * 0.03, -0.02], [s * 0.26, -0.06], [s * 0.3, -0.22], [s * 0.12, -0.22]]), second, [s * 0.18, -0.12, 0.13, 0.1]);
        t.c.globalAlpha = 1;
        line(t, [[s * 0.05, 0.02], [s * 0.3, 0.24]], "#ffffff", 0.008, 0.6);
        line(t, [[s * 0.05, -0.02], [s * 0.22, -0.16]], "#ffffff", 0.008, 0.6);
      }
      for (const [px, py] of [[-0.3, -0.3], [0.32, -0.28], [0.0, 0.32]] as Pt[]) twinkle(t, px, py, 0.04, accent);
      break;
  }
}

function companionIcon(t: T, item: RewardItem) {
  const { main, second = main, accent = second } = item.art.colors;
  const eye = (x: number, y: number, r: number) => {
    dot(t, x, y, r, "#1b1020");
    dot(t, x + r * 0.35, y + r * 0.35, r * 0.35, "#ffffff");
  };
  switch (item.art.shape) {
    case "paper-bird":
      paint(t, curve(t, [[-0.25, -0.02], [0.05, 0.08], [0.24, 0.0], [0.05, -0.16]]), main, [0, -0.03, 0.25, 0.12]);
      paint(t, curve(t, [[-0.05, 0.04], [-0.3, 0.32], [0.12, 0.1]]), tint(main, -0.06), [-0.08, 0.15, 0.15, 0.15]);
      paint(t, curve(t, [[0.0, 0.0], [0.34, 0.24], [0.16, -0.02]]), main, [0.15, 0.1, 0.15, 0.13]);
      paint(t, curve(t, [[0.16, 0.12], [0.22, 0.22], [0.32, 0.12], [0.26, 0.04]]), main, [0.24, 0.12, 0.08, 0.08]);
      paint(t, curve(t, [[0.3, 0.14], [0.4, 0.11], [0.3, 0.08]]), second, [0.34, 0.11, 0.05, 0.03]);
      eye(0.26, 0.15, 0.02);
      dot(t, 0.22, 0.09, 0.02, second, 0.6);
      break;
    case "firefly":
      glow(t, -0.1, -0.08, 0.3, accent, 0.8);
      for (const s of [-1, 1]) {
        t.c.globalAlpha = 0.55;
        paint(t, ell(t, 0.02 + s * 0.08, 0.16, 0.08, 0.13, s * 0.5), "#e8e4ff", [0, 0.16, 0.08, 0.13], false);
        t.c.globalAlpha = 1;
      }
      paint(t, ell(t, -0.1, -0.08, 0.13, 0.11), accent, [-0.1, -0.08, 0.13, 0.11]);
      paint(t, ell(t, 0.08, 0.04, 0.14, 0.13), main, [0.08, 0.04, 0.14, 0.13]);
      for (const s of [-1, 1]) line(t, [[0.1 + s * 0.04, 0.15], [0.12 + s * 0.08, 0.27]], main, 0.012);
      eye(0.04, 0.06, 0.025);
      eye(0.14, 0.06, 0.025);
      break;
    case "cube-bot":
      line(t, [[0, 0.2], [0, 0.32]], tint(main, -0.3), 0.015);
      glow(t, 0, 0.33, 0.1, accent, 0.8);
      dot(t, 0, 0.33, 0.03, accent);
      paint(t, rounded(t, 0, 0.0, 0.46, 0.4, 0.12), main, [0, 0, 0.23, 0.2]);
      paint(t, rounded(t, 0, 0.0, 0.34, 0.24, 0.07), second, [0, 0, 0.17, 0.12], false);
      for (const s of [-1, 1]) {
        glow(t, s * 0.07, 0.01, 0.06, accent, 0.6);
        paint(t, rounded(t, s * 0.07, 0.01, 0.05, 0.08, 0.025), accent, [s * 0.07, 0.01, 0.03, 0.04], false);
        paint(t, ell(t, s * 0.26, 0, 0.04, 0.07), tint(main, -0.15), [s * 0.26, 0, 0.04, 0.07]);
      }
      line(t, [[-0.04, -0.07], [0, -0.09], [0.04, -0.07]], accent, 0.012);
      break;
    case "lantern":
      glow(t, 0, 0, 0.42, accent, 0.55);
      line(t, [[0, 0.26], [0, 0.36]], second, 0.012);
      paint(t, ell(t, 0, 0, 0.22, 0.24), main, [0, 0, 0.22, 0.24]);
      for (const k of [-0.6, 0, 0.6]) line(t, [[k * 0.22, 0.22], [k * 0.3, 0], [k * 0.22, -0.22]], tint(accent, -0.1), 0.008, 0.6);
      paint(t, rounded(t, 0, 0.23, 0.18, 0.05, 0.02), second, [0, 0.23, 0.09, 0.03]);
      paint(t, rounded(t, 0, -0.23, 0.18, 0.05, 0.02), second, [0, -0.23, 0.09, 0.03]);
      line(t, [[0, -0.26], [0, -0.34]], accent, 0.015);
      eye(-0.07, 0.01, 0.025);
      eye(0.07, 0.01, 0.025);
      line(t, [[-0.04, -0.06], [0, -0.09], [0.04, -0.06]], "#5a2a1a", 0.012);
      break;
    case "star-whale":
      glow(t, 0, 0, 0.42, second, 0.3);
      paint(t, curve(t, [[-0.3, 0.0], [-0.2, 0.15], [0.12, 0.13], [0.24, 0.02], [0.3, 0.15], [0.38, 0.12], [0.3, -0.03], [0.32, -0.14], [0.2, -0.08], [-0.05, -0.15], [-0.28, -0.1]]), main, [0, 0, 0.32, 0.15]);
      paint(t, curve(t, [[-0.28, -0.05], [-0.1, -0.13], [0.15, -0.08], [-0.05, -0.04]]), second, [-0.05, -0.08, 0.2, 0.05], false);
      paint(t, curve(t, [[-0.02, -0.06], [0.06, -0.2], [0.1, -0.06]]), tint(main, -0.15), [0.05, -0.12, 0.05, 0.07]);
      eye(-0.18, 0.02, 0.025);
      for (const [px, py] of [[-0.02, 0.07], [0.1, 0.05], [0.04, 0.1]] as Pt[]) star(t, px, py, 0.025, accent);
      for (const [px, py] of [[-0.3, 0.3], [0.25, 0.3], [-0.1, 0.36]] as Pt[]) twinkle(t, px, py, 0.035, accent);
      break;
  }
}

/** A child's shape in the middle of an aura, so the aura reads as worn. */
function silhouette(t: T, color: string) {
  if (color === "") return;
  paint(t, ell(t, 0, 0.17, 0.09, 0.085), color, [0, 0.17, 0.09, 0.09], false);
  paint(t, curve(t, [[-0.09, 0.07], [0.09, 0.07], [0.1, -0.12], [0.06, -0.3], [-0.06, -0.3], [-0.1, -0.12]]), color, [0, -0.1, 0.1, 0.2], false);
}

function auraIcon(t: T, item: RewardItem, worn = false) {
  const { main, second = main, accent = second } = item.art.colors;
  const body = worn ? "" : "#2a1d45";
  // The floor ring every aura stands on.
  t.c.beginPath();
  ell(t, 0, -0.32, 0.26, 0.06)();
  t.c.strokeStyle = accent;
  t.c.lineWidth = t.u * 0.014;
  t.c.globalAlpha = 0.8;
  t.c.stroke();
  t.c.globalAlpha = 1;
  switch (item.art.shape) {
    case "soft-glow":
      glow(t, 0, 0, 0.42, main, 0.9);
      silhouette(t, body);
      break;
    case "fireflies":
      silhouette(t, body);
      for (let i = 0; i < 11; i++) {
        const a = i * 2.3;
        const px = Math.cos(a) * (0.2 + (i % 3) * 0.06);
        const py = Math.sin(a * 1.3) * 0.3;
        glow(t, px, py, 0.06, main, 0.9);
        dot(t, px, py, 0.012, "#ffffff");
      }
      break;
    case "crystal-column":
      glow(t, 0, 0, 0.36, main, 0.35);
      silhouette(t, body);
      for (let i = 0; i < 8; i++) {
        const a = i * 0.8 + 0.4;
        const px = Math.cos(a) * 0.28;
        const py = -0.28 + i * 0.08;
        const color = i % 2 ? second : main;
        paint(t, curve(t, [[px, py + 0.05], [px + 0.025, py], [px, py - 0.05], [px - 0.025, py]]), color, [px, py, 0.025, 0.05]);
      }
      break;
    case "prism":
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2;
        const color = [main, second, accent][i % 3]!;
        t.c.save();
        t.c.globalCompositeOperation = "lighter";
        t.c.globalAlpha = 0.45;
        t.c.beginPath();
        t.c.moveTo(t.X(0), t.Y(0.05));
        t.c.lineTo(t.X(Math.cos(a - 0.08) * 0.5), t.Y(0.05 + Math.sin(a - 0.08) * 0.5));
        t.c.lineTo(t.X(Math.cos(a + 0.08) * 0.5), t.Y(0.05 + Math.sin(a + 0.08) * 0.5));
        t.c.closePath();
        t.c.fillStyle = color;
        t.c.fill();
        t.c.restore();
      }
      glow(t, 0, 0.05, 0.25, "#ffffff", 0.5);
      silhouette(t, body);
      for (const [px, py] of [[-0.3, 0.3], [0.32, 0.2], [0.25, -0.25]] as Pt[]) twinkle(t, px, py, 0.04, accent);
      break;
  }
}

function placeIcon(t: T, item: RewardItem) {
  const { c, w, h } = t;
  const { main, second = main, accent = second } = item.art.colors;
  const sky = c.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, main);
  sky.addColorStop(0.7, second);
  sky.addColorStop(1, tint(second, -0.3));
  c.fillStyle = sky;
  c.fillRect(0, 0, w, h);
  switch (item.art.shape) {
    case "night-market":
      for (const s of [-1, 1]) {
        paint(t, rounded(t, s * 0.33, -0.12, 0.03, 0.36, 0.01), tint(second, -0.35), [s * 0.33, -0.12, 0.02, 0.18], false);
        for (let i = 0; i < 4; i++) paint(t, curve(t, [[s * 0.18 + s * i * 0.07 - 0.035, 0.12], [s * 0.18 + s * i * 0.07 + 0.035, 0.12], [s * 0.18 + s * i * 0.07, 0.04]]), i % 2 ? "#f6e7c8" : accent, [s * 0.3, 0.08, 0.04, 0.04], false);
      }
      line(t, [[-0.5, 0.3], [-0.2, 0.22], [0.2, 0.22], [0.5, 0.3]], "#2a1d45", 0.006, 0.8);
      for (let i = 0; i < 7; i++) {
        const px = -0.4 + i * 0.13;
        const py = 0.255 - 0.06 * Math.sin((i / 6) * Math.PI);
        glow(t, px, py, 0.05, accent, 0.8);
        dot(t, px, py, 0.014, "#fff1d0");
      }
      break;
    case "crystal-cave":
      for (const [px, py, hgt, flip] of [[-0.38, -0.2, 0.3, 1], [-0.25, -0.2, 0.18, 1], [0.32, -0.2, 0.26, 1], [-0.3, 0.5, 0.22, -1], [0.1, 0.5, 0.16, -1], [0.36, 0.5, 0.26, -1]] as number[][]) {
        glow(t, px!, py! + (hgt! / 2) * flip!, 0.12, accent, 0.35);
        paint(t, curve(t, [[px! - 0.05, py!], [px!, py! + hgt! * flip!], [px! + 0.05, py!]]), tint(accent, -0.15), [px!, py!, 0.05, hgt!]);
      }
      break;
    case "aurora":
      for (let i = 0; i < 12; i++) dot(t, ((i * 0.37) % 1) - 0.5, 0.1 + ((i * 0.23) % 0.38), 0.006, "#ffffff", 0.8);
      for (const [k, color] of [[0, accent], [0.08, tint(accent, -0.25)]] as [number, string][]) {
        c.save();
        c.globalCompositeOperation = "lighter";
        line(t, [[-0.5, 0.18 + k], [-0.2, 0.32 + k], [0.1, 0.16 + k], [0.5, 0.3 + k]], color, 0.07, 0.55);
        c.restore();
      }
      paint(t, curve(t, [[-0.6, -0.12], [-0.2, -0.02], [0.2, -0.1], [0.6, -0.02], [0.6, -0.6], [-0.6, -0.6]]), tint(second, 0.25), [0, -0.2, 0.5, 0.2], false);
      break;
    case "lantern-festival":
      for (const [px, py, r] of [[-0.3, 0.3, 0.05], [0.25, 0.34, 0.045], [-0.05, 0.22, 0.06], [0.35, 0.08, 0.04], [-0.38, 0.02, 0.04], [0.1, 0.38, 0.035]] as number[][]) {
        glow(t, px!, py!, r! * 2.6, accent, 0.7);
        paint(t, rounded(t, px!, py!, r! * 1.4, r! * 1.8, r! * 0.6), accent, [px!, py!, r!, r!], false);
        dot(t, px!, py! - r! * 0.2, r! * 0.4, "#fff1d0", 0.8);
      }
      break;
    case "galaxy":
      for (let i = 0; i < 18; i++) dot(t, ((i * 0.37) % 1) - 0.5, ((i * 0.61) % 1) - 0.5, 0.005 + (i % 3) * 0.003, "#ffffff", 0.85);
      glow(t, 0.05, 0.12, 0.3, accent, 0.55);
      for (const s of [0, Math.PI]) {
        const pts: Pt[] = Array.from({ length: 12 }, (_, i) => {
          const a = s + i * 0.35;
          const r = 0.03 + i * 0.022;
          return [0.05 + Math.cos(a) * r, 0.12 + Math.sin(a) * r * 0.55];
        });
        line(t, pts, tint(accent, 0.3), 0.025, 0.6);
      }
      dot(t, 0.05, 0.12, 0.03, "#ffffff", 0.9);
      break;
  }
  // The dais every place has, low in the tile.
  paint(t, ell(t, 0, -0.34, 0.34, 0.08), tint("#f3dcc8", -0.25), [0, -0.34, 0.34, 0.08], false);
  paint(t, ell(t, 0, -0.32, 0.32, 0.07), tint(main, 0.18), [0, -0.32, 0.32, 0.07], false);
  t.c.beginPath();
  ell(t, 0, -0.32, 0.27, 0.055)();
  t.c.strokeStyle = accent;
  t.c.lineWidth = t.u * 0.012;
  t.c.stroke();
}

/** A body build: the whole child at one scale for every build, so a tall
 * or a small one shows as such. */
function buildIcon(c: C, item: RewardItem, skin: RewardItem, w: number, h: number) {
  const outfit = {
    skin,
    build: item,
    face: catalogItem("face-bright")!,
    hair: catalogItem("hair-buzz-dark-brown")!,
    top: catalogItem("top-tee-sky")!,
    bottom: catalogItem("bottom-trousers-navy")!,
    shoes: catalogItem("shoes-sneakers-white")!,
    background: catalogItem("background-night-market")!,
  } as unknown as Outfit;
  const scale = (h * 0.86) / 1.32;
  const p: P = (x, y) => [w / 2 + x * scale, h * 0.95 - (y - DAIS) * scale];
  drawChild(c, outfit, p, (v) => v * scale, 0);
}

/** One item, as its tile shows it at a glance. */
function icon(c: C, item: RewardItem, skin: RewardItem, w: number, h: number) {
  const u = Math.min(w, h);
  const t: T = { c, w, h, u, X: (x) => w / 2 + x * u, Y: (y) => h / 2 - y * u };
  const g = c.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, "#6a4688");
  g.addColorStop(1, "#2a1d45");
  c.fillStyle = g;
  c.fillRect(0, 0, w, h);
  // A soft light behind the item, so dark things stand clear.
  const halo = c.createRadialGradient(w / 2, h * 0.45, 0, w / 2, h * 0.45, u * 0.5);
  halo.addColorStop(0, "rgba(255,214,236,0.22)");
  halo.addColorStop(1, "rgba(255,214,236,0)");
  c.fillStyle = halo;
  c.fillRect(0, 0, w, h);
  const tone = skin.art.colors.main;
  switch (item.slot) {
    case "skin":
      faceIcon(t, null, item);
      break;
    case "face":
      faceIcon(t, item, skin);
      break;
    case "build":
      buildIcon(c, item, skin, w, h);
      break;
    case "hair":
      hairIcon(t, item, tone);
      break;
    case "headwear":
      headwearIcon(t, item);
      break;
    case "top":
      topIcon(t, item);
      break;
    case "bottom":
      bottomIcon(t, item);
      break;
    case "shoes":
      shoeIcon(t, item);
      break;
    case "accessory":
      accessoryIcon(t, item, tone);
      break;
    case "companion":
      companionIcon(t, item);
      break;
    case "aura":
      auraIcon(t, item);
      break;
    case "background":
      placeIcon(t, item);
      break;
  }
}

export const bloomFlat: FlatLook = {
  id: "bloom",
  drawAvatar(c, outfit, box) {
    const m = measures(outfit);
    const friend = box.kind === "studio" && !!outfit.companion;
    const { p, s } = view(box.kind, box.width, box.height, m.top, friend);
    c.save();
    stage(c, outfit, box.kind, box.width, box.height, p, s);
    const breath = Math.sin(box.t * 1.6) * 0.003;
    const at = (x: number, y: number, size: number): T => {
      const [cx, cy] = p(x, y);
      const u = s(size);
      return { c, w: box.width, h: box.height, u, X: (v) => cx + v * u, Y: (v) => cy - v * u };
    };
    // The aura round the child, its floor ring on the dais.
    if (outfit.aura && box.kind !== "badge") {
      const u = (m.top - DAIS) * 1.25;
      auraIcon(at(0, DAIS + 0.32 * u, u), outfit.aura, true);
    }
    drawChild(c, outfit, p, s, breath);
    const k = m.hr / 0.172;
    const head = m.head + breath;
    if (outfit.accessory?.art.shape === "visor") accessoryIcon(at(faceShift(m.hr) * 0.9, head - 0.02 * k, 2.6 * m.hr), outfit.accessory, outfit.skin.art.colors.main);
    if (outfit.headwear) {
      // Each hat drawn with its tile's art, sized to the head and set on
      // the hair's own height.
      const hr = m.hr;
      const top = crown(outfit, head, hr);
      const lift = top - (head + hr);
      // Big hair widens a pulled-down hat rather than lifting it.
      const wide = 1 + (lift / hr) * 0.9;
      const place: Record<string, [x: number, y: number, size: number]> = {
        beanie: [0, head + hr * 0.38 + lift * 0.3 + 0.17 * 4.1 * hr * wide, 4.1 * hr * wide],
        cap: [0.02, head + hr * 0.32 + lift * 0.4 + 0.12 * 4.4 * hr * wide, 4.4 * hr * wide],
        "flower-crown": [0, top - hr * 0.2, 3.7 * hr],
        headphones: [0, head + 0.1 * 3.8 * hr, 3.8 * hr],
        wizard: [0, head + hr * 0.55 + lift * 0.8 + 0.18 * 4.0 * hr, 4.0 * hr],
        tiara: [0, top - hr * 0.08 + 0.16 * 2.6 * hr, 2.6 * hr],
      };
      const spot = place[outfit.headwear.art.shape];
      if (spot) headwearIcon(at(spot[0], spot[1], spot[2]), outfit.headwear);
    }
    // What the 3D figure wears or keeps beside it that reads at a glance:
    // glasses on the eyes, the companion by the shoulder (where index.ts
    // floats it), drawn with the tiles' own art.
    if (outfit.accessory?.art.shape.startsWith("glasses")) accessoryIcon(at(faceShift(m.hr) * 0.9, head - 0.012 * k, 0.376 * k), outfit.accessory, outfit.skin.art.colors.main);
    if (friend && outfit.companion) companionIcon(at(-0.42, m.neck + 0.1 + breath, 0.36), outfit.companion);
    c.restore();
  },
  drawItem(c, item, skin, box) {
    c.save();
    icon(c, item, skin, box.width, box.height);
    c.restore();
  },
};
