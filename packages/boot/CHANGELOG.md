<!-- Learn how to maintain this file at https://github.com/WordPress/gutenberg/tree/HEAD/packages#maintaining-changelogs. -->

## Unreleased

### Enhancements

-   Sidebar: Use the `--wpds-color-foreground-content-neutral-strong` token for headings ([#88926](https://github.com/WordPress/gutenberg/pull/88926)).

### Bug Fixes

-   Sidebar: Mark up menu items as list items, with a nested list for the items of a dropdown ([#89053](https://github.com/WordPress/gutenberg/pull/89053)).
-   Open the home page for editing when the preview canvas of a route that names no post type or post, such as the home route, is clicked. Before, clicking it did nothing ([#87409](https://github.com/WordPress/gutenberg/pull/87409)).

## 0.29.0 (2026-12-16)

### Enhancements

-   The canvas uses the `--wpds-shadow-outer-xs` design token for its shadow, like the site editor frame, so the shadow is easier to see on darker admin color schemes ([#87894](https://github.com/WordPress/gutenberg/pull/87894)).

### Bug Fixes

-   Boot screens no longer flicker when wp-admin navigates from one of them to another with a full page load, such as from Settings › Connectors to Settings › AI. Boot names its panels for view transitions only during its own in-app navigations ([#88243](https://github.com/WordPress/gutenberg/pull/88243)).
-   Snackbars use the content colors, so their focus ring stays readable over light content ([#87818](https://github.com/WordPress/gutenberg/pull/87818)).
-   Keep admin routes available when the site-data prefetch fails ([#86185](https://github.com/WordPress/gutenberg/pull/86185)).
-   Portaled UI, such as modals, popovers, and dropdown menus, uses the colors of the content area, as in the Site Editor ([#87839](https://github.com/WordPress/gutenberg/pull/87839)).

## 0.28.0 (2026-12-02)

### Enhancements

-   Color the current sidebar item with the resting brand color, and keep the active brand color for hover and focus ([#87453](https://github.com/WordPress/gutenberg/pull/87453)).

### Bug Fixes

-   Move focus to the new page when an in-app navigation removes the focused element, such as a breadcrumb link. Before, focus moved to the document body ([#86701](https://github.com/WordPress/gutenberg/pull/86701)).
-   Keep the sidebar's Dashboard link readable when it has keyboard focus. Before, the admin color scheme's link focus color made the label hard to read on the dark sidebar ([#87419](https://github.com/WordPress/gutenberg/pull/87419)).

## 0.27.0 (2026-11-18)

### Bug Fixes

-   Mirror the slide animations of the mobile navigation sidebar and the drilldown navigation screens in RTL languages ([#86554](https://github.com/WordPress/gutenberg/pull/86554)).
-   Keep the app of single-page admin pages pinned to the viewport when the admin menu is taller than the window, so the page header no longer scrolls out of view ([#86625](https://github.com/WordPress/gutenberg/pull/86625)).

## 0.26.0 (2026-11-04)

### Enhancements

-   Error boundary: Confirm success or failure when copying an error, and announce the result ([#85477](https://github.com/WordPress/gutenberg/pull/85477)).

### Bug Fixes

-   Generated CSS module class names now change whenever their CSS changes, so they differ from earlier versions. Two versions of the package loaded on the same page, such as one in WordPress Core and an older copy bundled in a plugin, no longer apply their styles to each other's elements ([#85900](https://github.com/WordPress/gutenberg/pull/85900)).

## 0.25.0 (2026-10-20)

### Breaking Changes

-   Raise the minimum required Node.js version to `>=22.13.0`, for stable `require(esm)` support ([#84313](https://github.com/WordPress/gutenberg/pull/84313)).

## 0.24.0 (2026-10-07)

### Enhancements

-   Use the `inertValue` helper to set `inert` attributes, for better React 18/19 compatibility ([#83871](https://github.com/WordPress/gutenberg/pull/83871)).

## 0.23.0 (2026-09-23)

## 0.22.0 (2026-09-10)

### Internal

-   Remove unused dependency `@wordpress/commands` ([#82103](https://github.com/WordPress/gutenberg/pull/82103)).

## 0.21.0 (2026-08-26)

### Bug Fixes

-   Seed content-surface `ThemeProvider` backgrounds with `#fcfcfc` instead of `#ffffff`, matching the design system default and preserving room for stronger and weaker neutral surface tokens ([#81646](https://github.com/WordPress/gutenberg/pull/81646)).
-   Restore bottom-centered snackbar notices after the CSS Modules migration ([#81995](https://github.com/WordPress/gutenberg/pull/81995)).
-   Mount the plugins registered with `registerPlugin`, so the sidebars, panels and menu items they fill render ([#81754](https://github.com/WordPress/gutenberg/pull/81754)).
-   Canvas: Show the site's front end where a route names no entity and the theme has no block templates to resolve one from, instead of an editor with nothing open. Was previously handled by the home route alone, leaving `/identity` broken on a classic theme ([#81749](https://github.com/WordPress/gutenberg/pull/81749)).
-   Canvas: Open an entity at the width its `viewport` param asks for through the editor provider, so the width comes from the theme's breakpoints rather than the defaults ([#81750](https://github.com/WordPress/gutenberg/pull/81750)).
-   Canvas: Stop writing the current width into the `viewport` search param when leaving an entity. The param says where an entity opens; a width set from the device preview is view state and no longer follows the user between entities ([#81750](https://github.com/WordPress/gutenberg/pull/81750)).
-   Canvas: Do not offer to edit a trashed entity from its preview ([#81632](https://github.com/WordPress/gutenberg/pull/81632)).
-   Translate the click-to-edit label on a previewed canvas, and name the action rather than the gesture ([#81620](https://github.com/WordPress/gutenberg/pull/81620)).

### Enhancements

-   Save button: Use the shared UI keyboard shortcut utilities for its tooltip and accessibility metadata. ([#81826](https://github.com/WordPress/gutenberg/pull/81826))
-   Contain a failure to the surface it happened in, so a stage, inspector or canvas that throws leaves the rest of the screen working ([#81622](https://github.com/WordPress/gutenberg/pull/81622)).
-   Warn before leaving the page with unsaved changes ([#81625](https://github.com/WordPress/gutenberg/pull/81625)).
-   Open an entity at the width its `viewport` search param asks for, so a navigation overlay meant for mobile is edited at mobile width ([#81617](https://github.com/WordPress/gutenberg/pull/81617)).
-   Add a `stage` visibility function to a route's config, mirroring `inspector`, so a route can hide its stage and leave the canvas to fill the surfaces area.
-   Pass the editor's entity navigation callbacks from the canvas, so a template part or synced pattern can be opened from the block inspector and navigated back out of, restoring the block that was selected ([#81590](https://github.com/WordPress/gutenberg/pull/81590)).
-   Add `registerEntityLinks` and `getEntityLink`, so an application declares where each post type is listed and edited and the canvas resolves every link through them ([#81590](https://github.com/WordPress/gutenberg/pull/81590)).
-   Run the editor's post actions from the canvas, returning to the list when an entity is trashed or deleted and offering a way to reach a duplicate ([#81590](https://github.com/WordPress/gutenberg/pull/81590)).

### Breaking Changes

-   Remove `editLink` from a route's canvas data. Register the post type's `edit` path with `registerEntityLinks` instead ([#81590](https://github.com/WordPress/gutenberg/pull/81590)).

### Internal

-   Migrate Boot styles to CSS Modules and encapsulate its internal DOM classes ([#81756](https://github.com/WordPress/gutenberg/pull/81756)).

## 0.20.0 (2026-08-12)

### Bug Fixes

-   Adjust the specificity of the responsive image default in the layout container so components can size their own images ([#80845](https://github.com/WordPress/gutenberg/pull/80845)).
-   Ignore `updateMenuItem` for menu items that were never registered, instead of adding a partial entry that renders as an empty navigation row ([#81581](https://github.com/WordPress/gutenberg/pull/81581)).

## 0.19.0 (2026-07-29)

## 0.18.0 (2026-07-14)

### Enhancements

-   Use the emphasis font-weight token for UI emphasis ([#80093](https://github.com/WordPress/gutenberg/pull/80093)).
-   Widen React peer dependency ranges to `^18 || ^19` to support both React 18 and React 19 environments ([#80024](https://github.com/WordPress/gutenberg/pull/80024)).

## 0.17.0 (2026-07-01)

## 0.16.0 (2026-06-24)

### Enhancements

-   `initSinglePage` now accepts an `initModules` option and runs page init modules before rendering, matching `init`.

## 0.15.1 (2026-06-16)

## 0.15.0 (2026-06-10)

### Code Quality

-   Add missing `@types/react` dependency. [#78882](https://github.com/WordPress/gutenberg/pull/78882).
