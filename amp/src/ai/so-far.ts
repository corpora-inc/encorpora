/** One text field of a reply still being written, as far as it can be shown:
 * whole words, closed math and bold, and no half of "Student 12" or "{f3}".
 * `json` is the reply so far, so it ends anywhere. */
export function soFar(json: string, field: string): string {
  const found = new RegExp(
    `"${field}"\\s*:\\s*"((?:[^"\\\\]|\\\\u[0-9a-fA-F]{4}|\\\\[^u])*)("?)`,
  ).exec(json);
  if (!found) return "";
  let text: string = JSON.parse(`"${found[1]}"`);
  if (found[2]) return text;
  text = text.replace(/(?:\bStudent\s+)?\S*$/, "");
  for (const mark of ["$$", "$", "**"]) {
    const pieces = text.split(mark);
    if (pieces.length % 2 === 0) text = pieces.slice(0, -1).join(mark);
  }
  return text.trimEnd();
}
