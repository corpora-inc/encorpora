/**
 * The Dockerfile text one target can depend on: what precedes the first FROM,
 * and `target` with every stage it reaches through FROM, COPY --from or a
 * mount. Other stages can't change what the target builds, so editing them
 * keeps its key. Comments are ignored. A file with no `target` stage is
 * returned whole, so an unexpected shape misses a cache instead of reusing it.
 *
 * Shared by the PDF renderer's fingerprint (scripts/publication-cache.ts) and
 * the module keys (scripts/module-key.mjs). A plain Node module: the deploy
 * pipeline runs the module keys before anything is installed.
 *
 * @param {string} dockerfile
 * @param {string} target
 * @returns {string}
 */
export function dockerfileStages(dockerfile, target) {
  const lines = dockerfile.split("\n").filter((line) => !/^\s*#/.test(line));
  /** @type {Map<string, string>} */
  const stages = new Map();
  let preamble = "";
  /** @type {string[] | null} */
  let current = null;
  /** @param {string | undefined} name @param {string[]} body */
  const close = (name, body) => {
    if (name) stages.set(name, body.join("\n"));
    else preamble = body.join("\n");
  };
  /** @type {string | undefined} */
  let name;
  for (const line of lines) {
    const from = /^\s*FROM\s+\S+(?:\s+AS\s+([\w.-]+))?/i.exec(line);
    if (from) {
      close(name, current ?? []);
      name = from[1] ?? `(unnamed ${stages.size})`;
      current = [];
    }
    (current ??= []).push(line);
  }
  close(name, current ?? []);
  if (!stages.has(target)) return dockerfile;
  const included = new Set([target]);
  const scan = [preamble, /** @type {string} */ (stages.get(target))];
  while (scan.length) {
    for (const token of /** @type {string} */ (scan.pop()).split(/[^\w.-]+/))
      if (stages.has(token) && !included.has(token)) {
        included.add(token);
        scan.push(/** @type {string} */ (stages.get(token)));
      }
  }
  return [
    preamble,
    ...[...stages]
      .filter(([stage]) => included.has(stage))
      .map(([, body]) => body),
  ].join("\n");
}
