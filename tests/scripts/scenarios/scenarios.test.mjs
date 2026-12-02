import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
} from "vitest";
import {
  FORMAT_BNG_SERVICE,
  PERMUTATION_DEFAULT_SIZE as DEFAULT_SIZE,
  PERMUTATION_SCENARIOS,
  generateBngServiceSynthetic,
  generateOne,
  readVersionRecords,
  setMode,
} from "#bng-lib";
import { openGeoPackageReadonly } from "#gpkg-io";
import {
  HARNESS_PURPOSES as PURPOSES,
  HARNESS_SCENARIOS as SCENARIOS,
  catalogueFor,
} from "../../../scripts/scenarios/catalogue.mjs";
import { HARNESS_ROOT } from "../../../scripts/_lib.mjs";
import { DEFAULT_CENTRE } from "../../../scripts/centre.mjs";
import {
  meetsNetGain,
  priceHabitats,
} from "../../../scripts/scenarios/engine-units.mjs";
import { loadEngine } from "../../../scripts/scenarios/engine.mjs";
import {
  corpusConflicts,
  mergeScenarioEntries,
  readScenarioManifest,
  writeScenarioManifest,
} from "../../../scripts/scenarios/manifest.mjs";
import {
  buildScenarioCorpus,
  removeCorpusFiles,
  scenarioFiles,
} from "../../../scripts/scenarios/runner.mjs";
import {
  cachedTemplatePath,
  resolveTemplate,
} from "../../../scripts/scenarios/template.mjs";

const KNOWN_LAYERS = new Set(["habitats", "hedgerows", "rivers", "trees"]);
const TEMPLATE = process.env.METRIC_TEMPLATE;
const hasTemplate = Boolean(TEMPLATE) && existsSync(TEMPLATE);
// A full catalogue of GeoPackages takes a few seconds.
const CATALOGUE_TIMEOUT_MS = 60_000;

const pick = (...ids) => SCENARIOS.filter((s) => ids.includes(s.id));

function tempDir(prefix) {
  return mkdtempSync(path.join(tmpdir(), prefix));
}

describe("scenario catalogue integrity", () => {
  it("gives every scenario a unique id", () => {
    const ids = SCENARIOS.map((s) => s.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("only uses declared purposes", () => {
    for (const scenario of SCENARIOS) {
      expect(PURPOSES).toContain(scenario.purpose);
    }
  });

  it("fully describes every scenario", () => {
    for (const scenario of SCENARIOS) {
      expect(scenario.title, scenario.id).toBeTruthy();
      expect(scenario.description, scenario.id).toBeTruthy();
      expect(scenario.subject?.ref, scenario.id).toBeTruthy();
      expect(scenario.subject?.layer, scenario.id).toBeTruthy();
    }
  });

  it("only overrides known layers", () => {
    for (const scenario of SCENARIOS) {
      for (const layer of Object.keys(scenario.overrides ?? {})) {
        expect(KNOWN_LAYERS, `${scenario.id}:${layer}`).toContain(layer);
      }
    }
  });

  it("only tags gain expectations as met or unmet", () => {
    for (const scenario of SCENARIOS) {
      if (scenario.expectGain !== undefined) {
        expect(["met", "unmet"]).toContain(scenario.expectGain);
      }
    }
  });
});

describe("scenarioFiles", () => {
  it("files a scenario in its purpose folder, without repeating the purpose", () => {
    expect(
      scenarioFiles({
        id: "intervention-area-created",
        purpose: "intervention",
      }),
    ).toEqual({
      baseline: path.join("intervention", "area-created-baseline.gpkg"),
      postIntervention: path.join(
        "intervention",
        "area-created-post-intervention.gpkg",
      ),
      workbook: path.join("intervention", "area-created.xlsx"),
    });
  });

  it("files one GeoPackage per scenario in the BNG Service format", () => {
    expect(
      scenarioFiles(
        { id: "intervention-area-created", purpose: "intervention" },
        FORMAT_BNG_SERVICE,
      ),
    ).toEqual({
      geoPackage: path.join("intervention", "area-created.gpkg"),
      baselineStage: path.join("intervention", "area-created-baseline.gpkg"),
      workbook: path.join("intervention", "area-created.xlsx"),
    });
  });
});

describe("catalogueFor", () => {
  it("gives the legacy corpus the harness catalogue, import timing included", () => {
    expect(catalogueFor("legacy")).toEqual({
      scenarios: SCENARIOS,
      purposes: PURPOSES,
    });
  });

  it("gives the BNG Service corpus the library's catalogue in that format", () => {
    const { scenarios, purposes } = catalogueFor(FORMAT_BNG_SERVICE);
    const ids = scenarios.map((s) => s.id);
    expect(ids).not.toContain("trees-count-above-one");
    expect(purposes).not.toContain("import-timing");
    expect(scenarios.some((s) => s.importCases)).toBe(false);
    expect(ids.length).toBeGreaterThan(50);
  });
});

// The engine is a dependency of this harness, so these arithmetic checks
// always run.
describe("engine-accurate net gain", () => {
  let engine;
  let outDir;

  beforeAll(async () => {
    engine = await loadEngine();
    setMode("silent");
    outDir = tempDir("scn-engine-");
  });

  afterAll(() => {
    setMode("cli");
    rmSync(outDir, { recursive: true, force: true });
  });

  const generate = (id, habitats) => {
    const file = path.join(outDir, `${id}.gpkg`);
    generateOne(file, DEFAULT_CENTRE, {
      numParcels: DEFAULT_SIZE,
      attributeOverrides: { habitats },
    });
    return file;
  };

  it.each(["net-gain-met", "net-gain-unmet"])(
    "prices %s the same from the BNG Service file as from the legacy one",
    (id) => {
      const scenario = PERMUTATION_SCENARIOS.find((s) => s.id === id);
      const plan = {
        numParcels: scenario.size ?? DEFAULT_SIZE,
        numTrees: scenario.treeCount,
        emptyLayers: new Set(scenario.emptyLayers ?? []),
        attributeOverrides: scenario.overrides ?? {},
        seed: 1,
      };
      const legacyFile = path.join(outDir, `${id}-legacy.gpkg`);
      const bngFile = path.join(outDir, `${id}-bng-service.gpkg`);
      generateOne(legacyFile, DEFAULT_CENTRE, {
        ...plan,
        habitatFilter: () => true,
      });
      generateBngServiceSynthetic(bngFile, DEFAULT_CENTRE, plan, {
        templateFeatures: false,
      });
      const legacy = priceHabitats(engine, legacyFile);
      const bng = priceHabitats(engine, bngFile);
      expect(meetsNetGain(bng.netGainPercentage)).toBe(
        scenario.expectGain === "met",
      );
      expect(bng.skipped).toBe(legacy.skipped);
      // Legacy areas are whole square metres; the BNG Service ones are exact.
      expect(bng.netGainPercentage).toBeCloseTo(legacy.netGainPercentage, 1);
    },
  );

  it("prices an all-retained fixture at ~0% (unmet)", () => {
    const file = generate(
      "retained",
      Array.from({ length: DEFAULT_SIZE }, () => ({
        habitatFullName: "Grassland - Other neutral grassland",
        retention: "Retained",
        baselineCondition: "Moderate",
      })),
    );
    const priced = priceHabitats(engine, file);
    expect(priced.skipped).toBe(0);
    expect(priced.netGainPercentage).toBeCloseTo(0, 5);
    expect(meetsNetGain(priced.netGainPercentage)).toBe(false);
  });

  it("prices an enhanced Low→Medium fixture well over 10% (met)", () => {
    const file = generate(
      "enhanced",
      Array.from({ length: DEFAULT_SIZE }, () => ({
        habitatFullName: "Grassland - Modified grassland",
        proposedHabitatFullName: "Grassland - Other neutral grassland",
        retention: "Enhanced",
        baselineCondition: "Poor",
        proposedCondition: "Good",
      })),
    );
    const priced = priceHabitats(engine, file);
    expect(priced.skipped).toBe(0);
    expect(priced.netGainPercentage).toBeGreaterThan(10);
    expect(meetsNetGain(priced.netGainPercentage)).toBe(true);
  });
});

describe("buildScenarioCorpus — GeoPackages only", () => {
  let outDir;

  beforeEach(() => {
    outDir = tempDir("scn-gpkg-");
  });

  afterEach(() => {
    rmSync(outDir, { recursive: true, force: true });
  });

  const build = (scenarios, seed = 1) =>
    buildScenarioCorpus({ scenarios, outDir, centre: DEFAULT_CENTRE, seed });

  it(
    "generates every scenario, subject present, engine expectations met",
    async () => {
      // A missing subject throws; an engine net-gain miss is a failed check.
      const entries = await build(SCENARIOS);
      expect(entries.map((e) => e.id)).toEqual(SCENARIOS.map((s) => s.id));
      const failed = entries.flatMap((e) => e.checks.filter((c) => !c.passed));
      expect(failed).toEqual([]);
      for (const entry of entries) {
        expect(entry.files.workbook).toBeUndefined();
        expect(existsSync(path.join(outDir, entry.files.baseline))).toBe(true);
      }
    },
    CATALOGUE_TIMEOUT_MS,
  );

  it("replaces a purpose folder it regenerates, and nothing else", async () => {
    await build(pick("conditions-area-spread"));
    const stale = path.join(outDir, "conditions", "stale.gpkg");
    const keep = path.join(outDir, "notes.txt");
    writeFileSync(stale, "old");
    writeFileSync(keep, "ours");
    await build(pick("conditions-area-spread"));
    expect(existsSync(stale)).toBe(false);
    expect(existsSync(keep)).toBe(true);
  });

  it("replaces only its own scenarios' files on a filtered run", async () => {
    await build(
      pick("intervention-area-retained", "intervention-area-created"),
    );
    const sibling = path.join(
      outDir,
      "intervention",
      "area-created-baseline.gpkg",
    );
    const ours = path.join(outDir, "intervention", "notes.txt");
    writeFileSync(ours, "ours");
    await buildScenarioCorpus({
      scenarios: pick("intervention-area-retained"),
      outDir,
      centre: DEFAULT_CENTRE,
      seed: 1,
      partial: true,
    });
    expect(existsSync(sibling)).toBe(true);
    expect(existsSync(ours)).toBe(true);
    expect(
      existsSync(
        path.join(outDir, "intervention", "area-retained-baseline.gpkg"),
      ),
    ).toBe(true);
  });

  it("refuses to remove a file outside the output folder", () => {
    expect(() => removeCorpusFiles(outDir, ["../escape.gpkg"])).toThrow(
      /outside/,
    );
  });

  const hashRun = async (seed) => {
    const dir = tempDir("scn-seed-");
    try {
      await buildScenarioCorpus({
        scenarios: pick("conditions-area-spread"),
        outDir: dir,
        centre: DEFAULT_CENTRE,
        seed,
      });
      const file = path.join(
        dir,
        "conditions",
        "area-spread-post-intervention.gpkg",
      );
      return createHash("sha256").update(readFileSync(file)).digest("hex");
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  };

  it("produces byte-identical fixtures for the same seed", async () => {
    expect(await hashRun(7)).toBe(await hashRun(7));
  });

  it("produces different fixtures for a different seed", async () => {
    expect(await hashRun(7)).not.toBe(await hashRun(8));
  });
});

describe("buildScenarioCorpus — the BNG Service format", () => {
  let outDir;

  beforeEach(() => {
    outDir = tempDir("scn-bng-");
  });

  afterEach(() => {
    rmSync(outDir, { recursive: true, force: true });
  });

  it(
    "draws each scenario natively: both stages, and the baseline stage, and no legacy file",
    async () => {
      const { scenarios } = catalogueFor(FORMAT_BNG_SERVICE);
      const entries = await buildScenarioCorpus({
        scenarios,
        outDir,
        centre: DEFAULT_CENTRE,
        seed: 1,
        format: FORMAT_BNG_SERVICE,
      });
      const failed = entries.flatMap((e) => e.checks.filter((c) => !c.passed));
      expect(failed).toEqual([]);
      for (const entry of entries) {
        expect(Object.keys(entry.files)).toEqual([
          "geoPackage",
          "baselineStage",
        ]);
        for (const file of Object.values(entry.files)) {
          expect(existsSync(path.join(outDir, file)), file).toBe(true);
        }
        const names = entry.checks.map((c) => c.check);
        expect(names).toContain(
          "every post-intervention feature names its parent",
        );
        // A valid scenario is checked against the template's drop-downs; an
        // invalid one breaks a rule on purpose.
        expect(
          names.includes("every value one the BNG Service template offers"),
          entry.id,
        ).toBe(!entry.id.startsWith("invalid-"));
      }
      // Nothing in the legacy layout is written, not even to work from.
      const files = readdirSync(outDir, { recursive: true });
      expect(
        files.filter((f) => f.endsWith("-post-intervention.gpkg")),
      ).toEqual([]);
      expect(files.filter((f) => f.startsWith("."))).toEqual([]);
      const count = (file, table) => {
        const db = openGeoPackageReadonly(path.join(outDir, file));
        try {
          return db.prepare(`SELECT COUNT(*) AS n FROM "${table}"`).get().n;
        } finally {
          db.close();
        }
      };
      const [first] = entries;
      expect(
        count(first.files.geoPackage, "Area Habitats Post-Intervention"),
      ).toBeGreaterThan(0);
      expect(
        count(first.files.baselineStage, "Area Habitats Baseline"),
      ).toBeGreaterThan(0);
      expect(
        count(first.files.baselineStage, "Area Habitats Post-Intervention"),
      ).toBe(0);
    },
    CATALOGUE_TIMEOUT_MS,
  );
});

describe("writeScenarioManifest", () => {
  let dir;
  beforeEach(() => {
    dir = tempDir("scn-manifest-");
  });
  afterEach(() => {
    rmSync(dir, { recursive: true, force: true });
  });

  const entry = {
    id: "trading-too-few-units",
    purpose: "trading-rules",
    title: "Trading rules — right habitat, too few units",
    description: "One-for-one replacement.",
    subject: { ref: "H001", note: "the first area parcel" },
    files: scenarioFiles({
      id: "trading-too-few-units",
      purpose: "trading-rules",
    }),
    gain: null,
    rejectedInputs: [],
    checks: [{ check: "area trading rule, Medium", passed: true }],
    metric: {
      headline: {
        netUnitChange: { area: -18.1232, hedgerow: 0, watercourse: "Error ▲" },
        netPercentChange: {
          area: -0.074,
          hedgerow: 0,
          watercourse: "Check Data ⚠",
        },
      },
      trading: {
        area: [
          { distinctiveness: "Medium", satisfied: "No ▲" },
          { distinctiveness: "Low", satisfied: "Yes ✓" },
        ],
      },
      rowWarnings: [],
    },
  };

  it("tabulates the metric's figures, breaches and checks per purpose", () => {
    const { indexPath, manifestPath } = writeScenarioManifest(dir, {
      entries: [entry],
      seed: 7,
      templatePath: "/somewhere/metric.xlsx",
    });
    const index = readFileSync(indexPath, "utf8");
    expect(index).toContain("## trading-rules");
    expect(index).toContain("Seed **7**");
    expect(index).toContain("-18.1232 (-7.4%)");
    expect(index).toContain("Error ▲ (Check Data ⚠)");
    expect(index).toContain("area Medium");
    expect(index).toContain("✓ 1");
    const manifest = JSON.parse(readFileSync(manifestPath, "utf8"));
    expect(manifest.recalculated).toBe(true);
    expect(manifest.template).toBe("metric.xlsx");
    expect(manifest.corrections.map((c) => c.ref)).toContain("K91");
    expect(index).toContain("known bugs are corrected");
  });

  it("drops the metric columns for GeoPackages only", () => {
    const { metric, ...gpkgOnly } = entry;
    const { indexPath, manifestPath } = writeScenarioManifest(dir, {
      entries: [gpkgOnly],
      seed: 7,
    });
    const index = readFileSync(indexPath, "utf8");
    expect(index).toContain("GeoPackages only");
    expect(index).not.toContain("Trading rules not met");
    const manifest = JSON.parse(readFileSync(manifestPath, "utf8"));
    expect(manifest.template).toBeNull();
    expect(manifest.corrections).toEqual([]);
    expect(manifest.recalculated).toBe(false);
  });

  it("records the format, legacy unless told otherwise", () => {
    const { metric, ...gpkgOnly } = entry;
    const legacy = writeScenarioManifest(dir, { entries: [gpkgOnly], seed: 7 });
    expect(JSON.parse(readFileSync(legacy.manifestPath, "utf8")).format).toBe(
      "legacy",
    );
    const bng = writeScenarioManifest(dir, {
      entries: [gpkgOnly],
      seed: 7,
      format: FORMAT_BNG_SERVICE,
    });
    expect(JSON.parse(readFileSync(bng.manifestPath, "utf8")).format).toBe(
      FORMAT_BNG_SERVICE,
    );
    expect(readFileSync(bng.indexPath, "utf8")).toContain(
      "BNG Service template format",
    );
  });
});

describe("merging a filtered run into a corpus", () => {
  const corpus = {
    seed: 1,
    template: "metric.xlsx",
    corrections: [{ id: "area-medium-surplus-carried-down-whole" }],
    recalculated: true,
    scenarios: [],
  };
  const fits = { seed: 1, templatePath: "/x/metric.xlsx", recalculate: true };

  it("accepts a run made the way the corpus was", () => {
    expect(corpusConflicts(corpus, fits)).toEqual([]);
  });

  it("names each way a run differs from the corpus", () => {
    expect(corpusConflicts(corpus, { ...fits, seed: 2 })).toEqual([
      "seed 2, but the corpus has seed 1",
    ]);
    expect(
      corpusConflicts(corpus, { ...fits, recalculate: false }),
    ).toHaveLength(1);
    expect(
      corpusConflicts(corpus, {
        seed: 1,
        templatePath: null,
        recalculate: false,
      }),
    ).toEqual([
      "template none (--no-workbooks), but the corpus has metric.xlsx",
    ]);
    expect(corpusConflicts({ ...corpus, corrections: [] }, fits)).toHaveLength(
      1,
    );
  });

  it("treats a corpus with no format as legacy, and refuses another format", () => {
    expect(
      corpusConflicts(corpus, { ...fits, format: FORMAT_BNG_SERVICE }),
    ).toEqual(["format bng-service, but the corpus has format legacy"]);
    expect(
      corpusConflicts(
        { ...corpus, format: FORMAT_BNG_SERVICE },
        { ...fits, format: FORMAT_BNG_SERVICE },
      ),
    ).toEqual([]);
  });

  it("replaces regenerated entries in catalogue order and drops retired ones", () => {
    const previous = [
      { id: "b", v: "old" },
      { id: "retired", v: "old" },
      { id: "a", v: "old" },
    ];
    const { entries, dropped } = mergeScenarioEntries(
      previous,
      [{ id: "b", v: "new" }],
      ["a", "b", "c"],
    );
    expect(entries).toEqual([
      { id: "a", v: "old" },
      { id: "b", v: "new" },
    ]);
    expect(dropped.map((e) => e.id)).toEqual(["retired"]);
  });
});

// The CLI, end to end, GeoPackages only. The output folder has to be inside
// the harness; test-data/ is gitignored.
// gen-scenarios, GeoPackages only, into dir, in the format the flags give.
function genScenarios(dir, ...flags) {
  return spawnSync(
    process.execPath,
    [
      path.join(HARNESS_ROOT, "scripts", "gen-scenarios.mjs"),
      "--no-workbooks",
      "--outdir",
      dir,
      ...flags,
    ],
    { cwd: HARNESS_ROOT, encoding: "utf8" },
  );
}

describe("generate:scenarios — filtered runs", () => {
  let outDir;
  const cli = (...flags) =>
    genScenarios(outDir, "--format", "legacy", ...flags);

  beforeAll(() => {
    const parent = path.join(HARNESS_ROOT, "test-data");
    mkdirSync(parent, { recursive: true });
    outDir = mkdtempSync(path.join(parent, "scn-cli-"));
    const full = cli("--seed", "5");
    expect(full.status, full.stderr).toBe(0);
  }, CATALOGUE_TIMEOUT_MS);

  afterAll(() => {
    rmSync(outDir, { recursive: true, force: true });
  });

  it.each(["0", "two", "1.5"])("refuses --processes %s", (value) => {
    const run = cli("--processes", value);
    expect(run.status).toBe(1);
    expect(run.stderr + run.stdout).toContain(
      `--processes must be a whole number of 1 or more (got: ${value})`,
    );
  });

  it("keeps the rest of the corpus and its manifest", () => {
    const run = cli("--scenario", "intervention-area-created");
    expect(run.status, run.stderr).toBe(0);
    const manifest = readScenarioManifest(outDir);
    expect(manifest.seed).toBe(5);
    expect(manifest.scenarios.map((e) => e.id)).toEqual(
      SCENARIOS.map((s) => s.id),
    );
    for (const entry of manifest.scenarios) {
      for (const file of Object.values(entry.files)) {
        expect(existsSync(path.join(outDir, file)), file).toBe(true);
      }
    }
    const index = readFileSync(path.join(outDir, "index.md"), "utf8");
    expect(index).toContain(`${SCENARIOS.length} scenario(s)`);
  });

  it("refuses a full run of another format over the corpus, and changes nothing", () => {
    const before = readFileSync(path.join(outDir, "manifest.json"), "utf8");
    const run = genScenarios(outDir, "--seed", "5");
    expect(run.status).toBe(1);
    expect(run.stderr + run.stdout).toContain(
      "format bng-service, but the corpus has format legacy",
    );
    expect(run.stderr + run.stdout).toContain("Add --format legacy");
    expect(readFileSync(path.join(outDir, "manifest.json"), "utf8")).toBe(
      before,
    );
    expect(
      existsSync(path.join(outDir, "conditions", "area-spread-baseline.gpkg")),
    ).toBe(true);
  });

  it("names the corpus's format when a filtered run of another format is refused", () => {
    const before = readFileSync(path.join(outDir, "manifest.json"), "utf8");
    const run = genScenarios(outDir, "--only", "conditions");
    expect(run.status).toBe(1);
    const output = run.stderr + run.stdout;
    expect(output).toContain(
      "format bng-service, but the corpus has format legacy",
    );
    expect(output).toContain("Add --format legacy to match it");
    expect(output).not.toContain("Run without --only / --scenario");
    expect(readFileSync(path.join(outDir, "manifest.json"), "utf8")).toBe(
      before,
    );
  });

  it("refuses a seed the corpus was not made with, and changes nothing", () => {
    const before = readFileSync(path.join(outDir, "manifest.json"), "utf8");
    const run = cli("--only", "conditions", "--seed", "6");
    expect(run.status).toBe(1);
    expect(run.stderr + run.stdout).toContain(
      "seed 6, but the corpus has seed 5",
    );
    expect(readFileSync(path.join(outDir, "manifest.json"), "utf8")).toBe(
      before,
    );
    expect(
      existsSync(path.join(outDir, "conditions", "area-spread-baseline.gpkg")),
    ).toBe(true);
  });
});

describe("generate:scenarios — a filter the format does not hold", () => {
  const legacyOnly = catalogueFor("legacy").scenarios.find(
    (s) => s.purpose === "import-timing",
  );

  it.each([
    [
      ["--only", "import-timing"],
      'Purpose "import-timing" is legacy only; add --format legacy.',
    ],
    [
      ["--format", "legacy", "--only", "vertical-area"],
      'Purpose "vertical-area" is bng-service only; drop --format legacy.',
    ],
    [["--only", "nope"], 'Unknown purpose "nope".'],
  ])("refuses %j, naming the format it needs", (flags, message) => {
    const run = genScenarios(
      path.join(HARNESS_ROOT, "test-data"),
      "--list",
      ...flags,
    );
    expect(run.status).toBe(1);
    expect(run.stderr + run.stdout).toContain(message);
  });

  it("refuses a legacy-only scenario without --format legacy", () => {
    const run = genScenarios(
      path.join(HARNESS_ROOT, "test-data"),
      "--list",
      "--scenario",
      legacyOnly.id,
    );
    expect(run.status).toBe(1);
    expect(run.stderr + run.stdout).toContain(
      `Scenario ${legacyOnly.id}: legacy only; add --format legacy.`,
    );
  });
});

describe("generate:scenarios with no --format", () => {
  let outDir;
  const conditions = catalogueFor(FORMAT_BNG_SERVICE).scenarios.filter(
    (s) => s.purpose === "conditions",
  );

  beforeAll(() => {
    const parent = path.join(HARNESS_ROOT, "test-data");
    mkdirSync(parent, { recursive: true });
    outDir = mkdtempSync(path.join(parent, "scn-default-"));
  });

  afterAll(() => {
    rmSync(outDir, { recursive: true, force: true });
  });

  it(
    "writes each scenario in the BNG Service format",
    () => {
      const run = genScenarios(outDir, "--only", "conditions", "--seed", "5");
      expect(run.status, run.stderr).toBe(0);
      const manifest = readScenarioManifest(outDir);
      expect(manifest.format).toBe(FORMAT_BNG_SERVICE);
      expect(manifest.scenarios.map((e) => e.id)).toEqual(
        conditions.map((s) => s.id),
      );
      for (const scenario of conditions) {
        const entry = manifest.scenarios.find((e) => e.id === scenario.id);
        const files = scenarioFiles(scenario, FORMAT_BNG_SERVICE);
        expect(entry.files.geoPackage).toBe(files.geoPackage);
        expect(entry.files.baseline).toBeUndefined();
        expect(existsSync(path.join(outDir, files.geoPackage))).toBe(true);
        expect(existsSync(path.join(outDir, files.baselineStage))).toBe(true);
      }
      const db = openGeoPackageReadonly(
        path.join(outDir, manifest.scenarios[0].files.geoPackage),
      );
      try {
        expect(readVersionRecords(db)).toEqual([
          { format: FORMAT_BNG_SERVICE, version: "1.0" },
        ]);
        expect(
          db.prepare('SELECT COUNT(*) AS n FROM "Area Habitats Baseline"').get()
            .n,
        ).toBeGreaterThan(0);
      } finally {
        db.close();
      }
    },
    CATALOGUE_TIMEOUT_MS,
  );
});

describe("resolveTemplate", () => {
  it("uses a template it is given, as an absolute path", async () => {
    const template = await resolveTemplate("some/metric.xlsx");
    expect(template).toEqual({
      path: path.resolve("some/metric.xlsx"),
      source: "given",
    });
  });

  it("caches the published template inside the gitignored .cache", () => {
    expect(path.relative(HARNESS_ROOT, cachedTemplatePath())).toMatch(
      /^\.cache[\\/]metric-template[\\/].+\.xlsx$/,
    );
  });
});

describe.skipIf(!hasTemplate)("buildScenarioCorpus — with workbooks", () => {
  let outDir;
  beforeEach(() => {
    outDir = tempDir("scn-workbooks-");
  });
  afterEach(() => {
    rmSync(outDir, { recursive: true, force: true });
  });

  it("writes each scenario's workbook beside its pair", async () => {
    const scenarios = pick("net-gain-unmet", "invalid-area-trading-down");
    const entries = await buildScenarioCorpus({
      scenarios,
      outDir,
      centre: DEFAULT_CENTRE,
      seed: 1,
      templatePath: TEMPLATE,
    });
    for (const entry of entries) {
      const folder = readdirSync(path.join(outDir, entry.purpose));
      expect(folder).toContain(path.basename(entry.files.workbook));
      expect(folder).toContain(path.basename(entry.files.baseline));
    }
    // H001's pinned enhancement; its other parcel is pinned Retained.
    const tradingDown = entries.find(
      (e) => e.id === "invalid-area-trading-down",
    );
    expect(tradingDown.inputRows.habitatEnhancement).toBe(1);
  });

  it("lints each workbook, and records the lint as a passing check", async () => {
    const entries = await buildScenarioCorpus({
      scenarios: pick("invalid-area-trading-down"),
      outDir,
      centre: DEFAULT_CENTRE,
      seed: 1,
      templatePath: TEMPLATE,
    });
    const [lint] = entries[0].checks.filter((c) => c.check.includes("lint"));
    expect(lint).toMatchObject({ actual: "no issues", passed: true });
    expect(entries[0].lintIssues).toBeUndefined();
  });
});
