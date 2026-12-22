/** Whether the study application asks a parent or an adult learner "Do you
 * teach math, too?" (docs/research-join.md): the build flag
 * `VITE_AMP_STUDY_TEACHES=1`, off by default. Read where it is used, as
 * Vite replaces it; outside Vite there is no `import.meta.env`. */
export const asksTeaches = () =>
  (import.meta.env
    ? import.meta.env.VITE_AMP_STUDY_TEACHES
    : process.env.VITE_AMP_STUDY_TEACHES) === "1";
