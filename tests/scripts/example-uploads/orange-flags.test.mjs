// The upload test says only that a file is accepted. The orange flag files
// are there for the flags they raise, or for raising none, so this uploads
// each through the backend's code and checks the flags saved on every
// feature: a change to the flag rules that made `valid/no-flags.gpkg` raise
// one would otherwise leave a file whose name is wrong.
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
  SERVICE_TEMPLATE,
} from "../../../scripts/example-uploads/expectations.mjs";
import { uploadExampleFile } from "../../../scripts/example-uploads/upload-example-file.mjs";

const NO_FLAGS = [
  "service-template/valid/no-flags.gpkg",
  "service-template/valid/no-flags-baseline.gpkg",
];
const FOOTPRINT = "service-template/valid/watercourse-footprint-baseline.gpkg";
// The project document's layers, each a list of features.
const LAYERS = [
  "habitats",
  "hedgerows",
  "watercourses",
  "trees",
  "verticalHabitats",
];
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

/** The project an accepted file leaves, failing where it is not accepted. */
async function upload(file) {
  const result = await uploadExampleFile(
    file,
    path.join(EXAMPLE_FILES_DIR, file),
    SERVICE_TEMPLATE,
  );
  expect(result.outcome, JSON.stringify(result.codes ?? result.message)).toBe(
    ACCEPTED,
  );
  return result.project;
}

/**
 * Each feature's flags, as "<stage> <layer> <ref>" to its codes. A feature
 * with no `orangeFlags` field has not had its flags worked out, which is not
 * the same as raising none, so it maps to undefined.
 */
function flagsByFeature(project) {
  const flags = {};
  for (const [stage, document] of Object.entries(project)) {
    for (const layer of LAYERS) {
      for (const feature of document[layer] ?? []) {
        flags[`${stage} ${layer} ${feature.ref}`] = feature.orangeFlags;
      }
    }
  }
  return flags;
}

describe.skipIf(!installed)("the orange flag example files", () => {
  it.each(NO_FLAGS)(
    "%s saves no orange flag on any feature",
    async (file) => {
      const flags = flagsByFeature(await upload(file));
      expect(Object.keys(flags).length).toBeGreaterThan(0);
      for (const [feature, codes] of Object.entries(flags)) {
        expect(codes, feature).toEqual([]);
      }
    },
    UPLOAD_TIMEOUT,
  );

  it(
    `${FOOTPRINT} raises no flag on H001, FLAG7 on H002 and FLAG10 on H003`,
    async () => {
      const flags = flagsByFeature(await upload(FOOTPRINT));
      expect({
        H001: flags["baseline habitats H001"],
        H002: flags["baseline habitats H002"],
        H003: flags["baseline habitats H003"],
      }).toEqual({ H001: [], H002: ["FLAG7"], H003: ["FLAG10"] });
    },
    UPLOAD_TIMEOUT,
  );
});
