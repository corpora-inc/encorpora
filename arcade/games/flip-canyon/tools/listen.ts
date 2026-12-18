#!/usr/bin/env node
// Ten seconds of level 1's sound, rendered offline and measured.
//
//     node tools/listen.ts
//
// Builds tools/listen-page.ts (the game's own Sound class, driven by level 1
// held on gas) into one script, runs it in the check's Chromium, and prints:
// peak level and clipping, DC offset, whether the engine's pitch follows the
// buggy's speed, and how far each one-shot rises over the engine. The audio
// is written to .check/listen-level-1.wav for a person to hear.

import { mkdirSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { fileURLToPath } from "node:url"

import { build } from "vite"

import type { Listened } from "./listen-page.ts"

const HERE = fileURLToPath(new URL("..", import.meta.url))
const PLAYWRIGHT = join(HERE, "..", "..", "check", "node_modules", "playwright", "index.mjs")

async function bundle(): Promise<string> {
  const out = await build({
    configFile: false,
    logLevel: "warn",
    build: {
      write: false,
      minify: false,
      lib: { entry: join(HERE, "tools", "listen-page.ts"), formats: ["iife"], name: "Listen", fileName: () => "listen.js" },
    },
  })
  const result = Array.isArray(out) ? out[0] : out
  if (!result || !("output" in result)) throw new Error("vite gave no bundle")
  const chunk = result.output.find((o) => o.type === "chunk")
  if (!chunk || chunk.type !== "chunk") throw new Error("vite gave no chunk")
  return chunk.code
}

function wav(base64: string, rate: number): Buffer {
  const pcm = Buffer.from(base64, "base64")
  const header = Buffer.alloc(44)
  header.write("RIFF", 0)
  header.writeUInt32LE(36 + pcm.length, 4)
  header.write("WAVE", 8)
  header.write("fmt ", 12)
  header.writeUInt32LE(16, 16)
  header.writeUInt16LE(1, 20)
  header.writeUInt16LE(1, 22)
  header.writeUInt32LE(rate, 24)
  header.writeUInt32LE(rate * 2, 28)
  header.writeUInt16LE(2, 32)
  header.writeUInt16LE(16, 34)
  header.write("data", 36)
  header.writeUInt32LE(pcm.length, 40)
  return Buffer.concat([header, pcm])
}

async function main(): Promise<void> {
  const code = await bundle()
  // The check's own Playwright: the game does not depend on it.
  type Page = {
    on(event: "console", listener: (message: { type(): string; text(): string }) => void): void
    addScriptTag(options: { content: string }): Promise<unknown>
    evaluate<T>(fn: () => Promise<T>): Promise<T>
  }
  type Browser = { newPage(): Promise<Page>; close(): Promise<void> }
  const { chromium } = (await import(PLAYWRIGHT)) as { chromium: { launch(): Promise<Browser> } }
  const browser = await chromium.launch()
  try {
    const page = await browser.newPage()
    page.on("console", (m) => {
      if (m.type() === "error") console.error("[page]", m.text())
    })
    await page.addScriptTag({ content: code })
    const result = await page.evaluate(async () => {
      const listened = (await (window as unknown as { Listen: { listen: () => Promise<Listened> } }).Listen.listen()) as Listened
      const pcm = new Int16Array(listened.samples.length)
      for (let i = 0; i < pcm.length; i++) pcm[i] = Math.max(-32768, Math.min(32767, Math.round((listened.samples[i] as number) * 32767)))
      let text = ""
      const bytes = new Uint8Array(pcm.buffer)
      for (let i = 0; i < bytes.length; i += 0x8000) text += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
      const { samples: _samples, ...rest } = listened
      return { ...rest, wav: btoa(text) }
    })
    mkdirSync(join(HERE, ".check"), { recursive: true })
    const path = join(HERE, ".check", "listen-level-1.wav")
    writeFileSync(path, wav(result.wav, result.sampleRate))
    const pitched = result.windows.filter((w) => w.pitch !== null && w.grounded)
    console.log(`level 1, held on gas, ${result.seconds} s at ${result.sampleRate} Hz`)
    console.log(`  peak            ${result.peak.toFixed(3)} (${result.peakDb.toFixed(1)} dBFS), samples at full scale: ${result.clipped}`)
    console.log(`  DC offset       ${result.dc.toExponential(2)}`)
    console.log(`  loudness        ${result.rmsDb.toFixed(1)} dBFS RMS`)
    console.log(`  engine cycle    found in ${pitched.length} of ${result.windows.filter((w) => w.grounded).length} windows on the ground; ${Math.min(...pitched.map((w) => w.pitch as number)).toFixed(0)}-${Math.max(...pitched.map((w) => w.pitch as number)).toFixed(0)} Hz (the note is four times that); correlation with speed ${result.pitchSpeedCorrelation.toFixed(2)}`)
    for (const w of result.windows) if (w.t * 10 % 5 < 0.01) console.log(`    ${w.t.toFixed(1)} s  ${w.speed.toFixed(1)} m/s  ${w.grounded ? "ground" : "air   "}  ${w.pitch === null ? "-" : `${w.pitch.toFixed(0)} Hz`}`)
    for (const s of result.stingers) console.log(`  ${s.t.toFixed(2)} s  ${s.kind.padEnd(10)} ${s.riseDb >= 0 ? "+" : ""}${s.riseDb.toFixed(1)} dB over the 0.15 s before; ${s.bandRiseDb >= 0 ? "+" : ""}${s.bandRiseDb.toFixed(1)} dB in 0.5-4 kHz`)
    console.log(`  written to ${path.slice(HERE.length)}`)
  } finally {
    await browser.close()
  }
}

main().catch((error: unknown) => {
  console.error("[listen] failed", error)
  process.exit(1)
})
