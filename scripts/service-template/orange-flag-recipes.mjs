/**
 * The recipes for the corpus's orange flag files: the small site's
 * baseline-stage file with one area habitat made a watercourse footprint, a
 * type no generator writes, so one upload shows every case a baseline
 * habitat's details page has; and the small site changed to raise no flag at
 * all, in either stage, for the pages that show only when a project has one.
 * Kept apart from recipes.mjs, which lists them with the rest.
 */

import { deleteRows, retainEveryRow, setValues } from "./derive.mjs";

const HABITAT_REF = "Habitat Ref";
const AREA_BASELINE = "Area Habitats Baseline";
const WATERCOURSE_FOOTPRINT = "Watercourse footprint";

// The small site's baseline area habitats: H001 raises no orange flag, H002
// (Fairly Poor) raises FLAG7, and H003 becomes a watercourse footprint, which
// raises FLAG10. A watercourse footprint takes only N/A - Other, so no
// baseline habitat can raise both.
const FOOTPRINT_PARCEL = "H003";

const BASELINE_CONDITION = "Baseline Condition";
const BASELINE = "Baseline";
const POST_INTERVENTION = "Post-Intervention";
const HEDGEROWS = "Hedgerows";
const WATERCOURSES = "Watercourses";
const TREES = "Individual Trees";
const VERTICAL = "Vertical Area Habitats";
const AREA = "Area Habitats";
const FAIRLY_GOOD = "Fairly Good";
const FAIRLY_POOR = "Fairly Poor";

// The "Fairly" conditions the small site records, each raising FLAG7, by the
// table they are in, and the plain condition each becomes. The baseline
// tables hold every one; a post-intervention table holds those of the
// features it keeps a row for (the felled tree T001 has none).
const FAIRLY_BY_TABLE = {
  [`${AREA} ${BASELINE}`]: [FAIRLY_POOR],
  [`${AREA} ${POST_INTERVENTION}`]: [FAIRLY_POOR],
  [`${WATERCOURSES} ${BASELINE}`]: [FAIRLY_POOR, FAIRLY_GOOD],
  [`${WATERCOURSES} ${POST_INTERVENTION}`]: [FAIRLY_POOR, FAIRLY_GOOD],
  [`${TREES} ${BASELINE}`]: [FAIRLY_POOR, FAIRLY_GOOD],
  [`${TREES} ${POST_INTERVENTION}`]: [FAIRLY_POOR],
  [`${VERTICAL} ${BASELINE}`]: [FAIRLY_GOOD],
  [`${VERTICAL} ${POST_INTERVENTION}`]: [FAIRLY_GOOD],
};
const PLAIN_CONDITION = { [FAIRLY_POOR]: "Poor", [FAIRLY_GOOD]: "Good" };

// The small site's tree planted with no parent: it cannot be Retained, so it
// is left out.
const PLANTED_TREE = "T005";

/** Each "Fairly" condition in the tables `stages` names made a plain one. */
const plainConditions = (stages) =>
  Object.entries(FAIRLY_BY_TABLE)
    .filter(([table]) => stages.some((stage) => table.endsWith(stage)))
    .flatMap(([table, conditions]) =>
      conditions.map((condition) =>
        setValues(
          table,
          { [BASELINE_CONDITION]: PLAIN_CONDITION[condition] },
          { [BASELINE_CONDITION]: condition },
        ),
      ),
    );

const NO_FLAGS_FEATURES =
  'no "Fairly" condition (each Fairly Poor made Poor and each Fairly Good Good, as FLAG7 marks one) and no watercourse footprint (FLAG10)';

/**
 * The orange flag recipes, each built with recipes.mjs's `derivedFrom` from
 * `smallSite` or `smallSiteBaseline`, the small site's files; `accepted` is
 * the outcome for a file the service takes. All are passed in rather than
 * imported, as recipes.mjs imports this module.
 */
export function orangeFlagRecipes({
  derivedFrom,
  accepted,
  smallSite,
  smallSiteBaseline,
}) {
  return [
    derivedFrom(
      smallSiteBaseline,
      "valid/watercourse-footprint-baseline.gpkg",
      `\`${smallSiteBaseline}\` with the woodland ${FOOTPRINT_PARCEL} made a ${WATERCOURSE_FOOTPRINT} (V.Low, N/A - Other), a type no generator writes. Its area habitats show each case of a baseline habitat's orange flags: H001 none, H002 FLAG7 (Fairly Poor) and ${FOOTPRINT_PARCEL} FLAG10`,
      [
        setValues(
          AREA_BASELINE,
          {
            "Baseline Broad Habitat Type": WATERCOURSE_FOOTPRINT,
            "Baseline Habitat Type": WATERCOURSE_FOOTPRINT,
            "Baseline Distinctiveness": "V.Low",
            "Baseline Condition": "N/A - Other",
          },
          { [HABITAT_REF]: FOOTPRINT_PARCEL },
        ),
      ],
      `${accepted}, ${FOOTPRINT_PARCEL} saved with orange flag FLAG10`,
    ),
    derivedFrom(
      smallSite,
      "valid/no-flags.gpkg",
      `\`${smallSite}\` changed to raise no orange flag in either stage: ${NO_FLAGS_FEATURES} in its baseline, and every post-intervention feature Retained as its baseline one, as only a Created or Enhanced feature raises one (the tree ${PLANTED_TREE}, planted with no parent, left out; the felled tree T001 stays lost). For showing a project with no flags, whose left navigation has no Flags link`,
      [
        deleteRows(`${TREES} ${POST_INTERVENTION}`, {
          "Habitat Ref": PLANTED_TREE,
        }),
        ...plainConditions([BASELINE, POST_INTERVENTION]),
        ...[AREA, HEDGEROWS, WATERCOURSES, TREES, VERTICAL].map((layer) =>
          retainEveryRow(`${layer} ${POST_INTERVENTION}`),
        ),
      ],
      `${accepted}, with no orange flag saved in either stage`,
    ),
    derivedFrom(
      smallSiteBaseline,
      "valid/no-flags-baseline.gpkg",
      `\`${smallSiteBaseline}\` with ${NO_FLAGS_FEATURES}: the baseline stage of \`valid/no-flags.gpkg\``,
      plainConditions([BASELINE]),
      `${accepted}, with no orange flag saved`,
    ),
  ];
}
