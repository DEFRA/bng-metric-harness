/**
 * The recipe for the corpus's file of baseline orange flags: the small site's
 * baseline-stage file with one area habitat made a watercourse footprint, a
 * type no generator writes, so one upload shows every case a baseline
 * habitat's details page has. Kept apart from recipes.mjs, which lists it with
 * the rest.
 */

import { setValues } from "./derive.mjs";

const HABITAT_REF = "Habitat Ref";
const AREA_BASELINE = "Area Habitats Baseline";
const WATERCOURSE_FOOTPRINT = "Watercourse footprint";

// The small site's baseline area habitats: H001 raises no orange flag, H002
// (Fairly Poor) raises FLAG7, and H003 becomes a watercourse footprint, which
// raises FLAG10. A watercourse footprint takes only N/A - Other, so no
// baseline habitat can raise both.
const FOOTPRINT_PARCEL = "H003";

/**
 * The orange flag recipes, each built with recipes.mjs's `derivedFrom` from
 * `smallSiteBaseline`, the small site's baseline-stage file; `accepted` is
 * the outcome for a file the service takes. All three are passed in rather
 * than imported, as recipes.mjs imports this module.
 */
export function orangeFlagRecipes({
  derivedFrom,
  accepted,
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
  ];
}
