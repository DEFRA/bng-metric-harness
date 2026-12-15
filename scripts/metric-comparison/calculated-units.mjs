/**
 * An invariant every accepted import must hold, whatever the scenario and its
 * explanations: each habitat is either Complete with calculated units, or
 * Incomplete with none.
 */

const DOCUMENT_LAYERS = ["habitats", "hedgerows", "watercourses", "trees"];

function assertHabitatUnits(feature, context) {
  if (feature.units === null && feature.status === "Incomplete") {
    return;
  }
  if (Number.isFinite(feature.units) && feature.status === "Complete") {
    return;
  }
  throw new Error(
    `${context}: expected null units with Incomplete or calculated units with Complete, got ${JSON.stringify(feature.units)}/${feature.status}`,
  );
}

/** Throws on the first habitat of an accepted import that breaks the invariant. */
export function assertCalculatedHabitatUnits(imported) {
  if (!imported.accepted) {
    return;
  }
  const project = imported.project.project;
  for (const documentKey of ["baseline", "postIntervention"]) {
    for (const layer of DOCUMENT_LAYERS) {
      for (const feature of project[documentKey]?.[layer] ?? []) {
        assertHabitatUnits(feature, `${documentKey}.${layer}/${feature.ref}`);
      }
    }
  }
}
