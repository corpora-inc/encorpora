/**
 * Lantern Night, flat: the same child drawn with canvas 2D, no three.js.
 * It paints at once while the 3D half loads, and stays wherever WebGL is
 * missing or lost, so an avatar is never blank. Same palette, same
 * proportions, same framing per view kind; much less detail.
 */
import type { RewardItem } from "../../../rewards/catalog";
import type { Outfit } from "../../../rewards/outfit";
import type { FlatLook, ViewKind } from "../../look";

type C = CanvasRenderingContext2D;

const HEAD_R = 0.21;

/** The camera, per kind: world units to pixels, around a focus point. */
function view(kind: ViewKind, width: number, height: number, top: number) {
  const [focusY, span] =
    kind === "badge" ? [top - 0.28, 0.7] : kind === "portrait" ? [top - 0.42, 0.98] : [top / 2 + 0.02, top + 0.12];
  const scale = Math.min(height / span, width / (span * 0.9));
  return {
    x: (wx: number) => width / 2 + wx * scale,
    y: (wy: number) => height / 2 - (wy - focusY) * scale,
    s: (w: number) => w * scale,
  };
}

function sky(c: C, outfit: Outfit, width: number, height: number) {
  const { main, second = main, accent = second } = outfit.background.art.colors;
  const g = c.createLinearGradient(0, 0, 0, height);
  g.addColorStop(0, second);
  g.addColorStop(0.62, main);
  g.addColorStop(1, main);
  c.fillStyle = g;
  c.fillRect(0, 0, width, height);
  const glow = c.createRadialGradient(width / 2, height * 0.45, 0, width / 2, height * 0.45, Math.max(width, height) * 0.6);
  glow.addColorStop(0, withAlpha(accent, 0.22));
  glow.addColorStop(1, withAlpha(accent, 0));
  c.fillStyle = glow;
  c.fillRect(0, 0, width, height);
}

function withAlpha(hex: string, alpha: number) {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${alpha})`;
}

function shadeHex(hex: string, amount: number) {
  const n = parseInt(hex.slice(1), 16);
  const f = (v: number) => Math.max(0, Math.min(255, Math.round(amount < 0 ? v * (1 + amount) : v + (255 - v) * amount)));
  return `rgb(${f((n >> 16) & 255)}, ${f((n >> 8) & 255)}, ${f(n & 255)})`;
}

function roundRect(c: C, x: number, y: number, w: number, h: number, r: number) {
  c.beginPath();
  c.roundRect(x, y, w, h, Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2));
}

function drawChild(c: C, outfit: Outfit, v: ReturnType<typeof view>, t: number) {
  const build = outfit.build.art;
  const b = build.build ?? 0.45;
  const hScale = build.height ?? 1;
  const skin = outfit.skin.art.colors.main;
  const top = outfit.top.art.colors;
  const bottom = outfit.bottom.art.colors;
  const shoe = outfit.shoes.art.colors;
  const hair = outfit.hair.art;
  const hipY = 0.54 * hScale + 0.16;
  const neckY = hipY + 0.5 * hScale;
  const headY = neckY + 0.2;
  const breath = Math.sin(t * 2.1) * 0.004;
  const halfW = 0.15 + 0.06 * b;

  // Dais and shadow.
  c.fillStyle = withAlpha("#000000", 0.28);
  c.beginPath();
  c.ellipse(v.x(0), v.y(0.16), v.s(0.42), v.s(0.08), 0, 0, Math.PI * 2);
  c.fill();

  // Long hair hangs behind the body.
  const hx = v.x(0);
  const hy = v.y(headY);
  const R = v.s(HEAD_R);
  const hairColor = hair.colors.main;
  const big = ["afro", "coils", "puffs"].includes(hair.shape);
  const long = ["straight", "wavy", "locs", "braids", "headscarf"].includes(hair.shape);
  c.fillStyle = hairColor;
  if (long) {
    roundRect(c, hx - R * 1.12, hy - R * 0.2, R * 2.24, R * (hair.shape === "headscarf" ? 1.7 : 2.1), R * 0.4);
    c.fill();
  }

  // Legs and shoes.
  const legW = v.s(0.075 + 0.025 * b);
  for (const side of [-1, 1]) {
    const x = v.x(side * (0.075 + 0.025 * b));
    const skirt = outfit.bottom.art.shape === "skirt" || outfit.bottom.art.shape === "shorts";
    c.fillStyle = skirt ? skin : bottom.main;
    roundRect(c, x - legW / 2, v.y(hipY), legW, v.s(hipY - 0.22), legW / 2);
    c.fill();
    c.fillStyle = shoe.main;
    roundRect(c, x - legW * 0.65, v.y(0.27), legW * 1.3, v.s(0.11), legW * 0.4);
    c.fill();
    c.fillStyle = shoe.second ?? shadeHex(shoe.main, -0.3);
    c.fillRect(x - legW * 0.65, v.y(0.185), legW * 1.3, v.s(0.025));
  }
  if (outfit.bottom.art.shape === "skirt" || outfit.bottom.art.shape === "shorts") {
    const deep = outfit.bottom.art.shape === "skirt" ? 0.24 : 0.16;
    c.fillStyle = bottom.main;
    c.beginPath();
    c.moveTo(v.x(-halfW * 0.95), v.y(hipY + 0.04));
    c.lineTo(v.x(halfW * 0.95), v.y(hipY + 0.04));
    c.lineTo(v.x(halfW * 1.25), v.y(hipY - deep));
    c.lineTo(v.x(-halfW * 1.25), v.y(hipY - deep));
    c.closePath();
    c.fill();
  }

  // Arms, then the body over them.
  const armW = v.s(0.065 + 0.02 * b);
  for (const side of [-1, 1]) {
    const x = v.x(side * (halfW + 0.045));
    c.save();
    c.translate(x, v.y(neckY - 0.06));
    c.rotate(side * -0.12);
    c.fillStyle = top.second && outfit.top.art.shape === "varsity" ? top.second : top.main;
    roundRect(c, -armW / 2, 0, armW, v.s(0.36), armW / 2);
    c.fill();
    c.fillStyle = skin;
    c.beginPath();
    c.arc(0, v.s(0.41), armW * 0.62, 0, Math.PI * 2);
    c.fill();
    c.restore();
  }
  c.fillStyle = top.main;
  roundRect(c, v.x(-halfW), v.y(neckY + breath), v.s(halfW * 2), v.s(neckY - hipY + 0.05), v.s(0.08));
  c.fill();
  if (top.accent) {
    c.fillStyle = top.accent;
    c.fillRect(v.x(-0.008), v.y(neckY - 0.03), v.s(0.016), v.s(neckY - hipY - 0.05));
  }

  // Head.
  c.fillStyle = hairColor;
  if (big) {
    c.beginPath();
    c.arc(hx, hy - R * 0.25, R * (hair.shape === "afro" ? 1.45 : 1.2), 0, Math.PI * 2);
    c.fill();
  }
  if (hair.shape === "puffs")
    for (const side of [-1, 1]) {
      c.beginPath();
      c.arc(hx + side * R * 0.95, hy - R * 0.95, R * 0.55, 0, Math.PI * 2);
      c.fill();
    }
  if (hair.shape === "bun") {
    c.beginPath();
    c.arc(hx, hy - R * 1.25, R * 0.42, 0, Math.PI * 2);
    c.fill();
  }
  c.fillStyle = skin;
  c.beginPath();
  c.arc(hx, hy, R, 0, Math.PI * 2);
  c.fill();
  // Hair over the crown (a scarf frames the face instead).
  c.fillStyle = hairColor;
  c.beginPath();
  if (hair.shape === "headscarf") {
    c.arc(hx, hy + R * 0.05, R * 1.16, Math.PI * 0.92, Math.PI * 2.08);
    c.arc(hx, hy + R * 0.15, R * 0.9, Math.PI * 2.05, Math.PI * 0.95, true);
  } else if (hair.shape !== "buzz") {
    c.arc(hx, hy, R * 1.06, Math.PI * 1.02, Math.PI * 1.98);
    c.quadraticCurveTo(hx + R * 0.4, hy - R * 0.6, hx - R * 0.2, hy - R * 0.45);
    c.quadraticCurveTo(hx - R * 0.8, hy - R * 0.35, hx - R * 1.06, hy);
  } else {
    c.arc(hx, hy, R * 1.02, Math.PI * 1.08, Math.PI * 1.92);
  }
  c.fill();

  // Face.
  const eyeY = hy + R * 0.12;
  for (const side of [-1, 1]) {
    c.fillStyle = "#1a1230";
    c.beginPath();
    c.ellipse(hx + side * R * 0.36, eyeY, R * 0.13, R * 0.17, 0, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = "#ffffff";
    c.beginPath();
    c.arc(hx + side * R * 0.36 + R * 0.04, eyeY - R * 0.06, R * 0.05, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = withAlpha("#ff6f8a", 0.35);
    c.beginPath();
    c.ellipse(hx + side * R * 0.56, eyeY + R * 0.26, R * 0.13, R * 0.08, 0, 0, Math.PI * 2);
    c.fill();
  }
  c.strokeStyle = "#5a2330";
  c.lineWidth = Math.max(1, R * 0.07);
  c.lineCap = "round";
  c.beginPath();
  c.arc(hx, eyeY + R * 0.25, R * 0.2, Math.PI * 0.15, Math.PI * 0.85);
  c.stroke();

  const hat = outfit.headwear?.art;
  if (hat) {
    c.fillStyle = hat.colors.main;
    if (hat.shape === "wizard") {
      c.beginPath();
      c.moveTo(hx - R * 1.4, hy - R * 0.7);
      c.lineTo(hx + R * 1.4, hy - R * 0.7);
      c.lineTo(hx + R * 0.2, hy - R * 2.6);
      c.closePath();
      c.fill();
    } else if (hat.shape === "headphones") {
      c.strokeStyle = hat.colors.main;
      c.lineWidth = R * 0.14;
      c.beginPath();
      c.arc(hx, hy, R * 1.12, Math.PI * 1.05, Math.PI * 1.95);
      c.stroke();
      c.fillStyle = hat.colors.second ?? hat.colors.main;
      for (const side of [-1, 1]) {
        roundRect(c, hx + side * R * 1.05 - R * 0.17, hy - R * 0.3, R * 0.34, R * 0.6, R * 0.15);
        c.fill();
      }
    } else if (hat.shape === "tiara" || hat.shape === "flower-crown") {
      c.fillStyle = hat.colors.accent ?? hat.colors.main;
      for (let i = -2; i <= 2; i++) {
        c.beginPath();
        c.arc(hx + i * R * 0.3, hy - R * 0.9 + Math.abs(i) * R * 0.08, R * (i === 0 ? 0.16 : 0.11), 0, Math.PI * 2);
        c.fill();
      }
    } else {
      c.beginPath();
      c.arc(hx, hy - R * 0.2, R * 1.12, Math.PI, Math.PI * 2);
      c.fill();
      if (hat.shape === "cap") {
        c.fillStyle = hat.colors.second ?? hat.colors.main;
        c.fillRect(hx - R * 0.2, hy - R * 0.28, R * 1.3, R * 0.16);
      }
    }
  }
  const acc = outfit.accessory?.art;
  if (acc && acc.shape.startsWith("glasses")) {
    c.strokeStyle = acc.colors.main;
    c.lineWidth = Math.max(1, R * 0.06);
    for (const side of [-1, 1]) {
      c.beginPath();
      c.arc(hx + side * R * 0.36, eyeY, R * 0.24, 0, Math.PI * 2);
      c.stroke();
    }
  }
}

/** A simple emblem for one item: its shape family as a soft gem. */
function emblem(c: C, item: RewardItem, skin: RewardItem, width: number, height: number) {
  const { main, second = main, accent } = item.art.colors;
  const g = c.createLinearGradient(0, 0, 0, height);
  g.addColorStop(0, "#3a2a66");
  g.addColorStop(1, "#16123a");
  c.fillStyle = g;
  c.fillRect(0, 0, width, height);
  const cx = width / 2;
  const cy = height / 2;
  const r = Math.min(width, height) * 0.3;
  if (accent && item.art.glow > 0) {
    const halo = c.createRadialGradient(cx, cy, 0, cx, cy, r * 1.8);
    halo.addColorStop(0, withAlpha(accent, 0.5));
    halo.addColorStop(1, withAlpha(accent, 0));
    c.fillStyle = halo;
    c.fillRect(0, 0, width, height);
  }
  c.fillStyle = item.slot === "face" || item.slot === "hair" || item.slot === "build" ? skin.art.colors.main : main;
  c.beginPath();
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
    c[i ? "lineTo" : "moveTo"](cx + Math.cos(a) * r, cy + Math.sin(a) * r);
  }
  c.closePath();
  c.fill();
  c.fillStyle = withAlpha(second, 0.85);
  c.beginPath();
  c.moveTo(cx - r * 0.92, cy - r * 0.38);
  c.lineTo(cx + r * 0.92, cy - r * 0.38);
  c.lineTo(cx, cy - r);
  c.closePath();
  c.fill();
}

export const lanternFlat: FlatLook = {
  id: "lantern",
  drawAvatar(c, outfit, { width, height, kind, t }) {
    c.save();
    sky(c, outfit, width, height);
    const hScale = outfit.build.art.height ?? 1;
    const top = 0.16 + 0.54 * hScale + 0.5 * hScale + 0.2 + HEAD_R * 1.3;
    drawChild(c, outfit, view(kind, width, height, top), t);
    c.restore();
  },
  drawItem(c, item, skin, { width, height }) {
    c.save();
    emblem(c, item, skin, width, height);
    c.restore();
  },
};
