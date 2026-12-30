// The numerals, drawn by hand as strokes in a unit square, so they look the
// same on every device and belong to the garden. Used on the board (canvas),
// on the keys and in the lark's words (SVG).

export const GLYPHS: readonly string[] = [
  "",
  "M.34 .28L.55 .12V.88",
  "M.26 .33C.26 .04 .75 .04 .75 .35C.75 .56 .42 .66 .26 .88H.77",
  "M.27 .22C.4 .05 .74 .08 .72 .3C.71 .45 .57 .48 .46 .48C.61 .48 .77 .53 .76 .69C.75 .95 .35 .95 .24 .76",
  "M.63 .88V.12L.21 .65H.81",
  "M.72 .12H.35L.3 .47C.45 .36 .77 .39 .76 .65C.75 .95 .36 .96 .24 .77",
  "M.67 .12C.42 .22 .25 .43 .25 .64C.25 .97 .76 .97 .76 .65C.76 .36 .34 .36 .26 .6",
  "M.24 .12H.77C.6 .36 .49 .6 .44 .88",
  "M.5 .47C.21 .42 .24 .11 .5 .11C.76 .11 .79 .42 .5 .47C.16 .54 .17 .89 .5 .89C.83 .89 .84 .54 .5 .47Z",
  "M.33 .88C.58 .78 .75 .57 .75 .36C.75 .03 .24 .03 .24 .35C.24 .64 .66 .64 .74 .4",
]

const paths = new Map<number, Path2D>()
const pathOf = (d: number): Path2D => {
  let p = paths.get(d)
  if (!p) {
    p = new Path2D(GLYPHS[d])
    paths.set(d, p)
  }
  return p
}

/** A numeral centred at x, y, `size` tall. */
export function drawGlyph(g: CanvasRenderingContext2D, d: number, x: number, y: number, size: number, color: string, weight = 0.13): void {
  g.save()
  g.translate(x - size / 2, y - size / 2)
  g.scale(size, size)
  g.lineWidth = weight
  g.lineCap = "round"
  g.lineJoin = "round"
  g.strokeStyle = color
  g.stroke(pathOf(d))
  g.restore()
}
