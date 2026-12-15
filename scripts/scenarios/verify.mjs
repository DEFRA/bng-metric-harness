/**
 * What the scenario runner's subject check (bng-service.mjs) reads: the
 * stages a scenario's subject may name, and how a missing one is named.
 */

/**
 * The stages a scenario's subject may name, each with its BNG Service table
 * suffix (bng-library's catalogue, checkSubject, holds scenarios to it too).
 */
export const SUBJECT_STAGES = Object.freeze({
  baseline: "Baseline",
  "post-intervention": "Post-Intervention",
});

/**
 * The stage a subject names, or null when it names none. One the checks do
 * not know is refused by name, rather than read as no stage at all or as a
 * table that is not there.
 */
export function subjectStage(subject) {
  const { stage } = subject;
  if (stage === undefined) {
    return null;
  }
  if (!Object.hasOwn(SUBJECT_STAGES, stage)) {
    throw new Error(
      `subject ${subject.layer} "${subject.ref}" names the stage ${JSON.stringify(stage)}, not one of ${Object.keys(SUBJECT_STAGES).join(", ")}`,
    );
  }
  return stage;
}

/** How a missing subject is named: its layer, and its stage if it names one. */
export function missingSubject(layer, stage, ref) {
  const where = stage ? `${layer} (${stage})` : layer;
  return new Error(
    `subject ${where} "${ref}" is missing — the layer generated too few features`,
  );
}
