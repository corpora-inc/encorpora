// amp/film/things.ts (counting a voice's numbers): source the import walk once
// misread as an import, across many lines, from the `from".)` in a message.
export function count(words, nums, at, nth, from, said, norm, numberWord, runFrom) {
  let start = -1;
  if (at !== undefined) {
    const hits = words.map((w, i) => ({ w, i })).filter(({ w }) => norm(w.text) === norm(at));
    const hit = hits[nth - 1];
    if (!hit) throw new Error(`count: the word "${at}"${nth > 1 ? ` (occurrence ${nth})` : ""} is not in: ${said}`);
    start = nums.findIndex((x) => x.index === hit.i);
    if (start < 0 || nums[start]!.value !== from)
      throw new Error(`count: "at" must be the first number counted, "${numberWord(from)}", not "${at}". (Counting on from another number? Give "from".)`);
  } else {
    let best = 0;
    nums.forEach((x, k) => {
      if (x.value !== from) return;
      const len = runFrom(k).length;
      if (len >= best) { best = len; start = k; }
    });
    if (start < 0) throw new Error(`count: the voice never says "${numberWord(from)}" in: ${said}`);
  }
  return { from, times: runFrom(start).map((x) => x.start) };
}
}
