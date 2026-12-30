<!-- Learn how to maintain this file at https://github.com/WordPress/gutenberg/tree/HEAD/packages#maintaining-changelogs. -->

## Unreleased

### Breaking Changes

-   Enable `scss/declaration-property-value-no-unknown` in the SCSS presets, which reports invalid property values such as `max-width: auto`. To allow specific values, use the rule's `ignoreProperties` option ([#89204](https://github.com/WordPress/gutenberg/pull/89204)).

## 28.0.0 (2026-12-16)

### Breaking Changes

-   Require Stylelint 18: the `stylelint` peer dependency is now `^18.1.0`, and `stylelint-scss` is now `^7.5.0`. Stylelint 17 is no longer supported ([#87149](https://github.com/WordPress/gutenberg/pull/87149)).
-   Raise the minimum required Node.js version to `^22.22.2 || ^24.15.0 || >=26.0.0`, matching Stylelint 18 ([#87149](https://github.com/WordPress/gutenberg/pull/87149)).
-   Update `stylelint-config-recommended` to 19, which enables `at-charset-rule-no-invalid`, `selector-no-deprecated`, `selector-no-invalid`, `selector-no-unmatchable` and `value-no-invalid`. The SCSS presets keep all of them off except `selector-no-deprecated`, following `stylelint-config-recommended-scss` 18 ([#87149](https://github.com/WordPress/gutenberg/pull/87149)).
-   Update `@stylistic/stylelint-plugin` to 6. The SCSS Stylistic preset now configures the stylistic rules under the `@stylistic/scss/` namespace, which is the only one the plugin uses to check SCSS, and turns the `@stylistic/*` rules off. Because the preset parses every file with `postcss-scss`, the `@stylistic/scss/*` rules check CSS files too. Rename `@stylistic/*` rules to `@stylistic/scss/*` in your overrides and `stylelint-disable` comments, in both CSS and SCSS files. The `indentation` rule also checks the lines of a selector that continues inside a multi-line pseudo-class such as `:where(`, and expects them one level shallower than before ([#87149](https://github.com/WordPress/gutenberg/pull/87149)).

### Enhancements

-   Export the stylistic rules by their short names as `stylisticRules` from `@wordpress/stylelint-config/stylistic`, so a JavaScript config can pass them to `defineStylistic` from `@stylistic/stylelint-plugin` for another syntax ([#87149](https://github.com/WordPress/gutenberg/pull/87149)).

## 27.3.0 (2026-12-02)

### Internal

-   Update `vitest` development dependency to 5.1.1 ([#87254](https://github.com/WordPress/gutenberg/pull/87254)).

## 27.2.0 (2026-11-18)
### Enhancements

-   SCSS: Stop checking empty lines before at-rules nested inside a block, such as `@include` in a rule or `@if` in a mixin, in `at-rule-empty-line-before` ([#69606](https://github.com/WordPress/gutenberg/pull/69606)).

### Internal

-   Widen the `@wordpress/theme` peer dependency range to include 5.x ([#86720](https://github.com/WordPress/gutenberg/pull/86720)).
-   Update the Vitest development dependency to 5.1.0 ([#86509](https://github.com/WordPress/gutenberg/pull/86509)).

## 27.1.0 (2026-11-04)

### Internal

-   Update the Vitest development dependency to 5.0.5 ([#86173](https://github.com/WordPress/gutenberg/pull/86173)).
-   Load design token Stylelint plugins from `@wordpress/theme-build-tools` instead of `@wordpress/theme` ([#83568](https://github.com/WordPress/gutenberg/pull/83568)).
-   Declare `@wordpress/theme` as an optional peer dependency, so the design token Stylelint plugins use the version the consumer installs ([#85388](https://github.com/WordPress/gutenberg/pull/85388)).

## 27.0.0 (2026-10-20)

### Breaking Changes

-   Raise the minimum required Node.js version to `>=22.13.0`, for stable `require(esm)` support ([#84313](https://github.com/WordPress/gutenberg/pull/84313)).

## 26.1.0 (2026-10-07)

## 26.0.0 (2026-09-23)

### Breaking Changes

-   Fix the `font-weight-notation` rule to only accept numeric values and disallow relative weights. ([#82778](https://github.com/WordPress/gutenberg/pull/82778)).

### Enhancements

-   Enable `custom-property-pattern` to disallow `--_gcd-*` and `--_wp-*` custom properties. Stylelint does not merge this rule, so projects that already set `custom-property-pattern` will not gain the ban and need to include `(?!_(?:gcd|wp)-)` in their own pattern if they want it. ([#83025](https://github.com/WordPress/gutenberg/pull/83025), [#83075](https://github.com/WordPress/gutenberg/pull/83075))

## 25.0.0 (2026-09-10)

### Breaking Changes

-   Upgrade the supported Stylelint versions to `stylelint ^17.14.1` and `stylelint-scss ^7.2.0`, with `@stylistic/stylelint-plugin ^5.2.1`, `stylelint-config-recommended ^18.0.0`, and `stylelint-config-recommended-scss ^17.0.1`. This changes the inherited rules, including enabling `media-type-no-deprecated` and `no-invalid-position-declaration` ([#80738](https://github.com/WordPress/gutenberg/pull/80738)).

### Bug Fixes

-   Fix invalid RegEx for the `@stylistic/max-line-length` rule in the `stylistic` config ([#80738](https://github.com/WordPress/gutenberg/pull/80738)).

## 24.3.0 (2026-08-26)

## 24.2.0 (2026-08-12)

## 24.1.0 (2026-07-29)

## 24.0.0 (2026-07-14)

### Breaking Changes

-   Increase the minimum required Node.js version to 20.19.0 || 22.13.0, i.e. versions supporting require(esm) ([#79755](https://github.com/WordPress/gutenberg/pull/79755)).

### Enhancements

-   `length-zero-no-unit` rule now ignores custom properties and `var` functions, for better compatibility with usage inside `calc` functions. `calc` functions are already [exempt from the rule by default](https://stylelint.io/user-guide/rules/length-zero-no-unit/), and this change extends the same exemption to variables that may be used within `calc` functions, as [unitless zeros are not valid in CSS math functions](https://www.w3.org/TR/css-values-4/#calc-type-checking) ([#79786](https://github.com/WordPress/gutenberg/pull/79786)).
-   Include `plugin-wpds/no-token-fallback-values` from `@wordpress/theme` to catch manual design token fallbacks in the shared Stylelint config ([#79768](https://github.com/WordPress/gutenberg/pull/79768)).
-   Update `@stylistic/stylelint-plugin` to `^3.1.3` ([#79648](https://github.com/WordPress/gutenberg/pull/79648)).
-   Convert configuration to ESM ([#79755](https://github.com/WordPress/gutenberg/pull/79755)).

## 23.42.0 (2026-07-01)

## 23.41.0 (2026-06-24)

## 23.40.1 (2026-06-16)

## 23.40.0 (2026-06-10)

## 23.39.0 (2026-05-27)

## 23.38.0 (2026-05-14)

## 23.37.0 (2026-04-29)

## 23.36.0 (2026-04-15)

## 23.35.0 (2026-04-01)

## 23.34.0 (2026-03-18)

## 23.33.0 (2026-03-04)

## 23.32.0 (2026-02-18)

## 23.31.0 (2026-01-29)

## 23.30.0 (2026-01-16)

### New Features

-   Added `plugin-wpds/no-unknown-ds-tokens` and `plugin-wpds/no-setting-wpds-custom-properties` rules from `@wordpress/theme` to catch design token misuse ([#74226](https://github.com/WordPress/gutenberg/pull/74226)).

## 23.28.0 (2025-11-26)

## 23.27.0 (2025-11-12)

## 23.26.0 (2025-10-29)

## 23.25.0 (2025-10-17)

## 23.24.0 (2025-10-01)

## 23.23.0 (2025-09-17)

## 23.22.0 (2025-09-03)

## 23.21.0 (2025-08-20)

## 23.20.0 (2025-08-07)

## 23.19.0 (2025-07-23)

## 23.18.0 (2025-06-25)

## 23.17.0 (2025-06-04)

## 23.16.0 (2025-05-22)

## 23.15.0 (2025-05-07)

## 23.14.0 (2025-04-11)

## 23.13.0 (2025-03-27)

## 23.12.0 (2025-03-13)

## 23.11.0 (2025-02-28)

## 23.10.0 (2025-02-12)

## 23.9.0 (2025-01-29)

## 23.8.0 (2025-01-15)

## 23.7.0 (2025-01-02)

## 23.6.0 (2024-12-11)

## 23.5.0 (2024-11-27)

## 23.4.0 (2024-11-16)

## 23.3.0 (2024-10-30)

## 23.2.0 (2024-10-16)

## 23.1.0 (2024-10-03)

## 23.0.0 (2024-09-19)

### Breaking Changes

-   Updated `stylelint` peer dependency requirement to `^16.8.2` ([#64828](https://github.com/WordPress/gutenberg/pull/64828)).
-   Updated `stylelint-config-recommended` to `^14.0.1` and disabled new rules ([#64828](https://github.com/WordPress/gutenberg/pull/64828)).
-   Updated `stylelint-config-recommended-scss` to `^14.1.0` and disabled new rules ([#64828](https://github.com/WordPress/gutenberg/pull/64828)).
-   Added `@stylistic/stylelint-plugin` dependency at `^3.0.1` ([#64828](https://github.com/WordPress/gutenberg/pull/64828)).
-   Migrated stylelint's deprecated rules from v15 to use `@stylistic/stylelint-plugin` ([#64828](https://github.com/WordPress/gutenberg/pull/64828)). For more information, see the [stylelint migration guide](https://stylelint.io/migration-guide/to-15). To migrate your rule overrides, you just need to add `@stylistic/` in front of the rule names.
-   Created new `stylistic` and `scss-stylistic` configs ([#64828](https://github.com/WordPress/gutenberg/pull/64828)). If you want to continue using the exact same rule set as before, you should use these, however if you currently use something like `stylelint-config-prettier` to disable formatting rules, you will want to use the non-stylistic configs (using the same names as before).
-   `scss/at-import-partial-extension` has been renamed ([#64828](https://github.com/WordPress/gutenberg/pull/64828)). You must convert this rule to `scss/load-partial-extension` instead (name only change).

### Bug Fixes

-   Fixes `declaration-block-no-duplicate-properties` in the `scss` config to use the same value as the base config ([#64828](https://github.com/WordPress/gutenberg/pull/64828)).

## 22.7.0 (2024-09-05)

## 22.6.0 (2024-08-21)

## 22.5.0 (2024-08-07)

## 22.4.0 (2024-07-24)

## 22.3.0 (2024-07-10)

## 22.2.0 (2024-06-26)

## 22.1.0 (2024-06-15)

## 22.0.0 (2024-05-31)

### Breaking Changes

-   Increase the minimum required Node.js version to v18.12.0 matching long-term support releases ([#31270](https://github.com/WordPress/gutenberg/pull/61930)). Learn more about [Node.js releases](https://nodejs.org/en/about/previous-releases).

## 21.41.0 (2024-05-16)

## 21.40.0 (2024-05-02)

## 21.39.0 (2024-04-19)

## 21.38.0 (2024-04-03)

## 21.37.0 (2024-03-21)

## 21.36.0 (2024-03-06)

## 21.35.0 (2024-02-21)

## 21.34.0 (2024-02-09)

## 21.33.0 (2024-01-24)

## 21.32.0 (2024-01-10)

## 21.31.0 (2023-12-13)

## 21.30.0 (2023-11-29)

## 21.29.0 (2023-11-16)

## 21.28.0 (2023-11-02)

## 21.27.0 (2023-10-18)

## 21.26.0 (2023-10-05)

## 21.25.0 (2023-09-20)

## 21.24.0 (2023-08-31)

## 21.23.0 (2023-08-16)

## 21.22.0 (2023-08-10)

## 21.21.0 (2023-07-20)

## 21.20.0 (2023-07-05)

## 21.19.0 (2023-06-23)

## 21.18.0 (2023-06-07)

## 21.17.0 (2023-05-24)

## 21.16.0 (2023-05-10)

## 21.15.0 (2023-04-26)

## 21.14.0 (2023-04-12)

## 21.13.0 (2023-03-29)

## 21.12.0 (2023-03-15)

## 21.11.0 (2023-03-01)

## 21.10.0 (2023-02-15)

## 21.9.0 (2023-02-01)

## 21.8.0 (2023-01-11)

## 21.7.0 (2023-01-02)

## 21.6.0 (2022-12-14)

## 21.5.0 (2022-11-16)

## 21.4.0 (2022-11-02)

## 21.3.0 (2022-10-19)

## 21.2.0 (2022-10-05)

## 21.1.0 (2022-09-21)

## 21.0.0 (2022-08-24)

### Breaking Changes

-   Increase the minimum Node.js version to 14 ([#43141](https://github.com/WordPress/gutenberg/pull/43141)).

## 20.0.0 (2022-01-27)

### Breaking Changes

-   Increased minimum peer dependency of `stylelint` to `14.2.0` ([#38091](https://github.com/WordPress/gutenberg/pull/38091)). See [official migration guide to v14](https://github.com/stylelint/stylelint/blob/14.0.0/docs/migration-guide/to-14.md) for details.

## 19.0.0 (2021-01-21)

### Breaking Changes

-   Increase the minimum Node.js version to 12 ([#27934](https://github.com/WordPress/gutenberg/pull/27934)).
-   Increased minimum peer dependency of `stylelint` to `13.7.0`.

### Bug Fixes

-   Fixed deprecation warning for `declaration-property-unit-whitelist`.

## 18.0.0 (2021-01-05)

### Breaking Changes

-   Increase the minimum Node.js version to 12 ([#27934](https://github.com/WordPress/gutenberg/pull/27934)).

### Internal

-   Imported from `WordPress-Coding-Standards/stylelint-config-wordpress` repository to `WordPress/gutenberg` ([#22777](https://github.com/WordPress/gutenberg/pull/22777))

## 17.0.0 (2020-05-31)

-   Updated: `stylelint-scss` to `3.17.2`.
-   Updated: `stylelint` to `13.0.0`.

## 16.0.0 (2019-12-31)

-   Fixed: `selector-class-pattern` rule regex to account for numerals, case detection, and ensure kebab-case over snake_case.
-   Fixed: `selector-id-pattern` rule regex to account for numerals, case detection, and ensure kebab-case over snake_case.
-   Updated: `stylelint-config-recommended-scss` to `4.1.0`.
-   Updated: `stylelint-find-rules` to `2.2.0`.
-   Updated: `stylelint-scss` to `3.13.0`.
-   Updated: `stylelint` to `11.0.0`.

## 15.0.0 (2019-10-05)

-   Added: NodeJS 12.x.x support.
-   Updated: `stylelint` to `11.0.0`.
-   Removed: `stylelint < 10.1.0` compatibility.
-   Updated: `stylelint-config-recommended` to `3.0.0`.
-   Updated: `stylelint-config-recommended-scss` to `4.0.0`.
-   Updated: Bump minimum Node.js required version to `10.0.0`.

## 14.0.0 (2019-04-18)

-   Updated: `stylelint` to `10.0.0`.
-   Updated: `stylelint-scss` to `3.6.0`.
-   Updated: `stylelint-config-recommended` to `2.2.0`.

## 13.1.0 (2018-08-19)

-   Added: Added SCSS _shared config_ `extends` tests.
-   Changed: `stylelint-config-wordpress/scss` now extends [`stylelint-config-recommended-scss`](https://github.com/kristerkari/stylelint-config-recommended-scss) (the net result of this change results in no rule changes for this SCSS config).
-   Updated: `stylelint-scss` to `3.3.0`.
-   Updated: `stylelint` to `9.5.0`.

## 13.0.0 (2018-03-19)

-   Added: stylelint `9.1.3` support.
-   Changed: Updated `stylelint` peer dependency version to `^9.1.3`.
-   Changed: Improved `no-duplicate-selectors` tests.
-   Removed: Jest snapshots.
-   Removed: `stylelint < 9.1.3` compatibility.
-   Updated: `selector-pseudo-element-colon-notation` to use `double`
-   Updated: `stylelint-config-recommended` to `2.1.0`.
-   Updated: `stylelint-scss` to `2.1.0`.
-   Updated: Bump minimum Node.js required version to `8.9.3`.

## 12.0.0 (2017-07-18)

-   Changed: `stylelint-config-wordpress` now extends [`stylelint-config-recommended`](https://github.com/stylelint/stylelint-config-recommended), which turns on the `at-rule-no-unknown`, `block-no-empty`, `comment-no-empty`, `declaration-block-no-ignored-properties`, `declaration-block-no-redundant-longhand-properties`, `font-family-no-duplicate-names`, `media-feature-name-no-unknown`, `no-empty-source` rule. These rules are part of stylelint's [possible errors](https://github.com/stylelint/stylelint/blob/HEAD/docs/user-guide/rules/list.md#possible-errors) rules.
-   Removed: `stylelint-scss < 1.5.1` compatibility.
-   Removed: Removed style guide docs.
-   Removed: `at-rule-no-unknown` custom `ignoreAtRules` options in `stylelint-config-wordpress/scss` shared config.
-   Added: `scss/at-rule-no-unknown` rule in `stylelint-config-wordpress/scss` shared config.
-   Added: NodeJS 8.x.x support.
-   Added: npm 5.x.x support.
-   Added: Jest snapshots to help detect and prevent regressions.

## 11.0.0 (2017-05-16)

-   Added: `declaration-property-unit-whitelist` rule to allow `px` and exclude `%` and `em` units in `line-height` values.
-   Changed: Relocated repo to https://github.com/WordPress-Coding-Standards.
-   Fixed: Include CSS config `at-rule-empty-line-before` rules in SCSS config.

## 10.0.2 (2017-04-29)

-   Added: Added `import` to `ignoreAtRules` option in `at-rule-empty-line-before` rule for SCSS config.

## 10.0.1 (2017-04-21)

-   Removed: `rule-non-nested-empty-line-before` rule from SCSS config. This rule is deprecated in stylelint v8, the new `rule-empty-line-before` rule already exists in the primary config.

## 10.0.0 (2017-04-21)

-   Added: `scss/selector-no-redundant-nesting-selector` rule in `stylelint-config-wordpress/scss` shared config.
-   Added: `selector-no-empty` rule.
-   Added: NodeJS 7.x.x support
-   Fixed: Added `stylelint-scss` plugin @if/@else placement rules.
-   Fixed: Ignore `relative` keyword names in `font-weight-notation` rule.
-   Fixed: Ignore proprietary `DXImageTransform.Microsoft` MS filters
-   Fixed: Removed `@debug` from `ignoreAtRules` array of `at-rule-no-unknown` rule in `stylelint-config-wordpress/scss` chared config.
-   Deprecated `blockless-group` option for `at-rule-empty-line-before` rule. Use the new `blockless-after-blockless` option instead.
-   Deprecated `media-feature-no-missing-punctuation` rule.
-   Deprecated `rule-nested-empty-line-before` and `rule-non-nested-empty-line-before` rules. Use the new `rule-empty-line-before` rule instead.
-   Deprecated `selector-no-empty` rule.
-   Refactor: Switch from AVA to Jest for tests.
-   Refactor: Switch from eslint-plugin-ava to eslint-plugin-jest.
-   Removed: `stylelint < 7.10.1` compatibility.
-   Removed: `stylelint-scss < 1.4.4` compatibility.
-   Removed: NodeJS 4.x support, `stylelint` and `stylelint-config-wordpress` now require NodeJS > 6.9.1 LTS or greater

## 9.1.1 (2016-09-30)

-   Fixed: Re-releasing failed npmjs.com 9.1.0 release as 9.1.1.

## 9.1.0 (2016-09-30)

-   Added: `stylelint-config-wordpress/scss` preset.

## 9.0.0 (2016-09-10)

-   Removed: `stylelint < 7.2.0` compatibility.
-   Removed: NodeJS 0.12.x support, `stylelint` and `stylelint-config-wordpress` now require NodeJS > 4.2.1 LTS or greater
-   Added: `at-rule-no-unknown` rule.
-   Added: `selector-attribute-quotes` rule.
-   Added: `font-weight-notation` rule.
-   Added: `max-line-length` rule.
-   Added: `property-no-unknown` rule.
-   Added: `selector-class-pattern` rule.
-   Added: `selector-id-pattern` rule.
-   Deprecated `no-missing-eof-newline` rule. Use the new `no-missing-end-of-source-newline` rule instead.
-   Fixed `font-family-name-quotes` test warning message in `values.js`.

## 8.0.0 (2016-06-14)

-   Removed: `stylelint < 6.6.0` compatibility.
-   Removed: `number-zero-length-no-unit` rule.
-   Added: `length-zero-no-unit` rule.
-   Added: `value-keyword-case` rule.

## 7.1.1 (2016-05-30)

-   Fixed: Re-releasing failed npmjs.com 7.0.0 release as 7.1.1.

## 7.1.0 (2016-05-30)

-   Fixed: `font-family-name-quotes` rule deprecated option `double-where-recommended` to new `always-where-recommended` option.
-   Fixed: `function-url-quotes` rule deprecated option `none` to new `never` option.
-   Removed: `stylelint < 6.5.1` compatibility.
-   Changed: Improved tests and documentation.
-   Added: `comment-empty-line-before` rule.

## 7.0.0 (2016-05-20)

-   Added: `keyframe-declaration-no-important` rule.
-   Added: `selector-pseudo-class-no-unknown` rule.
-   Added: `selector-pseudo-element-no-unknown` rule.
-   Added: `selector-type-no-unknown` rule.

## 6.0.0 (2016-05-17)

-   Added: `at-rule-name-space-after` rule.
-   Added: `no-extra-semicolons` rule.
-   Added: `selector-attribute-operator-space-after` rule.
-   Added: `selector-attribute-operator-space-before` rule.
-   Added: `selector-max-empty-lines` rule.

## 5.0.0 (2016-04-24)

-   Added: `at-rule-name-case` rule.
-   Added: `declaration-block-no-duplicate-properties` rule.
-   Added: `function-max-empty-lines` rule.
-   Added: `function-name-case` rule.
-   Added: `property-case` rule.
-   Added: `selector-attribute-brackets-space-inside` rule.
-   Added: `selector-pseudo-class-case` rule.
-   Added: `selector-pseudo-class-parentheses-space-inside` rule.
-   Added: `selector-pseudo-element-case` rule.
-   Added: `shorthand-property-no-redundant-values` rule.
-   Added: `unit-case` rule.
-   Added: `unit-no-unknown` rule.

## 4.0.0 (2016-03-25)

-   Removed: `stylelint < 5.2.0` compatibility.
-   Added: `at-rule-semicolon-newline-after` rule.
-   Added: `selector-type-case` rule.

## 3.0.1 (2016-03-10)

-   Added: `stylelint` version `^4.5.0` as a peer dependency to `peerDependencies` in `package.json`

## 3.0.0 (2016-03-08)

-   Removed: `stylelint < 4.5.0` compatibility.
-   Deprecated: `rule-no-shorthand-property-overrides` rule. Use the new `declaration-block-no-shorthand-property-overrides` rule instead.
-   Deprecated: `rule-trailing-semicolon` rule. Use the new `declaration-block-trailing-semicolon` rule instead.
-   Added: `color-named` rule.
-   Added: `declaration-block-no-shorthand-property-overrides` rule.
-   Added: `declaration-block-trailing-semicolon` rule.
-   Added: `string-no-newline` rule.

## 2.1.0 (2016-03-03)

-   Added: `max-empty-lines` rule, limits the number of adjacent empty lines to 2.
-   Changed: `rule-nested-empty-line-before` rule option `ignore: ["after-comment"]`.
-   Removed all vendor prefixes, lets autoprefixer handle vendor prefixes:
    -   Removed: `at-rule-no-vendor-prefix`
    -   Removed: `media-feature-name-no-vendor-prefix`
    -   Removed: `property-no-vendor-prefix`
    -   Removed: `selector-no-vendor-prefix`
    -   Removed: `value-no-vendor-prefix`

## 2.0.2 (2016-02-17)

-   Fixed another npmjs.com release issue

## 2.0.1 (2016-02-17)

-   Fixed npmjs.com release

## 2.0.0 (2016-02-17)

-   Removed: `media-query-parentheses-space-inside` rule.
-   Removed: `stylelint < 4.3.4` compatibility.
-   Added: `font-family-name-quotes` rule with double quotes where recommended option.
-   Added: `media-feature-no-missing-punctuation` rule.
-   Added: `no-invalid-double-slash-comments` rule.

## 1.1.1 (2016-01-19)

-   Changed: `rule-non-nested-empty-line-before` with option `ignore: ["after-comment"],`.

## 1.1.0 (2016-01-18)

-   Added: `selector-pseudo-element-colon-notation` with option `single`

## 1.0.1 (2015-12-11)

-   Changed: config syntax.

## 1.0.0 (2015-12-11)

-   Removed: `stylelint < 3.0.0` compatibility.
-   Changed: renamed the `function-space-after` rule to `function-whitespace-after`.
-   Changed: `at-rule-empty-line-before` with option `ignore: ["after-comment"],`.
-   Changed: `declaration-colon-space-after` with option `always-single-line`.
-   Added: `declaration-colon-newline-after` with option `always-multi-line`.
-   Added: `function-linear-gradient-no-nonstandard-direction`.

## 0.2.0 (2015-09-04)

-   Fixed: No quotes for URLs -> `"function-url-quotes": [ 2, "none" ]`.

## 0.1.0 (2015-08-01)

Initial release.
