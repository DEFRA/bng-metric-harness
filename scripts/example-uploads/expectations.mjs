/**
 * What the service should do with each example GeoPackage in example-files/:
 * accept it, or refuse it.
 *
 * The answer comes from the folder a file is in. A file in `valid/` should be
 * accepted, and a file in a folder of problems (`spatial-problems/`,
 * `invalid-schema/` and the rest) should be refused. The BNG Service
 * template's corpus is in `service-template/`; beside it, `legacy-template/`
 * holds the legacy (Natural England) template files the service must refuse,
 * the only legacy files kept. A folder this module does not name stops the
 * test, so a new folder cannot be left out of it unnoticed.
 *
 * There are no exceptions. A file the service accepts, however unusual, such
 * as a baseline with no hedgerows, belongs in `valid/` (or `incomplete/`). A
 * flaw the service does not refuse yet has no file until it does: the BNG
 * Service template's README lists it under Gaps instead.
 *
 * Paths are relative to example-files/, with forward slashes.
 */

import { readdirSync } from "node:fs";
import path from "node:path";
import { HARNESS_ROOT } from "../_lib.mjs";

export const EXAMPLE_FILES_DIR = path.join(HARNESS_ROOT, "example-files");

export const ACCEPTED = "accepted";
export const REFUSED = "refused";

/** The route's project document keys, one per upload endpoint. */
export const BASELINE = "baseline";
export const POST_INTERVENTION = "postIntervention";

/** Where the BNG Service template's corpus lives, under example-files/. */
const SERVICE_TEMPLATE_PREFIX = "service-template/";

/** The legacy template files, every one of which the service must refuse. */
export const LEGACY_TEMPLATE_DIR = "legacy-template";

/** Folders whose files should all be accepted. */
const ACCEPTED_FOLDERS = new Set([
  "valid",
  // BNG Service template files the service accepts and saves Incomplete.
  "incomplete",
]);

/** Folders whose files should all be refused. */
const REFUSED_FOLDERS = new Set([
  LEGACY_TEMPLATE_DIR,
  "attribute-problems",
  "empty-layer",
  "filename-problems",
  "invalid-schema",
  "lineage-problems",
  "malformed",
  "spatial-problems",
  "version-problems",
]);

/** Folders the test leaves out, and why. */
export const FOLDERS_NOT_UPLOADED = new Map([
  [
    "bng-500",
    "real survey data, refused or accepted as the site happens to be: not built to be accepted or refused",
  ],
  [
    "permutations",
    "the scenario corpus, which npm run compare:metric uploads and compares with the metric",
  ],
]);

/** Whether a path under example-files/ is a legacy template file. */
export function isLegacyFile(file) {
  return file.startsWith(`${LEGACY_TEMPLATE_DIR}/`);
}

/** The folder a file is in, within the BNG Service template's corpus. */
export function folderOf(file) {
  const inCorpus = file.startsWith(SERVICE_TEMPLATE_PREFIX)
    ? file.slice(SERVICE_TEMPLATE_PREFIX.length)
    : file;
  return inCorpus.split("/")[0];
}

/**
 * Every .gpkg under example-files/, relative to it, sorted.
 *
 * @param {string} [root] example-files/, or a stand-in for a test
 */
export function exampleFiles(root = EXAMPLE_FILES_DIR) {
  return readdirSync(root, { recursive: true })
    .map((file) => file.split(path.sep).join("/"))
    .filter((file) => file.endsWith(".gpkg"))
    .sort((a, b) => a.localeCompare(b));
}

/** The folders that no list here names. */
export function unclassifiedFolders(files) {
  const folders = new Set(files.map(folderOf));
  return [...folders].filter(
    (folder) =>
      !ACCEPTED_FOLDERS.has(folder) &&
      !REFUSED_FOLDERS.has(folder) &&
      !FOLDERS_NOT_UPLOADED.has(folder),
  );
}

/** Whether the test uploads a file at all. */
export function isUploaded(file) {
  return !FOLDERS_NOT_UPLOADED.has(folderOf(file));
}

/** The one error a legacy template file must be refused with. */
export const LEGACY_TEMPLATE_NOT_ACCEPTED = "LEGACY_TEMPLATE_NOT_ACCEPTED";

/**
 * What the service should do with a file: what its folder says, with no
 * exceptions. A file the service accepts belongs in valid/ or incomplete/,
 * and a flaw the service does not refuse yet has no file until it does.
 *
 * A legacy template file must be refused at its own stage's upload, with the
 * legacy template error and no other, so a refusal for another reason, such
 * as a broken schema, does not pass for it.
 *
 * @returns {{ expected: string, refusedAt?: string, codes?: string[] }}
 */
export function expectationFor(file) {
  if (isLegacyFile(file)) {
    return {
      expected: REFUSED,
      refusedAt: uploadsFor(file)[0],
      codes: [LEGACY_TEMPLATE_NOT_ACCEPTED],
    };
  }
  const folder = folderOf(file);
  if (ACCEPTED_FOLDERS.has(folder)) {
    return { expected: ACCEPTED };
  }
  if (REFUSED_FOLDERS.has(folder)) {
    return { expected: REFUSED };
  }
  throw new Error(
    `${file} is in ${folder}/, which scripts/example-uploads/expectations.mjs does not say the service should accept or refuse`,
  );
}

const LEGACY_POST_INTERVENTION = /^Post-intervention\b/;
const SERVICE_BASELINE_STAGE_SUFFIX = "-baseline.gpkg";

/**
 * The uploads a user makes with a file, in order, by the route's project
 * document key.
 *
 * - A BNG Service template file holds both stages, so it is uploaded as the
 *   baseline and then as the post-intervention file. A baseline-stage file
 *   (`-baseline.gpkg`), whose post-intervention tables are empty, goes to the
 *   baseline upload only.
 * - A legacy file holds one stage, named by its filename, and goes to that
 *   stage's upload, where the service refuses it.
 */
export function uploadsFor(file) {
  const name = path.posix.basename(file);
  if (isLegacyFile(file)) {
    return LEGACY_POST_INTERVENTION.test(name)
      ? [POST_INTERVENTION]
      : [BASELINE];
  }
  return name.endsWith(SERVICE_BASELINE_STAGE_SUFFIX)
    ? [BASELINE]
    : [BASELINE, POST_INTERVENTION];
}
