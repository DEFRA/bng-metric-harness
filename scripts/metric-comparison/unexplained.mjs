/**
 * Which differences from the metric nothing known explains (BMD-1036). The
 * comparison reports every difference; these are the ones that fail it with
 * --fail-on-unexplained, because no one has said why the service and the
 * metric disagree.
 *
 * A difference is explained when:
 *
 * - it is a feature's units, and every cause bng-library finds for it is one
 *   the service does not implement yet (strategic significance, say). A cause
 *   the service has fixed — sizes rounded before pricing — explains nothing:
 *   it is only still recognised so a regression can be named;
 * - it is a figure derived from the feature units, in a module whose feature
 *   units differ only for such causes, and it differs by exactly what those
 *   feature differences account for (see derivedExplanations). Sitting in the
 *   same module is not enough: a total that moves further than its features
 *   do is unexplained. A module whose features all match has no excuse for a
 *   total that does not;
 * - the scenario holds invalid data the service does not refuse yet, and
 *   VALIDATION_GAPS says which check the service lacks. The metric computes
 *   nothing meaningful for invalid rows, so none of that scenario's figures
 *   can fail it;
 * - it is a feature's units in a scenario INCOMPLETE_FEATURES names, the
 *   metric has none and the service has zero: a feature the service saves
 *   Incomplete. Only those features are excused; every other figure in the
 *   scenario is held to the rules above.
 *
 * Anything else fails: a figure that differs for no known reason, a figure
 * one side has and the other does not, a valid scenario the service refuses,
 * an import that crashes, and a workbook that cannot be read.
 *
 * The same two tables say how the reports show an invalid scenario the
 * service accepts: withAcceptedInvalidReasons gives one VALIDATION_GAPS or
 * INCOMPLETE_FEATURES names its reason, unless something in it is
 * unexplained, so only the rest keep the reports' red cross.
 */

import {
  ACCEPTED_INVALID_REASON,
  CATEGORY,
  CAUSES_BY_ID,
  KEY_SEPARATOR,
  OUTCOME,
} from "#metric-compare";

/**
 * Scenarios built on invalid data that the service accepts, because it does
 * not make the check yet: what the check is. Remove an entry once the service
 * refuses the scenario; an entry it no longer needs is reported as stale.
 */
export const VALIDATION_GAPS = Object.freeze({
  "invalid-interventions/invalid-watercourse-encroachment-worsened":
    "The service does not refuse a watercourse enhancement that delivers fewer units than the baseline.",
});

/**
 * Scenarios with features the service accepts by design but saves Incomplete,
 * with zero units, where the metric prices nothing: why. The service does not
 * mean to refuse these, so unlike a validation gap the scenario is still
 * compared; only a feature the metric has no units for and the service prices
 * at zero is excused (isIncompleteFeature). An entry is reported as stale
 * once the service refuses the scenario.
 */
export const INCOMPLETE_FEATURES = Object.freeze({
  "data-completeness/invalid-data-incomplete":
    "The service accepts an enhancement with no proposed condition or strategic significance and saves it Incomplete, with the strategic significance nulled and null units, where the metric prices nothing (BMD-1051).",
  "invalid-interventions/invalid-area-condition-reduced":
    "The service accepts a habitat enhancement that reduces condition and saves it Incomplete, with its proposed attributes nulled and null units, where the metric prices nothing (BMD-820).",
  "invalid-interventions/invalid-area-no-enhancement":
    "The service accepts a habitat enhancement with the same habitat and condition as the baseline and saves it Incomplete, with its proposed attributes nulled and null units, where the metric prices nothing (BMD-820).",
  "invalid-interventions/invalid-area-intertidal-no-enhancement":
    "The service accepts an enhancement of an intertidal habitat with the same habitat and condition as the baseline, and saves it Incomplete, with its proposed attributes nulled and null units, where the metric prices nothing (BMD-820).",
  "invalid-interventions/invalid-area-low-no-enhancement":
    "The service accepts an enhancement of a Low habitat with the same habitat and condition as the baseline, and saves it Incomplete, with its proposed attributes nulled and null units, where the metric prices nothing (BMD-820).",
  "invalid-interventions/invalid-area-low-not-possible":
    "The service accepts an enhancement of a Low habitat whose time to target the metric gives as Not Possible, and saves it Incomplete, with its proposed attributes nulled and null units, where the metric prices nothing (BMD-820).",
  "invalid-interventions/invalid-area-low-condition-na-not-possible":
    "The service accepts an enhancement of a Low habitat in Condition Assessment N/A whose time to target the metric gives as Not Possible, and saves it Incomplete, with its proposed attributes nulled and null units, where the metric prices nothing (BMD-820).",
  "invalid-interventions/invalid-area-medium-condition-na-not-possible":
    "The service accepts an enhancement of a Medium habitat in Condition Assessment N/A whose time to target the metric gives as Not Possible, and saves it Incomplete, with its proposed attributes nulled and null units, where the metric prices nothing (BMD-820).",
  "invalid-interventions/invalid-area-trading-down":
    "The service accepts a habitat enhancement to a lower distinctiveness and saves it Incomplete, with its proposed attributes nulled and null units, where the metric prices nothing (BMD-820).",
  "invalid-interventions/invalid-area-very-low-not-possible":
    "The service accepts an enhancement of a Very Low habitat whose time to target the metric gives as Not Possible, and saves it Incomplete, with its proposed attributes nulled and null units, where the metric prices nothing (BMD-820).",
  "invalid-interventions/invalid-hedgerow-condition-reduced":
    "The service accepts a hedgerow enhancement that reduces condition and saves it Incomplete, with its proposed attributes nulled and null units, where the metric prices nothing (BMD-820).",
  "invalid-interventions/invalid-hedgerow-bank-or-ditch-dropped":
    "The service accepts an enhancement of a Line of trees - associated with bank or ditch to a Native hedgerow with trees, a move the metric's G-6 allowed-moves table does not allow, and saves it Incomplete, with its proposed attributes nulled and null units, where the metric prices nothing (BMD-820).",
  "invalid-interventions/invalid-hedgerow-low-not-possible":
    "The service accepts an enhancement of a Low hedgerow whose time to target the metric gives as Not Possible, and saves it Incomplete, with its proposed attributes nulled and null units, where the metric prices nothing (BMD-820).",
  "invalid-interventions/invalid-hedgerow-medium-type-change":
    "The service accepts an enhancement of a Native hedgerow with trees to a Species-rich native hedgerow, a move the metric's G-6 allowed-moves table does not allow, and saves it Incomplete, with its proposed attributes nulled and null units, where the metric prices nothing (BMD-820).",
  "invalid-interventions/invalid-hedgerow-medium-trading-down":
    "The service accepts an enhancement of a Medium hedgerow to a Low one, and saves it Incomplete, with its proposed attributes nulled and null units, where the metric prices nothing (BMD-820).",
  "invalid-interventions/invalid-watercourse-culvert-enhanced":
    "The service accepts a culvert enhanced in place, which the metric does not offer, and saves it Incomplete, with its proposed attributes nulled and null units, where the metric prices nothing (BMD-820).",
  "invalid-interventions/invalid-watercourse-medium-condition-reduced":
    "The service accepts a watercourse enhancement that reduces condition, and saves it Incomplete, with its proposed attributes nulled and null units, where the metric prices nothing (BMD-820).",
});

/**
 * The BNG Service template's corpus reuses the legacy corpus's scenario ids
 * (purpose/name), but the tables above were checked against the legacy files
 * only. A legacy entry must not excuse the BNG Service scenario of the same id,
 * or report it stale when the service refuses it, so the BNG Service corpus
 * has its own tables. An entry goes here only once someone has checked it
 * against the BNG Service file.
 */
export const SERVICE_TEMPLATE_VALIDATION_GAPS = Object.freeze({
  "invalid-interventions/invalid-watercourse-encroachment-worsened":
    "R001 and R002 are Enhanced Ditches, Moderate to Good, with encroachment going from none to Major on the channel and both banks. The service saves them Complete and prices them, though they deliver fewer units than the baseline and the metric shows Check Data; it checks worse encroachment only on a Created row (BMD-1073).",
});
export const SERVICE_TEMPLATE_INCOMPLETE_FEATURES = Object.freeze({
  "data-completeness/invalid-data-incomplete":
    "H004 to H006 are Enhanced with no Proposed Condition or Proposed Strategic Significance. The service saves each Incomplete, with its condition and strategic significance null and null units, where the metric prices nothing (BMD-1051).",
  "invalid-interventions/invalid-area-advance-and-delay":
    "H001 is Created with both 2 years in advance and a 3-year delay. The service clears both and saves it Incomplete, with null units, where the metric prices nothing.",
  "invalid-interventions/invalid-tree-advance-and-delay":
    "T001, a Newly Planted tree, is Created with both 2 years in advance and a 3-year delay. The service clears both and saves it Incomplete, with null units, where the metric prices nothing.",
  "invalid-interventions/invalid-area-condition-reduced":
    "H001 is an Enhanced Other neutral grassland, Moderate to Poor. The service saves it Incomplete, with its proposed attributes nulled and null units, where the metric prices nothing (BMD-820).",
  "invalid-interventions/invalid-area-no-enhancement":
    "H001 is an Enhanced Other neutral grassland with the same habitat and condition (Moderate) as its baseline. The service saves it Incomplete, with its proposed attributes nulled and null units, where the metric prices nothing (BMD-820).",
  "invalid-interventions/invalid-area-intertidal-no-enhancement":
    "H001 is an Enhanced Littoral sand with the same habitat and condition (Moderate) as its baseline. The service saves it Incomplete, with its proposed attributes nulled and null units, where the metric prices nothing (BMD-820).",
  "invalid-interventions/invalid-area-low-no-enhancement":
    "H001 is an Enhanced Modified grassland, a Low habitat, with the same habitat and condition (Moderate) as its baseline. The service saves it Incomplete, with its proposed attributes nulled and null units, where the metric prices nothing (BMD-820).",
  "invalid-interventions/invalid-area-low-not-possible":
    "H001 is an Artificial littoral sand, a Low habitat, Enhanced to a Good Littoral sand, which the metric gives as Not Possible. The service saves it Incomplete, with its proposed attributes nulled and null units, where the metric prices nothing (BMD-820).",
  "invalid-interventions/invalid-area-very-low-not-possible":
    "H001 is a Developed land; sealed surface, a Very Low habitat, Enhanced to a Good Ruderal/Ephemeral, which the metric gives as Not Possible. The service saves it Incomplete, with its proposed attributes nulled and null units, where the metric prices nothing (BMD-820).",
  "invalid-interventions/invalid-area-trading-down":
    "H001 is an Other neutral grassland, a Medium habitat, Enhanced to a Modified grassland, a Low one. The service saves it Incomplete, with its proposed attributes nulled and null units, where the metric prices nothing (BMD-820).",
  "invalid-interventions/invalid-area-low-condition-na-not-possible":
    "H001 is a Cereal crops Enhanced to a Moderate Bramble scrub, a condition the metric gives as Not Possible for Bramble scrub, which takes only Condition Assessment N/A. The service drops the proposed condition and saves it Incomplete, with null units, where the metric prices nothing.",
  "invalid-interventions/invalid-area-medium-condition-na-not-possible":
    "H001 is a Bramble scrub Enhanced in its own type to Moderate, a condition the metric gives as Not Possible for Bramble scrub, which takes only Condition Assessment N/A. The service drops the proposed condition and saves it Incomplete, with null units, where the metric prices nothing.",
  "invalid-interventions/invalid-hedgerow-condition-reduced":
    "HG001 to HG003 are Enhanced Native hedgerows, Good to Poor. The service saves each Incomplete, with its proposed attributes nulled and null units, where the metric prices nothing (BMD-820).",
  "invalid-interventions/invalid-hedgerow-bank-or-ditch-dropped":
    "HG001 is a Line of trees - associated with bank or ditch Enhanced to a Native hedgerow with trees, a move the metric's G-6 allowed-moves table does not allow. The service saves it Incomplete, with its proposed attributes nulled and null units, where the metric prices nothing (BMD-820).",
  "invalid-interventions/invalid-hedgerow-low-not-possible":
    "HG001 is a Native hedgerow, a Low hedgerow, Enhanced to an Ecologically valuable line of trees, which the metric gives as Not Possible. The service saves it Incomplete, with its proposed attributes nulled and null units, where the metric prices nothing (BMD-820).",
  "invalid-interventions/invalid-hedgerow-medium-trading-down":
    "HG001 is a Native hedgerow with trees, a Medium hedgerow, Enhanced to a Native hedgerow, a Low one. The service saves it Incomplete, with its proposed attributes nulled and null units, where the metric prices nothing (BMD-820).",
  "invalid-interventions/invalid-hedgerow-medium-type-change":
    "HG001 is a Native hedgerow with trees Enhanced to a Species-rich native hedgerow, a move the metric's G-6 allowed-moves table does not allow. The service saves it Incomplete, with its proposed attributes nulled and null units, where the metric prices nothing (BMD-820).",
  "invalid-interventions/invalid-watercourse-culvert-enhanced":
    "R001 is a Culvert Enhanced in place, which the metric does not offer. The service saves it Incomplete, with its proposed attributes nulled and null units, where the metric prices nothing (BMD-820).",
  "invalid-interventions/invalid-watercourse-medium-condition-reduced":
    "R001 is an Enhanced Ditches, Moderate to Poor. The service saves it Incomplete, with its proposed attributes nulled and null units, where the metric prices nothing (BMD-820).",
});

/**
 * The explanation tables for one template's corpus.
 *
 * @param {boolean} serviceTemplate whether the corpus is the BNG Service template's
 * @returns {{ validationGaps: Record<string, string>, incompleteFeatures: Record<string, string> }}
 */
export function explanationsFor(serviceTemplate) {
  return serviceTemplate
    ? {
        validationGaps: SERVICE_TEMPLATE_VALIDATION_GAPS,
        incompleteFeatures: SERVICE_TEMPLATE_INCOMPLETE_FEATURES,
      }
    : {
        validationGaps: VALIDATION_GAPS,
        incompleteFeatures: INCOMPLETE_FEATURES,
      };
}

/** Outcomes that fail a scenario whatever its figures. */
const FAILED_OUTCOMES = Object.freeze({
  [OUTCOME.rejected]: "The service refused a scenario whose data is valid.",
  [OUTCOME.importFailed]: "The service failed to import the scenario.",
  [OUTCOME.workbookUnreadable]: "The metric workbook could not be read.",
});

/**
 * A feature the metric has no units for and the service prices at zero: what
 * the service does with a feature it saves Incomplete.
 */
export function isIncompleteFeature(discrepancy) {
  return (
    discrepancy.category === CATEGORY.featureUnits &&
    discrepancy.expected === null &&
    discrepancy.actual === 0
  );
}

function isNotImplementedYet(discrepancy) {
  return (
    discrepancy.causes?.length > 0 &&
    discrepancy.causes.every((id) => CAUSES_BY_ID[id]?.notImplemented)
  );
}

/** A module's unit totals, as their figure keys end. */
const TOTAL = Object.freeze({
  baseline: "baseline",
  postIntervention: "post-intervention",
  netChange: "net-change",
});

/** The total each feature stage adds up into. */
const TOTAL_OF_STAGE = Object.freeze({
  baseline: TOTAL.baseline,
  retained: TOTAL.postIntervention,
  enhanced: TOTAL.postIntervention,
  created: TOTAL.postIntervention,
});

/**
 * How closely a derived figure must move by what its features account for.
 * Both are sums of figures already rounded to 15 significant figures, and a
 * feature that matches within the comparison's tolerance still moves its
 * total by up to that tolerance, so the two agree only to about this.
 * Anything a pricing difference could do is far larger.
 */
const RECONCILE_TOLERANCE = Object.freeze({ relative: 1e-9, absolute: 1e-9 });
const PERCENT = 100;

function isNumber(value) {
  return typeof value === "number" && Number.isFinite(value);
}

function agrees(a, b) {
  const scale = Math.max(Math.abs(a), Math.abs(b));
  return (
    Math.abs(a - b) <=
    Math.max(RECONCILE_TOLERANCE.absolute, RECONCILE_TOLERANCE.relative * scale)
  );
}

/** How far the service moved a figure from the metric's; null if either has none. */
function shiftOf(discrepancy) {
  return isNumber(discrepancy.expected) && isNumber(discrepancy.actual)
    ? discrepancy.actual - discrepancy.expected
    : null;
}

/** A figure's key without its category and module: ["baseline"], say. */
function pathOf(discrepancy) {
  return discrepancy.key.split(KEY_SEPARATOR).slice(2);
}

/**
 * Per module whose feature units differ only for causes not implemented yet,
 * how far those differences move its baseline and post-intervention totals.
 * A module with any other feature difference is left out: nothing derived
 * from it can be explained.
 */
function featureShifts(discrepancies) {
  const shifts = new Map();
  const tainted = new Set();
  const features = discrepancies.filter(
    (d) => d.category === CATEGORY.featureUnits,
  );
  for (const d of features) {
    const total = TOTAL_OF_STAGE[pathOf(d)[0]];
    const shift = shiftOf(d);
    if (!isNotImplementedYet(d) || !total || shift === null) {
      tainted.add(d.module);
      continue;
    }
    const module = shifts.get(d.module) ?? {
      [TOTAL.baseline]: 0,
      [TOTAL.postIntervention]: 0,
    };
    module[total] += shift;
    shifts.set(d.module, module);
  }
  for (const module of tainted) {
    shifts.delete(module);
  }
  return shifts;
}

/** What the features move each of a module's totals by. */
function expectedTotalShifts(shift) {
  return {
    ...shift,
    [TOTAL.netChange]: shift[TOTAL.postIntervention] - shift[TOTAL.baseline],
  };
}

/**
 * Whether every total in the module moved by what its features account for:
 * a total that differs by that much, or one that matches where they account
 * for nothing.
 */
function totalsReconcile(expected, totals) {
  return Object.entries(expected).every(([part, shift]) => {
    const total = totals.get(part);
    const observed = total ? shiftOf(total) : 0;
    return observed !== null && agrees(observed, shift);
  });
}

/**
 * The net change percentage the service should show: the metric's, with the
 * totals moved by what the features account for.
 */
function expectedPercentage(metric, expected) {
  const baseline = metric?.[TOTAL.baseline];
  const netChange = metric?.[TOTAL.netChange];
  if (!isNumber(baseline) || !isNumber(netChange)) {
    return null;
  }
  const shiftedBaseline = baseline + expected[TOTAL.baseline];
  return shiftedBaseline === 0
    ? null
    : (PERCENT * (netChange + expected[TOTAL.netChange])) / shiftedBaseline;
}

/**
 * The derived figures (totals, net gain, trading rules) the feature
 * differences explain, as a set of keys. Each must follow from those
 * differences, not merely share their module:
 *
 * - a total must differ by the sum of its stages' feature differences
 *   (baseline; retained, enhanced and created for post-intervention), and the
 *   net change by the post-intervention sum less the baseline's;
 * - the net change percentage must be the metric's recomputed on the totals
 *   so moved, which needs the metric's own totals (`metricTotals`);
 * - the net gain verdict must differ only where that percentage does, for
 *   the service's verdict is reproduced from its percentage;
 * - a trading rules figure or status only in a module whose totals all
 *   reconcile. The feature figures do not say which habitat or band a feature
 *   is in, so the trading figures cannot be summed feature by feature yet.
 */
function derivedExplanations(discrepancies, metricTotals) {
  const explained = new Set();
  const byModule = Map.groupBy(
    discrepancies.filter((d) => d.category !== CATEGORY.featureUnits),
    (d) => d.module,
  );
  for (const [module, shift] of featureShifts(discrepancies)) {
    explainModule(explained, {
      derived: byModule.get(module) ?? [],
      expected: expectedTotalShifts(shift),
      metric: metricTotals?.[module],
    });
  }
  return explained;
}

/** One module's share of derivedExplanations. */
function explainModule(explained, { derived, expected, metric }) {
  const totals = new Map(
    derived
      .filter((d) => d.category === CATEGORY.totals)
      .map((d) => [pathOf(d)[0], d]),
  );
  for (const [part, total] of totals) {
    const observed = shiftOf(total);
    if (
      observed !== null &&
      part in expected &&
      agrees(observed, expected[part])
    ) {
      explained.add(total.key);
    }
  }
  if (!totalsReconcile(expected, totals)) {
    return;
  }
  explainNetGain(explained, derived, expectedPercentage(metric, expected));
  for (const d of derived) {
    if (
      d.category === CATEGORY.tradingFigures ||
      d.category === CATEGORY.tradingStatus
    ) {
      explained.add(d.key);
    }
  }
}

function explainNetGain(explained, derived, percentage) {
  const netGain = derived.filter((d) => d.category === CATEGORY.netGain);
  const figure = netGain.find((d) => pathOf(d)[0] === "percentage");
  if (
    !figure ||
    percentage === null ||
    !isNumber(figure.actual) ||
    !agrees(figure.actual, percentage)
  ) {
    return;
  }
  for (const d of netGain) {
    explained.add(d.key);
  }
}

function unexplainedDiscrepancies(result, incomplete) {
  const discrepancies = (result.discrepancies ?? []).filter(
    (d) => !(incomplete && isIncompleteFeature(d)),
  );
  const derived = derivedExplanations(discrepancies, result.metricTotals);
  return discrepancies.filter((d) =>
    d.category === CATEGORY.featureUnits
      ? !isNotImplementedYet(d)
      : !derived.has(d.key),
  );
}

/**
 * The metric's unit totals per module, which a comparison result does not
 * keep for the totals that match, but the net change percentage is
 * reconciled against: `{ area: { baseline, "post-intervention",
 * "net-change" } }`.
 *
 * @param {object[]} figures the workbook's figures, from figuresFromWorkbook
 */
export function metricTotalsOf(figures) {
  const totals = {};
  for (const f of figures ?? []) {
    if (f.category === CATEGORY.totals) {
      const [, module, part] = f.key.split(KEY_SEPARATOR);
      totals[module] = { ...totals[module], [part]: f.value };
    }
  }
  return totals;
}

function addResult(found, result, { gap, incomplete }) {
  if (FAILED_OUTCOMES[result.outcome]) {
    found.scenarios.push({
      id: result.id,
      problem: FAILED_OUTCOMES[result.outcome],
    });
    return;
  }
  const acceptedInvalid = result.outcome === OUTCOME.acceptedInvalid;
  if (acceptedInvalid && gap) {
    return;
  }
  if (acceptedInvalid && !incomplete) {
    found.scenarios.push({
      id: result.id,
      problem:
        "The service accepted a scenario built on invalid data, and no validation gap explains it.",
    });
    return;
  }
  if (!acceptedInvalid && (gap || incomplete)) {
    found.stale.push(result.id);
  }
  for (const d of unexplainedDiscrepancies(result, incomplete)) {
    found.discrepancies.push({ id: result.id, ...d });
  }
}

/**
 * @param {object[]} results compareScenario results
 * @param {Record<string, string>} [validationGaps]
 * @param {Record<string, string>} [incompleteFeatures]
 * @returns {{
 *   scenarios: Array<{ id: string, problem: string }>,
 *   discrepancies: Array<{ id: string } & object>,
 *   stale: string[]
 * }} `scenarios` fail outright; `discrepancies` are the figures nothing
 *   explains; `stale` names validation gaps and incomplete-feature entries
 *   the run did not need
 */
export function findUnexplained(
  results,
  validationGaps = VALIDATION_GAPS,
  incompleteFeatures = INCOMPLETE_FEATURES,
) {
  const found = { scenarios: [], discrepancies: [], stale: [] };
  for (const result of results) {
    addResult(found, result, {
      gap: validationGaps[result.id],
      incomplete: incompleteFeatures[result.id],
    });
  }
  return found;
}

/**
 * The results, with each scenario the service accepted though its data is
 * invalid given the reason this harness knows for it, so the reports show it
 * as explained rather than failed: features saved Incomplete by design, or a
 * check the service does not make yet. A scenario with anything unexplained
 * is given none, so it keeps the reports' red cross.
 *
 * @param {object[]} results compareScenario results
 * @param {ReturnType<typeof findUnexplained>} unexplained
 * @param {Record<string, string>} [validationGaps]
 * @param {Record<string, string>} [incompleteFeatures]
 * @returns {object[]}
 */
export function withAcceptedInvalidReasons(
  results,
  unexplained,
  validationGaps = VALIDATION_GAPS,
  incompleteFeatures = INCOMPLETE_FEATURES,
) {
  const failing = new Set(
    [...unexplained.scenarios, ...unexplained.discrepancies].map((u) => u.id),
  );
  return results.map((result) => {
    if (result.outcome !== OUTCOME.acceptedInvalid || failing.has(result.id)) {
      return result;
    }
    const reason = acceptedInvalidReason(
      result.id,
      validationGaps,
      incompleteFeatures,
    );
    return reason ? { ...result, acceptedInvalidReason: reason } : result;
  });
}

// A validation gap first, as findUnexplained reads them.
function acceptedInvalidReason(id, validationGaps, incompleteFeatures) {
  if (validationGaps[id]) {
    return {
      kind: ACCEPTED_INVALID_REASON.validationGap,
      explanation: validationGaps[id],
    };
  }
  if (incompleteFeatures[id]) {
    return {
      kind: ACCEPTED_INVALID_REASON.savedIncomplete,
      explanation: incompleteFeatures[id],
    };
  }
  return null;
}

export function hasUnexplained({ scenarios, discrepancies }) {
  return scenarios.length > 0 || discrepancies.length > 0;
}

/** How many of a scenario's unexplained figures the verdict names. */
const FIGURES_NAMED = 3;
/** How many failing scenarios the verdict lists; the table has the rest. */
const SCENARIOS_LISTED = 10;

const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
/** "1 scenario was", "2 scenarios were": a count with its verb. */
const scenariosWithVerb = (n, singular, pluralVerb) =>
  `${plural(n, "scenario")} ${n === 1 ? singular : pluralVerb}`;

/** A scenario's unexplained figures, the first few by name. */
function figuresText(labels) {
  const named = labels.slice(0, FIGURES_NAMED).join(", ");
  const more = labels.length - FIGURES_NAMED;
  return more > 0 ? `${named} and ${more} more` : named;
}

function failureReasons({ scenarios, discrepancies }) {
  const byScenario = Map.groupBy(discrepancies, (d) => d.id);
  const reasons = [
    ...scenarios.map((s) => `${s.id}: ${s.problem}`),
    ...[...byScenario].map(
      ([id, found]) =>
        `${id}: ${plural(found.length, "value")} with no known explanation (${figuresText(found.map((d) => d.label))})`,
    ),
  ];
  const more = reasons.length - SCENARIOS_LISTED;
  return more > 0
    ? [
        ...reasons.slice(0, SCENARIOS_LISTED),
        `and ${plural(more, "more scenario")}: see the table below.`,
      ]
    : reasons;
}

function passReasons(results, stale) {
  const count = (outcome) => results.filter((r) => r.outcome === outcome);
  const matched = count(OUTCOME.matched).length;
  const explained = count(OUTCOME.discrepancies).map((r) => r.id);
  const refused = count(OUTCOME.rejectedAsExpected).length;
  const accepted = count(OUTCOME.acceptedInvalid).length;
  const eachFor = accepted === 1 ? "for" : "each for";
  return [
    `${matched} of ${plural(results.length, "scenario")} match the metric in every value.`,
    explained.length > 0
      ? `${scenariosWithVerb(explained.length, "differs", "differ")} only for known reasons: ${explained.join(", ")}.`
      : null,
    refused > 0
      ? `${scenariosWithVerb(refused, "built on invalid data was", "built on invalid data were")} refused by the service, as expected.`
      : null,
    accepted > 0
      ? `${scenariosWithVerb(accepted, "built on invalid data was", "built on invalid data were")} accepted by the service, ${eachFor} a known reason.`
      : null,
    ...stale.map(
      (id) =>
        `${id} is now refused by the service, so the exception that lets it be accepted can be removed.`,
    ),
  ].filter(Boolean);
}

/**
 * Whether the run passes --fail-on-unexplained, and why, for the box at the
 * top of the HTML report.
 *
 * @param {object[]} results compareScenario results
 * @param {ReturnType<typeof findUnexplained>} unexplained findUnexplained's
 *   answer for the same results
 * @returns {{ passed: boolean, summary: string, reasons: string[] }}
 */
export function comparisonVerdict(results, unexplained) {
  if (hasUnexplained(unexplained)) {
    const count =
      unexplained.scenarios.length + unexplained.discrepancies.length;
    return {
      passed: false,
      summary: `${plural(count, "difference")} from the metric ${count === 1 ? "has" : "have"} no known explanation.`,
      reasons: failureReasons(unexplained),
    };
  }
  return {
    passed: true,
    summary: "Every difference from the metric has a known explanation.",
    reasons: passReasons(results, unexplained.stale),
  };
}

const cell = (value) =>
  String(value ?? "—")
    .replaceAll("|", String.raw`\|`)
    .replaceAll("\n", " ");

/**
 * The unexplained differences as Markdown, for the job summary and the
 * console. Empty when there are none.
 */
export function renderUnexplained({ scenarios, discrepancies, stale }) {
  const lines = [];
  if (scenarios.length > 0 || discrepancies.length > 0) {
    lines.push(
      "## ❌ Unexplained differences",
      "",
      "Nothing known explains these, so `npm run compare:metric -- --fail-on-unexplained` fails on them. Fix the service, or, if the difference is expected, say why in `scripts/metric-comparison/unexplained.mjs`.",
      "",
    );
  }
  if (scenarios.length > 0) {
    lines.push(
      "| Scenario | Problem |",
      "| --- | --- |",
      ...scenarios.map((s) => `| ${cell(s.id)} | ${cell(s.problem)} |`),
      "",
    );
  }
  if (discrepancies.length > 0) {
    lines.push(
      "| Scenario | Figure | Metric | Service | Unit |",
      "| --- | --- | --- | --- | --- |",
      ...discrepancies.map(
        (d) =>
          `| ${cell(d.id)} | ${cell(d.label)} | ${cell(d.expected)} | ${cell(d.actual)} | ${cell(d.unit)} |`,
      ),
      "",
    );
  }
  if (stale.length > 0) {
    lines.push(
      "## Stale validation gaps",
      "",
      "The service now refuses these scenarios, so their entries in `VALIDATION_GAPS` or `INCOMPLETE_FEATURES` can go:",
      "",
      ...stale.map((id) => `- ${id}`),
      "",
    );
  }
  return lines.join("\n");
}
