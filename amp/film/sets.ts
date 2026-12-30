/**
 * Two or three sets as circles in a box that holds everyone. Either every
 * member is named and sits in its region, and is sent from one to another; or
 * only the sizes are given, and circles drawn to scale slide together while
 * the number in each region follows and the total never changes.
 *
 * A region is a number, one bit for each set it lies in: with sets A and B, 1
 * is A only, 2 is B only, 3 is both and 0 is neither. Everything here is pure:
 * lengths are pixels, y down, from the part's top-left corner; the outlines
 * are the app's own Venn regions (`vennRegion`), worked out for circles that
 * may be any size, anywhere.
 */
export type P = [number, number];
export type Circle = { x: number; y: number; r: number };
export type Rect = { x: number; y: number; w: number; h: number };
export type SetsSpec = {
  id: string;
  sets: string[];
  /** Named members, or the whole numbers from one to another. */
  members?: string[] | { from: number; to: number };
  /** Who is in each set at the start: { "A": ["8", "9"], "neither": ["7"] }. Anyone left out waits in the pool. */
  holds?: Record<string, string[]>;
  /** How many are in each set, when nobody is named. */
  sizes?: Record<string, number>;
  total?: number;
  both?: number;
  /** How the two circles stand at the start. */
  shape?: Shape;
};
export type Shape = "overlap" | "apart" | "inside";
/** One arrangement of the circles; `inner` is the set that lies inside the other. */
export type Pose = { shape: Shape; inner?: number };
export const POOL = -1;
export const MEMBER_STEP = 0.35;

const clamp = (u: number) => (u < 0 ? 0 : u > 1 ? 1 : u);
const ease = (u: number) => {
  u = clamp(u);
  return u * u * u * (u * (u * 6 - 15) + 10);
};

// ------------------------------------------------------------------ regions
/** The region a point lies in. */
export const regionAt = (circles: Circle[], [x, y]: P) => circles.reduce((m, c, i) => m | (Math.hypot(x - c.x, y - c.y) < c.r ? 1 << i : 0), 0);
/** The angles at which circle a meets circle b, or none. */
function meets(a: Circle, b: Circle): number[] {
  const d = Math.hypot(b.x - a.x, b.y - a.y);
  if (d >= a.r + b.r || d <= Math.abs(a.r - b.r) || d < 1e-9) return [];
  const mid = Math.atan2(b.y - a.y, b.x - a.x), half = Math.acos(clamp(((a.r * a.r + d * d - b.r * b.r) / (2 * a.r * d) + 1) / 2) * 2 - 1);
  return [mid - half, mid + half];
}
/**
 * A region's outline, as closed loops to fill even-odd: the arcs that border
 * it, joined end to end. Outside every circle, the box is one more loop.
 */
export function regionLoops(circles: Circle[], region: number, box: Rect): P[][] {
  const TAU = 2 * Math.PI, pieces: P[][] = [], loops: P[][] = [];
  circles.forEach((c, i) => {
    const cuts = circles.flatMap((o, j) => (j === i ? [] : meets(c, o))).map((a) => ((a % TAU) + TAU) % TAU).sort((a, b) => a - b);
    const spans = cuts.length ? cuts.map((a, k) => [a, k + 1 < cuts.length ? cuts[k + 1]! : cuts[0]! + TAU]) : [[0, TAU]];
    for (const [a, b] of spans as [number, number][]) {
      if (b - a < 1e-9) continue;
      const at = (t: number): P => [c.x + c.r * Math.cos(t), c.y + c.r * Math.sin(t)];
      const m = at((a + b) / 2), others = circles.reduce((s, o, j) => s | (j !== i && Math.hypot(m[0] - o.x, m[1] - o.y) < o.r ? 1 << j : 0), 0);
      const inner = (others | (1 << i)) === region;
      if (!inner && others !== region) continue;
      const n = Math.max(6, Math.ceil(((b - a) / TAU) * 96)), pts = Array.from({ length: n + 1 }, (_, k) => at(a + ((b - a) * k) / n));
      if (!inner) pts.reverse();
      (cuts.length ? pieces : loops).push(pts);
    }
  });
  while (pieces.length) {
    const loop = pieces.shift()!;
    for (;;) {
      const end = loop[loop.length - 1]!, far = (p: P[]) => Math.hypot(p[0]![0] - end[0], p[0]![1] - end[1]);
      if (!pieces.length || far(loop) < 1e-3) break;
      const next = pieces.reduce((best, p, k) => (far(p) < far(pieces[best]!) ? k : best), 0);
      if (far(pieces[next]!) > 0.5) break;
      loop.push(...pieces.splice(next, 1)[0]!.slice(1));
    }
    loops.push(loop);
  }
  if (region === 0) loops.push([[box.x, box.y], [box.x + box.w, box.y], [box.x + box.w, box.y + box.h], [box.x, box.y + box.h]]);
  return loops;
}
/** The area two circles share. */
export function lensArea(a: number, b: number, d: number): number {
  if (d >= a + b) return 0;
  if (d <= Math.abs(a - b)) return Math.PI * Math.min(a, b) ** 2;
  const x = (d * d + a * a - b * b) / (2 * d), y = d - x;
  return a * a * Math.acos(x / a) - x * Math.sqrt(Math.max(0, a * a - x * x)) + b * b * Math.acos(y / b) - y * Math.sqrt(Math.max(0, b * b - y * y));
}
/** How far apart two circles stand to share this area. */
export function lensGap(a: number, b: number, area: number): number {
  let lo = Math.abs(a - b), hi = a + b;
  for (let i = 0; i < 60; i++) {
    const m = (lo + hi) / 2;
    if (lensArea(a, b, m) > area) lo = m; else hi = m;
  }
  return (lo + hi) / 2;
}

// ------------------------------------------------------------------ the plan
type Step = { t0: number; dur: number };
export class SetsModel {
  readonly id: string;
  readonly sets: string[];
  readonly members: string[];
  readonly counted: boolean;
  readonly total: number;
  readonly sizes: number[];
  readonly poses: (Step & { pose: Pose })[] = [];
  /** The number in both, each time it changes. The first is the start. */
  readonly shared: (Step & { both: number })[] = [];
  readonly sends: (Step & { member: string; region: number; slot: number })[] = [];
  /** Where each member starts: its region and its place in it. */
  readonly first = new Map<string, { region: number; slot: number }>();
  /** The most places each region ever uses. */
  readonly room = new Map<number, number>();
  private now = new Map<string, { region: number; slot: number }>();

  constructor(readonly spec: SetsSpec) {
    this.id = spec.id;
    this.sets = spec.sets;
    const m = spec.members;
    if (m && !Array.isArray(m) && (m.to < m.from || m.to - m.from > 29)) this.fail(`"members" counts from ${m.from} up to ${m.to}: give at most 30 whole numbers.`);
    this.members = !m ? [] : Array.isArray(m) ? m : Array.from({ length: m.to - m.from + 1 }, (_, i) => String(m.from + i));
    if (new Set([...this.sets, ...this.members]).size !== this.sets.length + this.members.length) this.fail("a name is used twice. Every set and every member has its own.");
    const taken = [...this.sets, ...this.members].find((n) => ["both", "all", "union", "neither", "none", "only", "not", "pool", "counts", "box"].includes(n));
    if (taken) this.fail(`"${taken}" is the name of a region here. Rename that set or member.`);
    this.counted = !!spec.sizes;
    this.sizes = this.sets.map((s) => spec.sizes?.[s] ?? 0);
    this.total = this.counted ? spec.total ?? 0 : this.members.length;
    if (this.counted) {
      if (this.members.length || spec.holds) this.fail(`give "members" (named) or "sizes" (only how many), not both.`);
      if (this.sets.length !== 2) this.fail(`"sizes" draws two circles to scale. For three sets, name the members.`);
      if (this.sets.some((s) => !(spec.sizes![s]! > 0)) || spec.total === undefined) this.fail(`"sizes" needs how many are in ${this.sets.join(" and in ")}, and "total" how many there are in all.`);
      if (spec.shape) this.fail(`with "sizes" the circles stand where "both" puts them. Leave out "shape".`);
      const [lo, hi] = this.bounds();
      if (hi < lo) this.fail(`a set has more than the total of ${this.total}.`);
      this.shared.push({ t0: -Infinity, dur: 0, both: this.legal(spec.both ?? lo) });
    } else if (!this.members.length) this.fail(`give "members" (["8", "9"], or {"from": 7, "to": 15}), or "sizes" and "total".`);
    else if (spec.total !== undefined || spec.both !== undefined) this.fail(`"total" and "both" belong with "sizes". Named members are counted by the kit.`);
    if (spec.shape && spec.shape !== "overlap" && this.sets.length === 3) this.fail("three circles always overlap; only two can stand apart or one inside the other.");
    this.poses.push({ t0: -Infinity, dur: 0, pose: { shape: spec.shape ?? "overlap", ...(spec.shape === "inside" && { inner: 0 }) } });
    const at = new Map<string, number>();
    for (const [where, who] of Object.entries(spec.holds ?? {})) {
      const bit = this.sets.indexOf(where);
      if (bit < 0 && where !== "neither") this.fail(`"holds" lists who is in ${this.sets.join(", ")} or neither, not "${where}".`);
      for (const n of who) {
        if (!this.members.includes(n)) this.fail(`"holds" puts "${n}" in ${where}, but it is not one of the members.`);
        if (bit < 0 && at.get(n)) this.fail(`"holds" puts "${n}" in a set and in neither.`);
        at.set(n, (at.get(n) ?? 0) | (bit < 0 ? 0 : 1 << bit));
      }
    }
    for (const n of this.members) {
      const region = at.get(n) ?? POOL;
      const seat = { region, slot: this.free(region) };
      this.now.set(n, seat);
      this.first.set(n, seat);
      this.stands(region, n);
    }
  }
  private fail(why: string): never { throw new Error(`sets ${this.id}: ${why}`); }
  private free(region: number) {
    const used = new Set([...this.now.values()].filter((s) => s.region === region).map((s) => s.slot));
    let slot = 0;
    while (used.has(slot)) slot++;
    this.room.set(region, Math.max(this.room.get(region) ?? 0, slot + 1));
    return slot;
  }
  /** Regions the circles do not have: apart, there is no "both"; with A inside B, no "A only". */
  private missing(pose: Pose): number | undefined {
    return pose.shape === "apart" ? 3 : pose.shape === "inside" ? 1 << pose.inner! : undefined;
  }
  private stands(region: number, member: string) {
    const pose = this.poses[this.poses.length - 1]!.pose;
    if (region === this.missing(pose)) this.fail(`"${member}" belongs in ${this.regionName(region)}, and there is no such region while ${pose.shape === "apart" ? "the circles are apart" : `${this.sets[pose.inner!]} is inside ${this.sets[1 - pose.inner!]}`}. Move the circles to "overlap" first.`);
  }
  /** The fewest and the most that two sets of these sizes can share. */
  bounds(): [number, number] { return [Math.max(0, this.sizes[0]! + this.sizes[1]! - this.total), Math.min(...this.sizes)]; }
  private legal(both: number) {
    const [lo, hi] = this.bounds();
    if (both < lo || both > hi) this.fail(`${both} in both cannot be: with ${this.sizes[0]} in ${this.sets[0]}, ${this.sizes[1]} in ${this.sets[1]} and ${this.total} in all, it is at least ${lo} and at most ${hi}.`);
    return both;
  }
  local(target: string) { return target === this.id ? "" : target.slice(this.id.length + 1); }
  /** Every region, in the order they are read. */
  regions(): number[] { return this.sets.length === 2 ? [1, 3, 2, 0] : [1, 2, 4, 3, 5, 6, 7, 0]; }
  regionName(region: number): string {
    const all = 2 ** this.sets.length - 1;
    if (region === 0) return this.sets.length === 2 ? "neither" : "none";
    if (region === all) return this.sets.length === 2 ? "both" : "all";
    return `only.${this.sets.filter((_, i) => region & (1 << i)).join(".")}`;
  }
  /** The regions a name covers, or none when it is not a region's name. */
  regionsOf(name: string): number[] {
    const every = this.regions(), bit = this.sets.indexOf(name);
    if (bit >= 0) return every.filter((r) => r & (1 << bit));
    if (name === "union") return every.filter((r) => r > 0);
    if (name === "both" || name === "all") return [2 ** this.sets.length - 1];
    if (name === "neither" || name === "none") return [0];
    const m = name.match(/^(only|not)\.(.+)$/);
    if (!m) return [];
    const bits = m[2]!.split(".").map((s) => this.sets.indexOf(s));
    if (bits.includes(-1)) return [];
    const mask = bits.reduce((s, b) => s | (1 << b), 0);
    return m[1] === "only" ? [mask] : every.filter((r) => !(r & mask));
  }
  /** What a target names: a member, regions, or the part or its counts. An error lists what there is. */
  check(target: string, what: string): string {
    const n = this.local(target);
    if (n === "" || n === "counts" || this.members.includes(n) || this.regionsOf(n).length) return n;
    return this.fail(`${what} "${target}": there is no such member or region. Regions are ${this.sets.join(", ")}, union, ${this.regions().map((r) => this.regionName(r)).join(", ")} and not.${this.sets[0]}${this.members.length ? `; members are ${this.members.join(", ")}` : ""}.`);
  }
  send(targets: string[], to: string, t0: number, dur: number): number {
    if (!to.startsWith(`${this.id}.`)) this.fail(`send to "${to}": members stay in their own picture. Send them to ${this.id}.${this.sets[0]}, ${this.id}.both, ...`);
    const where = this.local(to), bit = this.sets.indexOf(where), exact = where === "pool" ? [POOL] : this.regionsOf(where);
    if (bit < 0 && exact.length !== 1) this.fail(`send to "${to}": name one region. ${this.id}.${this.sets[0]} puts a member in that set as well as any it is in; ${this.regions().map((r) => `${this.id}.${this.regionName(r)}`).join(", ")} and ${this.id}.pool are exact.`);
    targets.forEach((target, i) => {
      const member = this.local(target), was = this.now.get(member);
      if (!was) this.fail(`send "${target}": there is no such member. Members are ${this.members.join(", ")}.`);
      const region = bit >= 0 ? Math.max(0, was.region) | (1 << bit) : exact[0]!;
      if (region === was.region) return;
      this.stands(region, member);
      this.now.delete(member);
      const seat = { region, slot: this.free(region) };
      this.now.set(member, seat);
      this.sends.push({ member, ...seat, t0: t0 + i * MEMBER_STEP, dur });
    });
    return dur + (targets.length - 1) * MEMBER_STEP;
  }
  move(target: string, a: { to?: string; both?: number }, t0: number, dur: number) {
    const set = this.sets.indexOf(this.local(target));
    if (this.counted) {
      if (a.both === undefined || a.to !== undefined) this.fail(`move "${target}": circles drawn to scale move to a number in both: { "do": "move", "target": "${this.id}", "both": ${this.bounds()[1]} }.`);
      this.shared.push({ t0, dur, both: this.legal(a.both) });
      return;
    }
    if (a.both !== undefined) this.fail(`move "${target}": "both" belongs with "sizes". Here, send members to ${this.id}.both.`);
    if (this.sets.length === 3) this.fail(`move "${target}": three circles stay where they are.`);
    const shape = a.to as Shape;
    if (!["overlap", "apart", "inside"].includes(shape)) this.fail(`move "${target}": circles move "to" "overlap", "apart" or "inside".`);
    if (shape === "inside" && set < 0) this.fail(`move "${target}": say which circle goes inside: "${this.id}.${this.sets[0]}" or "${this.id}.${this.sets[1]}".`);
    this.poses.push({ t0, dur, pose: { shape, ...(shape === "inside" && { inner: set }) } });
    for (const [n, s] of this.now) this.stands(s.region, n);
  }
  /** How many are in both at t, on the way from one number to the next. */
  bothAt(t: number) {
    let v = this.shared[0]!.both;
    for (const s of this.shared.slice(1)) if (t >= s.t0) v += (s.both - v) * ease((t - s.t0) / s.dur);
    return v;
  }
  /** How many are in each region at t. A member counts where it is going once it is halfway. */
  countAt(region: number, t: number): number {
    if (this.counted) {
      const k = Math.round(this.bothAt(t)), [a, b] = this.sizes as [number, number];
      return region === 3 ? k : region === 1 ? a - k : region === 2 ? b - k : this.total - a - b + k;
    }
    return this.members.filter((n) => {
      const last = [...this.sends].reverse().find((s) => s.member === n && t >= s.t0 + s.dur / 2);
      return (last ?? this.first.get(n)!).region === region;
    }).length;
  }
  movingAt(t: number) {
    return [...this.sends, ...this.poses.slice(1), ...this.shared.slice(1)].some((s) => t >= s.t0 - 0.03 && t <= s.t0 + s.dur + 0.03);
  }
}

// ------------------------------------------------------------------ layout
export const SETS_TYPE = { max: 54, min: 34, step: 2 };
/** How far a label keeps from a circle and from the box, in pixels. */
const AIR = 9;
export type SetsMeasure = {
  /** The widest member's box at a type size. */
  member: (type: number) => { w: number; h: number };
  /** The sets' names (and the box's, last), as drawn. */
  names: { w: number; h: number }[];
  tally: number;
};
export type SetsLayout = {
  type: number;
  chip: { w: number; h: number };
  box: Rect;
  /** Where the sets' names stand; the last is the box's own. */
  names: Rect[];
  /** The circles in each pose. With sizes, ask `circlesAt`. */
  poses: Circle[][];
  /** Seats of each region in each pose, and the pool's. */
  seats: Map<string, P[]>;
  pool: P[];
  tally: Rect;
  h: number;
  /** One person's area, to scale, when only sizes are given. */
  unit: number;
  centre: P;
  /** The region that has no room, when even the smallest type does not fit. */
  crowded?: number;
};

/** Two circles side by side about `centre`, their middles `d` apart. */
function pair(r: [number, number], d: number, [x, y]: P): Circle[] {
  const l = Math.min(-r[0], d - r[1]), e = Math.max(r[0], d + r[1]), x0 = x - (l + e) / 2;
  return [{ x: x0, y, r: r[0] }, { x: x0 + d, y, r: r[1] }];
}
const NEST = 0.64;
function radii(m: SetsModel): [number, number] {
  const inner = new Set(m.poses.map((p) => p.pose.inner).filter((i) => i !== undefined));
  // the same circle, whatever it does: one that ever goes inside is the smaller from the start
  return [inner.has(0) && !inner.has(1) ? NEST : 1, inner.has(1) && !inner.has(0) ? NEST : 1];
}
const gapOf = (p: Pose, [a, b]: [number, number]) => (p.shape === "apart" ? a + b + 0.16 : p.shape === "inside" ? Math.abs(a - b) * 0.72 : a + b - 0.92 * Math.min(a, b));

/** A label's box at `c` lies wholly in the region, clear of every circle, the box and the names. */
export function clear(circles: Circle[], region: number, box: Rect, taken: Rect[], [x, y]: P, w: number, h: number): boolean {
  const hw = w / 2, hh = h / 2;
  if (x - hw < box.x + AIR || x + hw > box.x + box.w - AIR || y - hh < box.y + AIR || y + hh > box.y + box.h - AIR) return false;
  if (taken.some((r) => x + hw > r.x - AIR && x - hw < r.x + r.w + AIR && y + hh > r.y - 2 && y - hh < r.y + r.h + 2)) return false;
  return circles.every((c, i) => {
    const dx = Math.abs(x - c.x), dy = Math.abs(y - c.y);
    return region & (1 << i) ? Math.hypot(dx + hw, dy + hh) <= c.r - AIR : Math.hypot(Math.max(0, dx - hw), Math.max(0, dy - hh)) >= c.r + AIR;
  });
}
/** `n` seats in a region, in rows about its middle (outside the circles, from the foot of the box up); fewer when it is too small. */
export function seatsIn(circles: Circle[], region: number, box: Rect, taken: Rect[], n: number, chip: { w: number; h: number }): P[] {
  const gap = 10, pitch = chip.h + gap, inside: number[] = [];
  for (let y = box.y; y < box.y + box.h; y += 8) for (let x = box.x; x < box.x + box.w; x += 8) if (regionAt(circles, [x, y]) === region) inside.push(y);
  const middle = region === 0 ? box.y + box.h : inside.reduce((s, y) => s + y, 0) / (inside.length || 1);
  let best: P[] = [], score = Infinity;
  for (let k = 0; k < 6; k++) {
    const rows: { y: number; runs: [number, number][] }[] = [];
    const head = box.y + chip.h / 2 + AIR, foot = box.y + box.h - chip.h / 2 - AIR, rowsIn = Math.floor((foot - head) / pitch);
    // outside the circles the first row tried stands on the foot of the box
    for (let j = 0, y = region === 0 ? foot - rowsIn * pitch - (k * pitch) / 6 : head + (k * pitch) / 6; j <= rowsIn + 1; j++, y += pitch) {
      if (y < head - 0.01 || y > foot + 0.01) continue;
      const runs: [number, number][] = [];
      for (let x = box.x + chip.w / 2; x <= box.x + box.w - chip.w / 2; x += 3) {
        if (!clear(circles, region, box, taken, [x, y], chip.w, chip.h)) continue;
        const last = runs[runs.length - 1];
        if (last && x - last[1] < 3.5) last[1] = x; else runs.push([x, x]);
      }
      if (runs.length) rows.push({ y, runs });
    }
    rows.sort((a, b) => Math.abs(a.y - middle) - Math.abs(b.y - middle));
    const seats: P[] = [];
    for (const row of rows) {
      let left = n - seats.length;
      if (left <= 0) break;
      for (const [a, b] of row.runs) {
        const fit = Math.min(left, Math.floor((b - a) / (chip.w + gap)) + 1), step = fit > 1 ? Math.min((b - a) / (fit - 1), chip.w + 3 * gap) : 0;
        for (let i = 0; i < fit; i++) seats.push([(a + b) / 2 + (i - (fit - 1) / 2) * step, row.y]);
        left -= fit;
      }
    }
    const off = seats.reduce((s, p) => s + Math.abs(p[1] - middle), 0) + (n - seats.length) * 1e6;
    if (off < score) { score = off; best = seats; }
  }
  return best.sort((a, b) => a[1] - b[1] || a[0] - b[0]);
}

export function layoutSets(m: SetsModel, ask: SetsMeasure, w: number, h: number): SetsLayout {
  let last: SetsLayout | undefined;
  for (let type = SETS_TYPE.max; type >= SETS_TYPE.min; type -= SETS_TYPE.step) {
    const chip = m.counted ? { w: 0, h: 0 } : ask.member(type), gap = 16;
    const loose = m.room.get(POOL) ?? 0, perRow = Math.max(1, Math.floor((w + 10) / (chip.w + 10))), rows = Math.ceil(loose / perRow);
    const poolH = rows ? rows * (chip.h + 10) - 10 + gap : 0, tallyH = ask.tally ? ask.tally + gap : 0;
    const box: Rect = { x: 0, y: 0, w, h: h - poolH - tallyH };
    const top = Math.max(...ask.names.slice(0, 2).map((n) => n.h)) * 0.8 + 14, outside = m.counted || (m.room.get(0) ?? 0) ? chip.h + 2 * AIR + 6 : 14;
    const tall = box.h - top - outside, wide = w - 28;
    let poses: Circle[][] = [], unit = 0;
    const centre: P = [w / 2, top + tall / 2];
    if (m.counted) {
      const r = m.sizes.map((n) => Math.sqrt(n)) as [number, number], least = Math.min(...m.shared.map((s) => s.both));
      const span = Math.max(...m.shared.map((s) => s.both), least) >= 0 ? r[0] + lensGap(r[0], r[1], least * Math.PI) + r[1] : 0;
      unit = Math.min((wide - 12) / Math.max(span, 2 * Math.max(...r)), tall / (2 * Math.max(...r)));
    } else if (m.sets.length === 3) {
      // three equal circles, 1.08 radii between each two: every region has room
      const d = 1.08, r = Math.min(wide / (2 + d), tall / (2 + d * 0.866)), up = centre[1] - (d * 0.866 * r) / 2;
      poses = [[{ x: centre[0] - (d * r) / 2, y: up, r }, { x: centre[0] + (d * r) / 2, y: up, r }, { x: centre[0], y: up + d * 0.866 * r, r }]];
    } else {
      const rel = radii(m), span = Math.max(...m.poses.map(({ pose }) => { const c = pair(rel, gapOf(pose, rel), [0, 0]); return Math.max(...c.map((x) => x.x + x.r)) - Math.min(...c.map((x) => x.x - x.r)); }));
      const r = Math.min(wide / span, tall / (2 * Math.max(...rel)));
      poses = m.poses.map(({ pose }) => pair([rel[0] * r, rel[1] * r], gapOf(pose, rel) * r, centre));
    }
    const names = ask.names.map((n, i): Rect => {
      const right = i === 1, low = i > 1;
      // two names over the box's top corners; a third set beside its circle; the box's own name in the last corner
      const third = low && i === 2 && m.sets.length === 3;
      return { x: third ? 14 : right || low ? w - n.w - 14 : 14, y: low ? box.h - n.h - 8 : 10, w: n.w, h: n.h };
    });
    const seats = new Map<string, P[]>();
    let crowded: number | undefined;
    if (!m.counted) poses.forEach((circles, k) => {
      const pose = m.poses[k]!.pose, none = pose.shape === "apart" ? 3 : pose.shape === "inside" ? 1 << pose.inner! : -9;
      for (const [region, n] of m.room) {
        if (region === POOL || region === none) continue;
        const found = seatsIn(circles, region, box, names, n, chip);
        if (found.length < n) crowded ??= region;
        seats.set(`${k}.${region}`, found);
      }
    });
    const pool = Array.from({ length: loose }, (_, i): P => {
      const row = Math.floor(i / perRow), inRow = Math.min(perRow, loose - row * perRow);
      return [w / 2 + ((i % perRow) - (inRow - 1) / 2) * (chip.w + 10), h - poolH + gap + chip.h / 2 + row * (chip.h + 10)];
    });
    last = { type, chip, box, names, poses, seats, pool, tally: { x: 0, y: box.h + gap, w, h: ask.tally }, h, unit, centre, crowded };
    if (crowded === undefined) return last;
  }
  return last!;
}

/** The circles at t: sliding from one pose to the next, or as far apart as the number in both puts them. */
export function circlesAt(m: SetsModel, l: SetsLayout, t: number): Circle[] {
  if (m.counted) {
    const r = m.sizes.map((n) => Math.sqrt(n) * l.unit) as [number, number], k = m.bothAt(t);
    return pair(r, lensGap(r[0], r[1], k * Math.PI * l.unit ** 2) + 10 * Math.max(0, 1 - k), l.centre);
  }
  let now = l.poses[0]!;
  m.poses.forEach((p, k) => {
    if (!k || t < p.t0) return;
    const u = ease((t - p.t0) / p.dur);
    now = now.map((c, i) => ({ x: c.x + (l.poses[k]![i]!.x - c.x) * u, y: c.y, r: c.r }));
  });
  return now;
}
/** A member's middle at t, whether it is in the air, and when it last set off. */
export function memberAt(m: SetsModel, l: SetsLayout, member: string, t: number): { at: P; flying: boolean; since: number } {
  const seat = (pose: number, s: { region: number; slot: number }): P => (s.region === POOL ? l.pool[s.slot]! : l.seats.get(`${pose}.${s.region}`)?.[s.slot] ?? l.centre);
  let held = m.first.get(member)!, pose = 0, at = seat(0, held), flying = false, since = -Infinity;
  const steps = [...m.sends.filter((s) => s.member === member), ...m.poses.map((p, k) => ({ ...p, k })).slice(1)].sort((a, b) => a.t0 - b.t0);
  for (const s of steps) {
    if (t < s.t0) break;
    if ("k" in s) pose = s.k; else { held = s; since = s.t0; flying = t < s.t0 + s.dur; }
    const to = seat(pose, held), u = ease((t - s.t0) / s.dur);
    at = [at[0] + (to[0] - at[0]) * u, at[1] + (to[1] - at[1]) * u];
  }
  return { at, flying, since };
}
/** Where a region's number is written, and how much room it has there; undefined for a region that is not there. */
export function countSpot(circles: Circle[], region: number, box: Rect): { at: P; w: number } | undefined {
  const [a, b] = circles as [Circle, Circle];
  if (region === 0) return { at: [box.x + box.w - 62, box.y + box.h - 46], w: 110 };
  const [l, r] = region === 3 ? [Math.max(a.x - a.r, b.x - b.r), Math.min(a.x + a.r, b.x + b.r)]
    : region === 1 ? [a.x - a.r, Math.min(a.x + a.r, b.x - b.r)] : [Math.max(b.x - b.r, a.x + a.r), b.x + b.r];
  return r - l > 1 ? { at: [(l + r) / 2, a.y], w: r - l } : undefined;
}
