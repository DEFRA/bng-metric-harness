// The upload test says only that a file is refused. The service refuses an
// irreplaceable area habitat and an irreplaceable tree with the one code, so a
// file holding both is refused with one error that names each: this uploads
// that file through the backend's code and checks the error it gives.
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
  REFUSED,
  SERVICE_TEMPLATE,
} from "../../../scripts/example-uploads/expectations.mjs";
import { uploadExampleFile } from "../../../scripts/example-uploads/upload-example-file.mjs";

const FILE =
  "service-template/attribute-problems/irreplaceable-area-habitat-and-tree.gpkg";
const CODE = "IRREPLACEABLE_HABITAT";
// The default site's woodland parcel and Retained tree that bng-library marks
// irreplaceable.
const WOODLAND = "H050";
const TREE = "T025";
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

describe.skipIf(!installed)(
  "an irreplaceable area habitat and tree in one file",
  () => {
    it(
      "is refused with one IRREPLACEABLE_HABITAT error naming both",
      async () => {
        const result = await uploadExampleFile(
          FILE,
          path.join(EXAMPLE_FILES_DIR, FILE),
          SERVICE_TEMPLATE,
        );

        // The file holds both stages, so it is uploaded as the baseline and
        // then as the post-intervention file. The baseline upload checks the
        // baseline tables only, and refuses it, so the post-intervention upload
        // is never made: the one error names the baseline rows.
        expect(result.outcome).toBe(REFUSED);
        expect(result.refusedAt).toBe(BASELINE);
        const irreplaceable = result.errors.filter(
          (error) => error.code === CODE,
        );
        expect(irreplaceable).toHaveLength(1);
        const named = irreplaceable[0].details.sample.map((entry) => [
          entry.layer,
          entry.table,
          entry.feature_ref,
        ]);
        expect(named).toEqual(
          expect.arrayContaining([
            ["areas", "Area Habitats Baseline", WOODLAND],
            ["trees", "Individual Trees Baseline", TREE],
          ]),
        );
        expect(named).toHaveLength(2);
      },
      UPLOAD_TIMEOUT,
    );
  },
);
