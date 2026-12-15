# Example GeoPackages

Curated `.gpkg` fixtures for manual testing and for exercising the upload
journeys by hand. The service takes only the **BNG Service template**, so
that is what they are in, apart from the few legacy files kept to show the
service refusing one:

| Directory           | Covers                                                                                                                                                                                                                                                                                                                                                                  |
| ------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `service-template/` | The corpus, in the BNG Service template, grouped by the scenario family each file covers (`valid/`, `spatial-problems/`, `invalid-schema/`, `attribute-problems/`, `lineage-problems/`, `version-problems/` and the rest). Rebuilt to the same bytes by `npm run generate:service-template`; its own `README.md` lists every file. `service-template/permutations/` is the scenario corpus, one file per scenario plus its baseline-stage file — see `docs/generate-scenarios.md` |
| `legacy-template/`  | Files in the legacy (Natural England) template, which the service must refuse: a baseline, refused at the baseline upload, and a post-intervention file, refused at the baseline + post-intervention upload. The only legacy files kept; `service-template/invalid-schema/legacy-template.gpkg` is a copy of the baseline                                                       |

These files are **the harness's own copies**. `journey-tests`, `backend` and
`prototype` each keep separate copies of their fixtures; those are not kept in
sync with this directory, and some already differ byte-for-byte despite sharing
a filename.

**The folder a file is in says what the service should do with it.** CI
uploads every file here through the backend's own upload code and fails if a
file in `valid/` (or `incomplete/`) is refused, or a file in a folder of
problems, or in `legacy-template/`, is accepted (`npm run test:uploads`), with
no exceptions: a flaw the service does not refuse yet has no file until it
does. `service-template/bng-500/` and `service-template/permutations/` are
left out. See `docs/example-file-uploads.md`. A file added to a folder is
tested from then on, so file it where its result belongs.

To make another legacy file to show the refusal, `npm run generate:gpkg --
--format legacy` writes one with bng-library's legacy generator (see
`docs/generate-test-data.md`).
