# npm release rehearsal harness

This directory is for testing only. It lives on the `test/npm-release-rehearsal` branch and is never merged. Implementation pull requests that change npm publishing add it in a final `Testing only` commit and revert it before merge. See <https://github.com/WordPress/gutenberg/issues/88334>.

The harness runs the release CLI (`tools/release/cli.js`) with real npm and Git commands against a local npm registry and a local bare Git remote. It records what the CLI did: versions, commits, tags, uploaded archives, dist-tags, consumer installs and the final registry and Git state. It uses only the Node.js standard library.

## Usage

```sh
node tools/release/rehearsal/run.mts [options]
node tools/release/rehearsal/compare.mts <run A> <run B> [--scenario name]... [--out file]
```

| Option | Default | Meaning |
| --- | --- | --- |
| `--scenario <names>` | all | Comma-separated scenarios to run. `--list` prints them. |
| `--cli-ref <ref>` | `HEAD` | Commit of the release CLI under test. |
| `--ref <branch>=<ref>` | `origin/<branch>` | Source commit for a remote branch. Repeatable. The remote gets `trunk`, `wp/next`, `wp/latest`, `wp/7.2`, `wp/7.1` and the plugin release branch named by trunk's version. |
| `--time <ISO time>` | next whole hour after the newest source commit | Fixed UTC time for the CLI clock, Git dates and the registry. |
| `--root <dir>` | `$TMPDIR/gutenberg-npm-release-rehearsal` | Holds runs, the registry snapshot and downloaded Node.js. |
| `--run-id <id>` | current UTC time | Run directory name under `<root>/runs`. |
| `--port <port>` | `48730` | Registry port. Compared runs need the same port, because the URL can appear in lockfiles. |
| `--offline` | off | Fail on any registry read missing from the snapshot. |

Each run writes `run.json` and `report.md` to its run directory. `run.json` lists every command the harness ran, with exit status and duration. Each step's CLI output is in `scenarios/<name>/step-<n>/cli.log`, and each uploaded archive's manifest and file list is in `scenarios/<name>/artifacts/`.

For new WordPress staging branches, the report lists commits after the publishing branch's starting tip. For other new branches, it excludes commits reachable from the starting branches and reports up to 100 commits.

A full run takes hours: every step installs and builds a publishing checkout. Run single scenarios while developing.

To compare a replacement CLI with the Lerna baseline, run both with the same `--time`, `--ref` values, `--port` and `--root`, and different `--cli-ref` values, then run `compare.mts` on the two run directories.

## Comparing version preparation

Use a complete local Lerna rehearsal run with its saved Git objects, installed dependencies and toolchain. Pass an implementation checkout with `tools/release/prepare-versions.mts` and its dependencies installed.

```sh
root="${TMPDIR:-/tmp}/gutenberg-npm-release-rehearsal"
node tools/release/rehearsal/compare-versions.mts /path/to/implementation "$root/runs/lerna-baseline-replay"
```

Without scenario arguments, the comparison runs development, stable, bugfix, WordPress 7.2 and 7.1, already tagged HEAD, no reachable tags and development partial-publish resume. Append scenario names to select a subset. For a resume scenario it replays the first step, which prepares the release.

For each scenario, the script reconstructs two checkouts at the same post-sync input with the saved shallow boundaries and the tags present before preparation. It replays the saved CLI's changelog step and the publishing branch's installed Lerna in one checkout and runs the replacement in the other. It compares the saved version commit’s package list with the release record and tags. It checks both commit IDs, each annotated tag object ID, all refs and the clean worktree. An identical commit ID verifies its parents, tree, message and author and committer metadata. An identical tag object ID verifies its name, annotation, tagger and target. Both checkouts use the recorded clock and toolchain, offline npm, disabled hooks and no Git remote.

## Comparing packed packages

Use a checkout with the packer and the repository's build tools installed. Keep the complete [Lerna baseline run](reports/lerna-baseline/README.md#reproduce) with its tarballs and registry snapshot. Pick an unused loopback port.

```sh
root="${TMPDIR:-/tmp}/gutenberg-npm-release-rehearsal"
REHEARSAL_SNAPSHOT="$root/snapshot" node tools/release/rehearsal/compare-packing.mts . "$root/runs/lerna-baseline-replay" 48751 bugfix
```

Omit the scenario name to run the complete baseline comparison. See the [archive and consumer results](reports/packing.md) for the second set of inputs.

## Rehearsing publication and recovery

Keep the complete [Lerna baseline run](reports/lerna-baseline/README.md#reproduce), including the installed CLI, Git objects, toolchain and registry snapshot. Use an installed implementation checkout containing `publish-packages.mts`. The examples run from the testing commit in that checkout.

```sh
root="${TMPDIR:-/tmp}/gutenberg-npm-release-rehearsal"
run="$root/runs/lerna-baseline-replay"
node tools/release/rehearsal/resume-installs.mts "$run" "$root/snapshot"
node tools/release/rehearsal/rehearse-publication.mts . "$run" "$root/snapshot" lerna-bugfix bugfix
```

Omit the case names to run all cases. Use `lerna-bugfix` and `lerna-next` for partial Lerna uploads, `bugfix` and `next` for partial replacement uploads, `stable` for backport recovery, `wp-7.2` and `wp-7.1` for WordPress releases, `cancel` for cancellation before the first accepted upload and `empty` for an already tagged HEAD. The `legacy-cleanup` case requires the failed cleanup from the baseline with both unmarked backports still on trunk and all prepared refs intact.

Each case prints its temporary directory. Inspect `replay.log` for commands and output and `results.json` for the checks' inputs. Completed publications also save `state.json` and per-package inventories under `artifacts/`. The registry listens on a loopback port assigned by the OS. It reads only the supplied snapshot. Git accepts local file remotes only. The runner creates a fresh checkout for each retry. The install comparison runs both forms of `npm ci` with lifecycle scripts enabled and checks the tracked files against the prepared commit.

## Isolation

- **Registry.** `lib/registry.mts` serves `http://127.0.0.1:<port>/`. It accepts writes only with the test token. Reads it cannot answer from local state go to `https://registry.npmjs.org` as GET requests and are saved under `<root>/snapshot`. Later runs read the snapshot first, so runs that share a root see the same data. Versions published after the fixed time are hidden. `--offline` turns any snapshot miss into an error.
- **Git.** Each scenario gets a bare remote whose objects come from the source repository through Git alternates. The harness seeds its branches from the source commits and its tags from the source tags created at or before the fixed time, adds input commits with Git plumbing and never writes to the source repository. A `pre-receive` hook logs each pushed ref and rejects the pushes a scenario's rules name.
- **Processes.** Child processes get an empty `HOME`, a Git config without system or global settings, `CI=true`, `TZ=UTC`, and a `PATH` with the harness's Node.js and npm, Git and system directories. npm reads the registry and token from `NPM_CONFIG_USERCONFIG` and `NODE_AUTH_TOKEN`, as actions/setup-node configures them. No host credentials or npm config reach them.
- **Toolchain.** The harness downloads the newest Node.js release in the CLI checkout's `.nvmrc` series that existed at the fixed time, checks its SHA-256 against `SHASUMS256.txt`, and installs npm into the run directory the way `.github/setup-npm` does: `devEngines.packageManager.version` with `>=` replaced by `^`, resolved through the registry snapshot.
- **Clock.** The CLI runs with `node --import freeze-clock.mts`, which fixes `Date` in the CLI process only. A `git` wrapper first on the CLI's `PATH` sets `GIT_AUTHOR_DATE` and `GIT_COMMITTER_DATE` to the fixed time, because simple-git does not pass those variables to Git. Commit and tag dates, and so commit IDs, are the same in every run with the same inputs. npm, Lerna and the build use the real clock.

The publishing checkout is created the way the publish workflow's `actions/checkout` steps create it: `trunk` at depth 1, or `wp/X.Y` at depth 999. The CLI checkout is a shared clone at `--cli-ref` installed with `npm ci`.

## Scenarios

`lib/scenarios.mts` defines them. A step after the first starts from a fresh publishing checkout, as a workflow rerun does. Every bugfix and WordPress scenario except `already-tagged-head` first commits a comment to `packages/escape-html/src/index.ts` and a `Bug Fixes` entry to its changelog, to trunk and to the publishing branch, as when a fix merged to trunk is cherry-picked.

| Scenario | Route | What it covers |
| --- | --- | --- |
| `development` | `npm-next` | Development release from trunk. |
| `stable` | `npm-latest --semver minor` | Stable release with both backports. Replays the 24.6 release from its 2026-12-02 source state and fixed time, and checks that the changelog and version commits have the same trees as the real ones. |
| `bugfix` | `npm-bugfix` | Bugfix release on `wp/latest`. |
| `wp-7.2`, `wp-7.1` | `npm-wp` | WordPress releases with each branch's own Lerna and build. |
| `already-tagged-head` | `npm-bugfix` | The release succeeds without uploads, pushed refs or ref changes when HEAD is the previous version commit. |
| `no-reachable-tag` | `npm-bugfix` | With no release tags, the release succeeds and uploads every public package on the publishing branch. |
| `partial-publish-resume` | `npm-bugfix` | Uploads fail after 10 packages; a rerun resumes. |
| `development-partial-publish-resume` | `npm-next` | Uploads fail after 10 packages. A rerun uploads the rest from the prepared commit. |
| `lost-response` | `npm-bugfix` | The registry stores an upload and closes the connection without a response. |
| `git-metadata-branch` | `npm-bugfix` | The version commit push is rejected after npm publication; a rerun pushes it. |
| `git-metadata-tags` | `npm-bugfix` | Package tag pushes are rejected after npm publication; a rerun pushes them. |
| `interrupted-backport` | `npm-latest` | The trunk backport push is rejected; a rerun finishes. Uses the `stable` source state. |
| `interrupted-cleanup` | `npm-bugfix` | Deleting the prepared release refs is rejected; a rerun finishes. |
| `identity-conflict` | `npm-bugfix` | The registry already has a version the release prepares, from another commit. |
| `cancel-before-upload` | | Cancelling a prepared release. Not run against a CLI without a cancel command. |

Checks after a successful release with an expected publication confirm the release contract: one version commit, the same package set in tags and uploads, `gitHead` equal to the version commit, the route's dist-tag on every uploaded version, the version commit on the publishing branch, backports where the route makes them, and no prepared release refs left. A failed check is a finding about the CLI under test.

Consumer checks install `@wordpress/escape-html`, `@wordpress/hooks`, `@wordpress/i18n` and `@wordpress/element` from the fixture into empty projects when the release includes them, then `require` and `import` each package, check its declared types file and look for `file:` dependencies.

## Reports

[Publication and recovery](reports/publication-and-recovery.md) covers Lerna and replacement retries, Git publication, cancellation, cleanup and the development install flags.

[WordPress package selection](reports/wp-package-selection.md) compares the planner with Lerna before and after fetching tags, then checks published versions, dist-tags and selected package contents against the branch.

[Version preparation](reports/version-preparation.md) compares the local command with Lerna from before the changelog edits.

[`reports/lerna-baseline`](reports/lerna-baseline/README.md) is the run of the Lerna-based CLI, with its findings.

## Tests

```sh
npm run test:unit -- tools/release/rehearsal/test
```
