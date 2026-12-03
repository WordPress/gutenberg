<!-- Learn how to maintain this file at https://github.com/WordPress/gutenberg/tree/HEAD/packages#maintaining-changelogs. -->

## Unreleased

### Bug Fixes

-   `DashboardGrid` and `DashboardLanes` mount tiles after they measure their container, so a tile that reads its span or size when it mounts gets the measured column count instead of one column. Tiles are not in the DOM in the surface's first commit, so a parent's mount effect or a ref callback on the surface no longer finds them, and server-rendered markup has no tiles ([#86508](https://github.com/WordPress/gutenberg/pull/86508)).
-   `DashboardGrid` and `DashboardLanes` measure their content box when they mount, so a surface with padding or a border resolves the same column count at mount as after the ResizeObserver reports ([#86508](https://github.com/WordPress/gutenberg/pull/86508)).

## 0.13.0 (2026-12-02)

### Internal

-   Update Storybook development dependencies to 10.6.8 ([#87255](https://github.com/WordPress/gutenberg/pull/87255)).
-   Update `vitest` development dependency to 5.1.1 ([#87254](https://github.com/WordPress/gutenberg/pull/87254)).

## 0.12.0 (2026-11-18)

### Internal

-   Update the Storybook development dependencies to 10.6.6 ([#86507](https://github.com/WordPress/gutenberg/pull/86507)).
-   Update the Vitest development dependency to 5.1.0 ([#86509](https://github.com/WordPress/gutenberg/pull/86509)).

## 0.11.0 (2026-11-04)

### Enhancements

-   `DashboardGrid` and `DashboardLanes` accept `columns` as a `Column Steps` map from container width to count. ([#85216](https://github.com/WordPress/gutenberg/pull/85216)).

### Bug Fixes

-   Generated CSS module class names now change whenever their CSS changes, so they differ from earlier versions. Two versions of the package loaded on the same page, such as one in WordPress Core and an older copy bundled in a plugin, no longer apply their styles to each other's elements ([#85900](https://github.com/WordPress/gutenberg/pull/85900)).
-   Preserve tile content semantics when dragging is disabled in `DashboardGrid` and `DashboardLanes` ([#84869](https://github.com/WordPress/gutenberg/pull/84869)).

### Internal

-   Update the Vitest development dependency to 5.0.5 ([#86173](https://github.com/WordPress/gutenberg/pull/86173)).
-   Update Storybook development dependencies to 10.6.5 ([#86172](https://github.com/WordPress/gutenberg/pull/86172)).
-   Type check tests through the default dev project, replacing `tsconfig.test.json` ([#85516](https://github.com/WordPress/gutenberg/pull/85516)).

## 0.10.0 (2026-10-20)

### Breaking Changes

-   Raise the minimum required Node.js version to `>=22.13.0`, for stable `require(esm)` support ([#84313](https://github.com/WordPress/gutenberg/pull/84313)).

### Internal

-   Use the `RefObject` React type instead of `MutableRefObject` which is deprecated in React 19 types ([#84550](https://github.com/WordPress/gutenberg/pull/84550)).

## 0.9.0 (2026-10-07)

### Breaking Changes

-   Upgrade React to v19 ([#83941](https://github.com/WordPress/gutenberg/pull/83941)).

### Enhancements

-   Use the `inertValue` helper to set `inert` attributes, for better React 18/19 compatibility ([#83871](https://github.com/WordPress/gutenberg/pull/83871)).

## 0.8.0 (2026-09-23)

### Internal

-   Remove obsolete Jest test dependencies and types ([#82975](https://github.com/WordPress/gutenberg/pull/82975)).
-   Disable `custom-property-pattern` for this package so private `--_wp-*` tokens remain allowed ([#83075](https://github.com/WordPress/gutenberg/pull/83075)).
-   Run rendered Grid tests in Vitest Browser Mode ([#80995](https://github.com/WordPress/gutenberg/pull/80995)).

## 0.7.0 (2026-09-10)

### New Features

-   Layout items accept `draggable` and `resizable` flags. A non-draggable
    item is pinned: it cannot be dragged and holds its index while the
    other items reorder; a non-resizable item keeps its size
    ([#81967](https://github.com/WordPress/gutenberg/pull/81967)).
-   `DashboardGrid` and `DashboardLanes` accept `itemLimits`: per-item minimum and maximum tile sizes in pixels (`GridItemLimits`; width-only `GridItemWidthLimits` on lanes), enforced on rendered spans and resize gestures without being written into the layout ([#81899](https://github.com/WordPress/gutenberg/pull/81899)).

### Internal

-   Remove unused dependency `@dnd-kit/utilities` ([#82103](https://github.com/WordPress/gutenberg/pull/82103)).

## 0.6.0 (2026-08-26)

### Internal

-   Rename CSS module class names to kebab-case to satisfy `selector-class-pattern`. ([#82053](https://github.com/WordPress/gutenberg/pull/82053))
-   Point tsconfig references at split dependencies' build projects. ([#81514](https://github.com/WordPress/gutenberg/pull/81514), [#81518](https://github.com/WordPress/gutenberg/pull/81518))
-   Split tsconfig into a build project and a default dev project; story and test declarations are no longer published to npm. ([#81509](https://github.com/WordPress/gutenberg/pull/81509))

## 0.5.0 (2026-08-12)

### Internal

-   Remove obsolete dependency grouping comments as part of the repository-wide separator-free import migration. ([#81248](https://github.com/WordPress/gutenberg/pull/81248))

## 0.4.0 (2026-07-29)

### Internal

-   Update Jest type definitions to v30 ([#80767](https://github.com/WordPress/gutenberg/pull/80767)).

## 0.3.0 (2026-07-14)

### Enhancements

-   Widen React peer dependency ranges to `^18 || ^19` to support both React 18 and React 19 environments ([#80024](https://github.com/WordPress/gutenberg/pull/80024)).

## 0.2.0 (2026-07-01)

## 0.1.0 (2026-06-24)

### New Features

-   Initial experimental release. Ships two layout components sharing
    the same layout-as-data contract (a `layout` array keyed by child
    `key`, `editMode`, and `onChangeLayout` / `onPreviewLayout`
    callbacks):
    -   `DashboardGrid`, a 2D packed grid with explicit
        `(width, height)` spans, drag-to-reorder, and resize handles.
    -   `DashboardLanes`, a masonry-style surface aligned with the
        WebKit `display: grid-lanes` spec. Tiles declare a column span
        only; heights are driven by content; placement follows a
        source-ordered, shortest-lane skyline with a `flow-tolerance`
        tiebreaker. Uses the native engine when supported and falls
        back to a JS-driven polyfill otherwise.
-   Keyboard-accessible drag-to-reorder on both surfaces, with sibling
    tiles animating into place on reflow (respects
    `prefers-reduced-motion`).
-   `renderResizeHandle`, `renderDragPreview`, and `renderGridOverlay`
    render props on both surfaces for consumers that need custom
    interaction chrome.
-   CSS custom properties for theming the tile gap, drag preview,
    placeholder, resize preview, and edit-mode overlay without
    touching package internals.
-   Export the `DashboardGridLayoutItem`, `DashboardGridProps`,
    `DashboardLanesLayoutItem`, `DashboardLanesProps`,
    `DragPreviewRenderProps`, `GridOverlayRenderProps`, `ResizeDelta`,
    and `ResizeHandleRenderProps` types.
