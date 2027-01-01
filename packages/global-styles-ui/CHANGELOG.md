<!-- Learn how to maintain this file at https://github.com/WordPress/gutenberg/tree/HEAD/packages#maintaining-changelogs. -->

## Unreleased

### Enhancements

-   Use the `--wpds-color-foreground-content-neutral-strong` token for the dates in the revisions list ([#88926](https://github.com/WordPress/gutenberg/pull/88926)).

### Bug Fixes

-   Only save the changed setting when toggling a block setting in Styles, such as "Enlarge on click" or "Indent all paragraphs", instead of copying the site's palette, fonts and other settings into the block ([#88881](https://github.com/WordPress/gutenberg/issues/88881)).
-   Use the `custom-` prefix for new shadows and text shadows and skip theme slugs when adding custom shadows, text shadows or font sizes ([#88658](https://github.com/WordPress/gutenberg/pull/88658)).
-   Fix a crash in the Typography panel when a theme's font family preset has no `fontFamily` or `name` ([#81075](https://github.com/WordPress/gutenberg/pull/81075)).
-   Keep custom presets, such as colors, fonts, font sizes and shadows, when applying a style variation, color palette or typeset ([#85185](https://github.com/WordPress/gutenberg/pull/85185)).

## 2.4.0 (2026-12-16)

### Bug Fixes

-   Blocks & Elements: Keep the search field and filter button inside the screen when the page has no `border-box` reset ([#88138](https://github.com/WordPress/gutenberg/pull/88138)).
-   Show the color dots of the style previews in forced colors mode, so each style variation can be told apart ([#88130](https://github.com/WordPress/gutenberg/pull/88130)).
-   Style variation cards can be chosen with Space as well as Enter ([#88595](https://github.com/WordPress/gutenberg/pull/88595)).

## 2.3.0 (2026-12-02)

### Enhancements

-   Show the Transform panel on block screens for blocks that support a rotation ([#86240](https://github.com/WordPress/gutenberg/pull/86240)).
-   Additional CSS: Add a Reset action to the Additional CSS screen and to the Advanced panel of each block screen, restoring the theme's default CSS ([#77670](https://github.com/WordPress/gutenberg/pull/77670)).

### Bug Fixes

-   Font Library: Read the true weight of an uploaded Thin or ExtraLight face whose `usWeightClass` is clamped to 250 or 275, so that the two no longer install as duplicates of one another ([#86814](https://github.com/WordPress/gutenberg/pull/86814)).
-   Font Library: Keep sticky tabs and font rows from covering the scroll-area focus outline ([#87327](https://github.com/WordPress/gutenberg/pull/87327)).

## 2.2.0 (2026-11-18)

### Enhancements

-   Add TypeScript declarations for package consumers ([#86354](https://github.com/WordPress/gutenberg/pull/86354)).
-   Font Library: Update the Category selector ([#86169](https://github.com/WordPress/gutenberg/pull/86169)).

### Bug Fixes

-   Font Library: Announce the number of fonts found to screen readers when searching or filtering a font collection ([#86856](https://github.com/WordPress/gutenberg/pull/86856)).
-   Font Library: Show an error when an uploaded font has no family name, instead of failing the upload with no feedback ([#86182](https://github.com/WordPress/gutenberg/pull/86182)).
-   Font size presets: Keep a preset's `size` in sync with `fluid.max` when the Maximum is edited with custom fluid values on ([#86277](https://github.com/WordPress/gutenberg/pull/86277)).
-   Font Library: Ignore leading and trailing spaces in the font search ([#76871](https://github.com/WordPress/gutenberg/pull/76871)).

## 2.1.0 (2026-11-04)

### Enhancements

-   Element screens: add an "Overridden by" list of the block types whose own styles override the element, linking to each block's screen ([#84671](https://github.com/WordPress/gutenberg/pull/84671)).
-   Show icons for elements in the Blocks & Elements list, and rename Input, Select and Button (element) to Form input, Form select and Form button ([#85363](https://github.com/WordPress/gutenberg/pull/85363)).

## 2.0.0 (2026-10-20)

### Breaking Changes

-   Raise the minimum required Node.js version to `>=22.13.0`, for stable `require(esm)` support ([#84313](https://github.com/WordPress/gutenberg/pull/84313)).

### Enhancements

-   List elements alongside blocks in one Blocks & Elements screen, grouped under Elements, Headings and Form controls, instead of splitting them between Typography and Colors ([#81645](https://github.com/WordPress/gutenberg/pull/81645)).
-   Offer every element the background, dimensions, border, shadow and custom CSS controls that `theme.json` already accepts, instead of typography and color alone ([#81645](https://github.com/WordPress/gutenberg/pull/81645)).
-   Preview an element as a sample of the markup it applies to, rendered with the site's own styles, so the preview reflects every panel rather than typography and color alone ([#81645](https://github.com/WordPress/gutenberg/pull/81645)).
-   Show the selected state, such as hover, in the link and button element previews. For the states only links match, such as visited, the button sample is a link, like a Button block on the site ([#83787](https://github.com/WordPress/gutenberg/pull/83787)).
-   Font Library: Use `Select` from `@wordpress/ui` for the pagination page selector ([#83035](https://github.com/WordPress/gutenberg/pull/83035)).
-   Remove the dot that marks blocks with user styles in the block list. The filter to show only those blocks stays ([#84657](https://github.com/WordPress/gutenberg/pull/84657)).
-   Font Library: Mark installed font variants in font collections ([#84023](https://github.com/WordPress/gutenberg/pull/84023)).

### Bug Fixes

-   Font Library: Load all installed font families, not only the first 10 ([#84684](https://github.com/WordPress/gutenberg/pull/84684)).

### Internal

-   Remove unused color preview, variation hook wrapper, and back-navigation wrapper ([#85093](https://github.com/WordPress/gutenberg/pull/85093)).

## 1.24.0 (2026-10-07)

### Enhancements

-   Blocks screen: add the hover, focus, focus-visible and active state controls for the Navigation Link block, which already supports those states in `theme.json` and in the block inspector ([#83451](https://github.com/WordPress/gutenberg/pull/83451)).

### Internal

-   Font Library: Replace `ProgressBar` with `Progress` from `@wordpress/ui`. ([#84021](https://github.com/WordPress/gutenberg/pull/84021))
-   Font Library: Use the public `Menu` from `@wordpress/ui` for font collection actions ([#82965](https://github.com/WordPress/gutenberg/pull/82965)).

## 1.23.0 (2026-09-23)

### Enhancements

-   Add a text shadow presets screen under Typography ([#79584](https://github.com/WordPress/gutenberg/pull/79584)).
-   Screen Revisions: Use the DataViews `pickerActivity` layout to render the revisions timeline, with Apply / Reset rendered as a picker footer action so the timeline options hold no interactive content ([#80856](https://github.com/WordPress/gutenberg/pull/80856)).

### Bug Fixes

-   Preset groups: separate adjacent header action buttons so their focus rings and hit areas do not overlap. ([#81921](https://github.com/WordPress/gutenberg/pull/81921))
-   Blocks screen: rank search results so a block whose title matches the search is listed before blocks that only match by keyword, category or description. ([#83435](https://github.com/WordPress/gutenberg/pull/83435))

### Internal

-   Palette preview: overlapping color dots no longer use `__experimentalZStack`, and the row uses `Stack` from `@wordpress/ui` instead of `Flex` / `HStack` / `VStack`. ([#83060](https://github.com/WordPress/gutenberg/pull/83060))
-   Global Styles UI: replace the private `Menu` from `@wordpress/components` with the public `Menu` from `@wordpress/ui` for preset actions and the block filter. ([#81921](https://github.com/WordPress/gutenberg/pull/81921))

## 1.22.0 (2026-09-10)

### Enhancements

-   Revisions: migrate the Active badge from the private `@wordpress/components` `Badge` to `@wordpress/ui` `Badge`. ([#82560](https://github.com/WordPress/gutenberg/pull/82560))

### Bug Fixes

-   Font Library: Wait for the current global styles ID before loading its entity record. ([#81863](https://github.com/WordPress/gutenberg/pull/81863))
-   Background panels: Resolve theme-relative (`file:./…`) background image URLs and `ref` pointers before rendering thumbnails and the focal point picker. The screens render inside the package's own `BlockEditorProvider`, which cannot carry the private settings the panels previously resolved these against ([#82242](https://github.com/WordPress/gutenberg/pull/82242)).

### Internal

-   Remove unused dependency `change-case` ([#82103](https://github.com/WordPress/gutenberg/pull/82103)).

## 1.21.0 (2026-08-26)

### Bug Fixes

-   Font Library: Leave a `var()` custom property unquoted in the font previews, so a theme that sets `fontFamily` to a custom property previews in the right font ([#82010](https://github.com/WordPress/gutenberg/pull/82010)).
-   Revisions: close the screen on the first click of the back arrow after a revision has been selected, instead of requiring a second click ([#81897](https://github.com/WordPress/gutenberg/pull/81897)).
-   Revisions: close the screen after applying a revision, which stopped happening when the screen moved into this package ([#81897](https://github.com/WordPress/gutenberg/pull/81897)).
-   Color palette panel: do not render the theme colors wrapper when the theme provides no colors, which left an empty gap above the Custom section ([#81894](https://github.com/WordPress/gutenberg/pull/81894)).
-   Font Library: Resolve variable font weight ranges to a single value so the previews no longer fall back to the surrounding font weight ([#81748](https://github.com/WordPress/gutenberg/pull/81748)).

### Enhancements

-   Expose typography and color controls for citations, inputs, and selects in Global Styles ([#80852](https://github.com/WordPress/gutenberg/pull/80852)).
-   Mark blocks that have user styles in the block list, and add a filter to show only those blocks ([#81373](https://github.com/WordPress/gutenberg/pull/81373)).
-   Add a Duotone tab to the Edit palette screen, so theme and default duotones can be edited and custom duotones added, alongside Color and Gradient. Replaces the read-only duotone list previously shown at the bottom of the Gradient tab ([#81605](https://github.com/WordPress/gutenberg/pull/81605)).
-   Font Library: Add a skeleton loader for the font preview images ([#81047](https://github.com/WordPress/gutenberg/pull/81047)).

### Bug Fixes

-   Shadow editor: Group each row as one item so separators do not cross row actions ([#81871](https://github.com/WordPress/gutenberg/pull/81871)).

### Internal

-   Remove the experimental color randomizer from the palette editor, along with the `colord` dependency it used ([#82452](https://github.com/WordPress/gutenberg/pull/82452)).
-   Exclude the JavaScript tests and story from the build project so their declarations are not published. ([#81516](https://github.com/WordPress/gutenberg/pull/81516))

## 1.20.0 (2026-08-12)

### Internal

-   Font Library: Use the new `@wordpress/kebab-case` package instead of unlocking the `kebabCase` utility from the `@wordpress/components` private APIs ([#81294](https://github.com/WordPress/gutenberg/pull/81294)).

### Enhancements

-   Add a `showBlockStateControls` prop to `GlobalStylesUI`, defaulting to `true`, which hides the state controls for blocks when set to `false` ([#80956](https://github.com/WordPress/gutenberg/pull/80956)).

## 1.19.0 (2026-07-29)

### Bug Fixes

-   Font Library: Give the "Install fonts" search field a fixed width so it no longer resizes when the reset button appears or disappears as the search value changes ([#80315](https://github.com/WordPress/gutenberg/pull/80315)).

### Internal

-   Update `exports` to use subpath patterns instead of deprecated trailing `/` folder mappings ([#80270](https://github.com/WordPress/gutenberg/pull/80270)).

## 1.18.0 (2026-07-14)

### Enhancements

-   Use the emphasis font-weight token for UI emphasis ([#80093](https://github.com/WordPress/gutenberg/pull/80093)).
-   Widen React peer dependency ranges to `^18 || ^19` to support both React 18 and React 19 environments ([#80024](https://github.com/WordPress/gutenberg/pull/80024)).

## 1.17.0 (2026-07-01)

## 1.16.0 (2026-06-24)

## 1.15.1 (2026-06-16)

## 1.15.0 (2026-06-10)

### Code Quality

-   Add missing `@types/react` dependency. [#78882](https://github.com/WordPress/gutenberg/pull/78882).
