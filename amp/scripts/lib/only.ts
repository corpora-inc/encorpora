/**
 * What a check's `--only a,b` asks for, looked at before anything runs. A name
 * the check does not have is an error that lists the ones it has: a run of
 * nothing must never read as a pass.
 *
 * `part`: a name may be given in part, and stands for every one that has it.
 */
export function onlyNamed(
  asked: string | undefined,
  names: readonly string[],
  { part = false }: { part?: boolean } = {},
): (name: string) => boolean {
  if (asked === undefined) return () => true;
  const parts = asked
    .split(",")
    .map((one) => one.trim())
    .filter(Boolean);
  const fits = (name: string, one: string) =>
    part ? name.includes(one) : name === one;
  const unknown = parts.filter((one) => !names.some((name) => fits(name, one)));
  if (!parts.length || unknown.length)
    throw new Error(
      `--only: ${unknown.length ? `nothing is named ${unknown.join(", ")}` : "names nothing"}. One of: ${names.join(", ")}`,
    );
  return (name) => parts.some((one) => fits(name, one));
}
