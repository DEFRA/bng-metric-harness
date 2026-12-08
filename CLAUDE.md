# bng-metric-harness

This repo is a **meta-repo / harness** that orchestrates two sibling repos checked out beside it:

```
<workspace>/
├── bng-metric-harness/             ← you are here
│   ├── frontend       →  ../bng-metric-frontend         (symlink)
│   ├── backend        →  ../bng-metric-backend          (symlink)
│   ├── journey-tests  →  ../bng-metric-journey-tests    (symlink)
│   ├── library        →  ../bng-library                 (symlink)
│   ├── perf-tests     →  ../bng-perf-tests              (symlink)
│   ├── prototype      →  ../bng-metric-digital-prototype (symlink)
│   └── template       →  ../bng-metric-template         (symlink)
├── bng-metric-frontend/            ← Hapi + Nunjucks + GOV.UK, port 3000
├── bng-metric-backend/             ← Hapi API, port 3001
├── bng-metric-journey-tests/       ← Playwright suite, triggered from Tilt
├── bng-library/                    ← shared BNG library (engine, gen-gpkg, etc.)
├── bng-perf-tests/                 ← JMeter performance-test suite, run from the CDP Portal
├── bng-metric-digital-prototype/   ← GOV.UK Prototype Kit prototype of the service
└── bng-metric-template/            ← QGIS habitat-mapping template and converter plugin
```

The harness owns no application code. Its only job is to give a developer a single place to run `npm install`, `npm run dev`, `npm run test`, `npm run status`, etc. across the pair.

## Sibling access from inside the harness

Symlinks live in the harness root so the siblings are reachable from a Claude Code session started here:

- `./frontend` → `../bng-metric-frontend`
- `./backend` → `../bng-metric-backend`
- `./journey-tests` → `../bng-metric-journey-tests`
- `./library` → `../bng-library`
- `./perf-tests` → `../bng-perf-tests`
- `./prototype` → `../bng-metric-digital-prototype`
- `./template` → `../bng-metric-template`

Read and edit sibling files through those symlinks — e.g. `frontend/src/server/index.js`, `backend/src/api/routes.js`, `journey-tests/test/...`. The `.claude/settings.json` also lists each sibling under `permissions.additionalDirectories`, so tool permissions resolve correctly against the real paths (symlinks alone wouldn't be enough because the trust boundary checks canonical paths).

The orchestration scripts (`scripts/*.mjs`) resolve sibling paths by name (`bng-metric-frontend`, `bng-metric-backend`), not through the symlinks — so the symlinks are purely for interactive access, not for the build/dev pipeline.

## Running the apps

This project pins Node to **24** (see `.nvmrc` and `package.json` `engines`). Run `nvm use` (or your equivalent) before invoking any script — using a different Node version will break the better-sqlite3 native binary.

Everything here is pure npm + Node — no submodules, no workspaces, no shared lockfiles.

| Command                             | What it does                                                                                         |
| ----------------------------------- | ---------------------------------------------------------------------------------------------------- |
| `npm run bootstrap`                 | Clones any missing sibling repo from its GitHub remote, bng-metric-template included                 |
| `npm run install:all`               | `npm install` in harness + both siblings                                                             |
| `npm run install:fe` / `install:be` | `npm install` in one sibling                                                                         |
| `npm run dev`                       | Starts both apps in parallel via `concurrently` (`[fe]` cyan, `[be]` magenta) — any crash kills both |
| `npm run dev:fe` / `dev:be`         | Starts a single app                                                                                  |
| `npm run dev:b2c` / `dev:fe:b2c`    | Same, but against **real Defra ID (B2C)** instead of the stub — see below                            |
| `npm run dev -- --service-template` | Same, with the service-template flag on in both apps (`SERVICE_TEMPLATE_ENABLED=true`); also `dev:service-template` |
| `npm run status`                    | `git status --short` in all three repos, with headers                                                |
| `npm run pull`                      | `git pull --ff-only` in all three; warns (never errors) on ff failure                                |
| `npm run branch`                    | Current branch of each repo, side-by-side                                                            |
| `npm run perf`                      | Full perf suite against the local stack (~18 min + staging). Drives **bng-perf-tests' own container**, so it is the same image, entrypoint and plan CDP runs. Needs frontend, backend, stub and cdp-uploader `:7337` up. Uploads the legacy template, so the stack must be on `npm run dev`; `PERF_TEMPLATE=service` runs the same suite with the BNG Service template, against `npm run dev:service-template` |
| `npm run check:lineage`             | Single-file lineage check for BNG Service GeoPackages (`-- <file>` or `-- --dir DIR`): each post-intervention feature names its parent; a file named for a lineage flaw must report exactly it. Legacy pairs: `node scripts/check-gpkg-pair.mjs` (`--dir example-files` checks every pair in the legacy corpus) |
| `npm run check:error-codes`        | Fails if a backend error code has no entry in the frontend's error text (`src/server/common/error-text/error-text.yaml`, or `src/server/error-file/dropout-copy.yaml` in an older frontend) in the section for where a customer meets it, or the file keeps one for a code the backend no longer defines. The backend says where each code is met (`ERROR_CODE_SURFACES`: `upload` needs an entry under `upload.errors`, `edit` one under `edit`); for an older backend, the validation explainer's `Edits made on screen` group marks the codes that need no drop-out page entry. See `docs/error-text.md`. In GitHub Actions, it writes what it found, and what to do, to the run's job summary. Neither sibling's CI can see the other, so `.github/workflows/error-codes-check.yml` runs it nightly against both `main` branches. It was `check:dropout-copy`, which still runs it |
| `npm run generate:gpkg`             | Generate a GeoPackage for a test or a demo (`-- --help`), in the BNG Service template by default (`--format legacy` for the legacy one); `--worse KIND=N` for more habitats that get worse of a kind (e.g. `hedge=4`), and `--package-template` to write it as a copy of the QGIS template folder, zipped, ready to open (a bare file shows the template's layers as unavailable). Checks each BNG Service file's lineage and values as it writes it. The `generate-geopackage` skill drives it. See `docs/generate-test-data.md` |
| `npm run generate:service-template` | Rebuild the curated BNG Service template corpus in `example-files/service-template/` from `scripts/service-template/recipes.mjs`, to the same bytes, and its README (`-- --only <family or file>`). A test compares the committed corpus with a rebuild byte for byte. `bng-500/` there is converted by bng-metric-template's `old_to_new.py` and needs python3 (skipped without them; `BNG_TEMPLATE_DIR` names another checkout); CI rebuilds it at the commit `scripts/service-template/convert.mjs` pins and requires a byte-for-byte match, while local tests skip it. `permutations/` there is `generate:scenarios -- --format bng-service`'s |
| `npm run compare:metric`            | Compare the service's figures with the metric's for every corpus scenario through the backend sibling's upload pipeline, in process (needs `install:be`; `BNG_BACKEND_DIR` names another checkout); writes `metric-comparison/report.html` and `report.xlsx`; reports first any difference with no known explanation (`scripts/metric-comparison/unexplained.mjs`), and exits 1 on one with `-- --fail-on-unexplained`. `-- --service-template` compares the BNG Service template's corpus instead (vertical area habitats included), with the backend's service-template flag on, into `metric-comparison/service-template/`. See `docs/compare-metric.md` |
| `npm run test:uploads`              | Upload every example GeoPackage (both templates; `bng-500/` and `permutations/` aside) through the backend sibling's upload code, in process (needs `install:be`; `BNG_BACKEND_DIR` names another checkout), and fail if a `valid/` file is refused or a file in a folder of problems accepted. The folder says what a file should do, with no exceptions (`scripts/example-uploads/expectations.mjs`); a flaw the service does not refuse yet has no file until it does. Runs in `example-file-uploads.yml`, on harness pull requests and, called by the backend, on its. See `docs/example-file-uploads.md` |
| `npm run uploads:burst`             | Fire N concurrent baseline uploads at a deployed service in tiled browser windows, to watch a burst happen. Delegates to bng-perf-tests' `scripts/concurrent-uploads.mjs`, so it uploads the same size-labelled fixtures JMeter does; `-- --template` uploads the BNG Service template through the post-intervention page instead (flag-on service). Capped at 12 windows; `-- --help` for options |
| `npm run queue-deps`                | Enqueue vetted Dependabot PRs into the repos' merge queues as the current user (the auto-approve workflows only approve; a workflow token cannot enqueue); `-- --dry-run` to preview, `-- backend` to target one repo |
| `npm run fe -- <script>`            | Runs an arbitrary npm script in frontend (e.g. `npm run fe -- test`)                                 |
| `npm run be -- <script>`            | Same for backend                                                                                     |
| `npm run lint`                      | Runs lint in both repos (sequential)                                                                 |
| `npm run test`                      | Runs tests in both repos (sequential)                                                                |
| `npm run test:fe` / `test:be`       | Individual test run                                                                                  |

### Real Defra ID (B2C) login — `npm run dev:b2c`

Plain `npm run dev` always uses the **stub**: the frontend's own `dev` script pins
`OIDC_USE_STUB=true` via `cross-env`, which beats anything a `.env` could set. Use
`npm run dev:b2c` (→ the frontend's `dev:b2c`, `OIDC_USE_STUB=false`) for real B2C.

The B2C credentials live in a **gitignored `.env` in the harness root** — the harness
reads it and injects it into both children (`scripts/dev.mjs`, `--b2c` only; plain
`npm run dev` is untouched). It falls back to `bng-metric-backend/.env` if the harness
root has none, and logs which file it used plus the key names (never the values).

This indirection exists because the two siblings load env differently:

- **backend** — has `dotenv`; `src/config.js` calls `configDotenv()` when
  `NODE_ENV=development`, so `bng-metric-backend/.env` is picked up on its own.
- **frontend** — has **no** `dotenv` and never passes `node --env-file`, so it cannot
  read a `.env` at all. It only ever sees real process env vars. Injection is what
  fills that gap (and is what a JetBrains run configuration does natively).

The frontend is the side that actually performs the login, so it is the side that needs
`OIDC_CLIENT_ID` / `OIDC_CLIENT_SECRET` / `OIDC_REDIRECT_URI` / `OIDC_DISCOVERY_URL`
(`src/config/config.js`). The backend only *verifies* the resulting token
(`OIDC_DISCOVERY_URL` / `OIDC_AUDIENCE` / `OIDC_ISSUER`).

### Supporting services (Docker Compose)

Only the **backend** repo carries a `compose.yml` — it bundles the infrastructure both apps rely on (PostgreSQL, Redis, LocalStack, CDP Defra ID stub). The frontend runs purely in Node against those services; it does not have its own compose file. The harness does **not** duplicate the backend's compose:

```sh
(cd ../bng-metric-backend && docker compose up -d)
```

Then `npm run dev` in this harness starts the two Node apps against those services.

## Structure

- `scripts/*.mjs` — ESM Node scripts, dependency-light (`node:child_process`, `node:fs`, `node:path`). One per command, plus `_lib.mjs` with shared helpers.
- `.claude/` — shared Claude Code config for the harness:
  - `settings.json` — tool allowlist
  - `commands/` — workspace-wide slash commands (`/dev`, `/status`, `/sync`, `/check`)

## Code style / conventions

- All scripts are ESM `.mjs`.
- Resolve sibling paths with `path.resolve(import.meta.dirname, '..', '..', repoName)` — never `process.cwd()`.
- Spawn child processes with `{ stdio: 'inherit', cwd: targetDir }` so output streams naturally.
- Windows compat: use `process.platform === 'win32' ? 'npm.cmd' : 'npm'`, and prefer the `concurrently` JS API over `node_modules/.bin/*` shims.
- Propagate exit codes. Use `process.exit(1)` for expected-failure paths, not thrown errors.
- If a sibling repo is missing, print a message pointing the user at `npm run bootstrap` and exit 1.
- Log what the script is doing as it does it.
- **Always attempt to respect default SonarCloud conventions where possible** — write to them in the first draft rather than waiting for the scan to flag them. Code is scanned by SonarCloud (project key in `sonar-project.properties`); after pushing, run `/check-sonar-pr` to see PR-scoped issues. Rules most likely to be flagged: brace every single-line `if`/`for` body (S121), extract magic numbers to named constants (S109), keep nesting ≤ 3 levels (S134), keep cognitive complexity per function low (S3776), prefer `replaceAll` and template literals over `replace`/concat, and remove dead/commented-out code (S125).

## `reference/metric-user-guide/`: the Statutory Metric guidance

**Defra's Statutory Biodiversity Metric User Guide (June 2026), in Markdown,
one file per chapter.** Read its `README.md` index first and open only the
chapter needed, or use the `/metric-guidance` skill
(`.claude/skills/metric-guidance/`), which answers questions from it and can
check the QGIS template (the `bng-metric-template` repo, via the `template`
symlink)
or the service against it. The service assumes every LPA has published its
LNRS (strategic significance Low or High only). Crown copyright, Open
Government Licence v3.0.

## Exploratory questions: the `bng-explore` skill

**Load the `bng-explore` skill (`.claude/skills/bng-explore/`) before answering
an exploratory question** about the service, a BMD ticket, the QGIS template or
the metric: how something behaves, why it happens, what else an edit or a change
affects, or which approach to take. It keeps the answer short, gives the side
effects, and sets out the options, including the ones a ticket does not mention.
It does not apply to a request to write code, a story or a paper.

## Not in scope for this repo

- ❌ Docker/compose files (siblings own theirs)
- ❌ Shared source code, types, or application logic
- ❌ CI/CD for the sibling apps (each sibling owns its own pipeline). The harness's workflows are its own PR checks, `pages.yml` for the docs site, `error-codes-check.yml` (nightly, `npm run check:error-codes`), and `metric-comparison.yml`, which the backend calls (`workflow_call`) on its pull requests, merge groups and pushes to `main`, and bng-library on its pull requests and merge groups — see `docs/compare-metric.md`; and `example-file-uploads.yml` (`npm run test:uploads`), which the backend calls in the same way on its pull requests, merge groups and pushes to `main` — see `docs/example-file-uploads.md`. Both check out the backend under test with `.github/actions/check-out-backend`
- ❌ git hooks / husky that reach into siblings
- ❌ npm workspaces, submodules, subtrees
- ❌ `CLAUDE.md` files in the sibling repos — they are responsible for their own
