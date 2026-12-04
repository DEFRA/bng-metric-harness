import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  codesWithNoRefSource,
  copyStatus,
  copyStatusFromCopyFile,
  ENTRY_SHAPE,
  diffFacts,
  extractCopyStatus,
  extractExampleFixtures,
  extractFixtures,
  extractTolerances,
  hasWordingField,
  missingFromCopyFile,
  readmeClaims,
  uploadEntryCopy,
  uploadEntryShape,
} from "../../../.claude/skills/geopackage-validation-explainer/scripts/validation-facts.mjs";
import { scratchDir } from "./_fixtures.mjs";

// The legacy README: the code is the last column, in backticks.
const LEGACY_README = `# Example files

| \`stray.gpkg\` | before any directory heading | \`GPKG_STRAY\` |

## spatial-problems/

| File | Covers | Flaw | Error code |
| --- | --- | --- | --- |
| \`Baseline - bowtie parcel.gpkg\` | a bowtie | \`bowtie-parcel\` | \`AREA_PARCELS_INVALID_GEOMETRY\` |
| \`Baseline - no code.gpkg\` | nothing claimed | \`none\` | |

## valid/

| File | Covers |
| --- | --- |
| \`fine.gpkg\` | a valid file |
`;

// The BNG Service template README: the code is in Expected, third from the
// end, and is not quoted; an outcome there claims nothing.
const SERVICE_TEMPLATE_README = `# BNG Service template corpus

## lineage-problems/

| File | Shows | Expected | Built from |
| --- | --- | --- | --- |
| \`lineage-parent-missing.gpkg\` | no parent | STAGED_PARENT_LINK_MISSING | seed 1 |
| \`lineage-parent-quoted.gpkg\` | quoted | \`STAGED_UNKNOWN_PARENT_REF\` | seed 1 |

## valid/

| File | Shows | Expected | Built from |
| --- | --- | --- | --- |
| \`default-site.gpkg\` | the default site | accepted | seed 1 |
| \`refused-later.gpkg\` | refused elsewhere | refused: not ready to upload | seed 1 |
`;

describe("readmeClaims", () => {
  let dir;
  let claims;

  beforeAll(() => {
    dir = scratchDir();
    claims = readmeClaims([
      {
        readme: dir.write("README.md", LEGACY_README),
        prefix: "",
        codeCell: -2,
      },
      {
        readme: dir.write(
          "service-template/README.md",
          SERVICE_TEMPLATE_README,
        ),
        prefix: "service-template/",
        codeCell: -3,
      },
    ]);
  });

  afterAll(() => dir.remove());

  it("reads the legacy README's last column, keyed by directory and file", () => {
    expect(claims["spatial-problems/Baseline - bowtie parcel.gpkg"]).toBe(
      "AREA_PARCELS_INVALID_GEOMETRY",
    );
  });

  it("reads the service-template README's Expected column, quoted or not, under its prefix", () => {
    expect(
      claims["service-template/lineage-problems/lineage-parent-missing.gpkg"],
    ).toBe("STAGED_PARENT_LINK_MISSING");
    expect(
      claims["service-template/lineage-problems/lineage-parent-quoted.gpkg"],
    ).toBe("STAGED_UNKNOWN_PARENT_REF");
  });

  it("claims nothing for an outcome, an empty cell, a table without the column, or a row above every heading", () => {
    expect(Object.keys(claims).toSorted()).toEqual([
      "service-template/lineage-problems/lineage-parent-missing.gpkg",
      "service-template/lineage-problems/lineage-parent-quoted.gpkg",
      "spatial-problems/Baseline - bowtie parcel.gpkg",
    ]);
  });

  it("claims nothing for a README that is not there", () => {
    expect(
      readmeClaims([
        { readme: path.join(dir.root, "missing.md"), prefix: "", codeCell: -2 },
      ]),
    ).toEqual({});
  });
});

describe("extractExampleFixtures", () => {
  let dir;
  let result;

  const README = `## dir/

| File | Covers | Error code |
| --- | --- | --- |
| \`agrees.gpkg\` | | \`CODE_A\` |
| \`passes-gate.gpkg\` | | \`CODE_B\` |
| \`contradicted.gpkg\` | | \`CODE_C\` |
| \`not-observed.gpkg\` | | \`CODE_D\` |
| \`stale.gpkg\` | | \`CODE_GONE\` |
`;

  beforeAll(() => {
    dir = scratchDir();
    for (const file of [
      "agrees",
      "passes-gate",
      "contradicted",
      "stale",
      "unclaimed",
    ]) {
      dir.write(`examples/dir/${file}.gpkg`, "");
    }
    const observedByCode = {
      CODE_A: ["dir/agrees.gpkg"],
      CODE_Z: ["dir/contradicted.gpkg"],
    };
    const observedByFile = {
      "dir/agrees.gpkg": ["CODE_A"],
      "dir/passes-gate.gpkg": [],
      "dir/contradicted.gpkg": ["CODE_Z"],
      "dir/stale.gpkg": [],
    };
    result = extractExampleFixtures(observedByCode, observedByFile, {
      readmes: [
        { readme: dir.write("README.md", README), prefix: "", codeCell: -2 },
      ],
      examplesDir: path.join(dir.root, "examples"),
      registryCodes: new Set([
        "CODE_A",
        "CODE_B",
        "CODE_C",
        "CODE_D",
        "CODE_Z",
      ]),
    });
  });

  afterAll(() => dir.remove());

  it("takes what the gate observes, without repeating a file the README agrees on", () => {
    expect(result.byCode.CODE_A).toEqual(["dir/agrees.gpkg"]);
    expect(result.byCode.CODE_Z).toEqual(["dir/contradicted.gpkg"]);
  });

  it("trusts the README for a file the gate passes or never saw", () => {
    expect(result.byCode.CODE_B).toEqual(["dir/passes-gate.gpkg"]);
    expect(result.byCode.CODE_D).toEqual(["dir/not-observed.gpkg"]);
  });

  it("lets the observation win over a README the gate contradicts, and reports it", () => {
    expect(result.byCode.CODE_C).toBeUndefined();
    expect(result.contradicted).toEqual([
      "dir/contradicted.gpkg — README says CODE_C, the gate reports CODE_Z",
    ]);
  });

  it("reports a README claim for a code the registry no longer defines, and maps no file to it", () => {
    expect(result.byCode.CODE_GONE).toBeUndefined();
    expect(result.withoutCode).toEqual([
      "dir/stale.gpkg — README says CODE_GONE",
    ]);
  });

  it("lists the files on disk that no rule claims, a stale claim's included", () => {
    expect(result.unclaimed).toEqual([
      path.join("dir", "stale.gpkg"),
      path.join("dir", "unclaimed.gpkg"),
    ]);
  });
});

// The legacy registry: a quoted and a bare key, description after errorCode.
const LEGACY_FLAWS = `export const FLAWS = {
  'bowtie-parcel': {
    errorCode: 'AREA_PARCELS_INVALID_GEOMETRY',
    description: 'one habitat parcel drawn as a bowtie',
    apply(site) {
      return site
    }
  },
  sliver: {
    description: "a sliver between parcels",
    errorCode: 'SLIVERS_OUTSIDE_REDLINE'
  },
  'missing-ref': {
    description: 'a parcel with no habitat ref',
    errorCode: 'HABITAT_REF_MISSING'
  }
}
`;

// The BNG Service registries: a description on its own line, a frozen entry,
// a non-literal outcome, and a flaw with no code at all.
const BNG_SERVICE_FLAWS = `const ACCEPTED = 'accepted'

export const BNG_SERVICE_FLAWS = {
  'lineage-parent-missing': {
    description:
      'a Retained area habitat names no baseline habitat',
    errorCode: 'STAGED_PARENT_LINK_MISSING',
    category: CATEGORY_LINEAGE
  },
  'lineage-parent-geom-mismatch': {
    description: 'a Retained parcel moved from its baseline shape',
    errorCode: 'STAGED_BASELINE_DRIFTED'
  },
  'lineage-parent-geom-missing': {
    description: 'a Retained parcel with no shape where its baseline had one',
    errorCode: 'STAGED_BASELINE_DRIFTED'
  },
  'service-missing-ref': {
    description: 'a BNG Service parcel with no habitat ref',
    errorCode: 'HABITAT_REF_MISSING'
  },
  'fixed-in-service': {
    description: 'a flaw the service accepts',
    errorCode: ACCEPTED
  },
  'no-code': {
    description: 'a flaw with no code'
  }
}

export const REMAPPED_LEGACY_FLAWS = Object.freeze({
  'iggi-outside': Object.freeze({
    description:
      \`an IGGI is placed outside the redline\`,
    errorCode: 'VERTICAL_HABITATS_OUTSIDE_REDLINE'
  })
})
`;

describe("extractFixtures", () => {
  let dir;
  let fixtures;

  beforeAll(() => {
    dir = scratchDir();
    dir.write("src/synthetic/flaws.mjs", LEGACY_FLAWS);
    dir.write("src/bng-service/flaws.mjs", BNG_SERVICE_FLAWS);
    fixtures = extractFixtures(dir.root);
  });

  afterAll(() => dir.remove());

  it("reads every registry, keyed by the code each flaw is refused with", () => {
    expect(Object.keys(fixtures).toSorted()).toEqual([
      "AREA_PARCELS_INVALID_GEOMETRY",
      "HABITAT_REF_MISSING",
      "SLIVERS_OUTSIDE_REDLINE",
      "STAGED_BASELINE_DRIFTED",
      "STAGED_PARENT_LINK_MISSING",
      "VERTICAL_HABITATS_OUTSIDE_REDLINE",
    ]);
  });

  it("names a quoted key and a bare one, with a description before or after the code", () => {
    expect(fixtures.AREA_PARCELS_INVALID_GEOMETRY).toEqual([
      {
        name: "bowtie-parcel",
        description: "one habitat parcel drawn as a bowtie",
      },
    ]);
    expect(fixtures.SLIVERS_OUTSIDE_REDLINE).toEqual([
      { name: "sliver", description: "a sliver between parcels" },
    ]);
  });

  it("keeps every flaw refused with the same code, within one registry and across two", () => {
    expect(fixtures.STAGED_BASELINE_DRIFTED).toEqual([
      {
        name: "lineage-parent-geom-mismatch",
        description: "a Retained parcel moved from its baseline shape",
      },
      {
        name: "lineage-parent-geom-missing",
        description:
          "a Retained parcel with no shape where its baseline had one",
      },
    ]);
    expect(fixtures.HABITAT_REF_MISSING).toEqual([
      { name: "missing-ref", description: "a parcel with no habitat ref" },
      {
        name: "service-missing-ref",
        description: "a BNG Service parcel with no habitat ref",
      },
    ]);
  });

  it("reads a description on its own line, in an entry frozen or not", () => {
    expect(fixtures.STAGED_PARENT_LINK_MISSING).toEqual([
      {
        name: "lineage-parent-missing",
        description: "a Retained area habitat names no baseline habitat",
      },
    ]);
    expect(fixtures.VERTICAL_HABITATS_OUTSIDE_REDLINE).toEqual([
      {
        name: "iggi-outside",
        description: "an IGGI is placed outside the redline",
      },
    ]);
  });
});

const CURRENT_TOLERANCES = `export const MIN_PARCEL_AREA_SQ_M = 0.5
export const REDLINE_MAX_AREA_SQ_M = 100 * 1000 * 1000
const OVERLAP_TOLERANCE_M = 0.01
export const SNAP_FACTOR = SOMETHING_ELSE * 2
export const LABEL = 'not a number'
export const OUTSIDE_BY_TYPE_M = Object.freeze({
  canals: 10,
  ditches: 5,
  culvert: 0
})
const PLAIN_BY_TYPE_M = { 'other rivers': 2.5 }
export const MIXED_BY_TYPE_M = Object.freeze({ canals: 10, ditches: WIDE })
export const NONE_BY_TYPE_M = Object.freeze({})
`;

const LEGACY_TOLERANCES = `const MIN_PARCEL_AREA_SQ_M = 1
const LEGACY_ONLY_M = 3
`;

describe("extractTolerances", () => {
  let dir;

  const CURRENT = "src/validation/geopackage/geometry-constants.js";
  const LEGACY = "src/validation/geopackage/postgis/index.js";

  beforeAll(() => {
    dir = scratchDir();
    dir.write(`both/${CURRENT}`, CURRENT_TOLERANCES);
    dir.write(`both/${LEGACY}`, LEGACY_TOLERANCES);
    dir.write(`legacy/${LEGACY}`, LEGACY_TOLERANCES);
    dir.write("neither/package.json", "{}");
  });

  afterAll(() => dir.remove());

  it("reads exported and plain decimals and products, and skips anything else", () => {
    expect(extractTolerances(path.join(dir.root, "both"))).toEqual({
      MIN_PARCEL_AREA_SQ_M: 0.5,
      REDLINE_MAX_AREA_SQ_M: 100_000_000,
      OVERLAP_TOLERANCE_M: 0.01,
      OUTSIDE_BY_TYPE_M: { canals: 10, ditches: 5, culvert: 0 },
      PLAIN_BY_TYPE_M: { "other rivers": 2.5 },
    });
  });

  it("keeps a flat object of numbers whole, and skips one holding anything else", () => {
    const tolerances = extractTolerances(path.join(dir.root, "both"));
    expect(Object.keys(tolerances.OUTSIDE_BY_TYPE_M)).toEqual([
      "canals",
      "ditches",
      "culvert",
    ]);
    expect(tolerances).not.toHaveProperty("MIXED_BY_TYPE_M");
    expect(tolerances).not.toHaveProperty("NONE_BY_TYPE_M");
  });

  it("prefers the current constants file to the legacy one", () => {
    expect(extractTolerances(path.join(dir.root, "both"))).not.toHaveProperty(
      "LEGACY_ONLY_M",
    );
  });

  it("falls back to the legacy file in a checkout from before the move", () => {
    expect(extractTolerances(path.join(dir.root, "legacy"))).toEqual({
      MIN_PARCEL_AREA_SQ_M: 1,
      LEGACY_ONLY_M: 3,
    });
  });

  it("finds none where neither file exists", () => {
    expect(extractTolerances(path.join(dir.root, "neither"))).toEqual({});
  });
});

const SINGLE_ERROR_COPY = `const PLACEHOLDER_ERROR_CODES = new Set([
  'PLACEHOLDER_ONLY',
  'GRADUATED',
  'LISTED_PLACEHOLDER'
])

const CODE_ENTRIES = {
  DEDICATED_ONLY: dedicatedEntry,
  GRADUATED: dedicatedEntry,

  // a comment between entries
  LISTED_DEDICATED: dedicatedEntry
}
`;

const CONTROLLER = `const LINEAGE_DESCRIBERS = {
  STAGED_PARENT_LINK_MISSING: describeLineageFeature,
  LISTED_DEDICATED: describeLineageFeature
}

const TEMPLATE_FILE_ERROR_CODES = new Set([
  'TEMPLATE_VERSION_MISSING',
  'LISTED_PLACEHOLDER'
])
`;

describe("extractCopyStatus and copyStatus", () => {
  let dir;
  let sets;

  beforeAll(() => {
    dir = scratchDir();
    dir.write(
      "frontend/src/server/error-file/single-error-copy.js",
      SINGLE_ERROR_COPY,
    );
    dir.write("frontend/src/server/error-file/controller.js", CONTROLLER);
    dir.write(
      "old-frontend/src/server/error-file/single-error-copy.js",
      SINGLE_ERROR_COPY,
    );
    sets = extractCopyStatus(path.join(dir.root, "frontend"));
  });

  afterAll(() => dir.remove());

  it("reads both controller collections as shown as a list", () => {
    expect([...sets.shownAsList].toSorted()).toEqual([
      "LISTED_DEDICATED",
      "LISTED_PLACEHOLDER",
      "STAGED_PARENT_LINK_MISSING",
      "TEMPLATE_VERSION_MISSING",
    ]);
  });

  it.each([
    ["STAGED_PARENT_LINK_MISSING", "backend-message"],
    ["TEMPLATE_VERSION_MISSING", "backend-message"],
    ["LISTED_DEDICATED", "backend-message"],
    ["LISTED_PLACEHOLDER", "backend-message"],
    ["DEDICATED_ONLY", "dedicated"],
    ["GRADUATED", "dedicated"],
    ["PLACEHOLDER_ONLY", "placeholder"],
    ["UNHANDLED", "catch-all"],
  ])("gives %s the status %s", (code, status) => {
    expect(copyStatus(code, sets)).toBe(status);
  });

  it("reads a frontend's copy from its code when it has no copy file", () => {
    expect(sets.inCopyFile).toBeNull();
    expect(sets.listCopy.size).toBe(0);
  });

  it("shows nothing as a list for a frontend with no controller", () => {
    const old = extractCopyStatus(path.join(dir.root, "old-frontend"));
    expect(old.shownAsList.size).toBe(0);
    expect(copyStatus("STAGED_PARENT_LINK_MISSING", old)).toBe("catch-all");
  });
});

const DROPOUT_COPY = `errors:
  OWN_COPY:
    whenAlone:
      title: A title
      body: A body.
    inList: service-message
  SEVERAL_PAGES:
    whenAlone:
      - title: One {ref}
        body: A body.
      - title: Other
        body: A body.
    inList: service-message
  LISTED_WITH_HEADING:
    whenAlone: list
    inList:
      heading: Its own heading
  LISTED_UNDER_MESSAGE:
    whenAlone: list
    inList: service-message
  AWAITING_UCD:
    whenAlone: placeholder
    inList: service-message
  NO_COPY:
    whenAlone: catch-all
    inList: service-message
`;

describe("extractCopyStatus from the frontend's copy file", () => {
  let dir;
  let sets;

  beforeAll(() => {
    dir = scratchDir();
    // The copy file wins over the code it replaced, were both present.
    dir.write(
      "frontend/src/server/error-file/single-error-copy.js",
      SINGLE_ERROR_COPY,
    );
    dir.write("frontend/src/server/error-file/dropout-copy.yaml", DROPOUT_COPY);
    sets = extractCopyStatus(path.join(dir.root, "frontend"));
  });

  afterAll(() => dir.remove());

  it.each([
    ["OWN_COPY", "dedicated"],
    ["SEVERAL_PAGES", "dedicated"],
    ["LISTED_WITH_HEADING", "list-copy"],
    ["LISTED_UNDER_MESSAGE", "backend-message"],
    ["AWAITING_UCD", "placeholder"],
    ["NO_COPY", "catch-all"],
    ["NOT_IN_THE_FILE", "catch-all"],
  ])("gives %s the status %s", (code, status) => {
    expect(copyStatus(code, sets)).toBe(status);
  });

  it("names every code the file has an entry for", () => {
    expect([...sets.inCopyFile].toSorted()).toEqual([
      "AWAITING_UCD",
      "LISTED_UNDER_MESSAGE",
      "LISTED_WITH_HEADING",
      "NO_COPY",
      "OWN_COPY",
      "SEVERAL_PAGES",
    ]);
  });
});

// A current frontend's error-text.yaml: singleProblemPage and problemsList,
// and no singleProblemPage for an error shown in the list even alone.
const ERROR_TEXT_CURRENT = `upload:
  errors:
    OWN_COPY:
      singleProblemPage:
        title: A title
        body: A body.
      problemsList:
        heading: Its heading
    ONE_AND_SEVERAL:
      singleProblemPage:
        one:
          title: This parcel {ref} contains an error
          body: A body.
        several:
          title: '{count} parcels contain an error'
          body: A body.
      problemsList:
        heading: Its heading
    LISTED:
      problemsList:
        heading: Its own heading
    LISTED_UNDER_CATCH_ALL:
      problemsList: catch-all
    NO_COPY:
      singleProblemPage: catch-all
      problemsList: catch-all
    MISSPELT:
      singleProblemPage: catchall
      problemsList: catch-all
`;

describe("extractCopyStatus from a frontend with singleProblemPage and problemsList", () => {
  const sets = copyStatusFromCopyFile(ERROR_TEXT_CURRENT);

  it.each([
    ["OWN_COPY", "dedicated"],
    ["ONE_AND_SEVERAL", "dedicated"],
    ["LISTED", "list-copy"],
    // The page heads it with the catch-all title, never the backend's message.
    ["LISTED_UNDER_CATCH_ALL", "catch-all"],
    ["NO_COPY", "catch-all"],
  ])("gives %s the status %s", (code, status) => {
    expect(copyStatus(code, sets)).toBe(status);
  });

  it("names an entry whose singleProblemPage it does not know", () => {
    expect(sets.unrecognised).toEqual(["MISSPELT"]);
  });
});

// The error-text.yaml of BMD-1110: every entry a subheading and a body, and a
// bodySeveral for a body that names {ref}.
const ERROR_TEXT_BODY = `upload:
  layers:
    habitats: Habitat parcels
  errors:
    PLAIN:
      subheading: File format
      body: Your file is not a valid Geopackage.
    NAMES_ONE:
      subheading: Habitat parcels
      body: '{ref} is overlapping itself.'
      bodySeveral: 'These habitat parcels are overlapping themselves:'
    INTERIM:
      wording: interim
      kind: service-fault
      subheading: Service
      body: Something went wrong.
`;

describe("extractCopyStatus from a frontend with subheading and body entries", () => {
  const sets = copyStatusFromCopyFile(ERROR_TEXT_BODY);

  it.each([
    ["PLAIN", "dedicated"],
    // Its own wording, listing what it names when it names several.
    ["NAMES_ONE", "list-copy"],
    ["INTERIM", "dedicated"],
  ])("gives %s the status %s", (code, status) => {
    expect(copyStatus(code, sets)).toBe(status);
  });

  it("recognises every entry", () => {
    expect(sets.unrecognised).toEqual([]);
  });

  it("tells each shape of entry apart", () => {
    expect(uploadEntryShape(ERROR_TEXT_BODY)).toBe(ENTRY_SHAPE.BODY);
    expect(sets.entryShape).toBe(ENTRY_SHAPE.BODY);
    expect(uploadEntryShape(ERROR_TEXT_CURRENT)).toBe(ENTRY_SHAPE.PROBLEMS_LIST);
    expect(uploadEntryShape(DROPOUT_COPY)).toBe(ENTRY_SHAPE.WHEN_ALONE);
    expect(uploadEntryShape("upload:\n  errors: {}\n")).toBe(
      ENTRY_SHAPE.WHEN_ALONE,
    );
  });

  it("gives the entry itself as the wording of a subheading and body entry", () => {
    const entry = { subheading: "S", body: "{ref} is wrong.", bodySeveral: "B" };
    expect(uploadEntryCopy(entry)).toEqual({
      shape: ENTRY_SHAPE.BODY,
      alone: "list",
      single: entry,
      list: entry,
    });
  });
});

describe("codesWithNoRefSource", () => {
  let dir;
  const ERRORS = `export const ERROR_CODES = Object.freeze({
  BARE: 'BARE',
  LAYERED: 'LAYERED',
  SAMPLED: 'SAMPLED',
  OPAQUE: 'OPAQUE',
  HELPER: 'HELPER',
  MIXED: 'MIXED',
  DECLARED: 'DECLARED',
  VALUES_ONLY: 'VALUES_ONLY',
  REGEX: 'REGEX',
  COMMENTED: 'COMMENTED',
  QUOTED: 'QUOTED',
  UNUSED: 'UNUSED'
})
`;

  beforeAll(() => {
    dir = scratchDir();
    dir.write("backend/src/validation/geopackage/errors.js", ERRORS);
    dir.write(
      "backend/src/check.js",
      `import { ERROR_CODES, makeError } from './validation/geopackage/errors.js'
export const errors = [
  makeError(ERROR_CODES.BARE, 'A message, (with brackets), and commas'),
  makeError(
    ERROR_CODES.LAYERED,
    \`Layer "\${name}" is wrong, it's \${fn(a, b)}\`,
    { layer: name }
  ),
  makeError(ERROR_CODES.SAMPLED, 'Sampled', { count, sample }),
  makeError(ERROR_CODES.OPAQUE, 'Built elsewhere', payload),
  collated(ERROR_CODES.HELPER, 'Helper', rows),
  makeError(ERROR_CODES.MIXED, 'One way'),
  makeError(ERROR_CODES.MIXED, 'Another', { ...rest }),
  makeError(ERROR_CODES.DECLARED, 'Declared'),
  makeError(ERROR_CODES.VALUES_ONLY, 'Area', { areaSqM: 1, 'reason': x, }),
  // A regular expression's brace and quote must not hide the layer.
  makeError(ERROR_CODES.REGEX, 'm', { reason: /\\}'/.source, layer }),
  // Named again in a comment, ERROR_CODES.COMMENTED, which is no use of it.
  makeError(ERROR_CODES.COMMENTED, 'Commented'),
  /* ERROR_CODES.COMMENTED, ERROR_CODES.QUOTED */
  makeError(ERROR_CODES.QUOTED, 'See ERROR_CODES.QUOTED'),
  makeError(ERROR_CODES.QUOTED, "ERROR_CODES.QUOTED"),
  /ERROR_CODES.QUOTED/.test(x),
]
`,
    );
  });

  afterAll(() => dir.remove());

  it("names only the codes every use of which sends nothing to name", () => {
    const codes = Object.fromEntries(
      [...ERRORS.matchAll(/^ {2}([A-Z_]+):/gm)].map(([, code]) => [code, {}]),
    );
    const details = { DECLARED: { values: ["table"] } };
    expect(
      [...codesWithNoRefSource(path.join(dir.root, "backend"), codes, details)].sort(),
    ).toEqual(["BARE", "COMMENTED", "QUOTED", "VALUES_ONLY"]);
  });
});

describe("the copy file's document-level facts", () => {
  const facts = (extra) => ({ codes: {}, ...extra });
  const FILE = "src/server/error-file/dropout-copy.yaml";

  it("reports a copy file appearing as drift, with no code changed", () => {
    expect(
      diffFacts(facts({ entryShape: "problems-list" }), facts({ entryShape: "body" }))
        .documentChanged,
    ).toEqual(["entryShape"]);
    const diff = diffFacts(
      facts({ copyFile: null, missingFromCopyFile: null }),
      facts({ copyFile: FILE, missingFromCopyFile: [] }),
    );
    expect(diff.changed).toEqual([]);
    expect(diff.documentChanged).toEqual(["copyFile", "missingFromCopyFile"]);
  });

  it("reports a change to the codes missing from the copy file as drift", () => {
    const diff = diffFacts(
      facts({ copyFile: FILE, missingFromCopyFile: [] }),
      facts({ copyFile: FILE, missingFromCopyFile: ["NEW_CODE"] }),
    );
    expect(diff.documentChanged).toEqual(["missingFromCopyFile"]);
  });

  it("reports no drift when neither changes", () => {
    const same = facts({ copyFile: FILE, missingFromCopyFile: [] });
    expect(diffFacts(same, same).documentChanged).toEqual([]);
  });

  it("leaves edit rules out of the codes missing from the copy file", () => {
    expect(
      missingFromCopyFile(
        ["UPLOAD_CODE", "EDIT_CODE", "COVERED"],
        new Set(["COVERED"]),
        new Set(["EDIT_CODE"]),
      ),
    ).toEqual(["UPLOAD_CODE"]);
  });
});

describe("copyStatusFromCopyFile's layouts", () => {
  it("reads error-text.yaml's upload section, and its edit section's codes", () => {
    const sets = copyStatusFromCopyFile(
      "upload:\n  errors:\n    UP:\n      whenAlone: catch-all\nedit:\n  ED: placeholder\n",
    );
    expect([...sets.inCopyFile]).toEqual(["UP"]);
    expect([...sets.inEditSection]).toEqual(["ED"]);
  });

  it("reads the older dropout-copy.yaml, which has no edit section", () => {
    const sets = copyStatusFromCopyFile(
      "errors:\n  UP:\n    whenAlone: catch-all\n",
    );
    expect([...sets.inCopyFile]).toEqual(["UP"]);
    expect(sets.inEditSection).toBeNull();
  });
});

describe("hasWordingField", () => {
  it("finds an entry with a wording field", () => {
    expect(
      hasWordingField("edit:\n  CODE:\n    wording: none\nforms: {}\n"),
    ).toBe(true);
  });

  it("finds the field documented in the header, with no entry using it", () => {
    expect(
      hasWordingField(
        "#   wording: none      it has no words of its own yet\nedit: {}\n",
      ),
    ).toBe(true);
  });

  it("finds neither in an older file, which wrote placeholder", () => {
    expect(hasWordingField("edit:\n  CODE: placeholder\n")).toBe(false);
  });
});

describe("copyStatusFromCopyFile's whenAlone", () => {
  const status = (whenAlone) =>
    copyStatusFromCopyFile(`errors:\n  CODE:\n    whenAlone: ${whenAlone}\n`);

  it("does not count a blank whenAlone as copy of its own", () => {
    const sets = status("");
    expect(sets.dedicated.has("CODE")).toBe(false);
    expect(sets.unrecognised).toEqual(["CODE"]);
  });

  it("names a whenAlone it does not recognise", () => {
    expect(status("lsit").unrecognised).toEqual(["CODE"]);
  });

  it.each(["file-problem", "service-problem"])(
    "counts %s, a shared fallback, as the catch-all",
    (whenAlone) => {
      const sets = status(whenAlone);
      expect(copyStatus("CODE", sets)).toBe("catch-all");
    },
  );

  it.each([
    "list",
    "placeholder",
    "catch-all",
    "file-problem",
    "service-problem",
    "{ title: T, body: B }",
  ])("recognises %s", (whenAlone) => {
    expect(status(whenAlone).unrecognised).toEqual([]);
  });
});
