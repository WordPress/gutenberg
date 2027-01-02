<!-- Learn how to maintain this file at https://github.com/WordPress/gutenberg/tree/HEAD/packages#maintaining-changelogs. -->

## Unreleased

## 9.4.0 (2026-12-16)

### Enhancements

-   Add TypeScript type declarations (`build-types`) to package exports ([#88071](https://github.com/WordPress/gutenberg/pull/88071)).

### Bug Fixes

-   Post editor: Do not reopen the revisions view after restoring a revision on the classic screen, which bounced back to `revision.php` when meta boxes disabled visual revisions ([#88547](https://github.com/WordPress/gutenberg/pull/88547)).
-   Post editor: Return to the previous entity after deleting the one being edited, instead of staying on the deleted record ([#87123](https://github.com/WordPress/gutenberg/pull/87123)).
-   Mirror the slide animation of the back button in distraction free mode in RTL languages ([#86553](https://github.com/WordPress/gutenberg/pull/86553)).

## 9.3.0 (2026-12-02)

## 9.2.0 (2026-11-18)

## 9.1.0 (2026-11-04)

### Enhancements

-   Meta Boxes: Use the design system outline for the panel toggle's keyboard focus ring ([#85355](https://github.com/WordPress/gutenberg/pull/85355)).

## 9.0.0 (2026-10-20)

### Breaking Changes

-   Raise the minimum required Node.js version to `>=22.13.0`, for stable `require(esm)` support ([#84313](https://github.com/WordPress/gutenberg/pull/84313)).

## 8.57.0 (2026-10-07)

## 8.56.0 (2026-09-23)

### Enhancements

-   Mark the Welcome Guide item of the Options menu with `aria-haspopup="dialog"`, since it opens a modal dialog ([#82395](https://github.com/WordPress/gutenberg/pull/82395)).

## 8.55.0 (2026-09-10)

### Bug Fixes

-   `WelcomeGuide`: Keep the modal close icon white now that it is stroke-based ([#78812](https://github.com/WordPress/gutenberg/pull/78812)).
-   Meta Boxes: Fix classic (TinyMCE) editors in meta boxes becoming unusable, by moving the meta box markup with `moveBefore` where it is available ([#82243](https://github.com/WordPress/gutenberg/pull/82243)).

### Internal

-   Stop registering the `editorTool` preference default; the Write/Design tool that read it was removed in [#72193](https://github.com/WordPress/gutenberg/pull/72193) ([#82677](https://github.com/WordPress/gutenberg/pull/82677)).
-   Remove the `showListViewByDefault` handling from `initializeEditor`; the `editor` package now applies the preference itself.
-   Remove unused dependencies `@wordpress/a11y`, `@wordpress/dom`, `@wordpress/viewport`, etc. ([#82103](https://github.com/WordPress/gutenberg/pull/82103)).
-   Use the `.jsx` extension for JavaScript source files that contain JSX ([#80990](https://github.com/WordPress/gutenberg/pull/80990)).

## 8.54.0 (2026-08-26)

### Internal

-   Stop rendering `EditorKeyboardShortcutsRegister`, which the editor provider now renders itself ([#81580](https://github.com/WordPress/gutenberg/pull/81580)).

## 8.53.0 (2026-08-12)

### Enhancements

-   Wrap the post editor layout in `ThemeProvider`, seeded with the active admin color scheme primary color ([#81112](https://github.com/WordPress/gutenberg/pull/81112)).

## 8.52.0 (2026-07-29)

## 8.51.0 (2026-07-14)

### Enhancements

-   Widen React peer dependency ranges to `^18 || ^19` to support both React 18 and React 19 environments ([#80024](https://github.com/WordPress/gutenberg/pull/80024)).

## 8.50.0 (2026-07-01)

## 8.49.0 (2026-06-24)

## 8.48.1 (2026-06-16)

## 8.48.0 (2026-06-10)

## 8.47.0 (2026-05-27)

## 8.46.0 (2026-05-14)

## 8.45.0 (2026-04-29)

### Enhancements

- Use `--wpds-cursor-control` for interactive cursor styling. [#77360](https://github.com/WordPress/gutenberg/pull/77360)

## 8.44.0 (2026-04-15)

## 8.43.0 (2026-04-01)

## 8.42.0 (2026-03-18)

## 8.41.0 (2026-03-04)

## 8.40.0 (2026-02-18)

## 8.39.0 (2026-01-29)

## 8.38.0 (2026-01-16)

## 8.36.0 (2025-11-26)

### Internal

-   Adjusted `welcome-guide` styles to define the close-button hover state internally after refactoring in the shared `Guide` component.

## 8.35.0 (2025-11-12)

## 8.34.0 (2025-10-29)

## 8.33.0 (2025-10-17)

## 8.32.0 (2025-10-01)

## 8.31.0 (2025-09-17)

## 8.30.0 (2025-09-03)

## 8.29.0 (2025-08-20)

## 8.28.0 (2025-08-07)

## 8.27.0 (2025-07-23)

## 8.26.0 (2025-06-25)

## 8.25.0 (2025-06-04)

## 8.24.0 (2025-05-22)

## 8.23.0 (2025-05-07)

## 8.22.0 (2025-04-11)

## 8.21.0 (2025-03-27)

## 8.20.0 (2025-03-13)

## 8.19.0 (2025-02-28)

## 8.18.0 (2025-02-12)

## 8.17.0 (2025-01-29)

## 8.16.0 (2025-01-15)

## 8.15.0 (2025-01-02)

## 8.14.0 (2024-12-11)

## 8.13.0 (2024-11-27)

## 8.12.0 (2024-11-16)

## 8.11.0 (2024-10-30)

## 8.10.0 (2024-10-16)

## 8.9.0 (2024-10-03)

## 8.8.0 (2024-09-19)

## 8.7.0 (2024-09-05)

## 8.6.0 (2024-08-21)

## 8.5.0 (2024-08-07)

## 8.4.0 (2024-07-24)

## 8.3.0 (2024-07-10)

## 8.2.0 (2024-06-26)

## 8.1.0 (2024-06-15)

### Bug Fixes

-   Add ´@wordpress/html-entities´ package to the list of dependencies in package.json. ([#62313](https://github.com/WordPress/gutenberg/pull/62313))

## 8.0.0 (2024-05-31)

### Breaking Changes

-   Variables like `process.env.IS_GUTENBERG_PLUGIN` have been replaced by `globalThis.IS_GUTENBERG_PLUGIN`. Build systems using `process.env` should be updated ([#61486](https://github.com/WordPress/gutenberg/pull/61486)).
-   Increase the minimum required Node.js version to v18.12.0 matching long-term support releases ([#31270](https://github.com/WordPress/gutenberg/pull/61930)). Learn more about [Node.js releases](https://nodejs.org/en/about/previous-releases).

## 7.35.0 (2024-05-16)

### Internal

-   Replaced `classnames` package with the faster and smaller `clsx` package ([#61138](https://github.com/WordPress/gutenberg/pull/61138)).

## 7.34.0 (2024-05-02)

## 7.33.0 (2024-04-19)

## 7.32.0 (2024-04-03)

## 7.31.0 (2024-03-21)

## 7.30.0 (2024-03-06)

## 7.29.0 (2024-02-21)

## 7.28.0 (2024-02-09)

## 7.27.0 (2024-01-24)

## 7.26.0 (2024-01-10)

### Deprecations

-   Move the panels visibility actions and selectors to the editor package deprecating `toggleEditorPanelEnabled`, `toggleEditorPanelOpened`, `removeEditorPanel`, `isEditorPanelRemoved`, `isEditorPanelOpened` and `isEditorPanelEnabled`.

## 7.25.0 (2023-12-13)

## 7.24.0 (2023-11-29)

## 7.23.0 (2023-11-16)

## 7.22.0 (2023-11-02)

## 7.21.0 (2023-10-18)

## 7.20.0 (2023-10-05)

## 7.19.0 (2023-09-20)

## 7.18.0 (2023-08-31)

## 7.17.0 (2023-08-16)

## 7.16.0 (2023-08-10)

## 7.15.0 (2023-07-20)

## 7.14.0 (2023-07-05)

## 7.13.0 (2023-06-23)

## 7.12.0 (2023-06-07)

## 7.11.0 (2023-05-24)

## 7.10.0 (2023-05-10)

## 7.9.0 (2023-04-26)

## 7.8.0 (2023-04-12)

## 7.7.0 (2023-03-29)

## 7.6.0 (2023-03-15)

## 7.5.0 (2023-03-01)

## 7.4.0 (2023-02-15)

## 7.3.0 (2023-02-01)

## 7.2.0 (2023-01-11)

## 7.1.0 (2023-01-02)

## 7.0.0 (2022-12-14)

### Breaking Changes

-   Updated dependencies to require React 18 ([45235](https://github.com/WordPress/gutenberg/pull/45235))

## 6.19.0 (2022-11-16)

### Enhancements

-   ` BlockTypesChecklist`: Move BlockIcon component out of CheckboxControl label ([#45535](https://github.com/WordPress/gutenberg/pull/45535))

## 6.18.0 (2022-11-02)

## 6.17.0 (2022-10-19)

## 6.16.0 (2022-10-05)

## 6.15.0 (2022-09-21)

## 6.14.0 (2022-09-13)

## 6.13.0 (2022-08-24)

## 6.12.0 (2022-08-10)

## 6.11.0 (2022-07-27)

## 6.10.0 (2022-07-13)

## 6.9.0 (2022-06-29)

## 6.8.0 (2022-06-15)

## 6.7.0 (2022-06-01)

## 6.6.0 (2022-05-18)

## 6.5.0 (2022-05-04)

## 6.4.0 (2022-04-21)

## 6.3.0 (2022-04-08)

## 6.2.0 (2022-03-23)

## 6.1.0 (2022-03-11)

## 6.0.0 (2022-02-10)

### Breaking Changes

-   The `GUTENBERG_PHASE` environment variable has been renamed to `IS_GUTENBERG_PLUGIN` and is now a boolean ([#38202](https://github.com/WordPress/gutenberg/pull/38202)).

### Bug Fixes

-   Removed unused `@wordpress/api-fetch`, `@wordpress/primitives` and `uuid` dependencies ([#38388](https://github.com/WordPress/gutenberg/pull/38388)).

## 5.1.0 (2022-01-27)

## 5.0.0 (2021-07-29)

### Breaking Changes

-   Upgraded React components to work with v17.0 ([#29118](https://github.com/WordPress/gutenberg/pull/29118)). There are no new features in React v17.0 as explained in the [blog post](https://reactjs.org/blog/2020/10/20/react-v17.html).

## 4.2.0 (2021-07-21)

## 4.1.0 (2021-05-20)

## 4.0.0 (2021-05-14)

### Breaking Changes

-   Drop support for Internet Explorer 11 ([#31110](https://github.com/WordPress/gutenberg/pull/31110)). Learn more at <https://make.wordpress.org/core/2021/04/22/ie-11-support-phase-out-plan/>.
-   Increase the minimum Node.js version to v12 matching Long Term Support releases ([#31270](https://github.com/WordPress/gutenberg/pull/31270)). Learn more at <https://nodejs.org/en/about/releases/>.

## 3.27.0 (2021-03-17)

### New Features

-   When the plugin renders a pinnable `PluginSidebar` component, then by default it also automatically renders a corresponding `PluginSidebarMenuItem`. It's respecting matching `PluginSidebarMenuItem` components registered by plugins and therefore is fully backward compatible ([#29081](https://github.com/WordPress/gutenberg/pull/29081)).

## 3.13.0 (2020-02-10)

### Internal

-   Move the internal `EditorRegions` component to the `@wordpress/block-editor` package, an rename to `EditorSkeleton`. Its class names have thus been renamed from `edit-post-editor-regions` to `block-editor-editor-skeleton`.

## 3.8.2

### Bug Fixes

-   Fix regression introduced by EditorInitializer component which auto-closed sidebar plugins when opened on small screens. ([#17712](https://github.com/WordPress/gutenberg/pull/17712))

## 3.6.0 (2019-08-05)

### Internal

-   Create EditorInitializer component and implement for various things to initialize as the editor is loaded. This replaces the `__unstableInitialize` refactor done in #14740. ([#15444](https://github.com/WordPress/gutenberg/pull/15444))

## 3.4.0 (2019-05-21)

### New Features

-   Implement the `addToGallery` option in the `MediaUpload` hook. The option allows users to open the media modal in the `gallery-library`instead of `gallery-edit` state.

### Internal

-   convert `INIT` effect to controls & actions [#14740](https://github.com/WordPress/gutenberg/pull/14740)

## 3.2.0 (2019-03-06)

### Internal

-   Expose the `className` property to style the `PluginSidebar` component.

### Bug Fixes

-   Fix 'save' keyboard shortcut not functioning in the Code Editor.
-   Prevent `ClipboardButton` from incorrectly copying a serialized block string instead of the intended text in Safari.

## 3.1.7 (2019-01-03)

## 3.1.6 (2018-12-18)

## 3.1.5 (2018-12-12)

### Bug Fixes

-   Fix saving WYSIWYG Meta Boxes

## 3.1.4 (2018-11-30)

## 3.1.3 (2018-11-30)

## 3.1.2 (2018-11-22)

## 3.1.1 (2018-11-21)

## 3.1.0 (2018-11-20)

### New Features

-   The new `AdminNotices` component will transparently upgrade any `.notice` elements on the page to the equivalent `@wordpress/notices` module notice state.

## 3.0.2 (2018-11-15)

## 3.0.1 (2018-11-12)

## 3.0.0 (2018-11-12)

### Breaking Changes

-   `isEditorSidebarPanelOpened` selector (`core/edit-post`) has been removed. Please use `isEditorPanelEnabled` instead.
-   `toggleGeneralSidebarEditorPanel` action (`core/edit-post`) has been removed. Please use `toggleEditorPanelOpened` instead.

## 2.1.1 (2018-11-09)

## 2.1.0 (2018-11-09)

### Bug Fixes

-   "View as" link is not updated after the post is updated and the permalink is changed.
-   Hide custom fields option when the meta box is disabled.

## 2.0.3 (2018-11-03)

## 2.0.2 (2018-10-30)

## 2.0.1 (2018-10-30)

## 2.0.0 (2018-10-29)

### Breaking Changes

-   `setActiveMetaBoxLocations` action (`core/edit-post`) has been removed.
-   `initializeMetaBoxState` action (`core/edit-post`) has been removed.
-   `initializeEditor` no longer returns an object. Use the `setActiveMetaBoxLocations` action (`core/edit-post`) in place of the existing object's `initializeMetaBoxes` function.
-   `setMetaBoxSavedData` action (`core/edit-post`) has been removed.
-   `getMetaBoxes` selector (`core/edit-post`) has been removed. Use `getActiveMetaBoxLocations` selector (`core/edit-post`) instead.
-   `getMetaBox` selector (`core/edit-post`) has been removed. Use `isMetaBoxLocationActive` selector (`core/edit-post`) instead.

### Internal

-   Add the editor styles support's wrapper className.

### Bug Fixes

-   Hide pinned plugins and block traversal tool from header on mobile.

## 1.0.4 (2018-10-22)

### Bug Fixes

-   Fix fullscreen mode toggle.

## 1.0.3 (2018-10-19)

## 1.0.2 (2018-10-18)

## 1.0.0 (2018-10-10)

### New Features

-   Initial release.
