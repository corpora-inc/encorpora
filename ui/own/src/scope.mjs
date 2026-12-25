// Which product a file belongs to, from the repository's house.json. A file no product names is "other", so a new product is held from its first day.

/** @param {{ products: Record<string, string[]>, not?: Record<string, string> }} house
 *  `products`: each one's directories and files. `not`: what is no interface, with the reason; the longer path wins over a shorter one. */
export function products(house) {
  /** @type {[path: string, product: string | undefined][]} */
  const all = [
    ...Object.entries(house.products).flatMap(([name, paths]) => paths.map((p) => /** @type {[string, string]} */ ([p, name]))),
    ...Object.keys(house.not ?? {}).map((p) => /** @type {[string, undefined]} */ ([p, undefined])),
  ].sort(([a], [b]) => b.length - a.length);
  const test = /(?:^|\/)(?:__tests__|tests?|e2e|fixtures|scripts|tools|bin|node_modules|dist|vendor)\/|\.(?:test|spec|d)\.[cm]?[jt]sx?$|\.min\.|(?:^|\/)[\w.-]*\.config\.[cm]?[jt]s$/;
  return {
    paths: all.map(([p]) => p),
    /** The product, or nothing where the rules do not apply. */
    of(/** @type {string} */ path) {
      if (test.test(path)) return undefined;
      for (const [p, name] of all) if (path === p || path.startsWith(p.endsWith("/") ? p : `${p}/`)) return name;
      return "other";
    },
  };
}
