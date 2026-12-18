<!-- Learn how to maintain this file at https://github.com/WordPress/gutenberg/tree/HEAD/packages#maintaining-changelogs. -->

## Unreleased

### Internal

-   Document `@wordpress/views` allowlist retention for backwards compatibility with older published versions ([#86116](https://github.com/WordPress/gutenberg/pull/86116)).

## 3.4.0 (2026-12-16)

## 3.3.0 (2026-12-02)

### Internal

-   Add `@wordpress/dom` to the list of core modules allowed to use private APIs ([#87406](https://github.com/WordPress/gutenberg/pull/87406)).
-   Update `vitest` development dependency to 5.1.1 ([#87254](https://github.com/WordPress/gutenberg/pull/87254)).

## 3.2.0 (2026-11-18)

### Internal

-   Update the Vitest development dependency to 5.1.0 ([#86509](https://github.com/WordPress/gutenberg/pull/86509)).

## 3.1.0 (2026-11-04)

### Internal

-   Update the Vitest development dependency to 5.0.5 ([#86173](https://github.com/WordPress/gutenberg/pull/86173)).

## 3.0.0 (2026-10-20)

### Breaking Changes

-   Raise the minimum required Node.js version to `>=22.13.0`, for stable `require(esm)` support ([#84313](https://github.com/WordPress/gutenberg/pull/84313)).

### Internal

-   Allow `@wordpress/core-fields` to use private APIs: the fields it registers on the server read private selectors of `@wordpress/core-data` (`getTemplateId`, `getHomePage`, and `getPostsPageId`) and private components of `@wordpress/media-utils` (`MediaEdit` and `MediaEditControl`) ([#84696](https://github.com/WordPress/gutenberg/pull/84696)).
-   Add `@wordpress/core-actions` to the list of core modules allowed to use private APIs ([#84643](https://github.com/WordPress/gutenberg/pull/84643)).
-   Add `@wordpress/notices` to the list of core modules allowed to use private APIs ([#84656](https://github.com/WordPress/gutenberg/pull/84656)).
-   Convert the tests to TypeScript, and split tsconfig into a build project and a default dev project so the tests are type checked without publishing their declarations ([#84901](https://github.com/WordPress/gutenberg/pull/84901)).

## 2.0.0 (2026-10-07)

### Breaking Changes

-   Upgrade React to v19 ([#83941](https://github.com/WordPress/gutenberg/pull/83941)).

### Internal

-   Keep `@wordpress/sync` in the list of core modules allowed to use private APIs for backward compatibility only. The package no longer uses private APIs, but copies published to npm before that change opt in at module load, so a plugin bundling one of those copies would throw at load time without this entry ([#81999](https://github.com/WordPress/gutenberg/pull/81999)).

## 1.56.0 (2026-09-23)

## 1.55.0 (2026-09-10)

### Bug fixes

-   Restore `@wordpress/dataviews` in the list of core modules allowed to use private APIs. DataViews copies published to npm before the private API cleanup opt in at module load, so plugin bundles embedding them throw without the entry. [#82221](https://github.com/WordPress/gutenberg/pull/82221)

## 1.54.0 (2026-08-26)

### Internal

-   Remove `@wordpress/dataviews` from the list of core modules using private APIs, since importing private APIs is no longer allowed in the package. [#81478](https://github.com/WordPress/gutenberg/pull/81478)

## 1.53.0 (2026-08-12)

### Internal

-   Remove `@wordpress/content-types` from the list of core modules using private APIs, as part of removing the content types experiment. [#81340](https://github.com/WordPress/gutenberg/pull/81340)

## 1.52.0 (2026-07-29)

## 1.51.0 (2026-07-14)

### Enhancements

- Allow `@wordpress/global-styles-engine` to opt in to private APIs. ([#79104](https://github.com/WordPress/gutenberg/pull/79104))

## 1.50.0 (2026-07-01)

## 1.49.0 (2026-06-24)

## 1.48.1 (2026-06-16)

## 1.48.0 (2026-06-10)

### Enhancements

- Allow `@wordpress/storybook` to opt in to private APIs. ([#78814](https://github.com/WordPress/gutenberg/pull/78814))

## 1.47.0 (2026-05-27)

## 1.46.0 (2026-05-14)

## 1.45.0 (2026-04-29)

## 1.44.0 (2026-04-15)

## 1.43.0 (2026-04-01)

## 1.42.0 (2026-03-18)

## 1.41.0 (2026-03-04)

## 1.40.0 (2026-02-18)

## 1.39.0 (2026-01-29)

## 1.38.0 (2026-01-16)

## 1.36.0 (2025-11-26)

## 1.35.0 (2025-11-12)

## 1.34.0 (2025-10-29)

## 1.33.0 (2025-10-17)

## 1.32.0 (2025-10-01)

## 1.31.0 (2025-09-17)

## 1.30.0 (2025-09-03)

## 1.29.0 (2025-08-20)

## 1.28.0 (2025-08-07)

## 1.27.0 (2025-07-23)

## 1.26.0 (2025-06-25)

## 1.25.0 (2025-06-04)

## 1.24.0 (2025-05-22)

## 1.23.0 (2025-05-07)

## 1.22.0 (2025-04-11)

## 1.21.0 (2025-03-27)

## 1.20.0 (2025-03-13)

## 1.19.0 (2025-02-28)

## 1.18.0 (2025-02-12)

## 1.17.0 (2025-01-29)

## 1.16.0 (2025-01-15)

## 1.15.0 (2025-01-02)

## 1.14.0 (2024-12-11)

## 1.13.0 (2024-11-27)

## 1.12.0 (2024-11-16)

## 1.11.0 (2024-10-30)

## 1.10.0 (2024-10-16)

## 1.9.0 (2024-10-03)

## 1.8.0 (2024-09-19)

## 1.7.0 (2024-09-05)

## 1.6.0 (2024-08-21)

## 1.5.0 (2024-08-07)

## 1.4.0 (2024-07-24)

## 1.3.0 (2024-07-10)

## 1.2.0 (2024-06-26)

## 1.1.0 (2024-06-15)

## 1.0.0 (2024-05-31)

### Breaking Changes

-   Variables like `process.env.IS_GUTENBERG_PLUGIN` have been replaced by `globalThis.IS_GUTENBERG_PLUGIN`. Build systems using `process.env` should be updated ([#61486](https://github.com/WordPress/gutenberg/pull/61486)).
-   Increase the minimum required Node.js version to v18.12.0 matching long-term support releases ([#31270](https://github.com/WordPress/gutenberg/pull/61930)). Learn more about [Node.js releases](https://nodejs.org/en/about/previous-releases).

## 0.40.0 (2024-05-16)

## 0.39.0 (2024-05-02)

## 0.38.0 (2024-04-19)

## 0.37.0 (2024-04-03)

## 0.36.0 (2024-03-21)

## 0.35.0 (2024-03-06)

## 0.34.0 (2024-02-21)

## 0.33.0 (2024-02-09)

## 0.32.0 (2024-01-24)

## 0.31.0 (2024-01-10)

## 0.30.0 (2023-12-13)

## 0.29.0 (2023-11-29)

## 0.28.0 (2023-11-16)

## 0.27.0 (2023-11-02)

## 0.26.0 (2023-10-18)

## 0.25.0 (2023-10-05)

## 0.24.0 (2023-09-20)

## 0.23.0 (2023-08-31)

## 0.22.0 (2023-08-16)

## 0.21.0 (2023-08-10)

## 0.20.0 (2023-07-20)

## 0.19.0 (2023-07-05)

## 0.18.0 (2023-06-23)

## 0.17.0 (2023-06-07)

## 0.16.0 (2023-05-24)

## 0.15.0 (2023-05-10)

## 0.14.0 (2023-04-26)

## 0.13.0 (2023-04-12)

## 0.12.0 (2023-03-29)

## 0.11.0 (2023-03-15)

## 0.10.0 (2023-03-01)

## 0.9.0 (2023-02-15)

## 0.8.0 (2023-02-01)

## 0.7.0 (2023-01-11)

## 0.6.0 (2023-01-02)

## 0.5.0 (2022-12-14)

## 0.4.0 (2022-11-16)

## 0.3.0 (2022-11-02)

## 0.2.0 (2022-10-19)

## 0.1.0 (2022-10-05)

– Package created.
