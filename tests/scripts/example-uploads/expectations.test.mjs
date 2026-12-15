// What each example file should do on upload, and how a wrong result is
// reported. Needs no backend, so it runs with every harness pull request; the
// uploads themselves are in example-file-uploads.test.mjs.

import { describe, expect, it } from "vitest";
import {
  ACCEPTED,
  BASELINE,
  LEGACY_TEMPLATE_DIR,
  LEGACY_TEMPLATE_NOT_ACCEPTED,
  POST_INTERVENTION,
  REFUSED,
  exampleFiles,
  expectationFor,
  folderOf,
  isLegacyFile,
  isUploaded,
  unclassifiedFolders,
  uploadsFor,
} from "../../../scripts/example-uploads/expectations.mjs";
import {
  describeOutcome,
  summaryMarkdown,
  verdict,
} from "../../../scripts/example-uploads/report.mjs";
import { FAILED } from "../../../scripts/example-uploads/upload-example-file.mjs";
import { readmeRows } from "../../../scripts/service-template/readme-rows.mjs";

const ALL_FILES = exampleFiles();

describe("the example files' expectations", () => {
  it("say what to do with every folder", () => {
    expect(unclassifiedFolders(ALL_FILES)).toEqual([]);
  });

  it("keep only the BNG Service template's corpus and the legacy files to refuse", () => {
    const outside = ALL_FILES.filter(
      (file) => !file.startsWith("service-template/") && !isLegacyFile(file),
    );
    expect(outside).toEqual([]);
  });

  it("upload valid files and files with problems", () => {
    const expected = ALL_FILES.filter(isUploaded).map(
      (file) => expectationFor(file).expected,
    );
    expect(expected).toContain(ACCEPTED);
    expect(expected).toContain(REFUSED);
  });

  it("expect every legacy template file to be refused as legacy, at both uploads", () => {
    const legacy = ALL_FILES.filter(isLegacyFile);
    expect(legacy.map(uploadsFor)).toEqual(
      expect.arrayContaining([[BASELINE], [POST_INTERVENTION]]),
    );
    for (const file of legacy) {
      expect(expectationFor(file), file).toEqual({
        expected: REFUSED,
        refusedAt: uploadsFor(file)[0],
        codes: [LEGACY_TEMPLATE_NOT_ACCEPTED],
      });
    }
  });

  it("expect every file in a valid/ folder to be accepted", () => {
    const valid = ALL_FILES.filter((file) => folderOf(file) === "valid");
    expect(valid.length).toBeGreaterThan(0);
    for (const file of valid) {
      expect(expectationFor(file), file).toEqual({ expected: ACCEPTED });
    }
  });

  it("leave out bng-500/ and the scenario corpus", () => {
    expect(
      isUploaded("service-template/bng-500/BROADLAND_2024_3282.gpkg"),
    ).toBe(false);
    expect(isUploaded("service-template/permutations/net-gain/x.gpkg")).toBe(
      false,
    );
    expect(isUploaded("service-template/valid/default-site.gpkg")).toBe(true);
  });

  it("expect every file in a folder of problems to be refused", () => {
    const problems = ALL_FILES.filter(isUploaded).filter(
      (file) => !["valid", "incomplete"].includes(folderOf(file)),
    );
    expect(problems.length).toBeGreaterThan(0);
    for (const file of problems) {
      expect(expectationFor(file).expected, file).toBe(REFUSED);
    }
  });

  it("refuse a file with its folder's problem, and accept a valid one", () => {
    expect(
      expectationFor("service-template/malformed/not-a-geopackage.gpkg"),
    ).toEqual({ expected: REFUSED });
    expect(expectationFor("service-template/valid/no-hedgerows.gpkg")).toEqual({
      expected: ACCEPTED,
    });
  });

  it("stop on a folder it does not know", () => {
    expect(() => expectationFor("new-folder/a.gpkg")).toThrow(
      /in new-folder\/, which .* does not say/,
    );
  });
});

// The BNG Service template README's Expected column, which readme.mjs writes
// from the recipes, read the way its rows are worded: "accepted …" or "saved as
// Incomplete …" is accepted; anything else, a code or "refused: …", is
// refused.
const ACCEPTED_CELL = /^\(?(accepted|saved as Incomplete)\b/i;
function readmeSays(expected) {
  return ACCEPTED_CELL.test(expected) ? ACCEPTED : REFUSED;
}

function expectationsSay(file) {
  return expectationFor(file).expected;
}

describe("the BNG Service template's folders", () => {
  it("agree with its README's Expected column for every file uploaded", () => {
    const disagree = [...readmeRows()]
      .map(([row, { expected }]) => ({
        file: `service-template/${row}`,
        expected,
      }))
      .filter(({ file }) => isUploaded(file))
      .filter(
        ({ file, expected }) => readmeSays(expected) !== expectationsSay(file),
      )
      .map(
        ({ file, expected }) =>
          `${file}: the README says "${expected}", expectations.mjs says ${expectationsSay(file)}`,
      );
    expect(disagree).toEqual([]);
  });

  it("read the README's wording as meant", () => {
    expect(readmeSays("accepted since BMD-1058")).toBe(ACCEPTED);
    expect(readmeSays("(accepted; saved Incomplete with both cleared)")).toBe(
      ACCEPTED,
    );
    expect(readmeSays("saved as Incomplete, for want of years")).toBe(ACCEPTED);
    expect(readmeSays("accepted: a site need not have hedgerows")).toBe(
      ACCEPTED,
    );
    expect(readmeSays("IRREPLACEABLE_HABITAT")).toBe(REFUSED);
    expect(readmeSays("refused: the file cannot be read as a GeoPackage")).toBe(
      REFUSED,
    );
  });
});

describe("the uploads a user makes with an example file", () => {
  it.each([
    [
      `${LEGACY_TEMPLATE_DIR}/Baseline - complete with area refs.gpkg`,
      [BASELINE],
    ],
    [
      `${LEGACY_TEMPLATE_DIR}/Post-intervention - retained watercourse.gpkg`,
      [POST_INTERVENTION],
    ],
    ["service-template/valid/default-site.gpkg", [BASELINE, POST_INTERVENTION]],
    ["service-template/valid/default-site-baseline.gpkg", [BASELINE]],
  ])("%s: %j", (file, uploads) => {
    expect(uploadsFor(file)).toEqual(uploads);
  });

  it("tell a legacy file and a file's folder by its path", () => {
    expect(isLegacyFile("service-template/valid/default-site.gpkg")).toBe(
      false,
    );
    expect(
      isLegacyFile(
        `${LEGACY_TEMPLATE_DIR}/Baseline - complete with area refs.gpkg`,
      ),
    ).toBe(true);
    expect(folderOf("service-template/valid/default-site.gpkg")).toBe("valid");
    expect(folderOf(`${LEGACY_TEMPLATE_DIR}/a.gpkg`)).toBe(LEGACY_TEMPLATE_DIR);
  });
});

describe("the report of an upload", () => {
  const FILE = "valid/a.gpkg";
  const accepted = {
    outcome: ACCEPTED,
    uploads: [BASELINE, POST_INTERVENTION],
  };
  const refused = {
    outcome: REFUSED,
    uploads: [BASELINE, POST_INTERVENTION],
    refusedAt: POST_INTERVENTION,
    codes: ["PARCEL_OVERLAPS", "AREA_SUM_MISMATCH"],
  };
  const failed = {
    outcome: FAILED,
    uploads: [BASELINE],
    refusedAt: BASELINE,
    message: "boom",
  };

  it("says what happened, with the upload and any error codes", () => {
    expect(describeOutcome(accepted)).toBe(
      "accepted (baseline then post-intervention upload)",
    );
    expect(describeOutcome(refused)).toBe(
      "refused at the post-intervention upload with PARCEL_OVERLAPS, AREA_SUM_MISMATCH",
    );
    expect(describeOutcome(failed)).toBe(
      "the service threw at the baseline upload: boom",
    );
  });

  it("passes the expected result, and names the file, the expectation and the result otherwise", () => {
    expect(verdict(FILE, { expected: ACCEPTED }, accepted).pass).toBe(true);
    expect(verdict(FILE, { expected: REFUSED }, refused).pass).toBe(true);

    const wrong = verdict(FILE, { expected: ACCEPTED }, refused);
    expect(wrong.pass).toBe(false);
    expect(wrong.message).toBe(
      "valid/a.gpkg should have been accepted, and was refused at the post-intervention upload with PARCEL_OVERLAPS, AREA_SUM_MISMATCH",
    );
    expect(verdict(FILE, { expected: REFUSED }, accepted).message).toMatch(
      /should have been refused, and was accepted/,
    );
  });

  it("passes a refusal that names its upload and codes only at that upload, with exactly them", () => {
    const LEGACY = "legacy-template/Baseline.gpkg";
    const expectation = {
      expected: REFUSED,
      refusedAt: BASELINE,
      codes: [LEGACY_TEMPLATE_NOT_ACCEPTED],
    };
    const refusedAs = (refusedAt, codes) => ({
      outcome: REFUSED,
      uploads: [refusedAt],
      refusedAt,
      codes,
    });

    expect(
      verdict(
        LEGACY,
        expectation,
        refusedAs(BASELINE, [LEGACY_TEMPLATE_NOT_ACCEPTED]),
      ).pass,
    ).toBe(true);
    const otherCode = verdict(
      LEGACY,
      expectation,
      refusedAs(BASELINE, ["GPKG_MISSING_LAYERS"]),
    );
    expect(otherCode.pass).toBe(false);
    expect(otherCode.message).toBe(
      "legacy-template/Baseline.gpkg should have been refused at the baseline upload with LEGACY_TEMPLATE_NOT_ACCEPTED, and was refused at the baseline upload with GPKG_MISSING_LAYERS",
    );
    expect(
      verdict(
        LEGACY,
        expectation,
        refusedAs(BASELINE, [
          LEGACY_TEMPLATE_NOT_ACCEPTED,
          "GPKG_MISSING_LAYERS",
        ]),
      ).pass,
    ).toBe(false);
    expect(
      verdict(
        LEGACY,
        expectation,
        refusedAs(POST_INTERVENTION, [LEGACY_TEMPLATE_NOT_ACCEPTED]),
      ).pass,
    ).toBe(false);
  });

  it("never counts a throw as a refusal", () => {
    expect(verdict(FILE, { expected: REFUSED }, failed).pass).toBe(false);
  });

  it("summarises every wrong result in a table", () => {
    const summary = summaryMarkdown("Uploads", [
      verdict(FILE, { expected: ACCEPTED }, refused),
      verdict("valid/b.gpkg", { expected: ACCEPTED }, accepted),
      verdict("x/c|d.gpkg", { expected: REFUSED }, accepted),
    ]);
    expect(summary).toContain(
      "**2 of 3 example files gave the wrong result.**",
    );
    expect(summary).toContain(
      "| `valid/a.gpkg` | accepted | refused at the post-intervention upload with PARCEL_OVERLAPS, AREA_SUM_MISMATCH |",
    );
    expect(summary).toContain(
      "| `x/c\\|d.gpkg` | refused | accepted (baseline then post-intervention upload) |",
    );
  });

  it("says when every file gave the expected result", () => {
    expect(
      summaryMarkdown("Uploads", [
        verdict(FILE, { expected: ACCEPTED }, accepted),
      ]),
    ).toContain("All 1 example files gave the expected result.");
  });
});
