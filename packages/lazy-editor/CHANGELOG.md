# Changelog

## Unreleased

### Bug Fixes

-   `Editor` and `Preview` no longer need `wp-editor` to be loaded before the package is imported ([#87497](https://github.com/WordPress/gutenberg/pull/87497)).
-   Only pass a template to the editor for viewable post types, so templates, template parts, navigation menus and patterns no longer show the Template panel, the "Edit template" command or the "Show template" toggle ([#88674](https://github.com/WordPress/gutenberg/pull/88674)).

## 2.4.0 (2026-12-16)

## 2.3.0 (2026-12-02)

### Bug Fixes

-   Show media upload progress in a snackbar while the editor is open ([#86999](https://github.com/WordPress/gutenberg/pull/86999)).

## 2.2.0 (2026-11-18)

## 2.1.0 (2026-11-04)

## 2.0.0 (2026-10-20)

### Breaking Changes

-   Raise the minimum required Node.js version to `>=22.13.0`, for stable `require(esm)` support ([#84313](https://github.com/WordPress/gutenberg/pull/84313)).

## 1.23.0 (2026-10-07)

### Bug Fixes

-   Declare `react-dom` and `@types/react-dom` as peer dependencies, forwarding the peers of `@wordpress/element`, so strict package managers such as Yarn PnP can resolve them ([#83765](https://github.com/WordPress/gutenberg/pull/83765)).

## 1.22.0 (2026-09-23)

## 1.21.0 (2026-09-10)

### Bug Fixes

-   Allow `useEditorSettings` callers to omit `stylesId` or pass an unresolved global styles ID, and defer loading user styles until the ID resolves. ([#81863](https://github.com/WordPress/gutenberg/pull/81863))

## 1.20.0 (2026-08-26)

### New Features

-   Render the editor's Export tool, so a theme can be downloaded with the user's changes while editing a template or a template part ([#81992](https://github.com/WordPress/gutenberg/pull/81992)).

### Bug Fixes

-   Add the styles a host passes to the theme's and the user's instead of replacing them, so an editor canvas keeps the CSS a theme registers with `add_editor_style` ([#81747](https://github.com/WordPress/gutenberg/pull/81747)).
-   Render the editor preferences modal, so the Preferences menu item and command open it ([#81630](https://github.com/WordPress/gutenberg/pull/81630)).

### Performance

-   Memoize the generated global stylesheet, which walks every registered block, instead of rebuilding it on each render ([#81747](https://github.com/WordPress/gutenberg/pull/81747)).

### Enhancements

-   Pass an `initialViewport` through to the editor, so a host can open an entity at a particular width ([#81750](https://github.com/WordPress/gutenberg/pull/81750)).

## 1.19.0 (2026-08-12)


## 1.18.0 (2026-07-29)

## 1.17.0 (2026-07-14)

### Enhancements

-   Widen React peer dependency ranges to `^18 || ^19` to support both React 18 and React 19 environments ([#80024](https://github.com/WordPress/gutenberg/pull/80024)).

## 1.16.0 (2026-07-01)

## 1.15.0 (2026-06-24)

## 1.14.1 (2026-06-16)

## 1.14.0 (2026-06-10)

### Code Quality

-   Add missing `@types/react` dependency. [#78882](https://github.com/WordPress/gutenberg/pull/78882).

## 1.13.0 (2026-05-27)

## 1.12.0 (2026-05-14)

## 1.11.0 (2026-04-29)

## 1.10.0 (2026-04-15)

## 1.9.0 (2026-04-01)

## 1.8.0 (2026-03-18)

## 1.7.0 (2026-03-04)

## 1.6.0 (2026-02-18)

## 1.5.0 (2026-01-29)

## 1.4.0 (2026-01-16)

## 1.2.0 (2025-11-26)

## 1.1.0 (2025-11-12)

### New Features

-   Initial release of lazy-editor package.
