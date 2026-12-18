/**
 * The recipes for the corpus's irreplaceable-habitat fixtures: an area
 * habitat, a vertical area habitat, a tree, and an area habitat and a tree in
 * one file, marked irreplaceable; an area habitat marked at post-intervention
 * only; a woodland whose Irreplaceable Habitat is left blank; and a file the
 * service accepts with it left blank where a habitat cannot be irreplaceable.
 * Kept apart from recipes.mjs, which lists them with the rest; the trees' own
 * blank and single-stage fixtures are in tree-recipes.mjs.
 */

import { setValues } from "./derive.mjs";

const HABITAT_REF = "Habitat Ref";
const IRREPLACEABLE_HABITAT = "Irreplaceable Habitat";
const AREA_BASELINE = "Area Habitats Baseline";
const AREA_POST = "Area Habitats Post-Intervention";
const AREA_TABLES = [AREA_BASELINE, AREA_POST];
const VERTICAL_TABLES = [
  "Vertical Area Habitats Baseline",
  "Vertical Area Habitats Post-Intervention",
];
const YES = "Yes";
const COMMENT = "Comment";
// U+FFFD, what bytes that are not valid UTF-8 are read as.
const COMMENT_INVALID = "Grazed by sheep on the \uFFFD north field";
// The default site's Retained woodland, a habitat that can be irreplaceable.
const RETAINED_WOODLAND = "H002";
// The default site's Retained green wall. No vertical area habitat can be
// irreplaceable: the template offers it No alone.
const RETAINED_GREEN_WALL = "V001";
// The default site's Enhanced grassland, which cannot be irreplaceable.
const ENHANCED_GRASSLAND = "H001";
// The default site's Scot's pine woodland, Created on tall forbs: a woodland,
// but one with no Baseline Habitat Type that can be irreplaceable.
const CREATED_WOODLAND = "H015";

/** Set one habitat's Irreplaceable Habitat in each of `tables`. */
function setIrreplaceable(tables, ref, value) {
  return tables.map((table) =>
    setValues(
      table,
      { [IRREPLACEABLE_HABITAT]: value },
      { [HABITAT_REF]: ref },
    ),
  );
}

/**
 * The irreplaceable-habitat recipes, each built with recipes.mjs's
 * `generated` or `derived`, from `seed`; `accepted` is its outcome for a file
 * the service takes. Passed in rather than imported, as
 * recipes.mjs imports this module.
 */
export function irreplaceableRecipes({
  generated,
  derived,
  derivedFromVersion10,
  accepted,
  seed,
}) {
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
      setIrreplaceable(AREA_TABLES, RETAINED_WOODLAND, null),
      "IRREPLACEABLE_HABITAT",
    ),
    // The check reads each stage's tables, so either stage alone refuses it.
    // Only a version 1.0 file can mark the post-intervention row alone: from
    // 1.1 the row reads it from its parent.
    derivedFromVersion10(
      "attribute-problems/irreplaceable-area-habitat-post-intervention-only.gpkg",
      `\`valid/default-site-version-1-0.gpkg\` with the Retained woodland ${RETAINED_WOODLAND} marked irreplaceable (Irreplaceable Habitat \`Yes\`) at post-intervention only, its baseline row left No. Only a template version 1.0 file can hold it`,
      setIrreplaceable([AREA_POST], RETAINED_WOODLAND, YES),
      "IRREPLACEABLE_HABITAT",
      [AREA_POST],
    ),
    // With a second problem the service lists both, so the irreplaceable
    // habitat is shown in the problems list rather than on its own page.
    derived(
      "attribute-problems/irreplaceable-area-habitat-and-comment-invalid.gpkg",
      `\`valid/default-site.gpkg\` with the Retained woodland ${RETAINED_WOODLAND} marked irreplaceable (Irreplaceable Habitat \`Yes\`) in both stages, and the grassland ${ENHANCED_GRASSLAND}'s baseline Comment holding U+FFFD: a second problem, so the irreplaceable habitat is listed with the other`,
      [
        ...setIrreplaceable(AREA_TABLES, RETAINED_WOODLAND, YES),
        setValues(
          AREA_BASELINE,
          { [COMMENT]: COMMENT_INVALID },
          { [HABITAT_REF]: ENHANCED_GRASSLAND },
        ),
      ],
      "IRREPLACEABLE_HABITAT",
      AREA_TABLES,
    ),
    // "Yes" is refused on any habitat, even one the template offers No alone.
    derived(
      "attribute-problems/irreplaceable-vertical-area-habitat.gpkg",
      `\`valid/default-site.gpkg\` with the Retained green wall ${RETAINED_GREEN_WALL} marked irreplaceable (Irreplaceable Habitat \`Yes\`) in both stages. The template offers a vertical area habitat No alone, so it stands for a file edited outside QGIS`,
      setIrreplaceable(VERTICAL_TABLES, RETAINED_GREEN_WALL, YES),
      "IRREPLACEABLE_HABITAT",
      VERTICAL_TABLES,
    ),
    // A blank is taken as No for a habitat that cannot be irreplaceable.
    derived(
      "valid/irreplaceable-blank-where-not-needed.gpkg",
      `\`valid/default-site.gpkg\` with Irreplaceable Habitat left blank, in both stages, for the Enhanced grassland ${ENHANCED_GRASSLAND}, the Retained green wall ${RETAINED_GREEN_WALL} and the woodland ${CREATED_WOODLAND}, Created on tall forbs: none of them can be irreplaceable, as the template's list keys on the Baseline Habitat Type`,
      [
        ...setIrreplaceable(AREA_TABLES, ENHANCED_GRASSLAND, null),
        ...setIrreplaceable(VERTICAL_TABLES, RETAINED_GREEN_WALL, null),
        ...setIrreplaceable(AREA_TABLES, CREATED_WOODLAND, null),
      ],
      accepted,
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
