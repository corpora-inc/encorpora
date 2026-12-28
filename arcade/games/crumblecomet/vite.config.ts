// No import of Vite here, so any Vite (the game's own, or the acceptance
// check's) can build this game from its directory.
export default {
  // Relative URLs: the host serves the game from a directory of its own.
  base: "./",
  build: {
    outDir: "dist",
    emptyOutDir: true,
    target: "es2023",
    assetsInlineLimit: 0,
  },
}
