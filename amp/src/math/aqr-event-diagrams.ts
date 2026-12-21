import type { QuantitativeTask } from "./aqr-kit";
import { act, lessonStep as step, tree, venn, scene } from "./scene/author";
import { drawing, line, mark } from "./discrete-visual";
import type { Element } from "./scene/spec";

function routeTree(
  n: number,
  a: number,
  b: number,
  reverse: boolean,
  solved: boolean,
) {
  const outcomes = (chance: number) => [
    { label: "Late", p: String(chance / 100) },
    { label: "On time", p: String((100 - chance) / 100) },
  ];
  return tree([
    { label: "Hill", p: String(n / 100), children: outcomes(a) },
    { label: "Lake", p: String((100 - n) / 100), children: outcomes(b) },
  ])
    .id("route")
    .scene({
      title: "Route, then arrival status",
      ...(solved
        ? {
            steps: [
              step(
                "The first split assigns trips to Hill and Lake.",
                act.highlight("route.p1.0"),
                act.highlight("route.p1.1"),
              ),
              step(
                "Follow the upper path. Multiply the chance of Hill by the chance of delay on Hill.",
                act.highlight("route.p1.0"),
                act.highlight("route.p2.0.0"),
              ),
              step(
                reverse
                  ? "Keep both late branches. Compare the Hill path with their combined probability."
                  : "Only the Hill and late path satisfies both conditions.",
                act.highlight("route.b2.0.0"),
                ...(reverse ? [act.highlight("route.b2.1.0")] : []),
              ),
            ],
          }
        : {}),
    });
}

function clubSets(
  drama: number,
  both: number,
  music: number,
  none: number,
  conditional: "Drama" | "Music" | null,
  solved: boolean,
) {
  return venn("Drama", "Music", {
    universe: `${drama + both + music + none} students`,
  })
    .id("clubs")
    .regions({ a: drama, ab: both, b: music, none })
    .scene({
      title: "Students by club membership",
      ...(solved
        ? {
            steps: [
              step(
                "The shared lens contains everyone who belongs to both clubs.",
                act.fill("clubs.region.ab", "warm-fill"),
                act.highlight("clubs.count.ab"),
              ),
              step(
                conditional
                  ? `The denominator contains both regions inside the ${conditional} circle.`
                  : "Use the whole rectangle as the denominator, including the students outside both circles.",
                act.highlight(
                  conditional === "Music" ? "clubs.count.b" : "clubs.count.a",
                ),
                act.highlight("clubs.count.ab"),
                ...(conditional
                  ? []
                  : [
                      act.highlight("clubs.count.b"),
                      act.highlight("clubs.count.none"),
                    ]),
              ),
            ],
          }
        : {}),
    });
}

function field(
  width: number,
  height: number,
  left: number,
  top: number,
  patchWidth: number,
  conditional: boolean,
  solved: boolean,
) {
  const x = width * 6,
    y = height * 6,
    l = left * 6,
    h = top * 6,
    patch = patchWidth * 6,
    shared = Math.min(l, patch);
  const parts: Element[] = [
    {
      type: "rect",
      at: [0, 0],
      size: [x, y],
      fill: "paper",
      stroke: "axis",
      width: 2,
    },
    {
      type: "rect",
      id: "west",
      at: [0, 0],
      size: [l, y],
      fill: "accent-fill",
      stroke: "accent",
      width: 2,
    },
    {
      type: "rect",
      id: "north",
      at: [0, y - h],
      size: [patch, h],
      fill: "warm-fill",
      stroke: "warm",
      width: 2,
      opacity: 0.66,
    },
    {
      type: "rect",
      id: "both",
      at: [0, y - h],
      size: [shared, h],
      fill: "gold-fill",
      stroke: "ink",
      width: 2,
    },
    line([l, 0], [l, y], "split"),
    mark([x / 2, -82], width + " m"),
    line([0, -56], [x, -56], "width"),
    line([0, -62], [0, -50], "widthLeft"),
    line([x, -62], [x, -50], "widthRight"),
    mark([l / 2, -24], left + " m"),
    mark([-37, y / 2], height + " m"),
    mark([patch / 2, y + 28], patchWidth + " m"),
    line([patch, y - h], [x, y - h], "patchDepth", "axis", 1, true),
    mark([x + 37, y - h / 2], top + " m"),
  ];
  const note = `The field measures ${width} m across and ${height} m high. The west strip is ${left} m wide, the northwest patch ${patch / 6} m wide and ${top} m deep.`;
  if (!solved)
    return scene(...parts).build({
      title: "West strip and northwest patch",
      width: 360,
      maxHeight: 292,
      note,
    });
  return drawing(
    "West strip and northwest patch",
    parts,
    [
      step(
        `The west strip runs the entire height. The overlap uses the narrower width of ${shared / 6} m.`,
        act.highlight("west"),
        act.highlight("north"),
      ),
      step(
        conditional
          ? "Compare the overlap at the upper left with the west strip alone."
          : "Compare the overlap at the upper left with the entire field.",
        act.highlight("both"),
        ...(conditional ? [act.highlight("west")] : []),
      ),
    ],
    note,
  );
}

export const eventDiagrams: QuantitativeTask[] = [
  {
    id: "aq-tree",
    skill: "aq-event-diagrams",
    level: 1,
    diagram: true,
    title: "Which route did a late bus take?",
    goal: "Calculate a path probability and reverse a condition by combining matching paths.",
    transfer:
      "Explain why the delay rate for one route can differ from that route’s share of all delays.",
    opening:
      "In a probability tree, a later branch gives a chance within the group reached so far. Multiply along a path to measure its share of all trips. Paths that cannot happen together can be added.",
    headline: "Start at the leaves to reverse the question",
    bridge:
      "Of 100 trips, 60 take Hill and 40 take Lake. If 10% of Hill trips and 30% of Lake trips arrive late, there are 6 and 12 late trips respectively. Hill accounts for $6/(6+12)=1/3$ of late trips, even though delay affects only 10% of Hill trips.",
    method: [
      "Multiply each route share by its own delay rate to find the two complete path probabilities.",
      "For the chance of both Hill and late, use just that path. To find the share of Hill among late trips, divide that path probability by the sum of both late paths.",
      "Convert the requested probability to a percent. Check which group represents 100%.",
    ],
    watch:
      "The delay rate on Hill restricts the group to Hill trips. The share of Hill among delays restricts the group to late trips.",
    limit:
      "Only add disjoint paths. If the reported groups overlap, first separate them into distinct cases.",
    rule: "For Hill $H$ and late $L$, $P(H\\cap L)=P(H)P(L\\mid H)$. Reversing the condition gives $P(H\\mid L)=P(H\\cap L)/P(L)$ when $P(L)>0$.",
    coach:
      "Cover the on-time leaves. Ask which paths can still account for a late bus.",
    targets: ["reverse", "joint"],
    make(r, joint) {
      const m = r(2, 8),
        q = ((m - 2 + r(1, 6)) % 7) + 2,
        n = 10 * m,
        a = (10 - m) * q,
        b = m * (10 - q),
        hill = (n * a) / 100,
        lake = ((100 - n) * b) / 100,
        total = m * (10 - m);
      return {
        prompt: `A bus takes Hill on ${n}% of trips and Lake on the rest. On Hill, ${a}% arrive late. On Lake, ${b}% arrive late. ${joint ? "What percent of all trips both take Hill and arrive late?" : "Among the late trips, what percent took Hill?"}`,
        label: joint ? "Percent of all trips" : "Percent of late trips",
        answer: joint ? hill : q * 10,
        hint: `What is ${a}% of the ${n}% of trips on Hill? ${joint ? "Measure that path as a share of all trips." : "Compare that path with all the late trips."}`,
        explanation: [
          `The Hill and late path has probability $${n / 100}\\times${a / 100}=${(n * a) / 10000}$. This is ${hill}% of all trips.`,
          `Lake carries $100-${n}=${100 - n}$ percent of trips. Its late path accounts for $${100 - n}\\times${b}/100=${lake}$ percent of all trips.`,
          `Together those paths account for $${hill}+${lake}=${total}$ percent of all trips.`,
          joint
            ? `Only ${hill}% of all trips meet both requirements. The Lake path contributes no Hill trips.`
            : `Among late trips, the Hill share is $${hill}\\div${total}\\times100=${q * 10}$ percent.`,
        ],
        diagram: routeTree(n, a, b, !joint, false),
        walkthrough: routeTree(n, a, b, !joint, true),
      };
    },
  },
  {
    id: "aq-overlap",
    skill: "aq-event-diagrams",
    level: -1,
    diagram: true,
    title: "Which group fills the denominator?",
    goal: "Read a joint count from a Venn diagram and choose the correct reference group.",
    transfer:
      "Explain how changing the group alters the percent even when the overlap stays fixed.",
    opening:
      "Each circle in a Venn diagram represents a group. The part the circles share is their intersection. The rectangle includes everyone, even those outside both circles.",
    headline: "Six names in the overlap",
    bridge:
      "In a class of 30 students, 12 join drama and 6 of those join music too. The two-club share of the class is $6/30=0.2$. Within drama the share is $6/12=0.5$. The numerator stays at 6.",
    method: [
      "Identify the count inside both circles. The separate side regions exclude those students.",
      "For a share of one club, add its exclusive and shared counts. For a share of everyone, add all four regions.",
      "Divide the shared count by that denominator and multiply by 100.",
    ],
    watch:
      "The number printed in the drama-only region excludes students in both clubs. Add the overlap exactly once.",
    limit:
      "The sizes of the circles here are schematic. Read the printed counts to find group sizes.",
    rule: "For groups $D$ and $M$, $P(D\\cap M)$ uses the whole population. For $P(M\\mid D)$ the denominator is the size of $D$. Both use the number in the intersection.",
    coach:
      "Ask what changes if ten students who join neither club enter the school.",
    targets: ["conditional", "joint"],
    make(r, joint) {
      const k = r(2, 8),
        n = 100 * k,
        drama = r(3, 7) * 10 * k,
        p = r(2, 8) * 10,
        both = (drama * p) / 100,
        a = drama - both,
        music = r(8, 19) * k,
        none = n - drama - music,
        swap = r(0, 1) === 1,
        club = swap ? "music" : "drama",
        other = swap ? "drama" : "music",
        dOnly = swap ? music : a,
        mOnly = swap ? a : music,
        condition = joint ? null : swap ? "Music" : "Drama";
      return {
        prompt: `A survey finds ${dOnly} students in drama only, ${both} in both clubs, ${mOnly} in music only and ${none} in neither. ${joint ? "What percent of all students surveyed joined both clubs?" : `What percent of the ${club} members also joined ${other}?`}`,
        answer: joint ? (100 * both) / n : p,
        label: joint ? "Percent of students" : `Percent of ${club} members`,
        hint: `The ${both} students in both clubs belong to ${club} along with ${a} in ${club} only. Which group does the question use as its whole?`,
        explanation: [
          `Both circles contain the same ${both} students in the overlap.`,
          joint
            ? `All four regions count. Together they give $${a}+${both}+${music}+${none}=${n}$ students.`
            : `The ${club} circle holds $${a}+${both}=${drama}$ members. Exclude those in ${other} alone and those in neither club.`,
          `The required share is $${both}\\div${joint ? n : drama}\\times100=${joint ? (100 * both) / n : p}$ percent.`,
        ],
        diagram: clubSets(dOnly, both, mOnly, none, condition, false),
        walkthrough: clubSets(dOnly, both, mOnly, none, condition, true),
      };
    },
  },
  {
    id: "aq-region",
    skill: "aq-event-diagrams",
    level: 0,
    diagram: true,
    title: "When probability is a share of area",
    goal: "Use the overlap of two rectangles to compute a probability with and without a condition.",
    transfer: "Identify when geometry alone cannot justify a probability.",
    opening:
      "A point chosen uniformly from a field has the same chance of landing in any two regions with equal area. Its chance of landing in a target region equals the target’s share of the available area.",
    headline: "Restricting where the point can fall",
    bridge:
      "A 10 m by 10 m square has a west strip 4 m wide and a patch 8 m wide and 5 m deep in the northwest corner. Their overlap covers $4\\times5=20$ square meters. That is 20% of the whole field but half of the 40 square meters in the west strip. The patch alone covers 40% of the field.",
    method: [
      "Both rectangles reach the west edge. Multiply the smaller width by the depth of the patch to get the shared area.",
      "Use the full field as the denominator for a joint event. If the point is known to be in the west strip, use only that strip’s area.",
      "Divide the overlap area by the available area and express the result as a percent.",
    ],
    watch:
      "Check the patch width. If it stops inside the west strip, only its own width counts toward the overlap.",
    limit:
      "If a person aims at a target, equal areas need not have equal chances. The uniform selection assumption matters.",
    rule: "For uniform selection from a rectangle, conditioning on the west strip changes the denominator from the whole area to the west area. The intersection stays the same.",
    coach:
      "Ask what happens to each probability as the west strip widens past the right edge of the patch.",
    targets: ["conditional", "joint"],
    make(r, joint) {
      const w = 10 * r(3, 5),
        h = 10 * r(3, 5),
        u = r(2, 7),
        v = r(2, 7),
        left = (w * u) / 10,
        top = (h * v) / 10,
        patchWidth = r(0, 1) === 0 ? left / 2 : (left + w) / 2,
        shared = Math.min(left, patchWidth),
        overlap = shared * top,
        base = joint ? w * h : left * h,
        answer = (100 * overlap) / base;
      return {
        prompt: `Choose a point uniformly in a field ${w} m wide and ${h} m high. The west strip is ${left} m wide. A patch at the northwest corner is ${patchWidth} m wide and ${top} m deep. ${joint ? "What is the percent chance that the point lies in both the strip and the patch?" : "Given that the point lies in the west strip, what is the percent chance it also lies in the patch?"}`,
        answer,
        label: "Percent chance",
        hint: `Compare the widths ${left} m and ${patchWidth} m. Which one limits the shared area?`,
        explanation: [
          `The smaller width is ${shared} m. The overlap covers $${shared}\\times${top}=${overlap}$ square meters.`,
          joint
            ? `The full field covers $${w}\\times${h}=${base}$ square meters.`
            : `Within the west strip the available area is $${left}\\times${h}=${base}$ square meters.`,
          `The probability as a percent is $${overlap}\\div${base}\\times100=${answer}$.`,
        ],
        diagram: field(w, h, left, top, patchWidth, !joint, false),
        walkthrough: field(w, h, left, top, patchWidth, !joint, true),
      };
    },
  },
];
