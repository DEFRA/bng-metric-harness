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

/**
 * The project an accepted file leaves, and the stages it was uploaded as,
 * failing where it is not accepted.
 */
async function upload(file) {
  const result = await uploadExampleFile(
    file,
    path.join(EXAMPLE_FILES_DIR, file),
    SERVICE_TEMPLATE,
  );
  expect(result.outcome, JSON.stringify(result.codes ?? result.message)).toBe(
    ACCEPTED,
  );
  return { project: result.project, stages: result.uploads };
}

/**
 * Each feature's flags, as ["<stage> <layer> <ref>", codes] entries: a list,
 * not a map, as two features of a layer may share a ref. A feature with no
 * `orangeFlags` field has not had its flags worked out, which is not the same
 * as raising none, so its codes are undefined.
 */
function flagsByFeature(project) {
  return Object.entries(project).flatMap(([stage, document]) =>
    LAYERS.flatMap((layer) =>
      (document[layer] ?? []).map((feature) => [
        `${stage} ${layer} ${feature.ref}`,
        feature.orangeFlags,
      ]),
    ),
  );
}

/** The flags of the one feature `name` names, failing on none or several. */
function flagsOf(entries, name) {
  const matches = entries.filter(([feature]) => feature === name);
  expect(matches, name).toHaveLength(1);
  return matches[0][1];
}

describe.skipIf(!installed)("the orange flag example files", () => {
  it.each(NO_FLAGS)(
    "%s saves no orange flag on any feature",
    async (file) => {
      const { project, stages } = await upload(file);
      const flags = flagsByFeature(project);
      // Each stage on its own: the baseline's features alone would pass a
      // post-intervention stage that saved none.
      for (const stage of stages) {
        const saved = flags.filter(([feature]) =>
          feature.startsWith(`${stage} `),
        );
        expect(saved.length, `${stage} features`).toBeGreaterThan(0);
      }
      for (const [feature, codes] of flags) {
        expect(codes, feature).toEqual([]);
      }
    },
    UPLOAD_TIMEOUT,
  );

  it(
    `${FOOTPRINT} raises no flag on H001, FLAG7 on H002 and FLAG10 on H003`,
    async () => {
      const flags = flagsByFeature((await upload(FOOTPRINT)).project);
      expect({
        H001: flagsOf(flags, "baseline habitats H001"),
        H002: flagsOf(flags, "baseline habitats H002"),
        H003: flagsOf(flags, "baseline habitats H003"),
      }).toEqual({ H001: [], H002: ["FLAG7"], H003: ["FLAG10"] });
    },
    UPLOAD_TIMEOUT,
  );
});
