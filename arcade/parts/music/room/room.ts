// The listening room: every score, by ear. The same engine a game runs, with
// a button for everything a game can ask of it.

import { Music } from "../index.ts"
import type { ScoreSpec, Section, State } from "../score.ts"
import type { Scale } from "../tuning.ts"
import { SCORES } from "./scores.gen.ts"

type Any = Music<string, string, string>

const make = <K extends keyof HTMLElementTagNameMap>(tag: K, props: Partial<HTMLElementTagNameMap[K]> = {}, ...children: (Node | string)[]): HTMLElementTagNameMap[K] => {
  const el = Object.assign(document.createElement(tag), props)
  el.append(...children)
  return el
}
const list = document.getElementById("scores") as HTMLElement
const stage = document.getElementById("score") as HTMLElement

let ctx: AudioContext | null = null
let music: Any | null = null
let chosen: ScoreSpec | null = null
let state = ""
let coming: { state: string; at: number } | null = null
let piano = false
let child = false
let held = false
let seed = 1
const levels = { intensity: 0.4, danger: 0, progress: 0 }

/** The same score on a piano's twelve equal steps: what the ratios are worth, by ear. */
function onPiano(score: ScoreSpec): ScoreSpec {
  const flat = (s: Scale): Scale => ({ ...s, period: Math.round(s.period / 100) * 100, cents: s.cents.map((c) => Math.round(c / 100) * 100) })
  const each = <T extends Section | State>(all: Readonly<Record<string, T>>) =>
    Object.fromEntries(Object.entries(all).map(([k, v]) => [k, { ...v, ...(v.scale ? { scale: flat(v.scale) } : {}), ...(v.shift === undefined ? {} : { shift: Math.round(v.shift / 100) * 100 }) }]))
  return { ...score, scale: flat(score.scale), pure: false, sections: each(score.sections), states: each(score.states) }
}

function play(score: ScoreSpec, at: string): void {
  music?.stop(0.3)
  ctx ??= new AudioContext()
  held = false
  void ctx.resume()
  const here = ctx
  music = new Music({ context: () => here, enabled: () => true }, piano ? onPiano(score) : score, { seed }) as Any
  music.set(levels)
  music.start(at)
  state = at
  coming = null
}
function go(to: string): void {
  if (!music || !chosen) return
  const wait = music.to(to)
  if (wait === null) state = to
  else coming = { state: to, at: performance.now() + wait * 1000 }
  marks()
}

const marks = () => {
  for (const b of stage.querySelectorAll<HTMLButtonElement>("[data-state]")) {
    b.setAttribute("aria-pressed", String(b.dataset["state"] === state))
    b.classList.toggle("coming", b.dataset["state"] === coming?.state)
  }
}

function show(score: ScoreSpec, of: string): void {
  chosen = score
  for (const b of list.querySelectorAll("button")) b.setAttribute("aria-current", String(b.dataset["of"] === of))
  const states = Object.keys(score.states)
  const button = (text: string, on: () => void, data?: [string, string]) => {
    const b = make("button", { type: "button", textContent: text, onclick: on })
    if (data) b.dataset[data[0]] = data[1]
    return b
  }
  const toggle = (text: string, is: () => boolean, on: () => void) => {
    const b = button(text, () => {
      on()
      b.setAttribute("aria-pressed", String(is()))
    })
    b.setAttribute("aria-pressed", String(is()))
    return b
  }
  const sliders = make("div", { className: "levels" })
  for (const key of ["intensity", "danger", "progress"] as const) {
    const out = make("output", { textContent: levels[key].toFixed(2) })
    const input = make("input", { type: "range", min: "0", max: "1", step: "0.01", value: String(levels[key]), id: `level-${key}` })
    input.oninput = () => {
      levels[key] = Number(input.value)
      out.textContent = levels[key].toFixed(2)
      music?.set(levels)
    }
    sliders.append(make("label", { htmlFor: `level-${key}`, textContent: key }), input, out)
  }
  const sounds = Object.entries(score.sounds).map(([name, s]) =>
    make("div", { className: "sound" }, make("span", { textContent: name }),
      make("div", { className: "row" }, ...(s.on === "drum" ? [0.2, 0.5, 0.9] : [0, 1, 2, 3, 4, 5, 6, 7]).map((n) => {
        const b = make("button", { type: "button", textContent: s.on === "drum" ? ["soft", "firm", "hard"][[0.2, 0.5, 0.9].indexOf(n)] as string : String(n) })
        // On the press, not the click: this is what the hand would feel.
        b.onpointerdown = () => music?.sound(name, s.on === "drum" ? { weight: n } : { degree: n, weight: 0.6 })
        b.onkeydown = (e) => {
          if (!e.repeat && (e.key === "Enter" || e.key === " ")) music?.sound(name, s.on === "drum" ? { weight: n } : { degree: n, weight: 0.6 })
        }
        return b
      }))))
  stage.replaceChildren(
    make("h2", { textContent: score.title }),
    make("p", { className: "about", textContent: score.about }),
    make("div", { className: "row" },
      toggle("Hold", () => held, () => {
        held = !held
        void (held ? ctx?.suspend() : ctx?.resume())
      }),
      toggle("A child playing", () => child, () => {
        child = !child
      }),
      toggle("On a piano's twelve", () => piano, () => {
        piano = !piano
        play(score, state)
      }),
      button("Another seed", () => {
        seed++
        play(score, state)
      })),
    make("div", { className: "now", id: "now" }),
    make("h3", { textContent: "States" }),
    make("div", { className: "row" }, ...states.map((s) => button(s, () => go(s), ["state", s]))),
    make("h3", { textContent: "How the play is going" }),
    sliders,
    make("h3", { textContent: "Cues" }),
    make("div", { className: "row" }, ...Object.keys(score.cues).map((c) => button(c, () => {
      music?.cue(c)
      const then = score.cues[c]?.next
      if (then) coming = { state: then, at: performance.now() + 1500 }
    }))),
    make("h3", { textContent: "What the hand does" }),
    ...sounds,
    make("h3", { textContent: "How it is made" }),
    make("dl", {},
      ...[["Scale", `${score.scale.name}: ${score.scale.cents.map((c) => Math.round(c)).join(" ")} cents`], ["Tonic", `${score.tonic} Hz`], ["Chords", score.pure === false ? "as the scale has them" : `tuned to themselves, whole numbers to ${score.pure}`], ["Time", `${score.meter.groups.join("+")} steps, ${score.bpm} beats a minute`], ["Voices", Object.keys(score.voices).join(", ")], ["Layers", Object.keys(score.layers).join(", ")]].flatMap(([k, v]) => [make("dt", { textContent: k as string }), make("dd", { textContent: v as string })])),
  )
  play(score, states[0] as string)
  marks()
}

let nextTouch = 0
let degree = 3
function frame(): void {
  const now = document.getElementById("now")
  const beat = music?.beat()
  if (now && chosen && music) {
    if (beat && beat.state !== state) {
      state = beat.state
      if (coming?.state === state) coming = null
      marks()
    }
    const { left, sounding, bytes, missed } = music.report
    const groups = chosen.meter.groups.length
    if (now.childElementCount === 0) now.append(make("div", { className: "beats" }, ...Array.from({ length: groups }, () => make("i"))), make("span"), make("span"))
    now.querySelectorAll("i").forEach((dot, i) => {
      dot.classList.toggle("on", beat?.beat === i)
    })
    const [a, b] = now.querySelectorAll("span")
    if (a) a.textContent = beat ? `${state}, bar ${beat.bar + 1}${coming ? `, then ${coming.state} in ${Math.max(0, (coming.at - performance.now()) / 1000).toFixed(1)} s` : ""}` : held ? "held" : "tuning up"
    if (b) b.textContent = `${sounding} notes sounding, ${(bytes / 1e6).toFixed(0)} MB of voices${left > 0 ? `, ${left} to make` : ""}${missed > 0 ? `, ${missed} missed` : ""}`
    if (child && beat && performance.now() > nextTouch) {
      nextTouch = performance.now() + (Math.random() < 0.3 ? 160 : 500 + Math.random() * 1800)
      degree = Math.max(0, Math.min(8, degree + Math.floor(Math.random() * 5) - 2))
      const names = Object.keys(chosen.sounds)
      music.sound(names[Math.floor(Math.random() * names.length)] as string, { degree, weight: 0.2 + Math.random() * 0.7 })
    }
  }
  requestAnimationFrame(frame)
}

for (const { of, score: s } of SCORES) {
  const b = make("button", { type: "button", onclick: () => show(s, of) }, make("small", { textContent: of }), s.title)
  b.dataset["of"] = of
  list.append(b)
}
stage.append(make("p", { className: "about", textContent: "Nothing is a recording: each instrument is computed when you choose its score." }))
requestAnimationFrame(frame)
