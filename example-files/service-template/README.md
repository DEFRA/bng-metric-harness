# BNG Service template corpus

<!-- Written by `npm run generate:service-template` from scripts/service-template/recipes.mjs. Edit the recipes, not this file. -->

Fixtures in the **BNG Service template** format (BMD-1081): one GeoPackage
holding both stages, with the lineage that links each post-intervention
feature to its baseline parent, and the template version record. They
are the service's example files: it takes no other template.

A file named `…-baseline.gpkg` is a **baseline-stage** file: its
post-intervention tables are present and empty. Every other file holds both
stages. **Expected** is the outcome the service should give the file; an
error code is the one the service gives.

No generated file marks a habitat irreplaceable unless its **Built from**
names the layer (bng-library's `irreplaceableLayers`): the service refuses an
irreplaceable habitat, so a file meant to trip one check, or none, holds none.

Every file regenerates to the same bytes:

```sh
npm run generate:service-template                                   # every family
npm run generate:service-template -- --only lineage-problems        # one family
npm run generate:service-template -- --only valid/default-site.gpkg # one file
```

A test (`tests/scripts/service-template/corpus.test.mjs`) rebuilds the
whole corpus and compares it with these files byte for byte, but for the
SQLite version each GeoPackage's header records. A bng-library repin that
changes a fixture, or a SQLite (better-sqlite3) upgrade that changes how
files are laid out, fails it until the corpus is regenerated and committed.

**Expected** is the outcome BMD-1081 asks for. Where the service does not
give it yet, the cell says what it does today, so a tester can tell a gap
in the service from a failure.

`npm run check:lineage -- --dir example-files/service-template` passes every file but `malformed/not-a-geopackage.gpkg`, which it reports as unreadable, as it should; `bng-500/BarkingandDagenham2400625FULL.gpkg`, which reports `lineage-parent-missing` (see its row). It skips the legacy file. Each `lineage-problems/` file reports exactly the flaw its name gives.

The `bng-500/` files are kept as committed: the legacy files they were
converted from are gone, so the generator leaves them as they are.

## permutations/

The scenario corpus, one file per scenario with its baseline-stage file and
its metric workbook, built by `npm run generate:scenarios` rather than from
these recipes. See `permutations/index.md` and `docs/generate-scenarios.md`.

## valid/

Valid files, combined and baseline-stage: each should upload cleanly.

| File | Covers | Expected | Built from |
| ---- | ------ | -------- | ---------- |
| `default-site.gpkg` | The default site, holding both stages and every feature only the new template records: vertical area habitats, comments, an Enhanced tree, habitats that get worse on each layer, a re-meandered and a shorter watercourse, Habitat Refs that repeat, and a habitat on each layer delayed by 30+ years. It marks nothing irreplaceable, as the service refuses an irreplaceable habitat (see `attribute-problems/irreplaceable-*.gpkg`) | accepted | seed 1 |
| `default-site-baseline.gpkg` | The default site's baseline-stage file: the post-intervention tables are present and empty | accepted | seed 1, baseline stage |
| `plain-site.gpkg` | The default site without the template-only features: what the legacy generator draws, in the new format | accepted | seed 1, no template-only features |
| `small-site.gpkg` | A 3-parcel site, holding both stages | accepted | seed 2, 3 parcels |
| `small-site-baseline.gpkg` | The small site's baseline-stage file | accepted | seed 2, 3 parcels, baseline stage |
| `large-site.gpkg` | A 150-parcel site, holding both stages | accepted | seed 3, 150 parcels |
| `large-site-baseline.gpkg` | The large site's baseline-stage file | accepted | seed 3, 150 parcels, baseline stage |
| `long-lists.gpkg` | The large site with 100 hedgerows and 75 watercourses drawn, holding both stages: each layer's baseline list and Created tab hold at least 30 rows, so they scroll, and its Retained and Enhanced tabs at least 10, for testing a return to a habitat's row | accepted | seed 3, 150 parcels, 100 hedgerows, 75 watercourses |
| `partly-retained-parcels.gpkg` | A 15-parcel site where 3 baseline area habitats are only partly retained: each is split into a Retained part a and a part b Created in a worse condition, both linked to the baseline habitat | accepted | seed 1, 15 parcels, 3 `partly-worse-parcel` |
| `retained-enhanced-lost-parcels.gpkg` | A 15-parcel site where 2 baseline area habitats are split with no part getting worse: each into a Retained part a, a part b Enhanced to a better condition in its own type, and a part c lost to development, Created as Developed land; sealed surface, all linked to the baseline habitat. Nothing else on the site gets worse | accepted | seed 1, 15 parcels, 0 `parcel`, 0 `vertical`, 0 `hedge`, 0 `partly-worse-hedge`, 0 `encroached-watercourse`, 0 `worse-watercourse`, 0 `partly-worse-parcel`, 2 `split-parcel` |
| `duplicate-habitat-ref.gpkg` | Two habitat parcels share one Habitat Ref | accepted since BMD-1058, which lets habitats share a reference | seed 1, 5 parcels, flaw `duplicate-habitat-ref` |
| `tiny-gap.gpkg` | parcels tile the redline except a sub-tolerance gap — file is accepted | accepted: the gap is below the AREA_SUM_MISMATCH tolerance | seed 1, flaw `tiny-gap` |
| `degrade-watercourse-encroachment-no-advance.gpkg` | a watercourse whose only change is more encroachment has no years created in advance, though the Metric allows 10 or more for it | accepted: its blank years created in advance are read as 0 (BMD-1207) | seed 1, flaw `degrade-watercourse-encroachment-no-advance` |
| `created-walls-no-spare-ground.gpkg` | The BMD-1268 metric drawn as a BNG Service file by the workbook generator: 1 ha of modified grassland Retained, 2 ha lost and Created as Other neutral grassland, which uses all the lost ground, and a 0.25 ha Facade-bound and a 0.25 ha Ground based green wall Created with no parent. The walls take no ground, so they are Created lines on Vertical Area Habitats Post-Intervention and the area layers hold only the grassland | accepted, both walls listed Created and priced | `tests/fixtures/workbooks/created-walls-no-spare-ground.xlsx`, drawn by bng-library's `generateFromWorkbookBuffer`, default centre, seed 1 |
| `no-hedgerows.gpkg` | Hedgerows layer present with zero rows | accepted: a site need not have hedgerows | seed 1, flaw `no-hedgerows` |
| `no-rivers.gpkg` | Rivers layer present with zero rows | accepted: a site need not have watercourses | seed 1, flaw `no-rivers` |
| `no-trees.gpkg` | Urban Trees layer present with zero rows | accepted: a site need not have individual trees | seed 1, flaw `no-trees` |
| `baseline-significance-high.gpkg` | `valid/default-site.gpkg` with the Retained woodland H002's Baseline Strategic Significance `High` in both stages: a value the template's drop-down does not offer, as the Metric guide puts every baseline habitat at Low | accepted, its baseline strategic significance stored and priced as Low | `valid/default-site.gpkg`, edited by SQL |
| `watercourse-footprint-baseline.gpkg` | `valid/small-site-baseline.gpkg` with the woodland H003 made a Watercourse footprint (V.Low, N/A - Other), a type no generator writes. Its area habitats show each case of a baseline habitat's orange flags: H001 none, H002 FLAG7 (Fairly Poor) and H003 FLAG10 | accepted, H003 saved with orange flag FLAG10 | `valid/small-site-baseline.gpkg`, edited by SQL |
| `every-orange-flag.gpkg` | `valid/small-site.gpkg` changed so that its Created and Enhanced post-intervention habitats raise every orange flag between them, each a case a habitat's details page shows: one flag (H001 FLAG10, H003 FLAG8, V001 FLAG2, T003 FLAG4, R005 and T002 FLAG7), two (T005 FLAG3 and FLAG9; HG001 and R002 FLAG5 and FLAG9; HG004, HG005b and R003 FLAG1 and FLAG6), three (V002 FLAG5, FLAG7 and FLAG9; V003 FLAG1, FLAG6 and FLAG7) and none (R004). H002, R006 and T004 stay Retained, with no flag, over a baseline habitat with FLAG7. H003's baseline habitat is made a Poor modified grassland in both stages, for its Enhanced habitat to change broad habitat. A watercourse footprint raises FLAG10 alone, so no habitat holds both FLAG9 and FLAG10. FLAG11 (Check lengths) is raised on a baseline watercourse: R005, wholly enhanced onto a longer route, is made a Fairly Poor ditch in both stages, so its baseline watercourse holds FLAG7 and FLAG11, and its Enhanced watercourse FLAG7 alone | accepted, each post-intervention habitat saved with the flags it names, and baseline watercourse R005 with FLAG7 and FLAG11 | `valid/small-site.gpkg`, edited by SQL |
| `no-flags.gpkg` | `valid/small-site.gpkg` changed to raise no orange flag in either stage: no "Fairly" condition (each Fairly Poor made Poor and each Fairly Good Good, as FLAG7 marks one) and no watercourse footprint (FLAG10) in its baseline, and every post-intervention feature Retained as its baseline one, as only a Created or Enhanced feature raises one (the tree T005, planted with no parent, left out; the felled tree T001 stays lost). For showing a project with no flags, whose left navigation has no Flags link | accepted, with no orange flag saved in either stage | `valid/small-site.gpkg`, edited by SQL |
| `no-flags-baseline.gpkg` | `valid/small-site-baseline.gpkg` with no "Fairly" condition (each Fairly Poor made Poor and each Fairly Good Good, as FLAG7 marks one) and no watercourse footprint (FLAG10): the baseline stage of `valid/no-flags.gpkg` | accepted, with no orange flag saved | `valid/small-site-baseline.gpkg`, edited by SQL |
| `irreplaceable-blank-where-not-needed.gpkg` | `valid/default-site.gpkg` with Irreplaceable Habitat left blank, in both stages, for the Enhanced grassland H001, the Retained green wall V001 and the woodland H015, Created on tall forbs: none of them can be irreplaceable, as the template's list keys on the Baseline Habitat Type | accepted | `valid/default-site.gpkg`, edited by SQL |
| `tree-enhanced-switched-setting.gpkg` | `valid/default-site.gpkg` with its Enhanced trees T001 (urban, Poor to Good) and T006 (rural, Moderate to Good) each switched to the other setting, as the Metric allows: T001 a Rural tree, T006 an Urban tree. Their Baseline columns stay their baseline trees' | accepted: each tree is saved in its own setting at its baseline tree's size, and counts towards that setting's post-intervention trees | `valid/default-site.gpkg`, edited by SQL |
| `tree-replanted.gpkg` | `valid/default-site.gpkg` with T026, a small rural tree newly planted where the felled tree T002 stood, linked to it as its parent (T005 is planted with no parent) | accepted: T026 is priced as a creation, and T002 is lost in full | `valid/default-site.gpkg`, edited by SQL |
| `tree-put-back-same-condition.gpkg` | `valid/default-site.gpkg` with the felled tree T007 (Moderate) cleared and put back where it stood, linked to it, after a 5-year delay, in its baseline condition | accepted: T007 is lost and Created again | `valid/default-site.gpkg`, edited by SQL |
| `long-and-padded-refs.gpkg` | `valid/default-site.gpkg` with four Retained area habitats renamed in both stages: H002 `WOODLAND-NORTH-EDGE` (19 characters), H029 `Étang-du-Moulin-Ælfrīc` (letters outside ASCII), H034 padded with three spaces each side, and H050 a 99-character ref, the limit. The service trims the padded ref and keeps the others whole | accepted | `valid/default-site.gpkg`, edited by SQL |
| `long-and-padded-refs-baseline.gpkg` | `valid/default-site-baseline.gpkg` with the same four area habitats renamed: H002 `WOODLAND-NORTH-EDGE` (19 characters), H029 `Étang-du-Moulin-Ælfrīc` (letters outside ASCII), H034 padded with three spaces each side, and H050 a 99-character ref, the limit | accepted | `valid/default-site-baseline.gpkg`, edited by SQL |
| `watercourses-created-only.gpkg` | `valid/default-site.gpkg` with no baseline watercourses and one post-intervention one: R004, a ditch Created with no parent. Watercourse units are gained from a zero baseline | accepted | `valid/default-site.gpkg`, edited by SQL |
| `watercourse-enhanced-encroachment-reduced.gpkg` | `valid/default-site.gpkg` with the Enhanced R006's proposed encroachment reduced from its baseline (Major, Moderate/ Minor) to Minor and No Encroachment/ No Encroachment | accepted | `valid/default-site.gpkg`, edited by SQL |
| `watercourse-enhancement-unit-loss.gpkg` | `valid/default-site.gpkg` with the Enhanced R006's baseline given no encroachment, in both stages. Its re-meandering (128.6 m to 143.9 m) and better condition (Fairly Poor to Good) are outweighed by the Major and Moderate/ Minor encroachment it keeps, so its units are less than its baseline's: an enhancement with a unit loss. Beside it, the ditch R004 is Enhanced with no loss: from Fairly Poor to Moderate, at its baseline's length and encroachment | accepted, R006 saved Complete with its units (0.69, against 0.77 on its baseline) and a watercourse enhancement unit loss error; R004 saved Complete with more units than its baseline (0.87, against 0.66) and no error | `valid/default-site.gpkg`, edited by SQL |
| `area-habitats-no-medium.gpkg` | `valid/small-site.gpkg` with no Medium area habitat in either stage: its three baseline parcels made Low habitats (H001 Non-cereal crops, H002 Other coniferous woodland, H003 Vacant or derelict land), in both stages, and its individual trees, which are Medium area habitats, left out. H001 is still Created as Winter stubble and its vertical area habitats are Low, so the area habitats trading summary lists the Low band and not the Medium one (BMD-1263) | accepted | `valid/small-site.gpkg`, edited by SQL |
| `area-habitats-no-low.gpkg` | `valid/small-site.gpkg` with no Low area habitat in either stage: its three vertical area habitats, each Low, left out, and H001 Created as Arable field margins pollen and nectar, a Medium habitat, in place of Winter stubble. Its other parcels and its individual trees are Medium, so the area habitats trading summary lists the Medium band and not the Low one (BMD-1263) | accepted | `valid/small-site.gpkg`, edited by SQL |
| `hedgerows-no-low.gpkg` | `valid/default-site.gpkg` with no Low hedgerow in either stage: its Low baseline hedgerows left out, their post-intervention rows with them, and HG009, the Low hedgerow Created with no parent. Medium hedgerows are in both stages and Very low ones only Created, so the hedgerows trading summary lists the Medium and Very low bands and not the Low one (BMD-1263) | accepted | `valid/default-site.gpkg`, edited by SQL |
| `watercourses-no-medium.gpkg` | `valid/default-site.gpkg` with no Medium watercourse in either stage: its Medium baseline watercourses left out, their post-intervention rows with them. The culvert R001 is Retained and the culvert R003 Created with no parent, both Low, so the watercourses trading summary lists the Low band and not the Medium one (BMD-1263) | accepted | `valid/default-site.gpkg`, edited by SQL |
| `canal-outside-at-limit.gpkg` | a canal runs on across the red line to end 10 m outside it, on the limit for a canal, at both stages | accepted since BMD-1109: a canal may lie up to 10 m outside the red line | seed 1, flaw `canal-outside-at-limit` |
| `ditch-outside-at-limit.gpkg` | a baseline ditch runs on across the red line to end 5 m outside it, on the limit for a ditch | accepted since BMD-1109: a ditch may lie up to 5 m outside the red line | seed 1, flaw `ditch-outside-at-limit` |
| `ditch-wholly-outside-within-limit.gpkg` | a ditch lies wholly outside the red line, along it and 2.5 m out, within the limit for a ditch | accepted since BMD-1109: a ditch may lie up to 5 m outside the red line, and need not cross it | seed 1, flaw `ditch-wholly-outside-within-limit` |

## spatial-problems/

Valid schema, invalid geometry: each trips one geometry validator. Baseline-stage files, as the legacy family's are, so a broken parcel does not also break its post-intervention lineage. The files that move one of the default site's watercourses hold both stages: `remeandered-watercourse-outside.gpkg`, whose flaw is in the re-meandered channel, and the three that put a canal, a ditch or a culvert further outside the red line than its type allows (their accepted counterparts are in `valid/`). `untyped-watercourse-outside-over-limit-baseline.gpkg` does the same for a watercourse with no River Type (its accepted counterpart is in `incomplete/`).

| File | Covers | Expected | Built from |
| ---- | ------ | -------- | ---------- |
| `self-intersecting-redline-baseline.gpkg` | redline drawn as a bowtie (self-intersecting) | REDLINE_INVALID_GEOMETRY | seed 1, baseline stage, flaw `self-intersecting-redline` |
| `bowtie-parcel-baseline.gpkg` | one habitat parcel drawn as a bowtie | AREA_PARCELS_INVALID_GEOMETRY | seed 1, baseline stage, flaw `bowtie-parcel` |
| `overlapping-parcels-baseline.gpkg` | two habitat parcels overlap each other | PARCEL_OVERLAPS | seed 1, baseline stage, flaw `overlapping-parcels` |
| `parcel-outside-redline-baseline.gpkg` | a habitat parcel placed entirely outside the redline | AREA_PARCELS_OUTSIDE_REDLINE | seed 1, baseline stage, flaw `parcel-outside-redline` |
| `parcel-too-small-baseline.gpkg` | a habitat parcel under the 1 m² minimum area | AREA_PARCELS_TOO_SMALL | seed 1, baseline stage, flaw `parcel-too-small` |
| `hedgerow-outside-baseline.gpkg` | a hedgerow runs from inside to outside the redline | HEDGEROWS_OUTSIDE_REDLINE | seed 1, baseline stage, flaw `hedgerow-outside` |
| `watercourse-outside-baseline.gpkg` | a watercourse runs from inside to outside the redline | WATERCOURSES_OUTSIDE_REDLINE | seed 1, baseline stage, flaw `watercourse-outside` |
| `tree-outside-baseline.gpkg` | a tree is placed outside the redline | TREES_OUTSIDE_REDLINE | seed 1, baseline stage, flaw `tree-outside` |
| `iggi-outside-baseline.gpkg` | an IGGI, a vertical area habitat, is placed outside the redline | VERTICAL_HABITATS_OUTSIDE_REDLINE | seed 1, baseline stage, flaw `iggi-outside` |
| `area-sum-mismatch-baseline.gpkg` | habitat parcels do not tile the redline | AREA_SUM_MISMATCH | seed 1, baseline stage, flaw `area-sum-mismatch` |
| `redline-not-in-england-baseline.gpkg` | redline placed outside England (Snowdonia, Wales) | REDLINE_OUTSIDE_ENGLAND | seed 1, baseline stage, flaw `redline-not-in-england` |
| `redline-too-large-baseline.gpkg` | redline area exceeds the 100 sq km limit | REDLINE_AREA_TOO_LARGE | seed 1, baseline stage, flaw `redline-too-large` |
| `redline-missing-baseline.gpkg` | `valid/default-site-baseline.gpkg` with its `Red Line Boundary` row deleted: the layer is present and empty | NO_REDLINE | `valid/default-site-baseline.gpkg`, edited by SQL |
| `redline-multiple-baseline.gpkg` | `valid/default-site-baseline.gpkg` with its `Red Line Boundary` row copied: the layer holds two boundaries, where the template has one | GPKG_RLB_TOO_MANY_POLYGONS | `valid/default-site-baseline.gpkg`, edited by SQL |
| `crossed-parcel-alone-baseline.gpkg` | `valid/default-site-baseline.gpkg` with H002's outline crossing itself in a 1 m bowtie cut into its first edge: an invalid parcel whose area, and so the site's total, is unchanged, and which overlaps nothing | AREA_PARCELS_INVALID_GEOMETRY | `valid/default-site-baseline.gpkg`, edited by SQL |
| `remeandered-watercourse-outside.gpkg` | the re-meandered watercourse's new route goes 15 m outside the red line: its bend is moved out across the boundary, while its baseline line stays inside | WATERCOURSES_OUTSIDE_REDLINE | seed 1, flaw `remeandered-watercourse-outside` |
| `canal-outside-over-limit.gpkg` | a canal runs on across the red line to end 10.1 m outside it, 0.1 m over the limit for a canal, at both stages | WATERCOURSES_OUTSIDE_REDLINE | seed 1, flaw `canal-outside-over-limit` |
| `ditch-outside-over-limit.gpkg` | a baseline ditch runs on across the red line to end 5.1 m outside it, 0.1 m over the limit for a ditch, where a canal would be within its own | WATERCOURSES_OUTSIDE_REDLINE | seed 1, flaw `ditch-outside-over-limit` |
| `culvert-outside.gpkg` | a culvert runs on across the red line to end 1 m outside it, at both stages: a culvert has no allowance, though a ditch or a canal would be within its own | WATERCOURSES_OUTSIDE_REDLINE | seed 1, flaw `culvert-outside` |
| `untyped-watercourse-outside-over-limit-baseline.gpkg` | a baseline watercourse with no River Type runs on across the red line to end 10.1 m outside it, 0.1 m over the limit for a watercourse with no type | WATERCOURSES_OUTSIDE_REDLINE | seed 1, baseline stage, flaw `untyped-watercourse-outside-over-limit` |

## invalid-schema/

Wrong table or column shape, derived from `valid/default-site.gpkg` by SQL: trips schema comparison before any geometry check. Also a legacy-layout file.

| File | Covers | Expected | Built from |
| ---- | ------ | -------- | ---------- |
| `no-area-habitats-baseline-table.gpkg` | The `Area Habitats Baseline` table is absent (contrast `empty-layer/no-habitats.gpkg`, where it is present but empty) | refused: the file does not match the BNG Service template's schema | `valid/default-site.gpkg`, edited by SQL |
| `no-post-intervention-tables.gpkg` | Every Post-Intervention table is absent: a baseline-stage file keeps them, empty | refused: the file does not match the BNG Service template's schema | `valid/default-site.gpkg`, edited by SQL |
| `missing-columns-in-area-habitats.gpkg` | `Area Habitats Baseline` has no `Baseline Condition` or `Area` column | refused: the file does not match the BNG Service template's schema | `valid/default-site.gpkg`, edited by SQL |
| `wrong-column-names-in-area-habitats.gpkg` | `Area Habitats Baseline` names `Baseline Habitat Type` as `Habitat Type`, and `Baseline Condition` as `Condition` | refused: the file does not match the BNG Service template's schema | `valid/default-site.gpkg`, edited by SQL |
| `wrong-column-data-types-in-area-habitats.gpkg` | `Area Habitats Baseline` declares `Area` as TEXT and `Habitat Ref` as INTEGER | refused: the file does not match the BNG Service template's schema | `valid/default-site.gpkg`, edited by SQL |
| `wrong-geometry-type-in-area-habitats.gpkg` | `Area Habitats Baseline` declares its geometry LINESTRING; the template's is POLYGON | refused: the file does not match the BNG Service template's schema | `valid/default-site.gpkg`, edited by SQL |
| `wrong-geometry-type-in-hedgerows.gpkg` | `Hedgerows Baseline` declares its geometry POLYGON; the template's is LINESTRING | refused: the file does not match the BNG Service template's schema | `valid/default-site.gpkg`, edited by SQL |
| `wrong-geometry-type-in-watercourses.gpkg` | `Watercourses Baseline` declares its geometry POLYGON; the template's is LINESTRING | refused: the file does not match the BNG Service template's schema | `valid/default-site.gpkg`, edited by SQL |
| `wrong-geometry-type-in-red-line-boundary.gpkg` | `Red Line Boundary` declares its geometry POINT; the template's is POLYGON | refused: the file does not match the BNG Service template's schema | `valid/default-site.gpkg`, edited by SQL |
| `red-line-boundary-wrong-spatial-reference.gpkg` | `Red Line Boundary` is registered in WGS 84 (srs_id 4326) rather than British National Grid (27700); its coordinates are unchanged | refused: the file does not match the BNG Service template's schema | `valid/default-site.gpkg`, edited by SQL |
| `wrong-geometry-column-name-in-red-line-boundary.gpkg` | `Red Line Boundary`'s geometry column is named `geometry`; the template's is `geom` | refused: the file does not match the BNG Service template's schema | `valid/default-site.gpkg`, edited by SQL |
| `no-geometry-column-in-red-line-boundary.gpkg` | `Red Line Boundary` has no geometry column | refused: the file does not match the BNG Service template's schema | `valid/default-site.gpkg`, edited by SQL |
| `multiple-geometry-columns-in-red-line-boundary.gpkg` | `Red Line Boundary` registers a second, empty geometry column, `geom2` | refused: the file does not match the BNG Service template's schema | `valid/default-site.gpkg`, edited by SQL |
| `legacy-template.gpkg` | A valid file in the legacy (Natural England) template, uploaded where the BNG Service template is expected | refused: the file does not match the BNG Service template's schema | copy of `example-files/legacy-template/Baseline - complete with area refs.gpkg` |

## empty-layer/

Valid schema, the area habitats layer present but with no rows. An empty hedgerows, rivers or trees layer is valid, so those files are in `valid/`.

| File | Covers | Expected | Built from |
| ---- | ------ | -------- | ---------- |
| `no-habitats.gpkg` | Habitats layer present with zero rows | NO_HABITAT_AREAS | seed 1, flaw `no-habitats` |

## attribute-problems/

Valid schema and geometry: an attribute value trips a later validator, or a habitat that gets worse breaks a rule the service refuses.

| File | Covers | Expected | Built from |
| ---- | ------ | -------- | ---------- |
| `distinctiveness-out-of-scope.gpkg` | habitat types whose reference-data distinctiveness is rejected by the BNG Beta service | HABITAT_DISTINCTIVENESS_NOT_IN_SCOPE | seed 1, flaw `distinctiveness-out-of-scope` |
| `missing-habitat-ref.gpkg` | a habitat parcel whose Parcel Ref is only spaces | HABITAT_REF_MISSING | seed 1, flaw `missing-habitat-ref` |
| `habitat-ref-invalid-characters.gpkg` | a habitat parcel whose Parcel Ref holds the character a decoder puts in place of invalid UTF-8 | HABITAT_REF_INVALID_CHARACTERS | seed 1, flaw `habitat-ref-invalid-characters` |
| `degrade-watercourse-retained-and-created.gpkg` | a baseline watercourse has both a Retained and a Created post-intervention part. The template records part of a stretch changing by splitting it at the baseline survey, as the service cannot measure part of a watercourse | STAGED_WATERCOURSE_RETAINED_AND_CREATED | seed 1, flaw `degrade-watercourse-retained-and-created` |
| `degrade-habitat-ref-blank.gpkg` | an area habitat that gets worse has an empty Habitat Ref on its post-intervention row only; its baseline row keeps its ref, so only a check of the post-intervention tables finds it | HABITAT_REF_MISSING | seed 1, flaw `degrade-habitat-ref-blank` |
| `vertical-area-missing.gpkg` | `valid/default-site.gpkg` with the Area left blank on V004, a vertical area habitat (the demolished structure, so it has no post-intervention row). The surveyor types this Area in hectares, as a line cannot give it | VERTICAL_HABITAT_AREA_NOT_POSITIVE | `valid/default-site.gpkg`, edited by SQL |
| `area-created-no-habitat-type.gpkg` | `valid/default-site.gpkg` with H005, a Created area habitat linked to its parent, given no Proposed Broad Habitat Type, Habitat Type or Distinctiveness. The service reads a blank Proposed Habitat Type as the row's Baseline one, so it takes H005 as Created in its parent's own type, and holds it to the steps for a habitat that gets worse | STAGED_HABITAT_DEGRADE_NOT_VALID | `valid/default-site.gpkg`, edited by SQL |
| `degrade-area-advance-missing.gpkg` | `valid/default-site.gpkg` with H043, an area habitat that gets worse (Created in its own type, linked to its parent, in a lower condition, with no delay), given no years created in advance, where the Metric asks for 30 plus | STAGED_HABITAT_DEGRADE_NOT_VALID | `valid/default-site.gpkg`, edited by SQL |
| `degrade-area-not-worse.gpkg` | `valid/default-site.gpkg` with H043, an area habitat Created in its own type, linked to its parent, 30+ years in advance, with no delay, given its baseline condition (Moderate): kept as it was, it should be Retained, or given a delay if it is cleared and put back | STAGED_HABITAT_DEGRADE_NOT_VALID | `valid/default-site.gpkg`, edited by SQL |
| `degrade-vertical-area-advance-missing.gpkg` | `valid/default-site.gpkg` with V005, a vertical area habitat that gets worse (Created in its own type, linked to its parent, in a lower condition, with no delay), given no years created in advance, where the Metric asks for 30 plus | STAGED_HABITAT_DEGRADE_NOT_VALID | `valid/default-site.gpkg`, edited by SQL |
| `degrade-vertical-area-not-worse.gpkg` | `valid/default-site.gpkg` with V005, a vertical area habitat Created in its own type, linked to its parent, 30+ years in advance, with no delay, given its baseline condition (Good): kept as it was, it should be Retained, or given a delay if it is cleared and put back | STAGED_HABITAT_DEGRADE_NOT_VALID | `valid/default-site.gpkg`, edited by SQL |
| `degrade-hedgerow-advance-missing.gpkg` | `valid/default-site.gpkg` with HG017, a hedgerow that gets worse (Created in its own type, linked to its parent, in a lower condition, with no delay), given no years created in advance, where the Metric asks for 30 plus | STAGED_HABITAT_DEGRADE_NOT_VALID | `valid/default-site.gpkg`, edited by SQL |
| `degrade-hedgerow-not-worse.gpkg` | `valid/default-site.gpkg` with HG017, a hedgerow Created in its own type, linked to its parent, 30+ years in advance, with no delay, given its baseline condition (Moderate): kept as it was, it should be Retained, or given a delay if it is cleared and put back | STAGED_HABITAT_DEGRADE_NOT_VALID | `valid/default-site.gpkg`, edited by SQL |
| `watercourse-culvert-left-out.gpkg` | `valid/default-site.gpkg` with the Retained culvert R001's post-intervention row left out, so it is lost. Only a canal or a ditch may be lost; this stands in for a natural river left out (see the gaps below) | STAGED_NATURAL_WATERCOURSE_LOST | `valid/default-site.gpkg`, edited by SQL |
| `irreplaceable-area-habitat.gpkg` | `valid/default-site.gpkg` with its woodland parcel marked irreplaceable (Irreplaceable Habitat `Yes`) in both stages | IRREPLACEABLE_HABITAT | seed 1, irreplaceable `habitats` |
| `irreplaceable-area-habitat-blank.gpkg` | `valid/default-site.gpkg` with the Retained woodland H002's Irreplaceable Habitat left blank in both stages: a woodland can be irreplaceable, so it must say No | IRREPLACEABLE_HABITAT | `valid/default-site.gpkg`, edited by SQL |
| `irreplaceable-area-habitat-post-intervention-only.gpkg` | `valid/default-site.gpkg` with the Retained woodland H002 marked irreplaceable (Irreplaceable Habitat `Yes`) at post-intervention only, its baseline row left No | IRREPLACEABLE_HABITAT | `valid/default-site.gpkg`, edited by SQL |
| `irreplaceable-area-habitat-and-comment-invalid.gpkg` | `valid/default-site.gpkg` with the Retained woodland H002 marked irreplaceable (Irreplaceable Habitat `Yes`) in both stages, and the grassland H001's baseline Comment holding U+FFFD: a second problem, so the irreplaceable habitat is listed with the other | IRREPLACEABLE_HABITAT | `valid/default-site.gpkg`, edited by SQL |
| `irreplaceable-vertical-area-habitat.gpkg` | `valid/default-site.gpkg` with the Retained green wall V001 marked irreplaceable (Irreplaceable Habitat `Yes`) in both stages. The template offers a vertical area habitat No alone, so it stands for a file edited outside QGIS | IRREPLACEABLE_HABITAT | `valid/default-site.gpkg`, edited by SQL |
| `irreplaceable-area-habitat-and-tree.gpkg` | `valid/default-site.gpkg` with its woodland parcel and one Retained tree (a veteran tree) marked irreplaceable, in both stages: one error names both | IRREPLACEABLE_HABITAT | seed 1, irreplaceable `habitats`, irreplaceable `trees` |
| `irreplaceable-tree.gpkg` | `valid/default-site.gpkg` with one Retained tree marked irreplaceable (a veteran tree) in both stages | IRREPLACEABLE_HABITAT | seed 1, irreplaceable `trees` |
| `tree-enhanced-from-good.gpkg` | `valid/default-site.gpkg` with T008, a tree Retained in Good condition, Enhanced instead, still Good: a tree in Good condition cannot be enhanced. The template's drop-downs do not offer it, so it stands for a file edited outside QGIS | TREE_NOT_ENHANCEABLE | `valid/default-site.gpkg`, edited by SQL |
| `tree-irreplaceable-blank.gpkg` | `valid/default-site.gpkg` with Irreplaceable Habitat left blank on every tree, in both stages: a tree's Irreplaceable Habitat must be No | IRREPLACEABLE_HABITAT | `valid/default-site.gpkg`, edited by SQL |
| `tree-kept-twice.gpkg` | `valid/default-site.gpkg` with a second Retained point, T004A, linked to the Retained tree T004, on the same spot: two trees kept where the baseline has one | STAGED_TREE_CHILDREN_TOO_MANY | `valid/default-site.gpkg`, edited by SQL |
| `tree-recorded-twice.gpkg` | `valid/default-site.gpkg` with the Retained tree T004 also Created again over itself as an Existing tree, T004A, linked to it, on the same spot, in a lower condition (Poor), 30+ years in advance: one tree both kept and lost and created again, so it would be scored twice | STAGED_TREE_RECORDED_TWICE | `valid/default-site.gpkg`, edited by SQL |
| `irreplaceable-tree-baseline-only.gpkg` | `valid/default-site.gpkg` with the felled tree T002 marked irreplaceable, so only the baseline holds an irreplaceable tree | IRREPLACEABLE_HABITAT | `valid/default-site.gpkg`, edited by SQL |
| `tree-degrade-same-condition.gpkg` | `valid/default-site.gpkg` with the felled tree T007 (Moderate) Created again where it stood, linked to it, 30+ years in advance, in the same condition: kept as it was, it should be Retained | STAGED_TREE_DEGRADE_NOT_VALID | `valid/default-site.gpkg`, edited by SQL |
| `tree-degrade-better-condition.gpkg` | `valid/default-site.gpkg` with the felled tree T007 (Moderate) Created again where it stood, linked to it, 30+ years in advance, in a better condition (Good): a tree that gets better is Enhanced | STAGED_TREE_DEGRADE_NOT_VALID | `valid/default-site.gpkg`, edited by SQL |
| `tree-degrade-advance-10.gpkg` | `valid/default-site.gpkg` with the felled tree T007 (Moderate) Created again where it stood, linked to it, in a lower condition (Poor), only 10 years in advance, where the Metric asks for 30 plus | STAGED_TREE_DEGRADE_NOT_VALID | `valid/default-site.gpkg`, edited by SQL |
| `irreplaceable-tree-post-intervention-only.gpkg` | `valid/default-site.gpkg` with the Retained tree T004 marked irreplaceable at post-intervention only, its baseline row left No | IRREPLACEABLE_HABITAT | `valid/default-site.gpkg`, edited by SQL |
| `missing-habitat-ref-every-layer.gpkg` | `attribute-problems/missing-habitat-ref.gpkg` with the Habitat Ref also left blank on the lost hedgerow HG004 and the lost ditch R002: a habitat with no reference on three layers | HABITAT_REF_MISSING | `attribute-problems/missing-habitat-ref.gpkg`, edited by SQL |
| `missing-habitat-ref-and-comment-invalid.gpkg` | `attribute-problems/missing-habitat-ref.gpkg` with the Created H005's Comment also holding U+FFFD: two problems the same checks find, one of them a habitat with no reference | HABITAT_REF_MISSING | `attribute-problems/missing-habitat-ref.gpkg`, edited by SQL |
| `distinctiveness-out-of-scope-and-comment-invalid.gpkg` | `attribute-problems/distinctiveness-out-of-scope.gpkg` with the baseline H004's Comment also holding U+FFFD: a second problem, so the out-of-scope habitats are listed with the others, under the distinctiveness bands the service allows | HABITAT_DISTINCTIVENESS_NOT_IN_SCOPE | `attribute-problems/distinctiveness-out-of-scope.gpkg`, edited by SQL |
| `comment-too-long.gpkg` | `valid/default-site.gpkg` with the Created H005's Comment 1151 characters long, past the 999-character limit | TEXT_TOO_LONG | `valid/default-site.gpkg`, edited by SQL |
| `comment-invalid-characters.gpkg` | `valid/default-site.gpkg` with the Created H005's Comment holding U+FFFD, the character bytes that are not valid UTF-8 read as | COMMENT_INVALID_CHARACTERS | `valid/default-site.gpkg`, edited by SQL |
| `distinctiveness-post-intervention-only.gpkg` | `valid/default-site.gpkg` with the Created H005 made Lowland meadows, a Very High distinctiveness grassland, in its post-intervention row only | HABITAT_DISTINCTIVENESS_NOT_IN_SCOPE | `valid/default-site.gpkg`, edited by SQL |
| `baseline-area-incomplete.gpkg` | `valid/default-site.gpkg` with the Retained H002's Baseline Condition left blank in both stages: accepted at a baseline upload, refused at a baseline + post-intervention one | BASELINE_HABITATS_INCOMPLETE | `valid/default-site.gpkg`, edited by SQL |
| `baseline-incomplete-every-layer.gpkg` | `valid/default-site.gpkg` with H002's Baseline Condition, HG001's Baseline Condition and R007's Baseline Encroachment into riparian zone left blank, in both stages: refused at a baseline + post-intervention upload, without naming one | BASELINE_HABITATS_INCOMPLETE | `valid/default-site.gpkg`, edited by SQL |

## lineage-problems/

A post-intervention feature names its baseline parent wrongly. `npm run check:lineage` reports each file's own flaw, named in its file name.

| File | Covers | Expected | Built from |
| ---- | ------ | -------- | ---------- |
| `lineage-parent-missing.gpkg` | a Retained area habitat carries no Parent Ref, parent_uuid or parent_geom, so it names no baseline habitat it continues | STAGED_PARENT_LINK_MISSING | seed 1, flaw `lineage-parent-missing` |
| `lineage-parent-unknown.gpkg` | a Retained area habitat names a parent, by Parent Ref and parent_uuid, that is not in the baseline | STAGED_UNKNOWN_PARENT_REF | seed 1, flaw `lineage-parent-unknown` |
| `lineage-parent-wrong.gpkg` | a Retained area habitat names another baseline parcel as its parent, so it lies outside the parent it names | STAGED_OUTSIDE_PARENT | seed 1, flaw `lineage-parent-wrong` |
| `lineage-parent-geom-mismatch.gpkg` | a Retained area habitat's parent_geom is its parent's shape moved 5 m, as if the baseline changed after the copy | STAGED_BASELINE_DRIFTED | seed 1, flaw `lineage-parent-geom-mismatch` |
| `lineage-parent-geom-missing.gpkg` | a Retained area habitat names its parent by Parent Ref and parent_uuid, but has no parent_geom, so the parent's shape cannot be compared | STAGED_BASELINE_DRIFTED | seed 1, flaw `lineage-parent-geom-missing` |

## incomplete/

A watercourse that gets worse, a tree Enhanced to a condition no better than its baseline one, or a created habitat with both advance and delay years, is recorded in a way the service saves as Incomplete rather than refuses. So is a baseline watercourse with no River Type, which may lie up to 10 m outside the red line.

| File | Covers | Expected | Built from |
| ---- | ------ | -------- | ---------- |
| `area-created-no-condition-or-timing.gpkg` | `valid/default-site.gpkg` with H005, a Created area habitat, given no Proposed Condition, years created in advance or delay | accepted, H005 saved Incomplete, with no target condition to price it at | `valid/default-site.gpkg`, edited by SQL |
| `tree-created-no-habitat-type.gpkg` | `valid/default-site.gpkg` with T005, a newly planted tree with no parent, given no Proposed Rural or Urban Tree: a Created tree with no habitat type | accepted, T005 saved Incomplete with no habitat type, its broad habitat still Individual trees | `valid/default-site.gpkg`, edited by SQL |
| `tree-enhanced-not-better.gpkg` | `valid/default-site.gpkg` with T006, a tree Enhanced from Moderate to Good, given a Proposed Condition of Moderate: an enhancement that does not improve its condition. The template's drop-down does not offer it, so it stands for a file edited outside QGIS | accepted, the tree saved as Incomplete with its Proposed Condition cleared, as the Metric does not score the enhancement | `valid/default-site.gpkg`, edited by SQL |
| `baseline-incomplete-every-layer-baseline.gpkg` | `valid/default-site-baseline.gpkg` with one habitat on each layer missing a value its units need: H002's Baseline Condition, HG001's Baseline Condition and R007's Baseline Encroachment into riparian zone left blank. Saved Incomplete at a baseline upload | saved as Incomplete: the three habitats, at no units | `valid/default-site-baseline.gpkg`, edited by SQL |
| `watercourse-proposed-encroachment-blank.gpkg` | `valid/default-site.gpkg` with the Enhanced R006's Proposed Encroachment into Watercourse and the Created R004's Proposed Encroachment into riparian zone left blank | saved as Incomplete: both watercourses | `valid/default-site.gpkg`, edited by SQL |
| `watercourses-created-only-incomplete.gpkg` | `valid/watercourses-created-only.gpkg` with its one watercourse, the Created ditch R004, given no Proposed Encroachment into riparian zone: the Medium distinctiveness group's only watercourse is Incomplete, and the watercourses trading summary still lists the group, and Ditches in it (BMD-1263) | saved as Incomplete: the ditch, the site's only watercourse | `valid/default-site.gpkg`, edited by SQL |
| `hedgerow-created-no-condition-or-timing.gpkg` | `valid/default-site.gpkg` with HG015, a Created hedgerow, given no Proposed Condition, years created in advance or delay: the hedgerow twin of `incomplete/area-created-no-condition-or-timing.gpkg` | saved as Incomplete: the hedgerow, with no target condition to price it at | `valid/default-site.gpkg`, edited by SQL |
| `advance-delay-both-set-every-layer.gpkg` | `valid/default-site.gpkg` with both years created in advance (2) and delay (3) set on a Created and an Enhanced feature on each layer: area habitats H005 and H001, hedgerows HG009 and HG002, watercourses R003 and R006 | saved as Incomplete: the six features, as the service takes one of the two years, not both | `valid/default-site.gpkg`, edited by SQL |
| `area-enhanced-significance-blank.gpkg` | `valid/default-site.gpkg` with the Enhanced H006's Proposed Strategic Significance left blank | saved as Incomplete: the area habitat | `valid/default-site.gpkg`, edited by SQL |
| `vertical-area-enhanced-significance-blank.gpkg` | `valid/default-site.gpkg` with the Enhanced V002's Proposed Strategic Significance left blank | saved as Incomplete: the vertical area habitat | `valid/default-site.gpkg`, edited by SQL |
| `hedgerow-enhanced-significance-blank.gpkg` | `valid/default-site.gpkg` with the Enhanced HG002's Proposed Strategic Significance left blank | saved as Incomplete: the hedgerow | `valid/default-site.gpkg`, edited by SQL |
| `watercourse-enhanced-significance-blank.gpkg` | `valid/default-site.gpkg` with the Enhanced R006's Proposed Strategic Significance left blank | saved as Incomplete: the watercourse | `valid/default-site.gpkg`, edited by SQL |
| `tree-enhanced-significance-blank.gpkg` | `valid/default-site.gpkg` with the Enhanced T013's Proposed Strategic Significance left blank | saved as Incomplete: the tree | `valid/default-site.gpkg`, edited by SQL |
| `split-parcel-enhanced-significance-blank.gpkg` | `valid/retained-enhanced-lost-parcels.gpkg` with H008's Enhanced part H008b given no Proposed Strategic Significance, beside its Retained part H008a and its part H008c lost to development: a baseline habitat partly lost whose enhancement cannot be priced | saved as Incomplete: H008b | `valid/retained-enhanced-lost-parcels.gpkg`, edited by SQL |
| `advance-delay-both-set.gpkg` | a created habitat carries both advance and delayed creation years | (accepted; saved Incomplete with both advance and delay cleared) | seed 1, flaw `advance-delay-both-set` |
| `degrade-watercourse-advance-not-encroachment.gpkg` | a watercourse whose condition gets worse, with no change of encroachment, is created 10 years in advance, which the Metric allows only where encroachment increases with no other impact | saved as Incomplete, with its years created in advance cleared | seed 1, flaw `degrade-watercourse-advance-not-encroachment` |
| `untyped-watercourse-outside-at-limit-baseline.gpkg` | a baseline watercourse with no River Type runs on across the red line to end 10 m outside it, on the limit for a watercourse with no type | saved as Incomplete, for want of a River Type: a watercourse with no type may lie up to 10 m outside the red line (BMD-1109) | seed 1, baseline stage, flaw `untyped-watercourse-outside-at-limit` |

## version-problems/

The template version record is missing, doubled, unreadable or unsupported.

| File | Covers | Expected | Built from |
| ---- | ------ | -------- | ---------- |
| `version-record-missing.gpkg` | the GeoPackage has no template version record | TEMPLATE_VERSION_MISSING | seed 1, flaw `version-record-missing` |
| `version-record-duplicated.gpkg` | the GeoPackage has two template version records | TEMPLATE_VERSION_DUPLICATED | seed 1, flaw `version-record-duplicated` |
| `version-unsupported.gpkg` | the template version record names a version the service does not support (the next major version after 1.0) | TEMPLATE_VERSION_UNSUPPORTED | seed 1, flaw `version-unsupported` |
| `version-record-invalid.gpkg` | `valid/default-site.gpkg` with a template version record that names the bng-service format but no version, so it cannot be read | TEMPLATE_VERSION_INVALID | `valid/default-site.gpkg`, edited by SQL |

## bng-500/

Real sites from the BNG500 corpus, built from real Defra metric workbooks as legacy files and converted by the BNG Service template's own converter (`old_to_new.py`, bng-metric-template) as a user converts a legacy file. They are what the converter wrote, before the manual steps it leaves to the user (its warnings), so each still holds values the template does not offer; the recipes list them, and the tests pin them. The legacy files they came from are gone, so they are kept as committed rather than rebuilt.

| File | Covers | Expected | Built from |
| ---- | ------ | -------- | ---------- |
| `BROADLAND_2024_3282.gpkg` | `BROADLAND_2024_3282`, converted. Values the template does not offer in Individual Trees Post-Intervention (Baseline Tree Size) | not ready to upload as it stands: the converter's manual steps (its warnings) are still to do | kept as committed: converted from a legacy pair by bng-metric-template's converter |
| `BarkingandDagenham2400625FULL.gpkg` | `BarkingandDagenham2400625FULL`, converted. Lineage: `lineage-parent-missing`. Values the template does not offer in Individual Trees Post-Intervention (Baseline Tree Size, Proposed Strategic Significance); Watercourses Post-Intervention (Baseline Encroachment into riparian zone, Proposed Encroachment into riparian zone, Baseline Encroachment into Watercourse, Proposed Encroachment into Watercourse) | not ready to upload as it stands: the converter's manual steps (its warnings) are still to do | kept as committed: converted from a legacy pair by bng-metric-template's converter |
| `CAMBRIDGE_24_03964_FUL.gpkg` | `CAMBRIDGE_24_03964_FUL`, converted. Values the template does not offer in Area Habitats Post-Intervention (Proposed Strategic Significance); Individual Trees Post-Intervention (Baseline Tree Size) | not ready to upload as it stands: the converter's manual steps (its warnings) are still to do | kept as committed: converted from a legacy pair by bng-metric-template's converter |
| `Sunderland_24_00723_FU4.gpkg` | `Sunderland_24_00723_FU4`, converted. Values the template does not offer in Area Habitats Baseline (Baseline Habitat Type); Area Habitats Post-Intervention (Habitat created in advance/years); Hedgerows Post-Intervention (Habitat created in advance/years); Individual Trees Post-Intervention (Baseline Tree Size, Habitat Created/Enhanced in advance/years); Watercourses Post-Intervention (Baseline Encroachment into riparian zone, Proposed Encroachment into riparian zone) | not ready to upload as it stands: the converter's manual steps (its warnings) are still to do | kept as committed: converted from a legacy pair by bng-metric-template's converter |
| `Wiltshire_PL_2024_08441.gpkg` | `Wiltshire_PL_2024_08441`, converted. Values the template does not offer in Watercourses Post-Intervention (Baseline Encroachment into riparian zone, Proposed Encroachment into riparian zone, Baseline Encroachment into Watercourse, Proposed Encroachment into Watercourse) | not ready to upload as it stands: the converter's manual steps (its warnings) are still to do | kept as committed: converted from a legacy pair by bng-metric-template's converter |

## malformed/

Not a GeoPackage at all.

| File | Covers | Expected | Built from |
| ---- | ------ | -------- | ---------- |
| `not-a-geopackage.gpkg` | A text file with a `.gpkg` extension: not a GeoPackage at all | refused: the file cannot be read as a GeoPackage | a text file, written as it is |

## filename-problems/

A valid file; only the upload's own file name is invalid.

| File | Covers | Expected | Built from |
| ---- | ------ | -------- | ---------- |
| `default site [invalid chars].gpkg` | `valid/default-site.gpkg` byte for byte; the brackets are invalid in an uploaded file name | refused: the file name has characters `SAFE_FILENAME_RE` forbids | copy of `valid/default-site.gpkg` |

## Gaps

- A natural river left out, and an irreplaceable tree that gets worse: the service refuses either file for another reason first, so a fixture could not show the rule. Natural rivers (Other rivers and streams, High; Priority habitat, V.High) are out of the service's scope, and only canals and ditches may be lost (a culvert left out is refused, STAGED_NATURAL_WATERCOURSE_LOST: `attribute-problems/watercourse-culvert-left-out.gpkg`); an irreplaceable tree is refused whether or not it gets worse (`attribute-problems/irreplaceable-tree.gpkg`).
