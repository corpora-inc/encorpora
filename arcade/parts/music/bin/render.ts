#!/usr/bin/env node
// A score as a WAV, and what the numbers say of it.
//
//   node arcade/parts/music/bin/render.ts <score> [--state play] [--seconds 120] [--seed 1] [--out file.wav]
//
//   <score>      an id ("low-water") or a file that exports SCORE
//   --state      one state, or "tour": every state and cue in turn
//   --play       with a child playing over it: sounds, and the play rising and falling
//   --intensity  held at this, 0 to 1 (0.4 if left out; --play moves it)
//   --which 2    the second of a file that holds several
//   --solo a,b   only these layers
//   --json file  the analysis, with a fingerprint `sound-compare.ts` can read
//
// Headless Chromium plays it on an OfflineAudioContext, through the same
// conductor, player and mix a game uses. Playwright comes from arcade/check.

import { writeFileSync } from "node:fs"
import { createRequire } from "node:module"
import { relative, resolve } from "node:path"
import { parseArgs } from "node:util"

import { type Recording, wav } from "../../../check/src/sound.ts"
import type { Action } from "../offline.ts"
import type { ScoreSpec } from "../score.ts"
import { type Analysis, analyze, played, tour, withFingerprint } from "./analyze.ts"
import { ROOT, scoreFiles, serve } from "./serve.ts"

type Browser = { newPage(): Promise<Page>; close(): Promise<void> }
type Page = { goto(url: string): Promise<unknown>; evaluate<T, A>(fn: (arg: A) => T | Promise<T>, arg: A): Promise<T>; on(event: "pageerror" | "console", fn: (e: { message?: string; text?: () => string; type?: () => string }) => void): void; setDefaultTimeout(ms: number): void }

export type Job = { readonly file: string; /** Which of the file's scores, if it holds several (`ALL`). */ readonly which?: number; readonly state: string; readonly seconds: number; readonly seed: number; readonly actions: readonly Action[]; readonly solo?: readonly string[] }
export type Result = { readonly recording: Recording; readonly analysis: Analysis; readonly make: { readonly ms: number; readonly bytes: number; readonly missed: number; readonly stolen: number; readonly most: number } }

export type Found = { readonly file: string; readonly which: number; readonly score: ScoreSpec }
const scoresIn = async (file: string): Promise<Found[]> => {
  const { SCORE, ALL = [SCORE] } = (await import(new URL(file, `file://${ROOT}`).href)) as { SCORE: ScoreSpec; ALL?: readonly ScoreSpec[] }
  return ALL.map((score, which) => ({ file, which, score }))
}

/** The scores of a file, or the one with an id. */
export async function find(name: string): Promise<Found[]> {
  for (const file of name.endsWith(".ts") ? [relative(ROOT, resolve(name))] : scoreFiles()) {
    const all = await scoresIn(file)
    const those = name.endsWith(".ts") ? all : all.filter((x) => x.score.id === name)
    if (those.length > 0) return those
  }
  throw new Error(`no score "${name}": there are ${scoreFiles().join(", ")}`)
}

export type Held = { readonly playedBefore: number; readonly moved: number; readonly written: number }

/** One browser, as many renders as asked, closed at the end. `held` plays a score live and holds it as the kit does on a pause. */
export async function withStudio<T>(use: (render: (job: Job) => Promise<Result>, held: (file: string) => Promise<Held>) => Promise<T>): Promise<T> {
  const { chromium } = createRequire(new URL("../../../check/package.json", import.meta.url))("playwright") as { chromium: { launch(options: object): Promise<Browser> } }
  const { server, port } = await serve(0)
  const browser = await chromium.launch({ args: ["--autoplay-policy=no-user-gesture-required"] })
  try {
    return await use(async (job) => {
      const page = await browser.newPage()
      page.on("pageerror", (e) => console.error("page:", e.message))
      page.on("console", (m) => (m.type?.() === "error" ? console.error("page:", m.text?.()) : undefined))
      await page.goto(`http://127.0.0.1:${port}/parts/music/room/blank.html`)
      const head = await page.evaluate(async (j: Job) => {
        const at = (path: string) => import(`/${path}`)
        const [{ render }, { SCORE, ALL = [SCORE] }] = await Promise.all([at("parts/music/offline.ts"), at(j.file)])
        const r = await render(ALL[j.which ?? 0], j)
        const pcm = new Int16Array(r.left.length * 2)
        let peak = 0
        let clipped = 0
        for (let i = 0; i < r.left.length; i++)
          for (const [k, x] of [r.left[i], r.right[i]].entries()) {
            const a = Math.abs(x)
            if (a > peak) peak = a
            if (a >= 0.999) clipped++
            pcm[i * 2 + k] = Math.round(Math.max(-1, Math.min(1, x)) * 32767)
          }
        ;(globalThis as { pcm?: Uint8Array }).pcm = new Uint8Array(pcm.buffer)
        const { left: _l, right: _r, ...rest } = r
        return { ...rest, peak, clipped, bytesOut: pcm.byteLength }
      }, job)
      const parts: Buffer[] = []
      const CHUNK = 3 * 2 ** 20
      for (let from = 0; from < head.bytesOut; from += CHUNK) {
        const text = await page.evaluate(({ from, size }: { from: number; size: number }) => {
          const b = (globalThis as unknown as { pcm: Uint8Array }).pcm.subarray(from, from + size)
          let s = ""
          for (let i = 0; i < b.length; i += 32_768) s += String.fromCharCode(...b.subarray(i, i + 32_768))
          return btoa(s)
        }, { from, size: CHUNK })
        parts.push(Buffer.from(text, "base64"))
      }
      await (page as unknown as { close(): Promise<void> }).close()
      const bytes = Buffer.concat(parts)
      const n = bytes.length / 4
      const left = new Float32Array(n)
      const right = new Float32Array(n)
      for (let i = 0; i < n; i++) {
        left[i] = bytes.readInt16LE(i * 4) / 32768
        right[i] = bytes.readInt16LE(i * 4 + 2) / 32768
      }
      const recording: Recording = { rate: head.rate, startedAt: 0, left, right, peak: head.peak, clipped: head.clipped, lost: 0 }
      const { score } = (await scoresIn(job.file))[job.which ?? 0] as Found
      return {
        recording,
        analysis: withFingerprint(analyze(score, { recording, events: head.events, landings: head.landings, heard: head.heard }), recording),
        make: { ms: head.makeMs, bytes: head.bytes, missed: head.missed, stolen: head.stolen, most: head.most },
      }
    }, async (file) => {
      const page = await browser.newPage()
      page.on("pageerror", (e) => console.error("page:", e.message))
      await page.goto(`http://127.0.0.1:${port}/parts/music/room/blank.html`)
      return page.evaluate(async (path: string) => {
        const at = (p: string) => import(`/${p}`)
        const [{ Music }, { SCORE }] = await Promise.all([at("parts/music/index.ts"), at(path)])
        const ctx = new AudioContext()
        const wait = (ms: number) => new Promise((done) => setTimeout(done, ms))
        const start = ctx.createBufferSource.bind(ctx)
        let written = 0
        ctx.createBufferSource = () => {
          written++
          return start()
        }
        // The clock is what decides: a browser here may have no page to have been touched.
        Object.defineProperty(navigator, "userActivation", { value: { hasBeenActive: true } })
        const music = new Music({ context: () => ctx, enabled: () => true }, SCORE, { seed: 1 })
        music.start(Object.keys(SCORE.states)[1])
        for (let i = 0; i < 200 && music.report.sounding < 6; i++) await wait(50)
        const playedBefore = music.report.sounding
        await ctx.suspend()
        const t = ctx.currentTime
        written = 0
        for (let i = 0; i < 10; i++) {
          music.sound(Object.keys(SCORE.sounds)[0], { degree: i })
          await wait(50)
        }
        const moved = ctx.currentTime - t
        music.stop()
        return { playedBefore, moved, written }
      }, file)
    })
  } finally {
    await browser.close()
    server.close()
  }
}

if (import.meta.main) {
  process.removeAllListeners("warning")
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: { state: { type: "string", default: "play" }, seconds: { type: "string", default: "120" }, seed: { type: "string", default: "1" }, out: { type: "string" }, json: { type: "string" }, solo: { type: "string" }, intensity: { type: "string" }, which: { type: "string", default: "1" }, play: { type: "boolean", default: false } },
  })
  const name = positionals[0]
  if (name === undefined) throw new Error("which score? an id, or a file that exports SCORE")
  const found = await find(name)
  const { file, which, score } = found[Number(values.which) - 1] ?? (found[0] as Found)
  const seconds = Number(values.seconds)
  const seed = Number(values.seed)
  const all = values.state === "tour"
  // The second state is the play, whatever a score calls it.
  const state = all ? "" : Object.hasOwn(score.states, values.state) ? values.state : values.state === "play" ? (Object.keys(score.states)[1] as string) : ""
  if (!all && state === "") throw new Error(`${score.id} has no state "${values.state}": it has ${Object.keys(score.states).join(", ")}`)
  const plan = all ? tour(score, seconds, seed) : { state, actions: values.play ? played(score, seconds, seed) : [] }
  const actions = values.intensity === undefined ? plan.actions : [...plan.actions.filter((a) => !("set" in a)), { at: 0, set: { intensity: Number(values.intensity) } }]
  const { recording, analysis, make } = await withStudio((render) => render({ file, which, state: plan.state, seconds, seed, actions, ...(values.solo ? { solo: values.solo.split(",") } : {}) }))
  if (values.out) writeFileSync(values.out, wav(recording))
  const { fingerprint, ...rest } = analysis
  if (values.json) writeFileSync(values.json, JSON.stringify({ game: score.id, fingerprint, ...rest }, null, 2))
  console.log(JSON.stringify({ score: score.id, state: values.state, ...rest, make }, null, 1).replace(/\n\s+(?=["\d\]}-])(?![^\n]*": [{[]\n)/g, " "))
}
