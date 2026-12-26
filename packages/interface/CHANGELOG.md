<!-- Learn how to maintain this file at https://github.com/WordPress/gutenberg/tree/HEAD/packages#maintaining-changelogs. -->

## Unreleased

### Enhancements

-   `ComplementaryArea`: Use the `--wpds-color-foreground-content-neutral-strong` token for headings ([#88926](https://github.com/WordPress/gutenberg/pull/88926)).

## 11.4.0 (2026-12-16)

### Bug Fixes

-   `ComplementaryArea`: Move focus into the area when it is opened with a button that controls it, such as its toggle in the header, so keyboard users don't have to tab through the rest of the editor to reach it ([#88498](https://github.com/WordPress/gutenberg/pull/88498)).
-   InterfaceSkeleton: Slide the secondary sidebar in from the right edge in RTL languages, instead of jumping onto the canvas first ([#86553](https://github.com/WordPress/gutenberg/pull/86553)).
-   InterfaceSkeleton: Draw the dividers around the header and sidebars as borders, so they no longer cover the edge of the editor canvas, such as the top and right sides of a selected block's outline ([#88287](https://github.com/WordPress/gutenberg/pull/88287)).

## 11.3.0 (2026-12-02)

### Enhancements

-   Use theme colors for the header, footer, and sidebar surfaces, text, and dividers ([#87426](https://github.com/WordPress/gutenberg/pull/87426)).

### Bug Fixes

-   `InterfaceSkeleton`: Keep the open save panel visible when the window loses focus. ([#87519](https://github.com/WordPress/gutenberg/pull/87519)).

### Internal

-   Update `vitest` development dependency to 5.1.1 ([#87254](https://github.com/WordPress/gutenberg/pull/87254)).

## 11.2.0 (2026-11-18)

### Internal

-   Update the Vitest development dependency to 5.1.0 ([#86509](https://github.com/WordPress/gutenberg/pull/86509)).

## 11.1.0 (2026-11-04)

### Internal

-   Update the Vitest development dependency to 5.0.5 ([#86173](https://github.com/WordPress/gutenberg/pull/86173)).

## 11.0.0 (2026-10-20)

### Breaking Changes

-   Raise the minimum required Node.js version to `>=22.13.0`, for stable `require(esm)` support ([#84313](https://github.com/WordPress/gutenberg/pull/84313)).

### Internal

-   Remove misplaced block breadcrumb styles ([#84295](https://github.com/WordPress/gutenberg/pull/84295)).

## 10.3.0 (2026-10-07)

## 10.2.0 (2026-09-23)

### Enhancements

-   The package now bundles TypeScript types ([#82753](https://github.com/WordPress/gutenberg/pull/82753)).

## 10.1.0 (2026-09-10)

### Internal

-   `ComplementaryAreaMoreMenuItem`: Stop passing a `selectedIcon`. The component the item renders as shows the selection ([#81564](https://github.com/WordPress/gutenberg/pull/81564)).
-   Remove unused dependency `@wordpress/a11y` ([#82103](https://github.com/WordPress/gutenberg/pull/82103)).
-   Use the `.jsx` extension for JavaScript source files that contain JSX ([#80990](https://github.com/WordPress/gutenberg/pull/80990)).

## 10.0.0 (2026-08-26)

### Breaking Changes

-   `ActionItem`: `as` now defaults to `MenuItem` instead of `Button` ([#81507](https://github.com/WordPress/gutenberg/pull/81507)).
-   `ActionItem.Slot`: Remove the `bubblesVirtually` prop ([#81507](https://github.com/WordPress/gutenberg/pull/81507)).

## 9.38.0 (2026-08-12)

### Enhancements

-   `ComplementaryArea`: Add a `render` prop to replace the default container element with a given React element ([#81054](https://github.com/WordPress/gutenberg/pull/81054)).

### Bug Fixes

-   `ComplementaryArea`: Remove incorrect `aria-expanded` attribute from the "Pin to toolbar" toggle button, which already exposes its state via `aria-pressed` ([#79874](https://github.com/WordPress/gutenberg/pull/79874)).
-   `InterfaceSkeleton`: Increase the footer height from 24px to 32px to prevent the focus ring from being clipped ([#81145](https://github.com/WordPress/gutenberg/pull/81145)).
-   `InterfaceSkeleton`: Stop the secondary sidebar from animating itself into place on page load when it is already open, for example with the "Always open List View" preference enabled ([#81362](https://github.com/WordPress/gutenberg/pull/81362)).

### Internal

-   `ComplementaryArea`: Take the panel width from the stylesheet instead of a hardcoded inline style, and resolve the exit transition through `AnimatePresence`'s `custom` prop instead of a forced re-render ([#81363](https://github.com/WordPress/gutenberg/pull/81363)).
-   Remove obsolete dependency grouping comments as part of the repository-wide separator-free import migration. ([#81248](https://github.com/WordPress/gutenberg/pull/81248))

## 9.37.0 (2026-07-29)

### Internal

-   Update `exports` to use subpath patterns instead of deprecated trailing `/` folder mappings ([#80270](https://github.com/WordPress/gutenberg/pull/80270)).

## 9.36.0 (2026-07-14)

### Enhancements

-   `ComplementaryArea`: Use the emphasis font-weight token for headings ([#80093](https://github.com/WordPress/gutenberg/pull/80093)).

-   Widen React peer dependency ranges to `^18 || ^19` to support both React 18 and React 19 environments ([#80024](https://github.com/WordPress/gutenberg/pull/80024)).

## 9.35.0 (2026-07-01)

## 9.34.0 (2026-06-24)

## 9.33.1 (2026-06-16)

## 9.33.0 (2026-06-10)

### Documentation

-   Fix documentation typos ([#78686](https://github.com/WordPress/gutenberg/pull/78686)).

## 9.32.0 (2026-05-27)

## 9.31.0 (2026-05-14)

## 9.30.0 (2026-04-29)

## 9.29.0 (2026-04-15)

## 9.28.0 (2026-04-01)

## 9.27.0 (2026-03-18)

## 9.26.0 (2026-03-04)

## 9.25.0 (2026-02-18)

## 9.24.0 (2026-01-29)

## 9.23.0 (2026-01-16)

## 9.21.0 (2025-11-26)

## 9.20.0 (2025-11-12)

## 9.19.0 (2025-10-29)

## 9.18.0 (2025-10-17)

## 9.17.0 (2025-10-01)

## 9.16.0 (2025-09-17)

## 9.15.0 (2025-09-03)

## 9.14.0 (2025-08-20)

## 9.13.0 (2025-08-07)

## 9.12.0 (2025-07-23)

## 9.11.0 (2025-06-25)

## 9.10.0 (2025-06-04)

## 9.9.0 (2025-05-22)

## 9.8.0 (2025-05-07)

## 9.7.0 (2025-04-11)

## 9.6.0 (2025-03-27)

## 9.5.0 (2025-03-13)

## 9.4.0 (2025-02-28)

## 9.3.0 (2025-02-12)

## 9.2.0 (2025-01-29)

## 9.1.0 (2025-01-15)

## 9.0.0 (2025-01-02)

### Breaking Changes

-   `ActionItem.Slot`: Render as `MenuGroup` by default ([#67985](https://github.com/WordPress/gutenberg/pull/67985)).

## 8.3.0 (2024-12-11)

## 8.2.0 (2024-11-27)

## 8.1.0 (2024-11-16)

## 8.0.0 (2024-10-30)

### Breaking Changes

-   Removed `smallScreenTitle` prop from the `ComplementaryArea` component ([#64474](https://github.com/WordPress/gutenberg/pull/64474)).

## 7.0.0 (2024-10-16)

### Breaking Changes

-   `InterfaceSkeleton` no longer supports region navigation and its props `enableRegionNavigation` and `shortcuts` are removed. ([#63611](https://github.com/WordPress/gutenberg/pull/63611)). It’s recommended to add region navigation with the higher-order component `navigateRegions` or the hook `__unstableUseNavigateRegions` from `@wordpress/components`.

## 6.9.0 (2024-10-03)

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

-   Increase the minimum required Node.js version to v18.12.0 matching long-term support releases ([#31270](https://github.com/WordPress/gutenberg/pull/61930)). Learn more about [Node.js releases](https://nodejs.org/en/about/previous-releases).

## 5.35.0 (2024-05-16)

### Internal

-   Replaced `classnames` package with the faster and smaller `clsx` package ([#61138](https://github.com/WordPress/gutenberg/pull/61138)).

## 5.34.0 (2024-05-02)

## 5.33.0 (2024-04-19)

## 5.32.0 (2024-04-03)

## 5.31.0 (2024-03-21)

## 5.30.0 (2024-03-06)

### Breaking Changes

-   Removed `MoreMenuDropdown` component ([#59095](https://github.com/WordPress/gutenberg/pull/59095)).

## 5.29.0 (2024-02-21)

## 5.28.0 (2024-02-09)

## 5.27.0 (2024-01-24)

## 5.26.0 (2024-01-10)

## 5.25.0 (2023-12-13)

## 5.24.0 (2023-11-29)

## 5.23.0 (2023-11-16)

## 5.22.0 (2023-11-02)

## 5.21.0 (2023-10-18)

## 5.20.0 (2023-10-05)

## 5.19.0 (2023-09-20)

## 5.18.0 (2023-08-31)

## 5.17.0 (2023-08-16)

## 5.16.0 (2023-08-10)

## 5.15.0 (2023-07-20)

## 5.14.0 (2023-07-05)

## 5.13.0 (2023-06-23)

## 5.12.0 (2023-06-07)

## 5.11.0 (2023-05-24)

## 5.10.0 (2023-05-10)

## 5.9.0 (2023-04-26)

## 5.8.0 (2023-04-12)

## 5.7.0 (2023-03-29)

## 5.6.0 (2023-03-15)

## 5.5.0 (2023-03-01)

## 5.4.0 (2023-02-15)

## 5.3.0 (2023-02-01)

## 5.2.0 (2023-01-11)

## 5.1.0 (2023-01-02)

## 5.0.0 (2022-12-14)

### Breaking Changes

-   Updated dependencies to require React 18 ([45235](https://github.com/WordPress/gutenberg/pull/45235))

## 4.21.0 (2022-11-16)

## 4.20.0 (2022-11-02)

## 4.19.0 (2022-10-19)

## 4.18.0 (2022-10-05)

## 4.17.0 (2022-09-21)

## 4.16.0 (2022-09-13)

## 4.15.0 (2022-08-24)

## 4.14.0 (2022-08-10)

## 4.13.0 (2022-07-27)

## 4.12.0 (2022-07-13)

## 4.11.0 (2022-06-29)

## 4.10.0 (2022-06-15)

## 4.9.0 (2022-06-01)

## 4.8.0 (2022-05-18)

## 4.7.0 (2022-05-04)

## 4.6.0 (2022-04-21)

## 4.5.0 (2022-04-08)

## 4.4.0 (2022-03-23)

## 4.3.0 (2022-03-11)

## 4.2.1 (2022-02-10)

### Bug Fixes

-   Removed unused `@wordpress/deprecated` dependency ([#38388](https://github.com/WordPress/gutenberg/pull/38388)).

## 4.2.0 (2022-01-27)

## 4.1.0 (2021-09-09)

### New Features

-   Add support for editor 'feature' preferences. Adds an `isFeatureActive` selector, a `toggleFeature` action, a `MoreMenuDropdown` component, and a `MoreMenuFeatureToggle` component. ([#33774](https://github.com/WordPress/gutenberg/pull/33774)).

## 4.0.0 (2021-07-29)

### Breaking Changes

-   Upgraded React components to work with v17.0 ([#29118](https://github.com/WordPress/gutenberg/pull/29118)). There are no new features in React v17.0 as explained in the [blog post](https://reactjs.org/blog/2020/10/20/react-v17.html).

## 3.2.0 (2021-07-21)

## 3.1.0 (2021-05-20)

## 3.0.0 (2021-05-14)

### Breaking Changes

-   Drop support for Internet Explorer 11 ([#31110](https://github.com/WordPress/gutenberg/pull/31110)). Learn more at <https://make.wordpress.org/core/2021/04/22/ie-11-support-phase-out-plan/>.
-   Increase the minimum Node.js version to v12 matching Long Term Support releases ([#31270](https://github.com/WordPress/gutenberg/pull/31270)). Learn more at <https://nodejs.org/en/about/releases/>.

## 2.0.0 (2021-04-06)

### Breaking Changes

-   Passing a tuple of components with `as` prop to `ActionItem.Slot` component is no longer supported. Please pass a component with `as` prop instead ([#30417](https://github.com/WordPress/gutenberg/pull/30417)).

## 1.1.0 (2021-03-17)

### Deprecations

-   Passing a tuple of components with `as` prop to `ActionItem.Slot` component is deprecated. Please pass a component with `as` prop instead ([#29340](https://github.com/WordPress/gutenberg/pull/29340)).

## 1.0.0 (2021-01-21)

### Breaking Changes

-   `leftSidebar` prop in `InterfaceSkeleton` component was removed ([#26517](https://github.com/WordPress/gutenberg/pull/26517). Use `secondarySidebar` prop instead.

## 0.11.0 (2020-12-17)

### New Features

-   Added a store definition `store` for the interface namespace to use with `@wordpress/data` API ([#26655](https://github.com/WordPress/gutenberg/pull/26655)).

### Deprecations

-   `leftSidebar` prop in `InterfaceSkeleton` component has been deprecated ([#26517](https://github.com/WordPress/gutenberg/pull/26517). Use `secondarySidebar` prop instead.

## 0.1.0 (2020-04-15)

Initial release.
