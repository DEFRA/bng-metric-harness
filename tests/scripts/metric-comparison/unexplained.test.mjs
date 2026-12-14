// Which differences from the metric are unexplained, and so fail
// `compare:metric --fail-on-unexplained`. Built from hand-made comparison
// results, so these need no backend.

import { describe, expect, it } from "vitest";
import {
  ACCEPTED_INVALID_REASON,
  CAUSES,
  OUTCOME,
  renderComparisonHtml,
  renderComparisonReport,
} from "#metric-compare";
import {
  INCOMPLETE_FEATURES,
  SERVICE_TEMPLATE_INCOMPLETE_FEATURES,
  SERVICE_TEMPLATE_VALIDATION_GAPS,
  VALIDATION_GAPS,
  comparisonVerdict,
  explanationsFor,
  findUnexplained,
  hasUnexplained,
  metricTotalsOf,
  renderUnexplained,
  withAcceptedInvalidReasons,
} from "../../../scripts/metric-comparison/unexplained.mjs";

const featureUnits = (module, ref, causes = [], stage = "baseline") => ({
  key: `feature-units|${module}|${stage}|${ref}`,
  category: "feature-units",
  module,
  label: `${ref} ${stage} units`,
  expected: 1.15,
  actual: 1,
  ...(causes.length > 0 ? { causes } : {}),
});

const total = (module, part = "baseline", expected = 2.15, actual = 2) => ({
  key: `totals|${module}|${part}`,
  category: "totals",
  module,
  label: `${part} units`,
  expected,
  actual,
});

// The metric's area: 2.15 baseline units, a net change of 0.2 (9.30%, short
// of the 10% target). Pricing H1's baseline 0.15 lower takes the service to
// 2 baseline units and a net change of 0.35: 17.5%, which meets it.
const METRIC_TOTALS = {
  area: { baseline: 2.15, "post-intervention": 2.35, "net-change": 0.2 },
};

const netChange = (module, actual = 0.35) =>
  total(module, "net-change", 0.2, actual);

const percentage = (module, actual = 17.5) => ({
  key: `net-gain|${module}|percentage`,
  category: "net-gain",
  module,
  label: "Net change (%)",
  expected: (100 * 0.2) / 2.15,
  actual,
});

const verdict = (module) => ({
  key: `net-gain|${module}|verdict`,
  category: "net-gain",
  module,
  label: "Net gain target (10%)",
  expected: "Not met",
  actual: "Met",
});

const tradingFigure = (module) => ({
  key: `trading-figures|${module}|habitat|grassland`,
  category: "trading-figures",
  module,
  label: "Grassland net unit change",
  expected: 0.2,
  actual: 0.35,
});

const result = (discrepancies, extra = {}) => ({
  id: "purpose/site",
  outcome: discrepancies.length > 0 ? OUTCOME.discrepancies : OUTCOME.matched,
  discrepancies,
  metricTotals: METRIC_TOTALS,
  ...extra,
});

const unexplainedKeys = (discrepancies, extra) =>
  findUnexplained([result(discrepancies, extra)]).discrepancies.map(
    (d) => d.key,
  );

const NOT_IMPLEMENTED = CAUSES.strategicSignificance.id;
const FIXED = CAUSES.sizeDiffers.id;

describe("findUnexplained", () => {
  it("finds nothing in a scenario that matches", () => {
    const found = findUnexplained([result([])]);
    expect(hasUnexplained(found)).toBe(false);
  });

  it("explains a feature that differs for a cause the service does not implement yet", () => {
    const found = findUnexplained([
      result([featureUnits("area", "H1", [NOT_IMPLEMENTED])]),
    ]);
    expect(hasUnexplained(found)).toBe(false);
  });

  it("does not explain a feature that differs for a cause the service has fixed", () => {
    const found = findUnexplained([
      result([featureUnits("area", "H1", [FIXED, NOT_IMPLEMENTED])]),
    ]);
    expect(found.discrepancies).toEqual([
      expect.objectContaining({
        id: "purpose/site",
        label: "H1 baseline units",
      }),
    ]);
  });

  it("does not explain a feature that differs for no known cause", () => {
    const found = findUnexplained([result([featureUnits("area", "H1")])]);
    expect(found.discrepancies).toHaveLength(1);
  });

  it("explains a total that differs by what its features account for", () => {
    expect(
      unexplainedKeys([
        featureUnits("area", "H1", [NOT_IMPLEMENTED]),
        total("area"),
        netChange("area"),
      ]),
    ).toEqual([]);
  });

  it("does not explain a total that differs by more than its features account for", () => {
    // H1 accounts for 0.15 of the baseline total's 0.35.
    expect(
      unexplainedKeys([
        featureUnits("area", "H1", [NOT_IMPLEMENTED]),
        total("area", "baseline", 2.35, 2),
        netChange("area"),
      ]),
    ).toEqual(["totals|area|baseline"]);
  });

  it("sums a module's feature differences into the total for their stage", () => {
    const created = {
      ...featureUnits("area", "H2", [NOT_IMPLEMENTED], "created"),
      expected: 0.5,
      actual: 0.4,
    };
    expect(
      unexplainedKeys([
        featureUnits("area", "H1", [NOT_IMPLEMENTED]),
        created,
        total("area"),
        total("area", "post-intervention", 2.35, 2.25),
        // -0.1 post-intervention less -0.15 baseline
        total("area", "net-change", 0.2, 0.25),
      ]),
    ).toEqual([]);
  });

  it("does not explain a net change that does not follow from the feature differences", () => {
    expect(
      unexplainedKeys([
        featureUnits("area", "H1", [NOT_IMPLEMENTED]),
        total("area"),
        netChange("area", 0.5),
      ]),
    ).toEqual(["totals|area|net-change"]);
  });

  it("explains a net gain percentage and verdict that follow from the reconciled totals", () => {
    expect(
      unexplainedKeys([
        featureUnits("area", "H1", [NOT_IMPLEMENTED]),
        total("area"),
        netChange("area"),
        percentage("area"),
        verdict("area"),
      ]),
    ).toEqual([]);
  });

  it("does not explain a net gain percentage, or its verdict, that does not follow from the totals", () => {
    expect(
      unexplainedKeys([
        featureUnits("area", "H1", [NOT_IMPLEMENTED]),
        total("area"),
        netChange("area"),
        percentage("area", 20),
        verdict("area"),
      ]),
    ).toEqual(["net-gain|area|percentage", "net-gain|area|verdict"]);
  });

  it("does not explain a verdict whose percentage does not differ", () => {
    expect(
      unexplainedKeys([
        featureUnits("area", "H1", [NOT_IMPLEMENTED]),
        total("area"),
        netChange("area"),
        verdict("area"),
      ]),
    ).toEqual(["net-gain|area|verdict"]);
  });

  it("does not explain a net gain percentage without the metric's totals", () => {
    expect(
      unexplainedKeys(
        [
          featureUnits("area", "H1", [NOT_IMPLEMENTED]),
          total("area"),
          netChange("area"),
          percentage("area"),
        ],
        { metricTotals: undefined },
      ),
    ).toEqual(["net-gain|area|percentage"]);
  });

  it("explains a trading rules figure in a module whose totals all reconcile", () => {
    expect(
      unexplainedKeys([
        featureUnits("area", "H1", [NOT_IMPLEMENTED]),
        total("area"),
        netChange("area"),
        tradingFigure("area"),
      ]),
    ).toEqual([]);
  });

  it("does not explain a trading rules figure in a module whose totals do not reconcile", () => {
    // H1 moves the net change, but the service's matches the metric's.
    expect(
      unexplainedKeys([
        featureUnits("area", "H1", [NOT_IMPLEMENTED]),
        total("area"),
        tradingFigure("area"),
      ]),
    ).toEqual(["trading-figures|area|habitat|grassland"]);
  });

  it("does not explain a total in a module whose features all match", () => {
    const found = findUnexplained([
      result([
        featureUnits("area", "H1", [NOT_IMPLEMENTED]),
        total("hedgerow"),
      ]),
    ]);
    expect(found.discrepancies).toEqual([
      expect.objectContaining({ key: "totals|hedgerow|baseline" }),
    ]);
  });

  it("does not explain a total in a module that also has an unexplained feature", () => {
    const found = findUnexplained([
      result([
        featureUnits("area", "H1", [NOT_IMPLEMENTED]),
        featureUnits("area", "H2"),
        total("area"),
      ]),
    ]);
    expect(found.discrepancies.map((d) => d.key)).toEqual([
      "feature-units|area|baseline|H2",
      "totals|area|baseline",
    ]);
  });

  it.each([
    [OUTCOME.rejected, "refused a scenario whose data is valid"],
    [OUTCOME.importFailed, "failed to import"],
    [OUTCOME.workbookUnreadable, "could not be read"],
  ])("fails a scenario whose outcome is %s", (outcome, problem) => {
    const found = findUnexplained([{ id: "purpose/site", outcome }]);
    expect(found.scenarios).toEqual([
      { id: "purpose/site", problem: expect.stringContaining(problem) },
    ]);
  });

  it("explains an invalid scenario the service accepts when a validation gap names it", () => {
    const found = findUnexplained(
      [
        result([featureUnits("area", "H1"), total("area")], {
          outcome: OUTCOME.acceptedInvalid,
        }),
      ],
      { "purpose/site": "The service does not check this yet." },
    );
    expect(hasUnexplained(found)).toBe(false);
  });

  it("fails an invalid scenario the service accepts when no validation gap names it", () => {
    const found = findUnexplained(
      [result([], { outcome: OUTCOME.acceptedInvalid })],
      {},
    );
    expect(found.scenarios).toEqual([
      expect.objectContaining({ id: "purpose/site" }),
    ]);
  });

  it("reports a validation gap the service no longer needs as stale, without failing", () => {
    const found = findUnexplained(
      [{ id: "purpose/site", outcome: OUTCOME.rejectedAsExpected }],
      { "purpose/site": "The service does not check this yet." },
    );
    expect(found.stale).toEqual(["purpose/site"]);
    expect(hasUnexplained(found)).toBe(false);
  });

  it("names only invalid scenarios in its validation gaps", () => {
    for (const id of Object.keys(VALIDATION_GAPS)) {
      expect(id.split("/").at(-1)).toMatch(/^invalid-/);
    }
  });
});

describe("findUnexplained, for features the service saves Incomplete", () => {
  const INCOMPLETE = {
    "purpose/site": "The service saves this feature Incomplete.",
  };
  // The metric prices nothing for the row; the service saves it at zero.
  const savedIncomplete = (ref) => ({
    ...featureUnits("area", ref, [], "enhanced"),
    expected: null,
    actual: 0,
  });
  const accepted = (discrepancies) =>
    result(discrepancies, { outcome: OUTCOME.acceptedInvalid });
  const find = (results, incomplete = INCOMPLETE) =>
    findUnexplained(results, {}, incomplete);

  it("explains a feature the metric has no units for and the service prices at zero", () => {
    const found = find([accepted([savedIncomplete("H4")])]);
    expect(hasUnexplained(found)).toBe(false);
  });

  it("still fails any other difference in the scenario", () => {
    const found = find([
      accepted([
        savedIncomplete("H4"),
        featureUnits("area", "H1"),
        total("area"),
      ]),
    ]);
    expect(found.discrepancies.map((d) => d.key)).toEqual([
      "feature-units|area|baseline|H1",
      "totals|area|baseline",
    ]);
  });

  it("does not explain a feature the service prices above zero where the metric has none", () => {
    const found = find([accepted([{ ...savedIncomplete("H4"), actual: 1 }])]);
    expect(found.discrepancies).toHaveLength(1);
  });

  it("does not explain a feature the metric has no units for in a scenario it does not name", () => {
    const found = find([result([savedIncomplete("H4")])], {});
    expect(found.discrepancies).toHaveLength(1);
  });

  it("reports an entry the service no longer needs as stale, without failing", () => {
    const found = find([
      { id: "purpose/site", outcome: OUTCOME.rejectedAsExpected },
    ]);
    expect(found.stale).toEqual(["purpose/site"]);
    expect(hasUnexplained(found)).toBe(false);
  });

  it("names no scenario that also has a validation gap", () => {
    for (const id of Object.keys(INCOMPLETE_FEATURES)) {
      expect(VALIDATION_GAPS).not.toHaveProperty(id);
    }
  });
});

describe("metricTotalsOf", () => {
  it("keeps the metric's unit totals per module", () => {
    expect(
      metricTotalsOf([
        { key: "totals|area|baseline", category: "totals", value: 2 },
        { key: "totals|area|net-change", category: "totals", value: 0.3 },
        { key: "net-gain|area|percentage", category: "net-gain", value: 15 },
      ]),
    ).toEqual({ area: { baseline: 2, "net-change": 0.3 } });
  });
});

describe("renderUnexplained", () => {
  it("is empty when everything is explained", () => {
    expect(
      renderUnexplained({ scenarios: [], discrepancies: [], stale: [] }),
    ).toBe("");
  });

  it("lists each unexplained figure with both values", () => {
    const markdown = renderUnexplained(
      findUnexplained([result([featureUnits("area", "H1")])]),
    );
    expect(markdown).toContain("Unexplained differences");
    expect(markdown).toContain(
      "| purpose/site | H1 baseline units | 1.15 | 1 | — |",
    );
  });
});

describe("comparisonVerdict", () => {
  const verdictOf = (results) =>
    comparisonVerdict(results, findUnexplained(results, {}, {}));

  it("passes when everything is explained, and says what it found", () => {
    const verdict = verdictOf([
      result([]),
      result([featureUnits("area", "H1", [NOT_IMPLEMENTED])], {
        id: "purpose/explained",
      }),
      { id: "purpose/refused", outcome: OUTCOME.rejectedAsExpected },
    ]);
    expect(verdict).toEqual({
      passed: true,
      summary: "Every difference from the metric has a known explanation.",
      reasons: [
        "1 of 3 scenarios match the metric in every value.",
        "1 scenario differs only for known reasons: purpose/explained.",
        "1 scenario built on invalid data was refused by the service, as expected.",
      ],
    });
  });

  it("fails on anything unexplained, naming the scenarios and figures", () => {
    const verdict = verdictOf([
      result(
        ["H1", "H2", "H3", "H4", "H5"].map((ref) => featureUnits("area", ref)),
      ),
      { id: "purpose/broken", outcome: OUTCOME.importFailed },
    ]);
    expect(verdict.passed).toBe(false);
    expect(verdict.summary).toBe(
      "6 differences from the metric have no known explanation.",
    );
    expect(verdict.reasons).toEqual([
      "purpose/broken: The service failed to import the scenario.",
      "purpose/site: 5 values with no known explanation (H1 baseline units, H2 baseline units, H3 baseline units and 2 more)",
    ]);
  });

  it("says why invalid scenarios pass, in words rather than code", () => {
    const results = [
      result([], { id: "purpose/accepted", outcome: OUTCOME.acceptedInvalid }),
      { id: "purpose/now-refused", outcome: OUTCOME.rejectedAsExpected },
    ];
    const gaps = {
      "purpose/accepted": "The service does not check this yet.",
      "purpose/now-refused": "The service does not check this yet.",
    };
    const { reasons } = comparisonVerdict(
      results,
      findUnexplained(results, gaps, {}),
    );
    expect(reasons).toContain(
      "1 scenario built on invalid data was accepted by the service, for a known reason.",
    );
    expect(reasons).toContain(
      "purpose/now-refused is now refused by the service, so the exception that lets it be accepted can be removed.",
    );
    expect(reasons.join(" ")).not.toMatch(/\.mjs|[A-Z]+_[A-Z_]+/);
  });

  it("lists at most 10 failing scenarios, and counts the rest", () => {
    const verdict = verdictOf(
      Array.from({ length: 12 }, (_, i) =>
        result([featureUnits("area", "H1")], { id: `purpose/site-${i}` }),
      ),
    );
    expect(verdict.reasons).toHaveLength(11);
    expect(verdict.reasons.at(-1)).toBe(
      "and 2 more scenarios: see the table below.",
    );
  });

  describe("explanationsFor", () => {
    const SHARED_GAP =
      "invalid-interventions/invalid-watercourse-encroachment-worsened";

    it("gives the legacy corpus the legacy tables", () => {
      expect(explanationsFor(false)).toEqual({
        validationGaps: VALIDATION_GAPS,
        incompleteFeatures: INCOMPLETE_FEATURES,
      });
    });

    it("gives the BNG Service corpus its own tables", () => {
      expect(explanationsFor(true)).toEqual({
        validationGaps: SERVICE_TEMPLATE_VALIDATION_GAPS,
        incompleteFeatures: SERVICE_TEMPLATE_INCOMPLETE_FEATURES,
      });
    });

    it("explains a BNG Service scenario in its own words, not the legacy entry's", () => {
      const pairs = [
        [VALIDATION_GAPS, SERVICE_TEMPLATE_VALIDATION_GAPS],
        [INCOMPLETE_FEATURES, SERVICE_TEMPLATE_INCOMPLETE_FEATURES],
      ];
      const copied = pairs.flatMap(([legacy, serviceTemplate]) =>
        Object.keys(serviceTemplate).filter(
          (id) => legacy[id] === serviceTemplate[id],
        ),
      );
      expect(copied).toEqual([]);
    });

    it("excuses the BNG Service scenario by its own entry", () => {
      const { validationGaps, incompleteFeatures } = explanationsFor(true);
      const results = [
        result([featureUnits("watercourse", "R001")], {
          id: SHARED_GAP,
          outcome: OUTCOME.acceptedInvalid,
        }),
      ];
      const found = findUnexplained(
        results,
        validationGaps,
        incompleteFeatures,
      );
      expect(found.scenarios).toEqual([]);
    });

    it("reports a BNG Service entry stale when the service refuses its scenario", () => {
      const { validationGaps, incompleteFeatures } = explanationsFor(true);
      const results = [{ id: SHARED_GAP, outcome: OUTCOME.rejectedAsExpected }];
      expect(
        findUnexplained(results, validationGaps, incompleteFeatures).stale,
      ).toEqual([SHARED_GAP]);
    });
  });
});

describe("withAcceptedInvalidReasons", () => {
  const GAPS = { "purpose/gap": "The service does not check this yet." };
  const INCOMPLETE = { "purpose/incomplete": "H1 is saved Incomplete." };
  const accepted = (id, discrepancies = []) =>
    result(discrepancies, { id, outcome: OUTCOME.acceptedInvalid });
  const reasonsFor = (results) =>
    withAcceptedInvalidReasons(
      results,
      findUnexplained(results, GAPS, INCOMPLETE),
      GAPS,
      INCOMPLETE,
    ).map((r) => r.acceptedInvalidReason);

  it("gives a scenario a validation gap names that gap as its reason", () => {
    expect(reasonsFor([accepted("purpose/gap")])).toEqual([
      {
        kind: ACCEPTED_INVALID_REASON.validationGap,
        explanation: "The service does not check this yet.",
      },
    ]);
  });

  it("gives a scenario whose features are saved Incomplete that as its reason", () => {
    expect(reasonsFor([accepted("purpose/incomplete")])).toEqual([
      {
        kind: ACCEPTED_INVALID_REASON.savedIncomplete,
        explanation: "H1 is saved Incomplete.",
      },
    ]);
  });

  // The metric prices nothing for the row; the service saves it at zero.
  const savedIncomplete = {
    ...featureUnits("area", "H1", [], "enhanced"),
    expected: null,
    actual: 0,
  };

  it("gives one whose only differences are features saved Incomplete that as its reason", () => {
    expect(
      reasonsFor([accepted("purpose/incomplete", [savedIncomplete])]),
    ).toEqual([
      {
        kind: ACCEPTED_INVALID_REASON.savedIncomplete,
        explanation: "H1 is saved Incomplete.",
      },
    ]);
  });

  it("gives none to a scenario nothing explains, or one with a difference nothing explains", () => {
    expect(
      reasonsFor([
        accepted("purpose/unknown"),
        accepted("purpose/incomplete", [total("area")]),
        accepted("purpose/incomplete", [savedIncomplete, total("area")]),
      ]),
    ).toEqual([undefined, undefined, undefined]);
  });

  it("is what the reports show: the reason and its explanation, and the cross only where nothing explains it", () => {
    const results = [
      accepted("purpose/incomplete", [savedIncomplete]),
      accepted("purpose/gap"),
      accepted("purpose/unknown"),
    ];
    const reported = withAcceptedInvalidReasons(
      results,
      findUnexplained(results, GAPS, INCOMPLETE),
      GAPS,
      INCOMPLETE,
    );
    const summary = renderComparisonReport(reported, { details: false });
    expect(summary).toContain(
      "| purpose/incomplete | ✅ Accepted, saved Incomplete (by design) |",
    );
    expect(summary).toContain(
      "| purpose/gap | ⚠️ Accepted, validation not built yet |",
    );
    expect(summary).toContain(
      "| purpose/unknown | ❌ Accepted, though its data is invalid |",
    );
    const page = renderComparisonHtml(reported);
    expect(page).toContain("<td>H1 is saved Incomplete.</td>");
    expect(page).not.toContain("No known cause");
    expect(JSON.parse(JSON.stringify(reported))[0]).toMatchObject({
      acceptedInvalidReason: { kind: ACCEPTED_INVALID_REASON.savedIncomplete },
    });
  });

  it("leaves every other scenario as it is", () => {
    const matched = result([], { id: "purpose/gap" });
    expect(
      withAcceptedInvalidReasons([matched], findUnexplained([matched]), GAPS),
    ).toEqual([matched]);
  });
});
