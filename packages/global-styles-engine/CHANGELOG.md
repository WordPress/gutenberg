<!-- Learn how to maintain this file at https://github.com/WordPress/gutenberg/tree/HEAD/packages#maintaining-changelogs. -->

## Unreleased

### Enhancements

-   Output a custom duotone, a list of colors in a block's `filter.duotone`, as `filter: url(#id)` with a matching SVG filter, including in block style variations ([#84670](https://github.com/WordPress/gutenberg/pull/84670)).

### Bug Fixes

-   Skip presets that are missing a `slug` when generating custom properties and preset classes, instead of throwing a `TypeError` that crashes the editor ([#81075](https://github.com/WordPress/gutenberg/pull/81075)).

## 2.4.0 (2026-12-16)

## 2.3.0 (2026-12-02)

### New Features

-   Add the `transform.rotate` setting, and render `transform` styles such as `rotate` ([#86240](https://github.com/WordPress/gutenberg/pull/86240)).
-   Add the `transform.translate` setting ([#86282](https://github.com/WordPress/gutenberg/pull/86282)).
-   Add the `transform.scale` setting ([#86727](https://github.com/WordPress/gutenberg/pull/86727)).
-   Fit a block or block style variation rotated in Global Styles to its content when its block sets `supports.transform.fitContent` to `true` and it sits in a flow layout. A block keeps its width when it sets a width, uses fit text or sets its own rotation, such as `0deg`. A fitted block moves to where its text alignment puts the text. A zero rotation in Global Styles adds no fit ([#86891](https://github.com/WordPress/gutenberg/pull/86891)).

### Bug Fixes

-   Type Definitions: Add `customFontSize` and `lineHeight` to `TypographySettings`, `gradient` to `GlobalStylesStyles[ 'color' ]`, and `':hover'` state to `GlobalStylesStyles[ 'blocks' ]` ([#87122](https://github.com/WordPress/gutenberg/pull/87122)).
-   A breakpoint pseudo-state, such as `@mobile` `:hover`, undoes a text gradient set by the default pseudo-state when it sets a box clip or text color ([#86245](https://github.com/WordPress/gutenberg/pull/86245)).

### Internal

-   Update `colord` dependency to 2.14.0 ([#87252](https://github.com/WordPress/gutenberg/pull/87252)).

## 2.2.0 (2026-11-18)

### Bug Fixes

-   Put the text clip resets of a state or block style variation on the block's `color` and `background` feature selectors, so a text colour over a text gradient shows on blocks like Search ([#86246](https://github.com/WordPress/gutenberg/pull/86246)).
-   Add the missing `dimensions.aspectRatios` entry to `PRESET_METADATA`, so the editor outputs the `--wp--preset--aspect-ratio--*` variables ([#86049](https://github.com/WordPress/gutenberg/pull/86049)).

## 2.1.0 (2026-11-04)

### New Features

-   Add `:hover`, `:focus`, `:focus-visible`, and `:active` support for the `select` element ([#81644](https://github.com/WordPress/gutenberg/pull/81644)).

### Bug Fixes

-   Layout: Pair the physical `float` on `.alignleft` and `.alignright` with physical margins, so the gap beside a floated block falls between it and the wrapping text in RTL languages instead of against the container edge ([#83520](https://github.com/WordPress/gutenberg/pull/83520)).

### Internal

-   Type the `spacing.spacingSizes` and `border.radiusSizes` settings ([#84950](https://github.com/WordPress/gutenberg/pull/84950)).
-   Accept the boolean and sides forms of the `padding`, `margin` and `blockGap` spacing settings, and `false` for the unsupported `contentSize` and `wideSize` layout settings ([#84989](https://github.com/WordPress/gutenberg/pull/84989)).

## 2.0.0 (2026-10-20)

### Breaking Changes

-   Raise the minimum required Node.js version to `>=22.13.0`, for stable `require(esm)` support ([#84313](https://github.com/WordPress/gutenberg/pull/84313)).
-   Stop normalizing deprecated style state aliases and falling back to legacy style paths; global styles must use canonical state keys ([#84531](https://github.com/WordPress/gutenberg/pull/84531)).

### New Features

-   Add `:required`, `:user-valid`, `:user-invalid`, `:focus`, `:focus-visible`, and `::placeholder` support for the `textInput` element ([#71634](https://github.com/WordPress/gutenberg/pull/71634)).

### Enhancements

-   `__unstableGeneratePreviewStateStyles` accepts an element name, such as `link`, as well as a block name ([#83787](https://github.com/WordPress/gutenberg/pull/83787)).

## 1.24.0 (2026-10-07)

### New Features

-   Accept `background.backgroundClip` as a valid theme.json setting ([#77141](https://github.com/WordPress/gutenberg/pull/77141)).

### Bug Fixes

-   Declare `react`, `react-dom`, and their types as peer dependencies, forwarding the peers of `@wordpress/data`, so strict package managers such as Yarn PnP can resolve them ([#83765](https://github.com/WordPress/gutenberg/pull/83765)).

## 1.23.0 (2026-09-23)

### New Features

-   Add text shadow settings and presets ([#79584](https://github.com/WordPress/gutenberg/pull/79584)).

### Bug Fixes

-   `generateGlobalStyles`: Treat a missing `spacing.blockGap` setting like a `null` one, as the server's `isset()` check does. WordPress stores `null` for themes that do not opt into block gap, but `getSetting` returns `undefined` for it, so the editor considered block gap supported and rendered the global block gap instead of the fallback gap styles the front end renders, such as the Columns block's `2em` default ([#82401](https://github.com/WordPress/gutenberg/pull/82401)).

## 1.22.0 (2026-09-10)

### Bug Fixes

-   `getResolvedValue`: Return a copy when resolving a theme-relative (`file:./…`) URL instead of writing the resolved URL onto the given object, which could be the caller's own value or, via a `ref`, an object aliased by the user or theme config ([#82278](https://github.com/WordPress/gutenberg/pull/82278)).

## 1.21.0 (2026-08-26)

### Bug Fixes

-   Use the row block spacing value for Flow and Constrained layouts when Global Styles defines separate row and column values ([#81476](https://github.com/WordPress/gutenberg/pull/81476)).
-   Generate SVG filters for user-defined duotone presets, not just theme and default ones. A duotone a user had created rendered on the front end but had no filter in the editor, so applying it showed no preview ([#81605](https://github.com/WordPress/gutenberg/pull/81605)).

### Internal

-   Split tsconfig into a build project and a default dev project so dev files are type checked without publishing their declarations. ([#81514](https://github.com/WordPress/gutenberg/pull/81514))

## 1.20.0 (2026-08-12)

### Bug Fixes

-   Report changes to site-wide border, shadow, outline, filter and dimensions in the global styles changelist. These are rendered by the styles engine but were not compared, so changing only one of them was reported as no change at all ([#81407](https://github.com/WordPress/gutenberg/pull/81407)).
-   Render block element styles defined only inside responsive viewport states.
## 1.19.0 (2026-07-29)

### Internal

-   Update `memize` to 2.1.1 ([#80764](https://github.com/WordPress/gutenberg/pull/80764)).

### Bug Fixes

-   Wrap block-level preset class selectors in `:where()` so they keep the same `0-1-0` specificity as root-level presets, preventing block-level palettes (e.g. via the `wp_theme_json_data_theme` filter) from overriding responsive state styles ([#80580](https://github.com/WordPress/gutenberg/issues/80580)).

### New Features

-   Added a private `resolveStyle` API that resolves the merged Global Styles cascade (root, block type, and applied block style variation) for a block, returning the inherited value and a per-leaf source map.
-   Added a private `getVariationStyle` API that returns a block style variation's styles, resolving `{ ref }` references against the Global Styles tree by default (pass `{ resolveRefs: false }` to keep them in place).
-   `resolveStyle` now folds root-level element layers, supplied by the caller as an ordered `elements` list on the resolve context (low to high precedence, e.g. `[ 'heading', 'h2' ]`), keeping the engine agnostic of block-to-element mappings ([#80495](https://github.com/WordPress/gutenberg/pull/80495)).

## 1.18.0 (2026-07-14)

## 1.17.0 (2026-07-01)
