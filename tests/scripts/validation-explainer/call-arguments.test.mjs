import { describe, expect, it } from "vitest";
import {
  bracketedParts,
  codeOnly,
  objectKeys,
} from "../../../.claude/skills/geopackage-validation-explainer/scripts/call-arguments.mjs";

describe("bracketedParts", () => {
  const parts = (text) => bracketedParts(text, text.indexOf("("));

  it("splits a call's arguments at its own commas only", () => {
    expect(parts("f(a, g(b, c), [d, e], { f: 1, g: 2 })")).toEqual([
      "a",
      "g(b, c)",
      "[d, e]",
      "{ f: 1, g: 2 }",
    ]);
  });

  it("skips strings, template literals and comments", () => {
    expect(
      parts(
        "f('a, (b', \"c)\", `d ${h(e, `f`)} g`, // it's (a comment\n x /* , ) */)",
      ),
    ).toEqual(["'a, (b'", '"c)"', "`d ${h(e, `f`)} g`", "// it's (a comment\n x /* , ) */"]);
  });

  it("drops a trailing comma, and gives none for no arguments", () => {
    expect(parts("f(\n  a,\n  b,\n)")).toEqual(["a", "b"]);
    expect(parts("f()")).toEqual([]);
  });

  it("gives null for a bracket that never closes", () => {
    expect(parts("f(a, 'b)")).toBeNull();
  });

  it("gives null, not a wrong answer, for a regular expression or a division", () => {
    expect(parts("f(a, s.replace(/'/g, ''), { layer })")).toBeNull();
    expect(parts("f(a, `${b / 2}`)")).toBeNull();
  });
});

describe("objectKeys", () => {
  it("reads plain, quoted and shorthand keys", () => {
    expect(objectKeys("{ layer: name, 'table': t, \"count\": 1, sample }")).toEqual([
      "layer",
      "table",
      "count",
      "sample",
    ]);
  });

  it("gives null for anything it cannot read the keys of", () => {
    expect(objectKeys("payload")).toBeNull();
    expect(objectKeys("{ ...rest, layer }")).toBeNull();
    expect(objectKeys("{ [key]: value }")).toBeNull();
  });
});

describe("codeOnly", () => {
  it("blanks comments and literals, and keeps every index and line break", () => {
    const text = [
      "f(A) // A",
      "/* A */ g('A', \"A\", `A ${h(A, '}')} A`)",
      "x = /A'/.test(y) / 2 / A",
    ].join("\n");
    const code = codeOnly(text);
    expect(code).toHaveLength(text.length);
    expect(code.split("\n")).toEqual([
      "f(A)     ",
      "        g(   ,    ,                   )",
      "x =     .test(y) / 2 / A",
    ]);
  });
});
