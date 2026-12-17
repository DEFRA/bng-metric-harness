## Uploading every example file

`npm run test:uploads` uploads every example GeoPackage in `example-files/`
through the backend's own upload code, and fails if the service accepts a file
it should refuse, or refuses one it should accept. CI runs it on every pull
request to this repo and to the backend, against the backend code in that pull
request, so an unexpected change in what the service accepts is seen on the
change that made it.

```sh
npm run install:be      # once: the test runs the backend checked out beside the harness
npm run test:uploads    # every example file
```

`BNG_BACKEND_DIR` names another backend checkout, such as a worktree of a
backend branch. Without an installed backend the upload tests skip, unless
`REQUIRE_BACKEND=true`, as CI sets, when they fail instead.

### What each file should do

**The folder a file is in says whether it should be accepted.** The corpus is
in the BNG Service template, in `example-files/service-template/`, beside the
legacy files in `example-files/legacy-template/`, which the service must
refuse:

| Folder | Should be |
| --- | --- |
| `valid/` | accepted |
| `incomplete/` | accepted, with the features it is named for saved Incomplete |
| `spatial-problems/`, `invalid-schema/`, `empty-layer/`, `attribute-problems/`, `malformed/`, `filename-problems/`, `lineage-problems/`, `version-problems/` | refused |
| `legacy-template/` | refused: the service takes only the BNG Service template |
| `bng-500/` | not uploaded: real survey data, accepted or refused as the site happens to be |
| `permutations/` | not uploaded: the scenario corpus, which `npm run compare:metric` uploads and compares with the metric |

A folder not in this table fails the test, so a new folder cannot be left out
of it unnoticed. A file added to one of these folders is tested from then on.

`scripts/example-uploads/expectations.mjs` holds the table. **The folder is
the whole answer**: there are no exceptions. A file the service accepts, such
as a baseline with no hedgerows, is in `valid/` or `incomplete/`, however
unusual it is; a file in a folder of problems is refused.

A flaw the service does not refuse yet has no file until it does. The BNG
Service template's README lists it under Gaps, from `GAPS` in
`scripts/service-template/recipes.mjs`. Once the backend change that refuses
it has merged, add the file to the folder of problems in a harness change.
Irreplaceable habitats went this way: the files in
`service-template/attribute-problems/` that hold one were added once the
backend refused them. The backend runs this test at harness
`main`, so the order matters: a file added first would fail every backend
pull request until the backend refused it.

The BNG Service template's README writes an Expected cell for every file
from the recipes. A test holds each cell to the file's folder, so a recipe
whose Expected cell says accepted cannot sit in a folder of problems.

### How a file is uploaded

As a user uploads it, at the endpoint its name says:

- A BNG Service template file holds both stages, so it goes to the baseline
  upload and then, onto the project that left, to the post-intervention
  upload. A baseline-stage file (`…-baseline.gpkg`) goes to the baseline upload
  only.
- A legacy file holds one stage, named by its filename: a baseline file goes
  to the baseline upload, and a post-intervention file
  (`Post-intervention - …`) to the post-intervention upload, where the service
  refuses it.

Each upload runs the backend's checks in the validate route's order: first the
upload's metadata, the filename included (the route's own
`habitatDataSchema`), then `importUploadFile`: the format gate, the geometry and
data-quality checks, and the documents the save would write (see
[Comparing the service with the metric](compare-metric.md)). It needs no S3,
CDP Uploader, worker pool or database.

A file is accepted when every upload is. If the service throws, that is a
wrong result whatever the file expects.

### What a failure says

Each file is a test of its own, named by its path under `example-files/`. A
wrong result fails that test with the file, whether it should have been
accepted or refused, and what happened, with the upload that refused it and
its error codes:

```
service-template/valid/default-site.gpkg should have been accepted, and was refused at the baseline upload with GPKG_RLB_TOO_MANY_POLYGONS
```

In CI, the same goes to the run's job summary: a count, then a table of every
wrong result.

### Files kept for what they save

The test above only checks that a file is accepted or refused. A few files are
there for what the service saves from them, so a test of their own, in the same
folder, checks that too:

- `orange-flags.test.mjs`: `service-template/valid/no-flags.gpkg` and
  `no-flags-baseline.gpkg` save no orange flag on any feature, in either
  stage, and `watercourse-footprint-baseline.gpkg` saves the flags its README
  row lists. `every-orange-flag.gpkg` saves exactly the flags its README row
  lists on each post-intervention habitat, FLAG1 to FLAG10 between them, and
  none on a Retained one. A change to the flag rules that gave `no-flags.gpkg`
  a flag, or moved one in `every-orange-flag.gpkg`, fails here, rather than
  leaving a file whose name or README row is wrong.
- `version-parity.test.mjs`: `service-template/valid/default-site.gpkg`, the
  default site in template version 1.1, and
  `service-template/valid/default-site-version-1-0.gpkg`, the same site in
  1.0, whose post-intervention rows repeat their parent's baseline values,
  leave the same project: every value, unit and flag (BMD-1255). Only the
  ids, the import times, the version each records and the row's own columns
  the project echoes may differ, and a Newly Planted tree's baseline may read
  "N/A" in 1.0 where 1.1 leaves it blank.
- `irreplaceable-habitat-and-tree.test.mjs`: the file holding an irreplaceable
  area habitat and tree is refused with one error that names both.
- `watercourse-enhancement-unit-loss.test.mjs`:
  `service-template/valid/watercourse-enhancement-unit-loss.gpkg` saves its
  Enhanced R006 Complete, with fewer units than its baseline (0.69 against
  0.77, as its README row says), and marks an enhancement unit loss on R006
  and on no other watercourse, the Enhanced R004 included, which gains units
  (0.87 against 0.66) at its baseline's encroachment. A watercourse saved with
  no `enhancementUnitLoss` fails it.
- `watercourse-encroachment-no-advance.test.mjs`:
  `service-template/valid/degrade-watercourse-encroachment-no-advance.gpkg`
  saves its Created R004, a watercourse whose only change is more encroachment,
  with years in advance and delay of 0 where the file leaves both blank, and
  saves it Complete, with units (BMD-1207). The file was in `incomplete/` until
  then; both folders expect "accepted", so only this test fails if the blank
  is saved as null again.

### Where it runs in CI

In its own workflow, **Example file uploads**
(`.github/workflows/example-file-uploads.yml`), as one check, `Upload every
example file`. It runs on this repo's pull requests (against the backend branch
of the same name if there is one, otherwise the backend's `main`), merge
groups and pushes to `main`. The backend calls it (`workflow_call`) with the
commit under test on each of its pull requests, merge groups and pushes to
`main`, from its own `example-file-uploads.yml`, so a pull request there is
checked against its own code. A wrong result fails the check.

The backend calls the workflow at this repo's `main`, so a change to the test
reaches the backend's pull requests once it merges here.

The check is required on `main` in both repos, so a wrong result blocks the
merge. It runs in the merge queue as well as on the pull request, so it is
checked again against the merged code. The rulesets on `main` set this, in
each repo's settings rather than here. The check is named after the job that
runs it:

| Repo | Required check |
| --- | --- |
| bng-metric-harness | `Upload every example file` |
| bng-metric-backend | `Upload every example file / Upload every example file` (the backend's job, then the harness job it calls) |

Since the backend runs this test at harness `main`, a harness change that the
backend's `main` fails would block every backend pull request. A harness pull
request runs against the backend's `main` (or the branch of the same name)
before it merges, so that is caught first.

The backend is checked out and installed by
`.github/actions/check-out-backend`, which the metric comparison uses too.
