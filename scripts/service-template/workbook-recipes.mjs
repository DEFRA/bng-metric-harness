/**
 * The recipes for the corpus's files drawn from a metric workbook by the
 * generator `generate:gpkg --from` runs, with a fixed seed where that
 * command has none: the generator's own output for a metric, where a
 * synthetic site or an SQL edit could only stand in for it. Kept apart from
 * recipes.mjs, which lists them with the rest.
 */

export const KIND_WORKBOOK = "workbook";

// The seed every workbook file is drawn with, for the same bytes on each run.
const SEED = 1;

/** A file bng-library draws from the metric workbook at `workbook`. */
function fromWorkbook(path, covers, expected, workbook) {
  return { path, kind: KIND_WORKBOOK, covers, expected, workbook, seed: SEED };
}

/** The workbook fixtures; `accepted` is the outcome for a file the service takes. */
export function workbookRecipes({ accepted }) {
  return [
    fromWorkbook(
      "valid/created-walls-no-spare-ground.gpkg",
      "The BMD-1268 metric drawn as a BNG Service file by the workbook generator: 1 ha of modified grassland Retained, 2 ha lost and Created as Other neutral grassland, which uses all the lost ground, and a 0.25 ha Facade-bound and a 0.25 ha Ground based green wall Created with no parent. The walls take no ground, so they are Created lines on Vertical Area Habitats Post-Intervention and the area layers hold only the grassland",
      `${accepted}, both walls listed Created and priced`,
      "tests/fixtures/workbooks/created-walls-no-spare-ground.xlsx",
    ),
  ];
}
