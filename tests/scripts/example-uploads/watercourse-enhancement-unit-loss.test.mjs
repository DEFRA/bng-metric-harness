// The upload test says only that a file is accepted. The watercourse
// enhancement unit loss file is there for its Enhanced R006, whose units are
// less than its baseline's, so this uploads it through the backend's code and
// checks what R006 saves: a change to the encroachment multipliers that made
// R006 gain units, or to the rule that marks the loss, would otherwise leave a
// file whose name is wrong. Beside it, R004 is an Enhanced watercourse that
// gains units, so the file also shows the error left off an enhancement with
// no loss.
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

const FILE = "service-template/valid/watercourse-enhancement-unit-loss.gpkg";
const ENHANCED = "R006";
const ENHANCED_WITHOUT_LOSS = "R004";
const ENHANCED_CATEGORY = "Enhanced";
const STANDARD_ENHANCEMENT = "Standard Enhancement";
const COMPLETE = "Complete";
// R006's and R004's units, as the README row gives them, to two decimal places.
const BASELINE_UNITS = 0.77;
const POST_INTERVENTION_UNITS = 0.69;
const WITHOUT_LOSS_BASELINE_UNITS = 0.66;
const WITHOUT_LOSS_POST_INTERVENTION_UNITS = 0.87;
const DECIMAL_PLACES = 2;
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

let uploaded;

/** The project the file leaves, uploaded once, failing where it is refused. */
async function project() {
  uploaded ??= uploadExampleFile(
    FILE,
    path.join(EXAMPLE_FILES_DIR, FILE),
    SERVICE_TEMPLATE,
  );
  const result = await uploaded;
  expect(result.outcome, JSON.stringify(result.codes ?? result.message)).toBe(
    ACCEPTED,
  );
  return result.project;
}

/** The one watercourse of a stage with the ref, failing on none or several. */
function watercourse(stage, ref) {
  const matches = (stage.watercourses ?? []).filter(
    (feature) => feature.ref === ref,
  );
  expect(matches, ref).toHaveLength(1);
  return matches[0];
}

describe.skipIf(!installed)(
  "the watercourse enhancement unit loss example file",
  () => {
    it(
      `saves ${ENHANCED} Complete, with fewer units than its baseline`,
      async () => {
        const { baseline, postIntervention } = await project();
        const before = watercourse(baseline, ENHANCED);
        const after = watercourse(postIntervention, ENHANCED);

        expect(after.status).toBe(COMPLETE);
        expect(after.units).toBeLessThan(before.units);
        expect(before.units).toBeCloseTo(BASELINE_UNITS, DECIMAL_PLACES);
        expect(after.units).toBeCloseTo(
          POST_INTERVENTION_UNITS,
          DECIMAL_PLACES,
        );
      },
      UPLOAD_TIMEOUT,
    );

    it(
      `saves ${ENHANCED_WITHOUT_LOSS} Enhanced and Complete, with more units than its baseline`,
      async () => {
        const { baseline, postIntervention } = await project();
        const before = watercourse(baseline, ENHANCED_WITHOUT_LOSS);
        const after = watercourse(postIntervention, ENHANCED_WITHOUT_LOSS);

        expect(after.retentionCategory).toBe(ENHANCED_CATEGORY);
        expect(after.properties["Enhancement Type"]).toBe(STANDARD_ENHANCEMENT);
        expect(after.status).toBe(COMPLETE);
        expect(after.units).toBeGreaterThan(before.units);
        expect(before.units).toBeCloseTo(
          WITHOUT_LOSS_BASELINE_UNITS,
          DECIMAL_PLACES,
        );
        expect(after.units).toBeCloseTo(
          WITHOUT_LOSS_POST_INTERVENTION_UNITS,
          DECIMAL_PLACES,
        );
      },
      UPLOAD_TIMEOUT,
    );

    // The recipe sets R004's proposed encroachment to its baseline's in
    // valid/default-site.gpkg by value, so a change to that baseline fails
    // here rather than leaving the README's "at its baseline's encroachment"
    // wrong.
    it(
      `saves ${ENHANCED_WITHOUT_LOSS} with its baseline's encroachment`,
      async () => {
        const { postIntervention } = await project();
        const { baseline, proposed } = watercourse(
          postIntervention,
          ENHANCED_WITHOUT_LOSS,
        );

        expect({
          watercourse: proposed.watercourseEncroachment,
          riparian: proposed.riparianEncroachment,
        }).toEqual({
          watercourse: baseline.watercourseEncroachment,
          riparian: baseline.riparianEncroachment,
        });
      },
      UPLOAD_TIMEOUT,
    );

    // The backend saves `enhancementUnitLoss` on every post-intervention
    // watercourse, so one with no field fails here as surely as a wrong value.
    it(
      `marks an enhancement unit loss on ${ENHANCED} and on no other watercourse`,
      async () => {
        const { postIntervention } = await project();
        const watercourses = postIntervention.watercourses ?? [];

        expect(
          Object.fromEntries(
            watercourses.map((feature) => [
              feature.ref,
              feature.enhancementUnitLoss,
            ]),
          ),
        ).toEqual(
          Object.fromEntries(
            watercourses.map((feature) => [
              feature.ref,
              feature.ref === ENHANCED,
            ]),
          ),
        );
      },
      UPLOAD_TIMEOUT,
    );
  },
);
