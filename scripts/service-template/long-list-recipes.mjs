/**
 * The recipe for the corpus's long-lists site: the large site with more
 * hedgerows and watercourses drawn, so a habitat list has to scroll to reach
 * a habitat in its middle. Kept apart from recipes.mjs, which lists it with
 * the rest.
 */

export const LONG_LISTS_PATH = "valid/long-lists.gpkg";

// Enough hedgerows and watercourses drawn on the large site for each
// layer's baseline list and Created tab to hold at least LONG_LIST_MIN_ROWS
// rows. A Created feature with no parent has no baseline row, and a lost one
// no post-intervention row, so neither list holds every feature drawn.
const LONG_LIST_HEDGEROWS = 100;
const LONG_LIST_WATERCOURSES = 75;

/** The rows a baseline list or a Created tab holds at least: one that scrolls. */
export const LONG_LIST_MIN_ROWS = 30;

/** The rows each other post-intervention tab holds at least. */
export const LONG_LIST_MIN_TAB_ROWS = 10;

/**
 * The long-lists recipe, built with recipes.mjs's `generated` from the large
 * site's `seed` and `numParcels`; `accepted` is its outcome. All are passed
 * in rather than imported, as recipes.mjs imports this module.
 */
export function longListRecipes(generated, accepted, { seed, numParcels }) {
  return [
    generated(
      LONG_LISTS_PATH,
      `The large site with ${LONG_LIST_HEDGEROWS} hedgerows and ${LONG_LIST_WATERCOURSES} watercourses drawn, holding both stages: each layer's baseline list and Created tab hold at least ${LONG_LIST_MIN_ROWS} rows, so they scroll, and its Retained and Enhanced tabs at least ${LONG_LIST_MIN_TAB_ROWS}, for testing a return to a habitat's row`,
      accepted,
      {
        seed,
        numParcels,
        numHedgerows: LONG_LIST_HEDGEROWS,
        numRivers: LONG_LIST_WATERCOURSES,
      },
    ),
  ];
}
