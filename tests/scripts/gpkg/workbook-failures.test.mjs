import { spawnSync } from "node:child_process";
import {
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { writeMetricWorkbook } from "#workbook-writer";

// generate:gpkg exits 1 when a workbook gives no file, as it does when a
// file it wrote fails a check: before, it said why and exited 0, so a script
// or CI step running it took the missing file for a success.

const GEN_GPKG = path.resolve(
  import.meta.dirname,
  "../../../scripts/gen-gpkg.mjs",
);
// A small metric workbook from the scenario catalogue, which draws.
const WORKBOOK = path.resolve(
  import.meta.dirname,
  "../../../example-files/service-template/permutations/intervention/hedgerow-created.xlsx",
);

// Building from a workbook takes close to vitest's default 5 seconds on a busy
// machine or CI runner, so these tests get longer.
const SLOW = { timeout: 60_000 };

let root;
let empty;
let n = 0;
const outDir = () => mkdtempSync(path.join(root, `run-${(n += 1)}-`));

function run(outDir, ...args) {
  const result = spawnSync(
    process.execPath,
    [GEN_GPKG, "--outdir", outDir, ...args],
    { encoding: "utf8" },
  );
  return { ...result, output: `${result.stdout}${result.stderr}` };
}

const gpkgs = (dir) => readdirSync(dir).filter((f) => f.endsWith(".gpkg"));

beforeAll(() => {
  root = mkdtempSync(path.join(tmpdir(), "bng-gen-gpkg-failures-"));
  // The same metric with every row cleared: it maps no area, so the
  // generator writes nothing from it. Its formulas are already corrected.
  empty = path.join(root, "empty-metric.xlsx");
  writeFileSync(
    empty,
    writeMetricWorkbook({
      templateBuffer: readFileSync(WORKBOOK),
      rows: {},
      corrections: [],
    }),
  );
});

afterAll(() => {
  rmSync(root, { recursive: true, force: true });
});

describe("generate:gpkg from a workbook that gives no file", () => {
  it("exits 1, naming the workbook", SLOW, () => {
    const dir = outDir();
    const result = run(dir, "--from", empty);
    expect(result.status, result.output).toBe(1);
    expect(gpkgs(dir)).toEqual([]);
    expect(result.output).toContain(`${empty}: no file written`);
  });

  it("exits 1 in the legacy format too", SLOW, () => {
    const dir = outDir();
    const result = run(dir, "--from", empty, "--format", "legacy");
    expect(result.status, result.output).toBe(1);
    expect(gpkgs(dir)).toEqual([]);
  });
});

describe("generate:gpkg --from-list", () => {
  it(
    "writes every workbook it can, then exits 1 naming those it could not",
    SLOW,
    () => {
      const dir = outDir();
      const missing = path.join(root, "no-such-metric.xlsx");
      const list = path.join(root, "list.txt");
      writeFileSync(list, [WORKBOOK, empty, missing].join("\n"));
      const result = run(dir, "--from-list", list);
      expect(result.status, result.output).toBe(1);
      expect(gpkgs(dir)).toHaveLength(1);
      expect(result.output).toContain("2 file(s) failed");
      expect(result.output).toContain(`${empty}: no file written`);
      expect(result.output).toContain(`${missing}: Workbook not found`);
    },
  );

  it("exits 0 when every workbook gives a file", SLOW, () => {
    const dir = outDir();
    const list = path.join(root, "good-list.txt");
    writeFileSync(list, WORKBOOK);
    const result = run(dir, "--from-list", list);
    expect(result.status, result.output).toBe(0);
    expect(gpkgs(dir)).toHaveLength(1);
  });
});
