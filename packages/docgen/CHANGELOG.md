<!-- Learn how to maintain this file at https://github.com/WordPress/gutenberg/tree/HEAD/packages#maintaining-changelogs. -->

## Unreleased

### Breaking Changes

-   The CLI parses its options with Node.js's `util.parseArgs` instead of Commander ([#88706](https://github.com/WordPress/gutenberg/pull/88706)):
    -   Boolean options no longer take a value. `--debug=true`, `--debug=false`, `--no-debug=true`, `--no-debug=false` and the same forms of `--to-token` fail. Use `--debug`, `--no-debug`, `--to-token` or `--no-to-token`.
    -   A value that starts with `-` and is longer than one character fails when given as a separate argument, as in `--ignore '-|^speak$'`. Give it inline instead: `--ignore='-|^speak$'`. A lone `-` is still accepted.
    -   An empty value given as a separate argument, as in `--output ''`, fails. Previously `--output`, `--formatter`, `--to-section` and `--use-token` accepted it.
    -   Error messages changed. Node.js's messages report unknown options, missing values and ambiguous values. The exit status is still 1.
-   Remove `--to-section`. Use `--to-token` with start and end markers to update an existing Markdown file. Update `remark` to 15 and drop the direct `remark-parse` and `unified` dependencies. GFM syntax (autolink literals, footnotes, tables, strikethrough, task lists) now comes from `remark-gfm`. The Markdown formatter now follows CommonMark: an ordered list that directly follows a paragraph in a description is emitted as a list, and tildes and square brackets in text are escaped, except a reference to a definition in the output document ([#81915](https://github.com/WordPress/gutenberg/pull/81915)).

### Bug Fixes

-   Resolve absolute entry point, `--output` and `--formatter` paths instead of reading them as relative to the working directory ([#88721](https://github.com/WordPress/gutenberg/pull/88721)).

## 4.3.0 (2026-12-16)

### Bug Fixes

-   Render list items in a Parameters, Returns or Properties description as a list nested under the tag's item ([#88419](https://github.com/WordPress/gutenberg/pull/88419)).
-   Interpret bare `--ignore` patterns as JavaScript regular expressions ([#88256](https://github.com/WordPress/gutenberg/pull/88256)).

## 4.2.0 (2026-12-02)

### Internal

-   Update `vitest` development dependency to 5.1.1 ([#87254](https://github.com/WordPress/gutenberg/pull/87254)).

## 4.1.0 (2026-11-18)

### Internal

-   Update the Vitest development dependency to 5.1.0 ([#86509](https://github.com/WordPress/gutenberg/pull/86509)).

## 4.0.0 (2026-11-04)

### Breaking Changes

-   Stop loading project Babel configuration. JavaScript, JSX, and TypeScript remain supported; custom parser plugins are no longer supported ([#85183](https://github.com/WordPress/gutenberg/pull/85183)).

### Internal

-   Update the Vitest development dependency to 5.0.5 ([#86173](https://github.com/WordPress/gutenberg/pull/86173)).

## 3.0.0 (2026-10-20)

### Breaking Changes

-   Raise the minimum required Node.js version to `>=22.13.0`, for stable `require(esm)` support ([#84313](https://github.com/WordPress/gutenberg/pull/84313)).

### Enhancements

-   Parse JSX and TypeScript without requiring project Babel configuration, while retaining support for custom Babel configuration ([#84707](https://github.com/WordPress/gutenberg/pull/84707)).

## 2.57.0 (2026-10-07)

## 2.56.0 (2026-09-23)

### Enhancements

-   Resolve relative imports through `.mjs`, `.cjs`, `.mts` and `.cts` ([#83071](https://github.com/WordPress/gutenberg/pull/83071)).

## 2.55.0 (2026-09-10)

### Enhancements

-   Resolve `.jsx` modules when generating package documentation ([#80990](https://github.com/WordPress/gutenberg/pull/80990)).

## 2.54.0 (2026-08-26)

## 2.53.0 (2026-08-12)

## 2.52.0 (2026-07-29)

## 2.51.0 (2026-07-14)

## 2.50.0 (2026-07-01)

## 2.49.0 (2026-06-24)

## 2.48.1 (2026-06-16)

## 2.48.0 (2026-06-10)

## 2.47.0 (2026-05-27)

## 2.46.0 (2026-05-14)

## 2.45.0 (2026-04-29)

## 2.44.0 (2026-04-15)

## 2.43.0 (2026-04-01)

## 2.42.0 (2026-03-18)

## 2.41.0 (2026-03-04)

## 2.40.0 (2026-02-18)

## 2.39.0 (2026-01-29)

## 2.38.0 (2026-01-16)

## 2.36.0 (2025-11-26)

## 2.35.0 (2025-11-12)

## 2.34.0 (2025-10-29)

## 2.33.0 (2025-10-17)

## 2.32.0 (2025-10-01)

## 2.31.0 (2025-09-17)

## 2.30.0 (2025-09-03)

## 2.29.0 (2025-08-20)

## 2.28.0 (2025-08-07)

## 2.27.0 (2025-07-23)

## 2.26.0 (2025-06-25)

## 2.25.0 (2025-06-04)

## 2.24.0 (2025-05-22)

## 2.23.0 (2025-05-07)

## 2.22.0 (2025-04-11)

## 2.21.0 (2025-03-27)

## 2.20.0 (2025-03-13)

## 2.19.0 (2025-02-28)

## 2.18.0 (2025-02-12)

## 2.17.0 (2025-01-29)

## 2.16.0 (2025-01-15)

## 2.15.0 (2025-01-02)

## 2.14.0 (2024-12-11)

## 2.13.0 (2024-11-27)

## 2.12.0 (2024-11-16)

## 2.11.0 (2024-10-30)

## 2.10.0 (2024-10-16)

## 2.9.0 (2024-10-03)

## 2.8.0 (2024-09-19)

## 2.7.0 (2024-09-05)

## 2.6.0 (2024-08-21)

## 2.5.0 (2024-08-07)

## 2.4.0 (2024-07-24)

## 2.3.0 (2024-07-10)

### Bug Fixes

-   Fix getting param annotations for exported variables assigned to function expressions ([#tbd](https://github.com/WordPress/gutenberg/pull/tbd)).

## 2.2.0 (2024-06-26)

## 2.1.0 (2024-06-15)

## 2.0.0 (2024-05-31)

### Breaking Changes

-   Increase the minimum required Node.js version to v18.12.0 matching long-term support releases ([#31270](https://github.com/WordPress/gutenberg/pull/61930)). Learn more about [Node.js releases](https://nodejs.org/en/about/previous-releases).

## 1.67.0 (2024-05-16)

## 1.66.0 (2024-05-02)

## 1.65.0 (2024-04-19)

## 1.64.0 (2024-04-03)

## 1.63.0 (2024-03-21)

## 1.62.0 (2024-03-06)

## 1.61.0 (2024-02-21)

## 1.60.0 (2024-02-09)

## 1.59.0 (2024-01-24)

## 1.58.0 (2024-01-10)

## 1.57.0 (2023-12-13)

## 1.56.0 (2023-11-29)

## 1.55.0 (2023-11-16)

## 1.54.0 (2023-11-02)

## 1.53.0 (2023-10-18)

## 1.52.0 (2023-10-05)

## 1.51.0 (2023-09-20)

## 1.50.0 (2023-08-31)

## 1.49.0 (2023-08-16)

## 1.48.0 (2023-08-10)

## 1.47.0 (2023-07-20)

## 1.46.0 (2023-07-05)

## 1.45.0 (2023-06-23)

## 1.44.0 (2023-06-07)

## 1.43.0 (2023-05-24)

## 1.42.0 (2023-05-10)

## 1.41.0 (2023-04-26)

## 1.40.0 (2023-04-12)

## 1.39.0 (2023-03-29)

## 1.38.0 (2023-03-15)

## 1.37.0 (2023-03-01)

## 1.36.0 (2023-02-15)

## 1.35.0 (2023-02-01)

## 1.34.0 (2023-01-11)

## 1.33.0 (2023-01-02)

## 1.32.0 (2022-12-14)

## 1.31.0 (2022-11-16)

## 1.30.0 (2022-11-02)

## 1.29.0 (2022-10-19)

## 1.28.0 (2022-10-05)

## 1.27.0 (2022-09-21)

## 1.18.0 (2021-07-21)

### Bug Fixes

-   Fix getting param annotations for default exported functions ([#31603](https://github.com/WordPress/gutenberg/pull/31603)).

## 1.17.0 (2021-04-29)

### New Features

-   Add support for array and object destructured arguments in TypeScript documentation generation.
-   Add support for default arguments in TypeScript.
-   Add support for static non-function variable type extraction in TypeScript.

## 1.16.0 (2021-03-17)

-   Replace deprecated `doctrine` parser with simpler `comment-parser` to support a wider variety of types. This also de-normalizes types such that types will be transcribed exactly as they are declared in the doc comments.
-   Add support for TypeScript type annotations by using the TypeScript plugin for babel. This allows docgen to extract explicitly annotated types from exported functions and variables. It is _not_ able to consume inferred types.

## 1.7.0 (2020-02-04)

### Bug Fixes

-   The built-in Markdown formatter will output text indicating that the type is unknown if a type cannot be parsed. Previously, these would be output wrongly as the `null` type.

## 1.3.0 (2019-08-05)

### Bug Fixes

-   Docblocks with CRLF endings are now parsed correctly.

## 1.2.0 (2019-05-21)

### Enhancements

-   Docblocks including a `@private` tag will be omitted from the generated result.

### Internal

-   Remove unnecessary argument from an instance of `Array#pop`.

## 1.0.0 (2019-03-06)

-   Initial release
