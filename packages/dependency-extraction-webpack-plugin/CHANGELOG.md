<!-- Learn how to maintain this file at https://github.com/WordPress/gutenberg/tree/HEAD/packages#maintaining-changelogs. -->

## Unreleased

## 8.0.0-next.0 (2026-12-10)

### Breaking Changes

-   Require webpack 5.95.0 or newer ([#87098](https://github.com/WordPress/gutenberg/pull/87098)).
-   `defaultRequestToExternalModule`, exported from `lib/util`, returns script module IDs without an externals type prefix ([#87098](https://github.com/WordPress/gutenberg/pull/87098)).

### Enhancements

-   Keep the kind of each import of an externalized script module in script module builds: a static `import` stays static and an `import()` stays dynamic, `@wordpress/interactivity` included ([#87098](https://github.com/WordPress/gutenberg/pull/87098)).

## 7.3.0 (2026-12-02)

### Internal

-   Update `vitest` development dependency to 5.1.1 ([#87254](https://github.com/WordPress/gutenberg/pull/87254)).

## 7.2.0 (2026-11-18)

### Enhancements

-   Add `@wordpress/image-editor` as a bundled package, so consumer builds bundle it instead of externalizing it to a nonexistent `wp-image-editor` script ([#86223](https://github.com/WordPress/gutenberg/pull/86223)).

### Internal

-   Update the Vitest development dependency to 5.1.0 ([#86509](https://github.com/WordPress/gutenberg/pull/86509)).

## 7.1.0 (2026-11-04)

### Internal

-   Update the Vitest development dependency to 5.0.5 ([#86173](https://github.com/WordPress/gutenberg/pull/86173)).

## 7.0.0 (2026-10-20)

### Breaking Changes

-   Raise the minimum required Node.js version to `>=22.13.0`, for stable `require(esm)` support ([#84313](https://github.com/WordPress/gutenberg/pull/84313)).

## 6.57.0 (2026-10-07)

### Enhancements

-   Add `@wordpress/sync` as a bundled package, so consumer builds bundle it instead of externalizing it to the removed `wp-sync` script ([#81999](https://github.com/WordPress/gutenberg/pull/81999)).

## 6.56.0 (2026-09-23)

### Enhancements

-   Add `@wordpress/global-styles-engine` and `@wordpress/global-styles-ui` as bundled packages, so consumer builds bundle them instead of externalizing them to the nonexistent `wp-global-styles-engine` and `wp-global-styles-ui` scripts ([#82589](https://github.com/WordPress/gutenberg/pull/82589)).
-   Pretty-print generated asset files with line breaks and indentation ([#79650](https://github.com/WordPress/gutenberg/pull/79650)).

## 6.55.0 (2026-09-10)

## 6.54.0 (2026-08-26)

## 6.53.0 (2026-08-12)

### Enhancements

-   Add `@wordpress/kebab-case` as a bundled package, so consumer builds bundle it instead of externalizing it to a nonexistent `wp-kebab-case` script ([#81294](https://github.com/WordPress/gutenberg/pull/81294)).

## 6.52.0 (2026-07-29)

### Bug Fixes

-   Include extracted styles (e.g. the `style.css` cache group output) in the version hash of the entry point's asset file, so that style-only changes produce a new version ([#80601](https://github.com/WordPress/gutenberg/pull/80601)).

## 6.51.0 (2026-07-14)

### Bug Fixes

-   Extract dynamically imported external modules that webpack code-splits into their own async chunk in the module build ([#79633](https://github.com/WordPress/gutenberg/pull/79633)).

## 6.50.0 (2026-07-01)

## 6.49.0 (2026-06-24)

## 6.48.1 (2026-06-16)

## 6.48.0 (2026-06-10)

## 6.47.0 (2026-05-27)

## 6.46.0 (2026-05-14)

## 6.45.0 (2026-04-29)

## 6.44.0 (2026-04-15)

## 6.43.0 (2026-04-01)

## 6.42.0 (2026-03-18)

## 6.41.0 (2026-03-04)

## 6.40.0 (2026-02-18)

## 6.39.0 (2026-01-29)

## 6.38.0 (2026-01-16)

## 6.36.0 (2025-11-26)

## 6.35.0 (2025-11-12)

## 6.34.0 (2025-10-29)

## 6.33.0 (2025-10-17)

## 6.32.0 (2025-10-01)

## 6.31.0 (2025-09-17)

## 6.30.0 (2025-09-03)

## 6.29.0 (2025-08-20)

## 6.28.0 (2025-08-07)

## 6.27.0 (2025-07-23)

## 6.26.0 (2025-06-25)

## 6.25.0 (2025-06-04)

## 6.24.0 (2025-05-22)

## 6.23.0 (2025-05-07)

## 6.22.0 (2025-04-11)

## 6.21.0 (2025-03-27)

## 6.20.0 (2025-03-13)

## 6.19.0 (2025-02-28)

## 6.18.0 (2025-02-12)

## 6.17.0 (2025-01-29)

## 6.16.0 (2025-01-15)

## 6.15.0 (2025-01-02)

## 6.14.0 (2024-12-11)

## 6.13.0 (2024-11-27)

## 6.12.0 (2024-11-16)

## 6.11.0 (2024-10-30)

## 6.10.0 (2024-10-16)

## 6.9.0 (2024-10-03)

### Enhancements

-   Detection of magic comments is now done before minification ([#65582](https://github.com/WordPress/gutenberg/pull/65582)).

### Bug Fixes

-   Fix a bug where cycles in dependent modules could enter infinite recursion ([#65291](https://github.com/WordPress/gutenberg/pull/65291)).

## 6.8.0 (2024-09-19)

## 6.7.0 (2024-09-05)

## 6.6.0 (2024-08-21)

## 6.5.0 (2024-08-07)

## 6.4.0 (2024-07-24)

## 6.3.0 (2024-07-10)

## 6.2.0 (2024-06-26)

## 6.1.0 (2024-06-15)

## 6.0.0 (2024-05-31)

### Breaking Changes

**Note** If you're using @wordpress/scripts for building JS scripts to target WordPress 6.5 or earlier, you should not upgrade to this version and continue using @wordpress/dependency-extraction-webpack-plugin@5.

-   Use React's automatic runtime to transform JSX ([#61692](https://github.com/WordPress/gutenberg/pull/61692)).
-   Increase the minimum required Node.js version to v18.12.0 matching long-term support releases ([#31270](https://github.com/WordPress/gutenberg/pull/61930)). Learn more about [Node.js releases](https://nodejs.org/en/about/previous-releases).

## 5.9.0 (2024-05-16)

## 5.8.0 (2024-05-02)

## 5.7.0 (2024-04-19)

## 5.6.0 (2024-04-03)

## 5.5.0 (2024-03-21)

## 5.4.0 (2024-03-06)

## 5.3.0 (2024-02-21)

## 5.2.0 (2024-02-09)

### Bug Fixes

-   Fix import type field in script module asset files ([#58770](https://github.com/WordPress/gutenberg/pull/58770)).

## 5.1.0 (2024-01-24)

## 5.0.0 (2024-01-10)

### Breaking Changes

-   Drop support for webpack 4.
-   Drop support for Node.js versions < 18.

### New Features

-   Add support for producing module-compatible asset files ([#57199](https://github.com/WordPress/gutenberg/pull/57199)).

## 4.31.0 (2023-12-13)

## 4.30.0 (2023-11-29)

## 4.29.0 (2023-11-16)

## 4.28.0 (2023-11-02)

## 4.27.0 (2023-10-18)

## 4.26.0 (2023-10-05)

## 4.25.0 (2023-09-20)

## 4.24.0 (2023-08-31)

## 4.23.0 (2023-08-16)

## 4.22.0 (2023-08-10)

## 4.21.0 (2023-07-20)

## 4.20.0 (2023-07-05)

## 4.19.0 (2023-06-23)

## 4.18.0 (2023-06-07)

## 4.17.0 (2023-05-24)

## 4.16.0 (2023-05-10)

## 4.15.0 (2023-04-26)

## 4.14.0 (2023-04-12)

## 4.13.0 (2023-03-29)

## 4.12.0 (2023-03-15)

## 4.11.0 (2023-03-01)

## 4.10.0 (2023-02-15)

### Bug Fixes

-   The bundled `json2php` dependency has been upgraded from requiring `^0.0.5` to `^0.0.7` ([#47831](https://github.com/WordPress/gutenberg/pull/47831)).

## 4.9.0 (2023-02-01)

## 4.8.0 (2023-01-11)

## 4.7.0 (2023-01-02)

## 4.6.0 (2022-12-14)

## 4.5.0 (2022-11-16)

## 4.4.0 (2022-11-02)

## 4.3.0 (2022-10-19)

## 4.2.0 (2022-10-05)

## 4.1.0 (2022-09-21)

### New Features

-   Include `@wordpress/style-engine` on the list of external dependencies to allow using `wp.styleEngine` global with WordPress 6.1 and beyond ([#43840](https://github.com/WordPress/gutenberg/pull/43840)).

## 4.0.0 (2022-08-24)

### Breaking Changes

-   Increase the minimum Node.js version to 14 ([#43141](https://github.com/WordPress/gutenberg/pull/43141)).

## 3.7.0 (2022-07-13)

### New Features

-   Output asset files for shared chunks, too ([#41002](https://github.com/WordPress/gutenberg/pull/41002)).

## 3.5.0 (2022-05-18)

### Bug Fixes

-   Use OpenSSL provider supported in Node 17+ when calling `crypto.createHash` ([#40503](https://github.com/WordPress/gutenberg/pull/40503)).
-   Add new line at the end of generated `*.asset.php` files ([#40753](https://github.com/WordPress/gutenberg/pull/40753)).
-   Calculate version hashes based on output file contents rather than input files and other Webpack internal state ([#34969](https://github.com/WordPress/gutenberg/pull/34969)).

## 3.3.0 (2022-01-27)

-   Add the optional `externalizedReportFile` option ([#35106](https://github.com/WordPress/gutenberg/pull/35106)).

## 3.0.0 (2021-01-21)

### Breaking Changes

-   Increase the minimum Node.js version to 12 ([#27934](https://github.com/WordPress/gutenberg/pull/27934)).

## 2.9.0 (2020-12-17)

### New Features

-   Make the plugin compatible with webpack 5.

## 2.7.0 (2020-06-15)

### New Features

-   Include TypeScript type declarations ([#22498](https://github.com/WordPress/gutenberg/pull/22498))

## 2.5.0 (2020-04-01)

### New Features

-   The plugin now supports an optional `combinedOutputFile` option that is useful only when another `combineAssets` option is enabled. It allows providing a custom output file for the generated single assets file ([#20844](https://github.com/WordPress/gutenberg/pull/20844)).

## 2.3.0 (2020-02-21)

### New Features

-   The plugin now supports optional `combineAssets` option. When this flag is set to `true`, all information about assets is combined into a single `assets.(json|php)` file generated in the output directory ([#20330](https://github.com/WordPress/gutenberg/pull/20330)).

## 2.0.0 (2019-09-16)

### Breaking Changes

-   The plugin now adds, for each entry point, an asset file saved by default in PHP format that declares an object with the list of WordPress script dependencies for the entry point ([#17298](https://github.com/WordPress/gutenberg/pull/17298)). There is also an option to use JSON as the output format. The shape of metadata is also different from the previous version. Note that the file name has also changed from `*.deps.json` to `*.asset.json` or `*.asset.php`. References to the `*.deps.json` filename will need to be updated, even if you choose to use the JSON formatted file. Read more in the [README](./README.md) file.

## 1.0.1 (2019-05-22)

### Bug Fixes

-   Fix missing file entry for `util.js` in `package.json`

## 1.0.0 (2019-05-21)

### New Features

-   Introduce the `@wordpress/dependency-extraction-webpack-plugin` package.
