# WordPress Package Compatibility

Find the oldest published versions of the WordPress packages a bundle expects WordPress to provide. Use the results to choose and review its `peerDependencies` ranges.

## Check a bundled package

```sh
npm run package-compatibility -- --package @wordpress/dataviews@22.1.0
```

The command reads the package’s published JavaScript and checks all declared `@wordpress/*` dependencies, optional dependencies, and peer dependencies that it imports as externals under the checkout’s default script extraction rules. It compares required exports with the browser entrypoints of stable npm releases, oldest first. The output shows the oldest verified version and a suggested peer range. The range includes the published releases that passed and skips failures and unverified releases.

Use `--report` to save the evidence for each release and `--cache` to reuse npm data across runs.

```sh
npm run package-compatibility -- \
	--package @wordpress/dataviews@22.1.0 \
	--cache ./compatibility-cache \
	--report ./peer-ranges.json
```

The cache reuses npm version listings and package archives across runs and downloads missing entries. Use a new cache directory to pick up new releases. The report lists the required exports, the package’s declared ranges, and why individual versions failed or could not be checked.

The check uses only the `exports` field in `package.json` to find browser entrypoints, including dependency subpaths. The target package must declare `exports`, and dependency releases without that field are reported as unverified. The check follows JavaScript files from the target package’s browser entrypoint, reads named imports and static namespace reads, and checks ES module exports, including local wildcard re-exports.

The private API check handles direct calls to the `lock` and `unlock` bindings from the WordPress private API opt-in, including bindings imported from a local `lock-unlock` module. It reads static property access and object destructuring directly on `unlock()` when its argument is a named `privateApis` import or a `privateApis` property on a namespace import. It compares those names with the keys in the second argument of a single `lock()` call reachable from the dependency’s entry point. That argument must be an object literal or a local variable initialized with one. The checker assumes both calls refer to the same object and reports unsupported usage, such as a conditional namespace fallback, or ambiguous registrations as `unverified`.

When an older release cannot be checked, the result still identifies the oldest verified version and marks the minimum as unverified. Extracted imports whose required exports are unknown are reported as unverified. The suggested ranges describe API availability. Behavior, type signatures, and transitive compatibility need separate verification.

## Check all bundled WordPress packages

```sh
npm run package-compatibility -- --all-bundled --report-dir ./bundled-peer-ranges
```

The command reads the bundle list from the checkout’s `@wordpress/dependency-extraction-webpack-plugin` and runs the single-package check for the latest stable release of each WordPress package in that list. The checks share an npm cache. With `--report-dir`, each completed check writes its own JSON report, such as `dataviews.json`. The command prints errors and continues checking the remaining packages.

Exit status `0` means the checks completed with verified results. Status `1` indicates an incompatibility. Status `2` indicates an unverified result or an error.

## Skip specific files

Both scan modes read [allowlist.json](./allowlist.json) from this workspace. Each entry gives the package name, the path from the package root to a file in `src/`, and the reason to skip it. Paths use forward slashes and match exactly against the published JavaScript file's adjacent `.map` file.

```json
[
	{
		"package": "@wordpress/ui",
		"relativePath": "src/utils/theme-provider.ts",
		"reason": "The ThemeProvider fallback accepts either the public export or a private API."
	}
]
```

The scanner skips an emitted file when its source map points to one source file and that source is on the allowlist. It scans files with missing, unreadable, or multi-source maps as usual. The skip also excludes files reached only through the skipped file. The console and the JSON report list the source path, emitted file, and reason. Peer ranges and the exit status reflect the files scanned.

The scanner reviews entries for the package version being checked. An entry is stale if no scanned file maps to it, or if restoring that source introduces no import analysis errors and the checker can inspect the newest stable releases for any added or changed import requirements. Missing exports count as a result the checker can report. Stale entries appear in the report under `staleAllowlist` and cause exit status `2`.

## Development

Run `npm run typecheck -- tools/package-compatibility/tsconfig.json` and `npm run test:unit -- tools/package-compatibility --project=node` from the repository root.

### Code map

- `index.ts` parses the command-line arguments. `lib/cli.ts` creates the npm artifact store and handles JSON output and exit codes.
- `lib/peer-ranges.ts` selects dependencies and turns release checks into peer ranges. `lib/release-checks.ts` compares the required exports with each stable release.
- `lib/analysis/` resolves browser entrypoints and reads the imports and exports from JavaScript.
- `lib/dependency-extraction.ts` reads the dependency extractor’s bundle list. `lib/bundled-packages.ts` runs the peer-range check for each package on that list. `lib/npm-artifacts.ts` reads registry metadata and extracts package archives.
