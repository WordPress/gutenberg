<!-- Learn how to maintain this file at https://github.com/WordPress/gutenberg/tree/HEAD/packages#maintaining-changelogs. -->

## Unreleased

### Internal

-   Read the mobile viewport with `useViewportMatch` from `@wordpress/compose` instead of the `@wordpress/viewport` store, and drop the `@wordpress/viewport` dependency ([#87083](https://github.com/WordPress/gutenberg/pull/87083)).
-   Remove unused internal re-exports, and the `open` value that the widget settings toggle hook returned but nothing read ([#88777](https://github.com/WordPress/gutenberg/pull/88777)).

## 0.14.0 (2026-12-16)

### Enhancements

-   The widget toolbar and the widget tile in edit mode hide their stroke, since the `--wpds-shadow-outer-xs` token now draws their edge ([#88013](https://github.com/WordPress/gutenberg/pull/88013)).
-   The widget toolbar and the widget tile in edit mode use the `--wpds-shadow-outer-xs` design token, so their shadow follows the background of the surrounding `ThemeProvider` ([#87894](https://github.com/WordPress/gutenberg/pull/87894)).

### Bug Fixes

-   Widget header: reserve the full title width when fitting inline controls and add a buffer before expanding them to prevent flicker while resizing ([#86794](https://github.com/WordPress/gutenberg/pull/86794)).

## 0.13.0 (2026-12-02)

### Bug Fixes

-   Widget frame: keep the card padding below a framed body when a footer follows, so the widget's last line no longer sits on the footer divider ([#87238](https://github.com/WordPress/gutenberg/pull/87238)).

### Internal

-   Update `@testing-library/user-event` development dependency to 14.6.13 ([#87240](https://github.com/WordPress/gutenberg/pull/87240)).
-   Update `uuid` dependency to 14.0.3 ([#87242](https://github.com/WordPress/gutenberg/pull/87242)).
-   Update Storybook development dependencies to 10.6.8 ([#87255](https://github.com/WordPress/gutenberg/pull/87255)).
-   Update `vitest` development dependency to 5.1.1 ([#87254](https://github.com/WordPress/gutenberg/pull/87254)).

## 0.12.0 (2026-11-18)

### Bug Fixes

-   Widget inserter: show the "View options" popover above the Add widget dialog ([#86599](https://github.com/WordPress/gutenberg/pull/86599)).

### Internal

-   Widget footer: stop setting `rel="noopener noreferrer"` on actions that open in a new tab, as browsers already apply `noopener` to `target="_blank"` links ([#86486](https://github.com/WordPress/gutenberg/pull/86486)).
-   Update the Storybook development dependencies to 10.6.6 ([#86507](https://github.com/WordPress/gutenberg/pull/86507)).
-   Update the Vitest development dependency to 5.1.0 ([#86509](https://github.com/WordPress/gutenberg/pull/86509)).

## 0.11.0 (2026-11-04)

-   Widget footer: keep one strip height (text line plus padding) whatever affordances it holds, so a compact control or a runtime action no longer moves the divider or shrinks the body ([#85237](https://github.com/WordPress/gutenberg/pull/85237)).

### Breaking Changes

-   The package no longer steps a host-provided column count down at `960px` and `600px` of container width. `gridSettings.columns` travels to the `@wordpress/grid` surface untouched, as a number or as a map from container width to count, so a host that passed a count and relied on the steps now states them: `columns: { 0: 1, 600: 2, 960: <count> }`. A host that sets neither `columns` nor `minColumnWidth` gets the same three steps as before, now `DEFAULT_GRID.columns` ([#85228](https://github.com/WordPress/gutenberg/pull/85228)).
-   Honor any positive `gridSettings.rowHeight` as-is. `normalizeGridSettings` no longer snaps the value to `ROW_HEIGHT_PRESETS`; it only fills an absent or invalid value with the default ([#85228](https://github.com/WordPress/gutenberg/pull/85228)).

### Enhancements

-   Honor `gridSettings.minColumnWidth` as a per-column floor: the surface fits as many columns as the container allows at that width, capped by `columns` when set ([#85228](https://github.com/WordPress/gutenberg/pull/85228)).
-   `WidgetHeader`: Use the help icon for infotips ([#85309](https://github.com/WordPress/gutenberg/pull/85309)).

### Bug Fixes

-   Generated CSS module class names now change whenever their CSS changes, so they differ from earlier versions. Two versions of the package loaded on the same page, such as one in WordPress Core and an older copy bundled in a plugin, no longer apply their styles to each other's elements ([#85900](https://github.com/WordPress/gutenberg/pull/85900)).

### Internal

-   Update the Vitest development dependency to 5.0.5 ([#86173](https://github.com/WordPress/gutenberg/pull/86173)).
-   Update Storybook development dependencies to 10.6.5 ([#86172](https://github.com/WordPress/gutenberg/pull/86172)).

## 0.10.0 (2026-10-20)

### Breaking Changes

-   Raise the minimum required Node.js version to `>=22.13.0`, for stable `require(esm)` support ([#84313](https://github.com/WordPress/gutenberg/pull/84313)).

### Internal

-   Update `@testing-library/user-event` to 14.6.8 for Widget Dashboard tests ([#85068](https://github.com/WordPress/gutenberg/pull/85068)).
-   Type the dashboard commands with `CommandConfig` from `@wordpress/commands` ([#84315](https://github.com/WordPress/gutenberg/pull/84315)).
-   Reference the `@wordpress/commands` build project in the TypeScript configs ([#84377](https://github.com/WordPress/gutenberg/pull/84377)).

## 0.9.0 (2026-10-07)

### Breaking Changes

-   Upgrade React to v19 ([#83941](https://github.com/WordPress/gutenberg/pull/83941)).

### New Features

-   Runtime actions: the footer and the More menu place the actions a mounted widget declares through `useWidgetActions`, merged with the type's actions by `id`. A `callback` action mounts a button, disabled while a promise it returns settles ([#83877](https://github.com/WordPress/gutenberg/pull/83877)).

### Enhancements

-   Use the `inertValue` helper to set `inert` attributes, for better React 18/19 compatibility ([#83871](https://github.com/WordPress/gutenberg/pull/83871)).

### Bug Fixes

-   Widget error boundary: Explicitly announce widget errors with polite priority ([#82737](https://github.com/WordPress/gutenberg/pull/82737)).

### Internal

-   Update consumers to the renamed `ButtonLink`, `Dialog.CloseIconButton`, and `Drawer.CloseIconButton` components from `@wordpress/ui` ([#83789](https://github.com/WordPress/gutenberg/pull/83789)).
-   Remove the lint suppression for `Notice` from `@wordpress/ui`, which is now recommended ([#82685](https://github.com/WordPress/gutenberg/pull/82685)).

## 0.8.0 (2026-09-23)

### Enhancements

-   Tile padding defaults to `--wpds-dimension-padding-lg` instead of the
    Card's `--wpds-dimension-padding-2xl`, and the header/body gap follows it;
    `--wp-widget-dashboard-tile-padding` still overrides both
    ([#82961](https://github.com/WordPress/gutenberg/pull/82961)).
-   Show the selected widget width in its options menu and add an ellipsis to
    the reset action that opens a confirmation dialog ([#81929](https://github.com/WordPress/gutenberg/pull/81929)).
-   Widget header: a title the row clips is shown in full in the header
    infotip, which now also opens on hover and appears for a clipped title
    even when the widget declares no help note
    ([#82226](https://github.com/WordPress/gutenberg/pull/82226)).

### Internal

-   Disable `custom-property-pattern` for this package so private `--_wp-*` tokens remain allowed ([#83075](https://github.com/WordPress/gutenberg/pull/83075)).
-   Route link actions through `HostLink` from `@wordpress/widget-primitives`,
    replacing the per-surface host link gating and `getActionRoute`
    ([#82952](https://github.com/WordPress/gutenberg/pull/82952)).
-   Use UI Spinner and remove the direct Components dependency ([#82837](https://github.com/WordPress/gutenberg/pull/82837)).
-   Migrate dashboard menus from the private Components API to the public
    `@wordpress/ui` Menu ([#81929](https://github.com/WordPress/gutenberg/pull/81929)).
-   Run rendered Widget Dashboard tests in Vitest Browser Mode ([#80995](https://github.com/WordPress/gutenberg/pull/80995)).

## 0.7.0 (2026-09-10)

### New Features

-   `WidgetDashboard.Policy`: a provider that governs the dashboards below
    it through `canPerform( request )`. Operations: `customize` (the
    Customize button and the matching commands), `insert` (what the
    inserter offers; a rejected type keeps rendering where already
    placed), and per instance `remove`, `move`, `resize`, and `edit`
    (the tile controls and gestures; a widget denied `edit` receives no
    `setAttributes`). Nested policies compose restrictively. Exports the
    `DashboardOperationRequest`, `DashboardInstanceOperation`,
    `DashboardInstanceOperationRequest`, and `CanPerformDashboardOperation`
    types ([#81967](https://github.com/WordPress/gutenberg/pull/81967)).
-   The Add widget button and command show only while the policy lets some
    registered type be inserted
    ([#81967](https://github.com/WordPress/gutenberg/pull/81967)).
-   `WidgetDashboard.Policy` governs `reset`: the Reset to default entry in
    the overflow menu, the `core/dashboard/reset-to-default` command, and
    the confirmation prompt are hidden while the policy denies it
    ([#82255](https://github.com/WordPress/gutenberg/pull/82255)).

### Enhancements

-   `gridSettings.columns` now sets the wide-container column count (floored,
    with a floor of one); the responsive steps scale from it.
    `WIDGET_DASHBOARD_COLUMN_COUNT` is the default when the host sets
    nothing, and the wp-admin dashboard pins it where it reads its stored
    settings, so preferences persisted by the removed Columns control stay
    inert ([#82204](https://github.com/WordPress/gutenberg/pull/82204)).
-   The staging layer enforces the policy on every instance operation,
    whichever trigger staged the mutation: a denied `move` holds the
    instance's index, a denied `resize` keeps its spans, a denied `edit`
    keeps its attributes, and a new instance of a rejected type is
    dropped ([#82256](https://github.com/WordPress/gutenberg/pull/82256)).

### Documentation

-   Policy contract: instance operations carry `widgetType` only while
    the type is registered; a gone plugin or a failed load leaves it
    absent, so locks keyed on the type do not fire
    ([#82256](https://github.com/WordPress/gutenberg/pull/82256)).

### Internal

-   Remove unused dependency `@wordpress/primitives` ([#82103](https://github.com/WordPress/gutenberg/pull/82103)).
-   Remove tsconfig project references to packages that are not dependencies ([#82106](https://github.com/WordPress/gutenberg/pull/82106)).
-   Declare the `@storybook/addon-docs` development dependency used by the package's story documentation ([#82676](https://github.com/WordPress/gutenberg/pull/82676)).

### Bug Fixes

-   Keep the plain anchor for a `download: ''` link action
    ([#82073](https://github.com/WordPress/gutenberg/pull/82073)).

## 0.6.0 (2026-08-26)

### New Features

-   Widget chrome footer: `relevance: 'high'` actions mount as leading text
    links (declared icon as prefix) in a persistent strip under the widget
    body, `'medium'` as trailing compact affordances (icon-only with a
    declared icon); the "More" menu keeps the rest, and full-bleed widgets
    keep every action in the menu
    ([#81556](https://github.com/WordPress/gutenberg/pull/81556)).
-   A link action whose target the host recognizes as one of its own routes
    (the `links` capability from `useWidgetHost`) mounts the host router's
    link and navigates client-side; `download` and `openInNewTab` keep the
    plain anchor ([#81740](https://github.com/WordPress/gutenberg/pull/81740)).

### Documentation

-   Add a `HostLinks` story: a demo host whose `links` capability turns an
    in-app action target into a client-side route link, beside a plain
    anchor and a download
    ([#81740](https://github.com/WordPress/gutenberg/pull/81740)).

### Internal

-   Point tsconfig references at split dependencies' build projects. ([#81509](https://github.com/WordPress/gutenberg/pull/81509), [#81515](https://github.com/WordPress/gutenberg/pull/81515), [#81516](https://github.com/WordPress/gutenberg/pull/81516), [#81518](https://github.com/WordPress/gutenberg/pull/81518))
-   Split tsconfig into a build project and a default dev project so dev files are type checked without publishing their declarations. ([#81514](https://github.com/WordPress/gutenberg/pull/81514))

## 0.5.0 (2026-08-12)

### New Features

-   Tile spacing is host-tunable via `--wp-widget-dashboard-tile-padding` and
    `--wp-widget-dashboard-tile-header-gap`; the header gap follows the tile
    padding unless set apart ([#81352](https://github.com/WordPress/gutenberg/pull/81352)).
-   The actions "More" menu renders each action's resolved icon as the menu
    item prefix ([#81275](https://github.com/WordPress/gutenberg/pull/81275)).

### Enhancements

-   Widget chrome and picker preview chrome: preserve their flex-column layout
    when host styles reset semantic elements ([#80570](https://github.com/WordPress/gutenberg/pull/80570)).

### Documentation

-   Describe what the "More" menu mounts for a link fulfillment ([#80974](https://github.com/WordPress/gutenberg/pull/80974)).

### Internal

-   Widget actions menu: render the action icon directly; the widget types
    contract guarantees a renderable element ([#81381](https://github.com/WordPress/gutenberg/pull/81381)).
-   Remove obsolete dependency grouping comments as part of the repository-wide separator-free import migration. ([#81248](https://github.com/WordPress/gutenberg/pull/81248))

## 0.4.0 (2026-07-29)

### New Features

-   Surface a widget's declared `actions` in the tile chrome as a "More"
    menu of links ([#80363](https://github.com/WordPress/gutenberg/pull/80363)).

### Enhancements

-   Widget settings: use the `drawerRight` icon for the per-tile settings
    trigger instead of `moreVertical` ([#80208](https://github.com/WordPress/gutenberg/pull/80208)).
-   Widget toolbar: when the tile header lacks room for the inline attribute
    controls, the promoted fields collapse into a dropdown; the settings
    trigger stays in the toolbar ([#80208](https://github.com/WordPress/gutenberg/pull/80208)) ([#80423](https://github.com/WordPress/gutenberg/pull/80423])).

### Documentation

-   Prefer a static CSV asset over a `data:` URL in the goal-progress story ([#80510](https://github.com/WordPress/gutenberg/pull/80510)).
-   Add/improve default story and documentation ([#80423](https://github.com/WordPress/gutenberg/pull/80423])).
-   Document how attribute `relevance` maps to surfaces: the prominent
    surface, the settings surface, and the measured collapse ([#80208](https://github.com/WordPress/gutenberg/pull/80208)).

### Internal

-   Update Jest type definitions to v30 ([#80767](https://github.com/WordPress/gutenberg/pull/80767)).
-   Add a Storybook story reproducing the tile header with multiple
    high-relevance inline attribute controls ([#80208](https://github.com/WordPress/gutenberg/pull/80208)).
-   Mark the default runtime module `import()` with `@vite-ignore` alongside
    `webpackIgnore`, silencing Vite's import-analysis warning ([#80208](https://github.com/WordPress/gutenberg/pull/80208)).

## 0.3.0 (2026-07-14)

-   Remove layout-settings editing: the customize-toolbar button, the
    settings drawer, the layout-model switch commands, and the
    `onGridSettingsChange` prop. `gridSettings` is now read-only rendering
    configuration; the consumer owns the values and their persistence.

### New Features

-   Widget toolbar: edit high-relevance widget attributes inline from the
    tile toolbar.

### Enhancements

-   Widen React peer dependency ranges to `^18 || ^19` to support both React 18 and React 19 environments ([#80024](https://github.com/WordPress/gutenberg/pull/80024)).
-   Widget grid: reserve top paint space for outward tile focus rings so scroll
    containers do not clip the widget chrome outline ([#79990](https://github.com/WordPress/gutenberg/pull/79990)).

### Internal

-   Rename CSS Module class selectors to kebab-case and drop the package
    suppressions from `stylelint-suppressions.json` ([#79990](https://github.com/WordPress/gutenberg/pull/79990)).
-   `WidgetHeader`: surface the widget type's `help` note as an infotip
    beside the title: a click-open popover with the note and its links.
-   Widget inserter: render more accurate widget previews.
-   Widget settings: anchor the settings drawer to the right edge and
    toggle it from the gear button.
-   Restructure the tile chrome: extract `WidgetHeader` and `WidgetFrame`,
    and move widget and layout controls into toolbar chips.

## 0.2.0 (2026-07-01)

## 0.1.0 (2026-06-24)

### New Features

-   Initial experimental release. Depends on WordPress core-private APIs and is
    intended to run inside WordPress core; not yet safe to consume as a
    standalone npm dependency from an external plugin.
-   `<WidgetDashboard>`: stateless compound component that renders an
    editable grid of widget instances, with staging of in-progress edits.
    Composable parts ship in the default composition (`Actions`, `Widgets`,
    `WidgetChrome`, `NoWidgetsState`, `Commands`); the inserter and the
    layout/widget settings overlays are mounted by the engine.
-   Grid-settings kit for host-side persistence: `WidgetGridSettings`,
    `DEFAULT_GRID`, `normalizeGridSettings`, `ROW_HEIGHT_PRESETS`,
    `DEFAULT_ROW_HEIGHT`, and `WIDGET_DASHBOARD_COLUMN_COUNT`.
