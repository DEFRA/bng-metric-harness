/**
 * Engine-accurate area-habitat unit accounting for a generated GeoPackage.
 *
 * The permutations runner constructs each "net gain" scenario to be clearly
 * Met (>= 10%) or Unmet (< 10%); this module then reads the habitats back and
 * runs each through the real `bng-library/metric` calculators, so the manifest
 * records the actual net-gain percentage and the runner can assert it landed on
 * the expected side of the 10% threshold. The net-gain rule is an area-habitat
 * concept, so only the Habitats layer is priced here.
 *
 * The retention→calculator dispatch mirrors the backend's own enrichment: an
 * area habitat is Retained, Enhanced, or Created, and a "Lost" area is recorded
 * as Created (the statutory metric replaces lost area with a new land use
 * rather than removing area from the tessellated site).
 */

import { withParentBaseline } from "#bng-lib";
import { openGeoPackageReadonly } from "#gpkg-io";

// The +10% biodiversity net gain threshold, as a percentage.
export const NET_GAIN_THRESHOLD_PERCENT = 10;

const RETAINED = "Retained";
const ENHANCED = "Enhanced";
// A "Lost" area habitat is accounted as Created (see module comment).
const LOST = "Lost";
const CREATED = "Created";

/** The years a blank advance or delay stands for on a Created or Enhanced habitat. */
const BLANK_TIMING_YEARS = 0;

function timingValue(value) {
  if (value == null || String(value).trim() === "") {
    return BLANK_TIMING_YEARS;
  }
  const numeric = Number.parseFloat(value);
  return Number.isFinite(numeric) ? numeric : null;
}

/**
 * An area habitat's advance and delay years, as the metric reads them: none
 * on a Retained habitat; a blank is 0 years, as the metric reads an empty
 * cell; and both are cleared when both are above 0, which conflict.
 */
function metricTiming(retention, rawAdvance, rawDelay) {
  if (retention === RETAINED) {
    return { advanceYears: 0, delayYears: 0 };
  }
  const advanceYears = timingValue(rawAdvance);
  const delayYears = timingValue(rawDelay);
  const conflicting = advanceYears > 0 && delayYears > 0;
  return conflicting
    ? { advanceYears: null, delayYears: null }
    : { advanceYears, delayYears };
}

function fullName(broad, type) {
  return `${broad} - ${type}`;
}

/**
 * Post-intervention units for a single area-habitat row, dispatched on its
 * gpkg retention category. Returns null if the engine cannot price the row
 * (e.g. an intentionally incomplete row with a blank proposed condition).
 */
function postInterventionUnits(engine, row, sizeHa) {
  const baseline = fullName(
    row["Baseline Broad Habitat Type"],
    row["Baseline Habitat Type"],
  );
  const proposed = fullName(
    row["Proposed Broad Habitat Type"],
    row["Proposed Habitat Type"],
  );
  const baselineCondition = row["Baseline Condition"];
  const proposedCondition = row["Proposed Condition"];
  const retention = row["Retention Category"];
  const { advanceYears: advance, delayYears: delay } = metricTiming(
    retention,
    ...row.timing,
  );

  if (retention === RETAINED) {
    return engine.calculateRetainedAreaHabitatPostIntervention(
      sizeHa,
      baseline,
      baselineCondition,
    ).units;
  }
  if (advance === null || delay === null) {
    return null;
  }
  if (retention === ENHANCED) {
    return engine.calculateEnhancedAreaHabitatPostIntervention(
      sizeHa,
      baseline,
      proposed,
      baselineCondition,
      proposedCondition,
      advance,
      delay,
    ).units;
  }
  if (retention === LOST || retention === CREATED) {
    return engine.calculateCreatedAreaHabitatPostIntervention(
      sizeHa,
      proposed,
      proposedCondition,
      advance,
      delay,
    ).units;
  }
  return null;
}

function baselineUnits(engine, row, sizeHa) {
  const baseline = fullName(
    row["Baseline Broad Habitat Type"],
    row["Baseline Habitat Type"],
  );
  return engine.calculateAreaHabitatBaseline(
    sizeHa,
    baseline,
    row["Baseline Condition"],
  ).units;
}

const ADVANCE = "Habitat created in advance/years";
const DELAY = "Delay in starting habitat creation/years";
const AREA_BASELINE = "Area Habitats Baseline";
const AREA_POST = "Area Habitats Post-Intervention";

/**
 * A row's advance and delay years as its file holds them. metricTiming reads
 * a blank as 0, which covers the template blanking one of the two while the
 * other is above 0.
 */
const rowTiming = (row) => [row[ADVANCE], row[DELAY]];

/**
 * The area habitats to price, each with its size in hectares (the template's
 * Area) and its timing. The baseline and post-intervention rows are apart,
 * each post-intervention row carrying its parent's baseline values: a
 * template version 1.0 row holds a copy, and a 1.1 row reads them from its
 * parent (withParentBaseline).
 */
function readHabitats(file) {
  const db = openGeoPackageReadonly(file);
  try {
    const baseline = db.prepare(`SELECT * FROM "${AREA_BASELINE}"`).all();
    return {
      baseline: baseline.map((row) => ({ ...row, sizeHa: row.Area })),
      postIntervention: withParentBaseline(
        baseline,
        db.prepare(`SELECT * FROM "${AREA_POST}"`).all(),
      ).map((row) => ({
          ...row,
          sizeHa: row.Area,
          timing: rowTiming(row),
        })),
    };
  } finally {
    db.close();
  }
}

/**
 * Price a fixture's habitats and return the baseline / post-intervention unit
 * totals plus the engine's own net-gain percentage. Rows the engine cannot
 * price (skipped) are counted so the caller can distinguish "no gain" from
 * "incomplete data".
 *
 * @param {object} engine loaded bng-library/metric namespace
 * @param {string} file path to a BNG Service template file, holding both
 *   stages
 */
export function priceHabitats(engine, file) {
  const { baseline, postIntervention } = readHabitats(file);
  const total = (rows, price) => {
    let sum = 0;
    let unpriced = 0;
    for (const row of rows) {
      const units = safePrice(() => price(engine, row, row.sizeHa));
      sum += units ?? 0;
      unpriced += units === null ? 1 : 0;
    }
    return { sum, unpriced };
  };
  const base = total(baseline, baselineUnits);
  const post = total(postIntervention, postInterventionUnits);
  // A row either stage could not price is skipped.
  const rowCount = Math.max(baseline.length, postIntervention.length);
  const skipped = base.unpriced + post.unpriced;

  const { habitatsNetUnitChange, habitatsNetUnitChangePercentage } =
    engine.calculatePostInterventionNetUnitChanges(
      { habitatsTotal: base.sum },
      { habitatsTotal: post.sum },
    );

  return {
    baselineTotal: base.sum,
    postInterventionTotal: post.sum,
    netUnitChange: habitatsNetUnitChange,
    netGainPercentage: habitatsNetUnitChangePercentage,
    priced: rowCount - skipped,
    skipped,
  };
}

function safePrice(fn) {
  try {
    return fn();
  } catch {
    return null;
  }
}

/** Whether a priced result clears the statutory +10% net-gain threshold. */
export function meetsNetGain(netGainPercentage) {
  return (
    typeof netGainPercentage === "number" &&
    netGainPercentage >= NET_GAIN_THRESHOLD_PERCENT
  );
}
