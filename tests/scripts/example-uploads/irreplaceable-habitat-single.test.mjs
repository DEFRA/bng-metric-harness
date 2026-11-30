// The upload test says only that a file is refused, so a file refused for
// another reason would pass it. These upload the irreplaceable fixtures that
// mark one habitat, at one stage or on the vertical layer, through the
// backend's code, and check the error, the upload that refuses it and the
// habitat it names.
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
  BASELINE,
  EXAMPLE_FILES_DIR,
  POST_INTERVENTION,
  REFUSED,
  SERVICE_TEMPLATE,
} from "../../../scripts/example-uploads/expectations.mjs";
import { uploadExampleFile } from "../../../scripts/example-uploads/upload-example-file.mjs";

const CODE = "IRREPLACEABLE_HABITAT";
const UPLOAD_TIMEOUT = 60_000;
const REQUIRE_BACKEND = process.env.REQUIRE_BACKEND === "true";

// The baseline upload checks the baseline tables only, so a habitat marked at
// post-intervention alone is refused by the post-intervention upload.
const CASES = [
  {
    name: "an area habitat marked at post-intervention only",
    file: "service-template/attribute-problems/irreplaceable-area-habitat-post-intervention-only.gpkg",
    refusedAt: POST_INTERVENTION,
    named: ["areas", "Area Habitats Post-Intervention", "H002"],
  },
  {
    name: "a vertical area habitat",
    file: "service-template/attribute-problems/irreplaceable-vertical-area-habitat.gpkg",
    refusedAt: BASELINE,
    named: ["verticalHabitats", "Vertical Area Habitats Baseline", "V001"],
  },
];

const installed = isBackendInstalled();

if (REQUIRE_BACKEND && !installed) {
  it("has an installed backend to upload through", () => {
    expect.fail(
      `REQUIRE_BACKEND is set, but there is no installed backend at ${backendDir()}`,
    );
  });
}

describe.skipIf(!installed)("an irreplaceable habitat on its own", () => {
  it.each(CASES)(
    "$name is refused at $refusedAt with one IRREPLACEABLE_HABITAT error naming it",
    async ({ file, refusedAt, named }) => {
      const result = await uploadExampleFile(
        file,
        path.join(EXAMPLE_FILES_DIR, file),
        SERVICE_TEMPLATE,
      );

      expect(result.outcome).toBe(REFUSED);
      expect(result.refusedAt).toBe(refusedAt);
      expect(result.codes).toEqual([CODE]);
      const [error] = result.errors;
      expect(
        error.details.sample.map((entry) => [
          entry.layer,
          entry.table,
          entry.feature_ref,
        ]),
      ).toEqual([named]);
    },
    UPLOAD_TIMEOUT,
  );
});
