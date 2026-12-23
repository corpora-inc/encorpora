import type { FacetMapping } from "./coverage";
import type { Lesson } from "./lessons";
import type { ProblemMethod } from "./problem-lessons";
import { chainLesson } from "./chain-lesson-kit";

/**
 * Methods, principles and lessons for a point that goes round a circle or
 * moves up and down on a spring, read as a wave: how the height behaves
 * between two marked points, the coordinates of five marked points, and the
 * four constants of the sine model.
 */

const senses = {
  period: "period",
  cycle: "period",
  rate: "rate-of-change",
  model: "model",
  interval: "interval",
};
const noLink = [
  "turn",
  "turns",
  "point",
  "points",
  "top",
  "bottom",
  "middle",
  "rest",
  "part",
  "line",
];

export const apRotationMethods: Record<string, ProblemMethod> = {
  "wave-arc-behavior": {
    goal: "Between two marked points of a wave, say whether the height is positive or negative, whether it goes up or down, which way the graph bends and what its rate of change is doing.",
    intuition:
      "A point that goes round a circle at a constant rate has a height that rises and falls as a wave. The midline is the level line halfway between the greatest and least heights. Three separate questions can be asked about one part of the wave. Is the height above or below 0? That depends on where 0 is measured from, not on the midline. Is the height going up or down? Read the graph from left to right. Which way does the graph bend? Above the midline a wave bends downward like a hill (concave down), and below the midline it bends upward like a bowl (concave up). The rate of change is the slope of the graph. It increases wherever the graph is concave up and decreases wherever the graph is concave down.",
    senses,
    noLink,
    terms: ["midline", "maximum", "minimum", "rate-of-change"],
    method: [
      "Find the least and greatest heights from the story. If both are above 0, the height is positive everywhere. If 0 is the midline, the height is positive above the midline and negative below it.",
      "Read the graph from the first point to the second: going up means increasing, going down means decreasing.",
      "Decide the bend: a part above the midline is concave down, and a part below the midline is concave up.",
      "Concave up means the rate of change is increasing. Concave down means it is decreasing. Check with the slopes at the two ends: the slope is 0 at a maximum or minimum and largest in size at the midline.",
    ],
    watch:
      "Check the rate of change with signed slopes: a slope that goes from a negative number up to 0 is increasing, even though the height is going down.",
  },
  "wave-five-points": {
    goal: "Find the time and the height of five marked points of a wave, a quarter of a cycle apart, from a story about a turning or vibrating object.",
    intuition:
      "One full turn of a wheel is one full cycle of the wave. The time for one cycle is the period. In one cycle the height goes from its greatest value, through the middle, to its least value, through the middle again, and back to its greatest value. Those five moments are a quarter of a period apart. So two numbers settle the times: the period and the time of the first marked point. Two more settle the heights: the middle height and the distance from it.",
    senses,
    noLink,
    terms: ["period", "midline", "maximum", "minimum", "frequency"],
    method: [
      "Find the period. If the object makes $n$ turns each second, one turn takes $\\frac{1}{n}$ second. If the same event happens at two times in a row, subtract them.",
      "Divide the period by 4. That is the time from each marked point to the next.",
      "Find the time of the first point. A highest point and a lowest point are half a period apart. Subtract whole periods if that gives an earlier time that is not before $t=0$.",
      "Find the heights: the middle height plus the distance for a maximum, the middle height for a midline point, and the middle height minus the distance for a minimum.",
      "Add a quarter of the period for each next point and pair every time with its height.",
    ],
    watch:
      "Check that the first and last points are exactly one period apart and have the same height.",
  },
  "wave-constants": {
    goal: "Write the height of a turning or vibrating object as $h(t)=a\\sin(b(t+c))+d$ by finding the four constants from the story.",
    intuition:
      "Each constant has one job. $d$ is the middle height. The size of $a$ is the distance from the middle to the top. $b$ sets how fast the wave repeats: one cycle takes $\\frac{2\\pi}{b}$ seconds, so $b$ is $2\\pi$ divided by the period. $c$ slides the wave left or right. A plain sine starts at the middle and goes up. So when $a$ is positive, $t=-c$ is a time when the object passes its middle height going up. When $a$ is negative the wave is turned over, and $t=-c$ is a time when the object passes its middle height going down.",
    senses,
    noLink,
    terms: ["amplitude", "midline", "period", "phase-shift", "sine"],
    method: [
      "Read $d$ and the size of $a$ from the story: the middle height and the distance from it. Give $a$ the sign the problem asks for.",
      "Find the period, then $b=\\frac{2\\pi}{\\text{period}}$.",
      "Find a time when the object passes its middle height going up (for $a>0$) or going down (for $a<0$). That time is $-c$.",
      "The same thing happens again every period. Choose the latest such time that is not after $t=0$, so that $c$ is the least value with $c\\ge 0$.",
      "Check by putting the time from the story into the formula.",
    ],
    watch:
      "Check the formula at the time the story names: the sine there must be 1 at a highest point, $-1$ at a lowest point and 0 at the middle when $a$ is positive.",
  },
};

export const apRotationPrinciples: Record<string, string> = {
  "wave-arc-behavior":
    "For $h(t)=a\\sin(b(t+c))+d$ with $b>0$, the graph is concave down exactly where $h(t)>d$ and concave up exactly where $h(t)<d$, because the second rate of change is $-b^2(h(t)-d)$. On an interval where the graph is concave up the rate of change of $h$ increases, and where it is concave down the rate of change decreases. The sign of $h$ depends on $d$ and $a$: if $d>|a|$ then $h>0$ at every time, and if $d<-|a|$ then $h<0$ at every time.",
  "wave-five-points":
    "A sinusoid with period $T$, midline $d$ and amplitude $A$ has a maximum $d+A$ at some time $t_0$ and at $t_0+kT$ for every whole number $k$. It crosses the midline at $t_0+\\frac{T}{4}$ and $t_0+\\frac{3T}{4}$ and has a minimum $d-A$ at $t_0+\\frac{T}{2}$. An object that completes $n$ cycles each second has $T=\\frac{1}{n}$.",
  "wave-constants":
    "The function $h(t)=a\\sin(b(t+c))+d$ with $b>0$ has midline $d$, amplitude $|a|$ and period $\\frac{2\\pi}{b}$. At $t=-c$ its value is $d$ and it is increasing when $a>0$ and decreasing when $a<0$. Replacing $c$ by $c$ plus a whole number of periods gives the same function, so exactly one value of $c$ lies from 0 up to, but not including, one period.",
};

export const apRotationLessons: Lesson[] = [
  chainLesson({
    id: "wave-arc-behavior-lesson",
    title: "How a wave behaves between two points",
    summary:
      "On one quarter of a cycle a wave does four things at once: it is above or below 0, it goes up or down, it bends one way, and its slope grows or shrinks. Each is a separate question with its own test.",
    senses,
    noLink,
    templateIds: ["wave-arc-behavior"],
    objectives: [
      "Decide from a story whether a height is positive or negative on part of its wave.",
      "Tell whether a wave is concave up or concave down on a quarter of a cycle, and whether its rate of change is increasing or decreasing.",
    ],
    openingTitle: "Four questions about one piece of a wave",
    opening: [
      "The height of a point on a turning wheel, graphed against time, is a wave. Mark a highest point, the next point on the midline, the lowest point, the next point on the midline and the next highest point. Each stretch between two neighbors is a quarter of a cycle.",
      "Positive or negative is about the number itself. If a wheel is high off the ground, the height of a point on it is positive all the way around, in the lower half of the wave as well. The height is negative only when the object is below the level that counts as 0.",
      "Increasing or decreasing is about direction: is the graph going up or down as time goes on?",
      "The bend is a third thing. Above the midline a wave is shaped like a hill, which is called concave down. Below the midline it is shaped like a bowl, which is called concave up.",
      "The rate of change is the slope. At a maximum or a minimum the slope is 0. At the midline the graph is steepest. A slope that goes from 0 down to a negative number is decreasing. A slope that goes from a negative number back up to 0 is increasing, even though the height is still falling.",
    ],
    example: {
      prompt:
        "The tip of a windmill blade is 4 meters from the hub, and the hub is 10 meters above the ground. The blade turns at a constant rate. Let $h(t)$ be the height of the tip above the ground. On the graph of $h$, point $F$ is a maximum, and $F$, $G$, $J$, $K$ and $P$ are a quarter of a turn apart. On the interval from $G$ to $J$: is $h$ positive or negative, is it increasing or decreasing, is the graph concave up or concave down, and is the rate of change of $h$ increasing or decreasing?",
      steps: [
        "The lowest height is $10-4=6$ meters, which is above 0. So $h$ is positive at every time.",
        "$F$ is a maximum, so $G$ is on the midline and $J$ is a minimum. From $G$ to $J$ the graph goes down: $h$ is decreasing.",
        "This stretch is below the midline, where the wave is shaped like a bowl. The graph is concave up.",
        "The slope is at its most negative at $G$ and is 0 at $J$. Going from a negative number up to 0 is an increase, so the rate of change of $h$ is increasing.",
      ],
      answer:
        "Positive and decreasing; concave up; the rate of change is increasing.",
    },
    methodTitle: "Sign, direction, bend, rate",
    method: [
      "Sign: compare the least and greatest heights with 0.",
      "Direction: read the graph from left to right.",
      "Bend: concave down above the midline, concave up below it.",
      "Rate of change: increasing where concave up, decreasing where concave down.",
    ],
    formalTitle: "Why the bend follows the midline",
    formal: [
      "Write the height as $h(t)=a\\sin(b(t+c))+d$. The rate of change of its rate of change is $-b^2(h(t)-d)$. That is negative when $h(t)>d$ and positive when $h(t)<d$.",
      "So the graph is concave down above the midline and concave up below it, and the rate of change of $h$ decreases above the midline and increases below it.",
    ],
    pitfalls: [
      "Calling the lower half of a wave negative when the whole wave is above 0.",
      "Saying the rate of change is decreasing because the height is decreasing. They are separate questions.",
      "Pairing concave up with a decreasing rate of change. Concave up always means the slope is increasing.",
    ],
    parentGuide:
      "Ask your learner to trace one quarter of the wave with a finger and say whether the slope at the start is bigger or smaller than the slope at the end, counting downhill slopes as negative.",
  }),
  chainLesson({
    id: "wave-five-points-lesson",
    title: "Five points of a wave from a story",
    summary:
      "A turning or vibrating object gives a wave with a middle height, a distance above and below it, and a period. Those numbers, with one known moment, fix the time and height of every maximum, minimum and midline point.",
    senses,
    noLink,
    templateIds: ["wave-five-points"],
    objectives: [
      "Find the period of a motion from a count of cycles each second or from two times of the same event.",
      "Give the time and the height of a maximum, a minimum and the midline points between them.",
    ],
    openingTitle: "A quarter of a period at a time",
    opening: [
      "A point on a wheel that turns at a constant rate goes from its highest place to the level of the axle in a quarter of a turn, to its lowest place in another quarter, back to the level of the axle, and back to the top.",
      "The time for one whole turn is the period. If a fan makes 50 turns each second, one turn takes $\\frac{1}{50}$ second. If a seat is at the top at 3 seconds and next at 15 seconds, one turn takes 12 seconds.",
      "The heights are easy once the middle is known. The greatest height is the middle height plus the distance from the center. The least is the middle height minus that distance. At the two points between, the height is the middle height.",
      "A graph with no scale still shows the order of the points. The story supplies the numbers.",
    ],
    example: {
      prompt:
        "A weight on a spring moves up and down, 3 centimeters above and below its rest position. The rest position is 20 centimeters above a bench. The weight completes 4 full cycles each second, and at time $t=0$ it is at its lowest point. Let $h(t)$ be its height above the bench after $t$ seconds. Point $F$ is the first maximum of $h$ with $t\\ge 0$, and $F$, $G$, $J$, $K$ and $P$ are a quarter of a cycle apart. Find the coordinates of the five points.",
      steps: [
        "4 cycles each second means one cycle takes $\\frac{1}{4}$ second. A quarter of a cycle takes $\\frac{1}{4}\\div 4=\\frac{1}{16}$ second.",
        "The weight is lowest at $t=0$. Half a cycle later it is highest, at $t=\\frac{1}{8}$. That is the first maximum, so $F$ is at $t=\\frac{1}{8}$.",
        "The greatest height is $20+3=23$, the middle height is 20 and the least is $20-3=17$.",
        "Add $\\frac{1}{16}$ for each next point: $G$ at $\\frac{3}{16}$ with height 20, $J$ at $\\frac{1}{4}$ with height 17, $K$ at $\\frac{5}{16}$ with height 20, and $P$ at $\\frac{3}{8}$ with height 23.",
      ],
      answer:
        "$F\\left(\\frac{1}{8},\\ 23\\right)$, $G\\left(\\frac{3}{16},\\ 20\\right)$, $J\\left(\\frac{1}{4},\\ 17\\right)$, $K\\left(\\frac{5}{16},\\ 20\\right)$, $P\\left(\\frac{3}{8},\\ 23\\right)$",
    },
    methodTitle: "Period, first point, heights",
    method: [
      "Find the period, then divide it by 4.",
      "Find the time of the first marked point from the moment the story gives.",
      "Find the greatest, middle and least heights.",
      "Step forward a quarter of a period at a time.",
    ],
    formalTitle: "The pattern of a sinusoid",
    formal: [
      "A sinusoid with period $T$, midline $d$ and amplitude $A$ that has a maximum at time $t_0$ takes the values $d+A$, $d$, $d-A$, $d$ and $d+A$ at the times $t_0$, $t_0+\\frac{T}{4}$, $t_0+\\frac{T}{2}$, $t_0+\\frac{3T}{4}$ and $t_0+T$.",
      "The number of cycles each second is the frequency. The period is 1 divided by the frequency.",
    ],
    pitfalls: [
      "Using the number of turns each second as the period. 50 turns each second is a period of $\\frac{1}{50}$ second.",
      "Giving a least height of 0 or of minus the radius when height is measured from the ground or a table.",
      "Starting at the time the story names when the first marked point is the other kind of extreme, half a period away.",
    ],
    parentGuide:
      "Ask your learner how long one full turn takes before any other step. Every time in the answer comes from that number.",
  }),
  chainLesson({
    id: "wave-constants-lesson",
    title: "The four constants of a sine model",
    summary:
      "In $h(t)=a\\sin(b(t+c))+d$, the constant $d$ is the middle height, $a$ is the distance above and below it, $b$ comes from the period and $c$ slides the wave so that it starts in the right place.",
    senses,
    noLink,
    templateIds: ["wave-constants"],
    objectives: [
      "Find the midline, the amplitude and the constant in front of the time from a story about a turning or vibrating object.",
      "Find the shift that makes a sine model match the moment the story names, with the least shift that is not negative.",
    ],
    openingTitle: "One job for each constant",
    opening: [
      "The sine of an angle starts at 0, rises to 1, falls through 0 to $-1$ and comes back to 0 as the angle goes from 0 to $2\\pi$. A model of a real motion stretches and slides that shape.",
      "Adding $d$ lifts the middle of the wave to the middle height of the object. Multiplying by $a$ makes the wave reach the right distance above and below the middle.",
      "Multiplying the time by $b$ sets the speed. One cycle is finished when $b$ times the time reaches $2\\pi$, so the period is $\\frac{2\\pi}{b}$ and $b$ is $\\frac{2\\pi}{\\text{period}}$.",
      "Adding $c$ to the time slides the wave. The sine part is 0 and rising when $t+c=0$, which is at $t=-c$. So find a time when the object passes its middle height on the way up. That time is $-c$.",
      "The object passes that place once every period, so many values of $c$ work. A problem that asks for the least $c$ with $c\\ge 0$ has one answer.",
    ],
    example: {
      prompt:
        "A seat on a Ferris wheel is 15 meters from the center, and the center is 18 meters above the ground. The wheel makes one full turn every 40 seconds. At time $t=0$ the seat is at its lowest point. The height of the seat is $h(t)=a\\sin(b(t+c))+d$. Find the constants, with $a>0$ and the least $c$ with $c\\ge 0$.",
      steps: [
        "The middle height is 18, so $d=18$. The seat is 15 meters from the middle, and $a>0$, so $a=15$.",
        "One turn takes 40 seconds, so $b=\\frac{2\\pi}{40}=\\frac{\\pi}{20}$.",
        "With $a>0$, the time $-c$ is a time when the seat passes its middle height going up. The seat is lowest at $t=0$, so it passes the middle going up a quarter of a turn later, at $t=10$.",
        "It also does so every 40 seconds before and after: at $t=-30$, $t=10$, $t=50$ and so on. The latest of these that is not after $t=0$ is $t=-30$. So $-c=-30$ and $c=30$.",
        "Check at $t=0$: $h(0)=15\\sin\\left(\\frac{\\pi}{20}\\cdot 30\\right)+18=15\\sin\\frac{3\\pi}{2}+18=-15+18=3$. The lowest height is $18-15=3$, so the model fits.",
      ],
      answer: "$a=15$, $b=\\frac{\\pi}{20}$, $c=30$, $d=18$",
    },
    methodTitle: "Middle, distance, speed, slide",
    method: [
      "$d$ is the middle height and $|a|$ is the distance from it.",
      "$b$ is $2\\pi$ divided by the period.",
      "$-c$ is a time when the object passes the middle going up (for $a>0$) or going down (for $a<0$).",
      "Move that time by whole periods until $c$ is the least value that is not negative, then check.",
    ],
    formalTitle: "What each constant fixes",
    formal: [
      "For $b>0$, the function $h(t)=a\\sin(b(t+c))+d$ has midline $d$, amplitude $|a|$ and period $\\frac{2\\pi}{b}$. Its value at $t=-c$ is $d$, and there it is increasing when $a>0$ and decreasing when $a<0$.",
      "Adding a whole number of periods to $c$ leaves the function unchanged. Exactly one such value of $c$ is at least 0 and less than one period.",
    ],
    pitfalls: [
      "Writing the period, or the number of turns each second, in place of $b$.",
      "Taking $c$ as the time the story names. The story may name a highest or lowest point, which is a quarter of a period from where a sine starts.",
      "Forgetting that the formula adds $c$: a wave that starts its cycle at $t=10$ has $t-10$ inside, which is $c=-10$ before whole periods are added.",
    ],
    parentGuide:
      "Ask your learner to say what each of the four constants does to the wave before computing any of them.",
  }),
];

export const apRotationFacetMappings: FacetMapping[] = [
  "wave-arc-behavior",
  "wave-five-points",
  "wave-constants",
].map((templateId) => ({
  templateId,
  facetId: "pcx-periodic-motion.core",
  extent: "partial" as const,
}));
