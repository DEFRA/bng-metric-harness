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
} from "../../../scripts/example-uploads/expectations.mjs";
import { uploadExampleFile } from "../../../scripts/example-uploads/upload-example-file.mjs";

const NO_FLAGS = [
  "service-template/valid/no-flags.gpkg",
  "service-template/valid/no-flags-baseline.gpkg",
];
const FOOTPRINT = "service-template/valid/watercourse-footprint-baseline.gpkg";
const EVERY_FLAG = "service-template/valid/every-orange-flag.gpkg";
// Every post-intervention feature of the every-flag file and the flags it
// saves: each flag, FLAG1 to FLAG10, on a Created or Enhanced habitat, and
// none on a Retained one. FLAG11 is saved on a baseline watercourse instead
// (EVERY_FLAG_BASELINE_WATERCOURSES).
const EVERY_FLAG_POST_INTERVENTION = {
  "habitats H001": ["FLAG10"],
  "habitats H002": [],
  "habitats H003": ["FLAG8"],
  "hedgerows HG001": ["FLAG5", "FLAG9"],
  "hedgerows HG002": [],
  "hedgerows HG004": ["FLAG1", "FLAG6"],
  "hedgerows HG005a": [],
  "hedgerows HG005b": ["FLAG1", "FLAG6"],
  "watercourses R001": [],
  "watercourses R002": ["FLAG5", "FLAG9"],
  "watercourses R003": ["FLAG1", "FLAG6"],
  "watercourses R004": [],
  "watercourses R005": ["FLAG7"],
  "watercourses R006": [],
  "trees T002": ["FLAG7"],
  "trees T003": ["FLAG4"],
  "trees T004": [],
  "trees T005": ["FLAG3", "FLAG9"],
  "verticalHabitats V001": ["FLAG2"],
  "verticalHabitats V002": ["FLAG5", "FLAG7", "FLAG9"],
  "verticalHabitats V003": ["FLAG1", "FLAG6", "FLAG7"],
};
// The every-flag file's baseline watercourses and the flags they save. R005,
// a "Fairly" ditch wholly enhanced onto a longer route, holds Check lengths
// (FLAG11) with FLAG7: the one flag saved against a baseline habitat for what
// its post-intervention watercourses do (BMD-1244).
const EVERY_FLAG_BASELINE_WATERCOURSES = {
  R001: [],
  R002: ["FLAG7"],
  R003: [],
  R004: [],
  R005: ["FLAG7", "FLAG11"],
  R006: ["FLAG7"],
};
const CHECK_LENGTHS = "FLAG11";
// The Retained habitats whose baseline habitat has a flag, which their own
// page must not show.
const RETAINED_OVER_FLAGGED_BASELINE = [
  "habitats H002",
  "watercourses R006",
  "trees T004",
];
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

  it(
    `${EVERY_FLAG} raises Check lengths on baseline watercourse R005 only, with FLAG7`,
    async () => {
      const flags = flagsByFeature((await upload(EVERY_FLAG)).project);
      const baselineWatercourses = flags.filter(([feature]) =>
        feature.startsWith("baseline watercourses "),
      );

      expect(
        Object.fromEntries(
          baselineWatercourses.map(([feature, codes]) => [
            feature.replace("baseline watercourses ", ""),
            codes,
          ]),
        ),
      ).toEqual(EVERY_FLAG_BASELINE_WATERCOURSES);
      expect(baselineWatercourses).toHaveLength(
        Object.keys(EVERY_FLAG_BASELINE_WATERCOURSES).length,
      );
      // Only the baseline watercourse: its Enhanced watercourse, and every
      // other feature, holds no FLAG11, as in the Metric.
      expect(
        flags
          .filter(([, codes]) => codes?.includes(CHECK_LENGTHS))
          .map(([feature]) => feature),
      ).toEqual(["baseline watercourses R005"]);
    },
    UPLOAD_TIMEOUT,
  );

  it(
    `${EVERY_FLAG} raises every flag on its post-intervention habitats, each where its README row says`,
    async () => {
      const flags = flagsByFeature((await upload(EVERY_FLAG)).project);
      const postIntervention = flags.filter(([feature]) =>
        feature.startsWith("postIntervention "),
      );

      expect(
        Object.fromEntries(
          postIntervention.map(([feature, codes]) => [
            feature.replace("postIntervention ", ""),
            codes,
          ]),
        ),
      ).toEqual(EVERY_FLAG_POST_INTERVENTION);
      expect(postIntervention).toHaveLength(
        Object.keys(EVERY_FLAG_POST_INTERVENTION).length,
      );
      for (const feature of RETAINED_OVER_FLAGGED_BASELINE) {
        expect(flagsOf(flags, `baseline ${feature}`), feature).toEqual([
          "FLAG7",
        ]);
      }
    },
    UPLOAD_TIMEOUT,
  );
});
