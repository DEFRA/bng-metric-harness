# GeoPackage validation explained

Every rule the BNG Metric service applies to an uploaded GeoPackage: what each one checks, and which example file demonstrates it.

**This document is generated.** Editing it directly will be undone by the next run — change the generator instead, by running `/geopackage-validation-explainer` in `bng-metric-harness`. It reflects backend `4b4a0d0`, frontend `d4b7d8f` and bng-library `f292646`, all on `main`, and was generated on 2026-12-04.

For how biodiversity units are calculated once a file is accepted, see [rules-engine-explained.md](rules-engine-explained.md).

The wording the user is shown for each rule, on its own and in a list, is kept in one file in the frontend: [`src/server/common/error-text/error-text.yaml`](https://github.com/DEFRA/bng-metric-frontend/blob/main/src/server/common/error-text/error-text.yaml). Review or change the copy there.

## How to read this

Every rule under [The rules](#the-rules) **rejects the upload**: nothing is saved and the file must be corrected and uploaded again. Separately, an accepted file can still contain features that score zero and show as **Incomplete**, when a habitat or condition is not recognised. Those are not upload rules and are not listed here, so a clean upload is not confirmation that every feature was understood.

Two things worth knowing before using the table:

- **The structural rules run first and stop the upload.** Nothing in the geometry or habitat-data groups is reached until the file format, layer, column and coordinate-system rules all pass. Expect to fix a file in two rounds rather than one.
- **What you see on screen often does not identify the rule.** Of 89 rules, 59 have a message of their own, 30 show a message of their own as a list of what it names, 0 show the service's own message as a list of what it names, 0 show a placeholder, and 0 fall back to a generic message shared with other rules when they are the only fault: about layer and column names, about the file, or about the service. Each row records which applies.

Example files are paths under `example-files/` in this repository, worked out by running the real validation gate over every fixture and recording which rule it reports. That directory is a reference corpus for people, not something the service reads, and `journey-tests` and `backend` keep their own separate copies — so a rule with an example file here is not necessarily covered by an automated test.

## The rules

### File name

| Rule and example file | What it checks |
| --- | --- |
| `INVALID_FILENAME` — *filename-problems/Baseline [invalid chars].gpkg; service-template/filename-problems/default site [invalid chars].gpkg* | The name of the uploaded file contains a character the service does not accept. Letters, numbers, spaces, full stops, underscores, hyphens and round brackets all pass, and the name has to begin with a letter or number; nothing inside the file is looked at. The user sees its own message. |
| `FILENAME_TOO_LONG` — *no geopackage fixture* | The name of the uploaded file is longer than the service accepts. Nothing inside the file is looked at. The user sees its own message. |

### File format

| Rule and example file | What it checks |
| --- | --- |
| `GPKG_INVALID_FILE` — *malformed/Not a valid geopackage.gpkg; service-template/malformed/not-a-geopackage.gpkg* | The upload cannot be opened as a database at all. Usually something that is not a GeoPackage — a shapefile, a zip, a spreadsheet — or a .gpkg truncated by an interrupted copy. The user sees its own message. |
| `GPKG_NOT_A_GEOPACKAGE` — *no geopackage fixture* | The file opens as a database but is not stamped as a GeoPackage. Typically a SpatiaLite or plain SQLite database given a .gpkg name; the stamp is inside the file, so renaming the extension does not help. The user sees its own message. |
| `GPKG_MISSING_SYSTEM_TABLE` — *no geopackage fixture* | One of the GeoPackage's own internal housekeeping tables is absent, so the file is broken at the format level rather than merely wrong. Reported once per missing table. The user sees its own message. |

### Template version

| Rule and example file | What it checks |
| --- | --- |
| `TEMPLATE_VERSION_MISSING` — *service-template/version-problems/version-record-missing.gpkg* | The file carries no record of which BNG Service template version it was made from, and it is not a file from the older Natural England template either, so the service cannot tell what it is. The user sees its own message. |
| `TEMPLATE_VERSION_DUPLICATED` — *service-template/version-problems/version-record-duplicated.gpkg* | The file carries more than one template version record, so which version it was made from is ambiguous. Usually the result of merging two template files. The user sees its own message. |
| `TEMPLATE_VERSION_INVALID` — *service-template/version-problems/version-record-invalid.gpkg* | The template version record is present but cannot be read, or does not say that the file is a BNG Service template and which version. The user sees its own message. |
| `TEMPLATE_VERSION_UNSUPPORTED` — *service-template/version-problems/version-unsupported.gpkg* | The file names a BNG Service template version the service does not read, such as one newer than the service or one it no longer supports. The user sees its own message. |
| `LEGACY_TEMPLATE_NOT_ACCEPTED` — *service-template/invalid-schema/legacy-template.gpkg* | The file was made from the older Natural England template while the service is taking BNG Service template files. The template's QGIS plugin converts one to the other. The user sees its own message. |

### Layers

| Rule and example file | What it checks |
| --- | --- |
| `GPKG_MISSING_LAYER` — *invalid-schema/Baseline - no habitats table (three rlb polygons).gpkg; invalid-schema/Baseline - no habitats table.gpkg; invalid-schema/Post-intervention - no geometry column in RLB layer.gpkg; service-template/invalid-schema/no-area-habitats-baseline-table.gpkg; service-template/invalid-schema/no-post-intervention-tables.gpkg* | A layer the template requires is absent; a layer that exists under a different name counts as missing. In the legacy template, Habitats and Red Line Boundary are required. In the BNG Service template, every Baseline and Post-Intervention table the template version lists is required, the Post-Intervention ones included, even in a baseline-only file, where they are present and empty. The user sees its own message. |
| `GPKG_UNEXPECTED_FEATURE_LAYER` — *spatial-problems/Baseline - iggi outside.gpkg* | The file carries a vector mapping layer the template does not list — a constraints layer, a site plan, a working copy. Raster and tile layers are not examined, so an embedded basemap is not caught. The user sees its own message. |

### Coordinate reference system

| Rule and example file | What it checks |
| --- | --- |
| `GPKG_BASELINE_SRS_ID` — *invalid-schema/Baseline - rlb has wrong spatial reference.gpkg; service-template/invalid-schema/red-line-boundary-wrong-spatial-reference.gpkg* | A layer is not in British National Grid (EPSG:27700), or no usable coordinate system number can be read for it. Latitude and longitude and Web Mercator are both rejected. Reported once per layer. The user sees its own message, listing what it names. |
| `GPKG_BASELINE_GPKG_SRS_INCONSISTENT` — *no geopackage fixture* | The file records one layer's coordinate system in two places and the two disagree. A GIS package will display such a layer without complaint. The user sees its own message, listing what it names. |

### Geometry registration and declared type

| Rule and example file | What it checks |
| --- | --- |
| `GPKG_BASELINE_CONTENTS_DATA_TYPE` — *no geopackage fixture* | A layer is registered as something other than a vector mapping layer. Believed unreachable in practice: only layers already registered as mapping layers are ever examined. The user sees its own message, listing what it names. |
| `GPKG_BASELINE_INVALID_GEOMETRY_COLUMN_NAME` — *service-template/invalid-schema/wrong-geometry-column-name-in-red-line-boundary.gpkg* | The column holding a layer's shapes has the wrong name. In the legacy template, only its validity is checked: a name containing something other than letters, digits and underscores. In the BNG Service template, the name must also be the one the template gives that layer. The user sees its own message, listing what it names. |
| `GPKG_BASELINE_MULTIPLE_GEOMETRY_COLUMNS` — *invalid-schema/Post-intervention - multiple geometry columns in RLB layer.gpkg; service-template/invalid-schema/multiple-geometry-columns-in-red-line-boundary.gpkg* | A layer has more than one column holding shapes, either in its registration or in the table itself. Usually the result of a merge or join carrying a second geometry across. The user sees its own message, listing what it names. |
| `GPKG_BASELINE_GEOMETRY_TYPE_NAME` — *invalid-schema/Baseline - wrong geometry type in Habitats.gpkg; invalid-schema/Baseline - wrong geometry type in Hedgerows.gpkg; invalid-schema/Baseline - wrong geometry type in Rivers.gpkg; invalid-schema/Post-intervention - wrong geometry type in RLB layer.gpkg; service-template/invalid-schema/wrong-geometry-type-in-area-habitats.gpkg; service-template/invalid-schema/wrong-geometry-type-in-hedgerows.gpkg; service-template/invalid-schema/wrong-geometry-type-in-red-line-boundary.gpkg; service-template/invalid-schema/wrong-geometry-type-in-watercourses.gpkg* | A layer's declared shape type differs from the template, regardless of what was actually drawn. In the legacy template, Habitats must be declared MultiPolygon and Red Line Boundary Polygon. In the BNG Service template, area habitats and the red line boundary are declared Polygon, hedgerows, watercourses and vertical area habitats LineString, and trees Point. The user sees its own message, listing what it names. |
| `GPKG_BASELINE_GEOMETRY_REGISTRATION_MISSING` — *no geopackage fixture* | A layer is listed as a mapping layer but the file never records which of its columns holds the shapes, so no GIS tool can draw it. Applies to the optional layers; the two required layers have their own rules. The user sees its own message, listing what it names. |
| `GPKG_HABITATS_NO_GEOMETRY_COLUMN` — *no geopackage fixture* | The same missing registration, reported specifically for the Habitats layer. The user sees its own message. |
| `GPKG_RLB_NO_GEOMETRY_COLUMN` — *service-template/invalid-schema/no-geometry-column-in-red-line-boundary.gpkg* | The same missing registration, reported specifically for the Red Line Boundary layer. The user sees its own message. |

### Columns

| Rule and example file | What it checks |
| --- | --- |
| `GPKG_BASELINE_MISSING_COLUMN` — *invalid-schema/Baseline - missing and wrong column names in Habitats.gpkg; invalid-schema/Baseline - missing columns in Habitats.gpkg; invalid-schema/Baseline - wrong column names in Habitats.gpkg; service-template/invalid-schema/missing-columns-in-area-habitats.gpkg; service-template/invalid-schema/wrong-column-names-in-area-habitats.gpkg* | A column the template defines is absent, which includes any template column that has been renamed. Reported once per missing column per layer, so a stripped-down layer produces many at once. The user sees its own message. |
| `GPKG_BASELINE_COLUMN_SQLITE_TYPE` — *invalid-schema/Baseline - wrong column data types in Habitats.gpkg; invalid-schema/Baseline - wrong geometry type in Habitats.gpkg; invalid-schema/Baseline - wrong geometry type in Hedgerows.gpkg; invalid-schema/Baseline - wrong geometry type in Rivers.gpkg; service-template/invalid-schema/wrong-column-data-types-in-area-habitats.gpkg; service-template/invalid-schema/wrong-geometry-type-in-area-habitats.gpkg; service-template/invalid-schema/wrong-geometry-type-in-hedgerows.gpkg; service-template/invalid-schema/wrong-geometry-type-in-red-line-boundary.gpkg; service-template/invalid-schema/wrong-geometry-type-in-watercourses.gpkg* | A column exists with the right name but holds the wrong kind of value — text where a number is expected, or the reverse. Column length is never compared, so a text field of any size passes. The user sees its own message. |
| `GPKG_BASELINE_COLUMN_NOT_NULL` — *no geopackage fixture* | A column's must-always-have-a-value setting differs from the template. Only the row identifier is required to carry one, so this fires either because it lost that setting or because another column gained it. The user sees its own message. |
| `GPKG_BASELINE_COLUMN_PRIMARY_KEY` — *no geopackage fixture* | The column acting as the layer's unique row identifier is not the one the template expects. The user sees its own message. |

### Shapes present and of the right kind

| Rule and example file | What it checks |
| --- | --- |
| `NO_REDLINE` — *service-template/spatial-problems/redline-missing-baseline.gpkg* | No red line boundary reached the geometry stage. In a legacy template file the equivalent structural rule fires first, and both are shown to the user as the same message; the BNG Service template has no structural rule for it, so this is the one a file with no red line boundary meets. The user sees its own message. |
| `GPKG_RLB_NO_POLYGON` — *empty-layer/Baseline - no rlb polygons.gpkg* | The Red Line Boundary layer contains no area shape. Rows with nothing drawn, and rows holding a line or point, do not count towards the total. The user sees its own message. |
| `GPKG_RLB_TOO_MANY_POLYGONS` — *invalid-schema/Baseline - three rlb polygons.gpkg; service-template/spatial-problems/redline-multiple-baseline.gpkg* | The Red Line Boundary layer holds more than one row. What is counted is rows, not separate pieces of land, so a site of several detached areas stored as one multi-part feature passes. The user sees its own message. |
| `NO_HABITAT_AREAS` — *empty-layer/Baseline - no habitats (full site).gpkg; empty-layer/Baseline - no habitats (minimal site).gpkg; service-template/empty-layer/no-habitats.gpkg* | The Habitats layer contains no area shape at all. Also fires when every shape in the layer is the wrong kind, which reads as though the layer were empty. The user sees its own message. |
| `GPKG_HABITATS_WRONG_GEOMETRY_TYPE` — *no geopackage fixture* | The Habitats layer holds at least one valid area shape and also something that is not one — a stray line or point mixed into the same layer. The user sees its own message. |
| `GPKG_HEDGEROWS_NO_LINESTRING_GEOMETRY` — *no geopackage fixture* | The Hedgerows layer has rows but not one usable line among them. An entirely empty optional layer passes; a layer of rows with nothing drawn does not. The user sees its own message. |
| `GPKG_HEDGEROWS_WRONG_GEOMETRY_TYPE` — *no geopackage fixture* | The Hedgerows layer holds at least one valid line and also something that is not a line. The user sees its own message. |
| `GPKG_RIVERS_NO_LINESTRING_GEOMETRY` — *no geopackage fixture* | The Rivers layer has rows but not one usable line among them, on the same terms as Hedgerows. The user sees its own message. |
| `GPKG_RIVERS_WRONG_GEOMETRY_TYPE` — *no geopackage fixture* | The Rivers layer holds at least one valid line and also something that is not a line. The user sees its own message. |
| `GPKG_TOO_MANY_FEATURES` — *no geopackage fixture* | The file holds more features, counted across all its layers, than the service can check in one upload. Nothing is wrong with the features themselves; the limit is set by the service's configuration rather than by the metric. The user sees its own message. |

### Unreadable shape data

| Rule and example file | What it checks |
| --- | --- |
| `GPKG_RLB_UNREADABLE_GEOMETRY` — *no geopackage fixture* | A row in the Red Line Boundary layer holds shape data that cannot be interpreted at all — truncated or corrupt, rather than badly drawn. One such row stops the rest of that layer's checks. The user sees its own message. |
| `GPKG_HABITATS_UNREADABLE_GEOMETRY` — *no geopackage fixture* | A row in the Habitats layer holds shape data that cannot be interpreted at all. The user sees its own message. |
| `GPKG_HEDGEROWS_UNREADABLE_GEOMETRY` — *no geopackage fixture* | A row in the Hedgerows layer holds shape data that cannot be interpreted at all. The user sees its own message. |
| `GPKG_RIVERS_UNREADABLE_GEOMETRY` — *no geopackage fixture* | A row in the Rivers layer holds shape data that cannot be interpreted at all. The user sees its own message. |

### Valid shapes

| Rule and example file | What it checks |
| --- | --- |
| `REDLINE_INVALID_GEOMETRY` — *service-template/spatial-problems/self-intersecting-redline-baseline.gpkg; spatial-problems/Baseline - self intersecting redline.gpkg* | The red line boundary is recognisable as an area but is not a legal one — most often a bowtie where the outline crosses itself, leaving no consistent answer to what is inside the site. Only the first fault is reported, with its map location. The user sees its own message. |
| `AREA_PARCELS_INVALID_GEOMETRY` — *service-template/spatial-problems/bowtie-parcel-baseline.gpkg; service-template/spatial-problems/crossed-parcel-alone-baseline.gpkg; spatial-problems/Baseline - bowtie parcel.gpkg* | A habitat parcel is not a legal area shape, for the same reasons. Unlike the boundary check, every offending parcel is named, up to fifty. The user sees its own message, listing what it names. |

### How the shapes fit together

| Rule and example file | What it checks |
| --- | --- |
| `PARCEL_OVERLAPS` — *service-template/spatial-problems/overlapping-parcels-baseline.gpkg; spatial-problems/Baseline - overlapping parcels.gpkg* | Two habitat parcels claim the same ground. Parcels that merely touch along a shared edge always pass. An overlap is tolerated up to 0.5 m². The user sees its own message, listing what it names. |
| `SLIVERS_OUTSIDE_REDLINE` — *no geopackage fixture* | Habitat parcel material escaping past the boundary, measured on the parcels as a whole rather than per parcel. Reports a location rather than naming a parcel. Tolerance 0.5 m². The user sees its own message. |
| `AREA_PARCELS_OUTSIDE_REDLINE` — *service-template/spatial-problems/parcel-outside-redline-baseline.gpkg; spatial-problems/Baseline - parcel outside redline.gpkg* | A single habitat parcel escaping past the boundary. Measures escaping area rather than testing containment, so parcels sharing an edge with the boundary are not flagged. Tolerance 0.5 m². The user sees its own message, listing what it names. |
| `HEDGEROWS_OUTSIDE_REDLINE` — *service-template/spatial-problems/hedgerow-outside-baseline.gpkg; spatial-problems/Baseline - hedgerow outside.gpkg* | Hedgerow length falling outside the boundary. The tolerance is a total across every excursion, not an allowance per excursion. Tolerance 0.1 m. The user sees its own message, listing what it names. |
| `WATERCOURSES_OUTSIDE_REDLINE` — *service-template/spatial-problems/canal-outside-over-limit.gpkg; service-template/spatial-problems/culvert-outside.gpkg; service-template/spatial-problems/ditch-outside-over-limit.gpkg; service-template/spatial-problems/remeandered-watercourse-outside.gpkg; service-template/spatial-problems/untyped-watercourse-outside-over-limit-baseline.gpkg; service-template/spatial-problems/watercourse-outside-baseline.gpkg; spatial-problems/Baseline - watercourse outside.gpkg* | A watercourse lies further outside the boundary than its type allows. Every part of it has to be inside the boundary or within that distance of it, so one lying exactly on the distance passes, as does one wholly outside the boundary but within it. A watercourse with no type is allowed the most any type is. Any other type is allowed none. A watercourse allowed no distance is judged on the same terms as hedgerows. The distance allowed each type is: canals 10 m, ditches 5 m, culvert 0 m. The user sees its own message, listing what it names. |
| `IGGIS_OUTSIDE_REDLINE` — *no geopackage fixture* | Green infrastructure area escaping past the boundary. Unreachable in ordinary use, and demonstrably so: that layer is not in the template, so the fixture built to exercise this rule is rejected as an unexpected layer before the containment check runs. Tolerance 0.5 m². The user sees its own message, listing what it names. |
| `TREES_OUTSIDE_REDLINE` — *service-template/spatial-problems/tree-outside-baseline.gpkg; spatial-problems/Baseline - tree outside.gpkg* | A tree sits outside the boundary. Unlike the line rules this is a straight-line distance per tree, so a tree inside or exactly on the boundary passes. Tolerance 0.1 m. The user sees its own message, listing what it names. |
| `AREA_SUM_MISMATCH` — *service-template/spatial-problems/area-sum-mismatch-baseline.gpkg; spatial-problems/Baseline - area sum mismatch.gpkg* | The total area of the habitat parcels differs from the boundary area. The tolerance is absolute rather than proportional, so large sites are harder to pass. Both totals are plain sums, so a gap and an overlap of similar size cancel out and the check stays silent. Tolerance 0.5 m². The user sees its own message. |
| `REDLINE_OUTSIDE_ENGLAND` — *service-template/spatial-problems/redline-not-in-england-baseline.gpkg; spatial-problems/Baseline - redline not in england.gpkg* | Part of the boundary falls outside a reference outline of England. That outline is heavily generalised, so genuinely English coastal and border sites can fail it. Tolerance 0.5 m². The user sees its own message. |
| `REDLINE_AREA_TOO_LARGE` — *service-template/spatial-problems/redline-too-large-baseline.gpkg* | The boundary encloses more land than any real site plausibly would, so in practice this catches a coordinate system error or a stray vertex. The cap is 100 km². The user sees its own message. |
| `AREA_PARCELS_TOO_SMALL` — *service-template/spatial-problems/parcel-too-small-baseline.gpkg; spatial-problems/Baseline - parcel too small.gpkg* | A single habitat parcel covers less ground than the smallest area a genuine parcel is expected to occupy, marking it as a stray digitising artefact rather than a real habitat. It is judged on area alone, so a long, thin parcel passes as long as its total footprint is large enough. The minimum parcel area is 1 m². The user sees its own message, listing what it names. |
| `VERTICAL_HABITATS_OUTSIDE_REDLINE` — *service-template/spatial-problems/iggi-outside-baseline.gpkg* | Vertical area habitat length falling outside the boundary. A vertical habitat, such as a green wall, is drawn as a line along the face it covers, so it is judged on the same terms as hedgerows. Tolerance 0.1 m. The user sees its own message, listing what it names. |

### Habitat data

| Rule and example file | What it checks |
| --- | --- |
| `HABITAT_DISTINCTIVENESS_NOT_IN_SCOPE` — *attribute-problems/Baseline - habitat distinctiveness out of scope.gpkg; service-template/attribute-problems/distinctiveness-out-of-scope-and-comment-invalid.gpkg; service-template/attribute-problems/distinctiveness-out-of-scope.gpkg; service-template/attribute-problems/distinctiveness-post-intervention-only.gpkg* | A habitat falls in the High or Very High distinctiveness band, which this service does not yet handle. Applies to area habitats, hedgerows and watercourses, and to habitats proposed as well as existing. Around half of all area habitat types are affected, and an ordinary river or stream always is. The user sees its own message. |
| `HABITAT_REF_MISSING` — *attribute-problems/Baseline - missing habitat ref.gpkg; attribute-problems/Baseline - missing habitat refs on every layer.gpkg; attribute-problems/Post-intervention - missing habitat ref.gpkg; service-template/attribute-problems/degrade-habitat-ref-blank.gpkg; service-template/attribute-problems/missing-habitat-ref-and-comment-invalid.gpkg; service-template/attribute-problems/missing-habitat-ref-every-layer.gpkg; service-template/attribute-problems/missing-habitat-ref.gpkg* | A habitat on the area habitat, hedgerow or watercourse layer has no parcel reference, or one made up only of spaces. Every such habitat is reported together as one error rather than one each. Urban trees are not checked, as they carry a tree reference instead. Habitats may share a reference. A reference that is too long is refused by the length rule instead. The user sees its own message. |
| `HABITAT_REF_INVALID_CHARACTERS` — *attribute-problems/Baseline - habitat ref invalid UTF-8 bytes.gpkg; attribute-problems/Baseline - habitat ref invalid characters.gpkg; service-template/attribute-problems/habitat-ref-invalid-characters.gpkg* | A parcel reference on the area habitat, hedgerow or watercourse layer contains bytes that are not valid UTF-8 text, or is stored as raw bytes rather than text. It is detected after the text is decoded, so a reference that genuinely contains the Unicode replacement character is rejected too. Every such habitat is reported together as one error. The user sees its own message. |
| `TREE_COUNT_NOT_WHOLE` — *no geopackage fixture* | An individual tree point's Count, the number of trees it stands for, is filled in with something other than a whole number of one or more. A blank Count passes, and is read as one tree. The user sees its own message, listing what it names. |
| `BASELINE_NOT_ENHANCEABLE` — *no geopackage fixture* | A post-intervention habitat is recorded as Enhanced, but its baseline habitat is one the service cannot enhance at all — for example a medium distinctiveness habitat already in good condition. The whole file is refused rather than the enhancement being dropped, and every such habitat is named at once. The user sees its own message. |
| `VERTICAL_HABITAT_AREA_NOT_POSITIVE` — *service-template/attribute-problems/vertical-area-missing.gpkg* | A vertical area habitat's Area is blank, zero, negative or not a number. The surveyor types this in, in hectares, as the area estimated on site; the line drawn on the map cannot supply it, so without it there is nothing to value the habitat on. Every such habitat is named at once. The user sees its own message, listing what it names. |
| `NO_DERIVED_BASELINE_HABITATS` — *no geopackage fixture* | The file yields no baseline area habitats at all. Saving it would replace the site's stored baseline, including any edits made on screen, with an empty one. Typically a legacy post-intervention file made only of Created habitats, so that no row describes a habitat at baseline. A BNG Service template file whose Area Habitats Baseline table is empty is refused before this, as a file with no area habitats. The user sees its own message. |
| `BASELINE_TYPE_MISSING` — *attribute-problems/Post-intervention - blank baseline types on every layer.gpkg* | A post-intervention habitat recorded as Retained or Enhanced does not say what habitat it was at baseline. That habitat has to appear in the baseline, and leaving it out would understate the baseline and overstate the gain. The user sees its own message. |
| `POST_INTERVENTION_TABLES_EMPTY` — *no geopackage fixture* | A BNG Service template file uploaded as a baseline and post-intervention file has nothing in any of its post-intervention tables, so there is no post-intervention stage to save. The user sees its own message. |
| `COMMENT_INVALID_CHARACTERS` — *service-template/attribute-problems/comment-invalid-characters.gpkg* | A habitat's comment holds characters the service cannot read as text. This applies to the comment on any area habitat, tree, hedgerow or watercourse. The user sees its own message. |
| `TEXT_TOO_LONG` — *attribute-problems/Baseline - habitat ref too long.gpkg; attribute-problems/Post-intervention - comment too long.gpkg; attribute-problems/Post-intervention - habitat ref too long.gpkg; service-template/attribute-problems/comment-too-long.gpkg* | A text value in the file is longer than its column allows, counted in characters (an accented letter or an emoji counts as one), with spaces at either end ignored. References, Location and every drop-down column have one limit, Spatial risk category a longer one, and comments and the site details on the red line boundary the longest; the template declares each as the column's width. This is checked before any other rule reads a value, on every table the upload reads, whatever tool wrote the file. The user sees its own message. |
| `VALUE_NOT_ALLOWED` — *attribute-problems/Post-intervention - blank and placeholder baseline types on every layer.gpkg* | A drop-down column, or a column the template fills in, holds a value that none of the template's lists offers for that column. A list number in front of the value, differences of capital letters and spaces, and a blank value are all accepted; whether the value suits the rest of its row is left to the later rules. The user sees its own message. |
| `BASELINE_HABITATS_INCOMPLETE` — *service-template/attribute-problems/baseline-area-incomplete.gpkg; service-template/attribute-problems/baseline-incomplete-every-layer.gpkg* | A post-intervention file is uploaded while one or more area habitats, hedgerows or watercourses in its baseline are Incomplete, because something their units need is missing or their units cannot be worked out. The baseline cannot be changed once a post-intervention file is uploaded, so the file is refused; an upload of the baseline alone is not. The user sees its own message, listing what it names. |
| `TREE_NOT_ENHANCEABLE` — *service-template/attribute-problems/tree-enhanced-from-good.gpkg* | An individual tree after intervention is recorded as Enhanced, but its baseline tree is already in good condition. A tree has no better condition than good, and urban and rural trees share one distinctiveness, so a tree in good condition cannot be enhanced at all. The whole file is refused, and every such tree is named at once. The user sees its own message. |
| `IRREPLACEABLE_HABITAT` — *service-template/attribute-problems/irreplaceable-area-habitat-and-comment-invalid.gpkg; service-template/attribute-problems/irreplaceable-area-habitat-and-tree.gpkg; service-template/attribute-problems/irreplaceable-area-habitat-blank.gpkg; service-template/attribute-problems/irreplaceable-area-habitat-post-intervention-only.gpkg; service-template/attribute-problems/irreplaceable-area-habitat.gpkg; service-template/attribute-problems/irreplaceable-tree-baseline-only.gpkg; service-template/attribute-problems/irreplaceable-tree-post-intervention-only.gpkg; service-template/attribute-problems/irreplaceable-tree.gpkg; service-template/attribute-problems/irreplaceable-vertical-area-habitat.gpkg; service-template/attribute-problems/tree-irreplaceable-blank.gpkg* | An area habitat, vertical area habitat or individual tree, at baseline or after intervention, is or may be irreplaceable: its Irreplaceable Habitat says Yes, or it is a habitat that can be irreplaceable, such as any tree or a woodland, and its Irreplaceable Habitat says anything other than No, a blank included. The service does not take irreplaceable habitats, such as ancient and veteran trees. A habitat that cannot be irreplaceable may be left blank. The user sees its own message. |

### Links to the baseline

| Rule and example file | What it checks |
| --- | --- |
| `STAGED_PARENT_LINK_MISSING` — *service-template/lineage-problems/lineage-parent-missing.gpkg* | A post-intervention habitat recorded as Retained or Enhanced is not linked to the baseline habitat it continues. The service does not guess the link; it has to be made in the template. The user sees its own message, listing what it names. |
| `STAGED_UNKNOWN_PARENT_REF` — *service-template/lineage-problems/lineage-parent-unknown.gpkg* | A post-intervention habitat is linked to a baseline habitat that is not in the file, in the same layer. The user sees its own message, listing what it names. |
| `STAGED_AMBIGUOUS_PARENT` — *no geopackage fixture* | A post-intervention habitat is linked to a baseline identity that more than one baseline habitat in its layer shares, so which one it continues cannot be told. Copying and pasting a baseline feature can cause this. The user sees its own message, listing what it names. |
| `STAGED_BASELINE_DRIFTED` — *service-template/lineage-problems/lineage-parent-geom-mismatch.gpkg; service-template/lineage-problems/lineage-parent-geom-missing.gpkg* | A baseline habitat's shape no longer matches the shape its linked post-intervention habitats recorded when they were copied from it, allowing only for rounding — the baseline was redrawn after the copy. Also raised where that recorded shape is missing or unreadable, as the link then cannot be checked. The user sees its own message, listing what it names. |
| `STAGED_HEDGEROW_CHILDREN_TOO_LONG` — *no geopackage fixture* | The post-intervention hedgerows linked to one baseline hedgerow, created ones included, are longer in total than the baseline hedgerow itself. The user sees its own message, listing what it names. |
| `STAGED_VERTICAL_CHILDREN_TOO_LARGE` — *no geopackage fixture* | The post-intervention vertical area habitats linked to one baseline vertical area habitat, created ones included, have a larger total Area than the baseline habitat itself. The user sees its own message, listing what it names. |
| `STAGED_WATERCOURSE_RETAINED_AND_CREATED` — *service-template/attribute-problems/degrade-watercourse-retained-and-created.gpkg* | One baseline watercourse has both a Retained or Enhanced part and a Created part after intervention. The service cannot split one watercourse's length between what continues and what is lost, so the baseline watercourse has to be drawn as two. The user sees its own message, listing what it names. |
| `STAGED_NATURAL_WATERCOURSE_LOST` — *service-template/attribute-problems/watercourse-culvert-left-out.gpkg* | A baseline watercourse that is neither a canal nor a ditch has no post-intervention habitat. The statutory metric allows only a canal or a ditch to be permanently lost. The user sees its own message, listing what it names. |
| `STAGED_TREE_DEGRADE_NOT_VALID` — *service-template/attribute-problems/tree-degrade-advance-10.gpkg; service-template/attribute-problems/tree-degrade-better-condition.gpkg; service-template/attribute-problems/tree-degrade-same-condition.gpkg* | An existing tree is recorded as created again over its baseline tree, with no delay, but is in the same or a better condition than its baseline tree, or is not created as far in advance as the template's longest years created in advance. The statutory metric records a tree whose condition gets worse as lost and created again in a lower condition that far in advance; a tree put back after a delay passes. The user sees its own message. |
| `STAGED_HABITAT_DEGRADE_NOT_VALID` — *service-template/attribute-problems/area-created-no-habitat-type.gpkg; service-template/attribute-problems/degrade-area-advance-missing.gpkg; service-template/attribute-problems/degrade-area-not-worse.gpkg; service-template/attribute-problems/degrade-hedgerow-advance-missing.gpkg; service-template/attribute-problems/degrade-hedgerow-not-worse.gpkg; service-template/attribute-problems/degrade-vertical-area-advance-missing.gpkg; service-template/attribute-problems/degrade-vertical-area-not-worse.gpkg* | An area habitat, vertical area habitat or hedgerow is recorded as created again in the same habitat type as the baseline habitat it is linked to, with no delay, but is in the same or a better condition than its baseline habitat, or is not created as far in advance as the template's longest years created in advance. Linked to its baseline habitat, it is on that habitat's land, so the statutory metric reads it as that habitat getting worse; a habitat cleared and put back gives a delay and passes, and a condition the metric does not score is not judged. The user sees its own message, listing what it names. |
| `FEATURE_UUID_INVALID` — *no geopackage fixture* | A baseline feature's hidden identity, which the template sets so that post-intervention features can name it as their parent, is filled in but is not in the form of an identity at all. The user sees its own message, listing what it names. |
| `PARENT_UUID_INVALID` — *no geopackage fixture* | A post-intervention feature's hidden link to its parent baseline feature is filled in but is not in the form of an identity at all. The user sees its own message, listing what it names. |
| `PARENT_GEOM_INVALID` — *no geopackage fixture* | A post-intervention feature's hidden copy of its parent's shape is filled in but cannot be read as a shape of the layer's kind, such as a line copied into an area habitat layer. The user sees its own message. |
| `STAGED_TREE_CHILDREN_TOO_MANY` — *service-template/attribute-problems/tree-kept-twice.gpkg* | The post-intervention trees kept from one baseline tree, Retained or Enhanced, stand for more trees together than the baseline tree did: a tree that is kept cannot multiply. Newly planted trees are not counted, and a blank count is one tree. The user sees its own message. |
| `STAGED_OUTSIDE_PARENT` — *service-template/lineage-problems/lineage-parent-wrong.gpkg* | A post-intervention area habitat does not lie within the baseline habitat it names as its parent, although the parent's shape it recorded matches that habitat: it names the wrong parent. The user sees its own message. |
| `STAGED_TREE_RECORDED_TWICE` — *service-template/attribute-problems/tree-recorded-twice.gpkg* | A baseline tree is both lost and created again as an existing tree, and also kept or created again a second time: the one tree would be scored twice. Newly planted trees are not counted. The user sees its own message. |

### Service faults, not your file

| Rule and example file | What it checks |
| --- | --- |
| `SIZING_FAILED` — *no geopackage fixture* | The database call that measures habitat sizes failed, after the file had already passed every check. Nothing about the upload was wrong. The user sees its own message. |
| `INVALID_FILE_METADATA` — *no geopackage fixture* | Covers two unrelated situations. The file size or upload reference reported for the upload is outside the allowed bounds, which is the reader's to fix. Or the record built internally from an already-valid file failed its own schema, which is not. The user sees its own message. |
| `VALIDATION_FAILED` — *no geopackage fixture* | An unexpected fault anywhere in the validation run. Every real rule violation returns its own code instead, so this always indicates a service problem rather than a file problem. The user sees its own message. |
| `VALIDATION_BUSY` — *no geopackage fixture* | Every part of the service that checks file shapes was busy with other uploads, so this file was never looked at. Nothing about the upload was wrong, and the condition is temporary. The user sees its own message. |
| `VALIDATION_UNAVAILABLE` — *no geopackage fixture* | The part of the service that checks file shapes has stopped working and cannot restart itself, so no file can be checked until it is fixed. Nothing about the upload was wrong, and trying again straight away meets the same fault. The user sees its own message. |
## Edits made on screen

These rules refuse a change made to a habitat on screen, after a file has been accepted. They never refuse an upload, so they are not in the counts below.

| Rule and example file | What it checks |
| --- | --- |
| `HABITAT_REF_IN_USE` — *no geopackage fixture* | The new reference is already used by another baseline habitat in the same layer, with hedgerows and watercourses counting as one layer. The reference is what ties each post-intervention habitat to its baseline habitat, so allowing it would merge two habitats' records. An uploaded file may still repeat a reference. |
| `ENHANCEMENT_NOT_VALID` — *no geopackage fixture* | The change would leave an enhanced habitat that is not a permitted enhancement of the habitat it started as. |
| `TREE_DEGRADE_NOT_VALID` — *no geopackage fixture* | The change would leave an existing tree that is recorded as created again over its baseline tree, with no delay, in the same or a better condition than its baseline tree, or not created as far in advance as the template's longest years created in advance, which the statutory metric asks for when a tree's condition gets worse. |
| `HABITAT_DEGRADE_NOT_VALID` — *no geopackage fixture* | The change would leave an area habitat or hedgerow that is recorded as created again in the same habitat type as its baseline habitat, and linked to it, with no delay, in the same or a better condition than its baseline habitat, or not created as far in advance as the template's longest years created in advance, which the statutory metric asks for when a habitat's condition gets worse. |
| `STORED_VALUE_NOT_ALLOWED` — *no geopackage fixture* | An edit to a habitat saved before the service checked text lengths and lists is refused when the habitat still holds a value that is too long or that no list offers. The edit is not saved with the old value cut or cleared; uploading the file again, with the value corrected, updates the habitat. |
| `FEATURE_NOT_EDITABLE` — *no geopackage fixture* | The change would turn a habitat into something its kind cannot become: a tree into a habitat other than an Urban tree or a Rural tree, or a vertical area habitat into one that is not vertical. The same applies to a change to a habitat that cannot be edited on screen at all, such as an Enhanced tree after intervention. Nothing is saved. |

## Coverage

| Measure | Count |
| --- | --- |
| Rules that can reject an upload | 89 |
| With a message written for them | 59 |
| With a message written for them, as a list | 30 |
| Showing the service's own message, as a list | 0 |
| Showing a placeholder message | 0 |
| Falling back to a generic message | 0 |
| With an example .gpkg in this repository | 53 |
| With a generator flaw that reproduces them | 26 |

**36 of 89 upload rules have no example file.** By group: Links to the baseline 6; Shapes present and of the right kind 6; Service faults, not your file 5; Habitat data 4; Unreadable shape data 4; Geometry registration and declared type 3; Columns 2; File format 2; How the shapes fit together 2; Coordinate reference system 1; File name 1.

385 `.gpkg` files in `example-files/` are not mapped to any rule. Most are valid fixtures or real survey data rather than rule demonstrations, so that is expected rather than a gap.

## Known gaps recorded by this run

- In the legacy template, the green infrastructure containment rule cannot fire. Running the real gate over the fixture built to exercise it shows the file rejected as an unexpected layer instead, because that layer is not in the template — so the containment check is never reached. One layer-type rule also cannot fail, because only layers already of the required type are examined. The BNG Service template draws an IGGI on its Vertical Area Habitats layers instead, where the vertical area habitat containment rule checks it.
- In the legacy template, a wrong geometry column name cannot be refused. The legacy gate does not compare column names with the template, only their syntactic validity, so there is nothing for it to trip, and no example file shows it. The BNG Service template gate does compare them.
- The legacy template's `Water course enhancement through meanders` layer is permitted but never read, so no spatial rule is applied to anything in it.
- The message shown when habitat parcels, taken together, overhang the red line boundary tells the reader to redraw "this parcel". That rule names no parcel: it reports the overhang across all of them.

## Where this comes from

| Repository | Commit | Supplies |
| --- | --- | --- |
| bng-metric-backend | `4b4a0d0` | The rules, and the message each one raises |
| bng-metric-frontend | `d4b7d8f` | What the user is shown for each rule |
| bng-library | `f292646` | The generator flaws that reproduce fixtures |

Rule descriptions are held in `references/rule-descriptions.json` in the skill; the rule list, message status and fixture mapping are extracted from the three repositories on every run.
