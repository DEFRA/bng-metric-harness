/**
 * The recipes for the corpus's watercourses outside the red line (BMD-1109).
 * The service lets a watercourse lie outside it by a distance set by its
 * type: 10 m for a canal, 5 m for a ditch, none for a culvert, and 10 m for
 * one with no type. Each file moves one watercourse of the default site a
 * set distance outside, so the corpus holds one on each limit, just over it,
 * and wholly outside but within it. Kept apart from recipes.mjs, which lists
 * them with the rest.
 */

import { STAGE_BASELINE } from "#bng-lib";

// The watercourses the service accepts outside the red line: each within the
// distance its type allows, and why.
const WITHIN_LIMIT = [
  ["canal-outside-at-limit", "a canal may lie up to 10 m outside the red line"],
  ["ditch-outside-at-limit", "a ditch may lie up to 5 m outside the red line"],
  [
    "ditch-wholly-outside-within-limit",
    "a ditch may lie up to 5 m outside the red line, and need not cross it",
  ],
];

// The watercourses the service refuses: a re-meandered one whose new channel
// bends 15 m outside the red line while its baseline line stays inside
// (BMD-1212), and a canal, a ditch and a culvert further outside it than the
// service allows its type. Each holds both stages, as the default site does,
// so they are the spatial files that are not baseline-stage.
const OVER_LIMIT = [
  "remeandered-watercourse-outside",
  "canal-outside-over-limit",
  "ditch-outside-over-limit",
  "culvert-outside",
];

// What the README says of the untyped watercourse on its limit, in place of
// bng-library's note, checked against DEFRA/bng-metric-backend#740.
const UNTYPED_AT_LIMIT_OUTCOME =
  "saved as Incomplete, for want of a River Type: a watercourse with no type may lie up to 10 m outside the red line (BMD-1109)";

/**
 * The watercourse-distance recipes, each built with recipes.mjs's
 * `flawFixture`; `accepted` is the outcome of an accepted file, and
 * `spatialProblems` the family of the refused ones. All three are passed in
 * rather than imported, as recipes.mjs imports this module.
 *
 * The two untyped files are baseline-stage, the one stage bng-library writes
 * those flaws at: a baseline with an untyped watercourse is Incomplete, which
 * the service accepts on its own and refuses once a post-intervention file
 * follows.
 */
export function watercourseDistanceRecipes({
  flawFixture,
  accepted,
  spatialProblems,
}) {
  const baselineStage = { stage: STAGE_BASELINE };
  return [
    ...WITHIN_LIMIT.map(([name, why]) => ({
      ...flawFixture("valid", name),
      expected: `${accepted} since BMD-1109: ${why}`,
    })),
    ...OVER_LIMIT.map((name) => flawFixture(spatialProblems, name)),
    {
      ...flawFixture(
        "incomplete",
        "untyped-watercourse-outside-at-limit",
        baselineStage,
      ),
      expected: UNTYPED_AT_LIMIT_OUTCOME,
    },
    flawFixture(
      spatialProblems,
      "untyped-watercourse-outside-over-limit",
      baselineStage,
    ),
  ];
}
