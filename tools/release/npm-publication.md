# Publish and recover a prepared npm release

The development workflow runs `npm-next` to prepare and publish `next` releases. To resume a failed development release, rerun the workflow with the same release type. It checks for saved refs before syncing `wp/next` with `trunk`. Stable, bugfix and WordPress releases still use Lerna.

Use the commands below for rehearsals with an isolated npm registry and a disposable Git remote.

Run `publish-packages.mts` from a checkout with the release tools installed. Use the shared release CLI's Node.js and npm toolchain and the publishing branch's npm configuration in a clean, disposable publishing clone. Set its `origin` to the disposable remote. Run one publication or cancellation at a time for the target branch. `latest` and `bugfix` both use `wp/latest`.

## Start from a local preparation

Run `prepare-versions.mts` without `--dry-run` from the installed tools checkout, with the publishing clone as its first argument. In the publishing clone, `git rev-parse --git-path prepare-versions` gives the directory containing the saved JSON records. Use the current preparation's JSON record and keep the clone at its version commit with its annotated tags. The remote publishing branch can still point to the preparation input or changelog commit.

```sh
node tools/release/publish-packages.mts ../publish next --record /path/to/saved-record.json
```

Use the same `next`, `latest`, `bugfix`, or `wp --wp-version X.Y` route as preparation. If the recorded selection is empty, the command checks the plan and exits without publishing.

The publisher reads each expected npm version and checks any existing version's `gitHead` and the release's dist-tag. It saves the prepared state to `origin` before any package upload. It installs with the recorded npm flags and validates every missing package's archive before sending the first one. It checks the archive's digest again at upload and publishes by explicit tarball path. Package and root `publish` and `postpublish` hooks run for uploads completed in that invocation.

The publisher uploads required dependencies and required peers before packages that need them. It uses the version ranges in the validated archives and orders only the missing versions. If those dependencies form a cycle, it stops before the first upload.

The command verifies the registry before updating the publishing branch and package tags. Stable and bugfix releases then backport the changelog and version commits to `trunk`. Stable also backports to the recorded `release/X.Y` branch. The last step deletes the prepared refs. WordPress `wp/X.Y` releases keep their `publish-npm-packages/wp/X.Y` staging branch after publication or cancellation. A new preparation can replace an abandoned WordPress version commit after cancellation or a failed push of the prepared refs. The publisher checks for saved refs, public package tags and unrelated changes before replacing the commit. If the staging branch changes during the check, inspect the branch before retrying.

## Resume from a fresh clone

Point a clean clone at the same `origin` and npm registry. Use the same route and omit `--record`.

```sh
node tools/release/publish-packages.mts ../fresh next
node tools/release/publish-packages.mts ../fresh wp --wp-version 7.2
```

The command reads the release from `refs/npm-release/wp-next/*`, `refs/npm-release/wp-latest/*`, or `refs/npm-release/wp-X.Y/*`. It checks the complete tag set against the version commit, then checks out that commit. For a Lerna release, `next` uses `npm ci --legacy-peer-deps`. Other legacy routes use the publishing checkout's normal `npm ci` policy.

When npm may have accepted an upload, the command checks the expected version before continuing. On a fresh invocation it checks every prepared version again and uploads only missing versions. If the publishing branch already contains the prepared commit and every package tag points to it, the command resumes backports and cleanup without querying npm. It detects backports by their source commit or equivalent patch. It also checks the prepared package versions at the destination tip. A reverted version or a missing manifest stops cleanup and preserves the prepared refs.

## Cancel before publication

If an upload failed, [resume the release](#resume-from-a-fresh-clone) first. npm can accept a version and still report it as missing for a short time. In that case `--cancel` can delete the saved release needed for automatic recovery. Cancelling does not remove any version from npm.

Use `--cancel` with the same route. Use `--record` to cancel a local preparation that has no saved remote refs. Confirm that no other publisher is active for the release.

```sh
node tools/release/publish-packages.mts ../fresh next --cancel
```

Cancellation queries every prepared version. For Lerna releases it also checks other public packages in the prepared commit because Lerna could have selected them for upload. Cancellation stops if an expected version exists or an outside version may belong to the same release. After an upload, keep the prepared state and finish publication from that commit. Publish corrections under new versions. Reconcile source sync and changelog changes with regular Git commits.

## Inspect a failed release

The command stops on incomplete prepared refs, registry lookup failures, a registry identity conflict, diverged Git history, or conflicting public tags. Use the failed command's branch, package, and commit IDs to inspect the state.

```sh
git ls-remote --refs origin 'refs/npm-release/wp-next/*'
git ls-remote origin 'refs/heads/wp/next' 'refs/tags/@wordpress/components@X.Y.Z' 'refs/tags/@wordpress/components@X.Y.Z^{}'
npm view @wordpress/components@X.Y.Z version gitHead dist-tags --json
```

Resolve conflicts before resuming. For a backport conflict, either resolve and push the conflicted backport with its cherry-pick source recorded, or retry in a fresh checkout after reconciling the destination branch. When a partial manual release has no complete saved record, verify the registry, Git refs, and exact version commit before taking further action. See the [production release recovery instructions](../../docs/contributors/code/release/package-release-and-core-updates.md#recovering-from-a-partial-npm-publish).
