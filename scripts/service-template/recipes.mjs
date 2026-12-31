/**
 * The recipes for the curated BNG Service template corpus in
 * example-files/service-template/ (BMD-1081): one entry per fixture, each with
 * a fixed file name and the one way it is built, so the whole corpus
 * regenerates to the same bytes.
 *
 * A recipe is one of:
 *   - generated: drawn by bng-library from a seed, with flaws and options;
 *   - derived:   another recipe's file, changed by the SQL edits listed
 *                (see derive.mjs), for schema faults and values no
 *                generator writes;
 *   - copied:    a file already in the harness, copied as it is;
 *   - written:   a file of the text given, for a file that is not a
 *                GeoPackage at all;
 *   - committed: a file kept as committed, which nothing here rebuilds
 *                (see bng-500-recipes.mjs);
 *   - workbook:  drawn by bng-library from a metric workbook, as
 *                generate:gpkg --from draws it (see workbook-recipes.mjs).
 *
 * The scenario corpus in service-template/permutations/ is built by
 * generate:scenarios, not from here.
 */

import { FORMAT_BNG_SERVICE, STAGE_BASELINE, listFlaws } from "#bng-lib";
import {
  addGeometryColumn,
  deleteRows,
  dropColumns,
  dropGeometryColumn,
  dropStage,
  dropTable,
  renameColumns,
  retypeColumns,
  setGeometryType,
  setSrs,
  setValues,
  setVersionRecord,
} from "./derive.mjs";
import { bng500Recipes } from "./bng-500-recipes.mjs";
import { createdAreaRecipes } from "./created-area-recipes.mjs";
import { edgeCaseRecipes } from "./edge-case-recipes.mjs";
import { irreplaceableRecipes } from "./irreplaceable-recipes.mjs";
import { malformedRecipes } from "./malformed-recipes.mjs";
import { missingBandRecipes } from "./missing-band-recipes.mjs";
import { orangeFlagRecipes } from "./orange-flag-recipes.mjs";
import { splitParcelRecipes } from "./split-parcel-recipes.mjs";
import { treeRecipes } from "./tree-recipes.mjs";
import { watercourseDistanceRecipes } from "./watercourse-distance-recipes.mjs";
import { workbookRecipes } from "./workbook-recipes.mjs";

export const KIND_GENERATED = "generated";
export const KIND_DERIVED = "derived";
export const KIND_COPIED = "copied";
export { KIND_WRITTEN } from "./malformed-recipes.mjs";
export { KIND_COMMITTED } from "./bng-500-recipes.mjs";
export { KIND_WORKBOOK } from "./workbook-recipes.mjs";

export const ACCEPTED = "accepted";
const SCHEMA_REFUSED =
  "refused: the file does not match the BNG Service template's schema";

// The family of files that each trip one geometry validator.
const SPATIAL_PROBLEMS = "spatial-problems";

// The seed every fixture uses unless it needs another site.
const SEED = 1;
const SMALL_SITE = 3;
const SMALL_SITE_PATH = "valid/small-site.gpkg";
const SMALL_SITE_BASELINE = "valid/small-site-baseline.gpkg";
const LARGE_SITE = 150;
// Enough hedgerows and watercourses drawn on the large site for each
// layer's baseline list and Created tab to hold about 30 rows, so a list has
// to scroll to reach a habitat in its middle.
const LONG_LIST_HEDGEROWS = 100;
const LONG_LIST_WATERCOURSES = 75;
// The legacy duplicate-habitat-ref fixture's size, kept.
const DUPLICATE_REF_SITE = 5;

// The file the invalid-schema fixtures are derived from.
const VALID_BASE = "valid/default-site.gpkg";

/** The families, in the order the README lists them. */
export const FAMILIES = [
  {
    dir: "valid",
    covers:
      "Valid files, combined and baseline-stage: each should upload cleanly",
  },
  {
    dir: SPATIAL_PROBLEMS,
    covers:
      "Valid schema, invalid geometry: each trips one geometry validator. Baseline-stage files, as the legacy family's are, so a broken parcel does not also break its post-intervention lineage. The files that move one of the default site's watercourses hold both stages: `remeandered-watercourse-outside.gpkg`, whose flaw is in the re-meandered channel, and the three that put a canal, a ditch or a culvert further outside the red line than its type allows (their accepted counterparts are in `valid/`). `untyped-watercourse-outside-over-limit-baseline.gpkg` does the same for a watercourse with no River Type (its accepted counterpart is in `incomplete/`)",
  },
  {
    dir: "invalid-schema",
    covers:
      "Wrong table or column shape, derived from `valid/default-site.gpkg` by SQL: trips schema comparison before any geometry check. Also a legacy-layout file",
  },
  {
    dir: "empty-layer",
    covers:
      "Valid schema, the area habitats layer present but with no rows. An empty hedgerows, rivers or trees layer is valid, so those files are in `valid/`",
  },
  {
    dir: "attribute-problems",
    covers:
      "Valid schema and geometry: an attribute value trips a later validator, or a habitat that gets worse breaks a rule the service refuses",
  },
  {
    dir: "lineage-problems",
    covers:
      "A post-intervention feature names its baseline parent wrongly. `npm run check:lineage` reports each file's own flaw, named in its file name",
  },
  {
    dir: "incomplete",
    covers:
      "A watercourse that gets worse, a tree Enhanced to a condition no better than its baseline one, or a created habitat with both advance and delay years, is recorded in a way the service saves as Incomplete rather than refuses. So is a baseline watercourse with no River Type, which may lie up to 10 m outside the red line",
  },
  {
    dir: "version-problems",
    covers:
      "The template version record is missing, doubled, unreadable or unsupported",
  },
  {
    dir: "bng-500",
    covers:
      "Real sites from the BNG500 corpus, built from real Defra metric workbooks as legacy files and converted by the BNG Service template's own converter (`old_to_new.py`, bng-metric-template) as a user converts a legacy file. They are what the converter wrote, before the manual steps it leaves to the user (its warnings), so each still holds values the template does not offer; the recipes list them, and the tests pin them. The legacy files they came from are gone, so they are kept as committed rather than rebuilt",
  },
  { dir: "malformed", covers: "Not a GeoPackage at all" },
  {
    dir: "filename-problems",
    covers: "A valid file; only the upload's own file name is invalid",
  },
];

const flawsByName = new Map(
  listFlaws({ format: FORMAT_BNG_SERVICE }).map((flaw) => [flaw.name, flaw]),
);

function flawInfo(name) {
  const flaw = flawsByName.get(name);
  if (!flaw) {
    throw new Error(`bng-library has no BNG Service flaw "${name}"`);
  }
  return flaw;
}

/**
 * What the README says for these flaws in place of bng-library's note: the
 * Incomplete outcomes, checked against DEFRA/bng-metric-backend#542
 * (BMD-1083) and #740 (BMD-1109), and why an empty optional layer is
 * accepted, in plain words.
 * Each wins over the library's code.
 */
const BACKEND_OUTCOMES = {
  "no-hedgerows": "accepted: a site need not have hedgerows",
  "no-rivers": "accepted: a site need not have watercourses",
  "no-trees": "accepted: a site need not have individual trees",
  "degrade-watercourse-advance-not-encroachment":
    "saved as Incomplete, with its years created in advance cleared",
  "degrade-watercourse-encroachment-no-advance":
    "accepted: its blank years created in advance are read as 0 (BMD-1207)",
  "untyped-watercourse-outside-at-limit":
    "saved as Incomplete, for want of a River Type: a watercourse with no type may lie up to 10 m outside the red line (BMD-1109)",
};

/**
 * What the service does with a file carrying the named flaw: ours where we
 * record it, else the library's code.
 */
function expectedForFlaw(name, flaw) {
  return BACKEND_OUTCOMES[name] ?? flaw.errorCode;
}

/**
 * A file bng-library draws. It marks no feature irreplaceable unless the
 * recipe asks: the service refuses an irreplaceable habitat, so a file that
 * should trip one check, or none, holds none.
 */
function generated(path, covers, expected, options) {
  return {
    path,
    kind: KIND_GENERATED,
    covers,
    expected,
    options: { irreplaceableLayers: [], ...options },
  };
}

/**
 * A file that carries one flaw, named for it, expecting the flaw's error, or
 * the outcome asked for where the service does not enforce it yet.
 */
function flawFixture(dir, name, options = {}) {
  const flaw = flawInfo(name);
  const suffix = options.stage === STAGE_BASELINE ? "-baseline" : "";
  return generated(
    `${dir}/${name}${suffix}.gpkg`,
    flaw.description,
    expectedForFlaw(name, flaw),
    { seed: SEED, flaws: [name], ...options },
  );
}

/**
 * A file derived from `valid/default-site.gpkg` by SQL edits, refused for its
 * schema unless the recipe says otherwise. `irreplaceableTables` names the
 * tables its edits mark a feature irreplaceable in, where they mark one.
 */
function derived(
  path,
  covers,
  edits,
  expected = SCHEMA_REFUSED,
  irreplaceableTables = [],
) {
  return {
    path,
    kind: KIND_DERIVED,
    covers,
    expected,
    from: VALID_BASE,
    edits,
    irreplaceableTables,
  };
}

/**
 * A file derived by SQL edits from `from`, a generated recipe other than
 * `valid/default-site.gpkg`: its baseline-stage file, or a flaw fixture.
 */
function derivedFrom(from, path, covers, edits, expected = SCHEMA_REFUSED) {
  return { ...derived(path, covers, edits, expected), from };
}

const HABITAT_REF = "Habitat Ref";
const RETENTION = "Retention Category";
const BASELINE_SIGNIFICANCE = "Baseline Strategic Significance";
const HIGH = "High";
// The default site's habitats these fixtures change: a Retained woodland and
// a Retained culvert.
const RETAINED_WOODLAND = "H002";
// The default site's demolished structure: a baseline row and no
// post-intervention one, so a blank Area fails only the Area check.
const DEMOLISHED_VERTICAL_HABITAT = "V004";
const RETAINED_CULVERT = "R001";

const VALID = [
  generated(
    VALID_BASE,
    "The default site, holding both stages and every feature only the new template records: vertical area habitats, comments, an Enhanced tree, habitats that get worse on each layer, a re-meandered and a shorter watercourse, Habitat Refs that repeat, and a habitat on each layer delayed by 30+ years. It marks nothing irreplaceable, as the service refuses an irreplaceable habitat (see `attribute-problems/irreplaceable-*.gpkg`)",
    ACCEPTED,
    { seed: SEED },
  ),
  generated(
    "valid/default-site-baseline.gpkg",
    "The default site's baseline-stage file: the post-intervention tables are present and empty",
    ACCEPTED,
    { seed: SEED, stage: STAGE_BASELINE },
  ),
  generated(
    "valid/plain-site.gpkg",
    "The default site without the template-only features: what the legacy generator draws, in the new format",
    ACCEPTED,
    { seed: SEED, templateFeatures: false },
  ),
  generated(
    SMALL_SITE_PATH,
    `A ${SMALL_SITE}-parcel site, holding both stages`,
    ACCEPTED,
    { seed: 2, numParcels: SMALL_SITE },
  ),
  generated(
    SMALL_SITE_BASELINE,
    "The small site's baseline-stage file",
    ACCEPTED,
    { seed: 2, numParcels: SMALL_SITE, stage: STAGE_BASELINE },
  ),
  generated(
    "valid/large-site.gpkg",
    `A ${LARGE_SITE}-parcel site, holding both stages`,
    ACCEPTED,
    { seed: 3, numParcels: LARGE_SITE },
  ),
  generated(
    "valid/large-site-baseline.gpkg",
    "The large site's baseline-stage file",
    ACCEPTED,
    { seed: 3, numParcels: LARGE_SITE, stage: STAGE_BASELINE },
  ),
  generated(
    "valid/long-lists.gpkg",
    `The large site with ${LONG_LIST_HEDGEROWS} hedgerows and ${LONG_LIST_WATERCOURSES} watercourses drawn, holding both stages: every habitat list and post-intervention tab long enough to scroll, for testing a return to a habitat's row`,
    ACCEPTED,
    {
      seed: 3,
      numParcels: LARGE_SITE,
      numHedgerows: LONG_LIST_HEDGEROWS,
      numRivers: LONG_LIST_WATERCOURSES,
    },
  ),
  ...splitParcelRecipes({ generated, accepted: ACCEPTED, seed: SEED }),
  {
    ...flawFixture("valid", "duplicate-habitat-ref", {
      numParcels: DUPLICATE_REF_SITE,
    }),
    covers: "Two habitat parcels share one Habitat Ref",
    expected: `${ACCEPTED} since BMD-1058, which lets habitats share a reference`,
  },
  {
    ...flawFixture("valid", "tiny-gap"),
    expected: `${ACCEPTED}: the gap is below the AREA_SUM_MISMATCH tolerance`,
  },
  // Saved Incomplete until BMD-1207 read a blank advance or delay as 0.
  flawFixture("valid", "degrade-watercourse-encroachment-no-advance"),
];

const SPATIAL = [
  "self-intersecting-redline",
  "bowtie-parcel",
  "overlapping-parcels",
  "parcel-outside-redline",
  "parcel-too-small",
  "hedgerow-outside",
  "watercourse-outside",
  "tree-outside",
  "iggi-outside",
  "area-sum-mismatch",
  "redline-not-in-england",
  "redline-too-large",
].map((name) => flawFixture(SPATIAL_PROBLEMS, name, { stage: STAGE_BASELINE }));

const AREA_BASELINE = "Area Habitats Baseline";
const HEDGEROWS_BASELINE = "Hedgerows Baseline";
const WATERCOURSES_BASELINE = "Watercourses Baseline";
const RED_LINE = "Red Line Boundary";
const BASELINE_CONDITION = "Baseline Condition";
const WGS84 = 4326;

const INVALID_SCHEMA = [
  derived(
    "invalid-schema/no-area-habitats-baseline-table.gpkg",
    `The \`${AREA_BASELINE}\` table is absent (contrast \`empty-layer/no-habitats.gpkg\`, where it is present but empty)`,
    [dropTable(AREA_BASELINE)],
  ),
  derived(
    "invalid-schema/no-post-intervention-tables.gpkg",
    "Every Post-Intervention table is absent: a baseline-stage file keeps them, empty",
    [dropStage("Post-Intervention")],
  ),
  derived(
    "invalid-schema/missing-columns-in-area-habitats.gpkg",
    `\`${AREA_BASELINE}\` has no \`Baseline Condition\` or \`Area\` column`,
    [dropColumns(AREA_BASELINE, [BASELINE_CONDITION, "Area"])],
  ),
  derived(
    "invalid-schema/wrong-column-names-in-area-habitats.gpkg",
    `\`${AREA_BASELINE}\` names \`Baseline Habitat Type\` as \`Habitat Type\`, and \`Baseline Condition\` as \`Condition\``,
    [
      renameColumns(AREA_BASELINE, {
        "Baseline Habitat Type": "Habitat Type",
        [BASELINE_CONDITION]: "Condition",
      }),
    ],
  ),
  derived(
    "invalid-schema/wrong-column-data-types-in-area-habitats.gpkg",
    `\`${AREA_BASELINE}\` declares \`Area\` as TEXT and \`Habitat Ref\` as INTEGER`,
    [retypeColumns(AREA_BASELINE, { Area: "TEXT", "Habitat Ref": "INTEGER" })],
  ),
  derived(
    "invalid-schema/wrong-geometry-type-in-area-habitats.gpkg",
    `\`${AREA_BASELINE}\` declares its geometry LINESTRING; the template's is POLYGON`,
    [setGeometryType(AREA_BASELINE, "LINESTRING")],
  ),
  derived(
    "invalid-schema/wrong-geometry-type-in-hedgerows.gpkg",
    `\`${HEDGEROWS_BASELINE}\` declares its geometry POLYGON; the template's is LINESTRING`,
    [setGeometryType(HEDGEROWS_BASELINE, "POLYGON")],
  ),
  derived(
    "invalid-schema/wrong-geometry-type-in-watercourses.gpkg",
    `\`${WATERCOURSES_BASELINE}\` declares its geometry POLYGON; the template's is LINESTRING`,
    [setGeometryType(WATERCOURSES_BASELINE, "POLYGON")],
  ),
  derived(
    "invalid-schema/wrong-geometry-type-in-red-line-boundary.gpkg",
    `\`${RED_LINE}\` declares its geometry POINT; the template's is POLYGON`,
    [setGeometryType(RED_LINE, "POINT")],
  ),
  derived(
    "invalid-schema/red-line-boundary-wrong-spatial-reference.gpkg",
    `\`${RED_LINE}\` is registered in WGS 84 (srs_id ${WGS84}) rather than British National Grid (27700); its coordinates are unchanged`,
    [setSrs(RED_LINE, WGS84)],
  ),
  derived(
    "invalid-schema/wrong-geometry-column-name-in-red-line-boundary.gpkg",
    `\`${RED_LINE}\`'s geometry column is named \`geometry\`; the template's is \`geom\``,
    [renameColumns(RED_LINE, { geom: "geometry" })],
  ),
  derived(
    "invalid-schema/no-geometry-column-in-red-line-boundary.gpkg",
    `\`${RED_LINE}\` has no geometry column`,
    [dropGeometryColumn(RED_LINE)],
  ),
  derived(
    "invalid-schema/multiple-geometry-columns-in-red-line-boundary.gpkg",
    `\`${RED_LINE}\` registers a second, empty geometry column, \`geom2\``,
    [addGeometryColumn(RED_LINE, "geom2", "POLYGON")],
  ),
  {
    path: "invalid-schema/legacy-template.gpkg",
    kind: KIND_COPIED,
    covers:
      "A valid file in the legacy (Natural England) template, uploaded where the BNG Service template is expected",
    expected: SCHEMA_REFUSED,
    source:
      "example-files/legacy-template/Baseline - complete with area refs.gpkg",
  },
];

const EMPTY_LAYER = [flawFixture("empty-layer", "no-habitats")];

// A layer other than the area habitats may be empty: a site need not have
// hedgerows, watercourses or trees.
const OPTIONAL_LAYER_EMPTY = ["no-hedgerows", "no-rivers", "no-trees"].map(
  (name) => flawFixture("valid", name),
);

const ATTRIBUTE = [
  "distinctiveness-out-of-scope",
  "missing-habitat-ref",
  "habitat-ref-invalid-characters",
  "degrade-watercourse-retained-and-created",
  "degrade-habitat-ref-blank",
].map((name) => flawFixture("attribute-problems", name));

const BASELINE_SIGNIFICANCE_HIGH = derived(
  "valid/baseline-significance-high.gpkg",
  `\`valid/default-site.gpkg\` with the Retained woodland ${RETAINED_WOODLAND}'s Baseline Strategic Significance \`${HIGH}\` in both stages: a value the template's drop-down does not offer, as the Metric guide puts every baseline habitat at Low`,
  [
    setValues(
      AREA_BASELINE,
      { [BASELINE_SIGNIFICANCE]: HIGH },
      { [HABITAT_REF]: RETAINED_WOODLAND },
    ),
    setValues(
      "Area Habitats Post-Intervention",
      { [BASELINE_SIGNIFICANCE]: HIGH },
      { [HABITAT_REF]: RETAINED_WOODLAND, [RETENTION]: "Retained" },
    ),
  ],
  `${ACCEPTED}, its baseline strategic significance stored and priced as Low`,
);

const VERTICAL_AREA_MISSING = derived(
  "attribute-problems/vertical-area-missing.gpkg",
  `\`valid/default-site.gpkg\` with the Area left blank on ${DEMOLISHED_VERTICAL_HABITAT}, a vertical area habitat (the demolished structure, so it has no post-intervention row). The surveyor types this Area in hectares, as a line cannot give it`,
  [
    setValues(
      "Vertical Area Habitats Baseline",
      { Area: null },
      { [HABITAT_REF]: DEMOLISHED_VERTICAL_HABITAT },
    ),
  ],
  "VERTICAL_HABITAT_AREA_NOT_POSITIVE",
);

const ADVANCE_YEARS = "Habitat created in advance/years";
const PROPOSED_CONDITION = "Proposed Condition";
const DEGRADE_REFUSED = "STAGED_HABITAT_DEGRADE_NOT_VALID";

// The default site's habitats that get worse, one on each layer the guide's
// steps hold: each Created again in its parent's own type, linked to it, in a
// lower condition, 30+ years in advance, as the guide asks ("Habitat
// retention"). Each fixture breaks one step on one of them, with no delay.
const WORSE_HABITATS = [
  ["area", "Area Habitats", "an area habitat", "H043", "Moderate"],
  [
    "vertical-area",
    "Vertical Area Habitats",
    "a vertical area habitat",
    "V005",
    "Good",
  ],
  ["hedgerow", "Hedgerows", "a hedgerow", "HG017", "Moderate"],
];

const DEGRADE_REFUSALS = WORSE_HABITATS.flatMap(
  ([name, layer, habitat, ref, baselineCondition]) => {
    const created = { [HABITAT_REF]: ref, [RETENTION]: "Created" };
    const table = `${layer} Post-Intervention`;
    return [
      derived(
        `attribute-problems/degrade-${name}-advance-missing.gpkg`,
        `\`valid/default-site.gpkg\` with ${ref}, ${habitat} that gets worse (Created in its own type, linked to its parent, in a lower condition, with no delay), given no years created in advance, where the Metric asks for 30 plus`,
        [setValues(table, { [ADVANCE_YEARS]: null }, created)],
        DEGRADE_REFUSED,
      ),
      derived(
        `attribute-problems/degrade-${name}-not-worse.gpkg`,
        `\`valid/default-site.gpkg\` with ${ref}, ${habitat} Created in its own type, linked to its parent, 30+ years in advance, with no delay, given its baseline condition (${baselineCondition}): kept as it was, it should be Retained, or given a delay if it is cleared and put back`,
        [
          setValues(
            table,
            { [PROPOSED_CONDITION]: baselineCondition },
            created,
          ),
        ],
        DEGRADE_REFUSED,
      ),
    ];
  },
);

const NATURAL_WATERCOURSE_LOST = derived(
  "attribute-problems/watercourse-culvert-left-out.gpkg",
  `\`valid/default-site.gpkg\` with the Retained culvert ${RETAINED_CULVERT}'s post-intervention row left out, so it is lost. Only a canal or a ditch may be lost; this stands in for a natural river left out (see the gaps below)`,
  [
    deleteRows("Watercourses Post-Intervention", {
      [HABITAT_REF]: RETAINED_CULVERT,
    }),
  ],
  "STAGED_NATURAL_WATERCOURSE_LOST",
);

const LINEAGE = [
  "lineage-parent-missing",
  "lineage-parent-unknown",
  "lineage-parent-wrong",
  "lineage-parent-geom-mismatch",
  "lineage-parent-geom-missing",
].map((name) => flawFixture("lineage-problems", name));

const INCOMPLETE = [
  "advance-delay-both-set",
  "degrade-watercourse-advance-not-encroachment",
].map((name) => flawFixture("incomplete", name));

const VERSION = [
  "version-record-missing",
  "version-record-duplicated",
  "version-unsupported",
].map((name) => flawFixture("version-problems", name));

const VERSION_INVALID = derived(
  "version-problems/version-record-invalid.gpkg",
  "`valid/default-site.gpkg` with a template version record that names the bng-service format but no version, so it cannot be read",
  [setVersionRecord(JSON.stringify({ format: FORMAT_BNG_SERVICE }))],
  "TEMPLATE_VERSION_INVALID",
);

const FILENAME = [
  {
    path: "filename-problems/default site [invalid chars].gpkg",
    kind: KIND_DERIVED,
    covers:
      "`valid/default-site.gpkg` byte for byte; the brackets are invalid in an uploaded file name",
    expected:
      "refused: the file name has characters `SAFE_FILENAME_RE` forbids",
    from: VALID_BASE,
    edits: [],
  },
];

export const RECIPES = [
  ...VALID,
  ...workbookRecipes({ accepted: ACCEPTED }),
  ...OPTIONAL_LAYER_EMPTY,
  ...SPATIAL,
  ...INVALID_SCHEMA,
  ...EMPTY_LAYER,
  ...ATTRIBUTE,
  BASELINE_SIGNIFICANCE_HIGH,
  ...orangeFlagRecipes({
    derivedFrom,
    accepted: ACCEPTED,
    smallSite: SMALL_SITE_PATH,
    smallSiteBaseline: SMALL_SITE_BASELINE,
  }),
  VERTICAL_AREA_MISSING,
  ...createdAreaRecipes({ derived, accepted: ACCEPTED }),
  ...DEGRADE_REFUSALS,
  NATURAL_WATERCOURSE_LOST,
  ...irreplaceableRecipes({
    generated,
    derived,
    accepted: ACCEPTED,
    seed: SEED,
  }),
  ...treeRecipes({ derived, accepted: ACCEPTED }),
  ...edgeCaseRecipes({ derived, derivedFrom, accepted: ACCEPTED }),
  ...missingBandRecipes({ derived, derivedFrom, accepted: ACCEPTED }),
  ...LINEAGE,
  ...INCOMPLETE,
  ...watercourseDistanceRecipes({
    flawFixture,
    accepted: ACCEPTED,
    spatialProblems: SPATIAL_PROBLEMS,
  }),
  ...VERSION,
  VERSION_INVALID,
  ...bng500Recipes(),
  ...malformedRecipes(),
  ...FILENAME,
];

/**
 * What the corpus cannot hold yet, listed in its README so the gap is
 * visible rather than silent.
 */
export const GAPS = [
  "A natural river left out, and an irreplaceable tree that gets worse: the service refuses either file for another reason first, so a fixture could not show the rule. Natural rivers (Other rivers and streams, High; Priority habitat, V.High) are out of the service's scope, and only canals and ditches may be lost (a culvert left out is refused, STAGED_NATURAL_WATERCOURSE_LOST: `attribute-problems/watercourse-culvert-left-out.gpkg`); an irreplaceable tree is refused whether or not it gets worse (`attribute-problems/irreplaceable-tree.gpkg`).",
];

/** The recipe that builds `recipePath`. */
export function recipeFor(recipePath) {
  const recipe = RECIPES.find((r) => r.path === recipePath);
  if (!recipe) {
    throw new Error(`no recipe builds ${recipePath}`);
  }
  return recipe;
}
