<!-- Learn how to maintain this file at https://github.com/WordPress/gutenberg/tree/HEAD/packages#maintaining-changelogs. -->

## Unreleased

### Enhancements

-   The `link-reset` and `editor-input-reset` mixins now use the `--wpds-border-radius-sm` design token for their corner radius ([#87492](https://github.com/WordPress/gutenberg/pull/87492)).
-   The `input-control` mixin now uses the `--wpds-typography-font-family-body` design token for its font family, so reassigning `$default-font` no longer changes it. To keep a custom font, declare `font-family` after including the mixin ([#87490](https://github.com/WordPress/gutenberg/pull/87490)).

### Deprecations

-   Deprecate the elevation SCSS variables in favor of the `--wpds-shadow-outer-*` design tokens: use `var(--wpds-shadow-outer-xs)` instead of `$elevation-x-small` and `$shadow-popover`, `var(--wpds-shadow-outer-sm)` instead of `$elevation-small`, `var(--wpds-shadow-outer-md)` instead of `$elevation-medium`, and `var(--wpds-shadow-outer-lg)` instead of `$elevation-large` and `$shadow-modal` ([#87894](https://github.com/WordPress/gutenberg/pull/87894)).

### Internal

-   Remove the unused `.components-popover.more-menu__content` z-index entry ([#87622](https://github.com/WordPress/gutenberg/pull/87622)).

## 15.2.0 (2026-12-02)

### Enhancements

-   The `wordpress-admin-schemes` mixin and the default custom properties now use `#006daa` for Fresh, and the mixin uses `#bf332b` for Midnight and `#606e00` for Ectoplasm, the primary colors of those schemes in `@wordpress/admin-ui` ([#87673](https://github.com/WordPress/gutenberg/pull/87673)).
-   The `input-control` and `editor-input-reset` mixins now use the `--wpds-typography-font-size-md` design token for their font size ([#86961](https://github.com/WordPress/gutenberg/pull/86961)).

## 15.1.0 (2026-11-18)

### Enhancements

-   The `heading-*` and `body-*` mixins now use `--wpds-typography-*` design tokens for font family, size, and line height ([#86635](https://github.com/WordPress/gutenberg/pull/86635)).

## 15.0.0 (2026-11-04)

### Breaking Changes

-   Remove the `checkbox-control` and `radio-control` Sass mixins. Use the `Checkbox` and `Radio` primitives from `@wordpress/ui` instead, with `Radio` inside a `RadioGroup` ([#85248](https://github.com/WordPress/gutenberg/pull/85248)).

## 14.0.0 (2026-10-20)

### Breaking Changes

-   Raise the minimum required Node.js version to `>=22.13.0`, for stable `require(esm)` support ([#84313](https://github.com/WordPress/gutenberg/pull/84313)).

### Internal

-   Rename the `.fields-create-template-part-modal` z-index entry to `.patterns-create-template-part-modal`, since the modal moved to `@wordpress/patterns` ([#84643](https://github.com/WordPress/gutenberg/pull/84643)).

## 13.3.0 (2026-10-07)

### Enhancements

-   Default `--wp-admin-theme-color` to `#3858e9`, the WordPress 7.0 default admin color scheme, instead of the legacy `#007cba`. To keep the old color, include `admin-scheme(#007cba)` on `:root` in your own stylesheet. `wordpress-admin-schemes()` and the default custom properties now set `#007cba` for the Fresh scheme, which had used the `:root` default ([#83749](https://github.com/WordPress/gutenberg/pull/83749)).
-   `radio-control`: Use the design system color tokens ([#83270](https://github.com/WordPress/gutenberg/pull/83270)).

### Bug Fixes

-   `radio-control`: Keep radio circles and checked dots visually 16px and 8px on narrow screens while providing a 24px pointer target ([#83840](https://github.com/WordPress/gutenberg/pull/83840)).

## 13.2.0 (2026-09-23)

### Enhancements

-   `checkbox-control`: Use the design system tokens for the default border, hover, and disabled icon colors ([#83271](https://github.com/WordPress/gutenberg/pull/83271)).
-   `checkbox-control`: Use the design system disabled fill and border tokens ([#82555](https://github.com/WordPress/gutenberg/pull/82555)).

## 13.1.0 (2026-09-10)

### Internal

-   Regenerate the WPDS fallback map with the solid neutral interactive background state tokens. ([#82391](https://github.com/WordPress/gutenberg/pull/82391))

### Enhancements

-   Add a `$block-bg-padding` variable that resolves the default background padding through the `--wp--style--block-background-padding` custom property, keeping the existing values as its fallback ([#82024](https://github.com/WordPress/gutenberg/pull/82024)).

## 13.0.0 (2026-08-26)

### Breaking Changes

-   Remove the `input-style__focus` mixin. Use `outset-ring__focus` instead ([#81357](https://github.com/WordPress/gutenberg/pull/81357)).

### Enhancements

-   `input-control`: Use `outset-ring__focus` for focus styling, WPDS tokens for border styling, and a hover border treatment aligned with `@wordpress/ui`. If you also define custom `:focus` box-shadow styles on the same selector, remove them to avoid duplicate focus rings ([#81357](https://github.com/WordPress/gutenberg/pull/81357)).
-   `outset-ring__focus`: Use a `--focus-color` fallback in the outline instead of declaring the custom property locally, so ancestor overrides apply correctly ([#81242](https://github.com/WordPress/gutenberg/pull/81242)).

## 12.1.0 (2026-08-12)


## 12.0.0 (2026-07-29)

### Breaking Changes

-   Remove the `$accent-color` parameter from `input-control` and `input-style__focus`. Focus styling now uses `--wp-admin-theme-color` internally ([#80595](https://github.com/WordPress/gutenberg/pull/80595)).

### Enhancements

-   `outset-ring__focus`: Allow overriding the focus ring color via the `--focus-color` custom property ([#80587](https://github.com/WordPress/gutenberg/pull/80587)).

### Bug Fixes

-   Lower the editor z-index of left/right aligned blocks below sticky and fixed position blocks, so floated blocks no longer cover stuck blocks while scrolling ([#80749](https://github.com/WordPress/gutenberg/pull/80749)).

### Internal

-   Update `exports` to use subpath patterns instead of deprecated trailing `/` folder mappings ([#80270](https://github.com/WordPress/gutenberg/pull/80270)).

## 11.0.0 (2026-07-14)

### Breaking Changes

-   Remove `$font-weight-regular` and `$font-weight-medium`. Use `var(--wpds-typography-font-weight-default)` or `var(--wpds-typography-font-weight-emphasis)` based on the intended emphasis ([#80093](https://github.com/WordPress/gutenberg/pull/80093)).

### Enhancements

-   Use semantic `@wordpress/theme` font-weight tokens in typography mixins, and align the legacy font-family variables with the theme typography tokens ([#80093](https://github.com/WordPress/gutenberg/pull/80093)).
-   Add `outset-ring__focus` mixin for outline-based focus rings using `--wpds-*` design tokens ([#78698](https://github.com/WordPress/gutenberg/pull/78698), [#80082](https://github.com/WordPress/gutenberg/pull/80082)).

## 10.2.0 (2026-07-01)

## 10.1.0 (2026-06-24)

## 10.0.1 (2026-06-16)

## 10.0.0 (2026-06-10)

### Breaking Changes

-   Remove the following entries from the `z-index()` helper ([#77773](https://github.com/WordPress/gutenberg/pull/77773)):
   -   `.nux-dot-tip`

## 9.0.0 (2026-05-27)

### Breaking Changes

-   Remove the following entries from the `z-index()` helper ([#78315](https://github.com/WordPress/gutenberg/pull/78315), [#78362](https://github.com/WordPress/gutenberg/pull/78362)):
    -   `.components-modal__header`
    -   `.dataviews-footer`
    -   `.dataviews-view-grid__card .dataviews-selection-checkbox`
    -   `.dataviews-view-table thead`

## 8.0.0 (2026-05-14)

### Breaking Changes

-   Remove the following entries from the `z-index()` helper ([#77753](https://github.com/WordPress/gutenberg/pull/77753), [#77759](https://github.com/WordPress/gutenberg/pull/77759), [#77772](https://github.com/WordPress/gutenberg/pull/77772), [#77806](https://github.com/WordPress/gutenberg/pull/77806), [#77807](https://github.com/WordPress/gutenberg/pull/77807), [#77808](https://github.com/WordPress/gutenberg/pull/77808), [#78180](https://github.com/WordPress/gutenberg/pull/78180), [#78181](https://github.com/WordPress/gutenberg/pull/78181), [#78309](https://github.com/WordPress/gutenberg/pull/78309)):
    -   `.block-editor-block-manager__category-title`
    -   `.block-editor-block-manager__disabled-blocks-count`
    -   `.block-library-query-pattern__selection-search`
    -   `.block-library-template-part__selection-search`
    -   `.components-popover__close`
    -   `.edit-post-meta-boxes-area .spinner`
    -   `.edit-post-meta-boxes-area.is-loading::before`
    -   `.edit-site-layout__canvas-container.is-resizing::after`
    -   `.edit-site-layout__canvas-container`
    -   `.edit-site-layout__sidebar`
    -   `.edit-site-sidebar-navigation-screen__title-icon`
    -   `.edit-site-templates__dataviews-list-pagination`
    -   `.editor-post-template__swap-template-search`
    -   `.editor-start-page-options__modal__actions`
    -   `.editor-start-template-options__modal__actions`
    -   `.editor-text-editor__toolbar`
    -   `.wp-block-cover__image-background`
    -   `.wp-block-cover__inner-container`
    -   `.wp-block-cover__video-background`
    -   `.wp-block-cover.has-background-dim::before`
    -   `.wp-block-cover.is-placeholder .components-placeholder.is-large`

## 7.0.0 (2026-04-29)

### Breaking Changes

-   Remove the following entries from the `z-index()` helper ([#77619](https://github.com/WordPress/gutenberg/pull/77619), [#77620](https://github.com/WordPress/gutenberg/pull/77620), [#77621](https://github.com/WordPress/gutenberg/pull/77621), [#77714](https://github.com/WordPress/gutenberg/pull/77714), [#77715](https://github.com/WordPress/gutenberg/pull/77715), [#77717](https://github.com/WordPress/gutenberg/pull/77717), [#77774](https://github.com/WordPress/gutenberg/pull/77774)):
    -   `.block-editor-block-contextual-toolbar`
    -   `.block-editor-block-list__block {core/image aligned wide or fullwide}`
    -   `.block-editor-block-list__block::before`
    -   `.block-editor-block-list__block.has-block-overlay`
    -   `.block-editor-block-list__block .reusable-block-edit-panel *`
    -   `.block-editor-block-list__insertion-point`
    -   `.block-editor-block-switcher__arrow`
    -   `.block-editor-url-input__suggestions`
    -   `.block-editor-warning`
    -   `.block-library-classic__toolbar`
    -   `.components-autocomplete__results`
    -   `.components-button {:focus or .is-primary}`
    -   `.components-circular-option-picker__option-wrapper::before`
    -   `.components-circular-option-picker__option.is-pressed`
    -   `.components-circular-option-picker__option.is-pressed + svg`
    -   `.components-circular-option-picker__swatches`
    -   `> *:not(.components-circular-option-picker__swatches)`
    -   `.components-form-toggle__input`
    -   `.components-popover.block-editor-inspector-list-view-content-popover`
    -   `.components-popover.interface-more-menu__content`
    -   `.components-resizable-box__handle`
    -   `.components-resizable-box__side-handle`
    -   `.components-resizable-box__corner-handle`
    -   `.dataviews-action-modal__quick-edit`
    -   `.edit-site-editor__toggle-save-panel`
    -   `.edit-site-template-panel__replace-template-modal`
    -   `.edit-widgets-header`
    -   `.edit-widgets-sidebar {greater than small}`
    -   `.interface-complementary-area .components-panel`
    -   `.interface-complementary-area .components-panel__header`
    -   `.wp-block-template-part__placeholder-preview-filter-input`

## 6.20.0 (2026-04-15)

## 6.19.0 (2026-04-01)

## 6.18.0 (2026-03-18)

### Deprecations

-   Deprecate `$modal-min-width`, `$modal-width-small`, `$modal-width-medium`, and `$modal-width-large` SCSS variables in favor of `--wpds-dimension-surface-width-*` design tokens. Variable values have been updated to align with the token scale ([#76494](https://github.com/WordPress/gutenberg/pull/76494)).

## 6.17.0 (2026-03-04)

## 6.16.0 (2026-02-18)

## 6.15.0 (2026-01-29)

## 6.14.0 (2026-01-16)

### Internal

-   Remove outdated vendor prefix properties ([#74213](https://github.com/WordPress/gutenberg/pull/74213)).

## 6.12.0 (2025-11-26)

## 6.11.0 (2025-11-12)

## 6.10.0 (2025-10-29)

### Enhancements

-   Update `$font-weight-medium` to 499 ([#72473](https://github.com/WordPress/gutenberg/pull/72473)).

## 6.9.0 (2025-10-17)

## 6.8.0 (2025-10-01)

## 6.7.0 (2025-09-17)

## 6.6.0 (2025-09-03)

## 6.5.0 (2025-08-20)

## 6.4.0 (2025-08-07)

## 6.3.0 (2025-07-23)

## 6.2.0 (2025-06-25)

## 6.1.0 (2025-06-04)

## 6.0.0 (2025-05-22)

### Breaking Changes

-   This package now requires [Dart Sass](https://www.npmjs.com/package/sass) to compile. Legacy Sass compilers like [LibSass](https://sass-lang.com/blog/libsass-is-deprecated/) ([`node-sass`](https://www.npmjs.com/package/node-sass)) and [Ruby Sass](https://sass-lang.com/blog/ruby-sass-is-unsupported/) are no longer supported ([#70135](https://github.com/WordPress/gutenberg/pull/70135)).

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

-   Increase the minimum required Node.js version to v18.12.0 matching long-term support releases ([#31270](https://github.com/WordPress/gutenberg/pull/61930)). Learn more about [Node.js releases](https://nodejs.org/en/about/previous-releases).

## 4.49.0 (2024-05-16)

## 4.48.0 (2024-05-02)

## 4.47.0 (2024-04-19)

## 4.46.0 (2024-04-03)

## 4.45.0 (2024-03-21)

## 4.44.0 (2024-03-06)

## 4.43.0 (2024-02-21)

## 4.42.0 (2024-02-09)

## 4.41.0 (2024-01-24)

## 4.40.0 (2024-01-10)

## 4.39.0 (2023-12-13)

## 4.38.0 (2023-11-29)

## 4.37.0 (2023-11-16)

## 4.36.0 (2023-11-02)

## 4.35.0 (2023-10-18)

## 4.34.0 (2023-10-05)

## 4.33.0 (2023-09-20)

## 4.32.0 (2023-08-31)

## 4.31.0 (2023-08-16)

## 4.30.0 (2023-08-10)

## 4.29.0 (2023-07-20)

## 4.28.0 (2023-07-05)

## 4.27.0 (2023-06-23)

## 4.26.0 (2023-06-07)

## 4.25.0 (2023-05-24)

## 4.24.0 (2023-05-10)

## 4.23.0 (2023-04-26)

## 4.22.0 (2023-04-12)

## 4.21.0 (2023-03-29)

## 4.20.0 (2023-03-15)

## 4.19.0 (2023-03-01)

## 4.18.0 (2023-02-15)

## 4.17.0 (2023-02-01)

## 4.16.0 (2023-01-11)

## 4.15.0 (2023-01-02)

## 4.14.0 (2022-12-14)

### Enhancements

-   Lighten the border color in the `input-style__neutral` mixin ([#46252](https://github.com/WordPress/gutenberg/pull/46252)).

## 4.13.0 (2022-11-16)

## 4.12.0 (2022-11-02)

## 4.11.0 (2022-10-19)

## 4.10.0 (2022-10-05)

## 4.9.0 (2022-09-21)

## 4.0.0 (2021-09-09)

### Breaking Changes

-   Remove the background-colors, foreground-colors, and gradient-colors mixins.

## 2.0.0 (2020-07-07)

### Breaking Changes

-   Remove the AdminColorThemes JavaScript variables.
-   Retire numerous colors and old grays, indicate others for deprecation.

## 1.2.0 (2020-01-13)

### Bug Fixes

-   Import `colors` into `variables` since the latter depends on the former.
