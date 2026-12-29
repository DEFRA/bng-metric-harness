/**
 * generate:gpkg --from draws a metric's green walls as lines that take no
 * ground, and writes no file, exiting 1, when a row can't be drawn
 * (BMD-1268). The workbooks are built by tests/fixtures/workbooks/build.mjs.
 */
import { spawnSync } from "node:child_process";
import { mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { openGeoPackageReadonly } from "#gpkg-io";
import { checkLineage, checkTemplateValues } from "#bng-lib";

const GEN_GPKG = path.resolve(
  import.meta.dirname,
  "../../../scripts/gen-gpkg.mjs",
);
const WORKBOOKS = path.resolve(import.meta.dirname, "../../fixtures/workbooks");
// 1 ha of grassland retained, 2 ha lost and 2 ha created, and two created
// 0.25 ha walls: the created ground uses all the lost ground.
const WALLS = path.join(WORKBOOKS, "created-walls-no-spare-ground.xlsx");
// The same site creating 2.5 ha of grassland on 2 ha of lost ground.
const OVER_CREATED = path.join(WORKBOOKS, "creates-more-than-lost.xlsx");

const WALL_HA = 0.25;
const SITE_HA = 3;
const RETAINED_HA = 1;
const CREATED_HA = 2;
const HA_DIGITS = 6;
// Building from a workbook takes close to vitest's default 5 seconds on a busy
// machine or CI runner.
const SLOW = { timeout: 30_000 };

function run(outDir, ...args) {
  const result = spawnSync(
    process.execPath,
    [GEN_GPKG, "--outdir", outDir, "--format", "bng-service", ...args],
    { encoding: "utf8" },
  );
  return { status: result.status, output: result.stdout + result.stderr };
}

function rowsOf(file, table, columns) {
  const db = openGeoPackageReadonly(file);
  try {
    const list = columns.map((c) => `"${c}"`).join(", ");
    return db.prepare(`SELECT ${list} FROM "${table}"`).all();
  } finally {
    db.close();
  }
}

describe("gen-gpkg --from: green walls", () => {
  let root;
  let n = 0;
  const outDir = () => mkdtempSync(path.join(root, `run-${(n += 1)}-`));

  beforeAll(() => {
    root = mkdtempSync(path.join(tmpdir(), "bng-gen-gpkg-walls-"));
  });

  afterAll(() => {
    rmSync(root, { recursive: true, force: true });
  });

  describe("when the created ground uses all the lost ground", () => {
    let file;

    beforeAll(() => {
      const dir = outDir();
      const result = run(dir, "--from", WALLS);
      expect(result.status, result.output).toBe(0);
      const files = readdirSync(dir);
      expect(files).toHaveLength(1);
      file = path.join(dir, files[0]);
    }, SLOW.timeout);

    it("writes each created wall as a Created line with its area and no parent", () => {
      const walls = rowsOf(file, "Vertical Area Habitats Post-Intervention", [
        "Retention Category",
        "Proposed Habitat Type",
        "Area",
        "Parent Ref",
        "parent_uuid",
      ]);
      expect(
        walls.map((w) => w["Proposed Habitat Type"]).sort((a, b) =>
          a.localeCompare(b),
        ),
      ).toEqual(["Facade-bound green wall", "Ground based green wall"]);
      for (const wall of walls) {
        expect(wall["Retention Category"]).toBe("Created");
        expect(wall.Area).toBeCloseTo(WALL_HA, HA_DIGITS);
        expect(wall["Parent Ref"]).toBeNull();
        expect(wall.parent_uuid).toBeNull();
      }
    });

    it("gives the walls no ground: the area layers hold only the metric's ground habitats", () => {
      const baseline = rowsOf(file, "Area Habitats Baseline", ["Area"]);
      const total = baseline.reduce((sum, row) => sum + row.Area, 0);
      expect(total).toBeCloseTo(SITE_HA, HA_DIGITS);
      const proposed = rowsOf(file, "Area Habitats Post-Intervention", [
        "Retention Category",
        "Proposed Habitat Type",
        "Area",
      ]).sort((a, b) =>
        a["Retention Category"].localeCompare(b["Retention Category"]),
      );
      expect(proposed).toEqual([
        {
          "Retention Category": "Created",
          "Proposed Habitat Type": "Other neutral grassland",
          Area: expect.closeTo(CREATED_HA, HA_DIGITS),
        },
        {
          "Retention Category": "Retained",
          "Proposed Habitat Type": "Modified grassland",
          Area: expect.closeTo(RETAINED_HA, HA_DIGITS),
        },
      ]);
    });

    it("writes a file whose values and lineage the template accepts", () => {
      expect(checkTemplateValues(file)).toEqual([]);
      expect(checkLineage(file)).toEqual([]);
    });
  });

  it("writes no file, names the row and exits 1 when the metric creates more than it loses", SLOW, () => {
    const dir = outDir();
    const result = run(dir, "--from", OVER_CREATED);
    expect(result.status, result.output).toBe(1);
    expect(readdirSync(dir)).toEqual([]);
    expect(result.output).toMatch(/creates-more-than-lost\.xlsx/);
    expect(result.output).toMatch(/could not be drawn/);
    expect(result.output).toMatch(/Other neutral grassland created as 2\.5 ha/);
  });

  it("goes on through a --from-list after a failure, then exits 1", SLOW, () => {
    const dir = outDir();
    const list = path.join(root, "workbooks.txt");
    writeFileSync(list, `${OVER_CREATED}\n${WALLS}\n`);
    const result = run(dir, "--from-list", list);
    expect(result.status, result.output).toBe(1);
    const files = readdirSync(dir);
    expect(files).toHaveLength(1);
    expect(files[0]).toMatch(/^created-walls-no-spare-ground-bng-service-/);
  });
});
