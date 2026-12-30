// A game's own look, held by a test: `shell.css` colors and shapes nothing,
// so what the game left out would show as nothing at all.
//
//     test("the theme is whole", () => assert.deepEqual(missingTokens(readFileSync("src/style.css", "utf8")), []))

/** What a game sets on `:root` for `shell.css`. */
export const TOKENS = ["--font", "--focus", "--edge-w", "--edge", "--btn-h", "--btn-r", "--btn-size", "--card-w", "--card-pad", "--card-gap", "--moment-pad", "--sheet-w", "--tile-min", "--page-max"] as const

/** Tokens the game's CSS never sets. */
export const missingTokens = (css: string): string[] => TOKENS.filter((t) => !new RegExp(`${t}\\s*:`).test(css))
