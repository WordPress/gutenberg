# WordPress package selection

The tag fetch in <https://github.com/WordPress/gutenberg/pull/88556> restores Lerna's first-parent baseline when the branch has a reachable annotated tag. A new WordPress branch can still propose releases for every public package. A branch with restored release tags can propose zero despite shipped packages differing from the branch. The version planner agrees with Lerna in both cases. These checks cover <https://github.com/WordPress/gutenberg/issues/88590>, <https://github.com/WordPress/gutenberg/issues/88592> and <https://github.com/WordPress/gutenberg/issues/88593>.

## Selection

The first comparison uses the workflow's tag-free depth-999 checkout. The second adds the PR's two fetches against the same local bare remote. The runner checks the first-parent history and shallow boundaries after the fetch, and compares the names from Lerna's `changed --json` with the planner's WordPress patch selection. The WordPress route skips changelog preparation. [The version preparation comparison](version-preparation.md) also runs `lerna version` and checks the resulting commits and tags.

| Input                             | Lerna  | Without tags | After fetch | Baseline after fetch |
| --------------------------------- | ------ | -----------: | ----------: | -------------------- |
| `wp/6.4`                          | 7.1.4  |           93 |           0 | `d670451b894`        |
| `wp/6.5`                          | 7.1.4  |           95 |           0 | `f1b456d5b1c`        |
| `wp/6.6`                          | 7.1.4  |           95 |           0 | `3c116d9fff3`        |
| `wp/6.7`                          | 7.1.4  |           96 |           0 | `71b23dd9832`        |
| `wp/6.8`                          | 8.1.9  |           97 |           0 | `1f5884b0e82`        |
| `wp/6.9`                          | 8.1.9  |          100 |           0 | `675e3fb7f86`        |
| `wp/7.2` before its first release | 10.1.1 |          118 |         118 | None                 |

## Registry evidence

The 2026-12-15 audit requests public npm packuments and compares 1,215 manifest entries from pinned Git trees with their exact npm versions and current `wp-X.Y` dist-tags. For the older tooling packages cited in <https://github.com/WordPress/gutenberg/issues/88593>, it verifies each published tarball against npm's SHA-512 integrity and compares the bytes of files also tracked in the branch. The audit excludes `package.json` and `CHANGELOG.md` from this byte comparison. Generated files, files omitted from the tarball, and newly added files without an archive counterpart are outside it.

### New branch

All 118 manifest versions before the first `wp/7.2` release (`616b106293c`) exist on npm. Each reports `8d30f92cbbd` as its `gitHead`, and all 118 versions match the manifests at that commit. This `wp/latest` release is outside the input's first-parent history. After applying the WordPress branch's Lerna path exclusions, 82 package directories match and 36 differ. This counts direct package changes before considering dependents and shared build inputs. [`@wordpress/a11y@5.0.0`](https://registry.npmjs.org/@wordpress%2fa11y/5.0.0), [`@wordpress/env@12.0.0`](https://registry.npmjs.org/@wordpress%2fenv/12.0.0).

In a local control, the runner creates a commit with the exact `wp/7.2` input tree and makes `8d30f92cbbd` its parent. With the existing `@wordpress/a11y@5.0.0` tag as the baseline, Lerna and the planner select 70 public packages. This measures how the current selection follows dependents given the published baseline. It does not model artifact equality after building or rewriting internal dependency ranges.

The first `wp/7.2` workflow release (`9398b25cb60`) published 118 new versions. For all 118, the npm `wp-7.2` tag points to the version in the published commit's manifest and `gitHead` matches that commit. The same metadata checks pass for the 115 versions at `e3b7468f6b3` on `wp/7.0` and the 121 versions at `2b1b687359a` on `wp/7.1`.

### Restored tags

`wp/6.4` illustrates the failure. Its newest annotated release tags point to `d670451b894` (`Packages: Restore 7.1.5 release metadata`). The `wp-6.4` npm dist-tag on `@wordpress/env` points to `8.8.13`. The tarball's `lib/build-docker-compose-config.js` matches the file in npm's recorded `gitHead`, `70b30e94613`. Its SHA-256 starts with `eabdcd7f`. The branch's file is different, with SHA-256 starting `1ed8c4f7`. Four commits changed `packages/env` after the recorded source commit and before the metadata restore. [`@wordpress/env@8.8.13`](https://registry.npmjs.org/@wordpress%2fenv/8.8.13), [metadata restoration](https://github.com/WordPress/gutenberg/commit/d670451b89440c5df544668dff80f0c53c768699).

On all six branches, every public manifest version exists on npm and has the expected `wp-X.Y` dist-tag. The table lists the 16 tooling packages from the issue where the published artifact differs from Git. The audit compares tracked files in each archive, the embedded `activate-theme.js` source in the `e2e-test-utils` source map, and the `@playwright/test` peer range in the `scripts` manifest. On `wp/6.5` and `wp/6.6`, the published `scripts` peer ranges are `^1.39.0` and `^1.43.0` respectively. Both branches require `^1.49.1`. The exact-version and dist-tag checks do not establish artifact parity for the other packages.

| Branch   | Verified published versions with branch changes                             |
| -------- | --------------------------------------------------------------------------- |
| `wp/6.4` | `e2e-test-utils@10.13.13`, `env@8.8.13`, `scripts@26.13.13`                 |
| `wp/6.5` | `e2e-test-utils@10.22.1`, `e2e-tests@7.22.8`, `env@9.3.1`, `scripts@27.2.6` |
| `wp/6.6` | `e2e-tests@8.0.3`, `env@10.0.2`, `scripts@28.0.2`                           |
| `wp/6.7` | `e2e-tests@8.8.9`, `env@10.8.1`                                             |
| `wp/6.8` | `e2e-tests@8.19.3`, `env@10.19.1`                                           |
| `wp/6.9` | `e2e-tests@8.33.4`, `env@10.33.1`                                           |

### Missing dist-tags

| Expected tag | Package                                            | Existing version |
| ------------ | -------------------------------------------------- | ---------------- |
| `wp-5.9`     | `@wordpress/custom-templated-path-webpack-plugin`  | `2.1.0`          |
| `wp-5.9`     | `@wordpress/library-export-default-webpack-plugin` | `2.2.0`          |
| `wp-6.1`     | `@wordpress/lazy-import`                           | `1.4.3`          |
| `wp-6.1`     | `@wordpress/library-export-default-webpack-plugin` | `2.3.3`          |

## Recommendation

Keep the tag fetch as a fix for the missing baseline in the current workflow. Track the WordPress selection decision in <https://github.com/WordPress/gutenberg/issues/88335> and require its evidence before the WordPress cutover in <https://github.com/WordPress/gutenberg/issues/88341>. Stable minor and major releases intentionally bump all public packages to reserve patch versions for fixes. [Stable release policy discussion](https://github.com/WordPress/gutenberg/issues/88592#issuecomment-7736795853).

For a WordPress patch release, evaluate the published baseline per package. Prefer the branch's npm dist-tag and the corresponding exact artifact. On a new branch, consider the version recorded in its manifest, then verify its published content or provenance before reusing it. A restored Git tag is release metadata and cannot establish what npm received. Where registry provenance is missing, inconsistent, or unavailable in Git, require a verified artifact comparison or operator reconciliation. Include the effects of internal dependency updates and shared build inputs before declaring an artifact reusable. Update missing dist-tags independently when an existing version is verified to match the desired artifact.

## Reproduce

Use Node.js 24 and a Gutenberg checkout with full Git history and the public package tags. Use the installed version planner at `6ce63839fb5`. For the focused selector, supply the CLI path from each Lerna installation. The older versions match the lockfiles of the pinned WordPress branches. The runner creates and removes a local bare remote and shallow publishing checkouts.

```sh
scratch=$(mktemp -d)
npm install --prefix "$scratch/lerna7" --ignore-scripts --no-audit --no-fund lerna@7.1.4
npm install --prefix "$scratch/lerna8" --ignore-scripts --no-audit --no-fund lerna@8.1.9
node tools/release/rehearsal/compare-wp-selection.mts \
  /path/to/npm-release-version-plan \
  "$scratch/lerna7/node_modules/.bin/lerna" \
  "$scratch/lerna8/node_modules/.bin/lerna" \
  node_modules/.bin/lerna > "$scratch/selection.json"
```

Use an installed Lerna 10.1.1 for `node_modules/.bin/lerna`. The registry audit requires network access for public npm GET requests. If the local checkout predates `9398b25cb60`, fetch that pinned commit in a separate bare repository and pass its path.

```sh
git init --bare "$scratch/wp-7.2.git"
git -C "$scratch/wp-7.2.git" fetch --depth=1 --no-tags \
  https://github.com/WordPress/gutenberg.git 9398b25cb607f9c089d09612bd87bd594d3f0398
node tools/release/rehearsal/audit-wp-registry.mts \
  --wp-7.2-source "$scratch/wp-7.2.git" > "$scratch/registry.json"
```

The audit records the observation time. Future tag changes can alter the live npm results for the same pinned Git inputs.
