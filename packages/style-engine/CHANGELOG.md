<!-- Learn how to maintain this file at https://github.com/WordPress/gutenberg/tree/HEAD/packages#maintaining-changelogs. -->

## Unreleased

### New Features

-   Add `typography.textDecorationColor`, `typography.textDecorationStyle`, `typography.textDecorationThickness` and `typography.textUnderlineOffset` style rules that generate the matching CSS properties ([#89194](https://github.com/WordPress/gutenberg/pull/89194)).

### Bug Fixes

-   PHP style engine: leave out a declaration whose value contains a curly brace ([#89040](https://github.com/WordPress/gutenberg/pull/89040)).

## 3.4.0 (2026-12-16)

## 3.3.0 (2026-12-02)

### New Features

-   Add `transform.rotate`, which outputs the individual `rotate` property for a single angle and nothing for any other value ([#86240](https://github.com/WordPress/gutenberg/pull/86240)).
-   Add `transform.translate`, which outputs a `--wp--style--translate-x` or `--wp--style--translate-y` custom property for each `x` or `y` length or percentage, and `translate: var(--wp--style--translate-x, 0) var(--wp--style--translate-y, 0)`. Any other value outputs nothing ([#86282](https://github.com/WordPress/gutenberg/pull/86282)).
-   Add `transform.scale`, which outputs the individual `scale` property for a single non-negative number or percentage, and nothing for any other value ([#86727](https://github.com/WordPress/gutenberg/pull/86727)).

## 3.2.0 (2026-11-18)

### New Features

-   Add a `typography.textWrap` style rule that generates `text-wrap` ([#84063](https://github.com/WordPress/gutenberg/pull/84063)).

### Bug Fixes

-   PHP style engine: add `has-background` for a background image, and leave it out for a gradient clipped to the text, matching the background block support ([#86244](https://github.com/WordPress/gutenberg/pull/86244)).
-   Add the `background.backgroundAttachment`, `outline`, `shadow` and `typography.textIndent` styles the engine already generates to the `Style` type ([#85097](https://github.com/WordPress/gutenberg/pull/85097)).

### Internal

-   Convert the tests to TypeScript ([#85205](https://github.com/WordPress/gutenberg/pull/85205)).

## 3.1.0 (2026-11-04)

## 3.0.0 (2026-10-20)

### Breaking Changes

-   Raise the minimum required Node.js version to `>=22.13.0`, for stable `require(esm)` support ([#84313](https://github.com/WordPress/gutenberg/pull/84313)).

### New Features

-   Export `VALID_BACKGROUND_CLIP_VALUES`, the values `background-clip` accepts, so consumers stop keeping their own copy ([#77142](https://github.com/WordPress/gutenberg/pull/77142)).

## 2.57.0 (2026-10-07)

### New Features

-   Add a `background.backgroundClip` style rule that generates `background-clip`, along with the `-webkit-background-clip` and `-webkit-text-fill-color` declarations needed for the text clipping case ([#77141](https://github.com/WordPress/gutenberg/pull/77141)).

## 2.56.0 (2026-09-23)

### New Features

-   Add text shadow preset support ([#79584](https://github.com/WordPress/gutenberg/pull/79584)).

## 2.55.0 (2026-09-10)

## 2.54.0 (2026-08-26)

## 2.53.0 (2026-08-12)

## 2.52.0 (2026-07-29)

## 2.51.0 (2026-07-14)

### Enhancements

-   Widen React peer dependency ranges to `^18 || ^19` to support both React 18 and React 19 environments ([#80024](https://github.com/WordPress/gutenberg/pull/80024)).

## 2.50.0 (2026-07-01)

## 2.49.0 (2026-06-24)

### Enhancements

-   Export the `Style`, `StyleOptions`, and `GeneratedCSSRule` TypeScript types so that consumers of the public API can type their usage of `compileCSS` and `getCSSRules`.

## 2.48.1 (2026-06-16)

## 2.48.0 (2026-06-10)

### Code Quality

-   Add missing `@types/react` dependency. [#78882](https://github.com/WordPress/gutenberg/pull/78882).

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

### New Features

-   Style engine: export util to compile CSS custom var from preset string. ([#64490](https://github.com/WordPress/gutenberg/pull/64490))

## 2.5.0 (2024-08-07)

## 2.4.0 (2024-07-24)

## 2.3.0 (2024-07-10)

## 2.2.0 (2024-06-26)

## 2.1.0 (2024-06-15)

## 2.0.0 (2024-05-31)

### Breaking Changes

-   Increase the minimum required Node.js version to v18.12.0 matching long-term support releases ([#31270](https://github.com/WordPress/gutenberg/pull/61930)). Learn more about [Node.js releases](https://nodejs.org/en/about/previous-releases).

## 1.41.0 (2024-05-16)

## 1.40.0 (2024-05-02)

## 1.39.0 (2024-04-19)

## 1.38.0 (2024-04-03)

## 1.37.0 (2024-03-21)

## 1.36.0 (2024-03-06)

## 1.35.0 (2024-02-21)

## 1.34.0 (2024-02-09)

## 1.33.0 (2024-01-24)

## 1.32.0 (2024-01-10)

## 1.31.0 (2023-12-13)

## 1.30.0 (2023-11-29)

## 1.29.0 (2023-11-16)

## 1.28.0 (2023-11-02)

## 1.27.0 (2023-10-18)

## 1.26.0 (2023-10-05)

## 1.25.0 (2023-09-20)

## 1.24.0 (2023-08-31)

## 1.23.0 (2023-08-16)

## 1.22.0 (2023-08-10)

### Bug Fixes

-   Style engine: switch off optimize by default [#53085](https://github.com/WordPress/gutenberg/pull/53085).

## 1.21.0 (2023-07-20)

## 1.20.0 (2023-07-05)

## 1.19.0 (2023-06-23)

## 1.18.0 (2023-06-07)

## 1.17.0 (2023-05-24)

## 1.16.0 (2023-05-10)

## 1.15.0 (2023-04-26)

## 1.14.0 (2023-04-12)

## 1.13.0 (2023-03-29)

## 1.12.0 (2023-03-15)

## 1.11.0 (2023-03-01)

## 1.10.0 (2023-02-15)

## 1.9.0 (2023-02-01)

## 1.8.0 (2023-01-11)

## 1.7.0 (2023-01-02)

## 1.6.0 (2022-12-14)

## 1.5.0 (2022-11-16)

## 1.4.0 (2022-11-02)

## 1.3.0 (2022-10-19)

### Internal

-   Style Engine: move PHP unit tests to Gutenberg [#44722](https://github.com/WordPress/gutenberg/pull/44722)

## 1.2.0 (2022-10-05)

### Internal

-   Script loader: remove 6.1 wp actions ([#44519](https://github.com/WordPress/gutenberg/pull/44519))

## 1.1.0 (2022-09-21)

### Enhancements

-   Allow for prettified output ([#42909](https://github.com/WordPress/gutenberg/pull/42909)).
-   Enqueue block supports styles in Gutenberg ([#42880](https://github.com/WordPress/gutenberg/pull/42880)).

### Internal

-   Move backend scripts to package ([#39736](https://github.com/WordPress/gutenberg/pull/39736)).
-   Updating docs, formatting, and separating global functions from the main class file ([#43840](https://github.com/WordPress/gutenberg/pull/43840)).

### New Features

-   Add a WP_Style_Engine_Processor object ([#42463](https://github.com/WordPress/gutenberg/pull/42463)).
-   Add a WP_Style_Engine_CSS_Declarations object ([#42043](https://github.com/WordPress/gutenberg/pull/42043)).
-   Add Rules and Store objects ([#42222](https://github.com/WordPress/gutenberg/pull/42222)).
-   Add elements styles support ([#41732](https://github.com/WordPress/gutenberg/pull/41732)) and ([#40987](https://github.com/WordPress/gutenberg/pull/40987)).
-   Add typography and color support ([#40665](https://github.com/WordPress/gutenberg/pull/40987)) and ([#40332](https://github.com/WordPress/gutenberg/pull/40332)).
-   Add border support ([#41803](https://github.com/WordPress/gutenberg/pull/40332)) and ([#40531](https://github.com/WordPress/gutenberg/pull/40531)).
-   Add margin support to frontend ([#39790](https://github.com/WordPress/gutenberg/pull/39790)).
-   Add basic block supports to backend ([#39446](https://github.com/WordPress/gutenberg/pull/39446)).
-   Added initial version of the style engine ([#37978](https://github.com/WordPress/gutenberg/pull/37978)).
-   Include `@wordpress/style-engine` on the list of external dependencies to allow using `wp.styleEngine` global with WordPress 6.1 and beyond ([#43840](https://github.com/WordPress/gutenberg/pull/43840)).
