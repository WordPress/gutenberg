# Lerna baseline

This run tests the Lerna release CLI with tag fetching and development lockfile changes. <https://github.com/WordPress/gutenberg/pull/88556> <https://github.com/WordPress/gutenberg/pull/88454>

The earlier [run without release tags](../lerna-no-tags/README.md) used the CLI before those changes. [`report.md`](report.md) lists the results and [`run.json`](run.json) records the inputs, outputs and command statuses. The files replace local paths with `<root>` and `<source repo>`.

## Results

Of 16 scenarios, 14 passed, `interrupted-cleanup` failed on retry, and `cancel-before-upload` was unsupported. 137 of 138 scenario checks and all 18 consumer checks passed.

-   `bugfix` uploaded 63 packages after a change to `@wordpress/escape-html`. `already-tagged-head` exited successfully without uploading or pushing refs. `no-reachable-tag` uploaded all 120 eligible packages once.
-   `development` uploaded 120 packages. When uploads failed after 10 packages, `development-partial-publish-resume` uploaded the remaining 110 from the prepared commit. The bugfix resume uploaded the remaining 53 of 63.
-   `stable` uploaded 120 packages. Its changelog and version commits had the same trees as the Gutenberg 24.6 release commits `2c303d554f3` and `7f19202f61a`.
-   `wp-7.2` and `wp-7.1` uploaded 118 and 121 packages, respectively. Lerna found no release tags within the checkout depth. Each created a `publish-npm-packages/wp/X.Y` staging branch at its version commit.
-   `interrupted-cleanup` published and backported successfully before the fixture rejected deletion of the prepared refs. The retry uploaded nothing and exited with a conflict when cherry-picking the changelog commit onto trunk again. The 65 prepared refs remained.
-   The branch, tag and backport retries uploaded nothing. `lost-response` exited successfully after the registry stored an upload that Lerna reported as failed. `identity-conflict` rejected a version with a mismatched `gitHead` before uploading.
-   `cancel-before-upload` was unsupported because the Lerna CLI has no cancel command.

## Reproduce

Use a complete Gutenberg clone with tags and harness commit `e1bab39b0ff172dd4104517b06779018bb10b446`. The source tag list had 29,635 entries and SHA-256 `0cefa0e7c2e3155344350ffee2dbb1b136d64a80efa9be9724c62242ab99b514`. The `stable` and `interrupted-backport` scenarios use the 24.6 replay inputs pinned in the harness.

The run used unpublished local merge `aaf68940aa3d8e760f0a209ba2a59e7fba81ec9e`. If the merge commit is available locally, set `cli_ref` to that SHA. Otherwise, merge the two pinned PR heads and check the resulting tree. The recreated commit can have a different SHA.

```sh
release_tags=7aa195d35a302c3da62c0c15b6e1bfb08e858313
next_lockfile=e03a85ec2c6389ccedc649a1b4d2a14f716eaff3
git fetch https://github.com/WordPress/gutenberg.git "$release_tags" "$next_lockfile"
cli_tree=$(git merge-tree --write-tree "$release_tags" "$next_lockfile")
test "$cli_tree" = 3f2e566b7a77b6afd3680a3e7f7944a573b626a5 || exit 1
cli_ref=$(git commit-tree "$cli_tree" -p "$release_tags" -p "$next_lockfile" -m 'Combine release CLI fixes')
```

Run from a worktree at the pinned harness commit. Use the same root for comparisons to reuse `<root>/snapshot`. The registry snapshot listing had 3,710 files and SHA-256 `14c93878263fbb2849ecc4d58ace851d299cd1bb6fcf2b197fccec03d14a1e95` over their paths and sizes. The snapshot and per-package artifact summaries are local outputs. With the saved snapshot, `--offline` requires every npm read to be present. Omit `--offline` to populate a fresh snapshot through GET-only reads from the public npm registry.

```sh
worktree=$(mktemp -d "${TMPDIR:-/tmp}/gutenberg-rehearsal.XXXXXX")
git worktree add --detach "$worktree" e1bab39b0ff172dd4104517b06779018bb10b446
cd "$worktree"
node tools/release/rehearsal/run.mts \
  --cli-ref "$cli_ref" \
  --ref trunk=a25c92d39f5e459c9fe3a2cc6afeef2fa7c6f8e1 \
  --ref wp/next=7fc9f6676debc888d2f071d17cb71837040d4b48 \
  --ref wp/latest=7f19202f61aeba8f4bdce892a1a0df485ad76e2b \
  --ref wp/7.2=616b106293ce00eda335743991c001e58e8f3db3 \
  --ref wp/7.1=3ba7801b3f207f8a286a44fcd837227568f157e4 \
  --ref release/24.6=1f308de991d91e4491d6d94285d9a38b1aa52578 \
  --time 2026-12-09T13:00:00Z \
  --port 48730 \
  --root "${TMPDIR:-/tmp}/gutenberg-npm-release-rehearsal" \
  --run-id lerna-baseline-replay \
  --offline
```
