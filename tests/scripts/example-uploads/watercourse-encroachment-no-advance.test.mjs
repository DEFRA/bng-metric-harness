// The upload test says only that a file is accepted. The encroachment with no
// advance file is in valid/ for its Created R004, a watercourse whose only
// change is more encroachment and whose years created in advance are blank:
// the service reads the blank as 0 and saves R004 Complete (BMD-1207). The
// file was in incomplete/ until then, and both folders expect "accepted", so
// this uploads it through the backend's code and checks what R004 saves. A
// change that saved the blank as null again, and R004 Incomplete, would
// otherwise leave the file in the wrong folder.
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

const FILE =
  "service-template/valid/degrade-watercourse-encroachment-no-advance.gpkg";
const ENCROACHED = "R004";
const CREATED = "Created";
const COMPLETE = "Complete";
const ADVANCE_COLUMN = "Habitat created in advance/years";
const DELAY_COLUMN = "Delay in starting habitat creation/years";
const BLANK_TIMING_YEARS = 0;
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

/** The file's R004 as the service saves it, uploaded once, failing where it is refused. */
async function encroachedWatercourse() {
  uploaded ??= uploadExampleFile(
    FILE,
    path.join(EXAMPLE_FILES_DIR, FILE),
    SERVICE_TEMPLATE,
  );
  const result = await uploaded;
  expect(result.outcome, JSON.stringify(result.codes ?? result.message)).toBe(
    ACCEPTED,
  );
  const matches = (result.project.postIntervention.watercourses ?? []).filter(
    (feature) => feature.ref === ENCROACHED,
  );
  expect(matches, ENCROACHED).toHaveLength(1);
  return matches[0];
}

describe.skipIf(!installed)(
  "the watercourse encroachment with no advance example file",
  () => {
    // What the file is named for. Were the recipe to give R004 another change,
    // or a number in either column, the checks below would prove nothing.
    it(
      `holds ${ENCROACHED} as a Created watercourse whose only change is more encroachment, with blank years in advance and delay`,
      async () => {
        const { retentionCategory, baseline, proposed, properties } =
          await encroachedWatercourse();

        expect(retentionCategory).toBe(CREATED);
        expect({ type: proposed.type, condition: proposed.condition }).toEqual({
          type: baseline.type,
          condition: baseline.condition,
        });
        expect(proposed.watercourseEncroachment).not.toBe(
          baseline.watercourseEncroachment,
        );
        expect(properties[ADVANCE_COLUMN] ?? null).toBeNull();
        expect(properties[DELAY_COLUMN] ?? null).toBeNull();
      },
      UPLOAD_TIMEOUT,
    );

    it(
      `saves ${ENCROACHED}'s blank years in advance and delay as 0`,
      async () => {
        const { proposed } = await encroachedWatercourse();

        expect({
          advanceYears: proposed.advanceYears,
          delayYears: proposed.delayYears,
        }).toEqual({
          advanceYears: BLANK_TIMING_YEARS,
          delayYears: BLANK_TIMING_YEARS,
        });
      },
      UPLOAD_TIMEOUT,
    );

    it(
      `saves ${ENCROACHED} Complete, with units`,
      async () => {
        const { status, units } = await encroachedWatercourse();

        expect(status).toBe(COMPLETE);
        expect(units).toBeGreaterThan(0);
      },
      UPLOAD_TIMEOUT,
    );
  },
);
