import { describe, expect, it } from "vitest";
import { assertCalculatedHabitatUnits } from "../../../scripts/metric-comparison/calculated-units.mjs";

describe("the calculated-unit invariant", () => {
  it.each(["baseline", "postIntervention"])(
    "checks every layer on %s independently of scenario exemptions",
    (documentKey) => {
      for (const layer of ["habitats", "trees", "hedgerows", "watercourses"]) {
        for (const [units, status, valid] of [
          [null, "Incomplete", true],
          [0, "Complete", true],
          [3, "Complete", true],
          [0, "Incomplete", false],
          [99, "Incomplete", false],
          [null, "Complete", false],
          [undefined, "Incomplete", false],
        ]) {
          const result = {
            accepted: true,
            project: {
              project: {
                [documentKey]: { [layer]: [{ ref: "P1", units, status }] },
              },
            },
          };
          if (valid) {
            expect(() => assertCalculatedHabitatUnits(result)).not.toThrow();
          } else {
            expect(() => assertCalculatedHabitatUnits(result)).toThrow(
              `${documentKey}.${layer}/P1`,
            );
          }
        }
      }
    },
  );
});
