// What a set of the kit's modules imports, followed to the end.
//
// The host side (`HOST_SIDE`) is what AMP runs. It must reach nothing outside
// `arcade/kit/src/`, because AMP builds from its own directory alone and
// carries a copy of exactly these files (`vendor.ts`).

import { existsSync, readFileSync } from "node:fs"
import { dirname, relative, resolve } from "node:path"
import { fileURLToPath } from "node:url"

export const KIT_SRC = resolve(dirname(fileURLToPath(import.meta.url)), "../src")

/** The modules a host imports: the session and frame, the wire, the manifest. */
export const HOST_SIDE = ["host.ts", "contract.ts", "manifest.ts", "wire.ts"] as const

/** `import … from "…"`, `export … from "…"`, `import "…"` and `import("…")`. */
const STATIC = /^\s*(?:import|export)\s[^"'`;]*?\bfrom\s*["']([^"'\n]+)["']/gm
const BARE = /^\s*import\s*["']([^"'\n]+)["']/gm
const DYNAMIC = /\bimport\(\s*["']([^"'\n]+)["']/g

/** Every specifier one file names. */
export function specifiers(source: string): string[] {
  const code = source.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:])\/\/.*$/gm, "$1")
  return [STATIC, BARE, DYNAMIC].flatMap((pattern) => [...code.matchAll(pattern)].map((match) => match[1] as string))
}

export type Reach = {
  /** Files reached, as paths relative to `arcade/kit/src`, the starting files included, sorted. */
  readonly files: readonly string[]
  /** What was reached outside `arcade/kit/src`, or not a relative path at all: `<from>: <specifier>`. */
  readonly outside: readonly string[]
}

/** Follow every import from `start` (paths relative to `arcade/kit/src`). */
export function reach(start: readonly string[], root: string = KIT_SRC): Reach {
  const seen = new Set<string>()
  const outside: string[] = []
  const queue = start.map((file) => resolve(root, file))
  while (queue.length > 0) {
    const file = queue.shift() as string
    if (seen.has(file)) continue
    seen.add(file)
    for (const spec of specifiers(readFileSync(file, "utf8"))) {
      const from = relative(root, file)
      if (!spec.startsWith(".")) {
        outside.push(`${from}: ${spec}`)
        continue
      }
      const target = resolve(dirname(file), spec)
      const within = relative(root, target)
      if (within.startsWith("..") || !existsSync(target)) {
        outside.push(`${from}: ${spec}`)
        continue
      }
      queue.push(target)
    }
  }
  return { files: [...seen].map((file) => relative(root, file)).sort(), outside: outside.sort() }
}
