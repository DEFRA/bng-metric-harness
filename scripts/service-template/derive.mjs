/**
 * The SQL edits that turn a valid BNG Service file into a fixture no
 * generator writes: an invalid-schema file, or one value changed, one row
 * left out or one row added. Each helper returns an edit, a function of an open better-sqlite3
 * handle, so a recipe can list its edits as data. Every edit keeps the
 * GeoPackage's own registers (gpkg_contents, gpkg_geometry_columns) in step
 * with the table it changes, a layer's extent included, so a fixture changes
 * only what its recipe names.
 */

import { TEMPLATE_SOURCE } from "#bng-lib";
import {
  decodeGpkgBinary,
  envelopeFromCoords,
  expandEnvelope,
  gpkgPolygon,
  wkbToGeoJSON,
} from "#gpkg-io";

const GEOMETRY_COLUMN = "geom";

const quote = (name) => `"${name.replaceAll('"', '""')}"`;
const escapeRegExp = (text) =>
  text.replaceAll(/[.*+?^${}()|[\]\\]/g, String.raw`\$&`);

function tableSql(db, table) {
  const row = db
    .prepare("SELECT sql FROM sqlite_master WHERE type = 'table' AND name = ?")
    .get(table);
  if (!row) {
    throw new Error(`no table "${table}" to edit`);
  }
  return row.sql;
}

/**
 * Rebuild a table with its columns declared as `types` says, keeping every
 * row: SQLite cannot change a column's declared type in place.
 */
function rebuildWithTypes(db, table, types) {
  let sql = tableSql(db, table);
  for (const [column, type] of Object.entries(types)) {
    const declared = new RegExp(`${escapeRegExp(quote(column))} [A-Z]+`);
    if (!declared.test(sql)) {
      throw new Error(`no column "${column}" in "${table}" to retype`);
    }
    sql = sql.replace(declared, `${quote(column)} ${type}`);
  }
  const rebuilt = `${table} (rebuilt)`;
  db.exec(sql.replace(quote(table), quote(rebuilt)));
  db.exec(`INSERT INTO ${quote(rebuilt)} SELECT * FROM ${quote(table)}`);
  db.exec(`DROP TABLE ${quote(table)}`);
  db.exec(`ALTER TABLE ${quote(rebuilt)} RENAME TO ${quote(table)}`);
}

/** Drop a table and its entries in the GeoPackage's registers. */
export const dropTable = (table) => (db) => {
  db.exec(`DROP TABLE ${quote(table)}`);
  for (const register of [
    "gpkg_geometry_columns",
    "gpkg_extensions",
    "gpkg_contents",
  ]) {
    db.prepare(`DELETE FROM ${register} WHERE table_name = ?`).run(table);
  }
};

/** Drop every table of one stage, such as all the Post-Intervention tables. */
export const dropStage = (stage) => (db) => {
  const tables = db
    .prepare(
      "SELECT table_name FROM gpkg_contents WHERE table_name LIKE ? ORDER BY table_name",
    )
    .all(`% ${stage}`)
    .map((row) => row.table_name);
  for (const table of tables) {
    dropTable(table)(db);
  }
};

export const dropColumns = (table, columns) => (db) => {
  for (const column of columns) {
    db.exec(`ALTER TABLE ${quote(table)} DROP COLUMN ${quote(column)}`);
  }
};

/** Rename columns, following the geometry column in its register. */
export const renameColumns = (table, renames) => (db) => {
  for (const [from, to] of Object.entries(renames)) {
    db.exec(
      `ALTER TABLE ${quote(table)} RENAME COLUMN ${quote(from)} TO ${quote(to)}`,
    );
    db.prepare(
      "UPDATE gpkg_geometry_columns SET column_name = ? WHERE table_name = ? AND column_name = ?",
    ).run(to, table, from);
  }
};

/** Declare columns with other SQLite types, keeping their values. */
export const retypeColumns = (table, types) => (db) => {
  rebuildWithTypes(db, table, types);
};

/** Declare the geometry column a geometry type the template does not use. */
export const setGeometryType = (table, type) => (db) => {
  rebuildWithTypes(db, table, { [GEOMETRY_COLUMN]: type });
  db.prepare(
    "UPDATE gpkg_geometry_columns SET geometry_type_name = ? WHERE table_name = ?",
  ).run(type, table);
};

/** Register a layer in another spatial reference system. */
export const setSrs = (table, srsId) => (db) => {
  for (const register of ["gpkg_geometry_columns", "gpkg_contents"]) {
    db.prepare(`UPDATE ${register} SET srs_id = ? WHERE table_name = ?`).run(
      srsId,
      table,
    );
  }
};

/** Drop a layer's geometry column, and its register entry. */
export const dropGeometryColumn = (table) => (db) => {
  dropColumns(table, [GEOMETRY_COLUMN])(db);
  db.prepare("DELETE FROM gpkg_geometry_columns WHERE table_name = ?").run(
    table,
  );
};

/** Add and register a second geometry column, left empty. */
export const addGeometryColumn = (table, column, type) => (db) => {
  db.exec(`ALTER TABLE ${quote(table)} ADD COLUMN ${quote(column)} ${type}`);
  const { srs_id: srsId } = db
    .prepare("SELECT srs_id FROM gpkg_geometry_columns WHERE table_name = ?")
    .get(table);
  db.prepare(
    "INSERT INTO gpkg_geometry_columns (table_name, column_name, geometry_type_name, srs_id, z, m) VALUES (?, ?, ?, ?, 0, 0)",
  ).run(table, column, type, srsId);
};

/** The WHERE clause and its values that match every column of `where`. */
function matching(where) {
  const columns = Object.keys(where);
  if (columns.length === 0) {
    throw new Error("an edit to rows must say which rows it edits");
  }
  return {
    clause: columns.map((column) => `${quote(column)} = ?`).join(" AND "),
    values: Object.values(where),
  };
}

/** Every [x, y] position in a GeoJSON geometry's coordinates. */
const positions = (coordinates) =>
  typeof coordinates[0] === "number"
    ? [coordinates]
    : coordinates.flatMap(positions);

/**
 * Set a layer's extent in gpkg_contents to the envelope of its rows, as
 * bng-library writes it (null where no row has a geometry), after an edit
 * adds, moves or removes a row. A layer whose geometry register an edit has
 * dropped or doubled on purpose is left as it is; so is an extent already
 * right, so an edit that changes none leaves the file's bytes alone.
 */
function refreshExtent(db, table) {
  const registers = db
    .prepare(
      "SELECT column_name FROM gpkg_geometry_columns WHERE table_name = ?",
    )
    .all(table);
  if (registers.length !== 1) {
    return;
  }
  const envelope = [Infinity, -Infinity, Infinity, -Infinity];
  const rows = db
    .prepare(
      `SELECT ${quote(registers[0].column_name)} AS geometry FROM ${quote(table)}`,
    )
    .all();
  for (const { geometry } of rows.filter((row) => row.geometry)) {
    const { coordinates } = wkbToGeoJSON(geometry);
    expandEnvelope(envelope, envelopeFromCoords(positions(coordinates)));
  }
  const [minX, maxX, minY, maxY] = Number.isFinite(envelope[0])
    ? envelope
    : [null, null, null, null];
  db.prepare(
    "UPDATE gpkg_contents SET min_x = ?, min_y = ?, max_x = ?, max_y = ? WHERE table_name = ? AND NOT (min_x IS ? AND min_y IS ? AND max_x IS ? AND max_y IS ?)",
  ).run(minX, minY, maxX, maxY, table, minX, minY, maxX, maxY);
}

/** Run a row edit, failing where it matches no row, so a stale recipe shows. */
function runOnRows(db, table, sql, values) {
  const { changes } = db.prepare(sql).run(...values);
  if (changes === 0) {
    throw new Error(`no row of "${table}" matches the edit`);
  }
  refreshExtent(db, table);
}

const POST_INTERVENTION = " Post-Intervention";

/** A baseline feature's value, which a 1.0 post-intervention row repeated. */
const isBaselineValue = (column) =>
  column.startsWith("Baseline ") || column === "Irreplaceable Habitat";

/**
 * The values, less each baseline value a post-intervention table does not
 * hold. From template version 1.1 a post-intervention row holds none: it
 * reads them from its parent, so the edit of the parent that the recipe
 * makes beside this one already sets them. A file of version 1.0 holds
 * them, and keeps them all. A `where` that needs one it lacks is refused,
 * so a recipe written for version 1.0 alone shows.
 */
function heldValues(db, table, values, where) {
  if (!table.endsWith(POST_INTERVENTION)) {
    return values;
  }
  const held = new Set(
    db
      .prepare(`SELECT name FROM pragma_table_info(?)`)
      .all(table)
      .map(({ name }) => name),
  );
  const lacks = (column) => isBaselineValue(column) && !held.has(column);
  const kept = Object.fromEntries(
    Object.entries(values).filter(([column]) => !lacks(column)),
  );
  const missing = Object.keys(where).filter(lacks);
  if (missing.length > 0 && Object.keys(kept).length > 0) {
    throw new Error(
      `"${table}" holds no ${missing.join(", ")} to match: it reads it from the parent`,
    );
  }
  return missing.length > 0 ? {} : kept;
}

/**
 * Set columns of the rows whose columns hold the values `where` names. A
 * baseline value a post-intervention table does not hold is left out, and
 * an edit left with nothing to set is made on no row (see heldValues).
 */
export const setValues = (table, raw, where) => (db) => {
  const values = heldValues(db, table, raw, where);
  if (Object.keys(values).length === 0) {
    return;
  }
  const assignments = Object.keys(values)
    .map((column) => `${quote(column)} = ?`)
    .join(", ");
  const match = matching(where);
  runOnRows(
    db,
    table,
    `UPDATE ${quote(table)} SET ${assignments} WHERE ${match.clause}`,
    [...Object.values(values), ...match.values],
  );
};

/** Delete the rows whose columns hold the values `where` names. */
export const deleteRows = (table, where) => (db) => {
  const match = matching(where);
  runOnRows(
    db,
    table,
    `DELETE FROM ${quote(table)} WHERE ${match.clause}`,
    match.values,
  );
};

// The columns a post-intervention row records its timing in: the area and
// linear layers name them one way, the trees layer another.
const TIMING_COLUMN = /( in advance\/years$|^Delay in starting )/;
const BASELINE_PREFIX = "Baseline ";
const PROPOSED_PREFIX = "Proposed ";

/**
 * Keep every row of a post-intervention table as its baseline row was:
 * Retained, each Proposed column given its Baseline value (the row's own in
 * template version 1.0, its parent's from 1.1), no years
 * in advance or delay, no enhancement, and no comment, which would describe
 * the change undone. A tree stays an Existing one. Its geometry, Length and
 * lineage are left as they are.
 */
export const retainEveryRow = (table) => (db) => {
  const columns = db
    .prepare(`SELECT name FROM pragma_table_info(?)`)
    .all(table)
    .map((column) => column.name);
  const has = new Set(columns);
  // From template version 1.1 the row holds no baseline values: it takes
  // each from its parent, the baseline feature its parent_uuid names.
  const parentTable = table.replace(POST_INTERVENTION, " Baseline");
  const parentHas = new Set(
    db
      .prepare(`SELECT name FROM pragma_table_info(?)`)
      .all(parentTable)
      .map((column) => column.name),
  );
  // The SQL that gives a Proposed column its Baseline value, or null.
  const baselineValue = (column) => {
    const baseline = `${BASELINE_PREFIX}${column.slice(PROPOSED_PREFIX.length)}`;
    if (has.has(baseline)) {
      return quote(baseline);
    }
    if (parentHas.has(baseline)) {
      return `(SELECT b.${quote(baseline)} FROM ${quote(parentTable)} b WHERE b.feature_uuid = ${quote(table)}.parent_uuid)`;
    }
    return null;
  };
  const assignments = [`${quote("Retention Category")} = 'Retained'`];
  for (const column of columns) {
    const value = column.startsWith(PROPOSED_PREFIX)
      ? baselineValue(column)
      : null;
    if (value) {
      assignments.push(`${quote(column)} = ${value}`);
    }
    if (TIMING_COLUMN.test(column)) {
      assignments.push(`${quote(column)} = '0'`);
    }
  }
  const fixed = {
    "Enhancement Type": "'N/A'",
    Category: "'Existing'",
    Comment: "NULL",
  };
  for (const [column, value] of Object.entries(fixed)) {
    if (has.has(column)) {
      assignments.push(`${quote(column)} = ${value}`);
    }
  }
  runOnRows(
    db,
    table,
    `UPDATE ${quote(table)} SET ${assignments.join(", ")}`,
    [],
  );
};

/** The one row of `table` that `where` matches; fails on none or several. */
function oneRow(db, table, where) {
  const match = matching(where);
  const rows = db
    .prepare(`SELECT * FROM ${quote(table)} WHERE ${match.clause}`)
    .all(...match.values);
  if (rows.length !== 1) {
    throw new Error(
      `${rows.length} rows of "${table}" match the edit, where it needs one`,
    );
  }
  return rows[0];
}

/**
 * Add a copy of the one row `where` matches, with the columns `values` names
 * set, under a new fid: a second point where the template has one.
 */
export const copyRow = (table, where, values) => (db) => {
  const { fid, ...row } = oneRow(db, table, where);
  const copy = { ...row, ...values };
  const columns = Object.keys(copy);
  db.prepare(
    `INSERT INTO ${quote(table)} (${columns.map(quote).join(", ")}) VALUES (${columns.map(() => "?").join(", ")})`,
  ).run(...Object.values(copy));
  refreshExtent(db, table);
};

// parent_geom is WKT to three decimal places, a millimetre, as the template
// writes it.
const WKT_DECIMALS = 3;

/** A point's GeoPackage geometry as the template writes its parent_geom. */
function pointWkt(blob) {
  const geometry = wkbToGeoJSON(blob);
  if (geometry.type !== "Point") {
    throw new Error(`no parent_geom for a ${geometry.type}`);
  }
  const [x, y] = geometry.coordinates;
  return `POINT (${x.toFixed(WKT_DECIMALS)} ${y.toFixed(WKT_DECIMALS)})`;
}

/**
 * Link the rows `where` matches to the one point of `parentTable` that
 * `parentWhere` matches, as the template links a post-intervention row: by
 * Parent Ref, parent_uuid and parent_geom. `copied` maps a column of the
 * parent to the row's column that takes its value (the Baseline columns, or
 * `geom` to place the row on its parent).
 */
export const linkToParent =
  (table, where, parentTable, parentWhere, copied = {}) =>
  (db) => {
    const parent = oneRow(db, parentTable, parentWhere);
    const values = {
      "Parent Ref": parent["Habitat Ref"],
      parent_uuid: parent.feature_uuid,
      parent_geom: pointWkt(parent[GEOMETRY_COLUMN]),
    };
    for (const [from, to] of Object.entries(copied)) {
      values[to] = parent[from];
    }
    setValues(table, values, where)(db);
  };

/** Twice a ring's signed area: positive where it runs anticlockwise. */
const doubledSignedArea = (ring) =>
  ring
    .slice(1)
    .reduce((sum, [x, y], i) => sum + ring[i][0] * y - x * ring[i][1], 0);

/** Whether [x, y] lies inside `ring`, by the even-odd rule. */
function insideRing([x, y], ring) {
  let inside = false;
  for (let i = 1; i < ring.length; i++) {
    const [x1, y1] = ring[i - 1];
    const [x2, y2] = ring[i];
    if (y1 > y !== y2 > y && x < x1 + ((y - y1) * (x2 - x1)) / (y2 - y1)) {
      inside = !inside;
    }
  }
  return inside;
}

/**
 * Cut a bowtie `size` metres across into the middle of a polygon ring's first
 * edge, on its inside: the ring leaves the edge, crosses itself and rejoins
 * it. The bowtie's two halves wind opposite ways, so the ring's area as drawn
 * is unchanged. The bowtie's inner corners must lie inside the ring, so the
 * shape stays within the polygon's own outline; an edge with less than `size`
 * metres of the polygon behind it is refused.
 */
function crossFirstEdge(ring, size) {
  const [[ax, ay], [bx, by]] = ring;
  const length = Math.hypot(bx - ax, by - ay);
  if (length <= size) {
    throw new Error(`the first edge is ${length} m long, too short to cross`);
  }
  const [ux, uy] = [(bx - ax) / length, (by - ay) / length];
  // The inward normal: left of the edge on an anticlockwise ring.
  const side = Math.sign(doubledSignedArea(ring));
  const [nx, ny] = [-uy * side, ux * side];
  const [mx, my] = [(ax + bx) / 2, (ay + by) / 2];
  const half = size / 2;
  const at = (along, inward) => [
    mx + ux * along + nx * inward,
    my + uy * along + ny * inward,
  ];
  const inner = [at(half, size), at(-half, size)];
  if (!inner.every((point) => insideRing(point, ring))) {
    throw new Error(
      `the polygon is less than ${size} m deep behind its first edge, so the bowtie would leave it`,
    );
  }
  return [ring[0], at(-half, 0), ...inner, at(half, 0), ...ring.slice(1)];
}

/**
 * Make the one polygon `where` matches self-intersecting with
 * {@link crossFirstEdge}: an invalid area habitat whose area, and so the
 * site's total, stays as it was, and which overlaps nothing.
 */
export const crossPolygon =
  (table, where, size = 1) =>
  (db) => {
    const row = oneRow(db, table, where);
    const geometry = wkbToGeoJSON(row[GEOMETRY_COLUMN]);
    if (geometry.type !== "Polygon" || geometry.coordinates.length !== 1) {
      throw new Error(
        `a ${geometry.type} with holes or parts cannot be crossed`,
      );
    }
    const { srsId } = decodeGpkgBinary(row[GEOMETRY_COLUMN]);
    const crossed = crossFirstEdge(geometry.coordinates[0], size);
    setValues(
      table,
      { [GEOMETRY_COLUMN]: gpkgPolygon(srsId, crossed) },
      { fid: row.fid },
    )(db);
  };

/**
 * Replace the text of the template version record, found as the service
 * finds it: by the standard URI bng-library writes it under, not by its
 * scope, which any other metadata row may share.
 */
export const setVersionRecord = (metadata) => (db) => {
  runOnRows(
    db,
    "gpkg_metadata",
    "UPDATE gpkg_metadata SET metadata = ? WHERE md_standard_uri = ?",
    [metadata, TEMPLATE_SOURCE.metadataUri],
  );
};
