/**
 * The request id of the workbook a learner is offered: the same one for the
 * same learner, day and number of workbooks made that day, on every load and
 * every device. The server rolls a workbook from this id and the learner's
 * answers (workbook/routes.ts), so the offer on a parent's screen changes
 * when there is something new, never because the page loaded again. Making
 * it moves on to the next.
 */
export function offerRequestId(learnerId: string, date: string, made: number) {
  const hex = hash128(`first-workbook:${learnerId}:${date}:${made}`);
  // Laid out as a version 8 UUID: 122 bits of the author's own choosing.
  const variant = ((parseInt(hex[16]!, 16) & 0x3) | 0x8).toString(16);
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-8${hex.slice(13, 16)}-${variant}${hex.slice(17, 20)}-${hex.slice(20)}`;
}

/** 128 bits of a string, as 32 hex digits. It only names an offer: it hides
 * nothing, and the server checks whose learner it is. */
function hash128(text: string) {
  return [0x9e3779b9, 0x85ebca6b, 0xc2b2ae35, 0x27d4eb2f]
    .map((seed) => {
      let h = seed;
      for (let i = 0; i < text.length; i++) {
        h = Math.imul(h ^ text.charCodeAt(i), 0x5bd1e995);
        h = (h << 13) | (h >>> 19);
      }
      h = Math.imul(h ^ (h >>> 16), 0x85ebca6b);
      h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
      return ((h ^ (h >>> 16)) >>> 0).toString(16).padStart(8, "0");
    })
    .join("");
}
