import Database from "better-sqlite3";
import { TEMPLATE_SOURCE } from "#bng-lib";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { gpkgPoint, gpkgPolygon, wkbToGeoJSON } from "#gpkg-io";
import {
  copyRow,
  crossPolygon,
  deleteRows,
  linkToParent,
  retainEveryRow,
  setValues,
  setVersionRecord,
} from "../../../scripts/service-template/derive.mjs";

const TABLE = "Area Habitats Baseline";

let db;
beforeEach(() => {
  db = new Database(":memory:");
  // The two registers the edits keep in step, empty until a test registers
  // a layer: an unregistered table has no extent to keep.
  db.exec(
    "CREATE TABLE gpkg_contents (table_name TEXT PRIMARY KEY, min_x DOUBLE, min_y DOUBLE, max_x DOUBLE, max_y DOUBLE)",
  );
  db.exec(
    "CREATE TABLE gpkg_geometry_columns (table_name TEXT, column_name TEXT)",
  );
  db.exec(`CREATE TABLE "${TABLE}" ("Habitat Ref" TEXT, "Condition" TEXT)`);
  db.exec(`INSERT INTO "${TABLE}" VALUES ('H001', 'Good'), ('H002', 'Poor')`);
  db.exec(
    "CREATE TABLE gpkg_metadata (id INTEGER, md_scope TEXT, md_standard_uri TEXT, metadata TEXT)",
  );
  const insert = db.prepare(
    "INSERT INTO gpkg_metadata VALUES (?, 'dataset', ?, '{}')",
  );
  insert.run(1, TEMPLATE_SOURCE.metadataUri);
  insert.run(2, "tag:example.org,2026:provenance");
});
afterEach(() => db.close());

const rows = () =>
  db.prepare(`SELECT * FROM "${TABLE}" ORDER BY "Habitat Ref"`).all();

describe("the row edits", () => {
  it("set and delete only the rows they name", () => {
    setValues(TABLE, { Condition: null }, { "Habitat Ref": "H002" })(db);
    expect(rows()).toEqual([
      { "Habitat Ref": "H001", Condition: "Good" },
      { "Habitat Ref": "H002", Condition: null },
    ]);
    deleteRows(TABLE, { "Habitat Ref": "H001" })(db);
    expect(rows()).toEqual([{ "Habitat Ref": "H002", Condition: null }]);
  });

  // A bng-library repin that renamed a habitat would otherwise leave the
  // fixture unchanged, and the corpus would rebuild to match it.
  it("fail where no row matches, so a stale recipe shows", () => {
    expect(() =>
      setValues(TABLE, { Condition: "Poor" }, { "Habitat Ref": "H999" })(db),
    ).toThrow(/no row of "Area Habitats Baseline"/);
    expect(() => deleteRows(TABLE, { "Habitat Ref": "H999" })(db)).toThrow(
      /no row/,
    );
  });

  it("refuse to edit every row", () => {
    expect(() => deleteRows(TABLE, {})(db)).toThrow(/which rows/);
  });

  it("replace the version record's text, and no other metadata row's", () => {
    setVersionRecord('{"format":"bng-service"}')(db);
    expect(
      db.prepare("SELECT id, metadata FROM gpkg_metadata ORDER BY id").all(),
    ).toEqual([
      { id: 1, metadata: '{"format":"bng-service"}' },
      { id: 2, metadata: "{}" },
    ]);
  });

  it("fail where the file has no version record to replace", () => {
    db.prepare("DELETE FROM gpkg_metadata WHERE id = 1").run();
    expect(() => setVersionRecord("{}")(db)).toThrow(
      /no row of "gpkg_metadata"/,
    );
  });
});

describe("the edit that retains every row", () => {
  const POST = "Trees Post-Intervention";
  const TREE_ADVANCE = "Habitat Created/Enhanced in advance/years";
  const TREE_DELAY = "Delay in starting habitat creation/enhancement in years";

  beforeEach(() => {
    db.exec(
      `CREATE TABLE "${POST}" ("Habitat Ref" TEXT, "Retention Category" TEXT, "Baseline Condition" TEXT, "Proposed Condition" TEXT, "Proposed Tree Size" TEXT, "Category" TEXT, "${TREE_ADVANCE}" TEXT, "${TREE_DELAY}" TEXT, "Comment" TEXT)`,
    );
    db.exec(
      `INSERT INTO "${POST}" VALUES ('T002', 'Enhanced', 'Poor', 'Good', 'Large', 'Existing', NULL, '30+', 'Crown works'), ('T003', 'Created', 'Good', 'Poor', 'Small', 'Newly Planted', '5', NULL, NULL)`,
    );
  });

  it("makes each row Retained in its baseline state, with no timing or comment", () => {
    retainEveryRow(POST)(db);
    expect(
      db.prepare(`SELECT * FROM "${POST}" ORDER BY "Habitat Ref"`).all(),
    ).toEqual([
      {
        "Habitat Ref": "T002",
        "Retention Category": "Retained",
        "Baseline Condition": "Poor",
        "Proposed Condition": "Poor",
        // No Baseline column to take it from: left as it is.
        "Proposed Tree Size": "Large",
        Category: "Existing",
        [TREE_ADVANCE]: "0",
        [TREE_DELAY]: "0",
        Comment: null,
      },
      {
        "Habitat Ref": "T003",
        "Retention Category": "Retained",
        "Baseline Condition": "Good",
        "Proposed Condition": "Good",
        "Proposed Tree Size": "Small",
        Category: "Existing",
        [TREE_ADVANCE]: "0",
        [TREE_DELAY]: "0",
        Comment: null,
      },
    ]);
  });

  it("fails on an empty table, so a stale recipe shows", () => {
    db.exec(`DELETE FROM "${POST}"`);
    expect(() => retainEveryRow(POST)(db)).toThrow(/no row/);
  });
});

describe("the tree edits", () => {
  const BASELINE = "Trees Baseline";
  const POST = "Trees Post-Intervention";
  const SRS = 27700;

  beforeEach(() => {
    db.exec(
      `CREATE TABLE "${BASELINE}" (fid INTEGER PRIMARY KEY, geom BLOB, "Habitat Ref" TEXT, "Baseline Condition" TEXT, feature_uuid TEXT)`,
    );
    db.exec(
      `CREATE TABLE "${POST}" (fid INTEGER PRIMARY KEY, geom BLOB, "Habitat Ref" TEXT, "Parent Ref" TEXT, "Baseline Condition" TEXT, parent_uuid TEXT, parent_geom TEXT)`,
    );
    db.prepare(
      `INSERT INTO "${BASELINE}" VALUES (1, ?, 'T001', 'Poor', 'u1')`,
    ).run(gpkgPoint(SRS, 530000.12345, 180000.5));
    db.prepare(
      `INSERT INTO "${POST}" VALUES (1, ?, 'T009', NULL, 'N/A', NULL, NULL)`,
    ).run(gpkgPoint(SRS, 1, 2));
    for (const table of [BASELINE, POST]) {
      db.prepare("INSERT INTO gpkg_geometry_columns VALUES (?, 'geom')").run(
        table,
      );
    }
    db.prepare(
      "INSERT INTO gpkg_contents VALUES (?, 530000.12345, 180000.5, 530000.12345, 180000.5)",
    ).run(BASELINE);
    db.prepare("INSERT INTO gpkg_contents VALUES (?, 1, 2, 1, 2)").run(POST);
  });

  const extent = (table) =>
    db
      .prepare(
        "SELECT min_x, min_y, max_x, max_y FROM gpkg_contents WHERE table_name = ?",
      )
      .get(table);

  const post = () =>
    db
      .prepare(
        `SELECT fid, "Habitat Ref", "Parent Ref", "Baseline Condition", parent_uuid, parent_geom FROM "${POST}" ORDER BY fid`,
      )
      .all();

  it("copy a row under a new fid, with the columns named set", () => {
    copyRow(POST, { "Habitat Ref": "T009" }, { "Habitat Ref": "T010" })(db);
    expect(post().map((r) => [r.fid, r["Habitat Ref"]])).toEqual([
      [1, "T009"],
      [2, "T010"],
    ]);
  });

  it("copy only where one row matches", () => {
    expect(() => copyRow(POST, { "Habitat Ref": "T999" }, {})(db)).toThrow(
      /0 rows/,
    );
    copyRow(POST, { "Habitat Ref": "T009" }, {})(db);
    expect(() => copyRow(POST, { "Habitat Ref": "T009" }, {})(db)).toThrow(
      /2 rows/,
    );
  });

  it("link a row to its parent by Parent Ref, parent_uuid and parent_geom, copying the columns named", () => {
    linkToParent(
      POST,
      { "Habitat Ref": "T009" },
      BASELINE,
      { "Habitat Ref": "T001" },
      { geom: "geom" },
    )(db);
    expect(post()).toEqual([
      {
        fid: 1,
        "Habitat Ref": "T009",
        "Parent Ref": "T001",
        "Baseline Condition": "N/A",
        parent_uuid: "u1",
        parent_geom: "POINT (530000.123 180000.500)",
      },
    ]);
    const { geom } = db.prepare(`SELECT geom FROM "${POST}"`).get();
    const { geom: parentGeom } = db
      .prepare(`SELECT geom FROM "${BASELINE}"`)
      .get();
    expect(geom.equals(parentGeom)).toBe(true);
  });

  // QGIS's Zoom to Layer reads the stored extent, not the rows.
  it("keep the layer's extent the envelope of its rows as a point is added, moved and removed", () => {
    copyRow(
      POST,
      { "Habitat Ref": "T009" },
      { "Habitat Ref": "T010", geom: gpkgPoint(SRS, 5, 7) },
    )(db);
    expect(extent(POST)).toEqual({ min_x: 1, min_y: 2, max_x: 5, max_y: 7 });
    linkToParent(
      POST,
      { "Habitat Ref": "T010" },
      BASELINE,
      { "Habitat Ref": "T001" },
      { geom: "geom" },
    )(db);
    expect(extent(POST)).toEqual({
      min_x: 1,
      min_y: 2,
      max_x: 530000.12345,
      max_y: 180000.5,
    });
    deleteRows(POST, { "Habitat Ref": "T009" })(db);
    expect(extent(POST)).toEqual({
      min_x: 530000.12345,
      min_y: 180000.5,
      max_x: 530000.12345,
      max_y: 180000.5,
    });
    deleteRows(POST, { "Habitat Ref": "T010" })(db);
    expect(extent(POST)).toEqual({
      min_x: null,
      min_y: null,
      max_x: null,
      max_y: null,
    });
  });

  it("leave the extent of a layer the edit does not change", () => {
    copyRow(POST, { "Habitat Ref": "T009" }, { "Habitat Ref": "T010" })(db);
    expect(extent(BASELINE)).toEqual({
      min_x: 530000.12345,
      min_y: 180000.5,
      max_x: 530000.12345,
      max_y: 180000.5,
    });
  });
});

describe("the polygon edit", () => {
  const PARCELS = "Parcels";
  const SRS = 27700;
  const SIDE = 10;
  const anticlockwise = [
    [0, 0],
    [SIDE, 0],
    [SIDE, SIDE],
    [0, SIDE],
    [0, 0],
  ];
  const clockwise = anticlockwise.toReversed();

  const insertParcel = (ref, ring) =>
    db
      .prepare(`INSERT INTO "${PARCELS}" (geom, "Habitat Ref") VALUES (?, ?)`)
      .run(gpkgPolygon(SRS, ring), ref);

  beforeEach(() => {
    db.exec(
      `CREATE TABLE "${PARCELS}" (fid INTEGER PRIMARY KEY, geom BLOB, "Habitat Ref" TEXT)`,
    );
    db.prepare("INSERT INTO gpkg_geometry_columns VALUES (?, 'geom')").run(
      PARCELS,
    );
    db.prepare("INSERT INTO gpkg_contents VALUES (?, 0, 0, 10, 10)").run(
      PARCELS,
    );
  });

  const ringOf = (ref) =>
    wkbToGeoJSON(
      db
        .prepare(`SELECT geom FROM "${PARCELS}" WHERE "Habitat Ref" = ?`)
        .get(ref).geom,
    ).coordinates[0];

  const signedArea = (ring) =>
    ring
      .slice(1)
      .reduce((sum, [x, y], i) => sum + ring[i][0] * y - x * ring[i][1], 0) / 2;

  // Whether segments ab and cd cross at a point inside both.
  const cross = ([ax, ay], [bx, by], [cx, cy], [dx, dy]) => {
    const side = (px, py, qx, qy, rx, ry) =>
      Math.sign((qx - px) * (ry - py) - (qy - py) * (rx - px));
    return (
      side(ax, ay, bx, by, cx, cy) * side(ax, ay, bx, by, dx, dy) < 0 &&
      side(cx, cy, dx, dy, ax, ay) * side(cx, cy, dx, dy, bx, by) < 0
    );
  };

  it.each([
    ["an anticlockwise", anticlockwise],
    ["a clockwise", clockwise],
  ])("crosses %s ring inside its outline, keeping its area", (_, ring) => {
    insertParcel("H001", ring);
    crossPolygon(PARCELS, { "Habitat Ref": "H001" })(db);

    const crossed = ringOf("H001");
    expect(crossed).toHaveLength(ring.length + 4);
    expect(signedArea(crossed)).toBeCloseTo(signedArea(ring), 9);
    for (const [x, y] of crossed) {
      expect(x).toBeGreaterThanOrEqual(0);
      expect(x).toBeLessThanOrEqual(SIDE);
      expect(y).toBeGreaterThanOrEqual(0);
      expect(y).toBeLessThanOrEqual(SIDE);
    }
    const [, p, q, r, s] = crossed;
    expect(cross(p, q, r, s)).toBe(true);
  });

  it("crosses only the polygon it names", () => {
    insertParcel("H001", anticlockwise);
    insertParcel("H002", anticlockwise);
    crossPolygon(PARCELS, { "Habitat Ref": "H001" })(db);
    expect(ringOf("H002")).toEqual(anticlockwise);
  });

  // A strip 10 m long and half a metre deep: the bowtie, 1 m deep, would
  // reach past its far side into whatever lies beyond.
  it("refuses an edge with too little of the polygon behind it", () => {
    insertParcel("H001", [
      [0, 0],
      [SIDE, 0],
      [SIDE, 0.5],
      [0, 0.5],
      [0, 0],
    ]);
    expect(() => crossPolygon(PARCELS, { "Habitat Ref": "H001" })(db)).toThrow(
      /less than 1 m deep/,
    );
  });

  it("refuses an edge too short to cross", () => {
    insertParcel("H001", anticlockwise);
    expect(() =>
      crossPolygon(PARCELS, { "Habitat Ref": "H001" }, SIDE)(db),
    ).toThrow(/too short/);
  });
});
