# Release tools

## Preview npm package versions

Run the version planner from an installed release-tools checkout. Point it at the publishing checkout after syncing sources, committing any changelog changes, and fetching the tags available to versioning. The planner reads the target checkout's committed `HEAD`, its first-parent history, and its local annotated tags.

```sh
node tools/release/version-plan.mts /path/to/publishing-checkout patch
node tools/release/version-plan.mts /path/to/publishing-checkout minor
node tools/release/version-plan.mts /path/to/publishing-checkout prepatch next.v.202612141300
```

Use the increment passed to `lerna version` for the release being compared. For development releases, supply the same UTC prerelease identifier. The JSON output includes the input commit, the baseline tag and its commit (both `null` when no tag is reachable), and the selected public packages with current versions, predicted versions, and proposed tag names.

The planner reads the publishing branch's `lerna.json` for independent versioning under `packages/*` and its path exclusions. It selects every public package when no annotated tag is reachable on the first-parent history and returns an empty plan when that tag is at `HEAD`. A shallow checkout can therefore produce a different plan than a full checkout.

The preview reads Git data without changing the checkout or contacting the registry.

## Apply the version plan in a disposable checkout

Add `--apply` to update the package manifests and lockfiles in a clean checkout. Use the publishing branch's npm toolchain. For development releases, add `--legacy-peer-deps` to match the npm flags passed by the release CLI.

```sh
node tools/release/version-plan.mts /path/to/disposable-checkout patch --apply
node tools/release/version-plan.mts /path/to/disposable-checkout prepatch next.v.202612141300 --apply --legacy-peer-deps
```

The updates are left unstaged for comparison with `lerna version`. Use the release CLI for publication.
