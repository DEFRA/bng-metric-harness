#!/usr/bin/env node
/**
 * Say what a BNG Service GeoPackage shows, layer by layer: how many features
 * each stage holds, the post-intervention Retention Categories, and every
 * row that records a habitat getting worse (Created, linked to its baseline
 * parent, in its own type: "30+" or "10" years in advance, or a watercourse
 * whose condition gets worse), and every baseline feature split into more
 * than one post-intervention part, with what each part becomes. Use it to
 * compare seeds, and to write the table that goes with a file handed over.
 *
 *   node .claude/skills/generate-geopackage/scripts/summarise.mjs <file.gpkg> [--json]
 */

import Database from "better-sqlite3";

// Each layer's size column, its unit and the decimal places to print: an area
// habitat's Area is in hectares, measured or typed, so it keeps four places (a
// square metre) and a small parcel or wall never prints as "0 ha".
const LAYERS = [
  ["Area Habitats", "Habitat Type", "Area", "ha", 4],
  ["Vertical Area Habitats", "Habitat Type", "Area", "ha", 4],
  ["Hedgerows", "Hedge Type", "Length", "m", 1],
  ["Watercourses", "River Type", "Length", "m", 1],
  ["Individual Trees", null, null, null, null],
];
const ADVANCE = "Habitat created in advance/years";
const DEGRADED_ADVANCE = "30+";

const [file, flag] = process.argv.slice(2);
if (!file) {
  console.error("Usage: summarise.mjs <file.gpkg> [--json]");
  process.exit(1);
}

const db = new Database(file, { readonly: true });
const all = (sql) => db.prepare(sql).all();

function worseRows(layer, typeColumn, sizeColumn, places) {
  if (!typeColumn) {
    return [];
  }
  const pi = `${layer} Post-Intervention`;
  // A habitat that gets worse is Created, keeps its parent, and is in the
  // parent's own type: an area, vertical or hedgerow habitat 30+ years in
  // advance (Metric User Guide, section 5); a watercourse with 10 years for
  // more encroachment, or none for a worse condition (section 7).
  // The parent's baseline values are read from the parent itself: from
  // template version 1.1 a post-intervention row holds none.
  const advance =
    layer === "Watercourses" ? "" : `AND p."${ADVANCE}" = '${DEGRADED_ADVANCE}'`;
  return all(
    `SELECT p."Habitat Ref" ref, p."Parent Ref" parent, b."Baseline ${typeColumn}" type,
            b."Baseline Condition" fromCondition, p."Proposed Condition" toCondition,
            p."${ADVANCE}" advance, p."${sizeColumn}" size, p.Comment comment
       FROM "${pi}" p
       JOIN "${layer} Baseline" b ON b.feature_uuid = p.parent_uuid
      WHERE p."Retention Category" = 'Created'
        AND b."Baseline ${typeColumn}" = p."Proposed ${typeColumn}" ${advance}
      ORDER BY p.fid`,
  ).map((r) => ({
    ...r,
    size: r.size == null ? null : Number(r.size.toFixed(places)),
  }));
}

/**
 * Each baseline feature with more than one post-intervention part linked to
 * it, and each part: its Retention Category, its proposed type and condition,
 * and its size. A parcel split by `--worse split-parcel` shows as a Retained,
 * an Enhanced and a Created (Developed land; sealed surface) part.
 */
function splitRows(layer, typeColumn, sizeColumn, places) {
  if (!typeColumn) {
    return [];
  }
  const parts = all(
    `SELECT b.feature_uuid uuid, b."Habitat Ref" parent, p."Habitat Ref" ref,
            p."Retention Category" retention, p."Proposed ${typeColumn}" type,
            b."Baseline Condition" fromCondition, p."Proposed Condition" toCondition,
            p."${sizeColumn}" size
       FROM "${layer} Baseline" b
       JOIN "${layer} Post-Intervention" p ON p.parent_uuid = b.feature_uuid
      WHERE (SELECT count(*) FROM "${layer} Post-Intervention" q
              WHERE q.parent_uuid = b.feature_uuid) > 1
      ORDER BY b.fid, p.fid`,
  ).map((r) => ({
    ...r,
    size: r.size == null ? null : Number(r.size.toFixed(places)),
  }));
  // By the parent's identity, not its ref: two parents can share a ref.
  return [...Map.groupBy(parts, (r) => r.uuid).values()].map((rows) => ({
    parent: rows[0].parent,
    parts: rows.map(({ uuid: _uuid, parent: _parent, ...part }) => part),
  }));
}

const summary = LAYERS.map(([layer, typeColumn, sizeColumn, unit, places]) => ({
  layer,
  unit,
  baseline: all(`SELECT count(*) n FROM "${layer} Baseline"`)[0].n,
  postIntervention: all(
    `SELECT count(*) n FROM "${layer} Post-Intervention"`,
  )[0].n,
  retention: Object.fromEntries(
    all(
      `SELECT "Retention Category" k, count(*) n FROM "${layer} Post-Intervention" GROUP BY 1 ORDER BY 1`,
    ).map((r) => [r.k, r.n]),
  ),
  lost: all(
    `SELECT b."Habitat Ref" ref FROM "${layer} Baseline" b
      WHERE NOT EXISTS (SELECT 1 FROM "${layer} Post-Intervention" p WHERE p.parent_uuid = b.feature_uuid)
      ORDER BY b.fid`,
  ).map((r) => r.ref),
  worse: worseRows(layer, typeColumn, sizeColumn, places),
  split: splitRows(layer, typeColumn, sizeColumn, places),
}));
db.close();

if (flag === "--json") {
  console.log(JSON.stringify(summary, null, 2));
} else {
  for (const s of summary) {
    const retention = Object.entries(s.retention)
      .map(([k, n]) => `${k} ${n}`)
      .join(", ");
    console.log(
      `${s.layer}: ${s.baseline} baseline / ${s.postIntervention} post-intervention (${retention || "none"}); lost: ${s.lost.join(", ") || "none"}`,
    );
    for (const w of s.worse) {
      console.log(
        `  worse: ${w.ref} (parent ${w.parent}) ${w.type}: ${w.fromCondition} -> ${w.toCondition}, advance ${w.advance ?? "blank"}, ${w.size ?? "?"} ${s.unit}`,
      );
    }
    for (const { parent, parts } of s.split) {
      const described = parts.map(
        (p) =>
          `${p.ref} ${p.retention} ${p.type}: ${p.fromCondition} -> ${p.toCondition}, ${p.size ?? "?"} ${s.unit}`,
      );
      console.log(`  split: ${parent} into ${described.join("; ")}`);
    }
  }
}
