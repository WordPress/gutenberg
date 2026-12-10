<!-- Learn how to maintain this file at https://github.com/WordPress/gutenberg/tree/HEAD/packages#maintaining-changelogs. -->

## Unreleased

## 5.3.1-next.0 (2026-12-10)

### Bug Fixes

-   `isKeyboardEvent`: Match letter and digit shortcuts on non-Latin keyboard layouts, like Cyrillic, where `event.key` holds the localized character ([#83554](https://github.com/WordPress/gutenberg/pull/83554)).

## 5.3.0 (2026-12-02)

### Bug Fixes

-   `shortcutAriaLabel`: Add translated names for the Forward-slash, Backslash, Plus and Minus keys ([#85490](https://github.com/WordPress/gutenberg/pull/85490)).

## 5.2.0 (2026-11-18)

## 5.1.0 (2026-11-04)

## 5.0.0 (2026-10-20)

### Breaking Changes

-   Raise the minimum required Node.js version to `>=22.13.0`, for stable `require(esm)` support ([#84313](https://github.com/WordPress/gutenberg/pull/84313)).

## 4.57.0 (2026-10-07)

## 4.56.0 (2026-09-23)

### New Features

-   Add `keyboardShortcut`, a helper returning the values used to display and describe a keyboard shortcut (`displayShortcut`, `ariaKeyShortcut` and `label`) ([#82632](https://github.com/WordPress/gutenberg/pull/82632)).

## 4.55.0 (2026-09-10)

## 4.54.0 (2026-08-26)

### Internal

-   Split tsconfig into a build project and a default dev project so dev files are type checked without publishing their declarations. ([#81514](https://github.com/WordPress/gutenberg/pull/81514))

## 4.53.0 (2026-08-12)

### New Features

-   Add `withIgnoreIMEEvents`, a helper that wraps a keydown handler so it ignores events fired during an IME composition. Previously a private API of `@wordpress/components` ([#81343](https://github.com/WordPress/gutenberg/pull/81343)).
## 4.52.0 (2026-07-29)

## 4.51.0 (2026-07-14)

### Enhancements

-   Widen React peer dependency ranges to `^18 || ^19` to support both React 18 and React 19 environments ([#80024](https://github.com/WordPress/gutenberg/pull/80024)).

## 4.50.0 (2026-07-01)

## 4.49.0 (2026-06-24)

## 4.48.1 (2026-06-16)

## 4.48.0 (2026-06-10)

### Code Quality

-   Add missing `@types/react` dependency. [#78882](https://github.com/WordPress/gutenberg/pull/78882).

### Documentation

-   Fix documentation typos ([#78686](https://github.com/WordPress/gutenberg/pull/78686)).

## 4.47.0 (2026-05-27)

## 4.46.0 (2026-05-14)

## 4.45.0 (2026-04-29)

## 4.44.0 (2026-04-15)

## 4.43.0 (2026-04-01)

## 4.42.0 (2026-03-18)

## 4.41.0 (2026-03-04)

## 4.40.0 (2026-02-18)

## 4.39.0 (2026-01-29)

## 4.38.0 (2026-01-16)

### New features

-   Add new `ariaKeyShortcut` function ([#74205](https://github.com/WordPress/gutenberg/pull/74205)).

## 4.36.0 (2025-11-26)

## 4.35.0 (2025-11-12)

## 4.34.0 (2025-10-29)

## 4.33.0 (2025-10-17)

## 4.32.0 (2025-10-01)

## 4.31.0 (2025-09-17)

## 4.30.0 (2025-09-03)

## 4.29.0 (2025-08-20)

## 4.28.0 (2025-08-07)

## 4.27.0 (2025-07-23)

## 4.26.0 (2025-06-25)

## 4.25.0 (2025-06-04)

## 4.24.0 (2025-05-22)

## 4.23.0 (2025-05-07)

## 4.22.0 (2025-04-11)

## 4.21.0 (2025-03-27)

## 4.20.0 (2025-03-13)

## 4.19.0 (2025-02-28)

## 4.18.0 (2025-02-12)

## 4.17.0 (2025-01-29)

## 4.16.0 (2025-01-15)

## 4.15.0 (2025-01-02)

## 4.14.0 (2024-12-11)

## 4.13.0 (2024-11-27)

## 4.12.0 (2024-11-16)

## 4.11.0 (2024-10-30)

## 4.10.0 (2024-10-16)

## 4.9.0 (2024-10-03)

## 4.8.0 (2024-09-19)

## 4.7.0 (2024-09-05)

## 4.6.0 (2024-08-21)

## 4.5.0 (2024-08-07)

## 4.4.0 (2024-07-24)

## 4.3.0 (2024-07-10)

## 4.2.0 (2024-06-26)

## 4.1.0 (2024-06-15)

## 4.0.0 (2024-05-31)

### Breaking Changes

-   Increase the minimum required Node.js version to v18.12.0 matching long-term support releases ([#31270](https://github.com/WordPress/gutenberg/pull/61930)). Learn more about [Node.js releases](https://nodejs.org/en/about/previous-releases).

## 3.58.0 (2024-05-16)

## 3.57.0 (2024-05-02)

## 3.56.0 (2024-04-19)

## 3.55.0 (2024-04-03)

## 3.54.0 (2024-03-21)

## 3.53.0 (2024-03-06)

## 3.52.0 (2024-02-21)

## 3.51.0 (2024-02-09)

## 3.50.0 (2024-01-24)

## 3.49.0 (2024-01-10)

## 3.48.0 (2023-12-13)

## 3.47.0 (2023-11-29)

## 3.46.0 (2023-11-16)

## 3.45.0 (2023-11-02)

## 3.44.0 (2023-10-18)

## 3.43.0 (2023-10-05)

## 3.42.0 (2023-09-20)

## 3.41.0 (2023-08-31)

## 3.40.0 (2023-08-16)

## 3.39.0 (2023-08-10)

## 3.38.0 (2023-07-20)

## 3.37.0 (2023-07-05)

## 3.36.0 (2023-06-23)

## 3.35.0 (2023-06-07)

## 3.34.0 (2023-05-24)

## 3.33.0 (2023-05-10)

## 3.32.0 (2023-04-26)

## 3.31.0 (2023-04-12)

## 3.30.0 (2023-03-29)

## 3.29.0 (2023-03-15)

## 3.28.0 (2023-03-01)

## 3.27.0 (2023-02-15)

## 3.26.0 (2023-02-01)

## 3.25.0 (2023-01-11)

## 3.24.0 (2023-01-02)

## 3.23.0 (2022-12-14)

## 3.22.0 (2022-11-16)

## 3.21.0 (2022-11-02)

## 3.20.0 (2022-10-19)

## 3.19.0 (2022-10-05)

## 3.18.0 (2022-09-21)

## 3.17.0 (2022-09-13)

## 3.16.0 (2022-08-24)

## 3.15.0 (2022-08-10)

## 3.14.0 (2022-07-27)

## 3.13.0 (2022-07-13)

## 3.12.0 (2022-06-29)

## 3.11.0 (2022-06-15)

## 3.10.0 (2022-06-01)

## 3.9.0 (2022-05-18)

## 3.8.0 (2022-05-04)

## 3.7.0 (2022-04-21)

## 3.6.0 (2022-04-08)

## 3.5.0 (2022-03-23)

## 3.4.0 (2022-03-11)

## 3.3.0 (2022-01-27)

## 3.2.0 (2021-07-21)

## 3.1.0 (2021-05-20)

## 3.0.0 (2021-05-14)

### Breaking Changes

-   Drop support for Internet Explorer 11 ([#31110](https://github.com/WordPress/gutenberg/pull/31110)). Learn more at https://make.wordpress.org/core/2021/04/22/ie-11-support-phase-out-plan/.
-   Increase the minimum Node.js version to v12 matching Long Term Support releases ([#31270](https://github.com/WordPress/gutenberg/pull/31270)). Learn more at https://nodejs.org/en/about/releases/.

## 2.19.0 (2021-03-17)

## 2.18.0 (2021-01-05)

### Enhancements

-   Include TypeScript type declarations ([#19520](https://github.com/WordPress/gutenberg/pull/19520))

## 2.12.0 (2020-04-30)

### Bug Fixes

-   `isKeyboardEvent` now tests expected modifiers as an exclusive set, fixing an issue where additional modifiers would wrongly report as satisfying a test for a subset of those modifiers [#20733](https://github.com/WordPress/gutenberg/pull/20733).

## 2.0.5 (2018-11-21)

## 2.0.4 (2018-11-20)

## 2.0.3 (2018-10-30)

## 2.0.0 (2018-09-05)

### Breaking Changes

-   Change how required built-ins are polyfilled with Babel 7 ([#9171](https://github.com/WordPress/gutenberg/pull/9171)). If you're using an environment that has limited or no support for ES2015+ such as lower versions of IE then using [core-js](https://github.com/zloirock/core-js) or [@babel/polyfill](https://babeljs.io/docs/en/next/babel-polyfill) will add support for these methods.
