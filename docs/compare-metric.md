## Comparing the service with the metric

`npm run compare:metric` checks the service's figures against the Statutory
Biodiversity Metric's own answers for the same site (BMD-1036). Every scenario
in the scenario corpus is imported through the backend's upload pipeline. What
the service computes is then compared, figure by figure, with what
the recalculated metric workbook computes for the same GeoPackage pair.

```sh
npm run compare:metric                           # the whole corpus
npm run compare:metric -- --only trading-rules   # a purpose, or scenario ids
npm run compare:metric -- --exclude invalid-interventions   # all but these
npm run compare:metric -- --corpus ~/my-test-spreadsheets   # any folder of scenarios
npm run compare:metric -- --service-template     # the BNG Service template's corpus
```

**One template per run.** The backend reads one template or the other, as its
service-template flag (`SERVICE_TEMPLATE_ENABLED`) says, so a run compares
one. By default it compares the legacy scenarios in
`example-files/permutations/`, with the flag off whatever the shell says. With
`--service-template` it compares the BNG Service template's, in
`example-files/service-template/permutations/` (each scenario one GeoPackage
holding both stages, with its baseline-stage file and its workbook), with the
flag on, and writes its reports to `metric-comparison/service-template/`. A
scenario in the other template stops the run before anything is imported,
rather than being reported as refused.

Vertical area habitats (green walls and intertidal hard structures, BMD-1084)
exist only in the BNG Service template, so only that run compares them:
`vertical-area/every-retention` has a wall Retained (0.04 ha, or 400 m², as
the metric prices it), one Enhanced, one replaced by an IGGI and one Lost.

It runs the backend checked out beside this repo, in process, so the backend
needs `npm run install:be` first; `BNG_BACKEND_DIR` names another checkout (a
worktree of a backend branch, say). The report is written to
`metric-comparison/` in this repo:

| File | What it is |
| --- | --- |
| `report.html` | A short summary, in this order: the Met / Not met answers that differ from the metric, the values that differ for no known reason, the known causes of the rest, and what the service doesn't implement yet. Then each scenario, which opens to its full list of differences. Values are shown to 4 decimal places with their unit, and each difference is the service's value less the metric's, in the same unit |
| `report.xlsx` | Every difference at full precision: a summary sheet, a guide to the units and columns, then one row per scenario, per difference and per figure not implemented, each with a frozen, filterable header and real numbers to sort by |
| `report.md` | The same, as Markdown |
| `summary.md` | The report without each scenario's detail (the CI job summary) |
| `report.json` | Every result, for tooling |

**Every value names its unit.** Each discrepancy carries its unit: habitat, hedgerow or watercourse units, % of baseline units for a net change, or Met / Not met for a verdict. A difference is in the same unit, except that two percentages differ by percentage points. Each per-feature row also gives the size the feature was priced on by each side, in ha or km, and the metric's strategic significance multiplier. Both reports open with a guide to every unit and column; in the spreadsheet it is the *Guide* sheet.

**It singles out what nothing explains.** Every difference is reported, and
the reports lead with the *unexplained* ones. With `--fail-on-unexplained`, an
unexplained difference also makes the command exit non-zero, after the reports
are written. CI passes that flag; see
[What fails the build](#what-fails-the-build). A scenario the service throws an
error on is reported too, as *Import failed in the service* with the error,
and the run carries on with the rest: a crash in the service is a finding like
any other, and is unexplained.

### What is compared

| What | Figures |
| --- | --- |
| Unit calculations per feature | Each feature's baseline, retained, enhanced and created units, matched by reference (A-1 to C-3 in the workbook) |
| Unit totals | Baseline, post-intervention and net change, for each module |
| Net gain | Net change (%) and the 10% verdict, for each module the site has |
| Trading rules figures | Each habitat's net change, the Medium broad habitat totals, Medium surplus and deficit, Low net change and the cumulative figure (area and watercourse) |
| Trading rules statuses | Met / Not met for each distinctiveness band |

**The comparison allows only floating-point noise.** Two numbers match when
they differ by less than 1e-12 of the metric's value, or by less than 1e-12
where the metric's value is zero (`TOLERANCE` in
`bng-library/metric-compare`). It is not sized by what could change a
project's outcome: a difference too small for that, such as pricing a size
rounded to the whole square metre, is still the service calculating
differently, so it is a discrepancy. What the tolerance clears is noise: the engine and the spreadsheet add up the same
figures in a different order, so a total can differ in its 14th significant
figure. On the corpus that noise is at most about 1e-13 of the value. Met /
Not met answers must be equal. A match that is not exact is counted in the
report and listed, with its difference, in `report.json`. Every discrepancy is
reported with both values, the difference (service less metric), and that
difference as a share of the metric's value.

**What the service does not do yet** is reported separately from the
discrepancies, with the metric's value. These are the hedgerow trading
statuses, and the Very High and High trading band statuses. Once the service
produces one of those figures, it is compared like any other.

**Known causes.** A feature's units are its size times its multipliers. So
where the service's figure is exactly the metric's rescaled to the service's
size, or with a multiplier the service does not apply divided out, the report
names the cause. The discrepancy still counts, but the ones with no explanation
stand out.

### Where each part lives

```mermaid
flowchart LR
  subgraph harness[bng-metric-harness]
    gen["npm run generate:scenarios<br>GeoPackages + workbooks,<br>recalculated with LibreOffice"]
    corpus["example-files/permutations<br>GeoPackage pairs + workbooks<br>saved with their answers"]
    import["importGeoPackagePair<br>the backend's upload pipeline,<br>in process"]
    cli["npm run compare:metric<br>report.html / .xlsx / .md / .json"]
    ci["CI: pull requests; main on each merge,<br>thrice a weekday and on each backend<br>publish, with the engine pinned and<br>at library main; library pull<br>requests with their engine"]
  end
  subgraph library[bng-library]
    reader["workbook-writer<br>readMetricResults: headline,<br>per-feature units, trading figures"]
    compare["metric-compare<br>figures, comparison,<br>service gaps, causes, report"]
  end
  subgraph backend[bng-metric-backend]
    pipeline["upload pipeline<br>validation, extraction,<br>enrichment, schema"]
  end
  gen --> reader
  reader --> corpus
  pipeline --> import
  corpus --> import --> compare
  compare --> cli --> ci
```

- **The metric's answers.** `generate:scenarios` (this repo) writes each
  scenario's workbook, recalculates it with LibreOffice and saves it with its
  calculated values in. The save is normalised, so the same workbook saved
  twice gives the same bytes and Excel has nothing to repair. The comparison
  reads the answers straight from the workbook, with bng-library's own reader:
  the headline figures, every feature's units (with the size and strategic
  significance multiplier they were priced on), and the trading summaries'
  figures. It needs neither LibreOffice nor the Defra template. Hand-built corpora need no manifest; generated import-cleansing cases also use the explicit attribute assertions described below.
- **The scenarios.** They're any folder of files named
  `<name>-baseline.gpkg`, `<name>-post-intervention.gpkg` and `<name>.xlsx`, side
  by side, including hand-built test spreadsheets, not just generated ones.
  - **Values.** A workbook saved from Excel carries its values and is read as
    it is. One saved with formulas only is recalculated first when LibreOffice
    is installed; otherwise it's reported as unreadable.
  - **Feature references.** A hand-built workbook compares feature by feature
    only where its rows' references match the GeoPackages' feature references.
    Totals, net gain and trading are compared regardless.
- **Where the committed scenarios live.** They're only in this repo's
  `example-files/permutations/`, each GeoPackage pair beside its workbook, and
  `example-files/service-template/permutations/` for the BNG Service template.
  Neither the library nor the backend carries a copy, so no library consumer
  pulls in test data. `--corpus` names another folder.
- **The comparison.** bng-library's `metric-compare` turns each side into
  comparable figures and compares them.
- **The service's answers.** `importGeoPackagePair`
  (`scripts/metric-comparison/`) uploads the pair as a user does, the
  baseline file and then the post-intervention file, each through the
  backend's `importUploadFile`, without S3, the worker pool or a database.
  That one function is the format gate, the GEOS geometry checks, the
  data-quality checks, then `buildUploadDocuments` (feature IDs, sizing,
  extraction, enrichment and the schema) and the project the write leaves
  stored. `buildUploadDocuments` is also what the upload route calls before it
  persists, so the harness re-creates none of the route's steps and cannot
  fall out of step with them. It is the backend's own code: it is imported
  from the backend checkout, and resolves its dependencies, the engine
  included, from the backend's `node_modules` at the version the backend
  pins. Nothing is copied, so the comparison measures what the service would
  deploy. It returns the body `GET /projects/{id}` would return. The whole
  corpus runs in a few seconds.
  - **It saves the baseline the service saves.** A legacy post-intervention
    upload replaces the project's baseline with one rebuilt from the file's
    own `Baseline …` columns (BMD-1056): `Created` rows are left out, and a
    `Lost` row is kept as the baseline loss, its proposed habitat its Created
    replacement. A file that derives no area habitats, or has a Retained or
    Enhanced row with no Baseline type, is refused
    (`NO_DERIVED_BASELINE_HABITATS`, `BASELINE_TYPE_MISSING`). So a parcel a
    real upload drops from the baseline is dropped here too, and the
    comparison sees it.
  - **Nothing is really uploaded.** The files are read from disk and handed
    straight to that code. There is no HTTP request to the Hapi server, so no
    authentication or route validation; no CDP Uploader, so no S3 and no virus
    scan; no worker pool, so the geometry checks run on the calling thread
    (`inThread`); and no database, so nothing is persisted, though each
    document passes the schema check a write makes. The comparison tests what
    the service calculates from a file, not the upload journey. The journey
    tests (bng-metric-journey-tests) drive that journey through the CDP
    Uploader against a running stack.
  - The backend exports what the import calls (`importUploadFile` and
    `toProjectResponse`). A backend that predates them fails with a message
    saying so.
  - **Without an installed backend** the command stops with a pointer to
    `npm run bootstrap` and `npm run install:be`, and the comparison's tests
    (`tests/scripts/metric-comparison/`) skip.

### Cleansed import expectations

For BMD-1060 timing cases, `manifest.json` declares `expectedImport`: the service
must accept the file and save the exact timing values and status on the named
features. Retained timing is redundant and must save as null. Lost area
replacements follow Created rules: valid timing is retained (for example,
H002's advance 4 / delay 0), while conflicting positive values are both nulled.
Missing required timing or a conflict leaves Created/Enhanced rows, including
Lost area replacements, Incomplete with null units. Lost linear features and
trees must remain absent from PI, as in the existing importer. A rejection,
missing/duplicate feature, an unexpected timing value, or zero instead of a
required null fails the comparison before any numerical checks. Malformed contracts, missing PI
files and directories used as files also fail. A full run additionally rejects
contracts whose PI file does not belong to a discovered scenario (a complete
GeoPackage pair and workbook). Runs filtered by `--only` allow contracts for unselected
scenarios; their referenced files must still exist. A run with `--exclude`
alone still checks every contract, since an excluded scenario is still
discovered.

The corresponding workbook is recalculated from independently prepared expected
inputs. Valid Lost area timing is used for its Created replacement calculation;
Retained rows receive no timing credit. Because the workbook treats blank timing
as zero, a Created/Enhanced row with incomplete timing, including a Lost area
replacement, is left unpriced by blanking its required condition in the workbook
projection. Raw GeoPackages retain the entered values. After the attribute
assertions pass, every feature unit, total and trading figure is compared
normally. No new entries are added to `VALIDATION_GAPS` or `INCOMPLETE_FEATURES`.
The JSON result retains `rawInvalidData` and the contract even when the cleansed
scenario matches.

The comparison's baseline is the one the service saves: rebuilt from the
post-intervention file, as the upload route rebuilds it. Database persistence is
not tested; backend integration tests cover that. A generated area replacement
is written `Lost`, as a user's legacy file records it, never `Created`: a
`Created` row has no baseline habitat, so its parcel's loss would drop out of
the saved baseline while the workbook still counted it.

### Why it lives in the harness

The figures under test come from three repos: the scenarios and the metric's
answers here, the engine in bng-library, and the extraction and enrichment in
the backend. The harness is where the three already meet, with the scenarios
committed and the siblings checked out beside it, so the comparison lives here
and imports the backend rather than the backend fetching the scenarios. The
backend keeps only the few exports the import needs.

All of it is `metric-comparison.yml`, a workflow of its own, so nothing it
does can skip the Sonar scan in `check-pull-request.yml`.

- **Every pull request** here checks the backend out beside the harness,
  installs it, and runs `npm run compare:metric -- --fail-on-unexplained`. A
  pull request whose branch also exists in the backend uses that branch, so a
  scenario change here and a backend change can be tested together before
  either is merged. Otherwise, it's the backend's `main`. The summary goes on
  the job summary. The full report (`report.html` and `report.xlsx`) goes in
  the `metric-comparison-library-pinned` artifact (`-main` for the other
  leg, below).
- **Every merge group** in this repo's merge queue runs as a pull request
  does, against the backend's `main`, since a merge group has no branch name
  to match. So a harness change that needs a backend branch passes only once
  that branch is merged. The trigger is what lets the check
  (`Compare the service with the metric (library pinned)`) be a required one
  on this repo's `main` ruleset.
- **On `main`, with the engine tried twice.** The backend pins bng-library
  to a commit, so a library change reaches the service, and the comparison,
  only when that pin moves. So on `main` the comparison runs as two legs, one
  job each, named by the engine they use:
  - **library pinned**: the engine at the backend's pin, which is what the
    service deploys. A failure is a regression in the service.
  - **library main**: the same backend with the engine swapped, in its
    `node_modules`, for bng-library's `main` (`npm install --no-save`, so
    the backend's lockfile is untouched). A failure is a library change that
    would regress the service when the backend next repins, caught before it
    does. Pull requests and merge groups don't run this leg: a library
    change the backend hasn't adopted shouldn't block a change here.

  The harness's own bng-library pin, the comparator and workbook reader, is
  the measuring instrument and stays as it is on both legs. The frontend
  plays no part, so it isn't watched.
- **Whenever it runs.** The workflow runs on each harness merge, three times
  each weekday (07:17, 12:17 and 15:17 UTC) to pick up library merges within
  a few hours, and by hand from the Actions tab. The comparison takes
  seconds, so it runs every time, whether or not anything has changed; each
  job's summary names the backend commit and engine it compared. To see a
  backend branch's report, run it locally with `BNG_BACKEND_DIR`, or open a
  harness pull request from a branch of the same name.
- **On each backend pull request, and again on its publish.** The backend's
  own `metric-comparison.yml` calls this workflow (`workflow_call`) with the
  commit to test: on each backend pull request, the branch's head, with the
  pinned leg only, so a backend change is checked against the metric before
  it is merged; on each merge group in its merge queue, the queue's merge
  commit, again with the pinned leg only, so the check can be made a required
  one on the backend's `main` ruleset (its name there is
  `Compare the service with the metric / Compare the service with the metric (library pinned)`);
  and on each push to its `main`, the pushed commit, with both
  legs, so a regression is seen with the publish rather than on the next
  scheduled run. Those runs, with their summaries and report artifacts, are
  in the backend's Actions tab, not this repo's. The backend is public and
  so is this repo, so the call needs no token. When called, the workflow
  checks this repo out at `main` by name, since a called workflow's
  checkout, ref and sha are the caller's.
- **On each bng-library pull request and merge group.** The library's own
  `metric-comparison.yml` calls this workflow with `library-sha`, the library
  commit to test: the pull request's head, or the queue's merge commit. That
  runs one leg, **library candidate** (artifact
  `metric-comparison-library-candidate`): the backend, with the engine
  swapped for that commit, as the main leg does for bng-library's `main`. For
  a pull request the backend is the branch of the same name if there is one,
  otherwise its `main`; for a merge group it is always the backend's `main`,
  since a merge group has no head branch to match. So a library change that
  needs a paired backend branch passes in the library's queue only once that
  branch is merged: merge the backend change first, pinned to the library
  pull request's head commit. Once the library pull request merges, repin
  the backend to the library's merge commit on `main`; until then it depends
  on a commit that's only on the pull request. A library change that would regress the service is
  caught before it merges, not when the backend next repins. Its check there
  is
  `Compare the service with the metric / Compare the service with the metric (library candidate)`.
- An unexplained difference fails the job, and so the workflow; so does a
  comparison that cannot run (a failed clone or install, or a backend that
  predates its exports). The Sonar scan is in another workflow and still runs.
  Unexplained differences lead the job summary: see below.
- `npm run test:scripts` checks that the comparison itself runs, and the rules
  for what is explained (`tests/scripts/metric-comparison/unexplained.test.mjs`).
- bng-library's own CI tests the comparator, the workbook reader and the
  reports.

### What fails the build

Any unexplained difference. CI runs
`npm run compare:metric -- --fail-on-unexplained`, which writes the reports and
then exits 1 if anything is unexplained. Locally, pass the same flag to see
whether a run would pass.

CI runs the BNG Service template's comparison in a job of its own, beside the
legacy one, each with its own summary, artifact and check:
`Compare the service with the metric, legacy template (library pinned)` (artifact
`metric-comparison-library-pinned`) and
`Compare the service with the metric, BNG Service template (library pinned)`
(artifact `metric-comparison-service-template-library-pinned`), with `main`
or `candidate` in place of `pinned` for the other legs. Every difference the
BNG Service template's run finds is explained, so both gate (BMD-1087).

A ruleset requires neither job. It requires the gate job,
`Compare the service with the metric (library pinned)` (`(library candidate)`
when bng-library calls the workflow), which passes only when every template's
job passed. That is the name the one comparison job had before the templates
were split, so the backend's and bng-library's rulesets did not change, and
retiring the legacy template (BMD-1097) changes only the workflow. Outside a
pull request, a merge group or a library call the gate covers every leg and
is named `(library all)`.

```sh
npm run compare:metric -- --service-template --fail-on-unexplained
```

It compares every scenario, so one added later is compared without anyone
listing it: today 77. The 52 valid ones all match the metric. The
service reads individual trees from the template since BMD-1172, so the 22
scenarios that have trees match too: Retained, Enhanced and newly planted
trees, linked to a parent or not, every size class in both settings
(`trees/size-and-setting`), a tree whose condition gets worse, recorded as
lost and created again (`intervention/tree-condition-lowered`, BMD-1184), and
trees felled with nothing in their place
(`trading-rules/trading-lost-trees`). Each tree point is one tree: the
template has no Count column, and the service reads none, so a tree is kept
or felled whole and no scenario has a point standing for several trees (the
legacy `trees-count-above-one` scenario does).

Four scenarios hold habitats that get worse, as only the BNG Service
template records them: the copied row kept, linked to its baseline feature,
and set to Created in its own type. Each is drawn as `generate:gpkg --worse`
draws it, by the scenario's `worseHabitats` and `siteChanges`
(bng-library's catalogue), and they match the metric:

- `intervention/area-degraded`: an area habitat and a vertical area habitat
  in a lower condition, 30+ years in advance, and a parcel split into a
  Retained part and a worse Created part;
- `intervention/hedgerow-degraded`: a hedgerow in a lower condition, and
  one that gets worse in part;
- `intervention/watercourse-degraded`: a watercourse whose encroachment
  alone gets worse, 10 years in advance, and one in a lower condition;
- `intervention/watercourse-realigned-and-shorter`: a re-meandered
  watercourse, Enhanced by Realignment onto a longer route, and one kept
  Retained but shorter, which loses the rest of its length.

Four more show how a re-meandered watercourse is counted (BMD-1212). The
metric records the total enhanced length of a re-meandered channel and no
loss of length (user guide, section 7, Watercourse enhancement). Each is a
100 m Moderate ditch, R003, enhanced to Good, and each matches the metric:

- `intervention/watercourse-remeandered`: re-meandered onto a 130 m route,
  Enhanced by Realignment: priced on 130 m against the parent's 100 m, with
  nothing lost;
- `intervention/watercourse-remeandered-standard`: the same, recorded as a
  Standard Enhancement, with the same units, as the Enhancement Type plays
  no part in them;
- `intervention/watercourse-remeandered-split`: 40 m kept Retained and the
  rest re-meandered into 90 m. The metric refuses one baseline row both
  retained and enhanced ("Split retained and enhanced into separate entries
  ▲"), so the workbook splits it into a 40 m retained section and a 60 m
  section enhanced to 90 m, and the service prices the Enhanced part
  against the 60 m its Retained part leaves. A backend from before that
  (bng-metric-backend#666), which priced it against the whole 100 m, differs
  from the metric here by +0.0319 units;
- `intervention/watercourse-enhanced-shorter`: Enhanced onto an 80 m line,
  which loses the other 20 m.

The metric books the Retained part of a split feature on its baseline
row, so the comparison counts the service's Retained parts of one baseline
feature (H003a) under that feature's ref (H003), summed. A watercourse the
workbook splits into sections (`R003 (section 1)`, `R003 (section 2)`) is
read back as one feature under its parent's ref, its units and sizes summed.

Of the 25 invalid scenarios, the service refuses five (each enhances a
baseline it cannot enhance at all) and accepts the other 20, each explained,
against the BNG Service file, in `unexplained.mjs`:

- 19 in `SERVICE_TEMPLATE_INCOMPLETE_FEATURES`. The service saves the invalid
  feature Incomplete with null units, where the metric prices nothing, and
  every other figure matches: the BMD-820 enhancements, the enhancement with
  no proposed condition or strategic significance (`invalid-data-incomplete`),
  a creation given both an advance and a delay (`invalid-area-advance-and-delay`,
  `invalid-tree-advance-and-delay`; the legacy corpus asserts these through
  its manifest's import contracts, which read the legacy layout only), and a
  Bramble scrub given a condition other than Condition Assessment N/A (the
  two `condition-na-not-possible` scenarios), whose condition the service
  drops.
- 1 in `SERVICE_TEMPLATE_VALIDATION_GAPS`:
  `invalid-watercourse-encroachment-worsened`, an enhancement whose
  encroachment gets worse. The service saves it Complete, where the metric
  shows *Check Data*; it checks worse encroachment only on a Created row.
  BMD-1073 is to refuse it.

`scripts/metric-comparison/unexplained.mjs` decides which differences have a
known explanation. What a user sees as a result of each kind of known
difference, and why, is in
[Differences from the metric](differences-from-the-metric.md). A difference is
explained when:

| Difference | Explained when |
| --- | --- |
| A feature's units | Every cause bng-library finds for it is one the service does not implement yet: today, strategic significance. *Priced on a different size* explains nothing: the service has fixed it, so it would be a regression. |
| A unit total | Its module's feature units differ, all of them for a cause not implemented yet, and the total differs by exactly what those differences add up to: the baseline total by the baseline features' differences, the post-intervention total by the retained, enhanced and created features', and the net change by the second less the first. A total that moves further than its features do is unexplained, as is a differing total in a module whose features all match. |
| The net change percentage and net gain verdict | The module's totals all reconcile as above, and the service's percentage is the metric's recomputed on totals moved by that much. The verdict is explained only where that percentage differs, since the service's verdict follows from its percentage. |
| A trading rules figure or status | The module's totals all reconcile as above. The feature figures do not say which habitat or band a feature is in, so trading figures cannot yet be reconciled feature by feature; this is the weakest of the checks. |
| Any figure in a scenario built on invalid data that the service accepts | `VALIDATION_GAPS` names the scenario and the check the service does not make yet. The metric computes nothing meaningful for invalid rows. |
| A feature's units the metric has none for and the service prices at zero | `INCOMPLETE_FEATURES` names the scenario: the service accepts the feature by design and saves it Incomplete, with zero units: a blank or invalid strategic significance (BMD-1051), or an enhancement that breaks the enhancement rules, whose proposed attributes are nulled (BMD-820). Only those features are excused (*Saved Incomplete*); every other figure in the scenario is held to the rules above. |

Everything else is unexplained:
- a figure that differs for no known reason;
- a figure one side has and the other does not;
- a valid scenario the service refuses;
- an import that crashes;
- a workbook that cannot be read;
- an invalid scenario the service accepts with no entry in `VALIDATION_GAPS`
  or `INCOMPLETE_FEATURES`.

When the service starts refusing an invalid scenario, its `VALIDATION_GAPS` or
`INCOMPLETE_FEATURES` entry is reported as stale (a warning, not a failure), so
it can be removed.

The reports show the same thing for each invalid scenario the service accepts.
One in `INCOMPLETE_FEATURES` is ✅ *Accepted, saved Incomplete (by design)*,
one in `VALIDATION_GAPS` is ⚠️ *Accepted, validation not built yet*, each with
its entry's explanation. Only one that neither explains, or that has a
difference nothing explains, is ❌ *Accepted, though its data is invalid*.

Those two tables are for the legacy corpus. The BNG Service corpus reuses its
scenario ids, but its files differ, so `--service-template` uses its own
tables instead, `SERVICE_TEMPLATE_VALIDATION_GAPS` and
`SERVICE_TEMPLATE_INCOMPLETE_FEATURES`. An entry goes there only once it has
been checked against the BNG Service file, and says what that file holds.
Strategic significance should soon explain nothing. The corpus follows the
LNRS guidance (Low baselines; Low or High proposed values), and once
bng-metric-backend#439 (hedgerows read their proposed value) has merged, no
difference has that cause. bng-library should then stop treating it as *not
implemented yet*, so a strategic significance difference fails like any other.

The service deliberately departs from the metric on strategic significance in
two ways (BMD-1051), neither of which the corpus exercises: Medium (×1.10) is
not supported, and a created or enhanced feature whose Proposed Strategic
Significance is blank, Medium or otherwise not Low or High is saved with a
null value and zero units. A scenario with such a value would price at zero
where the metric prices normally. Neither can arise by accident: bng-library's
scenario catalogue (`src/permutations/catalogue.mjs`, `checkOverrideValue`)
rejects any `proposedStrategicSignificance` other than Low or High, so a
scenario pinning Medium fails to load, and the one blank
(`data-completeness/invalid-data-incomplete`) is excused, feature by feature,
in `INCOMPLETE_FEATURES`. Should either become a corpus case, it needs its own
cause, not the *Strategic significance not applied* one.

To accept a new kind of expected difference, explain it in `unexplained.mjs`
(or, for a feature's units, as a cause in bng-library's
`metric-compare/causes.mjs` with `notImplemented: true`). Do not record it as
an exception without a reason. bng-library's `knownDiscrepanciesFrom` and
`findRegressions` can also record a run's discrepancies and fail on any change
to them, if explained differences ever need pinning down too.

### Refreshing the corpus

After changing the scenario catalogue, the workbook reader, or the metric
template, regenerate it and commit the result here:

```sh
npm run lib:link                     # use the local bng-library
npm run generate:scenarios -- --format legacy --outdir example-files/permutations --seed 1
npm run compare:metric               # compares the new corpus at once

# The BNG Service template's corpus
npm run generate:scenarios -- --format bng-service --outdir example-files/service-template/permutations --seed 1
npm run compare:metric -- --service-template
```

### What the comparison finds

On the seed-1 corpus of 58 scenarios, against the backend's main on
2026-10-09 (with bng-metric-backend#426, sizes measured unrounded, and #439,
hedgerows read their proposed strategic significance), and on its main on
2026-10-12 with bng-metric-backend#477, the enhancement rules (BMD-820), and
on 2026-10-13 with the enhancement rules as revised (a culvert can no longer
stay a culvert, and every enhancement needs a time to target the metric does
not give as Not Possible), and on 2026-10-14 with a scenario for every
enhancement rule the corpus did not yet cover. The figures below are a snapshot
of that 2026-10-14 run; the corpus and the service have changed since, so a run
today reports different counts (one change is described after the list):

- **All 39 valid scenarios match the metric**, in every figure compared.
- `invalid-area-advance-and-delay` and `invalid-tree-advance-and-delay` are
  refused by the service, as expected.
- The other 17 scenarios built on invalid data are accepted by the service. They
  were reported as "Accepted, though its data is invalid"; the reports now give
  each one's reason instead, as described above. One is listed in
  `VALIDATION_GAPS`, because the service does not make the check:
  `invalid-watercourse-encroachment-worsened`. Sixteen are listed in
  `INCOMPLETE_FEATURES`, because the service accepts them by design:
  `invalid-data-incomplete`, and the fifteen enhancements that break the
  enhancement rules (BMD-820). These seventeen are the only scenarios with
  differing figures:
  - **`invalid-area-condition-reduced`**, **`invalid-area-no-enhancement`**,
    **`invalid-area-intertidal-no-enhancement`**,
    **`invalid-area-low-no-enhancement`**, **`invalid-area-trading-down`**,
    **`invalid-area-medium-condition-na-not-possible`**,
    **`invalid-area-low-condition-na-not-possible`**,
    **`invalid-area-low-not-possible`** and
    **`invalid-area-very-low-not-possible`** H001,
    **`invalid-hedgerow-condition-reduced`** HG001 to HG003,
    **`invalid-hedgerow-low-not-possible`**,
    **`invalid-hedgerow-medium-trading-down`** and
    **`invalid-hedgerow-very-low-enhanced`** HG001, and
    **`invalid-watercourse-culvert-enhanced`** and
    **`invalid-watercourse-medium-condition-reduced`** R001: the metric computes
    nothing for these enhancements, while the service nulls their proposed
    attributes and saves them Incomplete at zero units. Their other figures
    all match.
  - **`invalid-watercourse-encroachment-worsened`**: the metric reports *Check
    Data* and *N/A*, while the service computes its totals.
  - **`invalid-data-incomplete`** H004 to H006: the metric prices nothing for
    these enhancements with no proposed condition or strategic significance,
    while the service saves them Incomplete at zero units. Its other figures
    all match.
- 2,871 of 2,895 comparable figures match: 2,596 exactly and 275 within the
  tolerance. The 24 that differ are all in those seventeen scenarios.
- 291 figures are not implemented in the service yet: the hedgerow trading
  statuses, and the Very High and High trading band statuses.

Since that snapshot, with BMD-1182 (bng-metric-backend#544),
`invalid-hedgerow-very-low-enhanced` is refused by the service, as expected:
it enhances a Very Low hedgerow, a baseline the service cannot enhance at all,
so the file is refused rather than the enhancement nulled, and it has no entry
in `INCOMPLETE_FEATURES`. Five scenarios added since are refused the same way:
`invalid-area-medium-good-enhanced` and `invalid-tree-good-enhanced` (a Medium
area habitat or a tree in Good condition, AC1; the tree as
`TREE_NOT_ENHANCEABLE`, its own code since BMD-1172),
`invalid-hedgerow-medium-good-enhanced` (AC2),
`invalid-watercourse-medium-good-enhanced` (AC3) and
`invalid-hedgerow-low-good-no-medium-target` (AC5).
Two hedgerow moves the metric's G-6 allowed-moves table does not allow,
`invalid-hedgerow-bank-or-ditch-dropped` and
`invalid-hedgerow-medium-type-change`, start from a baseline that can still be
enhanced, so the service accepts them and saves HG001 Incomplete (BMD-820),
and `INCOMPLETE_FEATURES` explains both.
`metric-comparison.test.mjs` checks each import: the refusal's code, and
HG001's saved status, units and cleared proposed side.

How it got here:

| Was | Differences | What changed |
| --- | --- | --- |
| Sizes rounded before pricing | 488 per-feature, up to 0.005 units each | The service prices the measured size, unrounded, and the service and the workbooks both measure it with `bng-library/measure` (BMD-1042). The *Priced on a different size* cause is kept to name it if it comes back. |
| Floating-point noise in totals | 38 figures, up to about 1e-13 of the value | Figures match within a tolerance of 1e-12 of the metric's value (BMD-1042). |
| Baseline strategic significance | about 160 per-feature, and the totals and verdicts they flipped | The service prices every baseline at Low, as Defra's LNRS guidance requires; the corpus gave baselines High or Medium. It now follows the guidance (bng-library#68). |
| Hedgerows' proposed strategic significance | 18 per-feature | The service never read a hedgerow's Proposed Strategic Significance, so priced it at Low (bng-metric-backend#439). |
| A habitat the metric spells two ways | 2 trading figures | "Ruderal/ephemeral" and "Ruderal/Ephemeral" are matched as one habitat (bng-library#68). |

Until #439 merges, a run against the backend's `main` or #426 alone shows the
hedgerow differences, explained as *Strategic significance not applied*.

### BMD-1070: incomplete habitat calculations

See [the generator's incomplete-calculation policy](generate-scenarios.md#bmd-1070-incomplete-habitat-calculations)
for the independent workbook projection and its manifest records. The comparison
checks null units with Incomplete status for every baseline and PI feature before
applying any scenario explanations. Both repositories must include BMD-1070;
merge the harness companion before rerunning the backend workflow, which checks
out the harness's main branch. The harness PR's own workflow pairs matching
backend branch names while those changes are under review.
