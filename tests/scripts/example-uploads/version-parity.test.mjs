// BMD-1255: the service reads a template version 1.0 file and a 1.1 file of
// the same site alike. valid/default-site.gpkg is the default site in 1.1,
// whose post-intervention rows read their baseline values from their parent,
// and valid/default-site-version-1-0.gpkg is the same site in 1.0, whose rows
// repeat them. This uploads both through the backend's code and checks they
// leave the same project: every value, unit and flag.
//
// These differ, and are left out of the comparison:
// - when each was imported, and the template version each records;
// - the ids: each generated file has its own feature_uuids, so each id, a
//   lost habitat's recreatedAs list included, is compared as the Habitat Ref
//   of the feature it names;
// - the row's own columns, which the project echoes in `properties`: a 1.0
//   row with no parent holds the placeholders the generator writes there
//   ("To be created", "N/A"), and a 1.1 row holds no baseline column;
// - a Newly Planted tree's baseline size, type and setting, "N/A" in 1.0 and
//   blank in 1.1, as it has no baseline tree. Nothing reads them: it is
//   priced as planting.
//
// Like the upload test, it needs an installed backend beside the harness (or
// BNG_BACKEND_DIR), and skips without one, unless REQUIRE_BACKEND is "true".

import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  backendDir,
  isBackendInstalled,
} from "../../../scripts/metric-comparison/backend.mjs";
import {
  ACCEPTED,
  EXAMPLE_FILES_DIR,
} from "../../../scripts/example-uploads/expectations.mjs";
import { uploadExampleFile } from "../../../scripts/example-uploads/upload-example-file.mjs";

const VERSION_1_1 = "service-template/valid/default-site.gpkg";
const VERSION_1_0 = "service-template/valid/default-site-version-1-0.gpkg";
const STAGES = ["baseline", "postIntervention"];
const LEFT_OUT = new Set(["properties", "importedAt", "template"]);
const NOT_APPLICABLE = "N/A";
// What an id is compared as when its feature has no ref: the red line.
const NO_REF = "(a feature with no ref)";
const UPLOAD_TIMEOUT = 60_000;
const REQUIRE_BACKEND = process.env.REQUIRE_BACKEND === "true";

const installed = isBackendInstalled();

if (REQUIRE_BACKEND && !installed) {
  it("has an installed backend to upload through", () => {
    expect.fail(
      `REQUIRE_BACKEND is set, but there is no installed backend at ${backendDir()}`,
    );
  });
}

/** The project a file leaves, failing where the file is refused. */
async function project(file) {
  const result = await uploadExampleFile(
    file,
    path.join(EXAMPLE_FILES_DIR, file),
  );
  expect(result.outcome, JSON.stringify(result.codes ?? result.message)).toBe(
    ACCEPTED,
  );
  return result.project;
}

/** featureId → the ref of the feature, for every feature in the project. */
function refsById(uploaded) {
  const refs = new Map();
  const visit = (value) => {
    if (Array.isArray(value)) {
      value.forEach(visit);
    } else if (value !== null && typeof value === "object") {
      if (typeof value.featureId === "string") {
        refs.set(value.featureId, `${value.ref ?? NO_REF}`);
      }
      Object.values(value).forEach(visit);
    }
  };
  STAGES.forEach((stage) => visit(uploaded[stage]));
  return refs;
}

/** A Newly Planted tree's baseline, with each "N/A" read as blank. */
const plantedBaseline = (baseline) =>
  Object.fromEntries(
    Object.entries(baseline ?? {}).map(([key, value]) => [
      key,
      value === NOT_APPLICABLE ? null : value,
    ]),
  );

/** The project as the comparison reads it: see the notes at the top. */
function comparable(uploaded) {
  const refs = refsById(uploaded);
  const visit = (value) => {
    if (Array.isArray(value)) {
      return value.map(visit);
    }
    if (typeof value === "string") {
      return refs.get(value) ?? value;
    }
    if (value === null || typeof value !== "object") {
      return value;
    }
    const kept = Object.entries(value).filter(([key]) => !LEFT_OUT.has(key));
    const planted = value.parentFeatureId == null && "baseline" in value;
    return Object.fromEntries(
      kept.map(([key, inner]) => [
        key,
        planted && key === "baseline"
          ? plantedBaseline(visit(inner))
          : visit(inner),
      ]),
    );
  };
  return Object.fromEntries(
    STAGES.map((stage) => [stage, visit(uploaded[stage])]),
  );
}

describe.skipIf(!installed)(
  "the default site in template versions 1.0 and 1.1",
  () => {
    it(
      "leaves the same project, every value and unit the same",
      async () => {
        const [current, earlier] = await Promise.all([
          project(VERSION_1_1),
          project(VERSION_1_0),
        ]);
        expect(comparable(earlier)).toEqual(comparable(current));
      },
      UPLOAD_TIMEOUT,
    );
  },
);
