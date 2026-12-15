import {
  FORMAT_BNG_SERVICE,
  PERMUTATION_PURPOSES,
  PERMUTATION_SCENARIOS,
  scenarioInFormat,
} from "#bng-lib";

/**
 * The scenarios the corpus holds: bng-library's catalogue, less any scenario
 * that lists only other formats (`scenarioInFormat`).
 */
export const SCENARIOS = PERMUTATION_SCENARIOS.filter((scenario) =>
  scenarioInFormat(scenario, FORMAT_BNG_SERVICE),
);

/** The purposes the corpus has scenarios for, in the library's order. */
export const PURPOSES = PERMUTATION_PURPOSES.filter((purpose) =>
  SCENARIOS.some((scenario) => scenario.purpose === purpose),
);
