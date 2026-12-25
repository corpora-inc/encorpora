/**
 * DEEPSWARM. One verb — move. The weapons fire themselves, the swarm never
 * stops, and every thirty seconds you get stronger than the maths says you
 * should be.
 *
 * The arithmetic lives in three places, none of which is a quiz:
 *   CORE   — swim into it, time crawls, three numbered orbs circle you, and
 *            the one you touch decides whether the next nine seconds are an
 *            apocalypse or an ambush. You answer with the same verb you play
 *            with.
 *   CACHE  — a sealed fourth card at level-up. Open it or ignore it.
 *   RIFT   — you died. Charge it with answers and come back.
 * And underneath all of it, every upgrade card states its own arithmetic, so
 * choosing well is comparing products under pressure.
 */
import type { Instructions } from "../../../../packs/shared/game-chrome/instructions.ts"
import type { Host, Question } from "../contract.ts"
import type { PlayClock, PlayHost, PlayReport, PlaySettings, RunEnding } from "../play.ts"
import type { Shell } from "../shell.ts"
import { Audio } from "../core/audio.ts"
import { Input } from "../core/input.ts"
import { integrate, worldFromScreen, type Diver } from "../core/motion.ts"
import { detectTier, tier, TierGovernor, type Tier, type TierName } from "../core/tiers.ts"
import { Renderer, SHAPE } from "../gfx/renderer.ts"
import { BEHAVIOUR, ENEMIES, E_INDEX, ROLY, hpScale, speedScale, targetPopulation } from "./enemies.ts"
import { contactHarm, shotHarm } from "./damage.ts"
import { bloomScale, clusterDeaths, type Death, type FxBudget, fxBudget, shareBudget } from "./effects.ts"
import { Feel } from "./feel.ts"
import { deal, deckXp, type Ranks, treasure } from "./deck.ts"
import { type Deep, DIVERS, divers, freshDeep, hats, type Mercy, mercy, type News, onCard, pagesOf, recordDive, TRAILS, trails } from "./deep.ts"
import { CHANGES_AT, guardianOf, isOpen, kindOf, lightAt, nextStage, type Stage, Tides, toughness, type Water, WATERS, wayOf, waysOf } from "./waters.ts"
import { type Doings, makeWish, type Wish, wishAt, type WishKind } from "./wishes.ts"
import { Words } from "./words.ts"
import { Pilot } from "./pilot.ts"
import { DIVER_COL, HAT_COL, HEADS, LOOK, LOOKS } from "../gfx/looks.ts"
import { type Facts, type ScoreState, stateOf } from "../core/score.ts"
import {
  cooldown, makeBuild, makeWeapon, realDamage, reach, rollCards, WEAPON_HUE, xpForLevel,
  type Build, type Card, type Weapon,
} from "./loadout.ts"
import { BONUS_WEAPONS, chooseStart, freshProgress, mergeProgress, recordRun, unlocked, type Progress } from "./progress.ts"
import { Curriculum } from "./curriculum.ts"
import { LevelUps } from "./levelup.ts"
import { ORB_RADIUS, type Orb, advance as advanceOrbs, place as placeOrbs, reached } from "./orbs.ts"
import { Bullets, Enemies, Gems, Grid, Numbers, Particles, Shocks } from "./world.ts"
import { MOMENT_GUARD_SECONDS, type Moment, momentFor, planReturn } from "./returns.ts"
import { Overlay } from "../ui/overlay.ts"

const STEP = 1 / 60
const AREA = 402 // sqrt(halfW*halfH): a constant amount of world on any screen
/** Nearer in the arcade: its creatures have faces, and a face has to be seen on a phone. */
const ARCADE_AREA = 330
/** Seconds into a dive before its guardian comes, and between the visitors after it. */
const GUARD_AT = 55
/** Sooner at a first depth, while the youngest is still in the water; and for OLD ROLY, who takes longer to send home. */
const GUARD_FIRST = 38
const GUARD_AGAIN = 58
/**
 * The check watches for a minute and a half and wants dives that end. Its child
 * plays well for this many seconds, then swims to meet the nearest creature.
 */
const PILOT_TIRES = 20
const PILOT_HARM = 6
/** A child steering has a finger down when cards arrive: they take no press this soon. */
const CARD_GUARD_SECONDS = 0.4
/** The same for the end card, whose button in the middle asks for a problem. */
const OVER_GUARD_SECONDS = 0.45
/** A creature met for the first time in a dive is kept this soon, and how many were woken this often. */
const KEEP_MET_SECONDS = 1
const KEEP_SECONDS = 3
/** Seconds the diver lies still before a hand shows how to swim. */
const STILL_SECONDS = 3
/** Into a first dive: after its burst nothing more comes, and nothing hurts, until the child has swum. */
const LESSON_AT = 3.2
/** The longest a first dive waits for the save. */
const SAVE_WAIT_SECONDS = 5
/** The longest the first picture stays dark while its look is chosen. */
const SETTLE_SECONDS = 1.2

/**
 * The arcade's runs, against Dynawalla's. A child there has five to twenty
 * minutes of earned play, so a run reaches its peak sooner: the escalation
 * clock (which creatures come, how many, how tough) runs this much faster.
 * The game is the same; the arc is shorter.
 */
const ARCADE_PACE = 1.5
/** Seconds of survival a carried cache needs before it opens on its own. */
const CARRY_SECONDS = 30
/** Time is up: the last light, before the run is counted. */
const FINALE_SECONDS = 1.6
/**
 * The arcade's first ten seconds. A child who has not read a word should see
 * something burst within two: a ring of drifters closes in, the light bursts
 * outward through all of them, their gems stream home, and the first upgrade
 * is in hand a moment later. Gems come from further away all run. Dynawalla's
 * opening is left as it is.
 *
 * And because the arcade's escalation clock runs at `ARCADE_PACE`, so does
 * the child's: experience counts that much more, and upgrades keep step with
 * the swarm.
 */
/**
 * The arcade's stress setting (the acceptance check's frame-rate rule): the
 * water as the late game fills it. The escalation clock starts this many
 * minutes in, so the population, the creature mix and their toughness are the
 * late game's; the diver carries a late loadout and cannot be hurt, and every
 * upgrade is taken at once, so nothing pauses the swarm while frames are timed.
 * Nothing is saved from such a run.
 */
/** The most creatures one ring of the director brings in. */
const RING = 14
const STRESS = { minutes: 7, weapons: ["halo", "arc", "pulse", "swarm"] as const }
const OPENING = { at: 0.4, shoal: 16, reach: 0.62, shoalHp: 5, burst: 2.1, sweep: 1.6, magnet: 128 }

/** One dive in the arcade: where, what has happened, and what is wished for. */
type Dive = {
  readonly stage: Stage
  readonly water: Water
  readonly tides: Tides
  readonly tough: ReturnType<typeof toughness>
  readonly mercy: Mercy
  readonly wish: Wish
  wished: boolean
  cleared: boolean
  guardAt: number
  guards: number
  readonly lit: Record<string, number>
  gems: number
  cores: number
  burst: number
  bestBurst: number
  burstT: number
  unhurt: number
  bestUnhurt: number
  chimes: number
  /** Seconds left of the joy of clearing it. */
  clearT: number
  /** Seconds left of the hush as a guardian comes: the water slows, the diver hardly does. */
  hush: number
  /** What the child had when it began: `keepDive` counts from here. */
  readonly had: Progress
  /** Lights this dive has already handed over. */
  earned: number
  /** News already on a card. */
  readonly told: Set<string>
  /** What the end card said, to say again if it comes back. */
  card: { lines: News[]; more: News[] } | null
  /** Seconds near a guardian and unhurt; and seconds it stays open to the light for that. */
  calm: number
  open: number
  /** How far the diver has been swimming straight away from the guardian, of late: 1 is flat out. */
  away: number
  /** The way swum of late, 0 to 1 long: near 1 is a single course held for many seconds. */
  courseX: number
  courseY: number
  /** A child's very first dive, until they swim. */
  lesson: boolean
  /** Seconds the diver has lain still. */
  still: number
  readonly does: "slide" | "pup" | null
  /** PIP: seconds of slide left, and the way it goes. */
  slide: number
  slideX: number
  slideY: number
  /** MAM's little one. */
  pupX: number
  pupY: number
  pupT: number
}

/** PIP: seconds a slide lasts, and before he can slide again. */
const SLIDE_SECONDS = 0.7
const SLIDE_REST = 5
/** OLD ROLY: seconds rolling shut, and seconds dizzy and open after it. */
const ROLL_SECONDS = 3.8
const DIZZY_SECONDS = 4.2
/** Any other guardian: seconds unhurt within reach of it before it opens, seconds open, and how much more light it takes then. */
const CHARM_SECONDS = 6
const CHARM_NEAR = 360
const OPEN_SECONDS = 4
const GUARD_FOLLOWS = 380
/** INKWELL keeps its distance: it comes nearer, or a child who takes care would never be in reach of it. */
const INKWELL_FOLLOWS = 270
const OPEN_HARM = 2.5

type Drifter = { type: number; x: number; y: number; vx: number; vy: number; phase: number; size: number }

type Mode = "title" | "play" | "levelup" | "core" | "rift" | "over" | "paused"

export class Game {
  private root: HTMLElement
  private host: Host
  private canvas: HTMLCanvasElement
  private r: Renderer
  private input: Input
  private audio: Audio
  private feel = new Feel()
  private ui: Overlay
  private guide: Instructions | null
  /** The arcade mode, or `null` under Dynawalla. See `play.ts`. */
  private play: PlayHost | null
  private unsubs: (() => void)[] = []
  /** The host paused us, or play is over: nothing moves, nothing draws. */
  private held = false
  /** Steps due on the game's own clock (`wallT`), which stops while held. */
  private due: { at: number; run: () => void }[] = []
  /** A round is open with the host. */
  private roundOpen = false
  /** The arcade's dealt fourth card, this panel. */
  private seal: "offer" | "carry" | null = null
  /** Seconds of survival left before a carried cache opens; -1 for none. */
  private carry = -1
  /**
   * The moment on screen after the host's problem (`returns.ts`): what to do
   * when it ends, and when it opened on the game's clock. `null` for none.
   */
  private moment: { id: number; at: number; then: () => void } | null = null
  private moments = 0
  /** RISE AGAIN was chosen and the host's problem is up: nothing else can be. */
  private asking = false
  /** The same, for the sealed cache. */
  private sealAsked = false
  /** The dives of this visit that woke anything, and the last depth cleared: what the farewell tells, so a last short dive hides nothing. */
  private visit = { dives: 0, awake: 0, line: "" }
  private pageShutAt = Number.NEGATIVE_INFINITY
  /** When this dive was last kept, how many it had woken by then, and how many kinds. */
  /** The host has answered with the child's save (`loaded` is also true when it is not waited for any more). */
  private saveRead = false
  private keptAt = 0
  private keptKills = 0
  private keptKinds = 0
  /** A revive was won and the light is on its way up. */
  private rising = false
  /** The way the teaching hand pulls now, so the page is told only of a change. */
  private teaching: number | null = null
  /** What each great wave has already reached, by its place in the pool. */
  private readonly swept: (Set<number> | undefined)[] = []
  /** The save has answered. */
  private loaded = false
  /** DIVE was pressed before it did. */
  private eager = false
  /** This child has swum: the first lesson is over, for good. */
  private swum = false
  private lastShape = 0
  /** The sea is still dark, while the governor sees what this device can draw. */
  private settling = false
  private readonly shownAt = performance.now()
  /** When the diver fell, on the game's clock. */
  private fellAt = 0
  /** What time-up said, for the card that follows to say again. */
  private farewell = "TIME TO SURFACE"
  /** The host shows the time left in its own bar: no clock of ours beside it. */
  private hostClock = false
  /** The arcade's opening shoal has come this run. */
  private shoaled = false
  /** The opening burst has gone off this run. */
  private burst = false
  /** Seconds left in which every gem in the water comes home. */
  private sweep = 0
  /** Seconds left in the time-up finale; 0 when there is none. */
  private finale = 0
  /** Ten seconds of play left: the swarm stops coming. */
  private windDown = false
  /** How fast the escalation clock runs. 1 under Dynawalla. */
  private pace = 1
  /** Under the host's stress setting: see `STRESS`. Read once, at mount. */
  private stressed = false
  /** What the SLAIN counter shows, so it is written only when it changes. */
  private shownKills = -1
  private progress: Progress = freshProgress()
  /** The arcade's dive now; under Dynawalla there is none. */
  private dive: Dive | null = null
  /** The water chosen on the map, or `null` for the next one. */
  private water: number | null = null
  private ranks: Ranks = new Map()
  private words!: Words
  private lastWish: WishKind | null = null
  /** Creatures going about their day behind the title. */
  private shoalers: Drifter[] = []
  private shelf = false
  private dealtAt = 0
  private pilot: Pilot | null = null
  private mood: ScoreState = "title"
  /** The way the diver faces: 1 right, -1 left; and how far it leans. */
  private facing = 1
  private lean = 0
  private scheme = 0
  private gov: TierGovernor
  private T: Tier
  /** What effects a frame may start and keep alive, from the tier the governor holds. */
  private fx!: FxBudget
  private fxSpent = 0
  /** Ordinary deaths this frame, drawn together after the simulation steps. */
  private deaths: Death[] = []

  private E!: Enemies
  private B!: Bullets
  private EB!: Bullets
  private P!: Particles
  private G!: Gems
  private N!: Numbers
  private S!: Shocks
  private grid!: Grid
  private range = new Int32Array(4)
  private shakeOut = new Float32Array(2)

  private raf = 0
  private lastT = 0
  private acc = 0
  private alive = true
  private ro: ResizeObserver | null = null

  /* ------------------------------------------------------------ run state */
  mode: Mode = "title"
  private runT = 0
  private wallT = 0
  /**
   * The longest run, in seconds. Held here and not only in `localStorage`,
   * because inside a pack frame there is no `localStorage` to hold it in: the
   * frame is sandboxed onto an opaque origin and every access throws. Read
   * straight back off storage, the game-over panel printed `BEST 0:00` after a
   * four-minute run, forever. In memory it is at least true for the sitting;
   * storage upgrades it to true across sittings wherever storage exists.
   */
  private best = 0
  private kills = 0
  private level = 1
  private xp = 0
  private xpNeed = xpForLevel(1)
  private build: Build = makeBuild()
  private px = 0
  private py = 0
  private pvx = 0
  private pvy = 0
  private pAng = 0
  private invuln = 0
  private overcharge = 0
  private revives = 0
  private hurtCd = 0
  private levelUps = 0
  /**
   * Levels earned but not yet spent on a panel of cards. A level earned inside
   * a CORE waits for the question to finish instead of killing it.
   */
  private levels = new LevelUps()
  /**
   * Every question this run: which one to ask next, and what the host is told
   * about it. Escalation lives in here and it reads right answers, not the
   * clock — see curriculum.ts.
   */
  private curriculum = new Curriculum()
  private bestMs = 0

  private camX = 0
  private camY = 0
  private halfW = AREA
  private halfH = AREA
  private timeScale = 1
  private timeScaleTarget = 1
  private desat = 0

  private spawnAcc = 0
  private wardenAt = 42
  private tideAt = 74
  private coreAt = 20
  private coreX = 0
  private coreY = 0
  private coreLive = false
  private corePhase = 0

  private q: Question | null = null
  private orbs: Orb[] = []
  /** Where the CORE opened. The ring, the prompt and the iris all live here. */
  private qX = 0
  private qY = 0
  private qT = 0
  private qTMax = 0
  private qStart = 0
  private qAnswered = false

  private riftNeeded = 1
  private riftCharges = 0
  private riftT = 0
  private riftQ: Question | null = null

  private cards: Card[] = []
  private sealedQ: Question | null = null

  private rng: () => number
  private fpsAcc = 0
  private fpsN = 0
  private fpsShown = 0
  private debug = false
  private reduced = false

  /** `made`: a headless game's own renderer, screens and seed (`headless.ts`). */
  constructor(
    root: HTMLElement, host: Host, shell: Shell, play: PlayHost | null = null,
    made: { readonly renderer?: Renderer; readonly ui?: Overlay; readonly seed?: number } = {},
  ) {
    this.root = root
    this.host = host
    this.play = play
    this.audio = new Audio(play ? () => play.audio() : null, play?.band ?? null)
    this.reduced = play ? play.settings.reducedMotion : host.prefersReducedMotion()
    this.feel.reduced = this.reduced
    this.feel.still = play !== null && this.reduced
    if (play) this.pace = ARCADE_PACE
    this.stressed = play?.settings.stress === true

    this.canvas = document.createElement("canvas")
    // `stage`: the layout tool knows the sea by it.
    this.canvas.className = "hz-canvas stage"
    root.appendChild(this.canvas)
    if (play) {
      this.settling = true
      root.classList.add("hz-settling")
    }

    const name: TierName = detectTier()
    this.T = tier(name)
    this.fx = fxBudget(this.T)
    // The arcade opens plain and takes the device's own look once ten frames have shown it can hold it.
    this.gov = play ? new TierGovernor(name, "bare", true) : new TierGovernor(name)
    this.r = made.renderer ?? new Renderer(this.canvas, this.T.maxInstances)
    // The pools are the device's whole size from the start; only the drawing begins small.
    this.allocate(this.T)
    this.T = tier(this.gov.current)
    this.fx = fxBudget(this.T)
    this.applyTier(this.T)

    this.input = new Input(this.canvas)
    this.ui = made.ui ?? new Overlay(root, shell, play !== null)
    this.wireUi()

    // How to play. The title card carries three lines of hint and then it is
    // gone for the rest of the run — which is exactly the wrong moment, because
    // the CORE, the sealed CACHE and the RIFT all arrive minutes later and none
    // of them were ever named. The manual stays behind the how-to-play button
    // for the whole session, and the swarm holds still while it is open.
    this.guide = shell.instructions && shell.instructions(root, {
      title: "DEEPSWARM",
      summary: [
        "You are one small light in the deep. The swarm comes for you and never stops.",
        "Your weapons fire on their own. Your only job is to move.",
      ],
      sections: [
        {
          heading: "Moving",
          lines: [
            "Put a finger anywhere on the screen and drag. Your light swims that way.",
            "On a keyboard, use the arrow keys or W, A, S and D.",
            "You never aim and you never shoot. Steering is the whole game.",
            "Now and then the screen says A TIDE. That means a crowd of enemies is coming in from one side, so swim out of its way.",
          ],
        },
        {
          heading: "Getting stronger",
          lines: [
            "Beaten enemies drop bright gems. Swim over them to fill the bar at the top.",
            "When the bar fills, the game stops and shows you cards. Pick one to take it.",
            "Each card shows what it changes, like 12 damage becoming 17 damage.",
            "Read both numbers and take the bigger jump. That is the real choice.",
          ],
        },
        {
          heading: "The CORE",
          lines: [
            "A CORE is a gold ball that drifts in every so often. It holds a question. Swim into it.",
            "Time slows down and three numbered balls ring the spot. One holds the answer.",
            "Swim out and touch the right one. The screen says OVERCHARGE: for nine seconds you hit much harder and nothing can stand near you.",
            "That is when a WARDEN can actually be brought down. A WARDEN is the big enemy that spits a ring of smaller ones out around itself every few seconds.",
            "Touch a wrong one and a ring of enemies drops on top of you. The gold ball then lights up so you can see which it was.",
          ],
        },
        {
          heading: "The CACHE",
          lines: [
            "A CACHE is a store of something good, kept shut.",
            "Sometimes a fourth card is sealed shut with a question on it. That is the SEALED CACHE.",
            "Answer it and you get a stronger card than any of the other three.",
            "You never have to open it. Take a plain card instead and nothing is lost.",
          ],
        },
        {
          heading: "The RIFT",
          lines: [
            "When your life runs out you do not lose straight away. A RIFT opens: a last round of questions, with a clock on it.",
            "Answer questions to fill the round lamps. Fill them all and you come back with full life, and the screen says RISEN.",
            "A wrong answer never takes a lamp away. It takes time off the clock.",
            "If the clock empties before the lamps fill, the run is over.",
            "Each RIFT after the first asks for one more lamp than the last.",
          ],
        },
      ],
      reducedMotion: this.reduced,
    })

    let seed = ((made.seed ?? Date.now()) ^ 0x9e3779b9) >>> 0
    this.rng = () => {
      seed = (seed + 0x6d2b79f5) >>> 0
      let t = seed
      t = Math.imul(t ^ (t >>> 15), t | 1)
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296
    }

    try {
      this.debug = new URLSearchParams(location.search).has("debug")
    } catch { /* no location in an embedded host */ }

    this.words = new Words(this.rng)
    if (play?.settings.pilot === true) this.pilot = new Pilot(this.rng)
    this.resize()
    this.ro = new ResizeObserver(() => this.resize())
    this.ro.observe(root)
    window.addEventListener("resize", this.onWinResize)

    this.reset()
    if (play) this.wirePlay(play)
    this.lastT = performance.now()
    this.raf = requestAnimationFrame(this.tick)
  }

  private onWinResize = () => this.resize()

  private applyTier(T: Tier): void {
    this.r.bloomOctaves = this.reduced ? Math.min(1, T.bloomOctaves) : T.bloomOctaves
    this.r.stainEnabled = T.stain
    this.r.plainFloor = T.plainFloor === true
  }

  private allocate(T: Tier): void {
    this.E = new Enemies(T.maxEnemies)
    this.B = new Bullets(T.maxBullets)
    this.EB = new Bullets(Math.max(140, T.maxBullets >> 2))
    this.P = new Particles(T.maxParticles)
    this.G = new Gems(T.maxGems)
    this.N = new Numbers(T.maxNumbers)
    this.S = new Shocks(96)
    this.grid = new Grid(T.maxEnemies)
  }

  private wireUi(): void {
    this.ui.onStart = () => {
      if (this.play && (this.mode !== "title" || this.play.over || this.pageJustShut())) return
      void this.audio.init().then(() => this.audio.markStarted())
      if (this.play && !this.loaded) {
        // The child's own water, diver and light are on their way: the dive waits for them, not for long.
        if (!this.eager) this.after(SAVE_WAIT_SECONDS, () => this.saveIsIn())
        if (!this.eager) this.audio.press()
        this.eager = true
        this.ui.setWaiting(true)
        return
      }
      this.ui.hideTitle()
      this.reset()
      this.mode = "play"
      this.beginRound()
      this.sayDive()
    }
    this.ui.onRestart = () => {
      if (this.play && (this.mode !== "over" || this.play.over || this.asking || this.overTooSoon())) return
      // From the fallen panel with the revive still on offer: the run counts
      // as it stood. Diving again is free and immediate either way.
      if (this.play) this.closeRun("fell")
      this.ui.hideOver()
      this.reset()
      this.mode = "play"
      this.beginRound()
      this.sayDive()
    }
    this.ui.onToggleSound = () => {
      const on = !this.audio.enabled
      this.audio.setEnabled(on)
      this.ui.setSound(on)
      if (on) void this.audio.init().then(() => this.audio.markStarted())
    }
    this.ui.onTogglePause = () => {
      if (this.mode === "play") {
        this.mode = "paused"
        this.ui.setPaused(true)
        this.ui.say("PAUSED", "", "#9fd8ff")
      } else if (this.mode === "paused") {
        this.mode = "play"
        this.ui.setPaused(false)
      }
    }
    this.ui.onPickCard = (i) => this.pickCard(i)
    this.ui.onSealed = (res) => this.sealedAnswer(res)
    this.ui.onRiftAnswer = (res) => this.riftAnswer(res)
    this.ui.onSealOffer = () => void this.takeSeal()
    this.ui.onRevive = () => void this.askRevive()
    this.ui.onMomentSkip = () => this.skipMoment()
    this.ui.onShelf = (open) => {
      if (!open) this.pageShutAt = this.wallT
      this.shelf = open
      // Looking round instead: a dive asked for before the save came must not begin behind the page.
      if (open && this.eager) {
        this.eager = false
        this.ui.setWaiting(false)
      }
      this.audio.press()
    }
    this.ui.onPortrait = (key, size) => this.portrait(key, size)
    this.ui.onChooseWater = (i) => {
      if (!isOpen(this.deep.cleared, i)) return
      this.water = i
      this.audio.press()
      this.atTitle()
      this.showTitleInfo()
    }
    this.ui.onChooseDiver = (id) => {
      if (divers(this.deep).some((d) => d.id === id)) this.keepDeep({ ...this.deep, diver: id as Deep["diver"] })
    }
    this.ui.onChooseTrail = (id) => {
      if (trails(this.deep).some((d) => d.id === id)) this.keepDeep({ ...this.deep, trail: id })
    }
    this.ui.onChooseHat = (id) => {
      if (id === "" || hats(this.deep).some((d) => d.id === id)) this.keepDeep({ ...this.deep, hat: id })
    }
    this.ui.onPage = (page) => {
      const deep = this.deep
      const now = pagesOf(deep)
      this.progress = { ...this.progress, deep: { ...deep, seen: { ...deep.seen, [page]: now[page], ...(page === "divers" ? { hats: now.hats } : {}) } } }
      this.store()
    }
    this.ui.onChooseLoadout = (key) => {
      const chosen = BONUS_WEAPONS.find((w) => w.key === key)
      if (!chosen || !this.play) return
      this.progress = chooseStart(this.progress, chosen.key)
      this.audio.press()
      this.play.progress
        .store(this.progress)
        .then((kept) => {
          this.progress = mergeProgress(this.progress, kept)
          this.showTitleInfo()
        })
        .catch((err: unknown) => console.error("[horde] the start weapon was not kept", err))
      this.showTitleInfo()
    }
  }

  /* -------------------------------------------------------------- lifecycle */

  private resize(): void {
    const rect = this.root.getBoundingClientRect()
    const w = Math.max(200, rect.width || window.innerWidth)
    const h = Math.max(200, rect.height || window.innerHeight)
    const dpr = Math.min(window.devicePixelRatio || 1, this.T.maxDpr)
    this.r.resize(w, h, dpr * this.T.renderScale)
    // The level-up cards are cut to the frame they are dealt into; a rotation
    // is a different frame. See `ui/cards.ts`.
    this.ui.relayout()
    this.dealAgain()
    const aspect = w / h
    const area = this.play ? ARCADE_AREA : AREA
    this.halfW = area * Math.sqrt(aspect)
    this.halfH = area / Math.sqrt(aspect)
  }

  reset(): void {
    this.E.pool.reset()
    this.B.pool.reset()
    this.EB.pool.reset()
    this.P.pool.reset()
    this.G.pool.reset()
    this.N.pool.reset()
    this.S.pool.reset()
    this.r.clearStain()
    this.build = makeBuild()
    if (this.play && this.progress.start) this.build.weapons.push(makeWeapon(this.progress.start))
    if (this.stressed) {
      for (const key of STRESS.weapons) if (!this.build.has(key)) this.build.weapons.push(makeWeapon(key))
    }
    if (this.play) {
      this.build.stats.magnet = OPENING.magnet
      this.build.stats.xpPct = 100
      this.ranks = new Map()
      this.dive = this.newDive()
    }
    this.runT = 0
    this.kills = this.keptKills = this.keptKinds = 0
    this.level = 1
    this.xp = 0
    this.xpNeed = xpForLevel(1)
    this.px = 0
    this.py = 0
    this.pvx = 0
    this.pvy = 0
    this.camX = 0
    this.camY = 0
    this.invuln = 2
    this.overcharge = 0
    this.revives = 0
    this.levelUps = 0
    this.levels.clear()
    this.curriculum.reset()
    this.bestMs = 0
    this.spawnAcc = 0
    this.wardenAt = 42
    this.tideAt = 74
    this.coreAt = 20
    this.coreLive = false
    this.q = null
    this.orbs.length = 0
    this.timeScale = 1
    this.timeScaleTarget = 1
    this.desat = 0
    this.feel.reset()
    this.ui.hideCards()
    this.ui.hideRift()
    this.dropMoment()
    this.asking = false
    this.rising = false
    this.ui.setPaused(false)
    this.seal = null
    this.carry = -1
    this.finale = 0
    this.shoaled = false
    this.burst = false
    this.sweep = 0
    if (this.play) this.xpNeed = deckXp(1)
    this.ui.setCache(null)
    this.syncHud()
  }

  destroy(): void {
    this.alive = false
    cancelAnimationFrame(this.raf)
    for (const off of this.unsubs) off()
    this.unsubs.length = 0
    this.ro?.disconnect()
    window.removeEventListener("resize", this.onWinResize)
    this.guide?.destroy()
    this.input.destroy()
    this.audio.destroy()
    this.r.destroy()
    this.ui.destroy()
    this.canvas.remove()
  }

  /* -------------------------------------------------------------- the loop */

  private tick = (now: number) => {
    if (!this.alive || this.held) return
    this.raf = requestAnimationFrame(this.tick)
    // One frame at a time: the next begins when the last is on the screen, so
    // `frame` is what drawing really costs, and a pause never waits for a queue.
    if (this.play && this.r.busy()) return
    const began = performance.now()

    let frame = (now - this.lastT) / 1000
    this.lastT = now
    const took = frame * 1000
    if (frame > 0.25) frame = 0.25
    const frameMs = frame * 1000

    this.fpsAcc += frame
    this.fpsN++
    if (this.fpsAcc >= 0.5) {
      this.fpsShown = this.fpsN / this.fpsAcc
      this.fpsAcc = 0
      this.fpsN = 0
      if (this.debug) {
        this.ui.setFps(
          `${this.fpsShown.toFixed(0)} fps  ${this.T.name}\n` +
          `${this.E.pool.n} foes  ${this.B.pool.n} shots\n` +
          `${this.P.pool.n} bits  ${this.r.spriteCount} quads`,
        )
      }
    }
    // The title draws the same water as play, and is the first thing a
    // child sees: a device that cannot hold it steps down there, before the
    // first dive. Menus and level-ups pause the swarm and are not judged.
    if (this.mode === "play" || this.mode === "title") {
      const t = this.play ? this.gov.sample(took, this.r.work) : this.gov.sample(frameMs)
      if (t) this.retier(t)
    }
    // The first picture comes up out of the dark once its look is chosen, so no
    // child sees a plain sea change into a rich one.
    // By the clock on the wall: frames that take a second each must not keep the sea hidden for ten.
    if (this.settling && (this.gov.settled || now - this.shownAt > SETTLE_SECONDS * 1000)) {
      this.settling = false
      this.root.classList.remove("hz-settling")
    }

    this.wallT += frame
    this.runDue()
    this.audio.frame()
    this.input.update(frame)
    this.feel.update(frame)

    // Reading the rules is not playing. With the manual open the swarm holds
    // its shape, the rift clock stops, and the finger resting on the panel is
    // not a steer — a child who looks something up must not be eaten for it.
    // The renderer keeps drawing, so the world is still there behind the sheet.
    const reading = this.guide?.isOpen === true
    if (!reading) this.keyboard()
    // A press not used by this screen is not kept for the next one.
    this.input.forget()
    this.fly(frame)
    if (this.play && this.mode === "title") this.shoalStep(frame)

    // Hitstop freezes the simulation, never the renderer.
    if (this.feel.hitstopMs > 0) {
      this.feel.hitstopMs -= frameMs
    } else {
      const simming = !reading && (this.mode === "play" || this.mode === "core")
      this.fxSpent = 0
      if (simming) {
        this.timeScale += (this.timeScaleTarget - this.timeScale) * Math.min(1, frame * 9)
        this.acc += frame
        let steps = 0
        while (this.acc >= STEP && steps < 4 && (this.mode === "play" || this.mode === "core")) {
          this.step(STEP)
          this.acc -= STEP
          steps++
        }
        if (steps === 4) this.acc = 0
        this.flushDeaths()
      } else {
        this.acc = 0
      }
    }

    if (this.mode === "rift" && !reading) this.riftTick(frame)
    this.desat += ((this.mode === "rift" ? 0.85 : 0) - this.desat) * Math.min(1, frame * 6)

    // A level earned inside a CORE, a RIFT or another panel of cards opens here
    // — on the first frame the game is back in ordinary play — and never in the
    // middle of the step that earned it. See `levelup.ts`.
    // And never over the farewell: the last gems still count, and deal nothing.
    // Nor over the first lesson: a child swims before they are asked to choose.
    if (!reading && this.finale <= 0 && !this.dive?.lesson && this.levels.take(this.mode)) this.levelUp()
    if (this.play) this.showHand()

    // With the cards up as well: the burst that wakes the first crowd earns a level in the same breath.
    if (this.play) this.keepAsItGoes()

    // Every creature slain counts at once, written at most once a frame.
    if (this.kills !== this.shownKills) {
      this.shownKills = this.kills
      this.ui.setKills(this.kills)
    }

    this.tellMood()
    this.draw(frame)
    if (this.play) this.r.send(began)
  }

  /** How far the escalation clock has run: the run's time, at the host's pace. */
  private minutes(): number {
    const d = this.dive
    if (d) return (this.runT * this.pace * d.mercy.pace) / 60 + 0.22 * Math.min(guardianOf(d.stage) === "roly" ? 4 : 8, d.stage.depth - 1) + (this.stressed ? STRESS.minutes : 0)
    return (this.runT * this.pace) / 60 + (this.stressed ? STRESS.minutes : 0)
  }

  /** Desktop is deliberate: a keyboard plays the whole game, menus included. */
  private keyboard(): void {
    if (this.moment) {
      // The moment after a problem: a key ends it sooner, and reaches nothing under it.
      if (this.input.pressed("enter") || this.input.pressed(" ") || this.input.pressed("escape")) this.skipMoment()
      this.input.takeAnyPress()
      return
    }
    if (this.input.pressed("escape") || this.input.pressed("p")) {
      // The arcade's host owns pausing: a pause of our own would stop the
      // swarm and not the play clock.
      if (!this.play && (this.mode === "play" || this.mode === "paused")) this.ui.onTogglePause()
    }
    if (this.mode === "title" || this.mode === "over") {
      // Both are read, so neither is left waiting for the next screen. A button
      // in focus hears the key itself: acting on it here too would do two things.
      const enter = this.input.pressed("enter")
      const space = this.input.pressed(" ")
      if (this.shelf) return
      if ((enter || space) && !this.focused()) {
        if (this.mode === "title") this.ui.onStart()
        else this.ui.onRestart()
      }
      return
    }
    if (this.mode === "levelup") {
      // Asked of the mode each time: one press takes one card.
      for (let i = 0; i < 3; i++) {
        if (this.input.pressed(String(i + 1)) && this.mode === "levelup") this.pickCard(i)
      }
      if (this.seal && this.input.pressed("4")) void this.takeSeal()
      if (this.play) {
        const by = (this.input.pressed("arrowright") || this.input.pressed("arrowdown") ? 1 : 0) - (this.input.pressed("arrowleft") || this.input.pressed("arrowup") ? 1 : 0)
        if (by !== 0) {
          this.ui.moveFocus(by)
          this.audio.press()
        }
      }
    }
    this.input.takeAnyPress()
  }

  /** One of this game's own buttons has the keyboard. */
  private focused(): boolean {
    const at = document.activeElement
    return at !== null && at.tagName === "BUTTON" && this.root.contains(at)
  }

  private retier(name: TierName): void {
    console.warn(`[horde] the frame times moved quality from the ${this.T.name} tier to ${name}`)
    this.T = tier(name)
    this.fx = fxBudget(this.T)
    this.applyTier(this.T)
    this.r.setCapacity(this.T.maxInstances)
    // Entity pools keep their size: shrinking them mid-run would delete the
    // swarm the player is fighting. Only the ornament goes.
    this.resize()
  }

  /* ------------------------------------------------------------------ step */

  private step(rawDt: number): void {
    if (this.dive && this.dive.hush > 0) {
      this.dive.hush -= rawDt
      this.timeScaleTarget = this.dive.hush > 0 ? 0.3 : 1
    }
    const dt = rawDt * this.timeScale
    // Bullet time slows the world, not the diver. That asymmetry *is* the
    // reward for reaching the core.
    const pdt = rawDt * (0.62 + 0.38 * this.timeScale)

    // A first dive waits, after its burst, for the child to find out how to swim.
    if (this.mode === "play" && !this.waits()) this.runT += dt
    const minutes = this.minutes()

    this.movePlayer(pdt)
    this.buildGrid()
    this.updateEnemies(dt, minutes)
    this.fireWeapons(dt)
    this.updateBullets(dt)
    this.updateShocks(dt)
    this.updateGems(dt)
    this.updateParticles(rawDt)
    this.updateNumbers(rawDt)
    this.contact(dt)

    if (this.mode === "play") {
      if (this.play && !this.shoaled && this.runT >= OPENING.at) this.shoal(minutes)
      if (this.play && !this.burst && this.runT >= OPENING.burst) this.openingBurst()
      if (this.sweep > 0) {
        this.sweep -= dt
        for (let k = 0; k < this.G.pool.cap; k++) if (this.G.pool.alive[k] === 1) this.G.pulled[k] = 1
      }
      if (!this.windDown && this.finale <= 0 && !this.waits()) this.director(dt, minutes)
      this.regen(dt)
      this.checkCore()
      if (this.dive && this.finale <= 0) this.waterStep(dt, minutes)
      if (this.carry > 0) this.ripen(dt)
      if (this.finale > 0) {
        this.finale -= rawDt
        if (this.finale <= 0) this.endInLight()
      }
    }
    if (this.mode === "core") this.questTick(rawDt)

    if (this.overcharge > 0) {
      this.overcharge -= dt
      if (this.overcharge <= 0 && !this.play) this.ui.say("SPENT", "", "#8fb6d8")
    }
    if (this.invuln > 0) this.invuln -= dt
    if (this.hurtCd > 0) this.hurtCd -= dt

    this.audio.setIntensity(Math.min(1, minutes / 9 + (this.overcharge > 0 ? 0.3 : 0)))
  }

  private movePlayer(dt: number): void {
    const s = this.build.stats
    const st = this.input.stick
    // The stick is in CSS pixels, where +y is DOWN; the world's +y is UP,
    // because that is what the vertex shaders project. `integrate` owns that
    // change of basis and every input path goes through it — the sign used to
    // be missing here, and the game played like a flight simulator. See
    // `core/motion.ts`.
    const d: Diver = { x: this.px, y: this.py, vx: this.pvx, vy: this.pvy }
    const tides = this.dive?.tides
    integrate(d, st.x, st.y, s.speed, dt, tides?.grip ?? 1)
    if (tides && this.mode === "play") {
      d.x += tides.cx * dt
      d.y += tides.cy * dt
    }
    if (Math.abs(st.x) > 0.12) this.facing = st.x > 0 ? 1 : -1
    this.lean += (Math.max(-0.5, Math.min(0.5, -st.y * 0.6)) - this.lean) * Math.min(1, dt * 10)
    this.px = d.x
    this.py = d.y
    this.pvx = d.vx
    this.pvy = d.vy
    if (st.mag > 0.02) this.pAng = Math.atan2(this.pvy, this.pvx)
    if (this.dive) {
      this.dive.still = st.mag > 0.2 ? 0 : this.dive.still + dt
      if (st.mag > 0.2 && this.dive.lesson) {
        this.dive.lesson = false
        this.swum = true
        this.invuln = Math.max(this.invuln, 1.5)
      }
    }

    // Wake bubbles.
    const little = this.play ? LOOKS[TRAILS.find((x) => x.id === this.deep.trail)?.of ?? ""] : undefined
    if (st.mag > 0.3 && this.rng() < (little ? 0.16 : 0.5)) {
      this.particle(
        this.px - this.pvx * 0.04, this.py - this.pvy * 0.04,
        -this.pvx * 0.12 + (this.rng() - 0.5) * 26, -this.pvy * 0.12 + (this.rng() - 0.5) * 26,
        little ? 0.9 : 0.5, (little ? 10 : 5) + this.rng() * 4, ...this.trailColour(), little ? little.shape : SHAPE.DISC, little ? 0 : 0.3,
      )
    }
  }

  /** The first lesson: the burst has been, and the water waits for a first stroke. */
  private waits(): boolean {
    return this.dive !== null && this.dive.lesson && this.runT >= LESSON_AT
  }

  /** Of eight ways, the one with the fewest creatures in it; of those, the nearest to `angle`. */
  private clearWay(angle: number): number {
    let best = 0
    let least = Number.POSITIVE_INFINITY
    for (let k = 0; k < 8; k++) {
      const way = (k * Math.PI) / 4
      const off = Math.abs(Math.atan2(Math.sin(way - angle), Math.cos(way - angle)))
      let crowd = 0
      for (let i = 0; i < this.E.pool.cap; i++) {
        if (this.E.pool.alive[i] === 0) continue
        const dx = this.E.x[i] - this.px
        const dy = this.E.y[i] - this.py
        const d = Math.hypot(dx, dy)
        if (d < 420 && dx * Math.cos(way) + dy * Math.sin(way) > d * 0.7) crowd += ENEMIES[this.E.type[i]].elite ? 6 : 1
      }
      if (crowd * 10 + off >= least) continue
      least = crowd * 10 + off
      best = way
    }
    return Math.atan2(Math.sin(best), Math.cos(best))
  }

  /** The hand that shows how to swim: early in a first dive, and whenever the diver has lain still a while. */
  private showHand(): void {
    const d = this.dive
    const on = d !== null && this.mode === "play" && this.finale <= 0 && !this.pilot && !this.stressed && (d.lesson ? this.runT > 1 : d.still > STILL_SECONDS)
    let way: number | null = null
    if (on) {
      const g = this.nearGem(this.px, this.py, 900)
      const angle = g >= 0 ? Math.atan2(this.G.y[g] - this.py, this.G.x[g] - this.px) : 0.6
      way = this.clearWay(angle)
    }
    // One way for as long as it is up: a hand that turns with every gem teaches nothing.
    if ((way === null) === (this.teaching === null)) return
    this.teaching = way
    this.ui.setTeach(way)
  }

  private buildGrid(): void {
    const pad = 260
    this.grid.configure(
      this.px - this.halfW - pad, this.py - this.halfH - pad,
      (this.halfW + pad) * 2, (this.halfH + pad) * 2, 46,
    )
    this.grid.build(this.E.pool.cap, this.E.pool.alive, this.E.x, this.E.y)
  }

  /* --------------------------------------------------------------- enemies */

  private updateEnemies(dt: number, minutes: number): void {
    const E = this.E
    const cap = E.pool.cap
    const sScale = speedScale(minutes)
    const far = (this.halfW + this.halfH) * 1.9

    for (let i = 0; i < cap; i++) {
      if (E.pool.alive[i] === 0) continue
      const def = ENEMIES[E.type[i]]
      let dx = this.px - E.x[i]
      let dy = this.py - E.y[i]
      const d2 = dx * dx + dy * dy
      const d = Math.sqrt(d2) || 1

      // Anything that wanders far outside the live region is recycled rather
      // than simulated forever.
      if (d > far) {
        if (!this.dive || !def.elite) { E.pool.kill(i); continue }
        // A guardian is never lost: it comes round again at the edge of the view, as it was.
        const edge = Math.hypot(this.halfW, this.halfH) + E.radius[i] * 1.6
        E.x[i] = this.px - (dx / d) * edge
        E.y[i] = this.py - (dy / d) * edge
        continue
      }

      const spd = def.speed * sScale
      let wx = dx / d
      let wy = dy / d

      switch (def.behaviour) {
        case BEHAVIOUR.DART: {
          E.st[i] -= dt
          if (E.st[i] <= 0) { E.st[i] = 0.9 + this.rng() * 0.8; E.st2[i] = 0.42 }
          if (E.st2[i] > 0) { E.st2[i] -= dt; wx *= 2.1; wy *= 2.1 }
          break
        }
        case BEHAVIOUR.KEEP: {
          const want = 250
          if (d < want) { wx = -wx * 0.9; wy = -wy * 0.9 }
          else if (d < want + 90) { wx = -wy * 0.8; wy = wx * 0.8 }
          E.st[i] -= dt
          if (E.st[i] <= 0 && d < 520) {
            E.st[i] = 2.4 + this.rng() * 1.4
            this.enemyShot(E.x[i], E.y[i], dx / d, dy / d, 8 + minutes * 1.4)
          }
          break
        }
        case BEHAVIOUR.CHARGE: {
          E.st[i] -= dt
          const lurks = def.key === "glimmer"
          if (E.st2[i] > 0) {
            // Committed dash: no steering, which is what makes it dodgeable.
            E.st2[i] -= dt
            E.vx[i] *= 1 - dt * 0.6
            E.vy[i] *= 1 - dt * 0.6
            E.x[i] += E.vx[i] * dt
            E.y[i] += E.vy[i] * dt
            E.rot[i] = Math.atan2(E.vy[i], E.vx[i])
            E.flash[i] = Math.max(E.flash[i], 0.25)
            if (E.hitCd[i] > 0) E.hitCd[i] -= dt
            continue
          }
          if (E.st[i] <= 0 && d < (lurks ? 210 : 460)) {
            E.st[i] = 2.6 + this.rng() * 1.2
            E.st2[i] = lurks ? 0.5 : 0.72
            E.vx[i] = (dx / d) * (lurks ? 520 : 780)
            E.vy[i] = (dy / d) * (lurks ? 520 : 780)
            this.audio.tick()
            for (let k = 0; k < 8; k++) {
              const a = this.rng() * Math.PI * 2
              this.particle(E.x[i], E.y[i], Math.cos(a) * 130, Math.sin(a) * 130, 0.3, 6, 1, 0.4, 0.15, SHAPE.SPARK, 0.5)
            }
          }
          break
        }
        case BEHAVIOUR.ORBIT: {
          const want = 150
          const tang = d < want + 60 ? 1 : 0.25
          const nx = -wy
          const ny = wx
          const pull = (d - want) / want
          wx = nx * tang + wx * pull
          wy = ny * tang + wy * pull
          break
        }
        case BEHAVIOUR.WARDEN: {
          E.st[i] -= dt
          if (E.st[i] <= 0) {
            E.st[i] = 3.6
            const n = 5
            for (let k = 0; k < n; k++) {
              const a = (k / n) * Math.PI * 2 + this.rng()
              this.spawnAt(
                E.x[i] + Math.cos(a) * 60, E.y[i] + Math.sin(a) * 60,
                this.rng() < 0.5 ? E_INDEX.darter : E_INDEX.drifter, minutes,
              )
            }
            this.shock(E.x[i], E.y[i], 130, 0, 0.4, 1, 1.0, 0.78, 0.3, 0)
          }
          break
        }
        case BEHAVIOUR.SIDLE: {
          // Sideways, a little nearer each time.
          const s = Math.sin((this.runT + E.st[i] * 9) * 2.4) > 0 ? 1.25 : -1.25
          const ox = wx
          wx = wx * 0.62 - wy * s
          wy = wy * 0.62 + ox * s
          break
        }
        case BEHAVIOUR.WEAVE: {
          const s = Math.sin((this.runT + E.st[i] * 9) * 4.2) * 1.1
          const ox = wx
          wx = wx - wy * s
          wy = wy + ox * s
          break
        }
        case BEHAVIOUR.PASS: {
          // Its way was set when it came: no steering, and it leaves.
          E.x[i] += E.vx[i] * dt
          E.y[i] += E.vy[i] * dt
          if (E.flash[i] > 0) E.flash[i] = Math.max(0, E.flash[i] - dt * 5.5)
          if (E.hitCd[i] > 0) E.hitCd[i] -= dt
          continue
        }
        case BEHAVIOUR.FLUTTER: {
          // A figure of eight that drifts the diver's way.
          const t = this.runT * 3.1 + E.st[i] * 7
          const s = Math.sin(t) * 1.7
          const on = 0.55 + Math.sin(t * 2) * 0.85
          const ox = wx
          wx = wx * on - wy * s
          wy = wy * on + ox * s
          break
        }
        case BEHAVIOUR.HOP: {
          // Still, gathering itself; then one leap to where the diver was.
          E.st[i] -= dt
          if (E.st2[i] > 0) {
            E.st2[i] -= dt
            wx = Math.cos(E.rot[i])
            wy = Math.sin(E.rot[i])
            const up = Math.sin((Math.max(0, E.st2[i]) / 0.42) * Math.PI)
            E.x[i] += wx * spd * up * dt * 1.15
            E.y[i] += wy * spd * up * dt * 1.15
          } else if (E.st[i] <= 0) {
            E.st[i] = 1.25 + this.rng() * 0.7
            E.st2[i] = 0.42
            E.rot[i] = Math.atan2(dy, dx) + (this.rng() - 0.5) * 0.5
          }
          E.vx[i] *= 1 - Math.min(1, dt * 7)
          E.vy[i] *= 1 - Math.min(1, dt * 7)
          E.x[i] += E.vx[i] * dt
          E.y[i] += E.vy[i] * dt
          if (E.flash[i] > 0) E.flash[i] = Math.max(0, E.flash[i] - dt * 5.5)
          if (E.hitCd[i] > 0) E.hitCd[i] -= dt
          this.breathe(i, dx, dy, d, dt)
          continue
        }
        case BEHAVIOUR.BLINK: {
          E.st[i] -= dt
          if (E.st[i] <= 0) {
            E.st[i] = 3
            const a = Math.atan2(-dy, -dx) + (this.rng() - 0.5) * 1.6
            const near = Math.max(105, d * 0.6)
            E.x[i] = this.px + Math.cos(a) * near
            E.y[i] = this.py + Math.sin(a) * near
          }
          break
        }
        case BEHAVIOUR.THIEF: {
          const at = E.st2[i] > 0 ? -1 : this.nearGem(E.x[i], E.y[i], 420)
          if (E.st2[i] > 0) { wx = -wx; wy = -wy }
          else if (at >= 0) {
            const gx = this.G.x[at] - E.x[i]
            const gy = this.G.y[at] - E.y[i]
            const gd = Math.hypot(gx, gy) || 1
            wx = gx / gd
            wy = gy / gd
            if (gd < 20) {
              E.st2[i] = this.G.value[at]
              this.G.pool.kill(at)
            }
          }
          break
        }
        case BEHAVIOUR.GUARD: {
          if (this.guard(i, def.guard ?? 0, dx, dy, d, dt, minutes)) continue
          break
        }
        default:
          break
      }

      if (!def.elite) this.breathe(i, dx, dy, d, dt)
      const tvx = wx * spd
      const tvy = wy * spd
      const acc = 1 - Math.pow(0.02, dt)
      E.vx[i] += (tvx - E.vx[i]) * acc
      E.vy[i] += (tvy - E.vy[i]) * acc
      E.x[i] += E.vx[i] * dt
      E.y[i] += E.vy[i] * dt
      E.rot[i] += def.spin * dt + (def.behaviour === BEHAVIOUR.DART ? 0 : 0)
      if (def.behaviour === BEHAVIOUR.DART) E.rot[i] = Math.atan2(E.vy[i], E.vx[i]) - Math.PI / 2
      if (E.flash[i] > 0) E.flash[i] = Math.max(0, E.flash[i] - dt * 5.5)
      if (E.hitCd[i] > 0) E.hitCd[i] -= dt
    }

    this.separate(dt)
  }

  /** The horde has to look like a horde: bodies push each other apart. */
  private separate(dt: number): void {
    const E = this.E
    const g = this.grid
    const items = g.items
    const cols = g.cols
    const rows = g.rows
    const budget = this.T.separationBudget
    // Harder in the arcade: a crowd of faces is only a crowd if each can be seen.
    const push = (this.play ? 620 : 260) * dt

    for (let cy = 0; cy < rows; cy++) {
      for (let cx = 0; cx < cols; cx++) {
        const c = cy * cols + cx
        const s0 = g.start(c)
        const e0 = g.end(c)
        if (e0 - s0 === 0) continue
        for (let a = s0; a < e0; a++) {
          const i = items[a]
          let used = 0
          // Same cell, later entries only — every pair is visited once.
          for (let b = a + 1; b < e0 && used < budget; b++) {
            if (this.pair(i, items[b], push)) used++
          }
          // Right, down-left, down, down-right — the standard half-neighbourhood.
          for (let n = 0; n < 4 && used < budget; n++) {
            const nx = cx + (n === 0 ? 1 : n === 1 ? -1 : n === 2 ? 0 : 1)
            const ny = cy + (n === 0 ? 0 : 1)
            if (nx < 0 || nx >= cols || ny >= rows) continue
            const c2 = ny * cols + nx
            const s1 = g.start(c2)
            const e1 = g.end(c2)
            for (let b = s1; b < e1 && used < budget; b++) {
              if (this.pair(i, items[b], push)) used++
            }
          }
        }
      }
    }
    void E
  }

  private pair(i: number, j: number, push: number): boolean {
    const E = this.E
    const dx = E.x[j] - E.x[i]
    const dy = E.y[j] - E.y[i]
    const want = E.radius[i] + E.radius[j]
    const d2 = dx * dx + dy * dy
    if (d2 >= want * want || d2 < 0.0001) return false
    const d = Math.sqrt(d2)
    const overlap = (want - d) / want
    const nx = dx / d
    const ny = dy / d
    const mi = ENEMIES[E.type[i]].massInv
    const mj = ENEMIES[E.type[j]].massInv
    const f = push * overlap
    E.x[i] -= nx * f * mi
    E.y[i] -= ny * f * mi
    E.x[j] += nx * f * mj
    E.y[j] += ny * f * mj
    return true
  }

  /* --------------------------------------------------------------- weapons */

  private fireWeapons(dt: number): void {
    const s = this.build.stats
    const rate = s.ratePct * (this.overcharge > 0 ? 2 : 1)
    const dmgPct = s.dmgPct * (this.overcharge > 0 ? 1.5 : 1)

    for (const w of this.build.weapons) {
      const cd = cooldown(w, rate) / 1000
      w.phase += dt
      switch (w.key) {
        case "splinter": {
          w.t -= dt
          if (w.t > 0) break
          w.t = cd
          const tgt = this.nearest(this.px, this.py, 900)
          const base = tgt >= 0 ? Math.atan2(this.E.y[tgt] - this.py, this.E.x[tgt] - this.px) : this.pAng
          const spread = Math.min(0.62, 0.09 * (w.count - 1))
          for (let k = 0; k < w.count; k++) {
            const a = base + (w.count === 1 ? 0 : (k / (w.count - 1) - 0.5) * 2 * spread)
            this.shot(a, 640, this.dealt(w, dmgPct), w.pierce, 1.5, 0.62, 0.94, 1.0, 9, 0)
          }
          this.feel.kick(-Math.cos(base), -Math.sin(base), 0.7)
          break
        }
        case "swarm": {
          w.t -= dt
          if (w.t > 0) break
          w.t = cd
          for (let k = 0; k < w.count; k++) {
            const a = this.rng() * Math.PI * 2
            this.shot(a, 200 + this.rng() * 90, this.dealt(w, dmgPct), w.pierce, 4.5, 1.0, 0.45, 0.82, 7, 1)
          }
          break
        }
        case "arc": {
          w.t -= dt
          if (w.t > 0) break
          w.t = cd
          this.arc(w.count, this.dealt(w, dmgPct), reach(w, s.areaPct))
          break
        }
        case "pulse": {
          w.t -= dt
          if (w.t > 0) break
          w.t = cd
          this.shock(this.px, this.py, reach(w, s.areaPct), this.dealt(w, dmgPct), 0.42, 1, 0.34, 1.0, 0.86, 340)
          this.audio.tick()
          this.feel.shake(0.1)
          break
        }
        case "spore": {
          w.t -= dt
          if (w.t > 0) break
          w.t = cd
          for (let k = 0; k < w.count; k++) {
            const a = this.rng() * Math.PI * 2
            const dst = 40 + this.rng() * 150
            const i = this.B.pool.spawn()
            if (i < 0) break
            this.B.x[i] = this.px + Math.cos(a) * dst
            this.B.y[i] = this.py + Math.sin(a) * dst
            this.B.vx[i] = 0
            this.B.vy[i] = 0
            this.B.life[i] = 1.5
            this.B.dmg[i] = this.dealt(w, dmgPct)
            this.B.pierce[i] = 1
            this.B.kind[i] = 2
            this.B.crit[i] = 0
            this.B.rot[i] = 0
            this.B.tgt[i] = reach(w, s.areaPct)
            this.B.r[i] = 0.72; this.B.g[i] = 1.0; this.B.b[i] = 0.36
            this.B.size[i] = 11
          }
          break
        }
        case "halo": {
          const rad = reach(w, s.areaPct)
          const spin = w.phase * 2.1
          for (let k = 0; k < w.count; k++) {
            const a = spin + (k / w.count) * Math.PI * 2
            this.meleeHit(
              this.px + Math.cos(a) * rad, this.py + Math.sin(a) * rad,
              21, this.dealt(w, dmgPct), 190,
            )
          }
          break
        }
        case "comet": {
          w.t -= dt
          if (w.t > 0) break
          w.t = cd
          const at = this.nearest(this.px, this.py, 700)
          const base = at >= 0 ? Math.atan2(this.E.y[at] - this.py, this.E.x[at] - this.px) : this.pAng
          for (let k = 0; k < w.count; k++) {
            const i = this.shot(base + (k / w.count) * Math.PI * 2, 430, this.dealt(w, dmgPct), 99, 1.9, ...WEAPON_HUE.comet, reach(w, s.areaPct), 3)
            if (i >= 0) this.B.crit[i] = 0
          }
          this.audio.shot()
          break
        }
        case "wake": {
          w.t -= dt
          if (w.t > 0) break
          w.t = cd
          if (Math.hypot(this.pvx, this.pvy) < 30) break
          const i = this.shot(0, 0, this.dealt(w, dmgPct), 99, 2.2, ...this.trailColour(), reach(w, s.areaPct), 4)
          if (i >= 0) this.B.crit[i] = 0
          break
        }
        case "splash": {
          w.t -= dt
          if (w.t > 0) break
          w.t = cd
          for (let k = 0; k < w.count; k++) {
            const a = this.pAng + (k / Math.max(1, w.count - 1) - 0.5) * 1.1
            this.shot(a, 520 + this.rng() * 90, this.dealt(w, dmgPct), w.pierce, 0.5, ...WEAPON_HUE.splash, 9, 0)
          }
          break
        }
        case "chime":
          break // Rung by gems: see `updateGems`.
        case "lance": {
          w.t -= dt
          if (w.t > 0) break
          w.t = cd
          const len = reach(w, s.areaPct)
          const spin = w.phase * 0.85
          for (let k = 0; k < w.count; k++) {
            const a = spin + (k / w.count) * Math.PI * 2
            const steps = Math.max(6, Math.floor(len / 40))
            for (let t = 1; t <= steps; t++) {
              const d = (t / steps) * len
              this.meleeHit(this.px + Math.cos(a) * d, this.py + Math.sin(a) * d, 26, this.dealt(w, dmgPct), 90)
            }
          }
          break
        }
      }
    }
  }

  private shot(
    ang: number, speed: number, dmg: number, pierce: number, life: number,
    r: number, g: number, b: number, size: number, kind: number,
  ): number {
    const i = this.B.pool.spawn()
    if (i < 0) return -1
    const s = this.build.stats
    const crit = this.rng() * 100 < s.critPct
    this.B.x[i] = this.px
    this.B.y[i] = this.py
    this.B.vx[i] = Math.cos(ang) * speed
    this.B.vy[i] = Math.sin(ang) * speed
    this.B.life[i] = life
    // `damage` doubles a lucky hit. Dynawalla's balance was made with it doubled here as well.
    this.B.dmg[i] = crit && !this.play ? dmg * s.critMul : dmg
    this.B.pierce[i] = pierce
    this.B.kind[i] = kind
    this.B.crit[i] = crit ? 1 : 0
    this.B.rot[i] = ang
    this.B.tgt[i] = -1
    if (this.overcharge > 0) { this.B.r[i] = 1; this.B.g[i] = 0.82; this.B.b[i] = 0.34 }
    else { this.B.r[i] = r; this.B.g[i] = g; this.B.b[i] = b }
    this.B.size[i] = crit ? size * 1.5 : size
    return i
  }

  private enemyShot(x: number, y: number, dx: number, dy: number, dmg: number, speed = 210): void {
    const i = this.EB.pool.spawn()
    if (i < 0) return
    this.EB.x[i] = x
    this.EB.y[i] = y
    this.EB.vx[i] = dx * speed
    this.EB.vy[i] = dy * speed
    this.EB.life[i] = 5
    this.EB.dmg[i] = dmg
    this.EB.size[i] = 9
    this.EB.rot[i] = Math.atan2(dy, dx)
    this.audio.tick()
  }

  private arc(chains: number, dmg: number, range: number): void {
    let fx = this.px
    let fy = this.py
    let last = -1
    for (let c = 0; c < chains; c++) {
      const i = this.nearest(fx, fy, c === 0 ? range : 210, last)
      if (i < 0) break
      const ex = this.E.x[i]
      const ey = this.E.y[i]
      // Draw the bolt as a chain of short-lived sparks along the segment.
      const steps = Math.max(3, Math.floor(Math.hypot(ex - fx, ey - fy) / 26))
      for (let t = 0; t <= steps; t++) {
        const u = t / steps
        const jx = (this.rng() - 0.5) * 24
        const jy = (this.rng() - 0.5) * 24
        this.particle(
          fx + (ex - fx) * u + jx, fy + (ey - fy) * u + jy,
          0, 0, 0.16, 8, 0.76, 0.66, 1.0, SHAPE.SPARK, 0.9,
        )
      }
      this.damage(i, dmg, this.rng() * 100 < this.build.stats.critPct, fx, fy, 60)
      fx = ex
      fy = ey
      last = i
    }
    if (last >= 0) this.audio.hit()
  }

  /** Damage everything inside a radius, respecting the shared contact cooldown. */
  private meleeHit(x: number, y: number, rad: number, dmg: number, knock: number): void {
    const g = this.grid
    const E = this.E
    g.range(x, y, rad + 48, this.range)
    for (let cy = this.range[1]; cy <= this.range[3]; cy++) {
      for (let cx = this.range[0]; cx <= this.range[2]; cx++) {
        const c = cy * g.cols + cx
        for (let k = g.start(c); k < g.end(c); k++) {
          const i = g.items[k]
          if (E.hitCd[i] > 0) continue
          const dx = E.x[i] - x
          const dy = E.y[i] - y
          const rr = rad + E.radius[i]
          if (dx * dx + dy * dy > rr * rr) continue
          E.hitCd[i] = 0.16
          this.damage(i, dmg, this.rng() * 100 < this.build.stats.critPct, x, y, knock)
        }
      }
    }
  }

  private nearest(x: number, y: number, maxR: number, exclude = -1): number {
    const g = this.grid
    const E = this.E
    g.range(x, y, maxR, this.range)
    let best = -1
    let bestD = maxR * maxR
    for (let cy = this.range[1]; cy <= this.range[3]; cy++) {
      for (let cx = this.range[0]; cx <= this.range[2]; cx++) {
        const c = cy * g.cols + cx
        for (let k = g.start(c); k < g.end(c); k++) {
          const i = g.items[k]
          if (i === exclude || this.shut(i)) continue
          const dx = E.x[i] - x
          const dy = E.y[i] - y
          // A guardian that is open draws the light: it seems three times nearer than it is.
          const d2 = (dx * dx + dy * dy) * (ENEMIES[E.type[i]].guard === ROLY || this.opened(i) ? 0.11 : 1)
          if (d2 < bestD) { bestD = d2; best = i }
        }
      }
    }
    return best
  }

  /* --------------------------------------------------------------- bullets */

  private updateBullets(dt: number): void {
    const B = this.B
    const E = this.E
    const g = this.grid
    for (let i = 0; i < B.pool.cap; i++) {
      if (B.pool.alive[i] === 0) continue
      B.life[i] -= dt
      if (B.life[i] <= 0) {
        if (B.kind[i] === 2) {
          // A spore pod blooms when its fuse runs out.
          this.shock(B.x[i], B.y[i], B.tgt[i], B.dmg[i], 0.36, 2, 0.72, 1.0, 0.36, 180)
          this.audio.hit()
        }
        B.pool.kill(i)
        continue
      }

      if (B.kind[i] === 1) {
        // Homing mote: re-acquire when its mark dies.
        if (B.tgt[i] < 0 || E.pool.alive[B.tgt[i]] === 0) B.tgt[i] = this.nearest(B.x[i], B.y[i], 520)
        if (B.tgt[i] >= 0) {
          const dx = E.x[B.tgt[i]] - B.x[i]
          const dy = E.y[B.tgt[i]] - B.y[i]
          const d = Math.hypot(dx, dy) || 1
          const want = 380
          B.vx[i] += ((dx / d) * want - B.vx[i]) * Math.min(1, dt * 5.5)
          B.vy[i] += ((dy / d) * want - B.vy[i]) * Math.min(1, dt * 5.5)
        }
        B.rot[i] = Math.atan2(B.vy[i], B.vx[i])
      }

      if (B.kind[i] !== 2) {
        B.x[i] += B.vx[i] * dt
        B.y[i] += B.vy[i] * dt
      }

      if (B.kind[i] === 2) continue // pods only detonate
      if (B.kind[i] === 3 || B.kind[i] === 4) {
        // A comet goes out, turns, and comes home; a glow lies where it was left.
        if (B.kind[i] === 3 && B.life[i] < 1.35) {
          const dx = this.px - B.x[i]
          const dy = this.py - B.y[i]
          const d = Math.hypot(dx, dy) || 1
          B.vx[i] += ((dx / d) * 560 - B.vx[i]) * Math.min(1, dt * 4)
          B.vy[i] += ((dy / d) * 560 - B.vy[i]) * Math.min(1, dt * 4)
          if (d < 26) { B.pool.kill(i); continue }
        }
        this.meleeHit(B.x[i], B.y[i], B.size[i], B.dmg[i], B.kind[i] === 3 ? 120 : 20)
        continue
      }

      const rad = B.size[i] * 0.9
      g.range(B.x[i], B.y[i], rad + 50, this.range)
      let done = false
      for (let cy = this.range[1]; cy <= this.range[3] && !done; cy++) {
        for (let cx = this.range[0]; cx <= this.range[2] && !done; cx++) {
          const c = cy * g.cols + cx
          for (let k = g.start(c); k < g.end(c); k++) {
            const j = g.items[k]
            const dx = E.x[j] - B.x[i]
            const dy = E.y[j] - B.y[i]
            const rr = rad + E.radius[j]
            if (dx * dx + dy * dy > rr * rr) continue
            this.damage(j, B.dmg[i], B.crit[i] === 1, B.x[i], B.y[i], 150)
            if (--B.pierce[i] <= 0) { B.pool.kill(i); done = true; break }
          }
        }
      }
    }

    // Enemy fire.
    const EB = this.EB
    for (let i = 0; i < EB.pool.cap; i++) {
      if (EB.pool.alive[i] === 0) continue
      EB.life[i] -= dt
      EB.x[i] += EB.vx[i] * dt
      EB.y[i] += EB.vy[i] * dt
      if (EB.life[i] <= 0) { EB.pool.kill(i); continue }
      const dx = EB.x[i] - this.px
      const dy = EB.y[i] - this.py
      if (dx * dx + dy * dy < 22 * 22) {
        this.hurt(EB.dmg[i], shotHarm(EB.dmg[i], this.build.stats.armor) * this.harm())
        EB.pool.kill(i)
      }
    }
  }

  private shock(
    x: number, y: number, rMax: number, dmg: number, life: number, kind: number,
    r: number, g: number, b: number, knock: number,
  ): number {
    const i = this.S.pool.spawn()
    if (i < 0) return i
    this.swept[i]?.clear()
    this.S.x[i] = x
    this.S.y[i] = y
    this.S.r[i] = 6
    this.S.rMax[i] = rMax
    this.S.dmg[i] = dmg
    this.S.life[i] = life
    this.S.max[i] = life
    this.S.kind[i] = kind
    this.S.cr[i] = r
    this.S.cg[i] = g
    this.S.cb[i] = b
    this.S.knock[i] = knock
    return i
  }

  private updateShocks(dt: number): void {
    const S = this.S
    const E = this.E
    const g = this.grid
    for (let i = 0; i < S.pool.cap; i++) {
      if (S.pool.alive[i] === 0) continue
      const prev = S.r[i]
      S.life[i] -= dt
      const u = 1 - Math.max(0, S.life[i]) / S.max[i]
      S.r[i] = S.rMax[i] * (1 - Math.pow(1 - u, 2.6))
      if (S.life[i] <= 0) { S.pool.kill(i); continue }
      if (S.dmg[i] <= 0) continue

      g.range(S.x[i], S.y[i], S.r[i] + 48, this.range)
      for (let cy = this.range[1]; cy <= this.range[3]; cy++) {
        for (let cx = this.range[0]; cx <= this.range[2]; cx++) {
          const c = cy * g.cols + cx
          for (let k = g.start(c); k < g.end(c); k++) {
            const j = g.items[k]
            const dx = E.x[j] - S.x[i]
            const dy = E.y[j] - S.y[i]
            const d = Math.hypot(dx, dy)
            // Only the leading edge of the ring bites, so it reads as a wave.
            if (d > S.r[i] + E.radius[j] || d < prev - E.radius[j] - 10) continue
            // A sun's wave passes once, and reaches everything once, whatever else is touching it.
            const great = this.dive !== null && S.dmg[i] >= 9999
            const swept = this.swept[i]
            if (swept?.has(j) || (!great && E.hitCd[j] > 0)) continue
            if (great) (this.swept[i] ??= new Set()).add(j)
            else E.hitCd[j] = 0.22
            const all = this.dive !== null && S.dmg[i] >= 9999 && ENEMIES[E.type[j]].elite === true
            // A sun or a revive takes a third of a guardian, and the farewell passes it by: it is sent home, not swept away.
            if (all && this.finale > 0) continue
            // A sun is bright enough to open one that is rolled up.
            if (all && this.shut(j)) E.st2[j] = DIZZY_SECONDS
            this.damage(j, all ? E.maxHp[j] / 3 : S.dmg[i], false, S.x[i], S.y[i], S.knock[i])
          }
        }
      }
    }
  }

  /* ---------------------------------------------------------------- damage */

  private damage(i: number, amount: number, crit: boolean, sx: number, sy: number, knock: number): void {
    const E = this.E
    if (E.pool.alive[i] === 0) return
    if (this.shut(i)) {
      // Light glances off. The swarm's own spark says so, and a dull tick.
      if (E.flash[i] < 0.15) {
        E.flash[i] = 0.3
        this.audio.tick()
      }
      return
    }
    const roly = ENEMIES[E.type[i]].guard === ROLY
    const third = E.maxHp[i] / 3
    const floor = roly ? Math.max(0, (Math.ceil(E.hp[i] / third - 1e-4) - 1) * third) : 0
    const full = (crit ? amount * this.build.stats.critMul : amount) * (this.opened(i) ? OPEN_HARM : 1)
    const dmg = roly ? Math.min(full, E.hp[i] - floor) : full
    if (roly && floor > 0 && full >= E.hp[i] - floor) this.rollUp(i)
    // The arcade shows what the hit took, not a wave's nominal 9999.
    const shown = this.play ? Math.min(dmg, Math.max(1, E.hp[i])) : dmg
    E.hp[i] -= dmg
    E.flash[i] = 1

    const dx = E.x[i] - sx
    const dy = E.y[i] - sy
    const d = Math.hypot(dx, dy) || 1
    const mi = ENEMIES[E.type[i]].massInv
    E.vx[i] += (dx / d) * knock * mi
    E.vy[i] += (dy / d) * knock * mi

    this.number(E.x[i], E.y[i] + E.radius[i], Math.round(shown), crit)

    const hard = this.P.pool.n > this.T.maxParticles * 0.8
    const n = hard ? 1 : Math.round((crit ? 7 : 3) * this.T.particleScale)
    for (let k = 0; k < n; k++) {
      const a = Math.atan2(dy, dx) + (this.rng() - 0.5) * 1.5
      const sp = 90 + this.rng() * 190
      this.particle(
        E.x[i], E.y[i], Math.cos(a) * sp, Math.sin(a) * sp, 0.3 + this.rng() * 0.2,
        4 + this.rng() * 4, 1, 1, 1, SHAPE.SPARK, 0.85,
      )
    }
    this.audio.hit()

    if (E.hp[i] <= 0) this.slay(i)
  }

  private slay(i: number): void {
    const E = this.E
    const def = ENEMIES[E.type[i]]
    const x = E.x[i]
    const y = E.y[i]
    const [cr, cg, cb] = def.col
    this.kills++
    if (this.dive) this.woke(i)

    if (def.elite) {
      for (let k = 0; k < Math.round(60 * this.T.particleScale); k++) {
        const a = this.rng() * Math.PI * 2
        const sp = 240 * (0.35 + this.rng())
        this.particle(
          x, y, Math.cos(a) * sp, Math.sin(a) * sp, 0.35 + this.rng() * 0.9, 9 + this.rng() * 6,
          cr, cg, cb, this.rng() < 0.4 ? SHAPE.SPARK : SHAPE.DISC, 0.4, "moment",
        )
      }
    } else {
      // Drawn with the frame's other deaths: see `flushDeaths`.
      this.deaths.push({ x, y, r: cr, g: cg, b: cb, radius: def.radius })
    }
    this.r.stain(x, y, def.radius * (def.elite ? 3.4 : 1.9), cr * 0.16, cg * 0.16, cb * 0.16, def.elite ? 0.5 : 0.16)

    if (def.elite) {
      this.audio.killBig()
      if (this.dive) this.guardianHome(i)
      this.feel.shake(0.5)
      this.feel.stop(70)
      this.feel.punch(0.4)
      this.feel.flash(1, 0.85, 0.5, 0.2)
      this.host.haptic("heavy")
      this.shock(x, y, 320, 0, 0.55, 1, 1, 0.82, 0.32, 0)
      if (!this.dive) this.ui.say("WARDEN FELLED", "THE LIGHT IS YOURS", "#ffd166")
      // The vacuum moment: every gem on the field comes to you at once.
      for (let k = 0; k < this.G.pool.cap; k++) if (this.G.pool.alive[k] === 1) this.G.pulled[k] = 1
      this.dropCore(x, y)
    } else {
      this.audio.kill(1 - Math.min(1, (def.radius - 9) / 18))
      this.feel.shake(0.035)
    }

    // Splitters seed the next wave from their own corpse.
    if (def.behaviour === BEHAVIOUR.SPLIT) {
      for (let k = 0; k < 3; k++) {
        const a = (k / 3) * Math.PI * 2 + this.rng()
        const j = this.spawnAt(x + Math.cos(a) * 26, y + Math.sin(a) * 26, E_INDEX.sporeling, (this.runT * this.pace) / 60)
        if (j >= 0) {
          this.E.vx[j] = Math.cos(a) * 220
          this.E.vy[j] = Math.sin(a) * 220
        }
      }
    }

    if (def.behaviour === BEHAVIOUR.MINE) {
      for (let k = 0; k < 5; k++) {
        const a = (k / 5) * Math.PI * 2 + 0.3
        this.enemyShot(x, y, Math.cos(a), Math.sin(a), 6, 120)
      }
    }
    // A thief still has everything it took.
    this.dropGem(x, y, def.xp + (def.behaviour === BEHAVIOUR.THIEF ? E.st2[i] * 2 : 0))
    E.pool.kill(i)
  }

  /** A shot that lands. Contact is a rate and goes through `contact`. */
  private hurt(amount: number, harm = shotHarm(amount, this.build.stats.armor)): void {
    if (this.invuln > 0 || this.mode !== "play") return
    // Under stress the diver stays in the swarm for as long as frames are timed.
    // And nothing hurts a child who has not yet found out how to swim.
    if (this.stressed) return
    if (this.dive?.lesson) return
    const s = this.build.stats
    s.hp -= harm
    if (this.dive) this.dive.unhurt = this.dive.calm = 0
    if (this.dive?.does === "slide" && this.dive.slide <= -SLIDE_REST) this.slideAway()
    if (this.hurtCd <= 0) {
      this.hurtCd = 0.24
      this.audio.hurt(this.play ? Math.max(0, s.hp / s.maxHp) : 1)
      this.host.haptic("medium")
      this.feel.shake(0.24)
      // A directional kick rather than hitstop: being hurt must never be the
      // slow, emphatic moment.
      this.feel.kick(this.pvx, this.pvy, 2.4)
      this.feel.flash(1, 0.28, 0.4, 0.1, 9)
    }
    this.ui.setLife(s.hp, s.maxHp)
    if (s.hp <= 0) this.die()
  }

  private regen(dt: number): void {
    const s = this.build.stats
    if (s.regenPer10s > 0 && s.hp < s.maxHp) {
      s.hp = Math.min(s.maxHp, s.hp + (s.regenPer10s / 10) * dt)
      this.ui.setLife(s.hp, s.maxHp)
    }
  }

  private contact(dt: number): void {
    const g = this.grid
    const E = this.E
    g.range(this.px, this.py, 70, this.range)
    let touch = 0
    for (let cy = this.range[1]; cy <= this.range[3]; cy++) {
      for (let cx = this.range[0]; cx <= this.range[2]; cx++) {
        const c = cy * g.cols + cx
        for (let k = g.start(c); k < g.end(c); k++) {
          const i = g.items[k]
          const dx = E.x[i] - this.px
          const dy = E.y[i] - this.py
          const rr = 15 + E.radius[i]
          if (dx * dx + dy * dy > rr * rr) continue
          touch += ENEMIES[E.type[i]].dps
        }
      }
    }
    if (touch > 0) this.hurt(touch, contactHarm(touch, dt, this.build.stats.armor) * this.harm())
  }

  /* ------------------------------------------------------------------ gems */

  private dropGem(x: number, y: number, value: number): void {
    const i = this.G.pool.spawn()
    if (i < 0) return
    const a = this.rng() * Math.PI * 2
    this.G.x[i] = x
    this.G.y[i] = y
    this.G.vx[i] = Math.cos(a) * 70
    this.G.vy[i] = Math.sin(a) * 70
    this.G.value[i] = value
    this.G.t[i] = 0
    this.G.pulled[i] = 0
  }

  private updateGems(dt: number): void {
    const G = this.G
    const s = this.build.stats
    const mag = s.magnet
    for (let i = 0; i < G.pool.cap; i++) {
      if (G.pool.alive[i] === 0) continue
      G.t[i] += dt
      const dx = this.px - G.x[i]
      const dy = this.py - G.y[i]
      const d = Math.hypot(dx, dy) || 1
      if (G.pulled[i] === 1 || d < mag) {
        G.pulled[i] = 1
        const pull = 240 + (1 - Math.min(1, d / 420)) * 900
        G.vx[i] += (dx / d) * pull * dt
        G.vy[i] += (dy / d) * pull * dt
      } else {
        G.vx[i] *= 1 - Math.min(1, dt * 3.2)
        G.vy[i] *= 1 - Math.min(1, dt * 3.2)
      }
      const breath = this.dive?.tides.breath ?? 0
      if (breath !== 0) {
        G.x[i] += (dx / d) * breath * 130 * dt
        G.y[i] += (dy / d) * breath * 130 * dt
      }
      G.x[i] += G.vx[i] * dt
      G.y[i] += G.vy[i] * dt
      if (d < 22) {
        this.gain(G.value[i])
        this.audio.pickup()
        if (this.dive) this.gathered()
        for (let k = 0; k < 2; k++) {
          this.particle(G.x[i], G.y[i], (this.rng() - 0.5) * 90, (this.rng() - 0.5) * 90, 0.25, 4, 0.4, 1, 0.86, SHAPE.SPARK, 0.8)
        }
        G.pool.kill(i)
      }
    }
  }

  private gain(v: number): void {
    // The arcade keeps the fraction: a quarter more of 1 is a quarter more.
    this.xp += this.play ? (v * this.build.stats.xpPct) / 100 : Math.max(1, Math.round((v * this.build.stats.xpPct) / 100))
    while (this.xp >= this.xpNeed) {
      this.xp -= this.xpNeed
      this.level++
      this.xpNeed = this.play ? deckXp(this.level) : xpForLevel(this.level)
      // Banked, not opened. A gem collected inside a CORE used to take the
      // screen mid-question and leave the ring of orbs dead for the rest of the
      // run; two levels from one gem used to overwrite the first three cards
      // before they were touched. See `levelup.ts`.
      this.levels.earned()
      this.ui.setLevel(this.level)
    }
    this.ui.setXp(this.xp / this.xpNeed)
  }

  /* -------------------------------------------------------------- particles */

  /**
   * One particle, if the budget allows. `spark`: hits, trails, wakes, which
   * leave the frame's reserve to the deaths. `death`: the deaths' blooms, which
   * may spend the whole frame. `moment`: a once-a-run burst (a revive, an
   * overcharge, a warden), bounded only by the particles alive.
   */
  private particle(
    x: number, y: number, vx: number, vy: number, life: number, size: number,
    r: number, g: number, b: number, shape: number, drag: number,
    budget: "spark" | "death" | "moment" = "spark",
    /** How far the particle is lifted toward white: a hot one blooms. */
    glow = 0.4,
  ): void {
    if (this.P.pool.n >= this.fx.live) return
    if (budget !== "moment") {
      const limit = budget === "death" ? this.fx.perFrame : this.fx.perFrame - this.fx.reserve
      if (this.fxSpent >= limit) return
    }
    this.fxSpent++
    const i = this.P.pool.spawn()
    if (i < 0) return
    const P = this.P
    P.x[i] = x; P.y[i] = y; P.vx[i] = vx; P.vy[i] = vy
    P.life[i] = life; P.max[i] = life; P.size[i] = size
    P.r[i] = r; P.g[i] = g; P.b[i] = b
    P.rot[i] = this.rng() * 6.28
    P.spin[i] = (this.rng() - 0.5) * 9
    P.drag[i] = drag
    P.shape[i] = shape
    P.glow[i] = glow
  }

  /**
   * The frame's ordinary deaths. While the budget covers a spray each, each
   * gets the spray it always had. A pack kill that would overrun it becomes one
   * bloom per cluster: a flash ring, and a spray from the budget that is larger,
   * faster and lifted toward white as the pack grows.
   */
  private flushDeaths(): void {
    const deaths = this.deaths
    if (deaths.length === 0) return
    this.deaths = []
    const each = Math.round(8 * this.T.particleScale)
    const left = Math.max(0, this.fx.perFrame - this.fxSpent)
    if (deaths.length * each <= left) {
      for (const d of deaths) this.deathSpray(d.x, d.y, d.r, d.g, d.b, each, 1, 1)
      return
    }
    const blooms = clusterDeaths(deaths)
    const shares = shareBudget(blooms, left)
    for (let k = 0; k < blooms.length; k++) {
      const b = blooms[k] as (typeof blooms)[number]
      const s = bloomScale(b.count)
      const lift = Math.min(0.5, 0.12 * Math.sqrt(b.count))
      const r = b.r + (1 - b.r) * lift
      const g = b.g + (1 - b.g) * lift
      const bl = b.b + (1 - b.b) * lift
      const share = shares[k] ?? 0
      if (b.count > 1 && share > 0) {
        // The pack's moment: a hot core that the bloom pass carries, and a ring.
        this.particle(b.x, b.y, 0, 0, 0.3, 16 + 12 * Math.sqrt(b.count), r, g, bl, SHAPE.DISC, 0, "death", 0.6 + lift * 0.6)
        this.shock(b.x, b.y, s.ring, 0, 0.34, 1, r, g, bl, 0)
      }
      this.deathSpray(b.x, b.y, r, g, bl, share - (b.count > 1 && share > 0 ? 1 : 0), s.size, s.speed, 0.4 + lift)
    }
  }

  /** The spray one death always had, `n` particles, scaled for a bloom. */
  private deathSpray(x: number, y: number, r: number, g: number, b: number, n: number, size: number, speed: number, glow = 0.4): void {
    for (let k = 0; k < n; k++) {
      const a = this.rng() * Math.PI * 2
      const sp = 110 * speed * (0.35 + this.rng())
      this.particle(
        x, y, Math.cos(a) * sp, Math.sin(a) * sp,
        (0.35 + this.rng() * 0.35) * (size > 1 ? 1.25 : 1),
        (4 + this.rng() * 6) * size,
        r, g, b, this.rng() < 0.4 ? SHAPE.SPARK : SHAPE.DISC, 0.4, "death", glow,
      )
    }
  }

  private updateParticles(dt: number): void {
    const P = this.P
    for (let i = 0; i < P.pool.cap; i++) {
      if (P.pool.alive[i] === 0) continue
      P.life[i] -= dt
      if (P.life[i] <= 0) { P.pool.kill(i); continue }
      const k = 1 - Math.pow(P.drag[i] * 0.02 + 0.0002, dt)
      P.vx[i] -= P.vx[i] * k
      P.vy[i] -= P.vy[i] * k
      P.x[i] += P.vx[i] * dt
      P.y[i] += P.vy[i] * dt
      P.rot[i] += P.spin[i] * dt
    }
  }

  private number(x: number, y: number, value: number, crit: boolean): void {
    // The arcade shows only the lucky ones: the creatures flash, and numbers would bury their faces.
    if (this.play && !crit) return
    if (!crit && this.N.pool.n > this.T.maxNumbers * 0.82) return
    const i = this.N.pool.spawn()
    if (i < 0) return
    const N = this.N
    N.x[i] = x + (this.rng() - 0.5) * 14
    N.y[i] = y
    // `+y` is up. A damage number rises off the hit and falls back — it used to
    // be launched downward and pulled upward, so every hit spat its number into
    // the floor.
    N.vy[i] = crit ? 150 : 96
    N.vx[i] = (this.rng() - 0.5) * 46
    N.life[i] = crit ? 0.95 : 0.62
    N.max[i] = N.life[i]
    N.value[i] = Math.max(1, value)
    N.crit[i] = crit ? 1 : 0
    if (crit) { N.r[i] = 1; N.g[i] = 0.82; N.b[i] = 0.24 }
    else { N.r[i] = 0.86; N.g[i] = 0.96; N.b[i] = 1 }
  }

  private updateNumbers(dt: number): void {
    const N = this.N
    for (let i = 0; i < N.pool.cap; i++) {
      if (N.pool.alive[i] === 0) continue
      N.life[i] -= dt
      if (N.life[i] <= 0) { N.pool.kill(i); continue }
      N.y[i] += N.vy[i] * dt
      N.x[i] += N.vx[i] * dt
      N.vy[i] -= 190 * dt
    }
  }

  /* -------------------------------------------------------------- director */

  private spawnAt(x: number, y: number, type: number, minutes: number): number {
    const i = this.E.pool.spawn()
    if (i < 0) return -1
    const def = ENEMIES[type]
    const E = this.E
    E.x[i] = x
    E.y[i] = y
    E.vx[i] = 0
    E.vy[i] = 0
    E.type[i] = type
    const tough = this.dive?.tough
    E.hp[i] = Math.round(def.hp * (def.guard === undefined ? hpScale(minutes) * (tough?.hp ?? 1) : (def.guard === ROLY ? 1.5 + 0.05 * Math.min(12, (this.dive?.stage.depth ?? 5) - 5) : (tough?.guard ?? 1)) * (this.dive?.mercy.guard ?? 1) + 0.4 * (this.dive?.guards ?? 0)))
    E.maxHp[i] = E.hp[i]
    E.radius[i] = def.radius
    E.flash[i] = 0.6
    E.hitCd[i] = 0
    E.rot[i] = this.rng() * 6.28
    E.st[i] = this.rng() * 2
    E.st2[i] = 0
    if (def.behaviour === BEHAVIOUR.PASS) {
      // Across the water, by way of where the diver is now, more or less.
      const a = Math.atan2(this.py - y, this.px - x) + (this.rng() - 0.5) * 0.7
      E.vx[i] = Math.cos(a) * def.speed
      E.vy[i] = Math.sin(a) * def.speed
      E.rot[i] = a
    }
    E.born[i] = this.runT
    return i
  }

  private spawnRing(count: number, type: number, minutes: number, angle: number, spread: number): void {
    const rad = Math.max(this.halfW, this.halfH) * 1.16
    for (let k = 0; k < count; k++) {
      const a = angle + (count === 1 ? 0 : (k / count - 0.5) * spread)
      const jitter = 1 + (this.rng() - 0.5) * 0.14
      this.spawnAt(this.px + Math.cos(a) * rad * jitter, this.py + Math.sin(a) * rad * jitter, type, minutes)
    }
  }

  private pickType(minutes: number): number {
    if (this.dive) return this.pickCast(minutes)
    let total = 0
    for (const e of ENEMIES) if (minutes >= e.from) total += e.weight
    let r = this.rng() * total
    for (let i = 0; i < ENEMIES.length; i++) {
      if (minutes < ENEMIES[i].from) continue
      r -= ENEMIES[i].weight
      if (r <= 0) return i
    }
    return 0
  }

  private director(dt: number, minutes: number): void {
    const want = this.dive
      ? Math.round(targetPopulation(minutes, this.T.maxEnemies - 40) * (this.stressed ? 1 : 0.7 * this.dive.tough.crowd * (this.rolyIsHere() ? 0.4 : 1)))
      : targetPopulation(minutes, this.T.maxEnemies - 40)
    const deficit = want - this.E.pool.n
    if (this.stressed) {
      // Under stress the water is full from the first frame: the whole deficit
      // at once, ring by ring, each ring its own kind, so the swarm is the late
      // game's mix and not one kind drawn once.
      for (let left = deficit; left > 0; left -= RING) {
        this.spawnRing(Math.min(RING, left), this.pickType(minutes), minutes, this.rng() * Math.PI * 2, 1.1)
      }
    } else if (deficit > 0) {
      this.spawnAcc += dt * (7 + minutes * 5)
      const n = Math.min(Math.floor(this.spawnAcc), deficit, RING)
      if (n > 0) {
        this.spawnAcc -= n
        const a = this.rng() * Math.PI * 2
        const type = this.pickType(minutes)
        this.spawnRing(n, type, minutes, a, 1.1)
      }
    }

    if (this.dive && this.runT >= this.dive.guardAt && !this.stressed) this.guardianComes(minutes)
    if (!this.dive && this.runT >= this.wardenAt) {
      this.wardenAt += Math.max(34, 62 - minutes * 2)
      const a = this.rng() * Math.PI * 2
      this.spawnRing(1, E_INDEX.warden, minutes, a, 0)
      this.ui.say("WARDEN", "SOMETHING BIG IS AWAKE", "#ffd166")
      this.audio.warn()
      this.feel.shake(0.32)
      this.host.haptic("heavy")
    }

    if (this.runT >= this.tideAt) {
      this.tideAt += Math.max(38, 78 - minutes * 2.5)
      const a = this.rng() * Math.PI * 2
      const type = this.dive ? this.pickType(0) : minutes > 5 ? this.pickType(minutes) : E_INDEX.drifter
      this.spawnRing(Math.min(90, 22 + Math.floor(minutes * 7)), type, minutes, a, 0.85)
      if (this.dive) this.ui.say(this.words.say("tide"), kindOf(ENEMIES[type].key)?.many ?? "", "#7fe6ff")
      else this.ui.say("A TIDE", "IT IS COMING FROM ONE SIDE", "#7fe6ff")
      this.audio.warn()
    }

    if (!this.coreLive && this.runT >= this.coreAt) {
      const a = this.rng() * Math.PI * 2
      const d = 300 + this.rng() * 190
      this.dropCore(this.px + Math.cos(a) * d, this.py + Math.sin(a) * d)
    }
  }

  private dropCore(x: number, y: number): void {
    if (this.coreLive) return
    this.coreLive = true
    this.coreX = x
    this.coreY = y
    this.corePhase = 0
    this.coreAt = this.runT + 40
    this.audio.coreOpen()
    if (!this.dive) this.ui.say("A CORE", "SWIM INTO IT", "#ffd166")
    else if (this.dive.cores === 0) this.ui.say("A SUN", "SWIM INTO IT", "#ffd166")
    this.shock(x, y, 260, 0, 0.7, 1, 1, 0.82, 0.34, 0)
  }

  /* ------------------------------------------------------------ the core Q */

  private openQuestion(): void {
    const q = this.curriculum.ask(this.host)
    this.q = q
    this.qAnswered = false
    // The window widens with the arithmetic; it never narrows. Time here is
    // measured, not budgeted.
    this.qTMax = this.curriculum.thinkingSeconds()
    this.qT = this.qTMax
    this.qStart = performance.now()
    this.mode = "core"
    this.timeScaleTarget = 0.15
    this.coreLive = false
    this.audio.duck(0.55, 0.5)
    this.audio.coreOpen()
    this.host.haptic("light")
    this.feel.flash(1, 0.85, 0.45, 0.16)
    this.feel.punch(-0.2)

    const opts = [q.answer, ...q.distractors.slice(0, 2)]
    for (let i = opts.length - 1; i > 0; i--) {
      const j = Math.floor(this.rng() * (i + 1))
      const t = opts[i]; opts[i] = opts[j]; opts[j] = t
    }
    // The ring is laid down HERE, where the CORE was, and it stays there. It
    // used to be recomputed from the diver's position on every frame, which
    // made every answer permanently 172px away however hard the child swam.
    // See `orbs.ts`.
    this.qX = this.px
    this.qY = this.py
    this.orbs = placeOrbs(this.qX, this.qY, opts, q.answer, this.rng() * Math.PI * 2)
  }

  private questTick(dt: number): void {
    this.qT -= dt
    advanceOrbs(this.orbs, dt)
    if (!this.qAnswered) {
      for (const o of this.orbs) {
        if (reached(o, this.px, this.py, this.pvx, this.pvy)) {
          this.answer(o)
          break
        }
      }
    }
    if (!this.qAnswered && this.qT <= 0) this.closeQuestion(null)
  }

  private answer(o: Orb): void {
    if (this.qAnswered || !this.q) return
    this.qAnswered = true
    const ms = performance.now() - this.qStart
    if (!this.bestMs || ms < this.bestMs) this.bestMs = ms
    o.state = o.correct ? 1 : 2
    this.curriculum.answered(this.host, this.q, o.text, o.correct, ms)
    if (!o.correct) for (const other of this.orbs) if (other.correct) other.state = 1

    if (o.correct) {
      this.audio.answerRight()
      this.audio.overcharge()
      this.host.haptic("success")
      this.overcharge = 9
      this.feel.stop(110)
      this.feel.shake(0.72)
      this.feel.punch(0.55)
      this.feel.flash(1, 0.9, 0.55, 0.32, 3.4)
      this.ui.say("OVERCHARGE", "NINE SECONDS OF RUIN", "#ffe08a")
      const big = Math.max(this.halfW, this.halfH) * 1.55
      this.shock(this.px, this.py, big, 9999, 0.85, 1, 1, 0.86, 0.4, 620)
      for (let k = 0; k < Math.round(120 * this.T.particleScale); k++) {
        const a = this.rng() * Math.PI * 2
        const sp = 220 + this.rng() * 780
        this.particle(this.px, this.py, Math.cos(a) * sp, Math.sin(a) * sp, 0.5 + this.rng() * 0.7, 6 + this.rng() * 9, 1, 0.86, 0.42, this.rng() < 0.5 ? SHAPE.SPARK : SHAPE.DISC, 0.5, "moment")
      }
    } else {
      this.audio.answerWrong()
      this.host.haptic("failure")
      this.feel.shake(0.4)
      this.feel.kick(o.x - this.px, o.y - this.py, 3)
      this.feel.flash(0.9, 0.3, 0.5, 0.1, 8)
      this.ui.say("THE SWARM ANSWERS", "THE GOLD ONE WAS THE ONE", "#ff9ab6")
      // The cost is real and it is legible: a pack lands on top of you.
      const minutes = this.runT / 60
      for (let k = 0; k < 9; k++) {
        const a = (k / 9) * Math.PI * 2
        this.spawnAt(this.px + Math.cos(a) * 190, this.py + Math.sin(a) * 190, this.pickType(minutes), minutes)
      }
      for (let k = 0; k < Math.round(40 * this.T.particleScale); k++) {
        const a = this.rng() * Math.PI * 2
        this.particle(o.x, o.y, Math.cos(a) * 260, Math.sin(a) * 260, 0.5, 6, 1, 0.32, 0.5, SHAPE.SPARK, 0.6, "moment")
      }
    }
    // A short beat to read the result, then back to the fight.
    window.setTimeout(() => this.closeQuestion(o), 620)
  }

  private closeQuestion(o: Orb | null): void {
    if (this.mode !== "core") return
    if (!o) {
      this.ui.say("IT CLOSED", "", "#8fb6d8")
      this.audio.tick()
      // Nothing is reported. The child did not answer, so there is no answer to
      // file, and filing an empty one would record them as not knowing a skill
      // they may simply have been slow to reach. See curriculum.ts.
      if (this.q) this.curriculum.expired()
    }
    this.q = null
    this.orbs.length = 0
    this.mode = "play"
    this.timeScaleTarget = 1
  }

  /* -------------------------------------------------------------- level up */

  /**
   * Open the cards for one banked level.
   *
   * Called from the frame loop and from nowhere else — never from inside the
   * physics step, where it used to interrupt a live question. `levelup.ts` says
   * why at length.
   */
  private levelUp(): void {
    this.levelUps++
    this.ui.setLevel(this.level)
    this.audio.levelup()
    this.audio.duck(0.4, 0.4)
    this.host.haptic("success")
    this.feel.flash(0.6, 0.95, 1, 0.22, 4)
    this.feel.punch(0.3)
    this.feel.stop(70)
    this.mode = "levelup"
    this.timeScale = 1
    this.timeScaleTarget = 1

    const minutes = this.minutes()
    this.dealtAt = this.wallT
    this.cards = this.play
      ? deal(this.build, this.ranks, this.rng, 3, minutes, { earned: unlocked(this.progress) })
      : rollCards(this.build, this.rng, 3, minutes)
    this.sealedQ = null
    this.seal = null
    if (this.stressed) {
      this.pickCard(0)
      return
    }
    if (this.levelUps % 3 === 0) {
      if (!this.play) this.sealedQ = this.curriculum.ask(this.host)
      // The arcade: an offer when the host can show a problem, and otherwise a
      // cache to carry, one at a time.
      else if (this.play.offersOpen) this.seal = "offer"
      else if (this.carry < 0) this.seal = "carry"
    }
    if (this.seal) this.report({ name: "seal", kind: this.seal === "offer" ? "chest" : "carry", step: "offered" })
    this.ui.showCards(this.cards, this.seal ? { kind: this.seal } : this.sealedQ, this.level)
  }

  /** The panel has only just come up: a press now was meant for the water. */
  private tooSoon(): boolean {
    return this.play !== null && !this.stressed && !this.pilot && this.wallT - this.dealtAt < CARD_GUARD_SECONDS
  }

  private pickCard(i: number): void {
    const c = this.cards[i]
    if (!c || this.mode !== "levelup") return
    // A press meant for the water, just as the cards came up.
    if (this.tooSoon()) return
    c.apply()
    this.audio.card()
    this.host.haptic("light")
    this.ui.hideCards()
    this.seal = null
    this.ui.say(c.title, c.tag, "#9fe8ff")
    this.feel.punch(0.22)
    this.syncHud()
    this.mode = "play"
    this.lastT = performance.now()
    this.acc = 0
  }

  /**
   * The sealed cache opens: a rare card, at once, and the panel closes on it.
   * Reached by a right answer to the card's own sum, under Dynawalla. The
   * arcade's cache opens in `openSeal`.
   */
  private openCache(): void {
    this.audio.evolve()
    this.host.haptic("success")
    const reward = rollCards(this.build, this.rng, 1, (this.runT * this.pace) / 60, true)[0]
    reward.apply()
    this.feel.flash(1, 0.88, 0.5, 0.28, 3.6)
    this.feel.punch(0.5)
    this.feel.shake(0.4)
    // Tagged with the panel it belongs to. A child who opens the cache and
    // then picks an upgrade inside this beat is already back in play, and a
    // banked level may have opened the NEXT panel by the time this fires —
    // which this would then close without a card being taken.
    // On the game's clock: a host that holds the game holds this too.
    const panel = this.levelUps
    this.after(0.52, () => {
      if (this.levelUps !== panel || this.mode !== "levelup") return
      this.ui.hideCards()
      this.ui.say(reward.title, `${reward.tag} — SEALED CACHE`, "#ffd166")
      this.syncHud()
      this.mode = "play"
      this.lastT = performance.now()
      this.acc = 0
    })
  }

  /** Run `step` after `seconds` of the game's own clock, which a hold stops. */
  private after(seconds: number, step: () => void): void {
    this.due.push({ at: this.wallT + seconds, run: step })
  }

  private runDue(): void {
    if (this.due.length === 0) return
    const now = this.due.filter((d) => d.at <= this.wallT)
    if (now.length === 0) return
    this.due = this.due.filter((d) => d.at > this.wallT)
    for (const d of now) d.run()
  }

  private sealedAnswer(res: { correct: boolean; ms: number; answered: string }): void {
    if (!this.sealedQ) return
    this.curriculum.answered(this.host, this.sealedQ, res.answered, res.correct, res.ms)
    if (res.correct) {
      this.openCache()
    } else {
      this.audio.answerWrong()
      this.host.haptic("failure")
    }
    this.sealedQ = null
  }

  /* ------------------------------------------------------------------ rift */

  private die(): void {
    if (this.mode === "rift" || this.mode === "over") return
    this.build.stats.hp = 0
    this.audio.death()
    this.host.haptic("failure")
    this.feel.shake(0.6)
    this.feel.flash(0.9, 0.35, 0.55, 0.16, 3)
    for (let k = 0; k < Math.round(90 * this.T.particleScale); k++) {
      const a = this.rng() * Math.PI * 2
      const sp = 120 + this.rng() * 420
      this.particle(this.px, this.py, Math.cos(a) * sp, Math.sin(a) * sp, 0.8 + this.rng(), 7, 1, 0.94, 0.7, SHAPE.SPARK, 0.4, "moment")
    }
    if (this.play) {
      this.fall()
      return
    }
    this.mode = "rift"
    this.riftNeeded = this.revives + 1
    this.riftCharges = 0
    this.riftT = 20 + this.riftNeeded * 6
    this.audio.riftOpen()
    this.audio.duck(0.35, 0.8)
    this.nextRiftQuestion()
  }

  private nextRiftQuestion(): void {
    // A rift question is asked of a child who has just died, so it sits one
    // step below what the run has earned. It is still earned, not clocked.
    this.riftQ = this.curriculum.ask(this.host, -1)
    this.ui.showRift(this.riftQ, this.riftCharges, this.riftNeeded)
  }

  private riftAnswer(res: { correct: boolean; ms: number; answered: string }): void {
    if (!this.riftQ) return
    this.curriculum.answered(this.host, this.riftQ, res.answered, res.correct, res.ms)
    if (res.correct) {
      this.riftCharges++
      this.audio.answerRight()
      this.host.haptic("success")
      this.feel.flash(1, 0.9, 0.6, 0.2)
    } else {
      // Progress is never taken away. Time is: the cost is real, and it is
      // the one cost a child can see draining.
      this.riftT = Math.max(1.5, this.riftT - 4)
      this.audio.answerWrong()
      this.host.haptic("failure")
    }
    window.setTimeout(() => {
      if (this.mode !== "rift") return
      if (this.riftCharges >= this.riftNeeded) this.revive()
      else this.nextRiftQuestion()
    }, res.correct ? 480 : 900)
  }

  private riftTick(dt: number): void {
    this.riftT -= dt
    this.ui.setRiftClock(this.riftT / (20 + this.riftNeeded * 6))
    if (this.riftT <= 0) this.over()
  }

  private revive(): void {
    this.revives++
    this.rising = false
    if (this.dive) this.dive.card = null
    this.ui.hideRift()
    this.mode = "play"
    this.lastT = performance.now()
    this.acc = 0
    const s = this.build.stats
    s.hp = s.maxHp
    this.invuln = 3.5
    this.audio.revive()
    this.audio.nova()
    this.host.haptic("success")
    this.feel.stop(140)
    this.feel.shake(0.85)
    this.feel.punch(0.7)
    this.feel.flash(1, 0.95, 0.8, 0.34, 2.6)
    // In the arcade the moment before this said it (`askRevive`).
    if (!this.play) this.ui.say("RISEN", "THE RIFT HELD", "#ffe6a8")
    this.shock(this.px, this.py, Math.max(this.halfW, this.halfH) * 1.7, 9999, 0.9, 1, 1, 0.95, 0.7, 900)
    for (let k = 0; k < Math.round(160 * this.T.particleScale); k++) {
      const a = this.rng() * Math.PI * 2
      const sp = 260 + this.rng() * 900
      this.particle(this.px, this.py, Math.cos(a) * sp, Math.sin(a) * sp, 0.6 + this.rng() * 0.8, 7 + this.rng() * 10, 1, 0.95, 0.75, SHAPE.SPARK, 0.45, "moment")
    }
    this.ui.setLife(s.hp, s.maxHp)
  }

  private over(): void {
    this.mode = "over"
    this.ui.hideRift()
    try {
      this.best = Math.max(this.best, Number(localStorage.getItem("hz.best") || 0))
    } catch { /* storage can be denied; the run still counts */ }
    if (this.runT > this.best) {
      this.best = this.runT
      try {
        localStorage.setItem("hz.best", String(Math.round(this.best)))
      } catch { /* denied storage loses the record between sittings, not within one */ }
    }
    const best = this.best
    const mm = Math.floor(this.runT / 60)
    const ss = Math.floor(this.runT % 60)
    this.ui.showOver(
      [
        { label: "SURVIVED", value: `${mm}:${ss < 10 ? "0" : ""}${ss}` },
        { label: "SLAIN", value: String(this.kills) },
        { label: "LEVEL", value: String(this.level) },
        { label: "ANSWERED", value: `${this.curriculum.solved}/${this.curriculum.answeredCount}` },
        { label: "BEST", value: `${Math.floor(best / 60)}:${String(Math.floor(best % 60)).padStart(2, "0")}` },
      ],
      "THE DARK TOOK YOU",
    )
  }

  private syncHud(): void {
    const s = this.build.stats
    this.ui.setLife(s.hp, s.maxHp)
    this.ui.setLevel(this.level)
    this.ui.setXp(this.xp / this.xpNeed)
    this.ui.setKills(this.kills)
    this.ui.setWeapons(
      this.build.weapons.map((w) =>
        this.play ? w.name : `${w.name} <b>${w.count}×${realDamage(w, s.dmgPct)}</b>`,
      ),
    )
  }

  /* ------------------------------------------------------------------ draw */

  private draw(frame: number): void {
    const zoom = this.feel.zoom
    const hw = this.halfW / zoom
    const hh = this.halfH / zoom

    // Camera leads the diver so you can see where you are going.
    const leadX = this.px + this.pvx * 0.14
    const leadY = this.py + this.pvy * 0.14
    const k = Math.min(1, frame * 7.5)
    this.camX += (leadX - this.camX) * k
    this.camY += (leadY - this.camY) * k
    this.feel.shakeOffset(this.shakeOut, (hw * 2) / Math.max(1, this.r.w), this.wallT)

    const r = this.r
    r.beginFrame(this.camX + this.shakeOut[0] + this.feel.kickX, this.camY + this.shakeOut[1] + this.feel.kickY, hw, hh)

    const minX = this.camX - hw - 90
    const maxX = this.camX + hw + 90
    const minY = this.camY - hh - 90
    const maxY = this.camY + hh + 90
    const t = this.wallT

    /* stains and ground-level shocks first (order is cosmetic under additive) */
    const S = this.S
    for (let i = 0; i < S.pool.cap; i++) {
      if (S.pool.alive[i] === 0) continue
      const u = 1 - S.life[i] / S.max[i]
      const a = (1 - u) * (1 - u) * 0.95
      const rr = S.r[i]
      r.sprite(S.x[i], S.y[i], rr, rr, 0, S.cr[i], S.cg[i], S.cb[i], a, SHAPE.RING, 0.1 + u * 0.16, 0.3)
      if (this.T.halos) r.sprite(S.x[i], S.y[i], rr * 0.96, rr * 0.96, 0, S.cr[i], S.cg[i], S.cb[i], a * 0.18, SHAPE.DISC, 2.4, 0)
    }

    /* gems */
    const G = this.G
    for (let i = 0; i < G.pool.cap; i++) {
      if (G.pool.alive[i] === 0) continue
      const x = G.x[i]
      const y = G.y[i]
      if (x < minX || x > maxX || y < minY || y > maxY) continue
      const big = G.value[i] >= 40
      const sz = (big ? 15 : G.value[i] >= 3 ? 9 : 7) * (this.play ? 1.3 : 1)
      const pulse = 1 + Math.sin(t * 7 + i) * 0.14
      const cr = big ? 1 : 0.34
      const cg = big ? 0.86 : 1
      const cb = big ? 0.36 : 0.86
      if (this.T.halos) r.sprite(x, y, sz * 2.6, sz * 2.6, 0, cr, cg, cb, 0.22, SHAPE.DISC, 1.7, 0)
      r.sprite(x, y, sz * pulse, sz * pulse, t * 2 + i, cr, cg, cb, 1, SHAPE.GEM, 1, 0.3)
    }

    /* enemies */
    if (this.play) {
      this.drawWater(t, hw, hh)
      if (this.mode === "title") this.drawShoal(t)
      else this.drawEnemies(minX, maxX, minY, maxY, t, hw, hh)
    }
    const E = this.E
    for (let i = 0; !this.play && i < E.pool.cap; i++) {
      if (E.pool.alive[i] === 0) continue
      const x = E.x[i]
      const y = E.y[i]
      if (x < minX || x > maxX || y < minY || y > maxY) continue
      const def = ENEMIES[E.type[i]]
      const rad = E.radius[i]
      const f = E.flash[i]
      const [cr, cg, cb] = def.col
      if (this.T.halos) r.sprite(x, y, rad * 2.3, rad * 2.3, 0, cr, cg, cb, 0.20 + f * 0.3, SHAPE.DISC, 1.9, 0)
      r.sprite(x, y, rad, rad, E.rot[i], cr, cg, cb, 0.95, def.shape, 0.15, f * 0.9)
      if (def.elite) {
        const hpf = Math.max(0, E.hp[i] / E.maxHp[i])
        r.sprite(x, y, rad * 1.5, rad * 1.5, t * 1.3, 1, 0.86, 0.4, 0.55, SHAPE.RING, 0.05, 0.2)
        r.sprite(x, y, rad * 1.9, rad * 1.9, -t * 0.9, 1, 0.7, 0.3, 0.34, SHAPE.RING, 0.03, 0)
        // Health as a shrinking arc of light: readable without a bar. It was
        // drawn at `y - rad * 2.2`, and `+y` is up — so a WARDEN's only damage
        // feedback rendered UNDERNEATH it, behind its own body glow, and the
        // game read as though the thing could not be hurt at all. It can: every
        // weapon damages it like anything else. See `damage()`.
        const bar = rad * 1.5
        r.sprite(x, y + rad * 2.2, bar, 4, 0, 0.5, 0.16, 0.2, 0.5, SHAPE.CAPSULE, 0.5, 0)
        r.sprite(x - bar * (1 - hpf), y + rad * 2.2, bar * hpf, 4, 0, 1, 0.5, 0.4, 1, SHAPE.CAPSULE, 0.5, 0.4)
      }
      if (def.behaviour === BEHAVIOUR.CHARGE && E.st2[i] > 0) {
        r.sprite(x, y, rad * 3.4, rad * 1.1, E.rot[i], 1, 0.5, 0.2, 0.5, SHAPE.CAPSULE, 0.35, 0.4)
      }
    }

    /* player bullets */
    const B = this.B
    for (let i = 0; i < B.pool.cap; i++) {
      if (B.pool.alive[i] === 0) continue
      const x = B.x[i]
      const y = B.y[i]
      if (x < minX || x > maxX || y < minY || y > maxY) continue
      const sz = B.size[i]
      if (B.kind[i] === 3) {
        r.sprite(x, y, sz * 2.4, sz * 2.4, 0, B.r[i], B.g[i], B.b[i], 0.35, SHAPE.DISC, 1.5, 0)
        r.sprite(x, y, sz * 1.1, sz * 1.1, t * 6, B.r[i], B.g[i], B.b[i], 1, SHAPE.SPARK, 0.2, 0.5)
        continue
      }
      if (B.kind[i] === 4) {
        r.sprite(x, y, sz * 1.3, sz * 1.3, 0, B.r[i], B.g[i], B.b[i], 0.34 * Math.min(1, B.life[i]), SHAPE.DISC, 0.9, 0.1)
        continue
      }
      if (B.kind[i] === 2) {
        const fuse = 1 - B.life[i] / 1.5
        r.sprite(x, y, sz * (1 + fuse * 1.6), sz * (1 + fuse * 1.6), t * 5, B.r[i], B.g[i], B.b[i], 0.8, SHAPE.RING, 0.2, fuse * 0.6)
        r.sprite(x, y, sz * 2.4, sz * 2.4, 0, B.r[i], B.g[i], B.b[i], 0.2, SHAPE.DISC, 1.8, 0)
      } else {
        r.sprite(x, y, sz * 2.6, sz * 1.7, B.rot[i], B.r[i], B.g[i], B.b[i], 0.9, SHAPE.CAPSULE, 0.34, 0.55)
        r.sprite(x, y, sz * 3.2, sz * 3.2, 0, B.r[i], B.g[i], B.b[i], 0.24, SHAPE.DISC, 1.9, 0)
      }
    }

    /* enemy bullets — a different shape as well as a different colour */
    const EB = this.EB
    for (let i = 0; i < EB.pool.cap; i++) {
      if (EB.pool.alive[i] === 0) continue
      if (this.play) {
        // Round and dark-hearted, with a tail: nothing that hurts is shaped like a gem.
        r.sprite(EB.x[i], EB.y[i], 21, 21, Math.atan2(EB.vy[i], EB.vx[i]), 1, 0.22, 0.42, 1, LOOK.INK, this.reduced ? 0 : t * 2, 0)
        continue
      }
      r.sprite(EB.x[i], EB.y[i], 11, 11, t * 4, 1, 0.34, 0.24, 0.95, SHAPE.SHARD, 0.3, 0.2)
      r.sprite(EB.x[i], EB.y[i], 26, 26, 0, 1, 0.3, 0.2, 0.28, SHAPE.DISC, 1.9, 0)
    }

    /* halo + lance, drawn from the build rather than stored */
    if (this.mode !== "title") this.drawMelee(t)

    /* particles */
    const P = this.P
    for (let i = 0; i < P.pool.cap; i++) {
      if (P.pool.alive[i] === 0) continue
      const u = P.life[i] / P.max[i]
      const sz = P.size[i] * (0.35 + u * 0.65)
      r.sprite(P.x[i], P.y[i], sz, sz, P.rot[i], P.r[i], P.g[i], P.b[i], u * 0.95, P.shape[i], 1.4, P.glow[i] * u)
    }

    /* the core */
    if (this.coreLive) {
      this.corePhase += frame
      const p = this.corePhase
      const pulse = 1 + Math.sin(p * 3.4) * 0.12
      r.sprite(this.coreX, this.coreY, 96 * pulse, 96 * pulse, 0, 1, 0.8, 0.32, 0.28, SHAPE.DISC, 1.6, 0)
      r.sprite(this.coreX, this.coreY, 46 * pulse, 46 * pulse, p * 1.1, 1, 0.84, 0.36, 0.95, SHAPE.RING, 0.09, 0.3)
      r.sprite(this.coreX, this.coreY, 30, 30, -p * 1.7, 1, 0.9, 0.5, 1, SHAPE.SPARK, 0.4, 0.5)
      r.sprite(this.coreX, this.coreY, 70 + Math.sin(p * 2) * 12, 70 + Math.sin(p * 2) * 12, -p * 0.6, 1, 0.78, 0.3, 0.4, SHAPE.RING, 0.03, 0)
      this.drawOffscreenMarker(this.coreX, this.coreY, hw, hh, 1, 0.82, 0.34)
    }

    /* the question */
    if (this.q) {
      const fade = Math.min(1, this.qT * 2)
      // The prompt, the ring and the iris belong to the CORE, not to the diver:
      // the child swims out of the middle of them to reach an answer, and a
      // surface that followed the diver would take the sum along for the ride.
      // `+y` is up, so the sum sits ABOVE the ring — it used to be written at
      // `py - 116`, which put it under the diver's own light.
      //
      // Held inside the view, though. The camera follows the diver, and in
      // landscape there are only ~273 world units above it; a sum anchored 224
      // above a CORE the child has swum below would be off the top of the
      // screen while they were still deciding what it said.
      const promptY = Math.min(this.qY + ORB_RADIUS + 74, this.camY + hh - 62)
      r.text(this.q.prompt, this.qX, promptY, 56, 1, 1, 1, fade)
      const ring = ORB_RADIUS
      r.sprite(this.qX, this.qY, ring, ring, t * 0.4, 1, 0.86, 0.44, 0.30 * fade, SHAPE.RING, 0.012, 0.2)
      // Time as a closing iris, not a number.
      const frac = Math.max(0, this.qT / Math.max(0.001, this.qTMax))
      r.sprite(this.qX, this.qY, ring * (0.35 + frac * 0.62), ring * (0.35 + frac * 0.62), -t * 0.9, 1, 0.7, 0.3, 0.34 * fade, SHAPE.RING, 0.02, 0)
      for (const o of this.orbs) {
        const hot = o.state === 1 ? 1 : 0
        const bad = o.state === 2 ? 1 : 0
        const cr = bad ? 1 : 1
        const cg = bad ? 0.3 : 0.88
        const cb = bad ? 0.45 : 0.45
        const s = 40 + (o.state ? Math.sin(o.t * 22) * 5 : Math.sin(t * 5 + o.ang) * 3)
        r.sprite(o.x, o.y, s * 2.4, s * 2.4, 0, cr, cg, cb, 0.3 + hot * 0.5, SHAPE.DISC, 1.7, hot * 0.5)
        r.sprite(o.x, o.y, s, s, t * 0.8, cr, cg, cb, 0.95, SHAPE.RING, 0.14, hot * 0.7 + bad * 0.3)
        r.text(o.text, o.x, o.y, 38, 1, 1, 1, 1)
      }
    }

    /* damage numbers */
    const N = this.N
    for (let i = 0; i < N.pool.cap; i++) {
      if (N.pool.alive[i] === 0) continue
      const u = N.life[i] / N.max[i]
      const crit = N.crit[i] === 1
      const size = (crit ? 34 : 22) * (1 + (1 - u) * 0.12)
      r.text(String(N.value[i]), N.x[i], N.y[i], size, N.r[i], N.g[i], N.b[i], Math.min(1, u * 1.9))
    }

    /* the diver */
    if (this.play) this.drawDiver(t)
    else this.drawPlayer(t)

    /* the stick */
    if (this.input.stick.active && this.input.stick.touch) this.drawStick(hw, hh)

    const intensity = Math.min(1, this.runT / (this.dive ? 300 : 540))
    const at = this.dive?.water ?? null
    const { deep, glow } = lightAt(this.dive?.stage.water ?? 0, this.dive?.stage.depth ?? 1)
    const hour = { deep, glow }
    r.endFrame({
      time: t,
      intensity,
      flashR: this.feel.flashR,
      flashG: this.feel.flashG,
      flashB: this.feel.flashB,
      flashA: this.feel.flashA,
      aberration: this.T.aberration && !this.reduced
        ? Math.min(0.010, this.feel.trauma * this.feel.trauma * 0.014 + (this.overcharge > 0 ? 0.0018 : 0))
        : 0,
      vignette: (this.dive ? 0.5 : 0.85) - this.scheme * 0.2,
      desat: this.desat,
      bloom: 1 + (this.overcharge > 0 ? 0.42 : 0),
      light: this.scheme,
      ...(at ? { water: { index: WATERS.indexOf(at), ...hour } } : {}),
      dark: this.dive?.tides.rule === "dark" && this.mode !== "title" ? 1 : 0,
    })

    // The arcade shows the host's play clock there instead, from its events.
    if ((this.mode === "play" || this.mode === "core") && this.play?.clock.remaining == null) this.ui.setClock(this.runT)
  }

  private drawMelee(t: number): void {
    const r = this.r
    const s = this.build.stats
    for (const w of this.build.weapons) {
      if (w.key === "halo") {
        const rad = reach(w, s.areaPct)
        const spin = w.phase * 2.1
        r.sprite(this.px, this.py, rad, rad, 0, 1, 0.72, 0.34, 0.16, SHAPE.RING, 0.015, 0)
        for (let k = 0; k < w.count; k++) {
          const a = spin + (k / w.count) * Math.PI * 2
          const x = this.px + Math.cos(a) * rad
          const y = this.py + Math.sin(a) * rad
          r.sprite(x, y, 30, 12, a + Math.PI / 2, 1, 0.75, 0.36, 0.95, SHAPE.SHARD, 0.5, 0.35)
          r.sprite(x, y, 46, 46, 0, 1, 0.7, 0.3, 0.22, SHAPE.DISC, 1.8, 0)
        }
      } else if (w.key === "lance") {
        const len = reach(w, s.areaPct)
        const spin = w.phase * 0.85
        for (let k = 0; k < w.count; k++) {
          const a = spin + (k / w.count) * Math.PI * 2
          const mx = this.px + (Math.cos(a) * len) / 2
          const my = this.py + (Math.sin(a) * len) / 2
          r.sprite(mx, my, len / 2, 16, a, 1, 0.4, 0.34, 0.75, SHAPE.CAPSULE, 0.28, 0.5)
          r.sprite(mx, my, len / 2, 34, a, 1, 0.3, 0.3, 0.2, SHAPE.CAPSULE, 0.5, 0)
        }
        void t
      }
    }
  }

  private drawPlayer(t: number): void {
    const r = this.r
    const oc = this.overcharge > 0
    const inv = this.invuln > 0
    const blink = inv ? 0.55 + Math.sin(t * 30) * 0.4 : 1
    const cr = oc ? 1 : 1
    const cg = oc ? 0.85 : 0.96
    const cb = oc ? 0.4 : 0.78

    if (oc) {
      const p = 1 + Math.sin(t * 9) * 0.1
      r.sprite(this.px, this.py, 150 * p, 150 * p, 0, 1, 0.8, 0.3, 0.22, SHAPE.DISC, 1.5, 0)
      r.sprite(this.px, this.py, 64 * p, 64 * p, -t * 3, 1, 0.86, 0.4, 0.55, SHAPE.RING, 0.05, 0.3)
      r.sprite(this.px, this.py, 92, 92, t * 2, 1, 0.78, 0.32, 0.3, SHAPE.RING, 0.02, 0)
    }
    if (inv) r.sprite(this.px, this.py, 44, 44, -t * 4, 0.6, 0.95, 1, 0.5, SHAPE.RING, 0.06, 0.3)

    r.sprite(this.px, this.py, 60, 60, 0, cr, cg, cb, 0.30 * blink, SHAPE.DISC, 1.5, 0)
    r.sprite(this.px, this.py, 30, 30, t * 1.4, cr, cg, cb, 0.75 * blink, SHAPE.RING, 0.16, 0.4)
    r.sprite(this.px, this.py, 26, 26, -t * 2.2, 1, 1, 1, blink, SHAPE.SPARK, 0.28, 0.55)
  }

  private drawStick(hw: number, hh: number): void {
    const st = this.input.stick
    const r = this.r
    const wpp = (hw * 2) / Math.max(1, this.canvas.clientWidth)
    // Screen y=0 is the world's TOP edge, `camY + hh`. This used to read
    // `camY - hh + originY * hpp`, so the ring drew at the reflected height —
    // the same missing sign that inverted the controls. See `core/motion.ts`.
    const view = {
      camX: this.camX, camY: this.camY, halfW: hw, halfH: hh,
      cssW: this.canvas.clientWidth, cssH: this.canvas.clientHeight,
    }
    const o = worldFromScreen(st.originX, st.originY, view)
    const k = worldFromScreen(st.knobX, st.knobY, view)
    const rad = 62 * wpp
    r.sprite(o.x, o.y, rad, rad, 0, 0.5, 0.85, 1, 0.22, SHAPE.RING, 0.03, 0)
    r.sprite(k.x, k.y, rad * 0.4, rad * 0.4, 0, 0.7, 0.95, 1, 0.5, SHAPE.DISC, 1.2, 0.2)
  }

  private drawOffscreenMarker(x: number, y: number, hw: number, hh: number, r0: number, g0: number, b0: number): void {
    const dx = x - this.camX
    const dy = y - this.camY
    if (Math.abs(dx) < hw * 0.92 && Math.abs(dy) < hh * 0.92) return
    const a = Math.atan2(dy, dx)
    const ex = this.camX + Math.max(-hw * 0.9, Math.min(hw * 0.9, dx))
    const ey = this.camY + Math.max(-hh * 0.9, Math.min(hh * 0.9, dy))
    const pulse = 1 + Math.sin(this.wallT * 6) * 0.2
    this.r.sprite(ex, ey, 26 * pulse, 26 * pulse, a - Math.PI / 2, r0, g0, b0, 0.9, SHAPE.DART, 0.4, 0.4)
    this.r.sprite(ex, ey, 60, 60, 0, r0, g0, b0, 0.2, SHAPE.DISC, 1.7, 0)
  }

  /* ------------------------------------------------------- external events */

  /** Called from the frame loop in `play` mode — kept separate for clarity. */
  checkCore(): void {
    if (!this.coreLive || this.mode !== "play") return
    const dx = this.coreX - this.px
    const dy = this.coreY - this.py
    if (dx * dx + dy * dy < 46 * 46) {
      if (this.play) this.surge()
      else this.openQuestion()
    }
  }


  /** What is on screen now: for measuring, never for play. */
  stats(): { creatures: number; particles: number; tier: TierName; level: number; slain: number; seconds: number } {
    return {
      creatures: this.E.pool.n,
      particles: this.P.pool.n,
      tier: this.T.name,
      level: this.level,
      slain: this.kills,
      seconds: Math.round(this.runT),
    }
  }

  /* ---------------------------------------------------------- the arcade */

  /** What one hit takes. The arcade keeps the fraction, so "+25%" is a quarter more and not a rounding. */
  private dealt(w: Weapon, dmgPct: number): number {
    return this.play ? (w.dmg * dmgPct) / 100 : realDamage(w, dmgPct)
  }

  /** What harm is multiplied by: the depth's, and the sea being gentle. 1 at the first depth. */
  private harm(): number {
    const d = this.dive
    if (!d) return 1
    // A deep dive lets a child find their feet: half the harm at first, all of it by twenty seconds.
    const settling = d.stage.depth > 1 ? Math.min(1, 0.5 + this.runT / 40) : 1
    // The check's own child is not eased: every dive of its is as short as the first.
    return d.tough.harm * settling * (this.pilot ? PILOT_HARM : d.mercy.harm)
  }

  private get deep(): Deep {
    return this.progress.deep ?? freshDeep()
  }

  /** The dive that would begin now: the water chosen on the map, or the next one. */
  private stage(): Stage {
    const cleared = this.deep.cleared
    if (this.water !== null && isOpen(cleared, this.water)) return { water: this.water, depth: (cleared[this.water] ?? 0) + 1 }
    return nextStage(cleared, this.deep.tries)
  }

  private newDive(): Dive {
    const deep = this.deep
    const stage = this.stage()
    const water = WATERS[stage.water] as Water
    const diver = DIVERS.find((d) => d.id === deep.diver) ?? DIVERS[0]!
    const s = this.build.stats
    s.maxHp += diver.life
    s.hp = s.maxHp
    s.speed *= 1 + diver.speed / 100
    s.magnet += diver.pull
    s.critPct += diver.luck
    s.areaPct *= 1 + diver.wide / 100
    return {
      stage, water, tides: new Tides(water.rule, stage.depth, this.rng, stage.depth > CHANGES_AT ? water.also : null), // With OLD ROLY the fight is the hard part: the water round him is never tougher than the fifth depth's.
      tough: toughness(guardianOf(stage) === "roly" ? 5 : stage.depth, stage.water), mercy: mercy(this.progress.deep, stage.water),
      wish: makeWish(stage, deep.wishes, this.lastWish, this.rng), wished: false, cleared: false, guardAt: stage.depth === 1 || guardianOf(stage) === "roly" ? GUARD_FIRST : GUARD_AT, guards: 0,
      lit: {}, gems: 0, cores: 0, burst: 0, bestBurst: 0, burstT: 0, unhurt: 0, bestUnhurt: 0, chimes: 0, clearT: 0, hush: 0, had: this.progress, earned: 0, told: new Set(), card: null,
      calm: 0, open: 0, away: 0, courseX: 0, courseY: 0, lesson: this.progress.runs === 0 && !this.swum && !this.stressed, still: 0, does: diver.does ?? null, slide: -SLIDE_REST, slideX: 0, slideY: 0, pupX: 0, pupY: 0, pupT: 0,
    }
  }

  private trailColour(): [number, number, number] {
    const t = TRAILS.find((x) => x.id === this.deep.trail) ?? TRAILS[0]!
    if (t.id === "rainbow") {
      const h = this.wallT * 2.2
      return [0.6 + 0.4 * Math.sin(h), 0.6 + 0.4 * Math.sin(h + 2.1), 0.6 + 0.4 * Math.sin(h + 4.2)]
    }
    return [...t.col]
  }

  private pickCast(minutes: number): number {
    const d = this.dive as Dive
    // Under stress every kind at once: the most the shader is ever asked for.
    const cast = this.stressed ? WATERS.flatMap((w) => w.cast) : d.water.cast.filter((c) => minutes >= c.from)
    let r = this.rng() * cast.reduce((a, c) => a + c.weight, 0)
    for (const c of cast) {
      r -= c.weight
      if (r <= 0) return E_INDEX[c.key]
    }
    return E_INDEX[(cast[0] ?? d.water.cast[0]!).key]
  }

  private nearGem(x: number, y: number, within: number): number {
    const G = this.G
    let best = -1
    let bd = within * within
    for (let i = 0; i < G.pool.cap; i++) {
      if (G.pool.alive[i] === 0 || G.pulled[i] === 1) continue
      const dx = G.x[i] - x
      const dy = G.y[i] - y
      const d = dx * dx + dy * dy
      if (d < bd) { bd = d; best = i }
    }
    return best
  }

  /** The dive's own clockwork, one step. */
  private waterStep(dt: number, minutes: number): void {
    const d = this.dive as Dive
    this.charm(dt)
    d.slide -= dt
    if (d.slide > 0) {
      const k = d.slide / SLIDE_SECONDS
      this.px += d.slideX * 420 * k * dt
      this.py += d.slideY * 420 * k * dt
    }
    if (d.does === "pup") this.pup(d, dt)
    for (const e of d.tides.update(dt, this.px, this.py)) {
      if (e.kind === "turn") {
        this.audio.turn()
        continue
      }
      if (e.kind === "treasure") {
        this.audio.treasure()
        this.feel.punch(0.25)
        this.shock(e.x, e.y, 190, 0, 0.5, 1, 1, 0.84, 0.4, 0)
        for (let k = 0; k < 14; k++) this.dropGem(e.x, e.y, 2)
        const s = this.build.stats
        s.hp = Math.min(s.maxHp, s.hp + 20)
        this.ui.setLife(s.hp, s.maxHp)
        this.ui.say(this.words.say("treasure"), "", "#ffd166")
        continue
      }
      this.audio.vent()
      const ring = this.shock(e.x, e.y, e.r, 30 * hpScale(minutes), 0.4, 1, 1, 0.62, 0.25, 160)
      // The floor does not send a guardian home. That is for the diver's light.
      if (ring >= 0) for (let i = 0; i < this.E.pool.cap; i++) if (this.E.pool.alive[i] === 1 && ENEMIES[this.E.type[i]].guard !== undefined) (this.swept[ring] ??= new Set()).add(i)
      for (let k = 0; k < 12; k++) {
        const a = this.rng() * Math.PI * 2
        this.particle(e.x, e.y, Math.cos(a) * 190, Math.sin(a) * 190, 0.5, 8, 1, 0.6, 0.25, SHAPE.DISC, 0.4, "moment")
      }
      if (Math.hypot(e.x - this.px, e.y - this.py) < e.r) this.hurt(14, shotHarm(14, this.build.stats.armor) * this.harm())
    }
    d.burstT -= dt
    d.clearT -= dt
    if (d.burstT <= 0) d.burst = 0
    if (!d.wished) {
      const have = wishAt(d.wish, this.doings())
      this.ui.setWish(d.wish.says, have, d.wish.goal)
      if (have >= d.wish.goal) {
        d.wished = true
        this.keepDive(false)
        this.audio.wish()
        this.ui.say(this.words.say("granted"), d.wish.says, "#ffe08a")
      }
    }
  }

  /** PIP is bumped: away from the thick of it on his front, and nothing touches him as he goes. */
  private slideAway(): void {
    const d = this.dive as Dive
    let x = 0
    let y = 0
    for (let i = 0; i < this.E.pool.cap; i++) {
      if (this.E.pool.alive[i] === 0) continue
      const ex = this.px - this.E.x[i]
      const ey = this.py - this.E.y[i]
      const far = Math.hypot(ex, ey) || 1
      if (far > 200) continue
      x += ex / (far * far)
      y += ey / (far * far)
    }
    const m = Math.hypot(x, y)
    d.slide = SLIDE_SECONDS
    d.slideX = m > 1e-4 ? x / m : this.facing
    d.slideY = m > 1e-4 ? y / m : 0
    this.invuln = Math.max(this.invuln, SLIDE_SECONDS)
    this.audio.dive()
  }

  /** The little one keeps to its mother's wake, darts at what comes near her, and wakes it. */
  private pup(d: Dive, dt: number): void {
    const s = this.build.stats
    const at = this.nearest(this.px, this.py, 170)
    const tx = at >= 0 ? this.E.x[at] : this.px - this.facing * 46
    const ty = at >= 0 ? this.E.y[at] : this.py - 14
    const k = Math.min(1, dt * (at >= 0 ? 5 : 3.4))
    if (Math.hypot(d.pupX - this.px, d.pupY - this.py) > 420) { d.pupX = this.px; d.pupY = this.py }
    d.pupX += (tx - d.pupX) * k
    d.pupY += (ty - d.pupY) * k
    // Its own time between nudges: sharing the lights' would take hits from them.
    d.pupT -= dt
    if (d.pupT > 0) return
    const near = this.nearest(d.pupX, d.pupY, 80)
    if (near < 0 || Math.hypot(this.E.x[near] - d.pupX, this.E.y[near] - d.pupY) > 15 + this.E.radius[near]) return
    d.pupT = 0.16
    this.damage(near, (5 * s.dmgPct) / 100, false, d.pupX, d.pupY, 60)
  }

  private doings(): Doings {
    const d = this.dive as Dive
    return { lit: d.lit, gems: d.gems, cores: d.cores, level: this.level, weapons: this.build.weapons.length, bestBurst: d.bestBurst, cleared: d.cleared, bestUnhurt: d.bestUnhurt }
  }

  private woke(i: number): void {
    const d = this.dive as Dive
    const key = ENEMIES[this.E.type[i]].key
    d.lit[key] = (d.lit[key] ?? 0) + 1
    // Those woken within a breath of each other are one burst. The opening ring is the dive's gift, not the child's.
    if (this.runT > OPENING.burst + 0.9) d.burst++
    d.burstT = 0.35
    d.bestBurst = Math.max(d.bestBurst, d.burst)
    d.unhurt++
    d.bestUnhurt = Math.max(d.bestUnhurt, d.unhurt)
  }

  private gathered(): void {
    const d = this.dive as Dive
    d.gems++
    const w = this.build.has("chime")
    if (!w || ++d.chimes < 9) return
    d.chimes = 0
    const s = this.build.stats
    this.shock(this.px, this.py, reach(w, s.areaPct), this.dealt(w, s.dmgPct * (this.overcharge > 0 ? 1.5 : 1)), 0.4, 1, ...WEAPON_HUE.chime, 90)
    this.audio.chime()
  }

  private guardianComes(minutes: number): void {
    const d = this.dive as Dive
    const own = d.guards === 0
    const open = WATERS.filter((_, i) => isOpen(this.deep.cleared, i))
    const key = own ? guardianOf(d.stage) : (open[Math.floor(this.rng() * open.length)] ?? d.water).guardian
    d.guardAt = Number.POSITIVE_INFINITY
    this.spawnRing(1, E_INDEX[key], minutes, this.rng() * Math.PI * 2, 0)
    d.guards++
    this.ui.say(kindOf(key)?.name ?? "", own ? "GUARDS THIS WATER" : "HAS COME TO VISIT", "#ffd166")
    this.audio.guardian()
    // Its flourish leads the music there by itself: if this is danger, the next frame says so.
    this.mood = "guardian"
    d.hush = 1.2
    this.feel.shake(0.32)
  }

  private guardianHome(i: number): void {
    const d = this.dive as Dive
    const name = kindOf(ENEMIES[this.E.type[i]].key)?.name ?? ""
    const first = !d.cleared
    d.cleared = true
    d.guardAt = this.runT + GUARD_AGAIN
    this.ui.say(first ? this.words.say("clear") : name, first ? `${name} ${this.words.say("home")}` : this.words.say("home"), "#ffd166")
    if (first) {
      d.clearT = 6
      this.keepDive(false)
      this.audio.cleared()
    }
  }

  /**
   * OLD ROLY. Rolled up (`st2` at 0) it goes round the diver in a closing
   * spiral, and light bounces off it. Then it is dizzy: it stops, opens, and
   * can be woken, by a third at most before it rolls up again (`damage`).
   */
  private roll(i: number, dx: number, dy: number, d: number, dt: number): boolean {
    const E = this.E
    if (E.flash[i] > 0) E.flash[i] = Math.max(0, E.flash[i] - dt * 5.5)
    if (E.hitCd[i] > 0) E.hitCd[i] -= dt
    if (E.st2[i] > 0) {
      E.st2[i] -= dt
      E.vx[i] *= 1 - Math.min(1, dt * 6)
      E.vy[i] *= 1 - Math.min(1, dt * 6)
      if (E.st2[i] <= 0) this.rollUp(i)
    } else {
      if (d < 420) E.st[i] -= dt
      // From wide to near as the roll goes on, never through the diver.
      const want = 120 + 150 * Math.max(0, E.st[i] / ROLL_SECONDS)
      const inward = Math.max(-1, Math.min(1, (d - want) / 90))
      const speed = d > 420 ? 230 : 265
      const k = Math.min(1, dt * 5)
      E.vx[i] += (((-dy / d) * (1 - Math.abs(inward) * 0.6) + (dx / d) * inward) * speed - E.vx[i]) * k
      E.vy[i] += (((dx / d) * (1 - Math.abs(inward) * 0.6) + (dy / d) * inward) * speed - E.vy[i]) * k
      if (E.st[i] <= 0) {
        E.st2[i] = DIZZY_SECONDS
        this.audio.turn()
        this.shock(E.x[i], E.y[i], 110, 0, 0.4, 1, 0.9, 0.8, 1, 0)
      }
    }
    E.x[i] += E.vx[i] * dt
    E.y[i] += E.vy[i] * dt
    return true
  }

  /** The MOON POOL draws every creature in toward the diver, and lets it go. */
  private breathe(i: number, dx: number, dy: number, d: number, dt: number): void {
    const b = this.dive?.tides.breath ?? 0
    if (b === 0) return
    this.E.x[i] += (dx / d) * b * 52 * dt
    this.E.y[i] += (dy / d) * b * 52 * dt
  }

  /** The swarm gives OLD ROLY room: while he rolls, fewer come. */
  private rolyIsHere(): boolean {
    const d = this.dive
    return d !== null && !d.cleared && d.guardAt === Number.POSITIVE_INFINITY && guardianOf(d.stage) === "roly"
  }

  private rollUp(i: number): void {
    this.E.st2[i] = 0
    this.E.st[i] = ROLL_SECONDS
  }

  /** Rolled up: nothing reaches it, and nothing aims at it. */
  private shut(i: number): boolean {
    return ENEMIES[this.E.type[i]].guard === ROLY && this.E.st2[i] <= 0
  }

  /** A guardian who has seen the diver dodge for a while opens to the light. OLD ROLY has a way of his own. */
  private opened(i: number): boolean {
    const how = ENEMIES[this.E.type[i]].guard
    return how !== undefined && how !== ROLY && (this.dive?.open ?? 0) > 0
  }

  /** Near a guardian and unhurt: it grows curious, and opens. Far away it never does. */
  private charm(dt: number): void {
    const d = this.dive as Dive
    const k = Math.min(1, dt / 5) / this.build.stats.speed
    d.courseX += this.pvx * k - d.courseX * Math.min(1, dt / 5)
    d.courseY += this.pvy * k - d.courseY * Math.min(1, dt / 5)
    if (d.open > 0) {
      d.open -= dt
      return
    }
    let who = -1
    for (let i = 0; i < this.E.pool.cap && who < 0; i++) {
      if (this.E.pool.alive[i] === 0) continue
      const how = ENEMIES[this.E.type[i]].guard
      if (how !== undefined && how !== ROLY && Math.hypot(this.E.x[i] - this.px, this.E.y[i] - this.py) < CHARM_NEAR) who = i
    }
    // Lying still is not dodging, and nor is swimming away.
    if (who < 0 || d.still > 0.4 || d.away > 0.6) return
    d.calm += dt
    if (d.calm < CHARM_SECONDS) return
    d.calm = 0
    d.open = OPEN_SECONDS
    this.audio.turn()
    this.shock(this.E.x[who], this.E.y[who], 130, 0, 0.5, 1, 1, 0.9, 0.55, 0)
  }

  /** A guardian's turn. `true` when it has moved itself this step. */
  private guard(i: number, how: number, dx: number, dy: number, d: number, dt: number, minutes: number): boolean {
    const E = this.E
    const cool = () => {
      if (E.flash[i] > 0) E.flash[i] = Math.max(0, E.flash[i] - dt * 5.5)
      if (E.hitCd[i] > 0) E.hitCd[i] -= dt
    }
    if (how === ROLY) return this.roll(i, dx, dy, d, dt)
    // It came to meet the diver: left behind, it hurries until it is in sight again, and no nearer.
    // After one who only swims straight away it does not go.
    const dive = this.dive
    if (dive) dive.away += ((this.pvx * dx + this.pvy * dy) / (d * this.build.stats.speed) - dive.away) * Math.min(1, dt / 5)
    const follows = how === 2 ? INKWELL_FOLLOWS : GUARD_FOLLOWS
    if (d > follows) {
      const hurry = Math.min(1, (d - follows) / 160) * this.build.stats.speed * Math.min(1, Math.max(0, (0.85 - (dive?.away ?? 0)) * 3))
      E.x[i] += (dx / d) * hurry * dt
      E.y[i] += (dy / d) * hurry * dt
    }
    if (how === 6 && E.st2[i] > 0) {
      // MOONCALF: one long breath draws the diver in; then out it comes, in bubbles.
      E.st2[i] -= dt
      if (d > E.radius[i] * 2.4) {
        this.px -= (dx / d) * 74 * dt
        this.py -= (dy / d) * 74 * dt
      }
      E.flash[i] = 0.2 + 0.2 * Math.sin(this.runT * 9)
      if (E.hitCd[i] > 0) E.hitCd[i] -= dt
      if (E.st2[i] <= 0) {
        E.flash[i] = 0
        this.audio.vent()
        for (let k = 0; k < 12; k++) {
          const a = (k / 12) * Math.PI * 2 + this.runT
          this.enemyShot(E.x[i], E.y[i], Math.cos(a), Math.sin(a), 9, 125)
        }
      }
      return true
    }
    if (E.st2[i] > 0) {
      // Drawing itself up (still, and shining), then going, straight.
      E.st2[i] -= dt
      if (E.st2[i] > 0.75) {
        E.flash[i] = 0.35 + 0.35 * Math.sin(this.runT * 24)
        const at = Math.atan2(dy, dx)
        // One who has long swum a single course is not steering: THE GREAT SAIL does not keep up with that.
        const speed = how === 4 ? 620 * (1 - 0.75 * Math.min(1, Math.max(0, (Math.hypot(dive?.courseX ?? 0, dive?.courseY ?? 0) - 0.55) * 4))) : 520
        E.vx[i] = Math.cos(at) * speed
        E.vy[i] = Math.sin(at) * speed
        E.rot[i] = at
      } else {
        E.x[i] += E.vx[i] * dt
        E.y[i] += E.vy[i] * dt
      }
      if (E.hitCd[i] > 0) E.hitCd[i] -= dt
      return true
    }
    E.st[i] -= dt
    if (E.st[i] > 0 || d > 620) return false
    const family = (n: number, key: string) => {
      for (let k = 0; k < n; k++) {
        const a = (k / n) * Math.PI * 2 + this.rng()
        this.spawnAt(E.x[i] + Math.cos(a) * 64, E.y[i] + Math.sin(a) * 64, E_INDEX[key], minutes)
      }
      this.shock(E.x[i], E.y[i], 130, 0, 0.4, 1, 1.0, 0.78, 0.3, 0)
    }
    switch (how) {
      case 0:
        E.st[i] = 4.4
        family(5, "drifter")
        break
      case 1:
        E.st[i] = 2.6
        E.st2[i] = 1.55
        break
      case 2:
        E.st[i] = 3.2
        for (let k = 0; k < 9; k++) {
          const a = (k / 9) * Math.PI * 2 + this.runT
          this.enemyShot(E.x[i], E.y[i], Math.cos(a), Math.sin(a), 10, 150)
        }
        break
      case 3:
        E.st[i] = 4
        this.dive?.tides.vents.push({ x: E.x[i], y: E.y[i], t: 1.2, r: 165 })
        break
      case 4:
        E.st[i] = 2.2
        E.st2[i] = 1.6
        family(2, "prick")
        break
      case 6:
        E.st[i] = 3.2
        E.st2[i] = 2.2
        this.audio.turn()
        break
      default:
        E.st[i] = 3.4
        E.st2[i] = this.rng() < 0.5 ? 1.45 : 0
        if (E.st2[i] === 0) family(3, "glimmer")
    }
    cool()
    return false
  }

  /** On the title, the sea behind it is the one the next dive goes to. */
  private atTitle(): void {
    if (this.mode !== "title") return
    this.reset()
    this.shoalOn()
  }

  /** Creatures behind the title: this water's own, going about their day. */
  private shoalOn(): void {
    const cast = (WATERS[this.stage().water] as Water).cast
    this.shoalers = Array.from({ length: 13 }, (_, k) => {
      const type = E_INDEX[cast[k % cast.length]!.key]
      const right = this.rng() < 0.5 ? 1 : -1
      return {
        type, x: (this.rng() * 2 - 1) * this.halfW * 1.2, y: (this.rng() * 2 - 1) * this.halfH * 1.05,
        vx: right * (14 + this.rng() * 24), vy: (this.rng() - 0.5) * 8, phase: this.rng() * 20, size: 1.1 + this.rng() * 0.8,
      }
    })
  }

  private shoalStep(dt: number): void {
    if (this.reduced) return
    for (const f of this.shoalers) {
      f.x += f.vx * dt
      f.y += f.vy * dt
      if (Math.abs(f.x) > this.halfW * 1.3) { f.x = -Math.sign(f.vx) * this.halfW * 1.28; f.y = (this.rng() * 2 - 1) * this.halfH }
    }
  }

  /** One creature, facing the way it goes. `lean` tips a side-on one. */
  private creature(key: string, x: number, y: number, r: number, vx: number, vy: number, phase: number, flash: number, alpha: number, col: readonly number[]): void {
    const look = LOOKS[key] ?? LOOKS["drifter"]!
    const back = look.turn === "side" && vx < 0
    const rot = look.turn === "spin" ? Math.atan2(vy, vx)
      : look.turn === "side" ? Math.max(-0.7, Math.min(0.7, Math.atan2(vy, Math.abs(vx) + 1))) * (back ? -1 : 1)
      : Math.max(-0.25, Math.min(0.25, -vx * 0.002))
    const size = r * look.size
    this.r.sprite(x, y, back ? -size : size, size, rot, col[0] as number, col[1] as number, col[2] as number, alpha, look.shape, this.reduced ? 0 : phase, flash)
  }

  private drawShoal(t: number): void {
    for (const f of this.shoalers) {
      const def = ENEMIES[f.type]
      this.creature(def.key, f.x, f.y + Math.sin(t * 0.9 + f.phase) * 6, def.radius * f.size, f.vx, f.vy, t * 1.6 + f.phase, 0, 1, def.col)
    }
  }

  private drawEnemies(minX: number, maxX: number, minY: number, maxY: number, t: number, hw: number, hh: number): void {
    const E = this.E
    const r = this.r
    for (let i = 0; i < E.pool.cap; i++) {
      if (E.pool.alive[i] === 0) continue
      const x = E.x[i]
      const y = E.y[i]
      const def = ENEMIES[E.type[i]]
      if (def.elite) this.drawOffscreenMarker(x, y, hw, hh, 1, 0.55, 0.35)
      if (x < minX || x > maxX || y < minY || y > maxY) continue
      const rad = E.radius[i]
      const going = def.behaviour === BEHAVIOUR.CHARGE && E.st2[i] > 0
      const swell = def.key === "bellows" ? 1 + 0.22 * Math.max(0, 1 - E.st[i]) : 1
      let alpha = 1
      if (def.behaviour === BEHAVIOUR.BLINK) alpha = Math.min(1, Math.max(0.12, Math.min(E.st[i], 3 - E.st[i]) / 0.35))
      // Which way it looks: the way it swims, or at the diver when it hardly moves.
      const vx = Math.abs(E.vx[i]) > 6 ? E.vx[i] : this.px - x
      if (going) r.sprite(x, y, rad * 3, rad * 0.9, Math.atan2(E.vy[i], E.vx[i]), 1, 0.7, 0.3, 0.45, SHAPE.CAPSULE, 0.35, 0.4)
      if (this.opened(i)) {
        // Open: a warm light behind it, and a ring that draws in.
        const k = ((this.dive?.open ?? 0) * 0.9) % 1
        r.sprite(x, y, rad * 3.1, rad * 3.1, 0, 1, 0.86, 0.45, 0.5, SHAPE.DISC, 1.2, 0.2)
        r.sprite(x, y, rad * (1.3 + 1.2 * k), rad * (1.3 + 1.2 * k), 0, 1, 0.92, 0.6, 0.8 * (1 - k), SHAPE.RING, 0.07, 0.2)
      }
      this.creature(this.shut(i) ? "roly-shut" : def.key, x, y, rad * swell, vx, E.vy[i], t * 5 + i * 1.7, E.flash[i] * 0.7, alpha, def.col)
      if (def.behaviour === BEHAVIOUR.THIEF && E.st2[i] > 0) r.sprite(x, y + rad * 1.5, 9, 9, t * 2, 0.34, 1, 0.86, 1, SHAPE.GEM, 1, 0.3)
      if (def.elite) {
        const size = rad * (LOOKS[def.key]?.size ?? 1.4)
        r.sprite(x, y + size * 0.98, size * 0.42, size * 0.30, 0, 1, 0.80, 0.25, 1, LOOK.CROWN, 0, 0)
        const left = Math.max(0, E.hp[i] / E.maxHp[i])
        const bar = rad * 1.5
        r.sprite(x, y + size * 1.42, bar, 6, 0, 0.16, 0.07, 0.10, 0.9, SHAPE.CAPSULE, 0.5, 0)
        r.sprite(x - bar * (1 - left), y + size * 1.42, bar * left, 5, 0, 1, 0.72, 0.3, 1, SHAPE.CAPSULE, 0.5, 0.3)
      }
    }
  }

  /** The water's own things: rings on the floor, a chest, the current's streaks. */
  private drawWater(t: number, hw: number, hh: number): void {
    const d = this.dive
    if (!d || this.mode === "title") return
    const r = this.r
    for (const v of d.tides.vents) {
      const k = 1 - Math.max(0, v.t) / 1.3
      r.sprite(v.x, v.y, v.r, v.r, 0, 1, 0.45, 0.15, 0.75, SHAPE.RING, 0.05, 0.1)
      r.sprite(v.x, v.y, v.r * k, v.r * k, 0, 1, 0.62, 0.22, 0.5, SHAPE.DISC, 0.7, 0.1)
    }
    const c = d.tides.chest
    if (c) {
      r.sprite(c.x, c.y, 80, 80, 0, 1, 0.8, 0.3, 0.3 + 0.08 * Math.sin(t * 3), SHAPE.DISC, 1.5, 0)
      r.sprite(c.x, c.y, 34, 34, 0, 0.72, 0.42, 0.18, 1, LOOK.CHEST, t, 0)
      this.drawOffscreenMarker(c.x, c.y, hw, hh, 1, 0.8, 0.34)
    }
    if (d.tides.has("breath") && this.reduced && this.mode === "play") {
      // Held still for less motion: one ring that brightens on the breath in, and goes dim on the breath out.
      r.sprite(this.px, this.py, 210, 210, 0, 0.86, 0.84, 1, 0.1 + 0.22 * (1 + d.tides.breath), SHAPE.RING, 0.03, 0.1)
    }
    if (d.tides.has("breath") && !this.reduced && this.mode === "play") {
      // Rings closing on the diver as it breathes in, opening as it breathes out.
      const b = d.tides.breath
      for (let k = 0; k < 3; k++) {
        const at = (((k / 3 + (b > 0 ? 1 - (t * 0.22) % 1 : (t * 0.22) % 1)) % 1) + 1) % 1
        r.sprite(this.px, this.py, 90 + at * 300, 90 + at * 300, 0, 0.86, 0.84, 1, 0.3 * Math.abs(b) * (1 - at), SHAPE.RING, 0.02, 0.1)
      }
    }
    if (d.tides.has("current") && !this.reduced && this.mode === "play") {
      const speed = Math.hypot(d.tides.cx, d.tides.cy)
      const a = Math.atan2(d.tides.cy, d.tides.cx)
      for (let k = 0; k < 16; k++) {
        const along = ((k * 0.618 + (t * speed) / 420) % 1) * 2 - 1
        const across = ((k * 0.377) % 1) * 2 - 1
        const x = this.camX + Math.cos(a) * along * hw * 1.4 - Math.sin(a) * across * hh * 1.2
        const y = this.camY + Math.sin(a) * along * hw * 1.4 + Math.cos(a) * across * hh * 1.2
        r.sprite(x, y, 30, 2.4, a, 0.7, 1, 0.8, 0.34 * (1 - along * along), SHAPE.CAPSULE, 0.4, 0)
      }
    }
  }

  private drawDiver(t: number): void {
    const r = this.r
    const title = this.mode === "title"
    const shine = this.overcharge > 0
    const id = this.deep.diver
    const size = title ? Math.min(46, this.halfH * 0.15) : 25
    const blink = this.invuln > 0 && !title && !this.reduced ? 0.7 + 0.3 * Math.sin(t * 22) : 1
    // On a phone on its side the button is close under the middle: swim a little above it.
    const above = title && this.halfH < 270 ? this.halfH * 0.17 : 0
    const y = this.py + above + (title && !this.reduced ? Math.sin(t * 1.6) * 7 : 0)
    // Its light, always the brightest thing in the water.
    r.sprite(this.px, y, size * 3, size * 3, 0, 1, 0.92, 0.66, 0.34, SHAPE.DISC, 1.5, 0)
    if (shine) {
      const p = 1 + Math.sin(t * 9) * 0.08
      r.sprite(this.px, y, 150 * p, 150 * p, 0, 1, 0.8, 0.3, 0.3, SHAPE.DISC, 1.4, 0)
      r.sprite(this.px, y, 60 * p, 60 * p, -t * 3, 1, 0.86, 0.4, 0.7, SHAPE.RING, 0.05, 0.3)
    }
    if (this.invuln > 0 && !title) r.sprite(this.px, y, 46, 46, 0, 0.7, 0.96, 1, 0.55, SHAPE.RING, 0.06, 0.3)
    const look = LOOKS[id] ?? LOOKS["lumi"]!
    if (id === "mam") {
      const d = this.dive
      const px = title || !d ? this.px - size * 1.7 : d.pupX
      const py = title || !d ? y - size * 0.5 : d.pupY
      this.creature("mam", px, py, size * 0.5, title ? 10 : this.px - px + this.facing, 0, t * 5, 0, 1, [0.96, 0.95, 0.93])
    }
    const s = size * 1.3
    r.sprite(this.px, y, look.turn === "side" && this.facing < 0 ? -s : s, s, this.lean * this.facing * (look.turn === "side" ? 1 : 0.5), ...(DIVER_COL[id] ?? DIVER_COL["lumi"]!) as [number, number, number], blink, look.shape, this.reduced ? 0 : t * (2 + Math.hypot(this.pvx, this.pvy) * 0.03), shine ? 0.25 : 0)
    const hat = LOOKS[this.deep.hat]
    const head = HEADS[id]
    if (hat && head) {
      // It tips with the head it sits on.
      const way = look.turn === "side" ? this.facing : 1
      const tip = this.lean * this.facing * (look.turn === "side" ? 1 : 0.5)
      const hx = head[0] * s * way
      const hy = head[1] * s
      const wide = s * head[2]
      r.sprite(this.px + hx * Math.cos(tip) - hy * Math.sin(tip), y + hx * Math.sin(tip) + hy * Math.cos(tip), wide * way, wide, tip, ...(HAT_COL[this.deep.hat] ?? [1, 1, 1]) as [number, number, number], blink, hat.shape, this.reduced ? 0 : t * 2, 0)
    }
  }

  /** What the score seam is told, once a frame. */
  private tellMood(): void {
    if (!this.play) return
    const d = this.dive
    const s = this.build.stats
    const facts: Facts = {
      mode: this.mode === "title" || this.mode === "play" || this.mode === "levelup" || this.mode === "over" ? this.mode : "other",
      shelf: this.shelf, problem: this.asking || this.sealAsked, guardian: d !== null && d.guards > 0 && d.guardAt === Number.POSITIVE_INFINITY,
      shining: this.overcharge > 0, life: s.hp / s.maxHp, crowd: this.E.pool.n / Math.max(1, Math.min(260, this.T.maxEnemies)), surfaced: this.finale > 0 || this.play.clock.grace || this.play.over,
      risen: this.rising, cleared: d !== null && d.clearT > 0,
    }
    this.audio.feel(facts.crowd, 1 - facts.life, (d?.stage.water ?? 0) / (WATERS.length - 1))
    const next = stateOf(facts, this.mood)
    if (next === this.mood) return
    // Cards taken at once are a breath in the music, not a change of it.
    if (next === "cards" && this.wallT - this.dealtAt < 2) return
    this.mood = next
    this.audio.state(next, d?.stage.water ?? 0, d?.stage.depth ?? 1)
  }

  /** The acceptance check's child: steers, chooses, dives again. */
  private fly(dt: number): void {
    const p = this.pilot
    if (!p) return
    if (this.mode === "title") {
      if (this.wallT > 1) this.ui.onStart()
      return
    }
    if (this.mode === "over") {
      if (!this.asking && this.play && !this.play.over && !this.play.clock.grace && this.wallT - this.fellAt > 1.6) this.ui.onRestart()
      return
    }
    if (this.mode === "levelup") {
      if (this.wallT - this.dealtAt > 0.9) this.pickCard(p.choose(this.cards))
      return
    }
    const tired = this.runT > PILOT_TIRES
    p.steer(dt, () => {
      const seen = this.around(tired ? 600 : p.care.sees)
      if (!tired) return seen
      const want = seen.dangers.reduce<(typeof seen.dangers)[number] | null>((a, b) => (a && Math.hypot(a.x, a.y) < Math.hypot(b.x, b.y) ? a : b), null)
      return { dangers: [], want }
    })
    this.input.stick.x = p.x
    this.input.stick.y = -p.y
    this.input.stick.mag = Math.hypot(p.x, p.y)
  }

  /** What a child could see from here: for the pilot, and the simulated children. */
  around(sees: number): { dangers: { x: number; y: number; r: number }[]; want: { x: number; y: number; r: number } | null } {
    const dangers: { x: number; y: number; r: number }[] = []
    const near = (x: number, y: number, r: number) => {
      if (Math.abs(x) < sees + r && Math.abs(y) < sees + r) dangers.push({ x, y, r })
    }
    for (let i = 0; i < this.E.pool.cap; i++) if (this.E.pool.alive[i] === 1) near(this.E.x[i] - this.px, this.E.y[i] - this.py, this.E.radius[i])
    for (let i = 0; i < this.EB.pool.cap; i++) if (this.EB.pool.alive[i] === 1) near(this.EB.x[i] - this.px, this.EB.y[i] - this.py, 6)
    for (const v of this.dive?.tides.vents ?? []) near(v.x - this.px, v.y - this.py, v.r)
    if (this.coreLive) return { dangers, want: { x: this.coreX - this.px, y: this.coreY - this.py, r: 0 } }
    const chest = this.dive?.tides.chest
    if (chest) return { dangers, want: { x: chest.x - this.px, y: chest.y - this.py, r: 0 } }
    const g = this.nearGem(this.px, this.py, 900)
    return { dangers, want: g < 0 ? null : { x: this.G.x[g] - this.px, y: this.G.y[g] - this.py, r: 0 } }
  }
  //
  // Everything below runs only under the arcade mode (`play.ts`). Dynawalla
  // never passes a `PlayHost`, and none of it is reached there.

  private wirePlay(play: PlayHost): void {
    this.audio.state(this.mood, 0, 1)
    this.applySettings(play.settings)
    this.onClock(play.clock)
    const on = this.unsubs
    if (play.markOffer) this.ui.useMark(play.markOffer)
    on.push(play.on("settings", (s) => this.applySettings(s)))
    on.push(play.on("pause", () => { this.keepNow(); this.setHeld(true) }))
    // The page put away or closed.
    if (typeof document.addEventListener === "function") {
      const hidden = () => { if (document.hidden) this.keepNow() }
      document.addEventListener("visibilitychange", hidden)
      on.push(() => document.removeEventListener("visibilitychange", hidden))
    }
    on.push(play.on("resume", () => this.setHeld(false)))
    on.push(play.on("clock", (c) => this.onClock(c)))
    on.push(play.on("warning", (seconds) => this.onWarning(seconds)))
    on.push(play.on("time-up", () => this.timeUp()))
    if (play.paused) this.setHeld(true)
    play.progress
      .load()
      .then((loaded) => {
        // A run may have ended before the save arrived: its numbers and the
        // save's are the same child's, so neither is dropped.
        this.progress = mergeProgress(this.progress, loaded)
        // A dive begun before the save arrived counts from the save too.
        if (this.dive && this.roundOpen) this.dive = { ...this.dive, had: mergeProgress(this.dive.had, loaded) }
        this.atTitle()
        this.showTitleInfo()
        this.saveRead = true
        this.saveIsIn()
      })
      .catch((err: unknown) => {
        console.error("[horde] the save did not load", err)
        this.saveIsIn()
      })
    this.showTitleInfo()
  }

  /** The save is here, or is not coming: a dive asked for meanwhile begins. */
  private saveIsIn(): void {
    if (this.loaded) return
    this.loaded = true
    if (!this.eager) return
    this.eager = false
    this.ui.setWaiting(false)
    this.ui.onStart()
  }

  private applySettings(s: PlaySettings): void {
    this.audio.setEnabled(s.sound)
    this.hostClock = s.hostClock === true
    if (this.play) this.showClock(this.play.clock)
    if (s.reducedMotion !== this.reduced) {
      this.reduced = s.reducedMotion
      this.feel.reduced = this.reduced
      this.feel.still = this.reduced
      this.applyTier(this.T)
    }
    this.root.dataset["hzMotion"] = this.reduced ? "reduce" : "full"
    this.root.dataset["hzScheme"] = s.scheme
    this.scheme = s.scheme === "light" ? 1 : 0
    // The insets themselves reach the overlay through the shell's source.
    this.resize()
    if (this.held) this.draw(0)
  }

  /**
   * Stop, or carry on. While held nothing steps and nothing draws, and every
   * animation on the page is held on its current frame, so the screen does not
   * change by a pixel. The host suspends the sound.
   */
  private setHeld(on: boolean): void {
    if (this.play?.over) on = true
    if (on === this.held) return
    this.held = on
    this.root.classList.toggle("hz-held", on)
    cancelAnimationFrame(this.raf)
    // A finger or a key let go while the host's sheet was up is never heard.
    if (on) this.input.release()
    if (!on) {
      this.lastT = performance.now()
      this.acc = 0
      this.raf = requestAnimationFrame(this.tick)
    }
  }

  private beginRound(): void {
    if (!this.play || this.play.over || this.roundOpen) return
    this.roundOpen = true
    this.play.beginRound()
    // A clock that already ran out (no round was open to give a grace to) has
    // nothing left to start; the host answers with time-up.
    this.onClock(this.play.clock)
  }

  private report(event: PlayReport): void {
    this.play?.report(event)
  }

  /**
   * The run is over: tell the host its score, keep its numbers, and say what
   * it earned. The score is everything slain.
   */
  private closeRun(ending: RunEnding): { news: News[] } {
    if (!this.play || !this.roundOpen) return { news: [] }
    this.roundOpen = false
    // The report first: ending the round in its grace is time-up, and after
    // time-up the host takes nothing more about play.
    this.report({ name: "run-ended", seconds: Math.round(this.runT), level: this.level, slain: this.kills, ending })
    this.play.endRound(this.kills)
    const d = this.dive
    if (d && !d.wished && wishAt(d.wish, this.doings()) >= d.wish.goal) d.wished = true
    this.lastWish = d?.wish.kind ?? null
    if (this.kills > 0) {
      const { dives, awake, line } = this.visit
      this.visit = { dives: dives + 1, awake: awake + this.kills, line: d?.cleared ? this.diveLine() : line }
    }
    return { news: this.keepDive(true) }
  }

  /**
   * A page may close in the middle of a dive. Whoever is met is kept within a
   * second, and the count every few: only the dive itself is gone then.
   */
  private keepAsItGoes(): void {
    const d = this.dive
    if (!d || !this.roundOpen) return
    const kinds = Object.keys(d.lit).length
    const since = this.wallT - this.keptAt
    if ((kinds > this.keptKinds && since > KEEP_MET_SECONDS) || (this.kills > this.keptKills && since > KEEP_SECONDS)) this.keepNow()
  }

  /** Keep the dive as it stands, if it has anything not yet kept. */
  private keepNow(): void {
    const d = this.dive
    // Not before the save has been read, however long it takes: read later, it would hold this dive already, and count it twice.
    if (!d || !this.saveRead || !this.roundOpen || this.mode === "over" || this.kills === this.keptKills) return
    this.keptAt = this.wallT
    this.keptKills = this.kills
    this.keptKinds = Object.keys(d.lit).length
    this.keepDive(false)
  }

  /**
   * Keep what this dive has brought so far. Always worked out from what the
   * child had when it began, so it can be kept as often as something happens
   * (a depth cleared, a wish, the fall, the end) and nothing counts twice: a
   * child who closes the game on the fallen card loses nothing.
   */
  private keepDive(over: boolean): News[] {
    const d = this.dive
    // A stress run is a measurement, not a child's run: it earns nothing.
    if (!this.play || !d || this.stressed) return []
    const had = d.had
    const was = had.deep ?? freshDeep()
    const record = recordRun(had, { slain: this.kills, seconds: this.runT, level: this.level })
    // Who has not swum yet has not had the first lesson: closed now, it comes again.
    const runs = over || this.swum ? record.progress.runs : had.runs
    const dived = recordDive(was, {
      water: d.stage.water, depth: d.stage.depth, seconds: this.runT, cleared: d.cleared, wish: d.wished, lit: d.lit,
      lost: d.guards > 0 && !d.cleared && this.build.stats.hp <= 0,
    })
    // Still swimming: whether this dive was short is not known yet.
    const deep = over ? dived.deep : { ...dived.deep, short: d.cleared ? dived.deep.short : was.short, tries: d.cleared ? dived.deep.tries : was.tries }
    // Whatever was chosen on the shelf since the dive began stands. A light just earned is handed over once.
    const now = this.deep
    const start = record.earned.length > d.earned ? record.progress.start : this.progress.start
    d.earned = record.earned.length
    this.progress = { ...record.progress, runs, start, deep: { ...deep, diver: now.diver, trail: now.trail, hat: now.hat, picks: now.picks, ways: now.ways, seen: now.seen } }
    this.store()
    const news: News[] = [...dived.news]
    for (const name of record.earned) news.unshift({ kind: "light", id: BONUS_WEAPONS.find((w) => w.name === name)?.key ?? "", says: `${name} DIVES WITH YOU NOW` })
    // The first line says the depth is clear; the wish then has a line of its own.
    if (d.wished && d.cleared) news.push({ kind: "wish", id: "starfish-hat", says: `WISH GRANTED: ${d.wish.says}` })
    if (record.newBest) news.push({ kind: "best", id: "crown", says: "YOUR BRIGHTEST DIVE" })
    return news
  }

  /**
   * What this dive brought, for its own card (`onCard`). After a revive the last
   * card tells only what came since; the same card shown again (the dark held,
   * time ran out) says what it said.
   */
  private tell(news: readonly News[]): { lines: News[]; more: News[] } {
    const d = this.dive
    if (!d) return { lines: [...news], more: [] }
    const fresh = news.filter((n) => !d.told.has(n.says))
    if (d.card && fresh.length === 0) return d.card
    for (const n of fresh) d.told.add(n.says)
    d.card = onCard(fresh, this.ui.newsRoom() ?? 4)
    if (d.card.lines.some((n) => n.kind === "manner")) this.toldWays(d.stage.water)
    return d.card
  }

  /** The frame turned with the end card up: the same news, as many lines of it in words as there is room for now. */
  private dealAgain(): void {
    const d = this.dive
    if (this.mode !== "over" || !d?.card) return
    d.card = onCard([...d.card.lines, ...d.card.more], this.ui.newsRoom() ?? 4)
    this.ui.showNews(d.card.lines, d.card.more)
  }

  /** The changes of this water have been said in words: not again. */
  private toldWays(water: number): void {
    const deep = this.deep
    this.progress = { ...this.progress, deep: { ...deep, ways: deep.ways.map((n, i) => (i === water ? waysOf(deep.cleared[i] ?? 0) : n)) } }
    this.store()
  }

  /** The card's first line, true of this dive: its depth is clear, or its wish, or how near its guardian was to home. */
  private diveLine(): string {
    const d = this.dive
    if (!d) return ""
    if (d.cleared) return `${d.water.name}, DEPTH ${d.stage.depth}: CLEARED`
    if (d.wished) return `WISH GRANTED: ${d.wish.says}`
    const at = this.ownGuardian()
    if (at >= 0) {
      const name = kindOf(ENEMIES[this.E.type[at]].key)?.name ?? ""
      const left = this.E.hp[at] / this.E.maxHp[at]
      return `${name} ${left <= 0.34 ? "WAS NEARLY HOME" : left <= 0.67 ? "WAS HALFWAY HOME" : left < 1 ? "SAW YOUR LIGHT" : "CAME TO MEET YOU"}`
    }
    const have = wishAt(d.wish, this.doings())
    return have > 0 ? `${d.wish.says}: ${have} OF ${d.wish.goal}` : `${d.water.name}, DEPTH ${d.stage.depth}`
  }

  /** The guardian of this dive, if it is in the water; else -1. */
  private ownGuardian(): number {
    const key = this.dive ? guardianOf(this.dive.stage) : ""
    for (let i = 0; i < this.E.pool.cap; i++) if (this.E.pool.alive[i] === 1 && ENEMIES[this.E.type[i]].key === key) return i
    return -1
  }

  /** The end card. It takes no press at first: a child still tapping means the water. */
  private endCard(title: string, extras: { news?: readonly News[]; revive: boolean; again: string | null; swap?: boolean }): void {
    this.fellAt = this.wallT
    const card = extras.news ? this.tell(extras.news) : null
    const farewell = extras.again === null
    // The farewell says what was cleared in this visit, if the last dive has nothing better.
    const line = farewell && !this.dive?.cleared && !this.dive?.wished && this.visit.line !== "" ? this.visit.line : this.diveLine()
    this.ui.showOver(this.runStats(farewell), title, { ...extras, ...(card ? { news: card.lines, more: card.more } : {}), line })
    // The farewell has nothing to press, and play stops with it up: it is never shut.
    if (farewell) return this.ui.setOverReady(true)
    this.ui.setOverReady(false)
    const at = this.fellAt
    this.after(OVER_GUARD_SECONDS, () => {
      if (this.mode === "over" && this.fellAt === at) this.ui.setOverReady(true)
    })
  }

  /** The end card has only just come up. */
  private overTooSoon(): boolean {
    return this.play !== null && this.mode === "over" && (this.wallT - this.fellAt < OVER_GUARD_SECONDS || this.pageJustShut())
  }

  /** A page has only just been shut: the second tap of a double tap on its Back was meant for it, not for the dive behind. */
  private pageJustShut(): boolean {
    return this.wallT - this.pageShutAt < OVER_GUARD_SECONDS
  }

  private store(): void {
    if (!this.play) return
    this.play.progress
      .store(this.progress)
      .then((kept) => {
        // What was kept may hold another device's larger numbers.
        this.progress = mergeProgress(this.progress, kept)
        this.showTitleInfo()
      })
      .catch((err: unknown) => console.error("[horde] the save was not kept", err))
  }

  /** The numbers on the end card: this dive's; on the farewell after more dives than one, the whole visit's. */
  private runStats(farewell = false): { label: string; value: string }[] {
    if (farewell && this.visit.dives > 0 && (this.visit.dives > 1 || this.kills === 0)) {
      return [
        { label: "AWAKE", value: this.visit.awake.toLocaleString("en-US") },
        ...(this.visit.dives > 1 ? [{ label: "DIVES", value: String(this.visit.dives) }] : []),
      ]
    }
    return [
      { label: "AWAKE", value: this.kills.toLocaleString("en-US") },
      { label: "LEVEL", value: String(this.level) },
      // Only when it is another number: the same one twice says nothing.
      ...(this.progress.best.slain > this.kills ? [{ label: "MOST AWAKE", value: this.progress.best.slain.toLocaleString("en-US") }] : []),
    ]
  }

  /** The dive begins: a word for it, and its wish. */
  private sayDive(): void {
    const d = this.dive
    if (!d) return
    this.fellAt = 0
    // A water chosen on the map was for this dive: the next is offered anew.
    this.water = null
    this.ui.setWater(d.water.name, d.stage.depth)
    this.ui.setWish(d.wish.says, 0, d.wish.goal)
    // A change in this water that no card has told in words is told as the dive begins.
    const at = d.stage.water
    const told = this.deep.ways[at] ?? 0
    const now = waysOf(this.deep.cleared[at] ?? 0)
    const line = now > told ? wayOf(at, told === 0 ? 1 : now) : d.stage.depth === 1 ? d.water.line.toUpperCase() : `${d.water.name}, DEPTH ${d.stage.depth}`
    this.ui.say(this.words.say("opening"), line, "#9fe8ff", now > told ? 2600 : 1500)
    if (now > told) this.toldWays(at)
    this.audio.dive()
  }

  /** A choice off the shelf: kept, and shown at once. */
  private keepDeep(deep: Deep): void {
    if (!this.play) return
    this.audio.press()
    this.progress = { ...this.progress, deep: { ...deep, picks: deep.picks + 1 } }
    this.store()
    this.showTitleInfo()
  }

  /** A creature or a diver, for the page: drawn by the same hand as the sea. */
  private portrait(key: string, size: number): HTMLCanvasElement | null {
    const col = DIVER_COL[key] ?? HAT_COL[key] ?? ENEMIES[E_INDEX[key]]?.col
    const look = LOOKS[key]
    return col && look ? this.r.portrait(look.shape, col, size) : null
  }

  /**
   * The child fell. One revive a run is offered, through the host's problem;
   * diving again from the start sits beside it and is always free.
   */
  private fall(): void {
    if (!this.play) return
    this.mode = "over"
    const line = this.words.say("fell")
    const revive = this.revives === 0 && this.play.offersOpen && !this.play.clock.grace && !this.play.over
    if (!revive) {
      const { news } = this.closeRun("fell")
      this.endCard(line, { news, revive: false, again: "DIVE AGAIN" })
      return
    }
    this.report({ name: "seal", kind: "revive", step: "offered" })
    // Kept and told now: the news is not behind the problem.
    this.endCard(line, { news: this.keepDive(true), revive: true, again: "DIVE AGAIN" })
  }

  private async askRevive(): Promise<void> {
    if (!this.play || this.mode !== "over" || !this.roundOpen || this.revives > 0 || this.asking || this.overTooSoon()) return
    const line = this.words.say("fell")
    this.ui.holdRevive()
    this.asking = true
    const result = await this.play.offer("revive")
    this.asking = false
    // Time ran out while the problem was up: the run is counted, nothing more to say.
    if (!this.roundOpen || this.play.over) return
    this.report({ name: "seal", kind: "revive", step: result.outcome })
    if (this.mode !== "over") return
    const step = planReturn("revive", result, { offersOpen: this.play.offersOpen, carrying: false })
    if (step === "offer-again") {
      // Nothing happened: RISE AGAIN and DIVE AGAIN both stand, both work.
      this.ui.releaseRevive()
      return
    }
    if (step === "withdrawn") {
      // No problem can be shown now: the run counts as it stood, and DIVE AGAIN is the way on.
      this.ui.withdrawRevive()
      const { news } = this.closeRun("fell")
      this.endCard(line, { news, revive: false, again: "DIVE AGAIN" })
      return
    }
    // Answered: the fallen card goes at once, and the moment says what it meant.
    this.ui.hideOver()
    this.ui.withdrawRevive()
    if (step === "risen") {
      this.rising = true
      this.audio.coreOpen()
      this.celebrateTime(result.secondsAdded)
      this.showMoment(momentFor(step, result.secondsAdded), () => this.revive())
      return
    }
    // The dark holds: no second ask, no lecture. The run counts as it stood.
    this.audio.sealHolds()
    const { news } = this.closeRun("fell")
    this.celebrateTime(result.secondsAdded)
    this.showMoment(momentFor(step, result.secondsAdded), () =>
      this.endCard(line, { news, revive: false, again: "DIVE AGAIN", swap: true }),
    )
  }

  /** The sealed card was chosen: ask for the problem, or carry the cache. */
  private async takeSeal(): Promise<void> {
    if (!this.play || this.mode !== "levelup" || !this.seal || this.tooSoon()) return
    const kind = this.seal
    this.seal = null
    if (kind === "carry") {
      this.carry = CARRY_SECONDS
      this.ui.setCache(0)
      this.report({ name: "seal", kind: "carry", step: "kept" })
      this.audio.card()
      this.ui.hideCards()
      this.ui.say("CACHE KEPT", "IT OPENS AS YOU SWIM", "#ffd166")
      this.mode = "play"
      this.lastT = performance.now()
      this.acc = 0
      return
    }
    const panel = this.levelUps
    this.sealAsked = true
    const result = await this.play.offer("chest")
    this.sealAsked = false
    // Time ran out while the problem was up: the run is counted, nothing more to say.
    if (!this.roundOpen || this.play.over) return
    this.report({ name: "seal", kind: "chest", step: result.outcome })
    if (this.levelUps !== panel || this.mode !== "levelup") return
    const step = planReturn("chest", result, { offersOpen: this.play.offersOpen, carrying: this.carry >= 0 })
    switch (step) {
      case "opened":
        this.openSeal(result.secondsAdded)
        return
      case "stays-sealed":
        // The cards go at once; after the moment the three plain ones are
        // dealt again, and the seal is not among them: nothing on screen
        // that does nothing.
        this.ui.hideCards()
        this.ui.dropSeal()
        this.audio.sealHolds()
        this.celebrateTime(result.secondsAdded)
        this.showMoment(momentFor(step, result.secondsAdded), () => {
          this.dealtAt = this.wallT
          this.ui.reopenCards()
        })
        return
      case "offer-again":
        // The child closed the problem: the seal is still there to open, or not.
        this.seal = "offer"
        this.dealtAt = this.wallT
        this.ui.releaseSeal()
        break
      case "keep":
        // The host could not show a problem: the cache is the child's to carry.
        this.seal = "carry"
        this.ui.sealAsCache()
        break
      default:
        this.ui.shutSeal()
    }
    this.celebrateTime(result.secondsAdded)
  }

  /**
   * The arcade's sealed cache bursts open: the cards go at once, the rare card
   * is the child's, and the moment shows it, with any time the host added.
   * Then play goes on by itself.
   */
  private openSeal(secondsAdded: number): void {
    this.ui.hideCards()
    const reward = treasure(this.build, this.ranks, this.rng, this.minutes(), unlocked(this.progress))
    reward.apply()
    this.syncHud()
    this.audio.evolve()
    this.feel.flash(1, 0.88, 0.5, 0.28, 3.6)
    this.feel.punch(0.5)
    this.feel.shake(0.4)
    this.celebrateTime(secondsAdded)
    this.showMoment(momentFor("opened", secondsAdded, reward), () => this.backToPlay())
  }

  private backToPlay(): void {
    this.mode = "play"
    this.lastT = performance.now()
    this.acc = 0
  }

  /**
   * Show what a problem meant in the water, for about a second, on the game's
   * own clock (a host pause holds it too). A tap or a key ends it sooner; then
   * `then` carries on by itself.
   */
  private showMoment(moment: Moment | null, then: () => void): void {
    if (!moment) {
      then()
      return
    }
    const id = ++this.moments
    this.moment = { id, at: this.wallT, then }
    this.ui.showMoment(moment)
    this.after(moment.seconds, () => this.endMoment(id))
  }

  private endMoment(id: number): void {
    const moment = this.moment
    if (!moment || moment.id !== id) return
    this.moment = null
    // What comes next first, then the moment goes: a panel that follows it is
    // up in the same frame, so nothing bright shows between the two.
    moment.then()
    this.ui.hideMoment()
  }

  private skipMoment(): void {
    const moment = this.moment
    if (!moment || this.wallT - moment.at < MOMENT_GUARD_SECONDS) return
    this.endMoment(moment.id)
  }

  /** Time ran out, or a new run: the moment goes without carrying on. */
  private dropMoment(): void {
    if (!this.moment) return
    this.moment = null
    this.ui.hideMoment()
  }

  /** The arcade's opening: a full ring of the water's first creatures, close, all at once. After the first dive, one of five shapes. */
  private shoal(minutes: number): void {
    this.shoaled = true
    const rad = Math.max(this.halfW, this.halfH) * OPENING.reach
    const turn = this.rng() * Math.PI * 2
    const shape = this.progress.runs === 0 ? 0 : (this.lastShape = (this.lastShape + 1 + Math.floor(this.rng() * 4)) % 5)
    for (let k = 0; k < OPENING.shoal; k++) {
      const a = turn + (k / OPENING.shoal) * Math.PI * 2
      // A ring, a flower, two rings, a curl, a star: none reaches past the wave that wakes them.
      const far = shape === 1 ? 0.86 + 0.14 * Math.cos((a - turn) * 4) : shape === 2 ? (k % 2 ? 0.7 : 1) : shape === 3 ? 0.66 + (0.34 * k) / OPENING.shoal : shape === 4 ? 1 - 0.3 * Math.abs(Math.sin((a - turn) * 2)) : 1
      const i = this.spawnAt(this.px + Math.cos(a) * rad * far, this.py + Math.sin(a) * rad * far, E_INDEX[this.dive?.water.cast[0]?.key ?? "drifter"], minutes)
      if (i < 0) continue
      // One splinter each: the first thing the light touches bursts.
      this.E.hp[i] = OPENING.shoalHp
      this.E.maxHp[i] = OPENING.shoalHp
    }
  }

  /** The light's first breath: a wave through the opening ring. */
  private openingBurst(): void {
    this.burst = true
    this.sweep = OPENING.sweep
    const rad = Math.max(this.halfW, this.halfH) * (OPENING.reach + 0.12)
    this.shock(this.px, this.py, rad, OPENING.shoalHp * 4, 0.55, 1, 0.62, 0.95, 1, 260)
    this.audio.nova()
    this.feel.shake(0.3)
    this.feel.punch(0.3)
    this.feel.flash(0.55, 0.92, 1, 0.16, 4)
  }

  /** A carried cache fills as the child survives, then opens by itself. */
  private ripen(dt: number): void {
    this.carry -= dt
    this.ui.setCache(1 - Math.max(0, this.carry) / CARRY_SECONDS)
    if (this.carry > 0) return
    this.carry = -1
    this.ui.setCache(null)
    this.report({ name: "seal", kind: "carry", step: "ripened" })
    const reward = treasure(this.build, this.ranks, this.rng, this.minutes(), unlocked(this.progress))
    reward.apply()
    this.audio.evolve()
    this.feel.flash(1, 0.88, 0.5, 0.22, 3.6)
    this.feel.punch(0.35)
    this.ui.say(reward.title, `${reward.tag} — CACHE OPEN`, "#ffd166")
    this.syncHud()
  }

  /**
   * A CORE, in the arcade: swim into it and the light overcharges. A breath of
   * bullet time, a wave that clears the water round you, nine seconds of ruin.
   */
  private surge(): void {
    this.coreLive = false
    this.overcharge = 9
    this.timeScale = 0.2
    this.timeScaleTarget = 1
    this.audio.coreOpen()
    this.audio.overcharge()
    this.feel.stop(110)
    this.feel.shake(0.6)
    this.feel.punch(0.5)
    this.feel.flash(1, 0.9, 0.55, 0.3, 3.4)
    if (this.dive) this.dive.cores++
    this.ui.say(this.words.say("sun"), "", "#ffe08a")
    this.shock(this.px, this.py, Math.max(this.halfW, this.halfH) * 0.95, 9999, 0.7, 1, 1, 0.86, 0.4, 620)
    for (let k = 0; k < Math.round(90 * this.T.particleScale); k++) {
      const a = this.rng() * Math.PI * 2
      const sp = 220 + this.rng() * 700
      this.particle(this.px, this.py, Math.cos(a) * sp, Math.sin(a) * sp, 0.5 + this.rng() * 0.6, 6 + this.rng() * 8, 1, 0.86, 0.42, this.rng() < 0.5 ? SHAPE.SPARK : SHAPE.DISC, 0.5, "moment")
    }
  }

  /**
   * The host added play time: our clock glows, where it is shown. The moment
   * says how much; the host owns the amount.
   */
  private celebrateTime(seconds: number): void {
    if (seconds <= 0) return
    this.ui.celebrateTime()
  }

  /**
   * Our own clock shows the time left only where the host's bar does not: two
   * clocks is one too many. Unmetered, it shows the run's own time, which the
   * host's bar does not.
   */
  private showClock(clock: PlayClock): void {
    this.ui.setClockHidden(this.hostClock && clock.remaining !== null)
  }

  private onClock(clock: PlayClock): void {
    const left = clock.remaining
    this.windDown = left !== null && left <= 10 && this.roundOpen
    this.ui.setTimeLeft(left, left !== null && left <= 10)
    this.showClock(clock)
    // Time ran out with a run in progress: close it in light, quickly.
    if (clock.grace && this.roundOpen && this.finale <= 0) this.startFinale()
  }

  private onWarning(seconds: number): void {
    if (!this.roundOpen || this.mode !== "play") return
    // The host's bar says how long is left. The game says only what its water does.
    if (seconds < 60) this.ui.say("THE WATER GROWS CALM", "", "#ffe08a")
  }

  /**
   * The grace: the run ends on a high. The swarm stops coming, a last wave of
   * light clears the water, every gem comes home, and then the run is counted.
   */
  private startFinale(): void {
    this.dropMoment()
    this.levels.clear()
    if (this.mode === "over") {
      // Fallen, with the revive still on offer: count the run as it stood.
      const { news } = this.closeRun("fell")
      this.endCard(this.farewell, { news, revive: false, again: null })
      return
    }
    if (this.mode === "levelup") {
      this.ui.hideCards()
      this.seal = null
    }
    this.mode = "play"
    this.finale = FINALE_SECONDS
    this.invuln = FINALE_SECONDS + 1
    this.lastT = performance.now()
    this.acc = 0
    this.audio.nova()
    this.feel.flash(1, 0.95, 0.75, 0.26, 2)
    this.farewell = this.words.say("surfaced")
    this.ui.setWish(null, 0, 0)
    this.ui.say(this.farewell, this.words.say("goodbye"), "#ffe6a8", FINALE_SECONDS * 1000)
    this.shock(this.px, this.py, Math.max(this.halfW, this.halfH) * 1.7, 9999, 1.2, 1, 1, 0.95, 0.7, 900)
    for (let k = 0; k < this.G.pool.cap; k++) if (this.G.pool.alive[k] === 1) this.G.pulled[k] = 1
  }

  private endInLight(): void {
    this.finale = 0
    this.mode = "over"
    const { news } = this.closeRun("time-up")
    this.endCard(this.farewell, { news, revive: false, again: null })
  }

  /**
   * Play is over. Any run still open is counted now, the last frame is drawn,
   * and nothing moves again.
   */
  private timeUp(): void {
    this.dropMoment()
    if (this.roundOpen) {
      const fell = this.mode === "over"
      this.finale = 0
      this.mode = "over"
      const { news } = this.closeRun(fell ? "fell" : "time-up")
      this.endCard(this.farewell, { news, revive: false, again: null })
    } else if (this.mode === "over") {
      this.endCard(this.farewell, { revive: false, again: null })
    } else if (this.mode === "title") {
      this.ui.hideTitle()
      this.mode = "over"
      this.ui.showOver([], this.farewell, { news: [{ kind: "depth", id: "bye", says: "SEE YOU IN THE DEEP" }], revive: false, again: null })
    }
    this.ui.hideCards()
    this.root.classList.add("hz-over")
    this.draw(0)
    this.setHeld(true)
  }

  /** The best run and the bonus weapons, on the title screen. */
  private showTitleInfo(): void {
    if (!this.play) return
    const deep = this.deep
    const stage = this.stage()
    const have = new Set(unlocked(this.progress))
    if (this.shoalers.length === 0) this.shoalOn()
    this.ui.setTitleInfo({
      best: this.progress.best.slain,
      water: stage.water,
      depth: stage.depth,
      deep,
      weapons: BONUS_WEAPONS.map((w) => ({ key: w.key, name: w.name, unlocked: have.has(w.key), chosen: this.progress.start === w.key })),
    })
  }
}
