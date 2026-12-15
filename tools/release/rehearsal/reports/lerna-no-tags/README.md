# Lerna baseline

The rehearsal run of the Lerna-based release CLI at 1faf89eb3af945170e2256f41c44ee83ef00da58, with harness commit 29028654709 and the fixed time 2026-12-09T13:00:00Z. [`report.md`](report.md) is the full report and [`run.json`](run.json) the record it is rendered from. Local paths are replaced with `<root>` (the rehearsal root) and `<source repo>`.

To reproduce it, check out this branch and run:

```sh
node tools/release/rehearsal/run.mts --cli-ref 1faf89eb3af945170e2256f41c44ee83ef00da58 --time 2026-12-09T13:00:00Z --run-id lerna-baseline
```

The per-package artifact summaries that `compare.mts` reads are not committed; the command above writes them again.

## Findings

1. **Bugfix and WordPress releases version every public package, not only changed packages and their dependents.** The publishing checkout has no Git tags: actions/checkout fetches with `--no-tags`, and the CLI's `git fetch --depth=999` of the release branch adds none. Lerna fetched them itself with `git remote update`, which `lerna version` runs only when it pushes. <https://github.com/WordPress/gutenberg/pull/79905> (2026-07-13) added `--no-push`, so Lerna now finds no tags, logs `Assuming all packages changed`, and versions all packages. Release commits before then bumped only changed packages and their dependents. So the `bugfix`, `already-tagged-head`, `no-reachable-tag`, `wp-7.2` and `wp-7.1` results here record this regression, not Lerna's configured selection. The stable route versions every package by design (<https://github.com/WordPress/gutenberg/pull/44317>): the CLI writes a `-prerelease` version into every public `package.json`, so the 120 packages in `stable` match the real 24.6 release (<https://github.com/WordPress/gutenberg/actions/runs/46920536538>).
2. **The development release fails before it uploads anything.** `lerna version prepatch --preid next.v.202612091300` runs `npm install --package-lock-only`, which fails with `ERESOLVE` on `peerOptional @wordpress/env@">=10.0.0" from @wordpress/scripts@37.4.1-next.v.202612091300.0`. The CLI has already pushed the sync and changelog commits to `wp/next` by then.
3. **A rerun after a failed cleanup applies the backports again and stops on a conflict.** In `interrupted-cleanup`, the first run publishes, pushes the tags and backports, and fails to delete the prepared refs. The rerun cherry-picks "Update changelog files" onto trunk a second time, which conflicts in `packages/escape-html/package.json`. The CLI skips a cherry-pick only when it is empty.
4. **The `stable` replay reproduces the real release.** Started from the source state before the 24.6 release, the rehearsal's "Update changelog files" and "chore(release): publish" commits have the same trees as the real 2c303d554f3 and 7f19202f61a.
5. **The other recovery cases finish with no version uploaded twice.** After a lost upload response, Lerna logs the upload as failed, publishes the rest, and the run succeeds; the registry has the version. A partial publication and a rejected branch, tag or backport push each finish on rerun. `identity-conflict` stops before any upload. `cancel-before-upload` does not run: the current CLI has no cancel command.
