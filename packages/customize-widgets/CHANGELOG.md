<!-- Learn how to maintain this file at https://github.com/WordPress/gutenberg/tree/HEAD/packages#maintaining-changelogs. -->

## Unreleased

### Enhancements

-   Use the `--wpds-color-foreground-content-neutral-strong` token for the inserter panel heading and the error screen titles ([#88926](https://github.com/WordPress/gutenberg/pull/88926)).

## 6.4.0 (2026-12-16)

### Enhancements

-   Migrate the Options menu to `Menu` from `@wordpress/ui` ([#87622](https://github.com/WordPress/gutenberg/pull/87622)).
-   Add TypeScript type declarations (`build-types`) to package exports ([#88184](https://github.com/WordPress/gutenberg/pull/88184)).

### Bug Fixes

-   Allow clicking block toolbar buttons that overlap the right edge of the Customizer sidebar ([#84567](https://github.com/WordPress/gutenberg/pull/84567)).

## 6.3.0 (2026-12-02)

### Enhancements

-   Use theme colors for the widget inserter panel ([#87426](https://github.com/WordPress/gutenberg/pull/87426)).

### Bug Fixes

-   Polish the header: move the Options menu out of the document tools toolbar so its popover matches the other editors, and remove the side gaps around the fixed block toolbar ([#87504](https://github.com/WordPress/gutenberg/pull/87504)).
-   Keep the widget inserter open when Escape is pressed during IME composition ([#87353](https://github.com/WordPress/gutenberg/pull/87353)).
-   Use `Highlight` and `HighlightText` for the pressed header buttons in forced colors mode, so they follow the active contrast theme in Chromium ([#87010](https://github.com/WordPress/gutenberg/pull/87010)).
-   Make punctuation keys in the keyboard shortcuts dialog readable by screen readers ([#85490](https://github.com/WordPress/gutenberg/pull/85490)).

## 6.2.0 (2026-11-18)

### Bug Fixes

-   Use matching theme-aware colors for header buttons, including the inserter and disabled pressed controls ([#86684](https://github.com/WordPress/gutenberg/pull/86684)).
-   Keyboard shortcuts help modal: Show key combinations left to right on right-to-left pages ([#86606](https://github.com/WordPress/gutenberg/pull/86606)).
-   Use semantic colors for the header background and bottom border ([#84573](https://github.com/WordPress/gutenberg/pull/84573)).

## 6.1.0 (2026-11-04)

## 6.0.0 (2026-10-20)

### Breaking Changes

-   Raise the minimum required Node.js version to `>=22.13.0`, for stable `require(esm)` support ([#84313](https://github.com/WordPress/gutenberg/pull/84313)).

### Bug Fixes

-   Keep the block selected when choosing an option in a `@wordpress/ui` overlay, such as the Legacy Widget type select ([#84628](https://github.com/WordPress/gutenberg/pull/84628)).

## 5.57.0 (2026-10-07)

### Bug Fixes

-   Error boundary: Explicitly announce the error title and description, excluding action labels ([#82737](https://github.com/WordPress/gutenberg/pull/82737)).

## 5.56.0 (2026-09-23)

### Bug Fixes

-   Open the Welcome Guide from a plain menu item instead of a preference toggle, so the Options menu no longer announces "Preference activated - Welcome Guide" ([#82395](https://github.com/WordPress/gutenberg/pull/82395)).
-   Use `aria-disabled` for the Undo and Redo buttons of the document tools so they stay focusable when there is nothing to undo or redo, and make the focus style of all the document tools buttons visible ([#82412](https://github.com/WordPress/gutenberg/pull/82412)).

## 5.55.0 (2026-09-10)

### Enhancements

-   Error boundary: Surface debugging details ([#82099](https://github.com/WordPress/gutenberg/pull/82099)).

### Internal

-   Stop passing the unused `editorTool` block editor setting; the selector that read it was removed with the Write/Design tool in [#72193](https://github.com/WordPress/gutenberg/pull/72193) ([#82677](https://github.com/WordPress/gutenberg/pull/82677)).
-   Remove unused dependency `@wordpress/interface` ([#82103](https://github.com/WordPress/gutenberg/pull/82103)).
-   Use the `.jsx` extension for JavaScript source files that contain JSX ([#80990](https://github.com/WordPress/gutenberg/pull/80990)).

## 5.54.0 (2026-08-26)

## 5.53.0 (2026-08-12)

### Enhancements

-   Wrap the Customizer widgets editor in `ThemeProvider`, seeded with the active admin color scheme primary color ([#81174](https://github.com/WordPress/gutenberg/pull/81174)).

## 5.52.0 (2026-07-29)

## 5.51.0 (2026-07-14)

### Enhancements

-   Widen React peer dependency ranges to `^18 || ^19` to support both React 18 and React 19 environments ([#80024](https://github.com/WordPress/gutenberg/pull/80024)).

## 5.50.0 (2026-07-01)

## 5.49.0 (2026-06-24)

## 5.48.1 (2026-06-16)

## 5.48.0 (2026-06-10)

## 5.47.0 (2026-05-27)

## 5.46.0 (2026-05-14)

## 5.45.0 (2026-04-29)

## 5.44.0 (2026-04-15)

## 5.43.0 (2026-04-01)

## 5.42.0 (2026-03-18)

## 5.41.0 (2026-03-04)

## 5.40.0 (2026-02-18)

## 5.39.0 (2026-01-29)

## 5.38.0 (2026-01-16)

## 5.36.0 (2025-11-26)

## 5.35.0 (2025-11-12)

## 5.34.0 (2025-10-29)

## 5.33.0 (2025-10-17)

## 5.32.0 (2025-10-01)

## 5.31.0 (2025-09-17)

## 5.30.0 (2025-09-03)

## 5.29.0 (2025-08-20)

## 5.28.0 (2025-08-07)

## 5.27.0 (2025-07-23)

## 5.26.0 (2025-06-25)

## 5.25.0 (2025-06-04)

## 5.24.0 (2025-05-22)

## 5.23.0 (2025-05-07)

## 5.22.0 (2025-04-11)

## 5.21.0 (2025-03-27)

## 5.20.0 (2025-03-13)

## 5.19.0 (2025-02-28)

## 5.18.0 (2025-02-12)

## 5.17.0 (2025-01-29)

## 5.16.0 (2025-01-15)

## 5.15.0 (2025-01-02)

## 5.14.0 (2024-12-11)

## 5.13.0 (2024-11-27)

## 5.12.0 (2024-11-16)

## 5.11.0 (2024-10-30)

## 5.10.0 (2024-10-16)

## 5.9.0 (2024-10-03)

## 5.8.0 (2024-09-19)

## 5.7.0 (2024-09-05)

## 5.6.0 (2024-08-21)

## 5.5.0 (2024-08-07)

## 5.4.0 (2024-07-24)

## 5.3.0 (2024-07-10)

## 5.2.0 (2024-06-26)

## 5.1.0 (2024-06-15)

## 5.0.0 (2024-05-31)

### Breaking Changes

-   Variables like `process.env.IS_GUTENBERG_PLUGIN` have been replaced by `globalThis.IS_GUTENBERG_PLUGIN`. Build systems using `process.env` should be updated ([#61486](https://github.com/WordPress/gutenberg/pull/61486)).
-   Increase the minimum required Node.js version to v18.12.0 matching long-term support releases ([#31270](https://github.com/WordPress/gutenberg/pull/61930)). Learn more about [Node.js releases](https://nodejs.org/en/about/previous-releases).

## 4.35.0 (2024-05-16)

## 4.34.0 (2024-05-02)

## 4.33.0 (2024-04-19)

## 4.32.0 (2024-04-03)

## 4.31.0 (2024-03-21)

## 4.30.0 (2024-03-06)

## 4.29.0 (2024-02-21)

## 4.28.0 (2024-02-09)

## 4.27.0 (2024-01-24)

## 4.26.0 (2024-01-10)

## 4.25.0 (2023-12-13)

## 4.24.0 (2023-11-29)

## 4.23.0 (2023-11-16)

## 4.22.0 (2023-11-02)

## 4.21.0 (2023-10-18)

## 4.20.0 (2023-10-05)

## 4.19.0 (2023-09-20)

## 4.18.0 (2023-08-31)

## 4.17.0 (2023-08-16)

## 4.16.0 (2023-08-10)

## 4.15.0 (2023-07-20)

## 4.14.0 (2023-07-05)

## 4.13.0 (2023-06-23)

## 4.12.0 (2023-06-07)

## 4.11.0 (2023-05-24)

## 4.10.0 (2023-05-10)

## 4.9.0 (2023-04-26)

## 4.8.0 (2023-04-12)

## 4.7.0 (2023-03-29)

## 4.6.0 (2023-03-15)

## 4.5.0 (2023-03-01)

## 4.4.0 (2023-02-15)

## 4.3.0 (2023-02-01)

## 4.2.0 (2023-01-11)

## 4.1.0 (2023-01-02)

## 4.0.0 (2022-12-14)

### Breaking Changes

-   Updated dependencies to require React 18 ([45235](https://github.com/WordPress/gutenberg/pull/45235))

## 3.19.0 (2022-11-16)

## 3.18.0 (2022-11-02)

## 3.17.0 (2022-10-19)

## 3.16.0 (2022-10-05)

## 3.15.0 (2022-09-21)

## 3.14.0 (2022-09-13)

## 3.13.0 (2022-08-24)

## 3.12.0 (2022-08-10)

## 3.11.0 (2022-07-27)

## 3.10.0 (2022-07-13)

## 3.9.0 (2022-06-29)

## 3.8.0 (2022-06-15)

## 3.7.0 (2022-06-01)

## 3.6.0 (2022-05-18)

## 3.5.0 (2022-05-04)

## 3.4.0 (2022-04-21)

## 3.3.0 (2022-04-08)

## 3.2.0 (2022-03-23)

## 3.1.0 (2022-03-11)

## 3.0.0 (2022-02-10)

### Breaking Changes

-   The `GUTENBERG_PHASE` environment variable has been renamed to `IS_GUTENBERG_PLUGIN` and is now a boolean ([#38202](https://github.com/WordPress/gutenberg/pull/38202)).

### Bug Fixes

-   Removed unused `@wordpress/a11y` dependency ([#38388](https://github.com/WordPress/gutenberg/pull/38388)).

## 2.1.0 (2022-01-27)

## 2.0.0 (2021-07-29)

### Breaking Changes

-   Upgraded React components to work with v17.0 ([#29118](https://github.com/WordPress/gutenberg/pull/29118)). There are no new features in React v17.0 as explained in the [blog post](https://reactjs.org/blog/2020/10/20/react-v17.html).

## 1.1.0 (2021-07-21)

## 1.0.0 (2021-05-24)

-   Initial release of the package.
