#!/usr/bin/env node

/**
 * Rebuild the metric workbooks the generate:gpkg tests read from:
 *
 *   created-walls-no-spare-ground.xlsx
 *     2 ha of grassland lost and 2 ha created, so the created ground uses all
 *     the lost ground, as a correct metric's does, plus a 0.25 ha
 *     Facade-bound and a 0.25 ha Ground based green wall created. The walls
 *     take no ground, so both must still reach the file (BMD-1268).
 *
 *   creates-more-than-lost.xlsx
 *     The same site creating 2.5 ha of grassland on 2 ha of lost ground. The
 *     generator cannot draw it, so generate:gpkg must write no file, name
 *     the row and exit 1.
 *
 * Each is Defra's published Statutory Biodiversity Metric with its input
 * cells filled, recalculated with LibreOffice and saved with its values in:
 * the generator reads the area lost, a formula, from its saved value. With
 * no LibreOffice on the host, run it in the scenario image, which has both
 * LibreOffice and the template:
 *
 *   docker compose -f compose.gen-scenarios.yml run --rm --build \
 *     -v "$PWD/tests/fixtures/workbooks:/app/tests/fixtures/workbooks" \
 *     --entrypoint node gen-scenarios tests/fixtures/workbooks/build.mjs
 *
 * Otherwise the published template is downloaded to the harness's .cache/
 * if it is not there already. A template can be named instead:
 * build.mjs [template]
 */

import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import {
  isLibreOfficeAvailable,
  saveRecalculatedWorkbooks,
  writeMetricWorkbook,
} from "#workbook-writer";
import { ensurePublishedTemplate } from "../../../scripts/scenarios/template.mjs";

const HERE = import.meta.dirname;

const LOW = "Area/compensation not in local strategy/ no local strategy";
const RETAINED_HA = 1;
const LOST_HA = 2;
const WALL_HA = 0.25;
const OVER_CREATED_HA = 2.5;

function baseline() {
  return [
    {
      reference: "H001",
      broadHabitat: "Grassland",
      habitatType: "Modified grassland",
      irreplaceable: "No",
      size: RETAINED_HA,
      condition: "Moderate",
      strategicSignificance: LOW,
      retained: RETAINED_HA,
    },
    {
      reference: "H002",
      broadHabitat: "Grassland",
      habitatType: "Modified grassland",
      irreplaceable: "No",
      size: LOST_HA,
      condition: "Poor",
      strategicSignificance: LOW,
    },
  ];
}

function created(reference, broadHabitat, habitatType, size) {
  return {
    reference,
    broadHabitat,
    habitatType,
    size,
    condition: "Moderate",
    strategicSignificance: LOW,
    advanceYears: 0,
    delayYears: 0,
  };
}

function rows(grasslandHa) {
  return {
    habitatBaseline: baseline(),
    habitatCreation: [
      created("C001", "Grassland", "Other neutral grassland", grasslandHa),
      created("C002", "Urban", "Facade-bound green wall", WALL_HA),
      created("C003", "Urban", "Ground based green wall", WALL_HA),
    ],
    habitatEnhancement: [],
    hedgerowBaseline: [],
    hedgerowCreation: [],
    hedgerowEnhancement: [],
    watercourseBaseline: [],
    watercourseCreation: [],
    watercourseEnhancement: [],
  };
}

if (!isLibreOfficeAvailable()) {
  console.error(
    "LibreOffice is needed to recalculate the workbooks; see the comment at the top of this file to run it in Docker.",
  );
  process.exit(1);
}

const templateBuffer = readFileSync(
  process.argv[2] ?? (await ensurePublishedTemplate()),
);
const WORKBOOKS = {
  "created-walls-no-spare-ground.xlsx": rows(LOST_HA),
  "creates-more-than-lost.xlsx": rows(OVER_CREATED_HA),
};
const files = Object.entries(WORKBOOKS).map(([name, workbookRows]) => {
  const file = path.join(HERE, name);
  writeFileSync(file, writeMetricWorkbook({ templateBuffer, rows: workbookRows }));
  return file;
});
const workDir = mkdtempSync(path.join(tmpdir(), "bng-fixture-recalc-"));
try {
  await saveRecalculatedWorkbooks(files, { workDir, processes: 1 });
} finally {
  rmSync(workDir, { recursive: true, force: true });
}
for (const file of files) {
  console.log(`wrote ${path.relative(process.cwd(), file)}`);
}
