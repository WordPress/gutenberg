# Release tools

## Preview npm package versions

Run the version planner from an installed release-tools checkout. Point it at the publishing checkout after syncing sources, committing any changelog changes, and fetching the tags available to versioning. The planner reads the target checkout's committed `HEAD`, its first-parent history, and its local annotated tags.

```sh
node tools/release/version-plan.mts /path/to/publishing-checkout patch
node tools/release/version-plan.mts /path/to/publishing-checkout minor
node tools/release/version-plan.mts /path/to/publishing-checkout prepatch next.v.202612141300
```

Use the increment passed to `lerna version` for the release being compared. For development releases, supply the same UTC prerelease identifier. The JSON output includes the input commit, the baseline tag (or `null`), and the selected public packages with current versions, predicted versions, and proposed tag names.

The planner reads the publishing branch's `lerna.json` for independent versioning under `packages/*` and its path exclusions. It selects every public package when no annotated tag is reachable on the first-parent history and returns an empty plan when that tag is at `HEAD`. A shallow checkout can therefore produce a different plan than a full checkout.

The preview covers package selection and version increments. It reads Git data without changing the checkout or contacting the registry. Use the existing release CLI for release preparation and publication.
