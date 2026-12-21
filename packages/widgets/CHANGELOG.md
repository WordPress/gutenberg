<!-- Learn how to maintain this file at https://github.com/WordPress/gutenberg/tree/HEAD/packages#maintaining-changelogs. -->

## Unreleased

### Enhancements

-   Legacy Widget and Widget Group: Render the placeholders in shadow DOM with the styles of the admin page, so theme styles no longer apply to them ([#33494](https://github.com/WordPress/gutenberg/pull/33494)).

## 5.4.0 (2026-12-16)

### Enhancements

-   Legacy Widget: Show "Loading preview…" next to the spinner while the widget preview loads ([#70517](https://github.com/WordPress/gutenberg/pull/70517)).

## 5.3.0 (2026-12-02)

### New Features

-   Include TypeScript type declarations ([#87197](https://github.com/WordPress/gutenberg/pull/87197)).

## 5.2.0 (2026-11-18)

### Bug Fixes

-   Legacy widget: Render nothing for an `instance` attribute whose `encoded` value is an array, rather than throwing a `TypeError` on PHP 8, and render nothing when `encoded` contains characters outside the base64 alphabet, which were previously skipped ([#86460](https://github.com/WordPress/gutenberg/pull/86460)).

## 5.1.0 (2026-11-04)

### Bug Fixes

-   Legacy widget: Show "Select widget" in the widget type select instead of the `Select` placeholder ([#85172](https://github.com/WordPress/gutenberg/pull/85172)).

## 5.0.0 (2026-10-20)

### Breaking Changes

-   Raise the minimum required Node.js version to `>=22.13.0`, for stable `require(esm)` support ([#84313](https://github.com/WordPress/gutenberg/pull/84313)).

### Enhancements

-   Legacy widget: Migrate widget type selection to `@wordpress/ui` `SelectControl` ([#84345](https://github.com/WordPress/gutenberg/pull/84345)).

## 4.57.0 (2026-10-07)

## 4.56.0 (2026-09-23)

## 4.55.0 (2026-09-10)

### Internal

-   Use the `.jsx` extension for JavaScript source files that contain JSX ([#80990](https://github.com/WordPress/gutenberg/pull/80990)).

## 4.54.0 (2026-08-26)

## 4.53.0 (2026-08-12)


## 4.52.0 (2026-07-29)

## 4.51.0 (2026-07-14)

### Enhancements

-   Use the emphasis font-weight token for UI emphasis ([#80093](https://github.com/WordPress/gutenberg/pull/80093)).
-   Widen React peer dependency ranges to `^18 || ^19` to support both React 18 and React 19 environments ([#80024](https://github.com/WordPress/gutenberg/pull/80024)).

## 4.50.0 (2026-07-01)

## 4.49.0 (2026-06-24)

## 4.48.1 (2026-06-16)

## 4.48.0 (2026-06-10)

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

## 3.35.0 (2024-05-16)

### Internal

-   Replaced `classnames` package with the faster and smaller `clsx` package ([#61138](https://github.com/WordPress/gutenberg/pull/61138)).

## 3.34.0 (2024-05-02)

## 3.33.0 (2024-04-19)

## 3.32.0 (2024-04-03)

## 3.31.0 (2024-03-21)

## 3.30.0 (2024-03-06)

## 3.29.0 (2024-02-21)

## 3.28.0 (2024-02-09)

## 3.27.0 (2024-01-24)

## 3.26.0 (2024-01-10)

## 3.25.0 (2023-12-13)

## 3.24.0 (2023-11-29)

## 3.23.0 (2023-11-16)

## 3.22.0 (2023-11-02)

## 3.21.0 (2023-10-18)

## 3.20.0 (2023-10-05)

## 3.19.0 (2023-09-20)

## 3.18.0 (2023-08-31)

## 3.17.0 (2023-08-16)

## 3.16.0 (2023-08-10)

## 3.15.0 (2023-07-20)

## 3.14.0 (2023-07-05)

## 3.13.0 (2023-06-23)

## 3.12.0 (2023-06-07)

## 3.11.0 (2023-05-24)

## 3.10.0 (2023-05-10)

## 3.9.0 (2023-04-26)

## 3.8.0 (2023-04-12)

## 3.7.0 (2023-03-29)

## 3.6.0 (2023-03-15)

## 3.5.0 (2023-03-01)

## 3.4.0 (2023-02-15)

## 3.3.0 (2023-02-01)

## 3.2.0 (2023-01-11)

## 3.1.0 (2023-01-02)

## 3.0.0 (2022-12-14)

### Breaking Changes

-   Updated dependencies to require React 18 ([45235](https://github.com/WordPress/gutenberg/pull/45235))

## 2.20.0 (2022-11-16)

## 2.19.0 (2022-11-02)

## 2.18.0 (2022-10-19)

## 2.17.0 (2022-10-05)

## 2.16.0 (2022-09-21)

## 2.15.0 (2022-09-13)

## 2.14.0 (2022-08-24)

## 2.13.0 (2022-08-10)

## 2.12.0 (2022-07-27)

## 2.11.0 (2022-07-13)

## 2.10.0 (2022-06-29)

## 2.9.0 (2022-06-15)

## 2.8.0 (2022-06-01)

## 2.7.0 (2022-05-18)

## 2.6.0 (2022-05-04)

## 2.5.0 (2022-04-21)

## 2.4.0 (2022-04-08)

## 2.3.0 (2022-03-23)

## 2.2.0 (2022-03-11)

## 2.1.1 (2022-02-10)

### Bug Fixes

-   Removed unused `@wordpress/url` dependency ([#38388](https://github.com/WordPress/gutenberg/pull/38388)).

## 2.1.0 (2022-01-27)

## 2.0.0 (2021-07-29)

### Breaking Changes

-   Upgraded React components to work with v17.0 ([#29118](https://github.com/WordPress/gutenberg/pull/29118)). There are no new features in React v17.0 as explained in the [blog post](https://reactjs.org/blog/2020/10/20/react-v17.html).

## 1.2.0 (2021-07-21)

## 1.1.0 (2021-05-20)

Initial release.
