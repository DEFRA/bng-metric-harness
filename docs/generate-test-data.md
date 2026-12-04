## Test data generation

The harness ships a script for producing realistic BNG GeoPackages — `.gpkg` files in the BNG Service QGIS template's format, or with `--format legacy` the Natural England statutory metric template — for testing uploads against the service and the prototype.

On a fresh clone, install dependencies first:

```sh
nvm use         # picks up the appropriate NodeJS version from the .nvmrc file
npm install     # installs dependencies required by the script.
```

Then:

```sh
npm run generate:gpkg                       # synthetic, ~50 habitats, default site
npm run generate:gpkg -- --size 100         # bigger fixture
npm run generate:gpkg -- --count 10         # ten different files in one run
```

Output goes to `test-data/` by default; override with `--outdir <dir>`. Each file is one GeoPackage in the [BNG Service template format](#the-bng-service-template-format), holding both stages. `--format legacy` writes the legacy Natural England layout instead: the five layers the prototype expects (Red Line Boundary, Habitats, Hedgerows, Rivers, Urban Trees), pre-validated against the prototype's `(habitat, condition)` lookup table so they upload cleanly.

### Synthetic legacy baseline / post-intervention pair (`--pair`)

In the legacy format, synthetic mode normally emits a single file carrying both
the baseline and the proposed state on every row. `--pair` splits that into the
two files the legacy service asks for, the same way legacy workbook mode does:

```sh
npm run generate:gpkg -- --format legacy --size 3 --pair
# → test-data/bng-test-data-baseline-<YYYYMMDD-HHMM-SS>.gpkg
# → test-data/bng-test-data-post-intervention-<YYYYMMDD-HHMM-SS>.gpkg
```

The post-intervention half is generated first and the baseline half is derived
from it by clearing the proposed columns, so the redline, the parcel partition
and every feature ref are identical across the pair by construction. Verify one
with `node scripts/check-gpkg-pair.mjs <baseline> <post-intervention>`.

### Pinning a habitat type (`--habitat`)

Synthetic habitats are drawn at random from the **inland** broad types, so
coastal and intertidal habitats never appear on their own. `--habitat` pins one
parcel to a named habitat, spelled `"<Broad habitat type> - <Habitat type>"`
exactly as the statutory metric spells it. It is repeatable — the Nth
`--habitat` pins the Nth parcel, and the remaining parcels stay randomised:

```sh
npm run generate:gpkg -- --format legacy --size 3 --pair \
  --habitat "Intertidal hard structures - Artificial hard structures with integrated greening of grey infrastructure (IGGI)"
```

That is the only way to get an **IGGI** parcel into a fixture: the metric files
integrated greening of grey infrastructure as a single habitat _type_ under the
`Intertidal hard structures` broad type. It is not a separate layer — a fixture
carrying an `iggis` table is rejected as `GPKG_UNEXPECTED_FEATURE_LAYER`, since
that layer is not in the baseline template schema.

Pinned rows are written as `Retained`, so their proposed columns mirror the
baseline and the row stays coherent whichever broad type was pinned. A misspelt
name is rejected before any file is written, with near-miss suggestions.

Note that IGGI is `V.Low` distinctiveness, which scores **0 units** in the area
habitat table — the parcel is complete and valid, it just contributes nothing to
the site's baseline units.

### Running in Docker

For convenience and to avoid having to set up the NodeJS environment on your host machine the same script can be run inside a docker container as shown below. Note this approach requires Docker (Desktop or Engine).

```sh
npm run generate:gpkg:docker                       # synthetic, default site
npm run generate:gpkg:docker -- --size 100         # bigger fixture
npm run generate:gpkg:docker -- --count 10 --bad   # ten invalid files
```

The script builds the image on first run (cached after that) and writes output to `./test-data/` on the host, same as the non-Docker path. Two host folders are bind-mounted into the container:

- `./test-data/` — output (read/write)
- `./workbooks/` — input for `--from` / `--from-list` modes (read-only)

To run in workbook-driven mode, drop the `.xlsx` / `.xlsm` into `./workbooks/` and reference its container path:

```sh
cp ~/Downloads/MyMetric.xlsx workbooks/
npm run generate:gpkg:docker -- --from /app/workbooks/MyMetric.xlsx
# → test-data/MyMetric-bng-service-<YYYYMMDD-HHMM-SS>.gpkg
```

**Known limits of the Docker approach.**

- **`--outdir` is ignored.** Only the default `test-data/` directory is bind-mounted into the container, so passing a different `--outdir` writes the file inside the container and it's lost when the container exits.
- **Workbook downloads aren't cached.** When using `--from <url>`, the workbook is re-downloaded on every run because the `.cache/` directory isn't bind-mounted. Repeated runs over the same URL will be slow.

### Generating from a real BNG metric workbook

Another way to generate the geopackage is to feed in a real **Defra Statutory Biodiversity Metric** workbook file (`.xlsx` / `.xlsm`) — for example one of the FOI submissions in the public [`abitatdotdev/bng-metrics`](https://github.com/abitatdotdev/bng-metrics) corpus.

The script reads the workbook's habitat / hedgerow / watercourse / tree data and synthesises matching geometry.

**From a local file:**

```sh
npm run generate:gpkg -- --from path/to/MyMetric.xlsx
# → test-data/MyMetric-bng-service-<YYYYMMDD-HHMM-SS>.gpkg
```

**From a GitHub URL** (auto-handles Git LFS — the BNG500 corpus uses LFS):

```sh
npm run generate:gpkg -- --from "https://github.com/abitatdotdev/bng-metrics/blob/main/metrics/CAMBRIDGE_24_02948_FUL.xlsx"
# → test-data/CAMBRIDGE_24_02948_FUL-bng-service-<YYYYMMDD-HHMM-SS>.gpkg
```

The blob URL is rewritten to the LFS-aware media URL automatically. Downloaded workbooks are cached in `.cache/bng500/` (gitignored) so re-runs are instant and offline-friendly.

**In bulk** — process many workbooks by listing them in a file (one path or URL per line, `#` comments allowed):

```sh
cat > /tmp/wbs.txt <<'EOF'
# A few from the BNG500 corpus
https://github.com/abitatdotdev/bng-metrics/blob/main/metrics/CAMBRIDGE_24_02948_FUL.xlsx
https://github.com/abitatdotdev/bng-metrics/blob/main/metrics/AshfieldV20240166.xlsm
# A local one
./scripts/data/sample-workbooks/BCP_APP_24_00318_F.xlsx
EOF

npm run generate:gpkg -- --from-list /tmp/wbs.txt
```

Each workbook produces one file named after the input file, or with `--format legacy` a baseline / post-intervention pair (see below). Failures on individual entries are logged but don't stop the batch.

### Legacy baseline and post-intervention pair (`--format legacy`)

With `--format legacy`, each workbook run emits two GeoPackages, modelling the two-stage legacy workflow:

- **`<name>-baseline-<timestamp>.gpkg`** — pre-development state. Habitats / hedgerows / rivers / trees use the A-1 / B-1 / C-1 sheets only; no proposed columns.
- **`<name>-post-intervention-<timestamp>.gpkg`** — proposed end-state. Retained / Enhanced / Created rows are derived from the A-1 / B-1 / C-1 per-fate columns together with the A-2 / A-3 / B-2 / B-3 / C-2 / C-3 sheets.

The two files share an identical Red Line Boundary, so they can be uploaded sequentially against the same site. Use `--mode` to emit only one half of the pair:

```sh
npm run generate:gpkg -- --format legacy --from path/to/MyMetric.xlsx --mode baseline
npm run generate:gpkg -- --format legacy --from path/to/MyMetric.xlsx --mode post-intervention
```

**Just inspect a workbook** without writing anything:

```sh
npm run generate:gpkg -- --from path/to/MyMetric.xlsx --inspect
```

Prints a JSON summary of the parsed site info, layer row counts, and any rows the parser had to skip. Useful for debugging an unfamiliar workbook before generating from it.

### What the workbook drives, and what it doesn't

The Excel data sets:

- **Counts** — number of habitat parcels (baseline + created), hedgerows, rivers, trees.
- **Per-feature attributes** — habitat broad/type, condition, distinctiveness, strategic significance, retention category (Retained / Enhanced / Created), and lengths/areas.
- **Total site area** — drives the size of the synthesised Red Line Boundary.

The Excel does **not** contain coordinates or geometry, so:

- The RLB centre defaults to Maidenhead (`530000, 180000`) — pass `--centre <e,n>` to position the fixture wherever you want (in BNG eastings/northings):

  ```sh
  npm run generate:gpkg -- --from path/to/MyMetric.xlsx --centre 545000,258000   # central Cambridge
  npm run generate:gpkg -- --from path/to/MyMetric.xlsx --centre 393000,93000    # central Bournemouth
  ```

- The RLB outline, parcel partition, hedgerow/river routes, and tree positions are randomised — the same workbook gives a different geometry layout each run, with identical attribute content. Run with `--count` to produce multiple variants.

### Realistic invalid scenarios

By default, the generator emits the workbook's data as-is — including any real-world inconsistencies (null condition values, deprecated habitat names, mismatched broad/type pairs). This is deliberately useful for testing the prototype's error handling against the kinds of data ecologists actually submit.

If you want only validator-clean rows, pass `--strict-habitats`:

```sh
npm run generate:gpkg -- --from <workbook> --strict-habitats
```

This drops any `(habitat, condition)` pair the prototype's metric tables would reject (e.g. `Cropland — Non-cereal crops` with condition `Fairly Good`, which the metric scores as `Not Possible`).

### Intentionally invalid output (`--bad`)

To produce a structurally invalid GeoPackage for testing upload validation (currently: omits the Red Line Boundary layer):

```sh
npm run generate:gpkg -- --bad
# → test-data/bng-service-test-data-bad-<YYYYMMDD-HHMM-SS>.gpkg
```

Combines with `--count` for multiple bad files at once.

`--bad` and `--flaw` are synthetic mode only: with `--from` or `--from-list`
the script refuses them and exits 1 (it used to ignore them silently).

## The scenario library

A whole library of fixtures — one per BNG
scenario, organised by purpose, with the Defra metric workbook describing each
— has its own command, `npm run generate:scenarios`. See
[Scenario corpus](generate-scenarios.md). For the GeoPackages alone:

```sh
npm run generate:scenarios -- --no-workbooks
```

## The BNG Service template format

Every file is in the BNG Service QGIS template's format by default: the file
users of the new service upload (BMD-1080). `--format legacy` writes the legacy
Natural England layout instead, one file per stage.

```sh
npm run generate:gpkg -- --size 20 --seed 7
npm run generate:gpkg -- --stage baseline
npm run generate:gpkg -- --from path/to/MyMetric.xlsx
npm run generate:gpkg -- --flaw lineage-parent-unknown
npm run generate:gpkg -- --flaw degrade-watercourse-advance-not-encroachment
```

A BNG Service file is **one GeoPackage holding both stages**: a Baseline and a
Post-Intervention table for each of Area Habitats, Vertical Area Habitats,
Hedgerows, Watercourses and Individual Trees, plus the Red Line Boundary. Each
post-intervention feature names its baseline parent (`Parent Ref`, and the
hidden `parent_uuid` and `parent_geom`); a removed feature is simply absent;
area habitats and a vertical area habitat's typed Area are in hectares; labels have no list numbers; strategic significance is
Low or High; and one `gpkg_metadata` row records the template version.
A synthetic site also holds what only the new template records: vertical area
habitats, comments, an irreplaceable parcel and tree, Enhanced trees, and
habitats that get worse (an area, vertical area and hedgerow habitat 30+ years
in advance, a hedge that gets worse in part, and a watercourse worse in
encroachment or in condition). It also holds a re-meandered watercourse
(Enhanced by Realignment, on a longer route), a watercourse that is only
shorter (kept Retained), a parcel split in two whose parts share a
Habitat Ref, and on each layer one Created or Enhanced habitat delayed by 30+
years (its advance blank; never a row whose timing a row override or flaw
pins). bng-library draws the file directly: no legacy file is written
and converted along the way.

- `--stage baseline` writes the **baseline-stage file**: every table, with the
  Post-Intervention tables empty — the file an ecologist has before mapping
  post-intervention habitats.
- `--template-version 1.1` names another version in the record (default: the
  current template version, 1.0).
- `--pair` and `--mode` are for `--format legacy`: the one file always holds both stages.
- Every legacy flaw works, remapped to the new tables, except
  `tree-count-not-whole` (the template has no Count column). The format adds
  lineage flaws (`lineage-parent-missing`, `-unknown`, `-wrong`,
  `-geom-mismatch`, `-geom-missing`), degraded-habitat flaws
  (`degrade-habitat-ref-blank`,
  `degrade-watercourse-advance-not-encroachment`,
  `-encroachment-no-advance`, `-retained-and-created`) and template-version
  flaws (`version-record-missing`, `-duplicated`, `version-unsupported`),
  which combine with any other flaw, one of each kind at a time. Lineage and
  degraded-habitat flaws need the post-intervention tables, so not
  `--stage baseline`. A site-change flaw (`remeandered-watercourse-outside`,
  and those that move a canal, a ditch or a culvert a set distance outside the
  red line) breaks a change the default site makes, or moves one of its
  watercourses, so it needs that site drawn: not `--stage baseline`, not with
  a geometric flaw or `--bad`, and not with the rivers layer empty. The two
  that leave a watercourse with no type (`untyped-watercourse-outside-at-limit`,
  `-over-limit`) are the reverse: they need `--stage baseline`, as a baseline
  with an untyped watercourse is Incomplete, which the service accepts on its
  own and refuses once a post-intervention file follows. `--help` lists them
  all.

**Checking lineage.** A BNG Service file holds both stages, so it has no pair
to check. `npm run check:lineage -- <file.gpkg>` (or `-- --dir DIR`) checks the
lineage in one: every post-intervention feature must name its baseline parent
by Parent Ref, parent_uuid and parent_geom. A file named for a lineage flaw, as
`--flaw lineage-…` names it, must report exactly that flaw; any other file must
report none. Legacy files are skipped. It exits 1 if a file fails.

**The committed corpus.** `example-files/service-template/` holds a curated
corpus in this format, with the legacy corpus's families (valid, spatial,
invalid-schema, empty-layer, attribute, malformed and filename problems) plus
the format's own lineage, incomplete and version-problem fixtures. Each file has
a fixed name and a recipe in `scripts/service-template/recipes.mjs`: drawn by
bng-library from a seed, derived from a valid file by SQL edits (the schema
faults no generator writes), copied, or, for `bng-500/`, converted from the
legacy BNG500 pairs by the template's own converter
(`plugin/bng_template_convert/old_to_new.py` in bng-metric-template). Unlike
a site `generate:gpkg` draws, its files mark no parcel or tree irreplaceable
(bng-library's `irreplaceableLayers: []`), as the service refuses an
irreplaceable habitat; `attribute-problems/irreplaceable-*.gpkg` are the
exceptions. One command rebuilds it, to the same
bytes, and writes its README (what each file covers, its expected outcome and
how it is built):

```sh
npm run generate:service-template                          # every family
npm run generate:service-template -- --only lineage-problems
npm run generate:service-template -- --only valid/default-site.gpkg
```

A test rebuilds the whole corpus and compares it with the committed files byte
for byte, but for the SQLite version each file's header records. A change to
bng-library that alters a fixture, or a SQLite (better-sqlite3) upgrade that
changes how files are laid out, fails it until the corpus is regenerated and
committed.

The `bng-500/` files need python3 and the bng-metric-template sibling (`npm run
bootstrap` clones it; `BNG_TEMPLATE_DIR` names another checkout). The committed
files come from the converter at the commit `CONVERTER_COMMIT` pins in
`scripts/service-template/convert.mjs`. `scripts/bng500/convert.py` runs it with
seeded feature uuids, and the generator then fixes the file's timestamps and
rewrites it with SQLite's VACUUM, so the files are byte-stable.

CI is what holds them to the pin: it clones the template at `CONVERTER_COMMIT`,
rebuilds the files with Python 3.13, the version they were converted with,
and requires them to match the committed ones byte for byte
(`REQUIRE_CONVERTER=true`). A move to another Python version means
regenerating them with it and updating the workflow's `setup-python` step. Locally the test skips them, as your
checkout may be at another commit, and the generator converts with whatever
checkout it finds and says which commit that is, warning when it is not the
pinned one. To move to a newer converter, check the sibling out at it, update
`CONVERTER_COMMIT`, regenerate, and update each file's known issues in its
recipe if they change; CI then confirms it.

The corpus's `permutations/` folder is the scenario corpus,
built by `generate:scenarios -- --format bng-service` (see
[Scenario corpus](generate-scenarios.md)).

### No irreplaceable habitats (`--irreplaceable`)

A synthetic BNG Service site marks one area habitat and one tree
irreplaceable. The service refuses an irreplaceable tree, so a file for an
upload needs `--irreplaceable none`; `--irreplaceable trees` (or `habitats`)
keeps only that layer's.

```sh
npm run generate:gpkg -- --size 15 --seed 1 \
  --centre 460000,210000 --worse partly-worse-parcel=3 --irreplaceable none \
  --package-template
```

### More habitats that get worse (`--worse`)

A synthetic BNG Service site draws one habitat that gets worse of each kind,
but no `partly-worse-parcel` or `split-parcel`, which it draws only when
asked for.
`--worse KIND=N` (repeatable, 0 to 50) draws N of a kind instead, each a
feature of its own linked to its own baseline parent:

| Kind                     | What one is                                                                                                                                                                                        |
| ------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `parcel`                 | A Retained area parcel set to Created in its own type, lower condition, 30+ years                                                                                                                  |
| `vertical`               | A vertical area habitat, the same                                                                                                                                                                  |
| `hedge`                  | A hedgerow that gets worse as a whole, the same                                                                                                                                                    |
| `partly-worse-hedge`     | A hedgerow split into a Retained part `a` and a worse Created part `b`                                                                                                                             |
| `encroached-watercourse` | A watercourse whose encroachment gets worse, 10 years in advance                                                                                                                                   |
| `worse-watercourse`      | A watercourse whose condition gets worse, no years in advance                                                                                                                                      |
| `partly-worse-parcel`    | An area parcel split into a Retained part `a` and a worse Created part `b`                                                                                                                         |
| `split-parcel`           | An area parcel split with no part worse: a Retained part `a`, an Enhanced part `b` (better condition, same habitat) and a part `c` lost to development (Created as Developed land; sealed surface) |

```sh
npm run generate:gpkg -- --size 15 --seed 6 \
  --centre 460000,210000 --worse hedge=4 --worse partly-worse-hedge=4 \
  --package-template
```

Parcels get worse, in whole or in part, or are split, only while another
Retained parcel stays, and a `split-parcel` only where the parcel's habitat
can be enhanced from its condition, so a site may give fewer than it asks
for: `--seed 1` with `--size 15` draws two `split-parcel`s, and many other
seeds draw none. `split-parcel` is not a habitat that gets worse, but is
asked for with `--worse` too.

```sh
npm run generate:gpkg -- --size 15 --seed 1 \
  --centre 460000,210000 --worse split-parcel=2 --irreplaceable none \
  --package-template
```

`--worse` is refused with `--bad` or a
geometric flaw unless a degrade flaw is given too (the minimal site holds
none until a degrade flaw adds them), with `--stage baseline` (whose file
leaves the post-intervention tables empty), and in workbook mode.

### Opening a file in QGIS (`--package-template`)

The template's QGIS project reads its layers from
`Layers/BNG Service Layers.gpkg` beside it, by that path and by table name.
Open the project with any other file, or the file on its own, and every
layer is "unavailable". `--package-template` writes each file as a copy of
the template folder, ready to open, and that folder zipped:

```sh
npm run bootstrap   # once: clones bng-metric-template beside the harness
npm run generate:gpkg -- --size 15 --seed 6 \
  --centre 460000,210000 --package-template
# → test-data/bng-service-test-data-<stamp>.gpkg
# → test-data/bng-service-test-data-<stamp>-qgis/BNG Service Habitat Mapping.qgz
# → test-data/bng-service-test-data-<stamp>-qgis.zip
```

The rows go into a copy of the template's own GeoPackage, so the spatial
indexes and feature counts QGIS keeps there stay current, and the file's
template version record replaces the template's. The template is the
`bng-metric-template` sibling, or the checkout `BNG_TEMPLATE_DIR` names. A
file whose tables or columns are not the checkout's is refused: bng-library
and the template are then at different versions. Unzip before opening.

### Checks on every file

Each BNG Service file is checked as it is written: its lineage, as
`npm run check:lineage` checks it (a file named for a lineage flaw must
report exactly that flaw), and its values against the template's
drop-downs. A check the file should pass exits 1, naming the file, which is
kept so it can be looked at. Where a flaw asked for may break a check (a
geometric, empty-layer, attribute or degrade flaw), or a workbook names a
habitat the template does not offer, it only warns.

The `generate-geopackage` Claude Code skill
(`.claude/skills/generate-geopackage/`) walks an agent through making a file
for a demonstration: choosing flags and a seed, reading the checks, and
handing over the zip with a table of what each feature shows. The format is
generated by bng-library; its README describes it in full.

## Reproducible output (`--seed`)

By default every run randomises geometry (and any unpinned attribute), so files
differ each time. Pass an integer `--seed` to make the output **deterministic** —
the same seed plus the same options yields **byte-identical** files, which is
handy for committing fixtures or diffing them in CI:

```sh
npm run generate:gpkg -- --size 20 --seed 7             # same file every run
```

It works in synthetic mode. In a `--count` batch each file gets its own derived
seed, so the batch stays varied but reproducible. (`--seed` is not yet
supported in workbook mode; `generate:scenarios` takes one too.)

### Full option reference

| Option                   | Default             | Notes                                                                                           |
| ------------------------ | ------------------- | ----------------------------------------------------------------------------------------------- |
| `--size <n>`             | 50                  | Synthetic mode only — habitat parcel count; scales other layers                                 |
| `--count <n>`            | 1                   | Generate n files in one run; each has different randomised layout                               |
| `--outdir <dir>`         | `test-data/`        | Output directory                                                                                |
| `--pair`                 | off                 | `legacy` synthetic mode only — emit a baseline + post-intervention pair                         |
| `--habitat "B - T"`      | —                   | Synthetic mode only — pin the next parcel's habitat; repeatable                                 |
| `--centre <e,n>`         | 530000,180000       | RLB centre in BNG eastings/northings; must be inside England                                    |
| `--from <ref>`           | —                   | Local path or HTTPS URL of a Defra metric workbook                                              |
| `--from-list <f>`        | —                   | Newline-delimited list of paths/URLs (one per line, `#` comments)                               |
| `--inspect`              | off                 | With `--from`, print parsed workbook summary instead of generating                              |
| `--strict-habitats`      | off                 | Drop workbook rows the prototype's validator would reject                                       |
| `--mode <m>`             | `both`              | `legacy` workbook mode: `baseline`, `post-intervention`, or `both`                              |
| `--bad`                  | off                 | Synthetic mode only — emit an intentionally invalid GeoPackage                                  |
| `--flaw <name>`          | —                   | Synthetic mode only — emit a fixture targeting one flaw; repeatable                             |
| `--seed <n>`             | —                   | Deterministic output; same seed → byte-identical files                                          |
| `--format <f>`           | `bng-service`       | `bng-service` (one file, both stages) or `legacy` (one file per stage)                          |
| `--stage <s>`            | `post-intervention` | `bng-service` only: `baseline` leaves the post-intervention tables empty                        |
| `--template-version <v>` | `1.0`               | `bng-service` only: the version the template version record names                               |
| `--worse <kind>=<n>`     | one of each         | `bng-service` synthetic only: how many habitats that get worse of a kind; repeatable            |
| `--package-template`     | off                 | `bng-service` only: also write a copy of the QGIS template folder holding the file, and its zip |
