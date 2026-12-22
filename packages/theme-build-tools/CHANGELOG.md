<!-- Learn how to maintain this file at https://github.com/WordPress/gutenberg/tree/HEAD/packages#maintaining-changelogs. -->

## Unreleased

### Bug Fixes

-   Lightning CSS plugin: Keep a token's own fallback when another token falls back to it ([#82294](https://github.com/WordPress/gutenberg/pull/82294)).

## 1.3.0 (2026-12-16)

### Enhancements

-   Support Stylelint 18 in the design token Stylelint plugins by widening the optional `stylelint` peer dependency to `^16 || ^17 || ^18` ([#87149](https://github.com/WordPress/gutenberg/pull/87149)).

## 1.2.0 (2026-12-02)

### Internal

-   Update `@types/node` development dependency to 24.19.2 ([#87251](https://github.com/WordPress/gutenberg/pull/87251)).
-   Update `vitest` development dependency to 5.1.1 ([#87254](https://github.com/WordPress/gutenberg/pull/87254)).

## 1.1.0 (2026-11-18)

### Bug Fixes

-   Parse CSS `var()` references for PostCSS fallback injection and Stylelint validation, avoiding false positives in strings and URLs ([#83766](https://github.com/WordPress/gutenberg/pull/83766)).

### Internal

-   Update the PostCSS development dependency to `^8.5.33` ([#86899](https://github.com/WordPress/gutenberg/pull/86899)).
-   Update the Vite development dependency to 8.3.8 ([#86888](https://github.com/WordPress/gutenberg/pull/86888)).
-   Widen the `@wordpress/theme` peer dependency range to include 5.x ([#86720](https://github.com/WordPress/gutenberg/pull/86720)).
-   Update the Vite development dependency to 8.3.6 ([#86500](https://github.com/WordPress/gutenberg/pull/86500)).
-   Update the Vitest development dependency to 5.1.0 ([#86509](https://github.com/WordPress/gutenberg/pull/86509)).

## 1.0.0 (2026-11-04)

-   Initial release, with the build and Stylelint plugins moved from `@wordpress/theme` ([#83568](https://github.com/WordPress/gutenberg/pull/83568), [#85388](https://github.com/WordPress/gutenberg/pull/85388)).
-   Update the Vite development dependency to 8.3.5 for build plugin tests ([#85739](https://github.com/WordPress/gutenberg/pull/85739)).

### Internal

-   Update the Vitest development dependency to 5.0.5 ([#86173](https://github.com/WordPress/gutenberg/pull/86173)).
