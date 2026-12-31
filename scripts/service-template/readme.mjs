/**
 * Write example-files/service-template/README.md from the recipes, so the
 * list of fixtures, what each covers and how it is built can never drift
 * from what the generator does.
 */

import { STAGE_BASELINE } from "#bng-lib";
import {
  FAMILIES,
  GAPS,
  KIND_COMMITTED,
  KIND_COPIED,
  KIND_DERIVED,
  KIND_WORKBOOK,
  KIND_WRITTEN,
  RECIPES,
} from "./recipes.mjs";

const COMMAND = "npm run generate:service-template";

// Each option a generated recipe may set, and how its README row names it;
// an option the recipe leaves out is not named.
const OPTION_PARTS = [
  ["numParcels", (count) => `${count} parcels`],
  ["numHedgerows", (count) => `${count} hedgerows`],
  ["numRivers", (count) => `${count} watercourses`],
  ["stage", (stage) => (stage === STAGE_BASELINE ? "baseline stage" : null)],
  [
    "templateFeatures",
    (on) => (on === false ? "no template-only features" : null),
  ],
];

function generatedFrom({ options }) {
  const parts = [`seed ${options.seed}`];
  for (const [option, part] of OPTION_PARTS) {
    const text = options[option] === undefined ? null : part(options[option]);
    if (text) {
      parts.push(text);
    }
  }
  for (const layer of options.irreplaceableLayers ?? []) {
    parts.push(`irreplaceable \`${layer}\``);
  }
  for (const [kind, count] of Object.entries(
    options.worseHabitatCounts ?? {},
  )) {
    parts.push(`${count} \`${kind}\``);
  }
  for (const flaw of options.flaws ?? []) {
    parts.push(`flaw \`${flaw}\``);
  }
  return parts.join(", ");
}

const asCode = (text) => `\`${text}\``;

function knownIssues({ lineage, templateValues }) {
  const tables = Object.entries(templateValues).map(
    ([table, fields]) => `${table} (${fields.join(", ")})`,
  );
  const parts = [`Values the template does not offer in ${tables.join("; ")}`];
  if (lineage.length > 0) {
    parts.unshift(`Lineage: ${lineage.map(asCode).join(", ")}`);
  }
  return parts.join(". ");
}

function coversCell(recipe) {
  return recipe.knownIssues
    ? `${recipe.covers}. ${knownIssues(recipe.knownIssues)}`
    : recipe.covers;
}

function builtFrom(recipe) {
  if (recipe.kind === KIND_COMMITTED) {
    return "kept as committed: converted from a legacy pair by bng-metric-template's converter";
  }
  if (recipe.kind === KIND_WRITTEN) {
    return "a text file, written as it is";
  }
  if (recipe.kind === KIND_COPIED) {
    return `copy of \`${recipe.source}\``;
  }
  if (recipe.kind === KIND_WORKBOOK) {
    return `\`${recipe.workbook}\`, drawn by bng-library's \`generateFromWorkbookBuffer\`, default centre, seed ${recipe.seed}`;
  }
  if (recipe.kind === KIND_DERIVED) {
    return recipe.edits.length > 0
      ? `\`${recipe.from}\`, edited by SQL`
      : `copy of \`${recipe.from}\``;
  }
  return generatedFrom(recipe);
}

const fileName = (recipePath) => recipePath.slice(recipePath.indexOf("/") + 1);

function familySection({ dir, covers }) {
  const rows = RECIPES.filter((r) => r.path.startsWith(`${dir}/`)).map(
    (r) =>
      `| \`${fileName(r.path)}\` | ${coversCell(r)} | ${r.expected} | ${builtFrom(r)} |`,
  );
  return [
    `## ${dir}/`,
    "",
    `${covers}.`,
    "",
    "| File | Covers | Expected | Built from |",
    "| ---- | ------ | -------- | ---------- |",
    ...rows,
    "",
  ].join("\n");
}

/**
 * What `check:lineage --dir` reports on the corpus beyond the lineage flaw
 * files: the files whose recipes list a lineage issue, taken from the
 * recipes so the note follows them.
 */
function lineageCheckNote() {
  const flagged = RECIPES.filter((r) => r.knownIssues?.lineage.length > 0).map(
    (r) =>
      `${asCode(r.path)}, which reports ${r.knownIssues.lineage.map(asCode).join(", ")} (see its row)`,
  );
  const exceptions = [
    `${asCode("malformed/not-a-geopackage.gpkg")}, which it reports as unreadable, as it should`,
    ...flagged,
  ];
  return [
    `\`npm run check:lineage -- --dir example-files/service-template\` passes every file but ${exceptions.join("; ")}. It skips the legacy file.`,
    "Each `lineage-problems/` file reports exactly the flaw its name gives.",
  ].join(" ");
}

/** The README's Markdown. */
export function renderReadme() {
  return [
    "# BNG Service template corpus",
    "",
    "<!-- Written by `npm run generate:service-template` from scripts/service-template/recipes.mjs. Edit the recipes, not this file. -->",
    "",
    "Fixtures in the **BNG Service template** format (BMD-1081): one GeoPackage",
    "holding both stages, with the lineage that links each post-intervention",
    "feature to its baseline parent, and the template version record. They",
    "are the service's example files: it takes no other template.",
    "",
    "A file named `…-baseline.gpkg` is a **baseline-stage** file: its",
    "post-intervention tables are present and empty. Every other file holds both",
    "stages. **Expected** is the outcome the service should give the file; an",
    "error code is the one the service gives.",
    "",
    "No generated file marks a habitat irreplaceable unless its **Built from**",
    "names the layer (bng-library's `irreplaceableLayers`): the service refuses an",
    "irreplaceable habitat, so a file meant to trip one check, or none, holds none.",
    "",
    "Every file regenerates to the same bytes:",
    "",
    "```sh",
    `${COMMAND}                                   # every family`,
    `${COMMAND} -- --only lineage-problems        # one family`,
    `${COMMAND} -- --only valid/default-site.gpkg # one file`,
    "```",
    "",
    "A test (`tests/scripts/service-template/corpus.test.mjs`) rebuilds the",
    "whole corpus and compares it with these files byte for byte, but for the",
    "SQLite version each GeoPackage's header records. A bng-library repin that",
    "changes a fixture, or a SQLite (better-sqlite3) upgrade that changes how",
    "files are laid out, fails it until the corpus is regenerated and committed.",
    "",
    "**Expected** is the outcome BMD-1081 asks for. Where the service does not",
    "give it yet, the cell says what it does today, so a tester can tell a gap",
    "in the service from a failure.",
    "",
    lineageCheckNote(),
    "",
    "The `bng-500/` files are kept as committed: the legacy files they were",
    "converted from are gone, so the generator leaves them as they are.",
    "",
    "## permutations/",
    "",
    "The scenario corpus, one file per scenario with its baseline-stage file and",
    "its metric workbook, built by `npm run generate:scenarios` rather than from",
    "these recipes. See `permutations/index.md` and `docs/generate-scenarios.md`.",
    "",
    ...FAMILIES.map(familySection),
    "## Gaps",
    "",
    ...GAPS.map((gap) => `- ${gap}`),
    "",
  ].join("\n");
}
