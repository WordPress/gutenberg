<!-- Learn how to maintain this file at https://github.com/WordPress/gutenberg/tree/HEAD/packages#maintaining-changelogs. -->

## Unreleased

## 5.4.0 (2026-12-16)

### Enhancements

-   `focus.focusable.find` accepts a `Document` as its `context` in its type. The function already supported it ([#88086](https://github.com/WordPress/gutenberg/pull/88086)).

### Bug Fixes

-   `getRectangleFromRange`: Measure a caret in or next to an empty text node from the text or line break next to it. Before, `isVerticalEdge` and `isHorizontalEdge` could return `false` for a caret on an empty first line (Chromium, WebKit) or at the end of a format at the end of a field (Firefox), so arrow keys did not leave the field ([#88653](https://github.com/WordPress/gutenberg/pull/88653)).

## 5.3.0 (2026-12-02)

### Internal

-   Add private helpers that read CSS transforms, and a dependency on `@wordpress/private-apis` ([#87406](https://github.com/WordPress/gutenberg/pull/87406)).

## 5.2.0 (2026-11-18)

### Bug Fixes

-   `safeHTML`: Also strip script URLs and the `object`, `embed`, `base`, `meta`, `noscript` and `template` elements, sandbox iframes that the same-origin policy doesn't isolate, and no longer return markup that changes when it is parsed again ([#86176](https://github.com/WordPress/gutenberg/pull/86176)).

## 5.1.0 (2026-11-04)

### Bug Fixes

-   `isVerticalEdge` and `isHorizontalEdge`: No longer scroll the page to find the edge, and find the vertical edge when it is just outside the viewport ([#85408](https://github.com/WordPress/gutenberg/pull/85408)).
-   Make the `inline` argument to `removeInvalidHTML` optional in its types, matching existing behavior ([#85161](https://github.com/WordPress/gutenberg/pull/85161)).

### Internal

-   Convert the remaining tests to TypeScript ([#85161](https://github.com/WordPress/gutenberg/pull/85161)).

## 5.0.0 (2026-10-20)

### Breaking Changes

-   Raise the minimum required Node.js version to `>=22.13.0`, for stable `require(esm)` support ([#84313](https://github.com/WordPress/gutenberg/pull/84313)).

### Enhancements

-   Refine the public types: `getScrollContainer` types `direction` as a union, `isEmpty` takes any `Node`, `isFormElement` accepts a missing element, `getPhrasingContentSchema` returns `ContentSchema`, `allowEmpty` is optional in a `Schema` item, and `Schema` and `SchemaItem` are exported ([#84317](https://github.com/WordPress/gutenberg/pull/84317)).

### Bug Fixes

-   `getOffsetParent`: Fix an infinite loop when the parent of the node is not an element ([#84374](https://github.com/WordPress/gutenberg/pull/84374)).

### Internal

-   Refactor to TypeScript ([#84317](https://github.com/WordPress/gutenberg/pull/84317)).

## 4.57.0 (2026-10-07)

## 4.56.0 (2026-09-23)

### Bug Fixes

-   `getRectangleFromRange`: Measure a collapsed range on an element at the text position next to it instead of inserting a temporary text node under the caret ([#82977](https://github.com/WordPress/gutenberg/pull/82977)).
-   `focusable.find`: Return linked image-map areas when their mapped image is visible and outside an inert subtree ([#82736](https://github.com/WordPress/gutenberg/pull/82736)).

## 4.55.0 (2026-09-10)

### Bug Fixes

-   `focusable.find`: Exclude elements hidden by CSS `visibility` or `content-visibility` while preserving explicitly visible descendants ([#82574](https://github.com/WordPress/gutenberg/pull/82574)).

## 4.54.0 (2026-08-26)

### Bug Fixes

-   `cleanNodeList`: Unwrap whitespace-only phrasing content elements instead of removing them, so pasting content like `a<em> </em>b` no longer loses the space between words ([#76696](https://github.com/WordPress/gutenberg/pull/76696)).

## 4.53.0 (2026-08-12)


## 4.52.0 (2026-07-29)

## 4.51.0 (2026-07-14)

### Bug Fixes

-   `placeCaretAtEdge`: only place a caret when the container is itself an editable element, not when it merely inherits content editability from an editing host ancestor ([#79105](https://github.com/WordPress/gutenberg/pull/79105)).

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

## 3.58.0 (2024-05-16)

## 3.57.0 (2024-05-02)

## 3.56.0 (2024-04-19)

## 3.55.0 (2024-04-03)

-   fix return types of `focus.tabbable` methods to be `HTMLElement` instead of `Element`.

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

-   `getRectangleFromRange` may now return `null`.

## 3.13.0 (2022-07-13)

## 3.12.0 (2022-06-29)

## 3.11.0 (2022-06-15)

## 3.10.0 (2022-06-01)

## 3.9.0 (2022-05-18)

### Deprecations

-   Deprecate `isNumberInput`, as it is no longer used internally ([#40896](https://github.com/WordPress/gutenberg/pull/40896)).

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

## 2.18.0 (2021-04-29)

### New Features

-   Export type definitions.

## 2.17.0 (2021-03-17)

## 2.11.0 (2020-06-15)

### New Features

-   Add `documentHasUncollapsedSelection` to inquire about ranges of selected text in the document, including the separately managed selections inside <input> and <textarea> elements.

## 2.10.0 (2020-05-28)

### New Features

-   Add `documentHasTextSelection` to inquire specifically about ranges of selected text, in addition to the existing `documentHasSelection`.

## 2.1.0 (2019-03-06)

### Bug Fixes

-   Update `isHorizontalEdge` to account for empty text nodes.
-   `tabbables.find` considers at most a single radio input for a given name. The checked input is given priority, falling back to the first in the tabindex-sorted set if there is no checked input.

## 2.0.8 (2019-01-03)

## 2.0.7 (2018-11-20)

## 2.0.6 (2018-11-09)

## 2.0.5 (2018-11-09)

## 2.0.4 (2018-10-19)

## 2.0.3 (2018-10-18)

## 2.0.0 (2018-09-05)

### Breaking Changes

-   Change how required built-ins are polyfilled with Babel 7 ([#9171](https://github.com/WordPress/gutenberg/pull/9171)). If you're using an environment that has limited or no support for ES2015+ such as lower versions of IE then using [core-js](https://github.com/zloirock/core-js) or [@babel/polyfill](https://babeljs.io/docs/en/next/babel-polyfill) will add support for these methods.
