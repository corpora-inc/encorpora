/**
 * Bloom, flat: the same child drawn with canvas 2D, no three.js. It paints
 * at once while the 3D half loads, and stays wherever WebGL is missing or
 * lost, so an avatar is never blank. Same proportions (body.ts `dims`), the
 * same framing per view kind (index.ts `frame`), the same soft, round
 * shapes, lit from the upper left; much less detail.
 */
import type { RewardItem } from "../../../rewards/catalog";
import type { Outfit } from "../../../rewards/outfit";
import type { FlatLook, ViewKind } from "../../look";

type C = CanvasRenderingContext2D;
type P = (x: number, y: number) => [number, number];

const DAIS = 0.12;
const HEAD_R = 0.19;

/** Lighter (k > 0) or darker (k < 0): mixed toward white or black. */
function tint(hex: string, k: number) {
  const n = parseInt(hex.slice(1, 7), 16);
  const ch = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => Math.round(k > 0 ? v + (255 - v) * k : v * (1 + k)));
  return `rgb(${ch[0]},${ch[1]},${ch[2]})`;
}

/** The child's measures, from its build (body.ts `dims`, simplified). */
function measures(outfit: Outfit) {
  const b = outfit.build.art.build ?? 0.45;
  const h = outfit.build.art.height ?? 1;
  const t = Math.sqrt(h);
  const hip = DAIS + 0.5 * h;
  const neck = hip + 0.355 * t;
  const head = neck + 0.015 + 0.172;
  const flat = new Set(["buzz", "crop", "headscarf"]);
  const top = head + HEAD_R * (flat.has(outfit.hair.art.shape) ? 1.02 : 1.1);
  return { b, h, t, hip, knee: hip - 0.22 * h, ankle: hip - 0.42 * h, shoulder: hip + 0.305 * t, neck, head, top, waist: 0.134 + 0.056 * b };
}

/** World to pixels, around the same focus the 3D camera frames. */
function view(kind: ViewKind, width: number, height: number, top: number) {
  const aspect = width / height;
  const [focusY, spanW, spanH] =
    kind === "badge"
      ? [top - 0.25, 0.56, 0.58]
      : kind === "portrait"
        ? [top - 0.36, 0.8, 0.84]
        : [(top + 0.1) * 0.5 + 0.03, aspect < 1 ? 1.24 : 1.5, (top + 0.1) * 1.04];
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

function stage(c: C, outfit: Outfit, kind: ViewKind, w: number, h: number, p: P, s: (v: number) => number) {
  const { main, second = main, accent = second } = outfit.background.art.colors;
  const sky = c.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, tint(main, -0.1));
  sky.addColorStop(0.55, second);
  sky.addColorStop(1, tint(second, -0.3));
  c.fillStyle = sky;
  c.fillRect(0, 0, w, h);
  // Out-of-focus lights.
  for (let i = 0; i < 7; i++) {
    const x = ((i * 0.37 + 0.11) % 1) * w;
    const y = ((i * 0.23 + 0.07) % 0.6) * h;
    const r = (0.03 + ((i * 0.17) % 0.05)) * Math.max(w, h);
    const g = c.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, i % 2 ? accent : "#ffe7c2");
    g.addColorStop(1, "rgba(255,255,255,0)");
    c.globalAlpha = 0.28;
    c.fillStyle = g;
    c.fillRect(x - r, y - r, r * 2, r * 2);
  }
  c.globalAlpha = 1;
  if (kind === "badge") return;
  const [fx, fy] = p(0, 0);
  c.fillStyle = tint(main, 0.06);
  c.fillRect(0, fy - s(0.35), w, h);
  const [dx, dy] = p(0, DAIS);
  c.fillStyle = tint("#f3dcc8", -0.38);
  c.beginPath();
  c.ellipse(dx, fy, s(0.72), s(0.14), 0, 0, Math.PI * 2);
  c.fill();
  c.fillStyle = tint("#f3dcc8", 0);
  c.beginPath();
  c.ellipse(dx, dy, s(0.7), s(0.14), 0, 0, Math.PI * 2);
  c.fill();
  c.strokeStyle = accent;
  c.lineWidth = Math.max(1, s(0.012));
  c.beginPath();
  c.ellipse(dx, dy, s(0.6), s(0.12), 0, 0, Math.PI * 2);
  c.stroke();
  void fx;
}

/** Hair behind the head (long styles), then over it. */
function hair(c: C, outfit: Outfit, p: P, s: (v: number) => number, head: number, front: boolean) {
  const shape = outfit.hair.art.shape;
  const color = outfit.hair.art.colors.main;
  const R = HEAD_R;
  const b = (x: number, y: number, rx: number, ry: number) => blob(c, p, s, x, y, rx, ry, color);
  if (!front) {
    if (shape === "straight" || shape === "wavy") b(0, head - 0.12, R * 1.08, R * 1.15);
    if (shape === "locs" || shape === "braids")
      for (let i = -3; i <= 3; i++) limb(c, p, s, i * 0.05, head, i * 0.06, head - 0.34, 0.024, 0.02, color);
    if (shape === "ponytail") limb(c, p, s, 0.12, head + 0.05, 0.2, head - 0.25, 0.05, 0.03, color);
    if (shape === "headscarf") b(0, head - 0.1, R * 1.18, R * 1.35);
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
      const fold = outfit.hair.art.colors.second ?? color;
      b(0, head + R * 0.35, R * 1.12, R * 0.82);
      blob(c, p, s, 0, head + R * 0.62, R * 0.9, R * 0.08, fold);
      break;
    }
    default:
      // Straight, wavy, bob, crop, locs, braids, ponytail: a cap and a fringe.
      b(0, head + R * 0.5, R * 1.06, R * 0.62);
      b(-R * 0.5, head + R * 0.25, R * 0.5, R * 0.3);
      b(R * 0.45, head + R * 0.3, R * 0.55, R * 0.28);
      if (shape === "bob") {
        b(-R * 0.95, head - R * 0.2, R * 0.3, R * 0.55);
        b(R * 0.95, head - R * 0.2, R * 0.3, R * 0.55);
      }
  }
}

function face(c: C, outfit: Outfit, p: P, s: (v: number) => number, head: number) {
  const k = HEAD_R / 0.172;
  const shape = outfit.face.art.shape;
  const ew = 0.034 * k;
  const eh = (shape === "sleepy" ? 0.026 : shape === "gentle" ? 0.04 : 0.044) * k;
  for (const side of [-1, 1]) {
    const [ex, ey] = p(side * 0.064 * k, head - 0.012 * k);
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
    const [bx, by] = p(side * 0.068 * k, head + (-0.012 + 0.044 + 0.024) * k);
    c.strokeStyle = tint(outfit.hair.art.shape === "headscarf" ? "#2e1c16" : outfit.hair.art.colors.main, -0.15);
    c.lineWidth = Math.max(1, s(0.01));
    c.beginPath();
    c.moveTo(bx - s(0.02), by + s(0.003));
    c.quadraticCurveTo(bx, by - s(0.004), bx + s(0.02), by + s(0.003));
    c.stroke();
    // Blush.
    const [cx, cy] = p(side * 0.1 * k, head - 0.058 * k);
    const g = c.createRadialGradient(cx, cy, 0, cx, cy, s(0.035));
    g.addColorStop(0, "rgba(255,90,120,0.45)");
    g.addColorStop(1, "rgba(255,90,120,0)");
    c.fillStyle = g;
    c.fillRect(cx - s(0.04), cy - s(0.04), s(0.08), s(0.08));
  }
  const [mx, my] = p(0, head - 0.074 * k);
  c.strokeStyle = "#2a1622";
  c.lineWidth = Math.max(1, s(0.007));
  c.beginPath();
  c.moveTo(mx - s(0.022), my);
  c.quadraticCurveTo(mx, my + s(0.02), mx + s(0.022), my);
  c.stroke();
}

function drawChild(c: C, outfit: Outfit, p: P, s: (v: number) => number, breath: number) {
  const m = measures(outfit);
  const skin = outfit.skin.art.colors.main;
  const top = outfit.top.art.colors.main;
  const bottom = outfit.bottom.art.colors.main;
  const shoes = outfit.shoes.art.colors.main;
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
  hair(c, outfit, p, s, head, false);
  // Legs: trousers, shorts or a skirt over skin.
  const legShape = outfit.bottom.art.shape;
  for (const side of [-1, 1]) {
    const x = side * legX;
    limb(c, p, s, x, m.ankle, x, m.hip, 0.044 + 0.012 * m.b, 0.064 + 0.03 * m.b, skin);
    if (legShape === "shorts") limb(c, p, s, x, m.knee + 0.06, x, m.hip, 0.07, 0.078 + 0.03 * m.b, bottom);
    else if (legShape !== "skirt") limb(c, p, s, x, m.ankle + 0.03, x, m.hip, 0.05 + 0.012 * m.b, 0.074 + 0.03 * m.b, bottom);
    blob(c, p, s, x, DAIS + 0.035, 0.06, 0.04, shoes);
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
  } else blob(c, p, s, 0, m.hip - 0.02, m.waist + 0.012, 0.08, bottom);
  // Arms behind the body's edge, then the torso.
  const shoulderX = 0.148 + 0.055 * m.b;
  for (const side of [-1, 1]) {
    const x = side * (shoulderX + 0.01);
    limb(c, p, s, x + side * 0.04, m.shoulder - 0.38, x, m.shoulder, 0.036, 0.05, skin);
    limb(c, p, s, x + side * 0.015, m.shoulder - 0.12, x, m.shoulder, 0.06, 0.06, top);
    blob(c, p, s, x + side * 0.045, m.shoulder - 0.42, 0.04, 0.05, skin);
  }
  blob(c, p, s, 0, (m.hip + m.shoulder) / 2 + 0.03, m.waist + 0.025, (m.shoulder - m.hip) / 2 + 0.07, top);
  limb(c, p, s, 0, m.neck - 0.03, 0, m.neck + 0.03, 0.05, 0.045, skin);
  // The head, ears, then hair over it, then the face.
  for (const side of [-1, 1]) blob(c, p, s, side * HEAD_R * 1.02, head - 0.02, 0.022, 0.036, skin);
  blob(c, p, s, 0, head, HEAD_R * 1.05, HEAD_R * 0.97, skin);
  hair(c, outfit, p, s, head, true);
  face(c, outfit, p, s, head);
}

/** One item, as a simple icon in its colours. */
function icon(c: C, item: RewardItem, skin: RewardItem, w: number, h: number) {
  const s = (v: number) => v * Math.min(w, h);
  const p: P = (x, y) => [w / 2 + s(x), h / 2 - s(y)];
  const { main, second = main, accent = second } = item.art.colors;
  const g = c.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, "#5a3a78");
  g.addColorStop(1, "#2a1d45");
  c.fillStyle = g;
  c.fillRect(0, 0, w, h);
  const skinColor = skin.art.colors.main;
  switch (item.slot) {
    case "skin":
    case "aura":
    case "companion": {
      if (item.slot === "aura") {
        const r = c.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, s(0.45));
        r.addColorStop(0, accent);
        r.addColorStop(1, "rgba(0,0,0,0)");
        c.fillStyle = r;
        c.fillRect(0, 0, w, h);
      }
      blob(c, p, s, 0, 0, 0.26, 0.24, item.slot === "aura" ? main : main);
      if (item.slot === "companion")
        for (const side of [-1, 1]) {
          c.fillStyle = "#1b1020";
          const [ex, ey] = p(side * 0.08, 0.04);
          c.beginPath();
          c.arc(ex, ey, s(0.035), 0, Math.PI * 2);
          c.fill();
        }
      break;
    }
    case "hair":
    case "face":
    case "build": {
      blob(c, p, s, 0, -0.02, 0.27, 0.25, skinColor);
      if (item.slot === "hair") blob(c, p, s, 0, 0.14, 0.31, 0.18, main);
      for (const side of [-1, 1]) {
        c.fillStyle = item.slot === "face" ? main : "#2a1622";
        const [ex, ey] = p(side * 0.1, -0.03);
        c.beginPath();
        c.ellipse(ex, ey, s(0.04), s(0.05), 0, 0, Math.PI * 2);
        c.fill();
      }
      break;
    }
    case "headwear":
      blob(c, p, s, 0, -0.02, 0.32, 0.24, main);
      blob(c, p, s, 0, -0.16, 0.36, 0.07, second);
      break;
    case "top":
      limb(c, p, s, -0.3, -0.05, -0.12, 0.18, 0.08, 0.09, main);
      limb(c, p, s, 0.3, -0.05, 0.12, 0.18, 0.08, 0.09, main);
      blob(c, p, s, 0, 0.0, 0.22, 0.3, main);
      break;
    case "bottom":
      if (item.art.shape === "skirt") blob(c, p, s, 0, -0.05, 0.3, 0.25, main);
      else {
        const short = item.art.shape === "shorts";
        for (const side of [-1, 1]) limb(c, p, s, side * 0.1, short ? -0.05 : -0.32, side * 0.08, 0.2, 0.08, 0.1, main);
        blob(c, p, s, 0, 0.18, 0.2, 0.08, main);
      }
      break;
    case "shoes":
      blob(c, p, s, -0.14, 0, 0.13, 0.08, main);
      blob(c, p, s, 0.14, -0.02, 0.13, 0.08, main);
      break;
    case "accessory":
      if (item.art.shape.startsWith("glasses")) {
        c.strokeStyle = main;
        c.lineWidth = s(0.04);
        for (const side of [-1, 1]) {
          const [x, y] = p(side * 0.16, 0);
          c.beginPath();
          if (item.art.shape === "glasses-round") c.arc(x, y, s(0.12), 0, Math.PI * 2);
          else c.rect(x - s(0.12), y - s(0.1), s(0.24), s(0.2));
          c.stroke();
        }
      } else blob(c, p, s, 0, 0, 0.26, 0.22, main);
      break;
    case "background": {
      const bg = c.createLinearGradient(0, 0, 0, h);
      bg.addColorStop(0, main);
      bg.addColorStop(1, second);
      c.fillStyle = bg;
      c.fillRect(0, 0, w, h);
      blob(c, p, s, 0, -0.32, 0.36, 0.08, accent);
      break;
    }
  }
}

export const bloomFlat: FlatLook = {
  id: "bloom",
  drawAvatar(c, outfit, box) {
    const m = measures(outfit);
    const { p, s } = view(box.kind, box.width, box.height, m.top);
    c.save();
    stage(c, outfit, box.kind, box.width, box.height, p, s);
    drawChild(c, outfit, p, s, Math.sin(box.t * 1.6) * 0.003);
    c.restore();
  },
  drawItem(c, item, skin, box) {
    c.save();
    icon(c, item, skin, box.width, box.height);
    c.restore();
  },
};
