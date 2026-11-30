/**
 * The recipes for the corpus's irreplaceable-habitat fixtures: an area
 * habitat, a tree, and both in one file, marked irreplaceable, and a woodland
 * whose Irreplaceable Habitat is left blank. Kept apart from recipes.mjs, which lists them with
 * the rest; the trees' own blank and single-stage fixtures are in
 * tree-recipes.mjs.
 */

import { setValues } from "./derive.mjs";

const HABITAT_REF = "Habitat Ref";
const IRREPLACEABLE_HABITAT = "Irreplaceable Habitat";
const AREA_TABLES = [
  "Area Habitats Baseline",
  "Area Habitats Post-Intervention",
];
// The default site's Retained woodland, a habitat that can be irreplaceable.
const RETAINED_WOODLAND = "H002";

/**
 * The irreplaceable-habitat recipes, each built with recipes.mjs's
 * `generated` or `derived`, from `seed`. Passed in rather than imported, as
 * recipes.mjs imports this module.
 */
export function irreplaceableRecipes({ generated, derived, seed }) {
  return [
    generated(
      "attribute-problems/irreplaceable-area-habitat.gpkg",
      "`valid/default-site.gpkg` with its woodland parcel marked irreplaceable (Irreplaceable Habitat `Yes`) in both stages",
      "IRREPLACEABLE_HABITAT",
      { seed, irreplaceableLayers: ["habitats"] },
    ),
    // For a habitat that can be irreplaceable, such as a woodland, a blank is
    // not taken as No.
    derived(
      "attribute-problems/irreplaceable-area-habitat-blank.gpkg",
      `\`valid/default-site.gpkg\` with the Retained woodland ${RETAINED_WOODLAND}'s Irreplaceable Habitat left blank in both stages: a woodland can be irreplaceable, so it must say No`,
      AREA_TABLES.map((table) =>
        setValues(
          table,
          { [IRREPLACEABLE_HABITAT]: null },
          { [HABITAT_REF]: RETAINED_WOODLAND },
        ),
      ),
      "IRREPLACEABLE_HABITAT",
    ),
    // One error names both: the service refuses irreplaceable habitats and
    // trees with the one code.
    generated(
      "attribute-problems/irreplaceable-area-habitat-and-tree.gpkg",
      "`valid/default-site.gpkg` with its woodland parcel and one Retained tree (a veteran tree) marked irreplaceable, in both stages: one error names both",
      "IRREPLACEABLE_HABITAT",
      { seed, irreplaceableLayers: ["habitats", "trees"] },
    ),
    generated(
      "attribute-problems/irreplaceable-tree.gpkg",
      "`valid/default-site.gpkg` with one Retained tree marked irreplaceable (a veteran tree) in both stages",
      "IRREPLACEABLE_HABITAT",
      { seed, irreplaceableLayers: ["trees"] },
    ),
  ];
}
