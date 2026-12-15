// The metric comparison: every committed scenario, in the BNG Service
// template, imported through the backend's upload pipeline and compared,
// figure by figure, with the Statutory Biodiversity Metric's own answers.
//
// Differences between the service and the metric do not fail these tests —
// `npm run compare:metric -- --fail-on-unexplained` fails on the unexplained
// ones (unexplained.mjs, tested in unexplained.test.mjs). These tests check the comparison itself
// runs. They need
// an installed backend beside the harness (or BNG_BACKEND_DIR), and skip
// without one.

import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import {
  OUTCOME,
  SCENARIO_FORMAT,
  findScenarios,
  readWorkbookAnswers,
} from "#metric-compare";
import { isBackendInstalled } from "../../../scripts/metric-comparison/backend.mjs";
import { importGeoPackagePair } from "../../../scripts/metric-comparison/import-geopackage-pair.mjs";
import {
  compareCorpusScenario,
  DEFAULT_CORPUS_DIR,
  runMetricComparison,
  scenariosNotInServiceTemplate,
} from "../../../scripts/metric-comparison/run-metric-comparison.mjs";

// The whole corpus runs in a few seconds; the margin covers a slow runner.
const CORPUS_TIMEOUT_MS = 60_000;

const VERTICAL_SCENARIO = "vertical-area/every-retention";
// A vertical area habitat's Area is typed in hectares, as the metric prices
// it; the service stores it in square metres.
const SQUARE_METRES_PER_HECTARE = 10_000;
const V001_AREA_SQUARE_METRES = 400;
// V001 is a Low distinctiveness wall in Moderate condition, of Low strategic
// significance: 2 × 2 × 1 units per hectare.
const LOW_DISTINCTIVENESS_SCORE = 2;
const MODERATE_CONDITION_SCORE = 2;
const UNITS_PRECISION = 12;

const { scenarios } = findScenarios(DEFAULT_CORPUS_DIR);
const scenario = (id) => scenarios.find((s) => s.id === id);

describe.skipIf(!isBackendInstalled())("importGeoPackagePair", () => {
  const scratch = mkdtempSync(path.join(tmpdir(), "import-pair-"));
  afterAll(() => rmSync(scratch, { recursive: true, force: true }));

  it("imports an accepted pair into the project response GET /projects/{id} returns", async () => {
    const result = await importGeoPackagePair(
      scenario("trading-rules/trading-surplus-in-another-broad-habitat").files,
    );

    expect(result.accepted).toBe(true);
    const { project, tradingRuleStatuses } = result.project;
    expect(project.baseline.habitats.length).toBeGreaterThan(0);
    expect(project.baseline.units.habitatsTotal).toBeGreaterThan(0);
    expect(project.postIntervention.units.habitatsNetUnitChange).toEqual(
      expect.any(Number),
    );
    expect(project.postIntervention.tradingRules.areaHabitats).toBeDefined();
    expect(tradingRuleStatuses.areaHabitats.overall).toMatch(/^(Met|Not met)$/);
  });

  it("carries the baseline into the post-intervention enrichment", async () => {
    const result = await importGeoPackagePair(
      scenario("intervention/area-retained").files,
    );

    const retained = result.project.project.postIntervention.habitats.filter(
      (h) => h.retentionCategory === "Retained",
    );
    expect(retained.length).toBeGreaterThan(0);
    for (const habitat of retained) {
      expect(habitat.units).toEqual(expect.any(Number));
    }
  });

  it("accepts conflicting timing and preserves saved nulls (AC3)", async () => {
    const result = await importGeoPackagePair(
      scenario("invalid-interventions/invalid-area-advance-and-delay").files,
    );

    expect(result.accepted).toBe(true);
    const habitat = result.project.project.postIntervention.habitats.find(
      (h) => h.ref === "H001",
    );
    expect(habitat.proposed).toMatchObject({
      advanceYears: null,
      delayYears: null,
    });
  });

  it("refuses a baseline that is not a GeoPackage at the format gate", async () => {
    const notAGeoPackage = path.join(scratch, "not-a.gpkg");
    writeFileSync(notAGeoPackage, "not a GeoPackage");

    const result = await importGeoPackagePair({
      baseline: notAGeoPackage,
      postIntervention: scenario("trading-rules/trading-all-met").files
        .postIntervention,
    });

    expect(result).toMatchObject({ accepted: false, rejectedFile: "baseline" });
    expect(result.errors[0].code).toEqual(expect.any(String));
  });

  // BMD-1182: each enhances a baseline the service cannot enhance at all, so
  // the post-intervention file is refused once its document is built, and
  // for that reason, not at an earlier gate.
  it.each([
    ["invalid-area-medium-good-enhanced", "BASELINE_NOT_ENHANCEABLE"],
    ["invalid-hedgerow-medium-good-enhanced", "BASELINE_NOT_ENHANCEABLE"],
    ["invalid-watercourse-medium-good-enhanced", "BASELINE_NOT_ENHANCEABLE"],
    ["invalid-hedgerow-very-low-enhanced", "BASELINE_NOT_ENHANCEABLE"],
    ["invalid-hedgerow-low-good-no-medium-target", "BASELINE_NOT_ENHANCEABLE"],
  ])(
    "refuses %s as a baseline the service cannot enhance, as %s",
    async (id, code) => {
      const result = await importGeoPackagePair(
        scenario(`invalid-interventions/${id}`).files,
      );

      expect(result).toMatchObject({
        accepted: false,
        rejectedFile: "postIntervention",
      });
      expect(result.errors.map((e) => e.code)).toEqual([code]);
    },
  );

  // BMD-820: a hedgerow move the metric's G-6 allowed-moves table does not
  // allow, from a baseline that can still be enhanced, is nulled, not refused.
  it.each([
    "invalid-hedgerow-bank-or-ditch-dropped",
    "invalid-hedgerow-medium-type-change",
  ])(
    "accepts %s and saves HG001 Incomplete, its proposed side cleared",
    async (id) => {
      const result = await importGeoPackagePair(
        scenario(`invalid-interventions/${id}`).files,
      );

      expect(result.accepted).toBe(true);
      const hedgerow = result.project.project.postIntervention.hedgerows.find(
        (h) => h.ref === "HG001",
      );
      expect(hedgerow).toMatchObject({
        retentionCategory: "Enhanced",
        status: "Incomplete",
        units: null,
        proposed: { type: null, condition: null, strategicSignificance: null },
      });
    },
  );
});

describe.skipIf(!isBackendInstalled())("runMetricComparison", () => {
  it(
    "compares every committed scenario",
    async () => {
      const { results, unmatched } = await runMetricComparison();

      expect(unmatched).toEqual([]);
      expect(results.length).toBeGreaterThan(0);
      for (const result of results) {
        expect(Object.values(OUTCOME)).toContain(result.outcome);
      }
      expect(results.some((r) => r.compared > 0)).toBe(true);
    },
    CORPUS_TIMEOUT_MS,
  );

  it("selects scenarios by purpose, name or id", async () => {
    const { results } = await runMetricComparison({
      only: ["net-gain", "trading-all-met", "intervention/area-created"],
    });

    expect(results.map((r) => r.id).sort()).toEqual([
      "intervention/area-created",
      "net-gain/met",
      "net-gain/unmet",
      "trading-rules/trading-all-met",
    ]);
  });

  it("leaves out the scenarios --exclude names, from those --only selects", async () => {
    const { results } = await runMetricComparison({
      only: ["net-gain", "intervention/area-created"],
      exclude: ["unmet", "intervention"],
    });

    expect(results.map((r) => r.id)).toEqual(["net-gain/met"]);
  });
});

// A stand-in for the backend's import, so these run without a backend
// checkout: what matters is how the run treats an import that throws.
describe("runMetricComparison when the service's import throws", () => {
  const throwsFor = (failing) => async (files) => {
    if (files.baseline === scenario(failing).files.baseline) {
      throw new Error("GEOS threw: TopologyException");
    }
    return { accepted: false, rejectedFile: "baseline", errors: [] };
  };

  it("reports that scenario as a failed import, with the error", async () => {
    const { results } = await runMetricComparison({
      only: ["net-gain/met"],
      importPair: throwsFor("net-gain/met"),
    });

    expect(results).toHaveLength(1);
    expect(results[0]).toMatchObject({
      id: "net-gain/met",
      outcome: OUTCOME.importFailed,
      errors: [
        { code: "IMPORT_FAILED", message: "GEOS threw: TopologyException" },
      ],
    });
  });

  it("carries on and reports every other scenario", async () => {
    const { results } = await runMetricComparison({
      only: ["net-gain"],
      importPair: throwsFor("net-gain/met"),
    });

    expect(Object.fromEntries(results.map((r) => [r.id, r.outcome]))).toEqual({
      "net-gain/met": OUTCOME.importFailed,
      "net-gain/unmet": OUTCOME.rejected,
    });
  });
});

describe("the template the scenarios are in", () => {
  it("finds every committed scenario in the BNG Service template", () => {
    expect(scenarios.length).toBeGreaterThan(0);
    expect(scenariosNotInServiceTemplate(scenarios)).toEqual([]);
  });

  it("tells a legacy scenario apart", () => {
    const legacy = scenarios.map((s) => ({
      ...s,
      format: "legacy",
    }));
    expect(scenariosNotInServiceTemplate(legacy)).toEqual(legacy);
  });

  describe("a corpus holding a legacy scenario", () => {
    // A legacy pair beside its workbook. The workbook is not one, so reading
    // it would throw, and the import stand-in records any call: the run must
    // stop before either.
    const corpusDir = mkdtempSync(path.join(tmpdir(), "legacy-corpus-"));
    const purposeDir = path.join(corpusDir, "net-gain");
    const imported = [];
    const importPair = async (...args) => {
      imported.push(args);
      throw new Error("the import should not run");
    };
    // A bng-library that still pairs legacy files gives them their own
    // format, which the run refuses; a later one does not pair them at all.
    const libraryPairsLegacy = Boolean(SCENARIO_FORMAT.legacy);

    mkdirSync(purposeDir);
    for (const name of [
      "met-baseline.gpkg",
      "met-post-intervention.gpkg",
      "met.xlsx",
    ]) {
      writeFileSync(path.join(purposeDir, name), "not a real file");
    }

    afterAll(() => {
      rmSync(corpusDir, { recursive: true, force: true });
    });

    it.runIf(libraryPairsLegacy)(
      "is refused before any workbook is read or any file imported",
      async () => {
        await expect(
          runMetricComparison({ corpusDir, importPair }),
        ).rejects.toThrow(
          /1 scenario\(s\) are not in the BNG Service template \(net-gain\/met\)/,
        );
        expect(imported).toEqual([]);
      },
    );

    it.skipIf(libraryPairsLegacy)(
      "compares nothing, and lists the scenario's workbook as unmatched",
      async () => {
        const { results, unmatched } = await runMetricComparison({
          corpusDir,
          importPair,
        });
        expect(results).toEqual([]);
        expect(unmatched).toEqual([expect.stringMatching(/met\.xlsx$/)]);
        expect(imported).toEqual([]);
      },
    );
  });
});

describe.skipIf(!isBackendInstalled())(
  "vertical area habitats against the metric",
  () => {
    const vertical = scenario(VERTICAL_SCENARIO);

    it("has the vertical area habitat scenario in the corpus", () => {
      expect(vertical?.files).toBeDefined();
    });

    it(
      "stores V001's 0.04 ha as 400 m², and prices it at 0.04 ha",
      async () => {
        const result = await importGeoPackagePair(vertical.files);

        expect(result.accepted).toBe(true);
        const v001 = result.project.project.baseline.verticalHabitats.find(
          (h) => h.ref === "V001",
        );
        expect(v001.sizeSquareMetres).toBe(V001_AREA_SQUARE_METRES);
        expect(v001.units).toBeCloseTo(
          (V001_AREA_SQUARE_METRES / SQUARE_METRES_PER_HECTARE) *
            LOW_DISTINCTIVENESS_SCORE *
            MODERATE_CONDITION_SCORE,
          UNITS_PRECISION,
        );
      },
      CORPUS_TIMEOUT_MS,
    );

    it(
      "matches the metric figure for figure: Retained, Enhanced, Created and Lost",
      async () => {
        const [answers] = await readWorkbookAnswers([vertical.files.workbook]);
        const result = await compareCorpusScenario(vertical, answers);

        expect(result.discrepancies).toEqual([]);
        expect(result.outcome).toBe(OUTCOME.matched);
      },
      CORPUS_TIMEOUT_MS,
    );
  },
);
