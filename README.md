# bng-metric-harness

A meta-repo that orchestrates the two BNG Metric services so a developer can run them both with one command.

```
<workspace>/
├── bng-metric-harness/             ← this repo
├── bng-metric-frontend/            ← Hapi + Nunjucks + GOV.UK, port 3000
├── bng-metric-backend/             ← Hapi API, port 3001
│
│   optional support repos:
├── bng-library/                    ← shared BNG library
├── bng-metric-journey-tests/       ← Playwright suite
├── bng-perf-tests/                 ← JMeter performance tests
├── bng-metric-template/            ← QGIS habitat-mapping template
└── bng-metric-digital-prototype/   ← GOV.UK Prototype Kit prototype
```

`npm run bootstrap` clones all of them, but only frontend and backend are required: a support repo that can't be cloned is reported, not treated as a failure. Only the commands that use one (journey tests, `npm run perf`, `npm run uploads:burst`) need it.

This repo contains no application code — just scripts and Claude Code config. No git submodules, no npm workspaces, no shared lockfiles. The sibling repos remain fully independent.

## Requirements

- **Node.js ≥ 24** (matches both siblings' engines)
- **npm** (lockfiles in both siblings are npm)
- **git** (with SSH access to `github.com:DEFRA/*`)
- **Docker** (optional, but needed for supporting services — see below)

## Get started

```sh
# 1. Clone the harness
git clone git@github.com:DEFRA/bng-metric-harness.git
cd bng-metric-harness

# 2. Install harness deps
npm install

# 3. Clone the sibling repos beside this one
npm run bootstrap

# 4. Install deps in the harness, frontend and backend
npm run install:all

# 5. Start supporting services (postgres, redis, localstack, defra-id-stub)
(cd ../bng-metric-backend && docker compose up -d)

# 6. Run both apps together
npm run dev
```

Frontend on <http://localhost:3000>, backend on <http://localhost:3001>.

If you have [Tilt](https://tilt.dev/) installed, you can replace steps 5–6 with `tilt up` — see the [Tilt](#tilt) section below.

## Running the apps

| Command              | What it does                                                                                                  |
| -------------------- | ------------------------------------------------------------------------------------------------------------- |
| `npm run dev`        | Both apps in parallel with prefixed output (`[fe]` cyan, `[be]` magenta). Any crash kills both.               |
| `npm run dev:fe`     | Frontend only                                                                                                 |
| `npm run dev:be`     | Backend only                                                                                                  |
| `npm run dev:b2c`    | Both apps, but the frontend runs against **real** Defra ID (B2C) instead of the stub (`OIDC_USE_STUB=false`). |
| `npm run dev:fe:b2c` | Frontend only, against real Defra ID (B2C).                                                                   |
| `npm run dev:service-template` | Both apps with the service-template flag on (`SERVICE_TEMPLATE_ENABLED=true`). `--service-template` works with any `dev` command, e.g. `npm run dev:b2c -- --service-template`. |

### The service-template flag

While the service accepts both the legacy and the new BNG Service template, it is
tested with its service-template flag both on and off. `npm run dev -- --service-template`
(or `npm run dev:service-template`) sets `SERVICE_TEMPLATE_ENABLED=true` in both apps'
environment, the way `--b2c` passes the B2C settings. Without it, a
`SERVICE_TEMPLATE_ENABLED` your shell (or, with `--b2c`, the B2C `.env`) sets reaches
both apps as it is, and the banner says where it came from; with neither, both apps run
with their default (off). Neither app's own `dev` script sets it, so the value reaches
both.

### Stub vs. real Defra ID (B2C) login

`npm run dev` runs the frontend against the local **cdp-defra-id-stub** — its `dev`
script pins `OIDC_USE_STUB=true` (via `cross-env`, which overrides any value you
export), so setting `OIDC_USE_STUB=false` yourself has no effect on `npm run dev`.

Use the `:b2c` variants to test against **real** Defra ID locally. They run the
frontend with `OIDC_USE_STUB=false`, which makes it append the client id to the
OIDC scopes (so B2C returns an access token) **and** validate the id_token nonce.

The `:b2c` flag only affects the **frontend** — the backend has no stub switch. It
verifies the forwarded id_token from whatever its environment points at, so to
check real B2C tokens end to end, export the backend's OIDC vars before running
(otherwise it defaults to the stub's discovery URL and rejects B2C tokens):

```sh
export OIDC_DISCOVERY_URL=https://<tenant>.b2clogin.com/.../v2.0/.well-known/openid-configuration
export OIDC_AUDIENCE=<your B2C client id>   # enables audience checking
export OIDC_ISSUER=<expected issuer>        # optional issuer pin
npm run dev:b2c
```

The frontend's own OIDC vars (`OIDC_DISCOVERY_URL`, `OIDC_CLIENT_ID`,
`OIDC_CLIENT_SECRET`, `OIDC_REDIRECT_URI`) are likewise read from the environment;
see the frontend's `.env.example`.

## Dependency management

| Command               | What it does                                     |
| --------------------- | ------------------------------------------------ |
| `npm run bootstrap`   | Clone any missing sibling repo from GitHub (SSH), including bng-metric-template |
| `npm run install:all` | `npm install` in harness + both siblings         |
| `npm run install:fe`  | `npm install` in frontend only                   |
| `npm run install:be`  | `npm install` in backend only                    |
| `npm run lib:link`    | Point this repo at your local `../bng-library`   |
| `npm run lib:status`  | Whether `bng-library` is linked or on its pin    |
| `npm run lib:unlink`  | Go back to the pinned commit                     |

### Working on `bng-library`

`bng-library` is a **separate repo consumed as a git dependency**, not a sibling
the dev scripts drive. Three repos depend on it — this harness, the backend and
the digital prototype — and each pins it independently:

```json
"bng-library": "github:DEFRA/bng-library#<commit-sha>"
```

Pins are **commit SHAs, not tags** — there are no releases to point at. The
three are not kept in step automatically, so they routinely sit on different
commits. `npm run branch` won't show this; check the pin in each `package.json`.

To see a library change in a consumer without pushing anything, link it. The
same three commands exist in this harness, `bng-metric-backend` and
`bng-metric-digital-prototype`:

```sh
npm run lib:status   # bng-library: installed from pin (not linked)
npm run lib:link     # bng-library: LINKED -> /path/to/bng-library
npm run lib:unlink   # back to the pinned commit
```

A link follows whatever branch `../bng-library` is checked out on, so you can
switch branches there and the consumer picks it up with no reinstall. Two things
to know:

- **Link one repo at a time** unless you mean otherwise. Linking the harness
  does not link the backend — each has to be linked and unlinked separately, and
  it is easy to leave one linked and wonder why CI disagrees with you.
- **Always `lib:unlink` before you commit.** The link lives in `node_modules`
  and never reaches git, so a green local run against a linked library proves
  nothing about the pin your PR actually ships.

### Releasing a `bng-library` change

Library changes reach the apps only when a consumer's pin moves. Dependabot does
not track SHA-pinned git dependencies, so **every bump is manual**:

1. Merge the change in `bng-library` and take the **merge commit SHA**.
2. In each consumer that needs it, set the pin to that SHA and install.
3. Run that repo's tests against the new pin, then raise a PR for the bump.

A consumer PR must never be merged while its pin points at a **branch head**
rather than a merged commit — the branch can be force-pushed or deleted, and the
pin then resolves to nothing. Re-pin to the merge commit first.

In `bng-metric-backend` and `bng-metric-digital-prototype`, a plain
`npm install` fails while re-pinning:

```
npm error --min-release-age cannot be provided when using --before
npm error git dep preparation failed
```

Their `.npmrc` sets `min-release-age` (supply-chain cooldown), which collides
with the prepare step npm always runs for a git dependency — npm/cli#9005. The
Dockerfile and the CI workflows strip the setting for the duration of the
install; in the backend, `npm run lib:unlink` handles it for you. Doing it by
hand means removing the `min-release-age=` line from `.npmrc`, installing, and
putting it back. This harness is unaffected — it does not set the cooldown.

## Git operations across repos

| Command          | What it does                                                           |
| ---------------- | ---------------------------------------------------------------------- |
| `npm run status` | `git status --short` in harness + both siblings, with per-repo headers |
| `npm run pull`   | `git pull --ff-only` in all three — warns (never errors) on ff failure |
| `npm run branch` | Current branch of each repo, side-by-side                              |

## Dependabot merge-queue sweep

The per-repo Dependabot auto-approve workflows approve patch/minor PRs but
deliberately do not arm auto-merge: GitHub ignores merge-queue auto-merge
armed by a workflow's `GITHUB_TOKEN` (recursive-trigger protection), and the
stale arming only cost an extra click to disarm before merging by hand. An
approved, green PR can be enqueued from the GitHub UI with one "Merge when
ready" click, or a developer runs the sweep once a day — it enqueues as
*you*, which is what makes it work:

```sh
npm run queue-deps                  # sweep all six BNG repos (incl. this one)
npm run queue-deps -- backend       # one repo (name substring)
npm run queue-deps -- --dry-run     # preview without enqueueing
```

It only enqueues Dependabot PRs the repo's own workflow already vetted —
approved by `github-actions` (patch/minor policy passed) and all checks green.
Majors and anything red are skipped with the reason printed. Safe to re-run:
already-queued PRs are skipped.

## Proxy commands

Run an arbitrary npm script in one of the siblings without `cd`-ing:

```sh
npm run fe -- test          # runs `npm run test` in bng-metric-frontend
npm run fe -- lint
npm run be -- test:watch
npm run be -- db:migrate
```

## Quality

| Command           | What it does                                 |
| ----------------- | -------------------------------------------- |
| `npm run lint`    | Lint both repos (sequential, summary at end) |
| `npm run test`    | Test both repos (sequential, summary at end) |
| `npm run test:fe` | Test frontend only                           |
| `npm run test:be` | Test backend only                            |

## Test Data Generation
This repo contains scripts to generate example GeoPackage files for testing:

- `npm run generate:gpkg` — one synthetic or workbook-driven fixture in the BNG Service template format, checked as it is written (`--format legacy` for the legacy format, or a legacy `--pair`), and `--package-template` adds a copy of the QGIS template folder holding it, zipped, ready to open.
- `npm run generate:service-template` — rebuilds the curated BNG Service template corpus in `example-files/service-template/` (valid, problem and version fixtures, each with a fixed name and recipe) to the same bytes, and its README.
- `npm run generate:scenarios` — a library of fixtures covering many BNG scenarios (intervention types, conditions, strategic significance, met/unmet 10% net gain, trading rules, advance/delay, data completeness, invalid interventions), organised by purpose. Each comes with the Defra metric workbook describing it, recalculated with LibreOffice so `manifest.json` holds the metric's own results to compare the service against. `--no-workbooks` gives the GeoPackages alone; `npm run generate:scenarios:docker` runs it all in a container, so LibreOffice needn't be installed.

See [docs/generate-test-data.md](docs/generate-test-data.md) and [docs/generate-scenarios.md](docs/generate-scenarios.md) for details.

## Comparison with the metric

`npm run compare:metric` imports every scenario in the corpus through the backend's upload pipeline and compares the service's figures (unit calculations per feature, totals, net gain, trading rules figures and statuses) with the metric's own, to within a tolerance too small to change any project's outcome. It writes an HTML report of every discrepancy, how far it is from the metric's value, and what the service does not implement yet. It runs the backend checked out beside the harness, in process (run `npm run install:be` first). This repo's pull-request check and weekly schedule produce the report as a CI artifact, leading with any difference nothing known explains; `-- --fail-on-unexplained` exits 1 on one (CI will pass it once the BMD-1042 branches have merged). See [docs/compare-metric.md](docs/compare-metric.md).

## Uploading every example file

`npm run test:uploads` uploads every example GeoPackage in `example-files/` (both templates; `bng-500/` and the scenario corpus aside) through the backend's own upload code, and fails if a file in `valid/` is refused or a file in a folder of problems is accepted. Each failure names the file, whether it should have been accepted or refused, and what happened, with the error codes. It runs the backend checked out beside the harness (run `npm run install:be` first), and runs in CI, as the `Example file uploads` workflow, on this repo's pull requests and the backend's. See [docs/example-file-uploads.md](docs/example-file-uploads.md).

## Tilt

[Tilt](https://tilt.dev/) is a local development orchestrator. Instead of manually running `docker compose up` and `npm run dev` separately, Tilt starts the full stack — Docker services **and** both Node apps — in one command, with dependency ordering (apps wait for their backing services to be healthy) and a web dashboard for logs and restarts.

```sh
tilt up        # starts everything, opens dashboard at http://localhost:10350
tilt down      # tears it all down
```

In VS Code, you can also use the **Run and Debug** panel (green play button) to launch "Tilt Up", which streams all logs into the integrated terminal.

The `Tiltfile` in this repo references the backend's `compose.yml` for infrastructure and runs `npm run dev` in each sibling. It can be customised to change how services are started or to add additional commands as needed.

If you prefer not to install Tilt, the manual approach below works identically.

### Journey tests (Tilt button)

The **`journey-tests`** resource is a manual one-shot button in the Tilt dashboard — it doesn't run on `tilt up`; click it to run the full Playwright suite against the running apps.

### Perf tests (CLI)

Perf tests are run from the command line — no Tilt button, no special mode. With the stack up (`tilt up`), just:

```sh
npm run perf
```

This drives **bng-perf-tests' own container** — the same image, `entrypoint.sh` and plan a CDP task runs — rather than a second copy of the pipeline maintained here. Minting the stub token, seeding the owner's projects, staging the uploads, running JMeter and summarising the result all live in that container, so a local run is literally what CDP runs. The harness only builds the image, tells it where the local stack is, and reports the outcome.

The suite is a **single** plan, `bng-perf-tests/scenarios/bng-perf.jmx` (with a generated twin for the BNG Service template, below), holding every thread group: the public home page, the authenticated project-list endpoints ([BMD-933](https://eaflood.atlassian.net/browse/BMD-933)), and the upload size and concurrency ramps with a background probe running alongside them ([BMD-982](https://eaflood.atlassian.net/browse/BMD-982)). One run, one report — the HTML dashboard lands in `bng-perf-tests/reports/`, and a plain-English summary is printed to the terminal.

Budget **~5 minutes** for the run plus up to a minute of staging: the upload phases generate real GeoPackages and push them through the CDP Uploader before JMeter starts, so what they measure is the service's `validate` call and not the uploader's scan.

Everything it needs — the frontend on `3000`, the backend on `3001`, the Defra ID stub on `3200` and **cdp-uploader on `7337`** — is already part of a plain `tilt up`, so there's nothing special to remember.

Assertion failures **do not** fail the run. The project-list group encodes unshipped BMD-933 acceptance criteria and is red by design until the fix lands, and a red duration assertion beyond N concurrent users *is* the result rather than a failure. Set `PERF_FAIL_ON_ASSERT=1` to gate on them (e.g. in CI).

| Knob                                                                                 | Default                       | Purpose                                                                                  |
| ------------------------------------------------------------------------------------ | ----------------------------- | ---------------------------------------------------------------------------------------- |
| `PERF_THREADS` / `PERF_LOOPS` / `PERF_RAMP`                                            | `5` / `3` / `2`               | Load profile for the home-page and project-list groups; lighter than the CDP defaults.     |
| `PERF_SKIP_BUILD`                                                                      | unset                         | Reuse the existing image instead of rebuilding it.                                         |
| `PERF_IMAGE`                                                                           | `bng-perf-tests:local`        | Image tag to build and run.                                                                |
| `PERF_HOST`                                                                            | `localhost`                   | Where the stack is; `localhost` is translated to `host.docker.internal` for the container. |
| `PERF_FRONTEND_PORT` / `PERF_BACKEND_PORT` / `PERF_STUB_PORT` / `PERF_UPLOADER_PORT`   | `3000` / `3001` / `3200` / `7337` | Ports on that host.                                                                    |
| `PERF_SCENARIO`                                                                        | unset                         | Escape hatch for a different `scenarios/<name>.jmx`.                                       |
| `PERF_TEMPLATE`                                                                        | unset (`legacy`)              | `legacy` or `service` only; any other value stops the run before the image build. `service` runs the suite with the BNG Service template — see below. |

#### The BNG Service template — `PERF_TEMPLATE=service`

The backend accepts one upload template or the other, never both, so the run has to match how the stack was started:

```sh
npm run dev                                    # legacy template (the default)
npm run perf

npm run dev:service-template                   # SERVICE_TEMPLATE_ENABLED=true
PERF_TEMPLATE=service npm run perf
```

`PERF_TEMPLATE=service` becomes the container's `UPLOAD_TEMPLATE=service`: it runs `scenarios/bng-perf-template.jmx`, the same suite generated for the template, uploading one `fixtures/template-<size>.gpkg` per size that holds both stages. Its summary lines up row for row with a legacy run's. A mismatch with the stack's flag stops the run at staging, naming the flag the stack needs, rather than measuring rejections. Details in [bng-perf-tests' README](https://github.com/DEFRA/bng-perf-tests#the-bng-service-template--upload_templateservice).

The per-phase tunables — file sizes, phase durations, concurrency steps, latency budgets — belong to the container rather than to the harness, and are documented in [bng-perf-tests' README](https://github.com/DEFRA/bng-perf-tests#readme). To change one, run that container directly (`docker compose up --build` in `bng-perf-tests`).

## Supporting services (Docker Compose)

The apps themselves run in Node, but the backend talks to a handful of infrastructure services. Only the **backend** repo ships a `compose.yml` — the harness does not duplicate it, and the frontend does not need its own stack.

Backend (`../bng-metric-backend/compose.yml`):

- PostgreSQL (postgis) on `5432`
- Redis on `6379`
- LocalStack on `4566`
- CDP Defra ID stub on `3200`

Start the stack from the backend repo:

```sh
(cd ../bng-metric-backend && docker compose up -d)

# Later
(cd ../bng-metric-backend && docker compose down)
```

Once services are up, `npm run dev` in the harness starts the two Node apps against them.

## Claude Code

The harness ships shared slash commands under `.claude/commands/`:

- `/dev` — `npm run dev`
- `/status` — git status + current branch across all repos
- `/sync` — `git pull --ff-only` + `npm install` across all repos
- `/check` — `npm run lint` + `npm run test` across both siblings

`.claude/settings.json` defines a narrow tool allowlist for a Node.js / DEFRA project — explicit rather than permissive. Destructive git operations are denied by default.

The `/metric-guidance` skill answers questions from Defra's Statutory Biodiversity Metric User Guide (June 2026), held in Markdown, one file per chapter, under `reference/metric-user-guide/`. It reads the guide's `README.md` index first and opens only the chapters it needs, and can check the QGIS template or the service against the guidance.

The sibling repos own their own `.claude/` configuration; the harness does not reach into them.

### `@`-mention file picker and the sibling symlinks

The `frontend` and `backend` symlinks at the harness root let you `Read`/`Edit` sibling files from a session started here, and `permissions.additionalDirectories` in `.claude/settings.json` authorises tool access to the real paths. **However, the `@`-mention picker does not follow symlinks** — it indexes only the real file tree under the launch directory, and `additionalDirectories` grants access but does not extend discovery.

To make sibling files appear in the `@` picker, launch Claude Code with `--add-dir`:

```sh
claude --add-dir ../bng-metric-frontend --add-dir ../bng-metric-backend
```

The symlinks remain useful for typing paths and for tool calls; `--add-dir` is what makes the picker see across repos. See the [Claude Code permissions docs](https://code.claude.com/docs/en/permissions#additional-directories-grant-file-access-not-configuration) for details.

## Security: Secret scanning

All three repos (harness + both siblings) scan for secrets at three independent layers. A real credential has to slip past all three to reach `main`:

| Layer        | When           | What runs                                                  |
| ------------ | -------------- | ---------------------------------------------------------- |
| pre-commit   | `git commit`   | `gitleaks protect --staged` on the staged diff (< 200ms)   |
| pre-push     | `git push`     | `gitleaks detect` on `@{u}..HEAD` (catches `--no-verify`)  |
| CI (PR-gate) | every PR       | `trufflehog --only-verified`                               |

> `gitleaks` only runs locally (pre-commit and pre-push). It is intentionally **not** part of the CI workflow — `gitleaks-action` is published under a license that prohibits use by for-profit organisations without a commercial subscription, so CI relies on `trufflehog --only-verified` as the gate-of-record. The local hooks remain the first line of defence; `trufflehog` is the backstop on every PR.

### Setup

`npm install && npm run postinstall` installs everything:

1. `husky` is configured via `postinstall`.
2. `scripts/install-gitleaks.mjs` downloads a pinned gitleaks binary into `node_modules/.gitleaks/bin/`, verifies its SHA-256, and reuses any system `gitleaks` already on `PATH`.

`.npmrc` sets `ignore-scripts=true` (see below), so `postinstall` no longer fires automatically and has to be run once by hand after installing. No manual `brew install` needed. Repeat in each sibling — `npm run install:all` covers all three, but each sibling's own `postinstall` still needs a manual `npm run postinstall` afterwards (or `npm run fe -- postinstall` / `npm run be -- postinstall` from the harness).

#### Why `ignore-scripts`

`ignore-scripts=true` in `.npmrc` blocks npm from auto-running preinstall/install/postinstall/prepare scripts for this package and every dependency — the mechanism behind npm supply-chain worms (e.g. Shai-Hulud) that execute arbitrary code the moment a compromised package is installed. It applies uniformly to local installs, CI, and Docker builds, since all three read this committed `.npmrc`.

Scripts run explicitly via `npm run <name>` (like `postinstall` above) are unaffected — only npm's automatic triggering during install is disabled. If a dependency genuinely needs its own install script to function (e.g. to build a native addon), run it for just that package with `npm rebuild <package>`, or override for a single command with `npm install --ignore-scripts=false`. Note the override and its justification in the PR, and record any standing exception in Confluence.

If the download fails (firewall/offline), the hook falls back to a system `gitleaks` on `PATH`. Manual install:

```sh
brew install gitleaks            # macOS
sudo apt install gitleaks        # Debian/Ubuntu
choco install gitleaks           # Windows
```

### Bypass (emergency only)

```sh
SKIP_GITLEAKS_INSTALL=1 npm install   # skip binary download
git commit --no-verify                # skip local pre-commit
git push --no-verify                  # skip local pre-push
```

CI still runs the same scans on the PR and **will block the merge**. Don't rely on `--no-verify` to land a real secret.

### Allowlisting a false positive

Edit `.gitleaks.toml` in the repo that flagged — add a `regexes` or `paths` entry — and open a PR. Reviewers must approve the widening. See per-repo `.gitleaks.toml` for current entries.

### If a secret reaches `main`

1. **Rotate the credential immediately** — assume compromised.
2. `git filter-repo` to scrub history.
3. Force-push and notify clones to re-clone.
4. Add a regression regex to `.gitleaks.toml` so the exact pattern is blocked next time.
5. Enable GitHub Push Protection (Settings → Code security and analysis) if not already on.

## Troubleshooting

- **`Sibling "X" not found`** — run `npm run bootstrap`.
- **`git pull --ff-only` refuses** — you have local commits or a diverged branch. Resolve manually in the affected repo; the harness will keep going.
- **`npm run dev` exits immediately** — one of the apps crashed on startup. Check both logs; `--kill-others-on-fail` is intentional. Run `npm run dev:fe` or `npm run dev:be` alone to isolate.
- **Port conflicts** — 3000/3001 (apps), 5432/6379/4566/3200 (backend services) must all be free.
