// The upload test says only that a file is accepted. The missing-band files
// are in valid/ to show a trading summary with a distinctiveness band left
// out (BMD-1263), which holds only while the unit type has no habitat of that
// band in either stage and every one of its habitats is saved Complete: a
// habitat saved Incomplete would move the figures the files are read for.
// watercourses-created-only-incomplete.gpkg is the other way about: it holds
// only while its one watercourse is saved Incomplete, with its habitat type.
// So this uploads each through the backend's code and checks what it saves.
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

const COMPLETE = "Complete";
const INCOMPLETE = "Incomplete";
const MEDIUM = "Medium";
const LOW = "Low";
const AREA_LAYERS = ["habitats", "trees", "verticalHabitats"];
const UPLOAD_TIMEOUT = 60_000;
const REQUIRE_BACKEND = process.env.REQUIRE_BACKEND === "true";

// Each file, the layers of its unit type, the band it leaves out and the
// bands it keeps.
const MISSING_BAND_FILES = [
  {
    file: "service-template/valid/area-habitats-no-medium.gpkg",
    layers: AREA_LAYERS,
    missing: MEDIUM,
    kept: [LOW],
  },
  {
    file: "service-template/valid/area-habitats-no-low.gpkg",
    layers: AREA_LAYERS,
    missing: LOW,
    kept: [MEDIUM],
  },
  {
    file: "service-template/valid/hedgerows-no-low.gpkg",
    layers: ["hedgerows"],
    missing: LOW,
    kept: [MEDIUM, "V.Low"],
  },
  {
    file: "service-template/valid/watercourses-no-medium.gpkg",
    layers: ["watercourses"],
    missing: MEDIUM,
    kept: [LOW],
  },
];

const INCOMPLETE_ONLY_FILE =
  "service-template/incomplete/watercourses-created-only-incomplete.gpkg";
const INCOMPLETE_DITCH = "R004";

const installed = isBackendInstalled();

if (REQUIRE_BACKEND && !installed) {
  it("has an installed backend to upload through", () => {
    expect.fail(
      `REQUIRE_BACKEND is set, but there is no installed backend at ${backendDir()}`,
    );
  });
}

/** The project the service saves for a file, failing where it is refused. */
async function savedProject(file) {
  const result = await uploadExampleFile(
    file,
    path.join(EXAMPLE_FILES_DIR, file),
  );
  expect(result.outcome, JSON.stringify(result.codes ?? result.message)).toBe(
    ACCEPTED,
  );
  return result.project;
}

/** The features of a unit type's layers, in both stages. */
function featuresOf(project, layers) {
  return [project.baseline, project.postIntervention].flatMap((stage) =>
    layers.flatMap((layer) => stage[layer] ?? []),
  );
}

/** The bands a feature is in: its own, or its baseline's and its proposed one. */
function bandsOf(feature) {
  return [
    feature.distinctiveness,
    feature.baseline?.distinctiveness,
    feature.proposed?.distinctiveness,
  ].filter(Boolean);
}

describe.skipIf(!installed)("the missing-band example files", () => {
  it.each(MISSING_BAND_FILES)(
    "$file has no $missing habitat of its unit type in either stage, and saves the rest Complete",
    async ({ file, layers, missing, kept }) => {
      const features = featuresOf(await savedProject(file), layers);

      expect(features.length).toBeGreaterThan(0);
      expect(
        features
          .filter(({ status }) => status !== COMPLETE)
          .map(({ ref }) => ref),
      ).toEqual([]);
      expect([...new Set(features.flatMap(bandsOf))].sort()).toEqual(
        [...kept].sort(),
      );
      expect(features.flatMap(bandsOf)).not.toContain(missing);
    },
    UPLOAD_TIMEOUT,
  );
});

describe.skipIf(!installed)(
  "the created-only watercourse file with its watercourse Incomplete",
  () => {
    it(
      `saves ${INCOMPLETE_DITCH}, its only watercourse, Incomplete with its habitat type and no units`,
      async () => {
        const project = await savedProject(INCOMPLETE_ONLY_FILE);

        expect(project.baseline.watercourses ?? []).toEqual([]);
        expect(
          project.postIntervention.watercourses.map(
            ({ ref, status, units, proposed }) => ({
              ref,
              status,
              units,
              type: proposed.type,
            }),
          ),
        ).toEqual([
          {
            ref: INCOMPLETE_DITCH,
            status: INCOMPLETE,
            units: null,
            type: "Ditches",
          },
        ]);
      },
      UPLOAD_TIMEOUT,
    );
  },
);
