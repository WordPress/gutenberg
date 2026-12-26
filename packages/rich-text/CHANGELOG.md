<!-- Learn how to maintain this file at https://github.com/WordPress/gutenberg/tree/HEAD/packages#maintaining-changelogs. -->

## Unreleased

### Bug Fixes

-   `toHTMLString`: Close non-void inline objects, preserve their children, and omit comments that would close prematurely ([#85895](https://github.com/WordPress/gutenberg/pull/85895)).

## 9.1.0 (2026-12-16)

### Bug Fixes

-   `useAnchor`: Type `settings` as only the properties the hook reads (`tagName`, `className` and `isActive`), so callers no longer need to pass a full `FormatType` ([#88085](https://github.com/WordPress/gutenberg/pull/88085)).

## 9.0.0 (2026-12-02)

### Breaking Changes

-   `__unstableUseRichText`: Remove the `__unstableIsSelected` prop. A field is selected when it has both `selectionStart` and `selectionEnd` ([#31804](https://github.com/WordPress/gutenberg/pull/31804)).

### Internal

-   Update `colord` dependency to 2.14.0 ([#87252](https://github.com/WordPress/gutenberg/pull/87252)).

## 8.2.0 (2026-11-18)

## 8.1.0 (2026-11-04)

### Bug Fixes

-   Remove the format boundary highlight from a field when the selection moves to another field ([#86168](https://github.com/WordPress/gutenberg/pull/86168)).

## 8.0.0 (2026-10-20)

### Breaking Changes

-   Raise the minimum required Node.js version to `>=22.13.0`, for stable `require(esm)` support ([#84313](https://github.com/WordPress/gutenberg/pull/84313)).
-   Remove refs from `KeyboardShortcutContext` and `InputEventContext` context values and pass `Set`s directly. Also affects the `shortcutsListener` and `inputEventsListener` parameters and replaces the `EventListenersProps` type with `EventCallbacksSet` ([#84545](https://github.com/WordPress/gutenberg/pull/84545)).

### Enhancements

-   Render a value to the DOM or to an HTML string faster by appending each run of identically formatted text at once, instead of one character at a time ([#85177](https://github.com/WordPress/gutenberg/pull/85177)).
-   Type `start` and `end` of `RichTextValue` as optional, since a value has no selection until one is set, and document the return types of the public functions ([#84610](https://github.com/WordPress/gutenberg/pull/84610)).

### Bug Fixes

-   `getTextContent`: Remove every object replacement character from the returned text, not just the first one ([#81526](https://github.com/WordPress/gutenberg/pull/81526)).
-   Fix `replace` for a caret at `0` and patterns with named groups, `insert` and `split` without a selection, `registerFormatType` with `keywords: undefined`, `RichTextShortcut` and `RichTextInputEvent` outside a rich text field, and a `null` format selector result ([#84610](https://github.com/WordPress/gutenberg/pull/84610)).
-   `useRichText`: Keep the formats at the caret for text typed after a paste or undo, instead of splitting the format around it ([#84303](https://github.com/WordPress/gutenberg/pull/84303)).

### Internal

-   Refactor to TypeScript ([#84324](https://github.com/WordPress/gutenberg/pull/84324), [#84365](https://github.com/WordPress/gutenberg/pull/84365), [#84378](https://github.com/WordPress/gutenberg/pull/84378)).

## 7.57.0 (2026-10-07)

### Bug Fixes

-   Declare `react-dom` and `@types/react-dom` as peer dependencies, forwarding the peers of `@wordpress/element`, so strict package managers such as Yarn PnP can resolve them ([#83765](https://github.com/WordPress/gutenberg/pull/83765)).

## 7.56.0 (2026-09-23)

### Bug Fixes

-   `useRichText`: Show the boundary of the active format or object when the editing host around the element has focus, not only when the element itself does ([#83385](https://github.com/WordPress/gutenberg/pull/83385)).
-   `useRichText`: apply every selection change from props, including the second of two consecutive ones, and only while the element or an editing host around it has focus. The hook no longer moves focus to the element; the consumer decides where focus goes ([#82581](https://github.com/WordPress/gutenberg/pull/82581)).

## 7.55.0 (2026-09-10)

### New Features

-   Export the `RichTextFormat` type, describing a single format applied to a range of characters within a `RichTextValue` ([#79486](https://github.com/WordPress/gutenberg/pull/79486)).

### Bug Fixes

-   Restore a rich text element's `contenteditable` attribute when a pointer interaction ends with `pointercancel`, so that swipe scrolling on touch devices no longer leaves text blocks uneditable ([#82598](https://github.com/WordPress/gutenberg/pull/82598)).

## 7.54.0 (2026-08-26)

## 7.53.0 (2026-08-12)


## 7.52.0 (2026-07-29)

## 7.51.0 (2026-07-14)

### Enhancements

-   Widen React peer dependency ranges to `^18 || ^19` to support both React 18 and React 19 environments ([#80024](https://github.com/WordPress/gutenberg/pull/80024)).

### Internal

-   Expose `shortcutsListener` and `inputEventsListener` helpers as private APIs, so rich text fields outside `@wordpress/block-editor` can dispatch the keyboard shortcut and input event callbacks format types register. [#78471](https://github.com/WordPress/gutenberg/pull/78471)

## 7.50.0 (2026-07-01)

## 7.49.0 (2026-06-24)

## 7.48.1 (2026-06-16)

## 7.48.0 (2026-06-10)

### Code Quality

-   Add missing `@types/react` dependency. [#78882](https://github.com/WordPress/gutenberg/pull/78882).

## 7.47.0 (2026-05-27)

## 7.46.0 (2026-05-14)

## 7.45.0 (2026-04-29)

## 7.44.0 (2026-04-15)

## 7.43.0 (2026-04-01)

## 7.42.0 (2026-03-18)

## 7.41.0 (2026-03-04)

## 7.40.0 (2026-02-18)

## 7.39.0 (2026-01-29)

## 7.38.0 (2026-01-16)

## 7.36.0 (2025-11-26)

## 7.35.0 (2025-11-12)

## 7.34.0 (2025-10-29)

## 7.33.0 (2025-10-17)

## 7.32.0 (2025-10-01)

## 7.31.0 (2025-09-17)

## 7.30.0 (2025-09-03)

## 7.29.0 (2025-08-20)

## 7.28.0 (2025-08-07)

## 7.27.0 (2025-07-23)

## 7.26.0 (2025-06-25)

## 7.25.0 (2025-06-04)

## 7.24.0 (2025-05-22)

## 7.23.0 (2025-05-07)

## 7.22.0 (2025-04-11)

## 7.21.0 (2025-03-27)

## 7.20.0 (2025-03-13)

## 7.19.0 (2025-02-28)

## 7.18.0 (2025-02-12)

## 7.17.0 (2025-01-29)

## 7.16.0 (2025-01-15)

## 7.15.0 (2025-01-02)

## 7.14.0 (2024-12-11)

## 7.13.0 (2024-11-27)

## 7.12.0 (2024-11-16)

## 7.11.0 (2024-10-30)

## 7.10.0 (2024-10-16)

## 7.9.0 (2024-10-03)

## 7.8.0 (2024-09-19)

## 7.7.0 (2024-09-05)

## 7.6.0 (2024-08-21)

## 7.5.0 (2024-08-07)

## 7.4.0 (2024-07-24)

## 7.3.0 (2024-07-10)

## 7.2.0 (2024-06-26)

## 7.1.0 (2024-06-15)

## 7.0.0 (2024-05-31)

### Breaking Changes

-   Increase the minimum required Node.js version to v18.12.0 matching long-term support releases ([#31270](https://github.com/WordPress/gutenberg/pull/61930)). Learn more about [Node.js releases](https://nodejs.org/en/about/previous-releases).

## 6.35.0 (2024-05-16)

## 6.34.0 (2024-05-02)

## 6.33.0 (2024-04-19)

## 6.32.0 (2024-04-03)

## 6.31.0 (2024-03-21)

## 6.30.0 (2024-03-06)

## 6.29.0 (2024-02-21)

## 6.28.0 (2024-02-09)

## 6.27.0 (2024-01-24)

## 6.26.0 (2024-01-10)

## 6.25.0 (2023-12-13)

## 6.24.0 (2023-11-29)

## 6.23.0 (2023-11-16)

## 6.22.0 (2023-11-02)

## 6.21.0 (2023-10-18)

## 6.20.0 (2023-10-05)

## 6.19.0 (2023-09-20)

## 6.18.0 (2023-08-31)

## 6.17.0 (2023-08-16)

## 6.16.0 (2023-08-10)

## 6.15.0 (2023-07-20)

## 6.14.0 (2023-07-05)

## 6.13.0 (2023-06-23)

## 6.12.0 (2023-06-07)

## 6.11.0 (2023-05-24)

## 6.10.0 (2023-05-10)

## 6.9.0 (2023-04-26)

## 6.8.0 (2023-04-12)

## 6.7.0 (2023-03-29)

## 6.6.0 (2023-03-15)

## 6.5.0 (2023-03-01)

## 6.4.0 (2023-02-15)

## 6.3.0 (2023-02-01)

## 6.2.0 (2023-01-11)

## 6.1.0 (2023-01-02)

## 6.0.0 (2022-12-14)

### Breaking Changes

-   Updated dependencies to require React 18 ([45235](https://github.com/WordPress/gutenberg/pull/45235))

## 5.20.0 (2022-11-16)

## 5.19.0 (2022-11-02)

### Deprecations

-   Update deprecation message for the `useAnchorRef` hook ([#45195](https://github.com/WordPress/gutenberg/pull/45195)).

## 5.18.0 (2022-10-19)

## 5.17.0 (2022-10-05)

## 5.16.0 (2022-09-21)

### Deprecations

-   Introduced new `useAnchor` hook, which works better with the new `Popover` component APIs. The previous `useAnchorRef` hook is now marked as deprecated, and is scheduled to be removed in WordPress 6.3 ([#43691](https://github.com/WordPress/gutenberg/pull/43691)).

## 5.15.0 (2022-09-13)

## 5.14.0 (2022-08-24)

## 5.13.0 (2022-08-10)

## 5.12.0 (2022-07-27)

## 5.11.0 (2022-07-13)

## 5.10.0 (2022-06-29)

## 5.9.0 (2022-06-15)

## 5.8.0 (2022-06-01)

## 5.7.0 (2022-05-18)

## 5.6.0 (2022-05-04)

## 5.5.0 (2022-04-21)

## 5.4.0 (2022-04-08)

## 5.3.0 (2022-03-23)

## 5.2.0 (2022-03-11)

## 5.1.1 (2022-02-10)

### Bug Fixes

-   Removed unused `@wordpress/dom`, `@wordpress/is-shallow-equal` and `classnames` dependencies ([#38388](https://github.com/WordPress/gutenberg/pull/38388)).

## 5.1.0 (2022-01-27)

## 5.0.0 (2021-07-29)

### Breaking Changes

-   Upgraded React components to work with v17.0 ([#29118](https://github.com/WordPress/gutenberg/pull/29118)). There are no new features in React v17.0 as explained in the [blog post](https://reactjs.org/blog/2020/10/20/react-v17.html).

## 4.2.0 (2021-07-21)

## 4.1.0 (2021-05-20)

## 4.0.0 (2021-05-14)

### Breaking Changes

-   Drop support for Internet Explorer 11 ([#31110](https://github.com/WordPress/gutenberg/pull/31110)). Learn more at https://make.wordpress.org/core/2021/04/22/ie-11-support-phase-out-plan/.
-   Increase the minimum Node.js version to v12 matching Long Term Support releases ([#31270](https://github.com/WordPress/gutenberg/pull/31270)). Learn more at https://nodejs.org/en/about/releases/.

## 3.25.0 (2021-03-17)

## 3.24.0 (2020-12-17)

### New Features

-   Added a store definition `store` for the rich-text namespace to use with `@wordpress/data` API ([#26655](https://github.com/WordPress/gutenberg/pull/26655)).

## 3.3.0 (2019-05-21)

### Internal

-   Removed and renamed undocumented functions and constants:
    -   Removed `charAt`
    -   Removed `getSelectionStart`
    -   Removed `getSelectionEnd`
    -   Removed `insertLineBreak`
    -   Renamed `isEmptyLine` to `__unstableIsEmptyLine`
    -   Renamed `insertLineSeparator` to `__unstableInsertLineSeparator`
    -   Renamed `apply` to `__unstableApply`
    -   Renamed `unstableToDom` to `__unstableToDom`
    -   Renamed `LINE_SEPARATOR` to `__UNSTABLE_LINE_SEPARATOR`
    -   Renamed `indentListItems` to `__unstableIndentListItems`
    -   Renamed `outdentListItems` to `__unstableOutdentListItems`
    -   Renamed `changeListType` to `__unstableChangeListType`

## 3.1.0 (2019-03-06)

### Enhancements

-   Added format boundaries.
-   Removed parameters from `create` to filter out content.
-   Removed the `createLinePadding` from `apply`, which is now built in.
-   Improved format placeholder.
-   Improved dom diffing.

## 3.0.4 (2019-01-03)

## 3.0.3 (2018-12-12)

### Internal

-   Internal performance optimizations to avoid excessive expensive creation of DOM documents.

## 3.0.2 (2018-11-21)

## 3.0.1 (2018-11-20)

## 3.0.0 (2018-11-15)

### Breaking Changes

-   `toHTMLString` always expects an object instead of multiple arguments.

## 2.0.4 (2018-11-09)

## 2.0.3 (2018-11-09)

### Bug Fixes

-   Fix Format Type Assignment During Parsing.
-   Fix applying formats on multiline values without wrapper tags.

## 2.0.2 (2018-11-03)

## 2.0.1 (2018-10-30)

## 2.0.0 (2018-10-30)

-   Remove `@wordpress/blocks` as a dependency.

## 1.0.2 (2018-10-29)

## 1.0.1 (2018-10-19)

## 1.0.0 (2018-10-18)

-   Initial release.
