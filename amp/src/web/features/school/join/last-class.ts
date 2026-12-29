/** The class whose code this tab last signed someone in with, for the next
 * child on a shared tablet: one tap on /join instead of the six letters
 * again. This tab's only, like a shared sign-in itself: closing it forgets. */
const KEY = "amp.join.class";
export type LastClass = { code: string; name: string };

export function rememberClass(last: LastClass) {
  try {
    sessionStorage.setItem(KEY, JSON.stringify(last));
  } catch (error) {
    console.warn("This tab’s class wasn’t kept", error);
  }
}
export function lastClass(): LastClass | null {
  try {
    const saved = JSON.parse(sessionStorage.getItem(KEY) ?? "null") as {
      code?: unknown;
      name?: unknown;
    } | null;
    return typeof saved?.code === "string" && typeof saved.name === "string"
      ? { code: saved.code, name: saved.name }
      : null;
  } catch (error) {
    console.warn("This tab’s class wasn’t read", error);
    return null;
  }
}
