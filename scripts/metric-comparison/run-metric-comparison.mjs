/**
 * Run the metric comparison (BMD-1036): import every scenario in a folder
 * through the service's own upload pipeline and compare what it computes with
 * the Statutory Biodiversity Metric's answers for the same site.
 *
 * A scenario is a BNG Service template GeoPackage, holding both stages, and
 * its baseline-stage file, beside the metric workbook describing the same
 * site; the metric's answers are read from the workbook. The committed
 * scenarios are this repo's example-files/service-template/permutations; the
 * comparison itself lives in bng-library (`bng-library/metric-compare`);
 * the import is the backend's (import-geopackage-pair.mjs). So a change to
 * either side — the engine in the library, or the backend's extraction and
 * enrichment around it — is measured against the metric by the same run.
 */

import path from "node:path";
import {
  compareScenario,
  figuresFromProject,
  figuresFromWorkbook,
  findScenarios,
  readWorkbookAnswers,
  SCENARIO_FORMAT,
} from "#metric-compare";
import { HARNESS_ROOT, mapInSequence } from "../_lib.mjs";
import { importGeoPackagePair } from "./import-geopackage-pair.mjs";
import { metricTotalsOf } from "./unexplained.mjs";
import { assertCalculatedHabitatUnits } from "./calculated-units.mjs";

/**
 * The committed scenarios, each one GeoPackage holding both stages and its
 * baseline-stage file, beside its workbook.
 */
export const DEFAULT_CORPUS_DIR = path.join(
  HARNESS_ROOT,
  "example-files",
  "service-template",
  "permutations",
);

/**
 * The scenarios the service would refuse at its format gate, which reads only
 * the BNG Service template. Comparing them would report the refusal, not the
 * figures.
 *
 * @param {import('bng-library/metric-compare').CorpusScenario[]} scenarios
 */
export function scenariosNotInServiceTemplate(scenarios) {
  return scenarios.filter(
    (scenario) => scenario.format !== SCENARIO_FORMAT.bngService,
  );
}

/**
 * A scenario is named by its id ("net-gain/met"), its name ("met") or its
 * purpose — the folder it is in ("net-gain"). It is selected when `only`
 * names it, or `only` is empty, and `exclude` does not: so a run can take
 * every scenario but a few, and a scenario added later is compared without
 * anyone adding it to a list.
 *
 * @param {{ id: string, name: string, purpose: string }} scenario
 * @param {string[]} only
 * @param {string[]} exclude
 */
function isSelected(scenario, only, exclude) {
  const keys = [scenario.id, scenario.name, scenario.purpose];
  return (
    (only.length === 0 || keys.some((key) => only.includes(key))) &&
    !keys.some((key) => exclude.includes(key))
  );
}

/**
 * The service's side of one scenario: its figures, or its refusal. A scenario
 * whose import throws is reported rather than stopping the run: a crash in
 * the service is a finding in its own right, and the other scenarios still
 * need their report.
 *
 * @returns {Promise<{ service?: object, serviceError?: string }>}
 */
async function importScenario(scenario, importPair) {
  try {
    const imported = await importPair(scenario.files);
    assertCalculatedHabitatUnits(imported);
    return {
      service: imported.accepted
        ? { accepted: true, figures: figuresFromProject(imported.project) }
        : imported,
    };
  } catch (error) {
    return { serviceError: error?.message || String(error) };
  }
}

/**
 * @param {import('bng-library/metric-compare').CorpusScenario} scenario
 * @param {{ results?: object, error?: string }} answers the metric workbook's
 *   answers, from readWorkbookAnswers
 * @param {typeof importGeoPackagePair} [importPair] the service's import; the
 *   backend's upload pipeline unless a test stands in for it
 */
export async function compareCorpusScenario(
  scenario,
  answers,
  importPair = importGeoPackagePair,
) {
  if (answers.error) {
    return compareScenario({ scenario, workbookError: answers.error });
  }
  const { service, serviceError } = await importScenario(scenario, importPair);
  const expected = figuresFromWorkbook(answers.results);
  return {
    ...compareScenario({ scenario, expected, service, serviceError }),
    metricTotals: metricTotalsOf(expected),
  };
}

/** Every scenario must be in the BNG Service template, the one it reads. */
function assertServiceTemplate(scenarios) {
  const others = scenariosNotInServiceTemplate(scenarios);
  if (others.length === 0) {
    return;
  }
  throw new Error(
    `${others.length} scenario(s) are not in the BNG Service template (${others.map((s) => s.id).join(", ")}): the service reads no other template`,
  );
}

/**
 * @param {object} [options]
 * @param {string} [options.corpusDir] a folder of scenarios; by default the
 *   committed ones
 * @param {string[]} [options.only] scenario ids, names or purposes to run
 * @param {string[]} [options.exclude] scenario ids, names or purposes to
 *   leave out, from those `only` selects
 * @param {(result: object) => void} [options.onResult]
 * @param {typeof importGeoPackagePair} [options.importPair] the service's
 *   import; the backend's upload pipeline unless a test stands in for it
 * @returns {Promise<{ corpusDir: string, unmatched: string[], results: object[] }>}
 *   `unmatched` lists workbooks found without both GeoPackages beside them
 */
export async function runMetricComparison(options = {}) {
  const {
    corpusDir = DEFAULT_CORPUS_DIR,
    only = [],
    exclude = [],
    onResult,
    importPair = importGeoPackagePair,
  } = options;
  const { scenarios, unmatched } = findScenarios(corpusDir);
  const selected = scenarios.filter((s) => isSelected(s, only, exclude));
  assertServiceTemplate(selected);
  const answers = await readWorkbookAnswers(
    selected.map((s) => s.files.workbook),
  );
  // One scenario at a time: every import runs the backend's pipeline in this
  // process, on one shared GEOS runtime, and results are reported in order.
  const results = await mapInSequence(selected, async (scenario, i) => {
    const result = await compareCorpusScenario(
      scenario,
      answers[i],
      importPair,
    );
    onResult?.(result);
    return result;
  });
  return { corpusDir, unmatched, results };
}
