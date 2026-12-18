/**
 * The recipes for the corpus's orange flag files: the small site's
 * baseline-stage file with one area habitat made a watercourse footprint, a
 * type no generator writes, so one upload shows every case a baseline
 * habitat's details page has; the small site changed so that its
 * post-intervention habitats raise every orange flag between them; and the
 * small site changed to raise no flag at all, in either stage, for the pages
 * that show only when a project has one. Kept apart from recipes.mjs, which
 * lists them with the rest.
 */

import { deleteRows, retainEveryRow, setValues } from "./derive.mjs";

const HABITAT_REF = "Habitat Ref";
const RETENTION = "Retention Category";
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

// The small site's watercourse wholly enhanced onto a longer route, which
// raises Check lengths (FLAG11) on its baseline watercourse.
const CHECK_LENGTHS_WATERCOURSE = "R005";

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

const COMMENT = "Comment";
const AREA_POST_INTERVENTION = `${AREA} ${POST_INTERVENTION}`;
const TREES_POST_INTERVENTION = `${TREES} ${POST_INTERVENTION}`;
const TREE_ADVANCE = "Habitat Created/Enhanced in advance/years";
const TREE_DELAY = "Delay in starting habitat creation/enhancement in years";
const ADVANCE = "Habitat created in advance/years";
const DELAY = "Delay in starting habitat creation/years";
const ONE_YEAR = "1";
const NO_YEARS = "0";
// The template leaves the delay blank on a habitat created in advance.
const BLANK = null;

// H003's baseline habitat, made a Low distinctiveness grassland in both
// stages so that its Enhanced habitat can move to a more distinctive one in
// another broad habitat.
const MODIFIED_GRASSLAND = {
  "Broad Habitat Type": "Grassland",
  "Habitat Type": "Modified grassland",
  Distinctiveness: "Low",
  Condition: "Poor",
};
const asBaseline = (fields) =>
  Object.fromEntries(
    Object.entries(fields).map(([column, value]) => [
      `${BASELINE} ${column}`,
      value,
    ]),
  );

// The small site's post-intervention habitats the every-flag file changes,
// each to raise the flags the metric gives the change. The small site's own
// Created and Enhanced habitats already raise FLAG1, FLAG5, FLAG6, FLAG7 and
// FLAG9; these add FLAG2, FLAG3, FLAG4, FLAG8 and FLAG10.
const EVERY_FLAG_EDITS = [
  // A watercourse footprint is Very Low, with a standard time of 0 years, so
  // it raises FLAG10 alone: no head start or delay flag, and no delay takes
  // it past 30 years.
  setValues(
    AREA_POST_INTERVENTION,
    {
      [RETENTION]: "Created",
      "Proposed Broad Habitat Type": WATERCOURSE_FOOTPRINT,
      "Proposed Habitat Type": WATERCOURSE_FOOTPRINT,
      "Proposed Distinctiveness": "V.Low",
      "Proposed Condition": "N/A - Other",
      [ADVANCE]: NO_YEARS,
      [DELAY]: NO_YEARS,
      [COMMENT]: "Created as a watercourse footprint (FLAG10)",
    },
    { [HABITAT_REF]: "H001" },
  ),
  setValues(AREA_BASELINE, asBaseline(MODIFIED_GRASSLAND), {
    [HABITAT_REF]: "H003",
  }),
  setValues(
    AREA_POST_INTERVENTION,
    {
      ...asBaseline(MODIFIED_GRASSLAND),
      [RETENTION]: "Enhanced",
      "Proposed Broad Habitat Type": "Heathland and shrub",
      "Proposed Habitat Type": "Mixed scrub",
      "Proposed Distinctiveness": "Medium",
      "Proposed Condition": "Moderate",
      [COMMENT]: "Enhanced into another broad habitat (FLAG8)",
    },
    { [HABITAT_REF]: "H003" },
  ),
  // A Moderate facade-bound green wall takes 1 year to reach Poor and 3 to
  // reach Moderate, so a year's head start has passed Poor (FLAG2).
  setValues(
    `${VERTICAL} ${POST_INTERVENTION}`,
    {
      [RETENTION]: "Created",
      "Proposed Habitat Type": "Facade-bound green wall",
      "Proposed Condition": "Moderate",
      [ADVANCE]: ONE_YEAR,
      [DELAY]: BLANK,
      [COMMENT]: "Created a year in advance, past Poor condition (FLAG2)",
    },
    { [HABITAT_REF]: "V001" },
  ),
  // A planted tree takes 10 years to reach Poor, so a year's head start has
  // not (FLAG3); in Good condition it takes 30+ years (FLAG9).
  setValues(
    TREES_POST_INTERVENTION,
    {
      [TREE_ADVANCE]: ONE_YEAR,
      [TREE_DELAY]: BLANK,
      [COMMENT]:
        "Planted a year in advance, short of Poor condition (FLAG3), and over 30 years to target (FLAG9)",
    },
    { [HABITAT_REF]: PLANTED_TREE },
  ),
  setValues(
    TREES_POST_INTERVENTION,
    {
      [TREE_ADVANCE]: ONE_YEAR,
      [TREE_DELAY]: BLANK,
      [COMMENT]: "Enhanced a year in advance (FLAG4)",
    },
    { [HABITAT_REF]: "T003" },
  ),
  // R005, a ditch wholly enhanced onto a longer route, raises Check lengths
  // (FLAG11) on its baseline watercourse. Made Fairly Poor in both stages,
  // still enhanced to Fairly Good, it raises FLAG7 there too: the baseline
  // watercourse with two flags.
  ...[BASELINE, POST_INTERVENTION].map((stage) =>
    setValues(
      `${WATERCOURSES} ${stage}`,
      { [BASELINE_CONDITION]: FAIRLY_POOR },
      { [HABITAT_REF]: CHECK_LENGTHS_WATERCOURSE },
    ),
  ),
];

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
      "valid/every-orange-flag.gpkg",
      `\`${smallSite}\` changed so that its Created and Enhanced post-intervention habitats raise every orange flag between them, each a case a habitat's details page shows: one flag (H001 FLAG10, H003 FLAG8, V001 FLAG2, T003 FLAG4, R005 and T002 FLAG7), two (T005 FLAG3 and FLAG9; HG001 and R002 FLAG5 and FLAG9; HG004, HG005b and R003 FLAG1 and FLAG6), three (V002 FLAG5, FLAG7 and FLAG9; V003 FLAG1, FLAG6 and FLAG7) and none (R004). H002, R006 and T004 stay Retained, with no flag, over a baseline habitat with FLAG7. H003's baseline habitat is made a Poor modified grassland in both stages, for its Enhanced habitat to change broad habitat. A watercourse footprint raises FLAG10 alone, so no habitat holds both FLAG9 and FLAG10. FLAG11 (Check lengths) is raised on a baseline watercourse: ${CHECK_LENGTHS_WATERCOURSE}, wholly enhanced onto a longer route, is made a Fairly Poor ditch in both stages, so its baseline watercourse holds FLAG7 and FLAG11, and its Enhanced watercourse FLAG7 alone`,
      EVERY_FLAG_EDITS,
      `${accepted}, each post-intervention habitat saved with the flags it names, and baseline watercourse ${CHECK_LENGTHS_WATERCOURSE} with FLAG7 and FLAG11`,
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
