// Held keys. A key held down repeats, and one press is one act: a repeat may
// steer, along the trellis or round a menu, and may do nothing else.

const STEER: ReadonlySet<string> = new Set(["ArrowLeft", "ArrowRight", "ArrowUp"])

/** Over the trellis: the arrow down lets go of the fruit there, so it is not one of them. */
export const steers = (key: string): boolean => STEER.has(key)

/** Whether a key press is to be let fall, wherever the child is. The arrow down also walks the menus. */
export const falls = (key: string, repeat: boolean): boolean => repeat && !steers(key) && key !== "ArrowDown" && key !== "Tab" && key !== "Shift"
