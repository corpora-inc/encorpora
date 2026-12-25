// Everything a child may read here, read against words that have a second, rude
// meaning. A sea creature was once called one of them.
import assert from "node:assert/strict"
import { readdirSync, readFileSync } from "node:fs"
import { test } from "node:test"
import { DIVERS, HATS, readDeep, recordDive, TRAILS } from "./deep.ts"
import { HOURS, KINDS, WATERS } from "./waters.ts"
import { LINES } from "./words.ts"

const RUDE = new Set(
  ("arse ass asses ballsack bastard beaver beavers bitch bloody bogey bollocks boner bonk boob boobs booby booty bugger bum bums butt butts chink choad clap cock cocks coon crabs crap cum cums damn dick dicks dildo dong dyke " +
    "fag fags faggot fanny fart gash gimp hell ho hoe hoes hooker hooters horny hump jap jerk jizz johnson jugs knob knobs knockers kinky melons minge muff naked nipple nuts nutsack paki pecker pee pimp piss poof poofs poop porn " +
    "prick pricks pubes pube pussy queer randy retard rod screw screwed semen sex sexy shag shit slag slapper slit slut snatch spastic spunk stoned stripper suck sucks tart teabag thong tit tits titty todger tosser turd twat vibrator wang wank weed weiner wiener willy willies whore").split(" "),
)
const rude = (line: string): string[] => (line.toLowerCase().match(/[a-z]+/g) ?? []).filter((word) => RUDE.has(word))

test("no name or line has a second, rude meaning", () => {
  const said = [
    ...KINDS.flatMap((k) => [k.name, k.many, k.manner]),
    ...WATERS.flatMap((w) => [w.name, w.line, w.changes]),
    ...HOURS.flat().map((h) => h.says),
    ...DIVERS.flatMap((d) => [d.name, d.line]),
    ...[...TRAILS, ...HATS].map((x) => x.name),
    ...Object.values(LINES).flat(),
  ]
  assert.ok(said.length > 250, `${said.length} read`)
  for (const line of said) assert.deepEqual(rude(line), [], line)
})

test("nor has any other word written in the game or on its screens", () => {
  let read = 0
  for (const dir of ["./", "../ui/", "../core/"]) {
    for (const file of readdirSync(new URL(dir, import.meta.url)).filter((f) => f.endsWith(".ts") && !f.endsWith(".test.ts"))) {
      const source = readFileSync(new URL(dir + file, import.meta.url), "utf8")
      for (const m of source.matchAll(/"([^"\n]*)"|`([^`]*)`/g)) {
        const words = (m[1] ?? m[2] ?? "").replace(/\$\{[^}]*\}/g, " ").replace(/<[^>]*>/g, " ")
        // Markup is not read. A word a child sees has a capital or stands with others: a bare small word is a key.
        if (!/[A-Z]| /.test(words)) continue
        read++
        assert.deepEqual(rude(words), [], `${file}: ${words}`)
      }
    }
  }
  assert.ok(read > 300, `${read} read`)
})

test("a child who met the creature that changed its name still has it", () => {
  const met = readDeep({ v: 1, cleared: [3, 2, 1, 0, 0, 0, 0], lit: { prick: 24, leech: 90 } })
  assert.deepEqual(met.lit, { prick: 24, leech: 90 })
  const again = recordDive(met, { water: 3, depth: 1, seconds: 90, cleared: false, wish: false, lit: { prick: 3 } })
  assert.equal(again.deep.lit["prick"], 27)
  assert.ok(!again.news.some((n) => n.kind === "creature"), "met before")
})
