// The pictures that stand for the numbers on the small boards. Each set has
// six, and no two in a set share a shape or a colour, so a child who cannot
// tell two colours apart can still tell every picture.

type G = CanvasRenderingContext2D
type Draw = (g: G) => void

const circle = (g: G, x: number, y: number, r: number, c?: string) => {
  if (c) g.fillStyle = c
  g.beginPath()
  g.arc(x, y, r, 0, Math.PI * 2)
  g.fill()
}
const oval = (g: G, x: number, y: number, a: number, b: number, turn = 0, c?: string) => {
  if (c) g.fillStyle = c
  g.beginPath()
  g.ellipse(x, y, a, b, turn, 0, Math.PI * 2)
  g.fill()
}
const path = (g: G, d: string, c?: string) => {
  if (c) g.fillStyle = c
  g.fill(new Path2D(d))
}
const line = (g: G, d: string, c: string, w: number) => {
  g.strokeStyle = c
  g.lineWidth = w
  g.stroke(new Path2D(d))
}
const petals = (g: G, n: number, dist: number, a: number, b: number, c: string, turn = 0) => {
  g.fillStyle = c
  for (let i = 0; i < n; i++) {
    const t = turn + (i / n) * Math.PI * 2
    oval(g, Math.cos(t) * dist, Math.sin(t) * dist, a, b, t)
  }
}
const leafy = (g: G, y = 0.35) => {
  line(g, `M0 ${y}V.92`, "#3f8f4f", 0.1)
  path(g, "M0 .82C-.12 .5 -.42 .52 -.5 .5C-.42 .8 -.2 .88 0 .86ZM0 .78C.12 .5 .4 .5 .48 .46C.42 .76 .2 .86 0 .82Z", "#58ad5c")
}

const SETS: Readonly<Record<string, readonly Draw[]>> = {
  flowers: [
    (g) => {
      leafy(g)
      path(g, "M-.5 -.62C-.3 -.5 -.2 -.42 -.17 -.36C-.1 -.6 0 -.78 0 -.78C0 -.78 .1 -.6 .17 -.36C.2 -.42 .3 -.5 .5 -.62C.6 -.1 .46 .38 0 .38C-.46 .38 -.6 -.1 -.5 -.62Z", "#ef3f55")
      path(g, "M0 -.78C.1 -.6 .17 -.36 .2 -.1C.2 .16 .1 .34 0 .38C-.1 .34 -.2 .16 -.2 -.1C-.17 -.36 -.1 -.6 0 -.78Z", "#ff7d87")
    },
    (g) => {
      petals(g, 10, 0.55, 0.3, 0.155, "#ffffff")
      // White on a white square: its petals have an edge to them.
      g.strokeStyle = "#8098a6"
      g.lineWidth = 0.05
      for (let i = 0; i < 10; i++) {
        const t = (i / 10) * Math.PI * 2
        g.beginPath()
        g.ellipse(Math.cos(t) * 0.55, Math.sin(t) * 0.55, 0.3, 0.155, t, 0, Math.PI * 2)
        g.stroke()
      }
      circle(g, 0, 0, 0.3, "#ffbf2b")
      circle(g, -0.07, -0.08, 0.13, "#ffdc6e")
    },
    (g) => {
      line(g, "M-.1 .9C-.2 .2 -.05 -.6 .32 -.72", "#3f8f4f", 0.1)
      for (const [x, y, s] of [[0.42, -0.42, 1], [-0.42, -0.12, 0.95], [0.34, 0.26, 0.9]] as const) {
        g.save()
        g.translate(x, y)
        g.scale(s, s)
        path(g, "M0 -.34C.3 -.34 .28 0 .4 .26C.28 .2 .2 .2 .13 .3C.06 .22 -.06 .22 -.13 .3C-.2 .2 -.28 .2 -.4 .26C-.28 0 -.3 -.34 0 -.34Z", "#4d72ee")
        path(g, "M-.1 -.24C-.2 -.1 -.18 .04 -.24 .16C-.1 .04 -.1 -.1 -.1 -.24Z", "#9db4ff")
        g.restore()
      }
    },
    (g) => {
      petals(g, 14, 0.62, 0.28, 0.12, "#f39a00", 0.2)
      petals(g, 14, 0.55, 0.3, 0.12, "#ffcb1f")
      circle(g, 0, 0, 0.4, "#6d3d18")
      g.fillStyle = "#a5672f"
      for (let i = 0; i < 12; i++) circle(g, Math.cos(i * 2.4) * 0.09 * Math.sqrt(i), Math.sin(i * 2.4) * 0.09 * Math.sqrt(i), 0.045)
    },
    (g) => {
      path(g, "M-.86 .3C-.7 .86 -.2 .86 -.05 .7C-.4 .62 -.6 .5 -.86 .3ZM.86 .3C.7 .86 .2 .86 .05 .7C.4 .62 .6 .5 .86 .3Z", "#4fa257")
      circle(g, 0, -0.04, 0.68, "#c02a90")
      path(g, "M-.62 -.3C-.3 -.8 .4 -.8 .64 -.24C.4 .1 .1 .2 -.1 .14C-.4 .1 -.6 -.06 -.62 -.3Z", "#ec62bd")
      path(g, "M-.4 -.26C-.2 -.6 .3 -.56 .4 -.2C.2 .04 -.3 .04 -.4 -.26Z", "#c02a90")
      path(g, "M-.22 -.24C-.06 -.44 .2 -.4 .24 -.2C.1 -.06 -.16 -.06 -.22 -.24Z", "#ffa6e0")
    },
    (g) => {
      line(g, "M0 .1C.04 .5 .1 .7 .22 .92", "#2f7d44", 0.12)
      for (const t of [-Math.PI / 2, Math.PI * 0.17, Math.PI * 0.83]) {
        g.save()
        g.rotate(t + Math.PI / 2)
        path(g, "M0 0C-.6 -.16 -.62 -.84 -.26 -.86C-.1 -.86 0 -.72 0 -.72C0 -.72 .1 -.86 .26 -.86C.62 -.84 .6 -.16 0 0Z", "#27a35c")
        line(g, "M-.24 -.5L0 -.34L.24 -.5", "#a8eebb", 0.07)
        g.restore()
      }
    },
  ],
  fruit: [
    (g) => {
      path(g, "M0 .9C-.5 .6 -.86 0 -.62 -.36C-.44 -.6 -.16 -.5 0 -.44C.16 -.5 .44 -.6 .62 -.36C.86 0 .5 .6 0 .9Z", "#ec3148")
      g.fillStyle = "#ffe08a"
      for (const [x, y] of [[-0.34, -0.08], [0, 0], [0.34, -0.08], [-0.18, 0.3], [0.18, 0.3], [0, 0.6]] as const) oval(g, x, y, 0.04, 0.07)
      path(g, "M0 -.4L-.5 -.32L-.3 -.56L-.46 -.8L-.14 -.7L0 -.94L.14 -.7L.46 -.8L.3 -.56L.5 -.32Z", "#3f9c4f")
    },
    (g) => {
      path(g, "M-.86 .1C-.7 -.1 -.64 -.56 0 -.58C.56 -.58 .66 -.2 .86 0C.72 .16 .64 .6 0 .62C-.58 .62 -.7 .26 -.86 .1Z", "#ffd21f")
      path(g, "M-.5 -.1C-.4 -.4 -.1 -.44 .06 -.42C-.2 -.34 -.36 -.2 -.5 -.1Z", "#fff3a8")
      path(g, "M.1 -.56C.2 -.9 .6 -.9 .7 -.84C.6 -.6 .4 -.5 .1 -.56Z", "#4aa64f")
    },
    (g) => {
      line(g, "M.02 -.5C.04 -.7 .14 -.86 .24 -.94", "#6a4524", 0.1)
      oval(g, 0, 0.18, 0.66, 0.7, 0, "#7444c9")
      line(g, "M.02 -.46C-.16 -.1 -.16 .4 0 .84", "#53309a", 0.07)
      oval(g, -0.34, -0.06, 0.12, 0.22, 0.5, "#b99cf2")
    },
    (g) => {
      line(g, "M0 -.6V-.92", "#6a4524", 0.1)
      path(g, "M0 -.72C.3 -.72 .3 -.3 .44 -.02C.8 .5 .5 .9 0 .9C-.5 .9 -.8 .5 -.44 -.02C-.3 -.3 -.3 -.72 0 -.72Z", "#9ccc2e")
      path(g, "M-.18 -.4C-.24 -.1 -.5 .1 -.46 .44C-.36 .2 -.12 0 -.18 -.4Z", "#dcf291")
      path(g, "M.04 -.74C.2 -1 .52 -.96 .6 -.9C.5 -.7 .26 -.62 .04 -.74Z", "#3f9c4f")
    },
    (g) => {
      line(g, "M-.36 .3C-.3 -.2 0 -.6 .3 -.86C.36 -.4 .4 -.1 .4 .2", "#4f8f3d", 0.09)
      circle(g, -0.4, 0.46, 0.4, "#a30f3b")
      circle(g, 0.42, 0.38, 0.4, "#c91a4b")
      circle(g, -0.52, 0.32, 0.1, "#ff90ae")
      circle(g, 0.3, 0.24, 0.1, "#ffa3bb")
      path(g, "M.3 -.88C.5 -1 .82 -.86 .88 -.7C.66 -.6 .4 -.66 .3 -.88Z", "#58ad5c")
    },
    (g) => {
      circle(g, 0, 0.1, 0.76, "#ff8a1c")
      circle(g, 0, 0.1, 0.62, "#fff1dc")
      g.fillStyle = "#ffa53d"
      for (let i = 0; i < 6; i++) {
        g.save()
        g.translate(0, 0.1)
        g.rotate((i / 6) * Math.PI * 2)
        path(g, "M.06 -.03L.5 -.22C.56 -.08 .56 .08 .5 .22L.06 .03Z")
        g.restore()
      }
    },
  ],
  bugs: [
    (g) => {
      circle(g, 0, -0.5, 0.32, "#2b2530")
      circle(g, 0, 0.16, 0.7, "#ee3b34")
      line(g, "M0 -.5V.86", "#2b2530", 0.09)
      g.fillStyle = "#2b2530"
      for (const [x, y] of [[-0.36, -0.08], [0.36, -0.08], [-0.34, 0.42], [0.34, 0.42]] as const) circle(g, x, y, 0.14)
      circle(g, -0.12, -0.6, 0.06, "#ffffff")
      circle(g, 0.12, -0.6, 0.06, "#ffffff")
    },
    (g) => {
      for (const s of [-1, 1]) {
        g.save()
        g.scale(s, 1)
        path(g, "M.06 -.08C.2 -.8 .8 -.92 .92 -.6C1 -.24 .5 .06 .06 .04Z", "#2f86f2")
        path(g, "M.06 .04C.46 0 .8 .2 .7 .56C.58 .86 .16 .6 .06 .2Z", "#74c3ff")
        circle(g, 0.62, -0.5, 0.13, "#fff2a8")
        g.restore()
      }
      line(g, "M0 -.36C-.04 -.6 -.16 -.74 -.26 -.8M0 -.36C.04 -.6 .16 -.74 .26 -.8", "#3a2f45", 0.06)
      oval(g, 0, 0.08, 0.1, 0.5, 0, "#3a2f45")
    },
    (g) => {
      oval(g, -0.18, -0.44, 0.24, 0.42, -0.5, "#d9f1fb")
      oval(g, 0.24, -0.46, 0.24, 0.42, 0.45, "#c4e8f8")
      g.save()
      g.beginPath()
      g.ellipse(0, 0.18, 0.78, 0.52, 0, 0, Math.PI * 2)
      g.clip()
      g.fillStyle = "#ffc71f"
      g.fillRect(-1, -1, 2, 2)
      g.fillStyle = "#4a3320"
      g.fillRect(-0.36, -1, 0.2, 2)
      g.fillRect(0.04, -1, 0.2, 2)
      g.restore()
      circle(g, 0.52, 0.08, 0.075, "#2b2530")
      line(g, "M.5 .32C.56 .38 .64 .36 .68 .3", "#2b2530", 0.05)
    },
    (g) => {
      path(g, "M-.86 .74C-.6 .4 .5 .56 .56 .1C.58 -.2 .5 -.42 .6 -.52C.76 -.62 .96 -.46 .94 -.2C.9 .4 .7 .76 .2 .78Z", "#d9a679")
      line(g, "M.66 -.5L.6 -.82M.84 -.48L.9 -.8", "#d9a679", 0.07)
      circle(g, -0.12, 0.02, 0.6, "#a14f9e")
      line(g, "M-.12 .02C-.02 -.1 .16 .02 .06 .2C-.08 .36 -.4 .26 -.4 0C-.38 -.34 .1 -.42 .3 -.14", "#efb6ec", 0.1)
      circle(g, 0.8, -0.26, 0.05, "#2b2530")
    },
    (g) => {
      for (const [i, x] of [-0.72, -0.4, -0.06, 0.28].entries()) circle(g, x, i % 2 ? 0.2 : 0.42, 0.29, i % 2 ? "#7ccf43" : "#58b03a")
      circle(g, 0.58, -0.06, 0.37, "#8edb52")
      line(g, "M.48 -.4L.38 -.7M.68 -.4L.8 -.7", "#3d7a2a", 0.07)
      circle(g, 0.36, -0.74, 0.08, "#ff7a45")
      circle(g, 0.82, -0.74, 0.08, "#ff7a45")
      circle(g, 0.48, -0.1, 0.06, "#23301d")
      circle(g, 0.74, -0.1, 0.06, "#23301d")
      line(g, "M.52 .1C.58 .16 .66 .16 .7 .1", "#23301d", 0.05)
    },
    (g) => {
      for (const [x, y, t] of [[-0.46, -0.32, 0.35], [0.46, -0.32, -0.35], [-0.42, 0.02, -0.2], [0.42, 0.02, 0.2]] as const) oval(g, x, y, 0.46, 0.14, t, "#9be8e0")
      path(g, "M-.1 -.5H.1L.06 .9C.04 .98 -.04 .98 -.06 .9Z", "#0e8a8a")
      circle(g, 0, -0.56, 0.2, "#0b6d70")
      circle(g, -0.12, -0.62, 0.1, "#ff6f5e")
      circle(g, 0.12, -0.62, 0.1, "#ff6f5e")
    },
  ],
  night: [
    (g) => {
      path(g, "M.3 -.86C-.5 -.9 -.9 -.4 -.86 .1C-.8 .66 -.3 .94 .2 .86C.5 .8 .7 .66 .82 .44C.2 .56 -.24 .2 -.2 -.26C-.18 -.52 .04 -.76 .3 -.86Z", "#ffd45e")
      circle(g, -0.46, 0.16, 0.09, "#f0b32e")
      circle(g, -0.2, 0.5, 0.07, "#f0b32e")
    },
    (g) => {
      path(g, "M0 -.92L.25 -.3L.92 -.26L.4 .16L.58 .82L0 .46L-.58 .82L-.4 .16L-.92 -.26L-.25 -.3Z", "#ff7bb0")
      path(g, "M0 -.6L.12 -.18L-.02 .2L-.22 -.14Z", "#ffc4dd")
    },
    (g) => {
      line(g, "M-.3 -.62C-.3 -.98 .3 -.98 .3 -.62", "#5d3a2a", 0.09)
      path(g, "M-.44 -.62H.44L.6 .5H-.6Z", "#f0543c")
      path(g, "M-.24 -.44H.24L.34 .34H-.34Z", "#ffe79a")
      path(g, "M-.68 .46H.68V.72H-.68Z", "#5d3a2a")
      path(g, "M0 -.3C.18 -.04 .16 .24 0 .26C-.16 .24 -.18 -.04 0 -.3Z", "#ff9d2e")
    },
    (g) => {
      g.fillStyle = "#74b4ea"
      circle(g, -0.42, 0.18, 0.38)
      circle(g, 0.02, -0.14, 0.5)
      circle(g, 0.5, 0.16, 0.36)
      g.fillRect(-0.42, 0.1, 0.92, 0.46)
      oval(g, -0.1, -0.3, 0.2, 0.12, -0.4, "#d3ebff")
    },
    (g) => {
      path(g, "M-.66 -.5L-.6 -.92L-.24 -.68H.24L.6 -.92L.66 -.5C.84 .2 .6 .86 0 .88C-.6 .86 -.84 .2 -.66 -.5Z", "#7a5bb5")
      circle(g, -0.27, -0.24, 0.27, "#f4ecff")
      circle(g, 0.27, -0.24, 0.27, "#f4ecff")
      circle(g, -0.24, -0.22, 0.13, "#2a2140")
      circle(g, 0.24, -0.22, 0.13, "#2a2140")
      path(g, "M-.1 .02H.1L0 .22Z", "#ffb02e")
      line(g, "M-.28 .44C-.2 .52 -.1 .52 -.04 .44M.04 .44C.1 .52 .2 .52 .28 .44", "#c5b0ec", 0.07)
    },
    (g) => {
      path(g, "M-.62 .06C-.62 -.96 .62 -.96 .62 .06Z", "#1fae8d")
      for (const [x, y, r] of [[-0.24, -0.34, 0.12], [0.2, -0.5, 0.1], [0.3, -0.14, 0.12]] as const) circle(g, x, y, r, "#d9fff0")
      path(g, "M-.78 0H.78C.78 .18 .6 .22 .24 .2C.2 .5 .26 .7 .32 .88H-.32C-.26 .7 -.2 .5 -.24 .2C-.6 .22 -.78 .18 -.78 0Z", "#f3ead2")
      line(g, "M-.6 .1H.6", "#cdbf9b", 0.05)
    },
  ],
}

export const PICTURE_SETS = Object.keys(SETS)
export const PICTURE_NAMES: Readonly<Record<string, readonly string[]>> = {
  flowers: ["tulip", "daisy", "bluebell", "sunflower", "rose", "clover"],
  fruit: ["strawberry", "lemon", "plum", "pear", "cherries", "orange"],
  bugs: ["ladybird", "butterfly", "bee", "snail", "caterpillar", "dragonfly"],
  night: ["moon", "star", "lantern", "cloud", "owl", "toadstool"],
}

/** Picture `d` (1 to 6) of a set, centred, `size` across. */
export function drawSymbol(g: G, set: string, d: number, x: number, y: number, size: number): void {
  const draw = (SETS[set] ?? SETS["flowers"])?.[d - 1]
  if (!draw) return
  g.save()
  g.translate(x, y)
  g.scale(size / 2, size / 2)
  g.lineCap = "round"
  g.lineJoin = "round"
  draw(g)
  g.restore()
}

