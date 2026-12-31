import { spawnSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import Database from "better-sqlite3";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  CONDITIONS,
  FORMAT_BNG_SERVICE,
  checkLineage,
  checkTemplateValues,
  listFlaws,
  readVersionRecords,
} from "#bng-lib";
import { polygonAreaSqm, wkbToGeoJSON } from "#gpkg-io";
import { checkFile } from "../../../scripts/lineage-check.mjs";
import {
  buildRecipe,
  familyFiles,
  removeStaleFiles,
  sameFixture,
} from "../../../scripts/service-template/build.mjs";
import { renderReadme } from "../../../scripts/service-template/readme.mjs";
import { splitParcels, threeWaySplitParcels } from "../gpkg/_split-parcels.mjs";
import { worseRows } from "../gpkg/_worse-rows.mjs";
import {
  FAMILIES,
  KIND_COMMITTED,
  KIND_DERIVED,
  KIND_GENERATED,
  KIND_WORKBOOK,
  RECIPES,
  recipeFor,
} from "../../../scripts/service-template/recipes.mjs";
import {
  LONG_LIST_MIN_ROWS,
  LONG_LIST_MIN_TAB_ROWS,
  LONG_LISTS_PATH,
} from "../../../scripts/service-template/long-list-recipes.mjs";

const ROOT = path.resolve(import.meta.dirname, "../../..");
const CORPUS = path.join(ROOT, "example-files/service-template");
const GENERATE = path.join(ROOT, "scripts/gen-service-template.mjs");
const NOT_A_GEOPACKAGE = "malformed/not-a-geopackage.gpkg";
const LEGACY_LAYOUT = "invalid-schema/legacy-template.gpkg";

const COMMITTED = RECIPES.filter((r) => r.kind === KIND_COMMITTED);
// A committed file is copied, not rebuilt, so comparing it proves nothing.
const BUILDABLE = RECIPES.filter((r) => r.kind !== KIND_COMMITTED);

let outDir;
// Building every recipe takes a few seconds alone, and longer beside the rest
// of the suite: more than the default hook timeout.
const BUILD_TIMEOUT = 60_000;
// Inside the harness, as --outdir must be; test-data/ is gitignored.
beforeAll(() => {
  const testData = path.join(ROOT, "test-data");
  mkdirSync(testData, { recursive: true });
  outDir = mkdtempSync(path.join(testData, "service-template-"));
  for (const recipe of BUILDABLE) {
    buildRecipe(recipe, outDir);
  }
}, BUILD_TIMEOUT);
afterAll(() => {
  rmSync(outDir, { recursive: true, force: true });
});

const built = (recipe) => path.join(outDir, recipe.path);

function versionRecords(file) {
  const db = new Database(file, { readonly: true });
  try {
    return readVersionRecords(db);
  } finally {
    db.close();
  }
}

function tableNames(file) {
  const db = new Database(file, { readonly: true });
  try {
    return db
      .prepare("SELECT name FROM sqlite_master WHERE type = 'table'")
      .all()
      .map((row) => row.name);
  } finally {
    db.close();
  }
}

describe("the service-template recipes", () => {
  it("name each file once, inside one of the families", () => {
    const paths = RECIPES.map((r) => r.path);
    expect(new Set(paths).size).toBe(paths.length);
    const dirs = new Set(FAMILIES.map((f) => f.dir));
    for (const recipePath of paths) {
      expect(dirs.has(recipePath.split("/")[0])).toBe(true);
    }
  });

  it("build a fixture for every BNG Service flaw bng-library writes", () => {
    const covered = new Set(RECIPES.flatMap((r) => r.options?.flaws ?? []));
    const missing = listFlaws({ format: FORMAT_BNG_SERVICE })
      .map((f) => f.name)
      .filter((name) => !covered.has(name));
    expect(missing).toEqual([]);
  });

  it("derive only from a generated recipe", () => {
    for (const recipe of RECIPES.filter((r) => r.kind === KIND_DERIVED)) {
      expect(recipeFor(recipe.from).kind).toBe("generated");
    }
  });
});

describe("the committed service-template corpus", () => {
  it("is exactly what the recipes build, byte for byte (AC2)", () => {
    const differ = BUILDABLE.filter((recipe) => {
      const committed = path.join(CORPUS, recipe.path);
      return (
        !existsSync(committed) ||
        !sameFixture(readFileSync(committed), readFileSync(built(recipe)))
      );
    }).map((r) => r.path);
    expect(
      differ,
      "Regenerate the corpus with `npm run generate:service-template` and commit it, if the change is meant (a bng-library repin, or a SQLite upgrade that changes how files are laid out)",
    ).toEqual([]);
  });

  it("holds no file a recipe does not build", () => {
    const known = new Set(RECIPES.map((r) => r.path));
    expect(familyFiles(CORPUS).filter((f) => !known.has(f))).toEqual([]);
  });

  it("has the README the recipes write", () => {
    expect(readFileSync(path.join(CORPUS, "README.md"), "utf8")).toBe(
      renderReadme(),
    );
  });
});

// The units of each layer's Area, checked against the geometry rather than
// the generator, so a pin that wrote the wrong unit, and a corpus rebuilt
// from it, would still fail (BMD-1084). An area habitat's Area is its
// polygon's area in hectares. A vertical area habitat's is the area the
// surveyor typed in, also in hectares, so in square metres it is its line's
// length times a wall height: typed in square metres it would be ten
// thousand times too large.
const SQ_METRES_PER_HECTARE = 10_000;
// bng-500/'s converter rounds Area to 4 decimal places of a hectare: a
// square metre, so up to half of one either way. A wrong unit is out by a
// factor of ten thousand.
const AREA_TOLERANCE_SQ_M = 0.5 + 1e-6;
const MIN_WALL_HEIGHT_M = 1;
const MAX_WALL_HEIGHT_M = 50;
const STAGES = ["Baseline", "Post-Intervention"];

function lineLength(coordinates) {
  return coordinates
    .slice(1)
    .reduce(
      (sum, [x, y], i) =>
        sum + Math.hypot(x - coordinates[i][0], y - coordinates[i][1]),
      0,
    );
}

/**
 * Every row of a layer, at both stages, across the corpus, with its file.
 * The malformed and invalid-schema fixtures are broken on purpose: a file
 * SQLite cannot read, or a table without an Area or geometry column, holds
 * no area to check.
 */
function corpusRows(layer) {
  return familyFiles(CORPUS).flatMap((file) => {
    const db = new Database(path.join(CORPUS, file), { readonly: true });
    try {
      return STAGES.map((stage) => `${layer} ${stage}`).flatMap((table) => {
        const columns = new Set(
          db
            .prepare(`PRAGMA table_info("${table}")`)
            .all()
            .map((c) => c.name),
        );
        if (!columns.has("Area") || !columns.has("geom")) {
          return [];
        }
        return db
          .prepare(
            `SELECT "Habitat Ref" AS ref, Area AS area, geom FROM "${table}"`,
          )
          .all()
          .map((row) => ({ file, table, ...row }));
      });
    } catch (error) {
      if (error.code === "SQLITE_NOTADB") {
        return [];
      }
      throw error;
    } finally {
      db.close();
    }
  });
}

describe("the committed service-template corpus's areas", () => {
  it("gives each area habitat its polygon's area in hectares", () => {
    const rows = corpusRows("Area Habitats").filter(
      (r) => r.geom && typeof r.area === "number",
    );
    const wrong = rows
      .map((r) => ({ ...r, sqm: polygonAreaSqm(wkbToGeoJSON(r.geom)) }))
      // A shape with no area (a bowtie) is a geometry flaw, not a unit.
      .filter((r) => r.sqm > 0)
      .filter(
        (r) =>
          Math.abs(r.area * SQ_METRES_PER_HECTARE - r.sqm) >
          AREA_TOLERANCE_SQ_M,
      )
      .map((r) => `${r.file} ${r.table} ${r.ref}: ${r.area}`);
    expect(rows.length).toBeGreaterThan(0);
    expect(wrong).toEqual([]);
  });

  it("gives each vertical area habitat its typed area in hectares", () => {
    const rows = corpusRows("Vertical Area Habitats").filter(
      (r) => r.geom && typeof r.area === "number",
    );
    const wrong = rows
      // A line of any other kind has no length lineLength can measure, and
      // a height that is not a number passes every comparison, so both fail.
      .filter((r) => {
        const geometry = wkbToGeoJSON(r.geom);
        if (geometry.type !== "LineString") {
          return true;
        }
        const height =
          (r.area * SQ_METRES_PER_HECTARE) / lineLength(geometry.coordinates);
        return (
          !Number.isFinite(height) ||
          height < MIN_WALL_HEIGHT_M ||
          height > MAX_WALL_HEIGHT_M
        );
      })
      .map((r) => `${r.file} ${r.table} ${r.ref}: ${r.area}`);
    expect(rows.length).toBeGreaterThan(0);
    expect(wrong).toEqual([]);
  });

  // DEFRA/bng-library#126 moved this from 0.009332 (hectares) to 93 (square
  // metres); DEFRA/bng-library#132 back to hectares, at the same 93 m².
  it.each(STAGES)(
    "holds V001 at 0.0093 ha (93 m²) in valid/default-site.gpkg's %s table",
    (stage) => {
      const db = new Database(path.join(CORPUS, "valid/default-site.gpkg"), {
        readonly: true,
      });
      try {
        expect(
          db
            .prepare(
              `SELECT Area AS area FROM "Vertical Area Habitats ${stage}" WHERE "Habitat Ref" = 'V001'`,
            )
            .get().area,
        ).toBe(0.0093);
      } finally {
        db.close();
      }
    },
  );
});

const IRREPLACEABLE = "Irreplaceable Habitat";
const YES = "Yes";
// The tables each layer bng-library's irreplaceableLayers names is on.
const LAYER_TABLES = {
  habitats: ["Area Habitats Baseline", "Area Habitats Post-Intervention"],
  trees: ["Individual Trees Baseline", "Individual Trees Post-Intervention"],
};

/** The feature tables of `file` that hold a row marked irreplaceable. */
function irreplaceableTables(file) {
  const db = new Database(file, { readonly: true });
  try {
    const tables = db
      .prepare(
        "SELECT table_name AS name FROM gpkg_contents WHERE data_type = 'features'",
      )
      .all()
      .map((row) => row.name);
    return tables.filter((table) => {
      const columns = db.pragma(`table_info("${table}")`).map((c) => c.name);
      return (
        columns.includes(IRREPLACEABLE) &&
        db
          .prepare(`SELECT 1 FROM "${table}" WHERE "${IRREPLACEABLE}" = ?`)
          .get(YES) !== undefined
      );
    });
  } finally {
    db.close();
  }
}

const THIRTY_PLUS = "30+";
const ADVANCE = "Habitat created in advance/years";
const DELAY = "Delay in starting habitat creation/years";
// Each post-intervention table, with its advance and delay columns.
const TIMING_COLUMNS = {
  "Area Habitats Post-Intervention": [ADVANCE, DELAY],
  "Hedgerows Post-Intervention": [ADVANCE, DELAY],
  "Watercourses Post-Intervention": [ADVANCE, DELAY],
  "Vertical Area Habitats Post-Intervention": [ADVANCE, DELAY],
  "Individual Trees Post-Intervention": [
    "Habitat Created/Enhanced in advance/years",
    "Delay in starting habitat creation/enhancement in years",
  ],
};

/** The rows of each post-intervention table of `file` delayed by 30+ years. */
function thirtyPlusDelays(file) {
  const db = new Database(file, { readonly: true });
  try {
    return Object.fromEntries(
      Object.entries(TIMING_COLUMNS).map(([table, [advance, delay]]) => {
        const rows = db
          .prepare(
            `SELECT "Retention Category" AS retention, "${advance}" AS advance FROM "${table}" WHERE "${delay}" = ?`,
          )
          .all(THIRTY_PLUS);
        return [table, rows];
      }),
    );
  } finally {
    db.close();
  }
}

/** Every [x, y] position in a GeoJSON geometry's coordinates. */
const positionsOf = (coordinates) =>
  typeof coordinates[0] === "number"
    ? [coordinates]
    : coordinates.flatMap(positionsOf);

/**
 * The layers whose extent in gpkg_contents is not the envelope of their
 * rows, each with both. A layer with no geometry column, or two, is skipped:
 * only an invalid-schema edit makes one.
 */
function staleExtents(file) {
  const db = new Database(file, { readonly: true });
  try {
    const registers = db
      .prepare(
        "SELECT table_name, column_name FROM gpkg_geometry_columns WHERE table_name IN (SELECT table_name FROM gpkg_geometry_columns GROUP BY table_name HAVING COUNT(*) = 1)",
      )
      .all();
    return registers.flatMap(({ table_name: table, column_name: column }) => {
      const xs = [];
      const ys = [];
      for (const { geometry } of db
        .prepare(`SELECT "${column}" AS geometry FROM "${table}"`)
        .all()) {
        for (const [x, y] of geometry
          ? positionsOf(wkbToGeoJSON(geometry).coordinates)
          : []) {
          xs.push(x);
          ys.push(y);
        }
      }
      const rows = xs.length
        ? [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)]
        : [null, null, null, null];
      const stored = Object.values(
        db
          .prepare(
            "SELECT min_x, min_y, max_x, max_y FROM gpkg_contents WHERE table_name = ?",
          )
          .get(table),
      );
      return rows.every((bound, i) => bound === stored[i])
        ? []
        : [{ table, stored, rows }];
    });
  } finally {
    db.close();
  }
}

/** The irreplaceableLayers a generated or derived recipe's file is drawn with. */
function irreplaceableLayersOf(recipe) {
  const source = recipe.kind === KIND_DERIVED ? recipeFor(recipe.from) : recipe;
  return source.options.irreplaceableLayers;
}

describe("the built fixtures", () => {
  // A repin that ignored or renamed irreplaceableLayers would rebuild the
  // corpus to match itself, so the byte-for-byte test alone would not see it.
  it("mark a habitat irreplaceable only in the files whose recipe names its layer, in both stages, or names the tables its edits mark", () => {
    const drawn = BUILDABLE.filter(
      (r) => r.kind === KIND_GENERATED || r.kind === KIND_DERIVED,
    );
    for (const recipe of drawn) {
      const expected = [
        ...irreplaceableLayersOf(recipe).flatMap(
          (layer) => LAYER_TABLES[layer],
        ),
        ...(recipe.irreplaceableTables ?? []),
      ];
      expect(irreplaceableTables(built(recipe)).sort(), recipe.path).toEqual(
        expected.sort(),
      );
    }
    const marked = drawn.filter(
      (r) =>
        irreplaceableLayersOf(r).length > 0 ||
        r.irreplaceableTables?.length > 0,
    );
    expect(marked.map((r) => r.path).sort()).toEqual([
      "attribute-problems/irreplaceable-area-habitat-and-comment-invalid.gpkg",
      "attribute-problems/irreplaceable-area-habitat-and-tree.gpkg",
      "attribute-problems/irreplaceable-area-habitat-post-intervention-only.gpkg",
      "attribute-problems/irreplaceable-area-habitat.gpkg",
      "attribute-problems/irreplaceable-tree-baseline-only.gpkg",
      "attribute-problems/irreplaceable-tree-post-intervention-only.gpkg",
      "attribute-problems/irreplaceable-tree.gpkg",
      "attribute-problems/irreplaceable-vertical-area-habitat.gpkg",
    ]);
  });

  // As for irreplaceableLayers: a parcel is split only while another Retained
  // parcel stays, so a repin could draw fewer splits, and the byte-for-byte
  // test, rebuilding from it, would pass.
  it("split as many area habitats into a Retained part and a worse Created part as the recipe asks for", () => {
    const recipe = recipeFor("valid/partly-retained-parcels.gpkg");
    const asked = recipe.options.worseHabitatCounts["partly-worse-parcel"];
    expect(asked).toBeGreaterThan(0);
    expect(splitParcels(built(recipe))).toBe(asked);
  });

  // As for irreplaceableLayers: a repin that ignored or renamed numHedgerows
  // or numRivers would rebuild long-lists.gpkg as the plain large site, its
  // watercourse lists too short to scroll, and the byte-for-byte test,
  // rebuilding from it, would pass. Read from the file, by the rows each
  // list and tab shows.
  it.each(["Area Habitats", "Hedgerows", "Watercourses"])(
    "draws %s lists long enough to scroll on the long-lists site",
    (layer) => {
      const db = new Database(builtAt(LONG_LISTS_PATH), { readonly: true });
      try {
        const baseline = db
          .prepare(`SELECT COUNT(*) AS n FROM "${layer} Baseline"`)
          .get().n;
        const tabs = Object.fromEntries(
          db
            .prepare(
              `SELECT "Retention Category" AS tab, COUNT(*) AS n FROM "${layer} Post-Intervention" GROUP BY 1`,
            )
            .all()
            .map(({ tab, n }) => [tab, n]),
        );
        expect(baseline).toBeGreaterThanOrEqual(LONG_LIST_MIN_ROWS);
        expect(tabs.Created).toBeGreaterThanOrEqual(LONG_LIST_MIN_ROWS);
        expect(tabs.Retained).toBeGreaterThanOrEqual(LONG_LIST_MIN_TAB_ROWS);
        expect(tabs.Enhanced).toBeGreaterThanOrEqual(LONG_LIST_MIN_TAB_ROWS);
      } finally {
        db.close();
      }
    },
  );

  // Likewise for a split with no part worse, which is drawn only where a
  // Retained parcel can be enhanced from its condition.
  it("split as many area habitats into Retained, Enhanced and lost parts as the recipe asks for, and nothing gets worse", () => {
    const recipe = recipeFor("valid/retained-enhanced-lost-parcels.gpkg");
    const asked = recipe.options.worseHabitatCounts["split-parcel"];
    expect(asked).toBeGreaterThan(0);
    const file = built(recipe);
    expect(threeWaySplitParcels(file)).toBe(asked);
    // Read from the file, not the recipe: a library that drew a kind the
    // recipe sets to none, or a new kind it does not name, fails here.
    expect(worseRows(file)).toEqual({
      "Area Habitats": [],
      "Vertical Area Habitats": [],
      Hedgerows: [],
      Watercourses: [],
      "Individual Trees": [],
    });
  });

  // So the check above cannot pass by finding nothing anywhere.
  it("find the default site's habitats that get worse on every layer that draws one", () => {
    const worse = worseRows(built(recipeFor("valid/default-site.gpkg")));
    for (const layer of [
      "Area Habitats",
      "Vertical Area Habitats",
      "Hedgerows",
      "Watercourses",
    ]) {
      expect(worse[layer].length, layer).toBeGreaterThanOrEqual(1);
    }
  });

  // As for irreplaceableLayers: a repin that dropped the 30+ delay would
  // rebuild the corpus without it, and the byte-for-byte test would pass.
  it("delay a Created or Enhanced habitat by 30+ years on each layer of the default site, its advance blank", () => {
    const delays = thirtyPlusDelays(
      built(recipeFor("valid/default-site.gpkg")),
    );
    for (const [table, rows] of Object.entries(delays)) {
      expect(rows.length, table).toBeGreaterThanOrEqual(1);
      for (const row of rows) {
        expect(["Created", "Enhanced"], table).toContain(row.retention);
        expect(row.advance, table).toBeNull();
      }
    }
  });

  // QGIS's Zoom to Layer reads the stored extent, not the rows: a derive edit
  // that adds, moves or removes a point and leaves it would hide the point.
  it("store each layer's extent as the envelope of its rows, in every file drawn or derived", () => {
    for (const recipe of BUILDABLE.filter((r) =>
      [KIND_GENERATED, KIND_DERIVED, KIND_WORKBOOK].includes(r.kind),
    )) {
      expect(staleExtents(built(recipe)), recipe.path).toEqual([]);
    }
  });

  // baseline-significance-high.gpkg holds a High the template's drop-down
  // does not offer, to show the service accepts it and prices it as Low;
  // irreplaceable-blank-where-not-needed.gpkg leaves Irreplaceable Habitat
  // blank, to show the service takes a blank as No for a habitat that cannot
  // be irreplaceable.
  const BUILT_OFF_TEMPLATE = new Set([
    "valid/baseline-significance-high.gpkg",
    "valid/irreplaceable-blank-where-not-needed.gpkg",
  ]);
  it("hold only values the template offers, in every valid file but those built not to", () => {
    for (const recipe of RECIPES.filter(
      (r) => r.path.startsWith("valid/") && !BUILT_OFF_TEMPLATE.has(r.path),
    )) {
      expect(checkTemplateValues(built(recipe)), recipe.path).toEqual([]);
    }
  });

  it("pass the lineage check, each lineage flaw file with its own flaw (AC3)", () => {
    const checked = BUILDABLE.filter(
      (r) =>
        r.kind !== KIND_COMMITTED &&
        ![NOT_A_GEOPACKAGE, LEGACY_LAYOUT].includes(r.path),
    );
    for (const recipe of checked) {
      const result = checkFile(built(recipe));
      expect(result.status, recipe.path).not.toBe("fail");
    }
    for (const recipe of RECIPES.filter((r) =>
      r.path.startsWith("lineage-problems/"),
    )) {
      const result = checkFile(built(recipe));
      expect(result.expected, recipe.path).toBeTruthy();
      expect(result.status, recipe.path).toBe("pass");
    }
  });

  it("give each version fixture the version records its flaw names", () => {
    const records = (name) =>
      versionRecords(built(recipeFor(`version-problems/${name}.gpkg`)));
    expect(records("version-record-missing")).toHaveLength(0);
    expect(records("version-record-duplicated")).toHaveLength(2);
    expect(records("version-unsupported")).toHaveLength(1);
    expect(records("version-record-invalid")).toEqual([
      { format: FORMAT_BNG_SERVICE },
    ]);
    expect(
      versionRecords(built(recipeFor("valid/default-site.gpkg"))),
    ).toHaveLength(1);
  });

  it("drop the tables an invalid-schema edit names, and nothing else", () => {
    const valid = tableNames(built(recipeFor("valid/default-site.gpkg")));
    const noArea = tableNames(
      built(recipeFor("invalid-schema/no-area-habitats-baseline-table.gpkg")),
    );
    expect(valid.filter((t) => !noArea.includes(t))).toEqual([
      "Area Habitats Baseline",
    ]);
    const noPost = tableNames(
      built(recipeFor("invalid-schema/no-post-intervention-tables.gpkg")),
    );
    expect(noPost.some((t) => t.endsWith("Post-Intervention"))).toBe(false);
    expect(noPost).toContain("Area Habitats Baseline");
  });

  it("declare the geometry type an invalid-schema edit names", () => {
    const db = new Database(
      built(recipeFor("invalid-schema/wrong-geometry-type-in-hedgerows.gpkg")),
      { readonly: true },
    );
    try {
      expect(
        db
          .prepare(
            "SELECT geometry_type_name AS type FROM gpkg_geometry_columns WHERE table_name = 'Hedgerows Baseline'",
          )
          .get().type,
      ).toBe("POLYGON");
      expect(
        db
          .prepare("SELECT sql FROM sqlite_master WHERE name = ?")
          .get("Hedgerows Baseline").sql,
      ).toContain('"geom" POLYGON');
      expect(
        db.prepare('SELECT count(*) AS n FROM "Hedgerows Baseline"').get().n,
      ).toBeGreaterThan(0);
    } finally {
      db.close();
    }
  });

  it("keep the filename fixture byte for byte the file it copies", () => {
    expect(
      readFileSync(
        built(recipeFor("filename-problems/default site [invalid chars].gpkg")),
      ).equals(readFileSync(built(recipeFor("valid/default-site.gpkg")))),
    ).toBe(true);
  });
});

/**
 * The habitat types the template offers Irreplaceable Habitat "Yes" for,
 * from bng-library's copy of its list: those the service refuses blank.
 */
function templateIrreplaceableYes() {
  const list = path.join(
    path.dirname(fileURLToPath(import.meta.resolve("bng-library"))),
    "src/bng-service/template/reference/Habitats/Habitat Irreplaceable.csv",
  );
  const [, ...rows] = readFileSync(list, "utf8").split(/\r?\n/);
  return rows
    .filter((row) => row.endsWith(`,${YES}`))
    .map((row) => row.slice(0, -`,${YES}`.length).replaceAll('"', ""));
}

/** The rows `sql` selects from `file`. */
function query(file, sql, ...params) {
  const db = new Database(file, { readonly: true });
  try {
    return db.prepare(sql).all(...params);
  } finally {
    db.close();
  }
}

const DEFAULT_SITE = "valid/default-site.gpkg";
const builtAt = (recipePath) => built(recipeFor(recipePath));

/** A habitat's baseline row and its post-intervention rows, by Habitat Ref. */
function habitat(file, layer, ref) {
  const [baseline] = query(
    file,
    `SELECT * FROM "${layer} Baseline" WHERE "Habitat Ref" = ?`,
    ref,
  );
  const post = query(
    file,
    `SELECT * FROM "${layer} Post-Intervention" WHERE "Habitat Ref" = ? OR parent_uuid = ?`,
    ref,
    baseline?.feature_uuid ?? null,
  );
  return { baseline, post };
}

// The SQL edits fail only where no row matches. A bng-library repin that
// kept the rows but changed what they show (a habitat that no longer gets
// worse, a culvert drawn as a ditch) would rebuild each fixture to match
// itself, so these check the facts each recipe relies on, in the file built.
describe("the fixtures derived for QA's BMD-1086 scenarios", () => {
  // The default site's habitat on each layer that gets worse as the guide
  // asks, and each degrade fixture that breaks one step on it. The service
  // holds a row to the steps only when it is Created in its parent's own
  // type, linked to it, with no delay, and its conditions are ones the
  // Metric scores (bng-metric-backend, worsened-habitat-steps.js), so a
  // repin that redrew one of these would otherwise ship a file the service
  // accepts while its README says it is refused.
  describe.each([
    ["area", "Area Habitats", "H043", "Habitat Type"],
    ["vertical-area", "Vertical Area Habitats", "V005", "Habitat Type"],
    ["hedgerow", "Hedgerows", "HG017", "Hedge Type"],
  ])("degrade-%s-*.gpkg", (name, layer, ref, typeColumn) => {
    const ADVANCE = "Habitat created in advance/years";
    const DELAY = "Delay in starting habitat creation/years";
    const scored = (condition) => CONDITIONS.indexOf(condition);

    /** The habitat's baseline row and its one Created row, held to the steps. */
    function worseHabitat(file) {
      const { baseline, post } = habitat(file, layer, ref);
      const created = post.filter(
        (row) => row["Retention Category"] === "Created",
      );
      expect(created).toHaveLength(1);
      const [row] = created;
      expect(row.parent_uuid).toBe(baseline.feature_uuid);
      expect(row["Parent Ref"]).toBe(baseline["Habitat Ref"]);
      expect(row[`Proposed ${typeColumn}`]).toBe(
        baseline[`Baseline ${typeColumn}`],
      );
      expect([null, "", "0", 0]).toContain(row[DELAY]);
      expect(scored(baseline["Baseline Condition"])).toBeGreaterThanOrEqual(0);
      expect(scored(row["Proposed Condition"])).toBeGreaterThanOrEqual(0);
      return { baseline, row };
    }

    it("is drawn on the default site as a habitat that gets worse, lower and 30+ years in advance", () => {
      const { baseline, row } = worseHabitat(builtAt(DEFAULT_SITE));
      expect(scored(row["Proposed Condition"])).toBeGreaterThan(
        scored(baseline["Baseline Condition"]),
      );
      expect(row[ADVANCE]).toBe("30+");
    });

    it(`degrade-${name}-advance-missing.gpkg keeps it lower, with no years in advance`, () => {
      const { baseline, row } = worseHabitat(
        builtAt(`attribute-problems/degrade-${name}-advance-missing.gpkg`),
      );
      expect(scored(row["Proposed Condition"])).toBeGreaterThan(
        scored(baseline["Baseline Condition"]),
      );
      expect(row[ADVANCE]).toBeNull();
    });

    it(`degrade-${name}-not-worse.gpkg gives it its baseline condition, 30+ years in advance`, () => {
      const { baseline, row } = worseHabitat(
        builtAt(`attribute-problems/degrade-${name}-not-worse.gpkg`),
      );
      expect(row["Proposed Condition"]).toBe(baseline["Baseline Condition"]);
      expect(row[ADVANCE]).toBe("30+");
    });
  });

  it("watercourse-culvert-left-out.gpkg loses a culvert the default site retains", () => {
    const fixture = habitat(
      builtAt("attribute-problems/watercourse-culvert-left-out.gpkg"),
      "Watercourses",
      "R001",
    );
    expect(fixture.baseline["Baseline River Type"]).toBe("Culvert");
    expect(fixture.post).toEqual([]);
    const base = habitat(builtAt(DEFAULT_SITE), "Watercourses", "R001");
    expect(base.post.map((r) => r["Retention Category"])).toEqual(["Retained"]);
  });

  it("baseline-significance-high.gpkg gives one Retained woodland High in both stages", () => {
    const file = builtAt("valid/baseline-significance-high.gpkg");
    const { baseline, post } = habitat(file, "Area Habitats", "H002");
    expect(baseline["Baseline Broad Habitat Type"]).toBe("Woodland and forest");
    expect(post).toHaveLength(1);
    expect(post[0]["Retention Category"]).toBe("Retained");
    expect(post[0].parent_uuid).toBe(baseline.feature_uuid);
    for (const stage of STAGES) {
      expect(
        query(
          file,
          `SELECT "Habitat Ref" AS ref FROM "Area Habitats ${stage}" WHERE "Baseline Strategic Significance" = 'High'`,
        ),
        stage,
      ).toEqual([{ ref: "H002" }]);
    }
  });

  it("vertical-area-missing.gpkg blanks the Area of the vertical habitat the default site loses", () => {
    const fixture = habitat(
      builtAt("attribute-problems/vertical-area-missing.gpkg"),
      "Vertical Area Habitats",
      "V004",
    );
    // No post-intervention row, so the blank fails the Area check alone: a
    // linked child would also outgrow a parent of 0.
    expect(fixture.post).toEqual([]);
    expect(fixture.baseline.Area).toBeNull();
    // The default site types an Area above 0 and loses V004 too, so the
    // edit is what breaks the rule.
    const base = habitat(
      builtAt(DEFAULT_SITE),
      "Vertical Area Habitats",
      "V004",
    );
    expect(base.post).toEqual([]);
    expect(base.baseline.Area).toBeGreaterThan(0);
  });
});

describe("the edge-case fixtures", () => {
  // Rows with no Habitat Ref, counted as the service counts them: blank once
  // trimmed.
  const blankRefs = (file, layer) =>
    query(
      file,
      `SELECT count(*) AS n FROM "${layer} Baseline" WHERE trim(coalesce("Habitat Ref", '')) = ''`,
    )[0].n;
  const LAYERS = ["Area Habitats", "Hedgerows", "Watercourses"];

  it("missing-habitat-ref-every-layer.gpkg leaves one baseline row on each layer with no Habitat Ref", () => {
    // Its source has the blank on the area layer only, so the hedgerow and
    // watercourse blanks are this recipe's own edits.
    const source = builtAt("attribute-problems/missing-habitat-ref.gpkg");
    expect(LAYERS.map((layer) => blankRefs(source, layer))).toEqual([1, 0, 0]);
    const file = builtAt(
      "attribute-problems/missing-habitat-ref-every-layer.gpkg",
    );
    expect(LAYERS.map((layer) => blankRefs(file, layer))).toEqual([1, 1, 1]);
  });
});

// As for the BMD-1086 fixtures: each test checks the default site holds what
// its edit starts from, so a repin that moved a tree shows here.
describe("the fixtures derived for manual tests of individual trees", () => {
  const TREES = "Individual Trees";
  const tree = (recipePath, ref) => habitat(builtAt(recipePath), TREES, ref);
  const retentions = (rows) => rows.map((r) => r["Retention Category"]);

  it("tree-enhanced-not-better.gpkg enhances T006 to its baseline condition", () => {
    const { baseline, post } = tree(
      "incomplete/tree-enhanced-not-better.gpkg",
      "T006",
    );
    expect(retentions(post)).toEqual(["Enhanced"]);
    expect(post[0]["Proposed Condition"]).toBe(baseline["Baseline Condition"]);
    const base = tree(DEFAULT_SITE, "T006");
    expect(retentions(base.post)).toEqual(["Enhanced"]);
    expect(base.post[0]["Proposed Condition"]).not.toBe(
      base.baseline["Baseline Condition"],
    );
  });

  it("tree-enhanced-from-good.gpkg enhances T008, a tree in Good condition, still Good", () => {
    const { baseline, post } = tree(
      "attribute-problems/tree-enhanced-from-good.gpkg",
      "T008",
    );
    expect(baseline["Baseline Condition"]).toBe("Good");
    expect(retentions(post)).toEqual(["Enhanced"]);
    expect(post[0]["Proposed Condition"]).toBe("Good");
    expect(retentions(tree(DEFAULT_SITE, "T008").post)).toEqual(["Retained"]);
  });

  it("tree-kept-twice.gpkg keeps T004 as two Retained points", () => {
    const { post } = tree("attribute-problems/tree-kept-twice.gpkg", "T004");
    expect(post.map((r) => r["Habitat Ref"]).sort()).toEqual(["T004", "T004A"]);
    expect(retentions(post)).toEqual(["Retained", "Retained"]);
    expect(retentions(tree(DEFAULT_SITE, "T004").post)).toEqual(["Retained"]);
  });

  it("tree-recorded-twice.gpkg keeps T004 and Creates it again as an Existing tree, linked to it", () => {
    const file = builtAt("attribute-problems/tree-recorded-twice.gpkg");
    const { baseline, post } = habitat(file, TREES, "T004");
    expect(post.map((r) => r["Habitat Ref"]).sort()).toEqual(["T004", "T004A"]);
    const kept = post.find((r) => r["Habitat Ref"] === "T004");
    expect(kept["Retention Category"]).toBe("Retained");
    const again = post.find((r) => r["Habitat Ref"] === "T004A");
    expect(again["Retention Category"]).toBe("Created");
    expect(again.Category).toBe("Existing");
    expect(again.parent_uuid).toBe(baseline.feature_uuid);
    expect(baseline["Baseline Condition"]).toBe("Fairly Poor");
    expect(again["Proposed Condition"]).toBe("Poor");
    expect(again["Habitat Created/Enhanced in advance/years"]).toBe("30+");
    expect(retentions(tree(DEFAULT_SITE, "T004").post)).toEqual(["Retained"]);
  });

  it("tree-replanted.gpkg plants T026 on the felled tree T002's spot, linked to it", () => {
    const file = builtAt("valid/tree-replanted.gpkg");
    const { baseline, post } = habitat(file, TREES, "T002");
    expect(post).toHaveLength(1);
    const [planted] = post;
    expect(planted["Habitat Ref"]).toBe("T026");
    expect(planted["Retention Category"]).toBe("Created");
    expect(planted.Category).toBe("Newly Planted");
    expect(planted["Parent Ref"]).toBe("T002");
    expect(planted.parent_uuid).toBe(baseline.feature_uuid);
    expect(wkbToGeoJSON(planted.geom)).toEqual(wkbToGeoJSON(baseline.geom));
    expect(tree(DEFAULT_SITE, "T002").post).toEqual([]);
  });

  it("tree-irreplaceable-blank.gpkg leaves Irreplaceable Habitat blank on every tree", () => {
    const file = builtAt("attribute-problems/tree-irreplaceable-blank.gpkg");
    for (const stage of STAGES) {
      expect(
        query(
          file,
          `SELECT COUNT(*) AS n FROM "${TREES} ${stage}" WHERE "${IRREPLACEABLE}" IS NOT NULL`,
        ),
        stage,
      ).toEqual([{ n: 0 }]);
    }
  });

  it.each([
    ["baseline-only", "Baseline", "T002"],
    ["post-intervention-only", "Post-Intervention", "T004"],
  ])(
    "irreplaceable-tree-%s.gpkg marks one tree irreplaceable, at %s only",
    (name, stage, ref) => {
      const file = builtAt(
        `attribute-problems/irreplaceable-tree-${name}.gpkg`,
      );
      expect(
        query(
          file,
          `SELECT "Habitat Ref" AS ref FROM "${TREES} ${stage}" WHERE "${IRREPLACEABLE}" = ?`,
          YES,
        ),
      ).toEqual([{ ref }]);
    },
  );
});

describe("the irreplaceable area habitat fixtures", () => {
  // The backend refuses a blank only on a habitat the template lets be
  // irreplaceable, so the woodland must stay one: a repin that changed H002's
  // type would rebuild the file to match itself and still pass byte for byte.
  it("irreplaceable-area-habitat-blank.gpkg leaves H002, a habitat that can be irreplaceable, blank in both stages", () => {
    const file = builtAt(
      "attribute-problems/irreplaceable-area-habitat-blank.gpkg",
    );
    const mayBeIrreplaceable = templateIrreplaceableYes();
    for (const stage of STAGES) {
      const rows = query(
        file,
        `SELECT "Baseline Habitat Type" AS type, "${IRREPLACEABLE}" AS irreplaceable FROM "Area Habitats ${stage}" WHERE "Habitat Ref" = ?`,
        "H002",
      );
      expect(rows.length, stage).toBeGreaterThan(0);
      for (const row of rows) {
        expect(row.irreplaceable, stage).toBeNull();
        expect(mayBeIrreplaceable, `${stage} ${row.type}`).toContain(row.type);
      }
    }
  });

  // The other way round: the service takes a blank only on a habitat that
  // cannot be irreplaceable, so a repin that gave one of these a type that can
  // be, or an edit that wrote No, would leave the file in valid/ showing
  // nothing, or refused.
  it("irreplaceable-blank-where-not-needed.gpkg leaves H001, H015 and V001, none of which can be irreplaceable, blank in both stages", () => {
    const file = builtAt("valid/irreplaceable-blank-where-not-needed.gpkg");
    const mayBeIrreplaceable = templateIrreplaceableYes();
    const blanked = [
      ["Area Habitats", "H001"],
      ["Area Habitats", "H015"],
      ["Vertical Area Habitats", "V001"],
    ];
    for (const [layer, ref] of blanked) {
      for (const stage of STAGES) {
        const rows = query(
          file,
          `SELECT "Baseline Habitat Type" AS type, "${IRREPLACEABLE}" AS irreplaceable FROM "${layer} ${stage}" WHERE "Habitat Ref" = ?`,
          ref,
        );
        expect(rows.length, `${layer} ${stage} ${ref}`).toBeGreaterThan(0);
        for (const row of rows) {
          expect(row.irreplaceable, `${layer} ${stage} ${ref}`).toBeNull();
          expect(
            mayBeIrreplaceable,
            `${stage} ${ref} ${row.type}`,
          ).not.toContain(row.type);
        }
      }
    }
  });

  // H015 stands for a woodland planted on land that was not one, which the
  // service does not ask to say No.
  it("irreplaceable-blank-where-not-needed.gpkg has H015 a woodland Created on tall forbs", () => {
    const file = builtAt("valid/irreplaceable-blank-where-not-needed.gpkg");
    expect(
      query(
        file,
        `SELECT "Baseline Habitat Type" AS baseline, "Retention Category" AS retention, "Proposed Broad Habitat Type" AS broad FROM "Area Habitats Post-Intervention" WHERE "Habitat Ref" = ?`,
        "H015",
      ),
    ).toEqual([
      {
        baseline: "Tall forbs",
        retention: "Created",
        broad: "Woodland and forest",
      },
    ]);
  });
});

// Read from the committed files: a bng-library repin that changes what the
// checks report fails here.
describe("the committed BNG500 files", () => {
  const committed = (recipe) => path.join(CORPUS, recipe.path);

  it("report exactly the issues their recipes list", () => {
    for (const recipe of COMMITTED) {
      const file = committed(recipe);
      const lineage = [...new Set(checkLineage(file).map((p) => p.flaw))];
      expect(lineage, recipe.path).toEqual(recipe.knownIssues.lineage);
      const values = {};
      for (const { table, field } of checkTemplateValues(file)) {
        values[table] = [...(values[table] ?? []), field].sort();
      }
      const known = Object.fromEntries(
        Object.entries(recipe.knownIssues.templateValues).map(
          ([table, fields]) => [table, [...fields].sort()],
        ),
      );
      expect(values, recipe.path).toEqual(known);
    }
  });

  it("carry one template version record each", () => {
    for (const recipe of COMMITTED) {
      expect(versionRecords(committed(recipe)), recipe.path).toHaveLength(1);
    }
  });
});

describe("sameFixture", () => {
  const file = readFileSync(path.join(CORPUS, "valid/default-site.gpkg"));

  it("ignores the SQLite version a GeoPackage's header records", () => {
    const upgraded = Buffer.from(file);
    upgraded.writeUInt32BE(3_099_000, 96);
    upgraded.writeUInt32BE(9, 92);
    expect(upgraded.equals(file)).toBe(false);
    expect(sameFixture(upgraded, file)).toBe(true);
  });

  it("tells apart files that differ anywhere else", () => {
    const changed = Buffer.from(file);
    changed[changed.length - 1] ^= 1;
    expect(sameFixture(changed, file)).toBe(false);
    const counter = Buffer.from(file);
    counter[24] ^= 1;
    expect(sameFixture(counter, file)).toBe(false);
  });

  it("compares a file that is not SQLite byte for byte", () => {
    expect(
      sameFixture(Buffer.from("not a gpkg"), Buffer.from("not a gpkg")),
    ).toBe(true);
    expect(
      sameFixture(Buffer.from("not a gpkg"), Buffer.from("not a gpkh")),
    ).toBe(false);
  });
});

describe("removeStaleFiles", () => {
  it("removes a family's file no recipe builds, and leaves the rest", () => {
    const stale = path.join(outDir, "valid/renamed-away.gpkg");
    writeFileSync(stale, "");
    expect(removeStaleFiles(outDir)).toEqual(["valid/renamed-away.gpkg"]);
    expect(existsSync(stale)).toBe(false);
    expect(existsSync(built(recipeFor("valid/default-site.gpkg")))).toBe(true);
  });
});

// As for the derived fixtures: a repin that dropped the walls again (the
// BMD-1268 defect) would rebuild the file without them, and the
// byte-for-byte test would pass.
describe("the fixtures drawn from a metric workbook", () => {
  const WALLS = "valid/created-walls-no-spare-ground.gpkg";

  function rowsOf(file, table) {
    const db = new Database(file, { readonly: true });
    try {
      return db.prepare(`SELECT * FROM "${table}" ORDER BY fid`).all();
    } finally {
      db.close();
    }
  }

  it("fail, naming the row, and write no file when the metric cannot be drawn in full", () => {
    const recipe = {
      ...recipeFor(WALLS),
      path: "valid/creates-more-than-lost.gpkg",
      workbook: "tests/fixtures/workbooks/creates-more-than-lost.xlsx",
    };
    expect(() => buildRecipe(recipe, outDir)).toThrow(
      /creates-more-than-lost\.xlsx \(.*Other neutral grassland created as 2\.5 ha/,
    );
    expect(existsSync(built(recipe))).toBe(false);
  });

  it(`${WALLS} holds both created green walls, Created with no parent, and gives them no ground`, () => {
    const file = built(recipeFor(WALLS));
    expect(
      rowsOf(file, "Vertical Area Habitats Post-Intervention").map((r) => [
        r["Retention Category"],
        r["Proposed Habitat Type"],
        r.Area,
        r["Parent Ref"],
        r.parent_uuid,
      ]),
    ).toEqual([
      ["Created", "Facade-bound green wall", 0.25, null, null],
      ["Created", "Ground based green wall", 0.25, null, null],
    ]);
    expect(rowsOf(file, "Vertical Area Habitats Baseline")).toEqual([]);
    expect(
      rowsOf(file, "Area Habitats Post-Intervention").map((r) => [
        r["Retention Category"],
        r["Proposed Habitat Type"],
      ]),
    ).toEqual([
      ["Retained", "Modified grassland"],
      ["Created", "Other neutral grassland"],
    ]);
  });
});

describe("generate:service-template", () => {
  it("rebuilds one file with --only, to the same bytes", () => {
    const one = mkdtempSync(
      path.join(ROOT, "test-data", "service-template-one-"),
    );
    try {
      const result = spawnSync(
        process.execPath,
        [GENERATE, "--outdir", one, "--only", "lineage-problems"],
        { encoding: "utf8" },
      );
      expect(result.status, result.stderr).toBe(0);
      const lineage = RECIPES.filter((r) =>
        r.path.startsWith("lineage-problems/"),
      );
      expect(familyFiles(one).sort()).toEqual(
        lineage.map((r) => r.path).sort(),
      );
      for (const recipe of lineage) {
        expect(
          readFileSync(path.join(one, recipe.path)).equals(
            readFileSync(built(recipe)),
          ),
        ).toBe(true);
      }
    } finally {
      rmSync(one, { recursive: true, force: true });
    }
  });

  it("refuses a family or file no recipe builds", () => {
    const result = spawnSync(process.execPath, [GENERATE, "--only", "nope"], {
      encoding: "utf8",
    });
    expect(result.status).toBe(1);
    expect(result.stderr + result.stdout).toContain("No family or file named");
  });
});
