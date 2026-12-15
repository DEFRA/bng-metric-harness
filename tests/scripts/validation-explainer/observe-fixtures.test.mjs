import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { loadGate } from "../../../.claude/skills/geopackage-validation-explainer/scripts/observe-fixtures.mjs";
import { scratchDir } from "./_fixtures.mjs";

// A stand-in for the backend's gate that reports what it was handed, so a
// test can tell a path from a buffer.
const SERVICE_TEMPLATE_GATE = `export function validateServiceTemplateGpkgFile(input) {
  return { gate: "service-template", isBuffer: Buffer.isBuffer(input), input };
}
`;

describe("loadGate", () => {
  let dir;
  let gate;
  let fixture;

  beforeAll(async () => {
    dir = scratchDir();
    dir.write(
      "backend/src/validation/geopackage/service-template/service-template-gate.js",
      SERVICE_TEMPLATE_GATE,
    );
    fixture = dir.write("fixture.gpkg", "fixture bytes");
    gate = await loadGate(path.join(dir.root, "backend"));
  });

  afterAll(() => dir.remove());

  it.each([
    path.join("service-template", "valid", "a.gpkg"),
    path.join("legacy-template", "a.gpkg"),
  ])("hands %s's path to the BNG Service template gate", (relative) => {
    expect(gate(fixture, relative)).toEqual({
      gate: "service-template",
      isBuffer: false,
      input: fixture,
    });
  });
});
