<!-- Learn how to maintain this file at https://github.com/WordPress/gutenberg/tree/HEAD/packages#maintaining-changelogs. -->

## Unreleased

## 3.4.0-next.0 (2026-12-10)

### New Features

-   Add `ADMIN_CONTENT_BACKGROUND`, the background color that seeds a `ThemeProvider` for the content area of an admin app ([#87839](https://github.com/WordPress/gutenberg/pull/87839)).

### Internal

-   Move `@wordpress/private-apis` to development dependencies, since only Storybook stories use it ([#85897](https://github.com/WordPress/gutenberg/pull/85897)).

## 3.3.0 (2026-12-02)

### Bug Fixes

-   `getAdminThemeColors`: Darken the Modern, Fresh, and Midnight backgrounds, and the Fresh and Midnight primary colors, so the brand fill keeps a white label in the sidebar. Ectoplasm returns to Core's original purple sidebar, with a lime primary dark enough for white text ([#87673](https://github.com/WordPress/gutenberg/pull/87673)).
-   `getAdminThemeColors`: Adjust the Blue and Sunrise background colors so the admin sidebar matches the WordPress 7.1 Core color schemes again ([#87420](https://github.com/WordPress/gutenberg/pull/87420)).

### Internal

-   Update Storybook development dependencies to 10.6.8 ([#87255](https://github.com/WordPress/gutenberg/pull/87255)).
-   Update `vitest` development dependency to 5.1.1 ([#87254](https://github.com/WordPress/gutenberg/pull/87254)).

### Documentation

-   `Page`: Describe that `breadcrumbs` needs a `@wordpress/route` router and an `ariaLabel`, and set `ariaLabel` in the examples that have no title ([#87369](https://github.com/WordPress/gutenberg/pull/87369)).

## 3.2.0 (2026-11-18)

### Internal

-   Update the Storybook development dependencies to 10.6.6 ([#86507](https://github.com/WordPress/gutenberg/pull/86507)).
-   Update the Vitest development dependency to 5.1.0 ([#86509](https://github.com/WordPress/gutenberg/pull/86509)).

### Documentation

-   `Page`: Add descriptions for the component and all of its props ([#86615](https://github.com/WordPress/gutenberg/pull/86615)).

## 3.1.0 (2026-11-04)

### Bug Fixes

-   Generated CSS module class names now change whenever their CSS changes, so they differ from earlier versions. Two versions of the package loaded on the same page, such as one in WordPress Core and an older copy bundled in a plugin, no longer apply their styles to each other's elements ([#85900](https://github.com/WordPress/gutenberg/pull/85900)).

### Internal

-   Update the Vitest development dependency to 5.0.5 ([#86173](https://github.com/WordPress/gutenberg/pull/86173)).
-   Update Storybook development dependencies to 10.6.5 ([#86172](https://github.com/WordPress/gutenberg/pull/86172)).

## 3.0.0 (2026-10-20)

### Breaking Changes

-   Raise the minimum required Node.js version to `>=22.13.0`, for stable `require(esm)` support ([#84313](https://github.com/WordPress/gutenberg/pull/84313)).

## 2.12.0 (2026-10-07)

### Bug Fixes

-   Declare `react-dom` and `@types/react-dom` as peer dependencies, forwarding the peers of `@wordpress/element`, so strict package managers such as Yarn PnP can resolve them ([#83765](https://github.com/WordPress/gutenberg/pull/83765)).

### Internal

-   Export `ADMIN_THEME_COLORS` from its own module, without adding it to the package's exports, so tooling in the repository can read the bundled admin colour schemes instead of copying them ([#82425](https://github.com/WordPress/gutenberg/pull/82425)).

## 2.11.0 (2026-09-23)

## 2.10.0 (2026-09-10)

### Internal

-   Stop publishing the `src` directory to npm. The package's `exports` field only exposes the built artifacts, so the source files were unreachable by consumers and only inflated the package size ([#77285](https://github.com/WordPress/gutenberg/pull/77285)).

## 2.9.0 (2026-08-26)

### Bug Fixes

-   `getAdminThemeColors`: Fix the primary color of the Fresh scheme ([#81618](https://github.com/WordPress/gutenberg/pull/81618)).
-   `Page`: Truncate long titles with an ellipsis instead of overflowing the page horizontally ([#81954](https://github.com/WordPress/gutenberg/pull/81954)).

### New Features

-   `Page`: Add a `navigation` prop (`{ items, currentHref }`) and a `components.link` override for link-based navigation between sections, rendered in the page header ([#79746](https://github.com/WordPress/gutenberg/pull/79746)).

### Internal

-   Point tsconfig references at split dependencies' build projects. ([#81515](https://github.com/WordPress/gutenberg/pull/81515), [#81518](https://github.com/WordPress/gutenberg/pull/81518))
-   Split tsconfig into a build project and a default dev project so dev files are type checked without publishing their declarations. ([#81514](https://github.com/WordPress/gutenberg/pull/81514))

## 2.8.0 (2026-08-12)

### Bug Fixes

-   `Breadcrumbs`: reset the list item margin that wp-admin's `common.css` applies, which left the trail misaligned with the rest of the page header ([#81134](https://github.com/WordPress/gutenberg/pull/81134)).

### Internal

-   Remove obsolete dependency grouping comments as part of the repository-wide separator-free import migration. ([#81248](https://github.com/WordPress/gutenberg/pull/81248))

## 2.7.0 (2026-07-29)

## 2.6.0 (2026-07-14)

### Enhancements

-   Widen React peer dependency ranges to `^18 || ^19` to support both React 18 and React 19 environments ([#80024](https://github.com/WordPress/gutenberg/pull/80024)).

## 2.5.0 (2026-07-01)

## 2.4.0 (2026-06-24)

### Internal

-   Migrate off the removed `var(--wpds-dimension-base)` primitive token, adopting `--wpds-dimension-size-*` tokens ([#79254](https://github.com/WordPress/gutenberg/pull/79254)).

## 2.3.1 (2026-06-16)

## 2.3.0 (2026-06-10)

### Code Quality

-   Add missing `@types/react` dependency. [#78882](https://github.com/WordPress/gutenberg/pull/78882).

### Internal

-   Add `getAdminThemeColors`, which returns the primary and background colors of the active WordPress admin color scheme (for seeding a `ThemeProvider`) ([#78397](https://github.com/WordPress/gutenberg/pull/78397)).

## 2.2.0 (2026-05-27)

## 2.1.0 (2026-05-14)

### Bug Fixes

-   `Page`: Fix nested landmark in header. [#78001](https://github.com/WordPress/gutenberg/pull/78001)

## 2.0.0 (2026-04-29)

### Enhancements

-   `Page`: Keep the header row at a consistent height regardless of whether actions are present, and stop rendering an empty actions container when no actions are provided [#76683](https://github.com/WordPress/gutenberg/pull/76683).

### Breaking Changes

-   Change default `headingLevel` for the `Page` component's header from `2` to `1`, meaning from `h2` to `h1`. If you need to keep previous behaviour, use `<Page title="Example" headingLevel={ 2 }>` [#77617](https://github.com/WordPress/gutenberg/pull/77617)

### New Features

-   `Page`: Add `visual` prop to render a decorative-only icon or image alongside the header title or breadcrumbs. [#76469](https://github.com/WordPress/gutenberg/pull/76469)

### Breaking Changes

-   Convert styles to CSS modules with logical properties, removing previously exposed class names. [#77088](https://github.com/WordPress/gutenberg/pull/77088).

### Enhancements

-   Admin UI: use UI Text component in header. [#77372](https://github.com/WordPress/gutenberg/pull/77372)

## 1.12.0 (2026-04-15)

### Enhancements

-   Increase page header vertical padding. [#77152](https://github.com/WordPress/gutenberg/pull/77152)

### Internal

-   `Breadcrumbs`: Migrate from `@wordpress/components` to `Link`, `Stack`, and `Text` from `@wordpress/ui`. [#77012](https://github.com/WordPress/gutenberg/pull/77012)

## 1.11.0 (2026-04-01)

### Bug Fixes

-   `Breadcrumbs`: throw a runtime error when non-last items are missing a `to` prop [#76493](https://github.com/WordPress/gutenberg/pull/76493/)
-   Fix Page Header not rendering when only `actions` prop is provided. [#76695](https://github.com/WordPress/gutenberg/pull/76695)

## 1.10.0 (2026-03-18)

-   Update Title and Breadcrumbs font sizes. [#76452](https://github.com/WordPress/gutenberg/pull/76452)

## 1.9.0 (2026-03-04)

### Bug Fixes

-   Fix type mismatch between Page `title` (ReactNode) and NavigableRegion `ariaLabel` (string) by adding an optional `ariaLabel` prop to Page that falls back to `title` when it is a string. [#75899](https://github.com/WordPress/gutenberg/pull/75899/)

## 1.8.0 (2026-02-18)

### Enhancements

-   Apply `text-wrap: pretty` for more balanced text in Page component [#74907](https://github.com/WordPress/gutenberg/pull/74907)

## 1.7.0 (2026-01-29)

## 1.6.0 (2026-01-16)

## 1.4.0 (2025-11-26)

## 1.3.0 (2025-11-12)

## 1.2.0 (2025-10-29)

## 1.1.0 (2025-10-17)
