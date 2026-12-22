/** Synthetic Corpora Command list for tests: the published figures live in the
 * build configuration, not in Git. */
export const commandFixture = {
  currency: "USD",
  listYear: 2027,
  firstDeliveries: "February 2027",
  openPerPageMinor: 200,
  openMinimumMinor: 40_000,
  privatePerPageMinor: 900,
  privateMinimumMinor: 90_000,
  learnerBands: [
    { learners: 2_000, perLearnerMinor: 5_000 },
    { learners: 3_000, perLearnerMinor: 4_000 },
    { perLearnerMinor: 2_000 },
  ],
  licenceMinimumMinor: 1_000_000,
} as const;
