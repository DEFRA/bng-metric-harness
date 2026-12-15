/**
 * Whether an upload gave the result an example file expects, and how to say
 * so: a line for the test log and a table for the CI job summary, each naming
 * the file, what should have happened, what did, and, for a refusal, the
 * error codes.
 */

import { ACCEPTED, BASELINE, REFUSED } from "./expectations.mjs";
import { FAILED } from "./upload-example-file.mjs";

const uploadName = (key) =>
  key === BASELINE ? "baseline" : "post-intervention";

const SHOULD = {
  [ACCEPTED]: "should have been accepted",
  [REFUSED]: "should have been refused",
};

/** What the service did, in words. */
export function describeOutcome(result) {
  const uploads = result.uploads.map(uploadName).join(" then ");
  if (result.outcome === ACCEPTED) {
    return `accepted (${uploads} upload)`;
  }
  const at = `at the ${uploadName(result.refusedAt)} upload`;
  if (result.outcome === FAILED) {
    return `the service threw ${at}: ${result.message}`;
  }
  return `refused ${at} with ${result.codes.join(", ")}`;
}

/**
 * What the file should have done, in words: the result, and for a refusal
 * that names them, the upload and the only error codes it may give.
 */
function describeExpectation({ expected, refusedAt, codes }) {
  if (expected !== REFUSED || !codes) {
    return expected;
  }
  return `refused at the ${uploadName(refusedAt)} upload with ${codes.join(", ")}`;
}

/** Whether a refusal was at the expected upload, with exactly its codes. */
function refusalMatches({ refusedAt, codes }, result) {
  if (!codes) {
    return true;
  }
  return (
    result.refusedAt === refusedAt &&
    result.codes.length === codes.length &&
    codes.every((code) => result.codes.includes(code))
  );
}

/**
 * Compare what happened with what the file expects. Only the expected result
 * passes: a throw is never it, even for a file to be refused, and a refusal
 * that names its upload and codes passes only at that upload with exactly
 * those codes.
 *
 * @param {string} file the path under example-files/
 * @param {{ expected: string, refusedAt?: string, codes?: string[] }} expectation
 * @param {object} result from uploadExampleFile
 * @returns {{ file: string, pass: boolean, expected: string, actual: string, message: string }}
 */
export function verdict(file, expectation, result) {
  const actual = describeOutcome(result);
  const expected = describeExpectation(expectation);
  const pass =
    result.outcome === expectation.expected &&
    (result.outcome !== REFUSED || refusalMatches(expectation, result));
  const should =
    expected === expectation.expected
      ? SHOULD[expected]
      : `should have been ${expected}`;
  return {
    file,
    expected,
    actual,
    pass,
    message: `${file} ${should}, and was ${actual}`,
  };
}

const cell = (text) =>
  String(text)
    .replaceAll("|", String.raw`\|`)
    .replaceAll("\n", " ");

/**
 * The CI job summary for one corpus: a count, then every wrong result.
 *
 * @param {string} title which corpus, and with which backend
 * @param {Array<ReturnType<typeof verdict>>} verdicts
 */
export function summaryMarkdown(title, verdicts) {
  const wrong = verdicts.filter((v) => !v.pass);
  const lines = [`### ${title}`, ""];
  lines.push(
    wrong.length === 0
      ? `All ${verdicts.length} example files gave the expected result.`
      : `**${wrong.length} of ${verdicts.length} example files gave the wrong result.**`,
    "",
  );
  if (wrong.length > 0) {
    lines.push(
      "| File | Should have been | What happened |",
      "| --- | --- | --- |",
    );
    for (const v of wrong) {
      lines.push(`| \`${cell(v.file)}\` | ${v.expected} | ${cell(v.actual)} |`);
    }
    lines.push("");
  }
  return `${lines.join("\n")}\n`;
}
