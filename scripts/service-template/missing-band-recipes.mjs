/**
 * The recipes for the corpus's sites with a distinctiveness band missing: a
 * unit type with no habitat of one band in the baseline or in
 * post-intervention, so its trading summary lists the other bands and not
 * that one (BMD-1263). Kept apart from recipes.mjs, which lists them with the
 * rest.
 */

import { deleteRows, setValues } from "./derive.mjs";

const HABITAT_REF = "Habitat Ref";
const BASELINE_DISTINCTIVENESS = "Baseline Distinctiveness";
const PROPOSED_DISTINCTIVENESS = "Proposed Distinctiveness";
const MEDIUM = "Medium";
const LOW = "Low";

const AREA_BASELINE = "Area Habitats Baseline";
const AREA_POST = "Area Habitats Post-Intervention";
const TREES_BASELINE = "Individual Trees Baseline";
const TREES_POST = "Individual Trees Post-Intervention";
const VERTICAL_BASELINE = "Vertical Area Habitats Baseline";
const VERTICAL_POST = "Vertical Area Habitats Post-Intervention";
const HEDGEROWS_BASELINE = "Hedgerows Baseline";
const HEDGEROWS_POST = "Hedgerows Post-Intervention";
const WATERCOURSES_BASELINE = "Watercourses Baseline";
const WATERCOURSES_POST = "Watercourses Post-Intervention";

const DEFAULT_SITE = "valid/default-site.gpkg";
// Three Medium parcels, one of them replaced by a Low crop, with individual
// trees and three Low vertical area habitats: the smallest site to take a
// band out of the area habitats.
const SMALL_SITE = "valid/small-site.gpkg";

const byRef = (ref) => ({ [HABITAT_REF]: ref });

/**
 * Leave a band out of a layer in both stages: its baseline habitats and the
 * post-intervention rows that come from them. `createdToo` leaves out the
 * post-intervention rows proposed in the band as well, where the site has a
 * habitat of it Created with no parent.
 */
function bandLeftOut(baselineTable, postTable, band, createdToo = false) {
  const edits = [
    deleteRows(baselineTable, { [BASELINE_DISTINCTIVENESS]: band }),
    deleteRows(postTable, { [BASELINE_DISTINCTIVENESS]: band }),
  ];
  if (createdToo) {
    edits.push(deleteRows(postTable, { [PROPOSED_DISTINCTIVENESS]: band }));
  }
  return edits;
}

// The small site's trees. An individual tree is a Medium area habitat, so a
// site with no Medium area habitat has none.
const BASELINE_TREES = ["T001", "T002", "T003", "T004"];
const POST_TREES = ["T002", "T003", "T004", "T005"];

// The small site's parcel Created as Winter stubble, a Low crop, and the two
// it keeps as they are.
const CREATED_PARCEL = "H001";
const RETAINED_PARCELS = ["H002", "H003"];

// The Low habitat each of the small site's Medium baseline parcels becomes,
// at a condition the habitat takes.
const LOW_BASELINES = [
  [CREATED_PARCEL, "Cropland", "Non-cereal crops", "Condition Assessment N/A"],
  ["H002", "Woodland and forest", "Other coniferous woodland", "Fairly Poor"],
  ["H003", "Urban", "Vacant or derelict land", "Moderate"],
];

// The Medium field margin the Created parcel becomes, in place of its Low
// crop: a habitat other than its baseline's, so it is not one that gets worse.
const MEDIUM_MARGIN = {
  "Proposed Broad Habitat Type": "Cropland",
  "Proposed Habitat Type": "Arable field margins pollen and nectar",
  [PROPOSED_DISTINCTIVENESS]: MEDIUM,
  "Proposed Condition": "Condition Assessment N/A",
};

const habitatValues = (stage, [, broadHabitat, habitat, condition]) => ({
  [`${stage} Broad Habitat Type`]: broadHabitat,
  [`${stage} Habitat Type`]: habitat,
  [`${stage} Distinctiveness`]: LOW,
  [`${stage} Condition`]: condition,
});

/**
 * Make each of the small site's baseline parcels a Low habitat, in both
 * stages. A Retained parcel is proposed as the same habitat; the Created one
 * keeps the crop it is proposed as.
 */
function baselineParcelsMadeLow() {
  return LOW_BASELINES.flatMap((parcel) => {
    const [ref] = parcel;
    const baseline = habitatValues("Baseline", parcel);
    const proposed = RETAINED_PARCELS.includes(ref)
      ? habitatValues("Proposed", parcel)
      : {};
    return [
      setValues(AREA_BASELINE, baseline, byRef(ref)),
      setValues(AREA_POST, { ...baseline, ...proposed }, byRef(ref)),
    ];
  });
}

const LOW_BASELINE_LIST = LOW_BASELINES.map(
  ([ref, , habitat]) => `${ref} ${habitat}`,
).join(", ");

/**
 * The missing-band recipes, each built with recipes.mjs's `derived` (from
 * `valid/default-site.gpkg`) or `derivedFrom` (from another generated file);
 * `accepted` is the accepted outcome. All are passed in rather than imported,
 * as recipes.mjs imports this module.
 */
export function missingBandRecipes({ derived, derivedFrom, accepted }) {
  return [
    derivedFrom(
      SMALL_SITE,
      "valid/area-habitats-no-medium.gpkg",
      `\`${SMALL_SITE}\` with no Medium area habitat in either stage: its three baseline parcels made Low habitats (${LOW_BASELINE_LIST}), in both stages, and its individual trees, which are Medium area habitats, left out. ${CREATED_PARCEL} is still Created as Winter stubble and its vertical area habitats are Low, so the area habitats trading summary lists the Low band and not the Medium one (BMD-1263)`,
      [
        ...baselineParcelsMadeLow(),
        ...BASELINE_TREES.map((ref) => deleteRows(TREES_BASELINE, byRef(ref))),
        ...POST_TREES.map((ref) => deleteRows(TREES_POST, byRef(ref))),
      ],
      accepted,
    ),
    derivedFrom(
      SMALL_SITE,
      "valid/area-habitats-no-low.gpkg",
      `\`${SMALL_SITE}\` with no Low area habitat in either stage: its three vertical area habitats, each Low, left out, and ${CREATED_PARCEL} Created as Arable field margins pollen and nectar, a Medium habitat, in place of Winter stubble. Its other parcels and its individual trees are Medium, so the area habitats trading summary lists the Medium band and not the Low one (BMD-1263)`,
      [
        ...bandLeftOut(VERTICAL_BASELINE, VERTICAL_POST, LOW),
        setValues(AREA_POST, MEDIUM_MARGIN, byRef(CREATED_PARCEL)),
      ],
      accepted,
    ),
    derived(
      "valid/hedgerows-no-low.gpkg",
      `\`${DEFAULT_SITE}\` with no Low hedgerow in either stage: its Low baseline hedgerows left out, their post-intervention rows with them, and HG009, the Low hedgerow Created with no parent. Medium hedgerows are in both stages and Very low ones only Created, so the hedgerows trading summary lists the Medium and Very low bands and not the Low one (BMD-1263)`,
      bandLeftOut(HEDGEROWS_BASELINE, HEDGEROWS_POST, LOW, true),
      accepted,
    ),
    derived(
      "valid/watercourses-no-medium.gpkg",
      `\`${DEFAULT_SITE}\` with no Medium watercourse in either stage: its Medium baseline watercourses left out, their post-intervention rows with them. The culvert R001 is Retained and the culvert R003 Created with no parent, both Low, so the watercourses trading summary lists the Low band and not the Medium one (BMD-1263)`,
      bandLeftOut(WATERCOURSES_BASELINE, WATERCOURSES_POST, MEDIUM),
      accepted,
    ),
  ];
}
