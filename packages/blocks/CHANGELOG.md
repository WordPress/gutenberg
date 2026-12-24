<!-- Learn how to maintain this file at https://github.com/WordPress/gutenberg/tree/HEAD/packages#maintaining-changelogs. -->

## Unreleased

### Bug Fixes

-   `pasteHandler`: Keep text that follows a paragraph in the pasted HTML in its own paragraph, instead of joining it onto that paragraph ([#88909](https://github.com/WordPress/gutenberg/pull/88909)).
-   `rawHandler`, `pasteHandler`: Convert a shortcode on its own line to its block even when there is an inline or escaped shortcode before or after it ([#88936](https://github.com/WordPress/gutenberg/pull/88936)).

## 17.4.0 (2026-12-16)

### Deprecations

-   Stabilise the `__experimentalLabel` block type property as `label`. `__experimentalLabel` keeps working but is deprecated ([#75417](https://github.com/WordPress/gutenberg/pull/75417)).
-   Stabilise `__experimentalGetBlockLabel` and `__experimentalGetAccessibleBlockLabel` as `getBlockLabel` and `getAccessibleBlockLabel`. The experimental exports keep working but are deprecated ([#75417](https://github.com/WordPress/gutenberg/pull/75417)).

### Bug Fixes

-   `pasteHandler`: Return text instead of a Math block for a LaTeX formula in `INLINE` mode ([#87874](https://github.com/WordPress/gutenberg/pull/87874)).
-   `pasteHandler`: Unwrap links that have no `href` and no `id` left, such as the bookmarks Word wraps around headings ([#88325](https://github.com/WordPress/gutenberg/pull/88325)).
-   Fix incomplete `BlockConfiguration` and `BlockSupports` types ([#88154](https://github.com/WordPress/gutenberg/pull/88154)).
-   Allow the `label` and `__experimentalLabel` callback types to return `RichTextData` ([#88278](https://github.com/WordPress/gutenberg/pull/88278), [#88295](https://github.com/WordPress/gutenberg/pull/88295)).
-   `BlockDeprecation`: Allow `migrate` callbacks to return `undefined` to retain parsed attributes unchanged ([#88364](https://github.com/WordPress/gutenberg/pull/88364)).
-   `BlockBlockTransform` & `BlockConfiguration`: Discriminate `BlockBlockTransform` on `isMultiBlock` (`SingleBlockBlockTransform` and `MultiBlockBlockTransform`) and drop `Attributes` from `BlockConfiguration['transforms']['from']` ([#88348](https://github.com/WordPress/gutenberg/pull/88348)).

## 17.3.0 (2026-12-02)

### New Features

-   Block attribute definitions accept `uniqueItems` on `array` attributes and `properties` on `object` attributes. During real-time collaboration, the items that collaborators add to or remove from a list of unique items at the same time are all kept ([#86628](https://github.com/WordPress/gutenberg/pull/86628)).
-   Add the `rotate` style property, for the `transform.rotate` block support ([#86240](https://github.com/WordPress/gutenberg/pull/86240)).
-   Add the `translate` style property, for the `transform.translate` block support ([#86282](https://github.com/WordPress/gutenberg/pull/86282)).
-   Add the `scale` style property, for the `transform.scale` block support ([#86727](https://github.com/WordPress/gutenberg/pull/86727)).
-   Export the `TemplateItem` type ([#87140](https://github.com/WordPress/gutenberg/pull/87140)).

### Bug Fixes

-   `registerBlockType`: Make the `settings` properties optional when the first argument is a block name, since `block.json` metadata registered on the server provides them ([#87623](https://github.com/WordPress/gutenberg/pull/87623)).
-   `BlockEditProps`: Add the `name` prop passed to a block's `edit` component ([#87485](https://github.com/WordPress/gutenberg/pull/87485)).
-   `BlockConfiguration`: Type `example.attributes` as `Partial< Attributes >` instead of the `BlockType` attribute schema ([#87543](https://github.com/WordPress/gutenberg/pull/87543)).
-   `BlockVariation`: Type `attributes` as `Partial< Attributes >` ([#87551](https://github.com/WordPress/gutenberg/pull/87551)).
-   `BlockExampleInnerBlock`: Type `attributes` as `Record< string, unknown >` instead of the `BlockType` attribute schema ([#87585](https://github.com/WordPress/gutenberg/pull/87585)).
-   `SpacingProps`: Accept `AxialDirection[]` for `margin` and `padding` ([#87596](https://github.com/WordPress/gutenberg/pull/87596)).
-   `BlockExampleInnerBlock`: Make `attributes` optional ([#87616](https://github.com/WordPress/gutenberg/pull/87616)).
-   `BlockDeprecation`: Make `save` optional for dynamic block deprecations ([#87600](https://github.com/WordPress/gutenberg/pull/87600)).
-   `BlockVariation`: Type `icon` as `BlockTypeIcon`, so it accepts icon descriptors ([#87557](https://github.com/WordPress/gutenberg/pull/87557)).
-   `BlockConfiguration`: Allow `getEditWrapperProps` to return `undefined` ([#87654](https://github.com/WordPress/gutenberg/pull/87654)).
-   `BlockEditProps`: Add optional `toggleSelection` prop ([#87682](https://github.com/WordPress/gutenberg/pull/87682)).
-   Paste handling: remove Microsoft Word comments and their markers from pasted content ([#86812](https://github.com/WordPress/gutenberg/pull/86812)).
-   Legacy block attributes are now converted to their block support equivalents in templates and legacy content: text alignment to `style.typography.textAlign`, Button width to `style.dimensions.width`, Button border radius to `style.border.radius`, Buttons and Navigation justification and orientation to the flex layout, and Latest Posts `postLayout` and `columns` to the grid layout ([#86573](https://github.com/WordPress/gutenberg/issues/86573)).

### Internal

-   Update `colord` dependency to 2.14.0 ([#87252](https://github.com/WordPress/gutenberg/pull/87252)).
-   Update `uuid` dependency to 14.0.3 ([#87242](https://github.com/WordPress/gutenberg/pull/87242)).

## 17.2.0 (2026-11-18)

### Enhancements

-   `BlockEditProps`: Add the optional `insertBlocksAfter`, `mergeBlocks`, `onReplace` and `onRemove` props that the block editor passes to a block's `edit` component ([#86993](https://github.com/WordPress/gutenberg/pull/86993)).
-   Paste handling: stop adding `rel="noopener"` to pasted links that open in a new tab, as browsers already apply `noopener` to `target="_blank"` links ([#86499](https://github.com/WordPress/gutenberg/pull/86499)).

## 17.1.0 (2026-11-04)

### Enhancements

-   The parser logs the "Updated Block" message for migrated blocks only when `SCRIPT_DEBUG` is on, which makes loading posts with many blocks to migrate faster ([#85736](https://github.com/WordPress/gutenberg/pull/85736)).

### Bug Fixes

-   Add the `input` block transform type, and let `getSaveElement` take an element in place of inner blocks in the types, as the runtime already does ([#85025](https://github.com/WordPress/gutenberg/pull/85025)).
-   `isReusableBlock`, `isTemplatePart`: Accept any object with a name ([#85031](https://github.com/WordPress/gutenberg/pull/85031)).
-   `applyBuiltInValidationFixes` removes an `anchor` or `ariaLabel` the block's markup no longer carries, where before it could only assign one. Deleting an `id` or `aria-label` by hand no longer leaves the block unable to validate ([#82836](https://github.com/WordPress/gutenberg/pull/82836)).
-   Raw HTML conversion keeps an element's `id` as the block's `anchor`, and its `class` on every raw transform rather than only those declaring a `transform` function. Converting a Classic block that contains `<h2 id="section-one">` no longer drops the anchor, and pasting one keeps it again, as before WordPress 7.0 ([#82836](https://github.com/WordPress/gutenberg/pull/82836)).
-   Raw HTML conversion no longer copies the classes a block adds itself into `className`. `<ul class="wp-block-list fancy">` now converts to a List block with `className: "fancy"`, where before it got `"wp-block-list fancy"` ([#82836](https://github.com/WordPress/gutenberg/pull/82836)).
-   `rawHandler`, `pasteHandler`: Keep shortcodes in text inline unless they're on their own line, or aligned at the start or end of a line ([#85795](https://github.com/WordPress/gutenberg/pull/85795)).

### Internal

-   Convert the `isInlineContent` test to TypeScript, and split tsconfig into a build project and a default dev project so the tests are type checked without publishing their declarations ([#85534](https://github.com/WordPress/gutenberg/pull/85534)).

## 17.0.0 (2026-10-20)

### Breaking Changes

-   Raise the minimum required Node.js version to `>=22.13.0`, for stable `require(esm)` support ([#84313](https://github.com/WordPress/gutenberg/pull/84313)).
-   Stop normalizing deprecated responsive style state aliases while parsing blocks; saved style attributes must use canonical state keys ([#84531](https://github.com/WordPress/gutenberg/pull/84531)).

### Bug Fixes

-   `getBlockSupport` and `hasBlockSupport`: Accept the feature as an array of path segments in the types, as the store selectors and runtime already do ([#84708](https://github.com/WordPress/gutenberg/pull/84708)).
-   Add the `backgroundClip`, `backgroundPosition`, `backgroundRepeat` and `gradient` background supports to the block supports type ([#84709](https://github.com/WordPress/gutenberg/pull/84709)).
-   `__experimentalLabel`: Type the block label callback as optional and allowed to return nothing, as `getBlockLabel` already handles ([#84723](https://github.com/WordPress/gutenberg/pull/84723)).
-   `BlockType`: Add the documented `transforms.ungroup` callback to the type ([#84906](https://github.com/WordPress/gutenberg/pull/84906)).

## 16.2.0 (2026-10-07)

### Bug Fixes

-   `pasteHandler`: Give each pasted data-URI image a unique filename, so uploading several images pasted at once (for example from Google Docs) no longer collides server-side and overwrites images with each other ([#79480](https://github.com/WordPress/gutenberg/pull/79480)).
-   `pasteHandler`: replace non-breaking spaces at the start and end of a run of text with regular spaces, so the ones browsers insert between text and a link become normal spaces and the ones at the end of a line are removed ([#83464](https://github.com/WordPress/gutenberg/pull/83464)).
-   Declare `react-dom` and `@types/react-dom` as peer dependencies, forwarding the peers of `@wordpress/element`, so strict package managers such as Yarn PnP can resolve them ([#83765](https://github.com/WordPress/gutenberg/pull/83765)).

## 16.1.0 (2026-09-23)

### New Features

-   Add support for the text shadow style property ([#79584](https://github.com/WordPress/gutenberg/pull/79584)).

## 16.0.0 (2026-09-10)

### Breaking Changes

-   `BlockTransform` is now a discriminated union over its `type`, so that each kind of transform declares its own fields: `shortcode` transforms accept `tag` and `attributes` with `shortcode` matchers, `enter` transforms `regExp`, `prefix` transforms `prefix`, and `raw` transforms `selector` and `schema`. `blocks`, `variationName` and `shortcuts` now belong to `block` transforms only, and `blocks` is required there. This fixes type errors when registering blocks with documented shortcode transforms, but reading a variant field off a `BlockTransform` that has not been narrowed on its `type` no longer compiles — including the result of `findTransform` ([#81811](https://github.com/WordPress/gutenberg/issues/81811)).
-   Removed the `transforms.supportedMobileTransforms` block type property, along with the `supportedMobileTransforms` and `usingMobileTransformations` properties of a block transform. They were only meaningful to the React Native implementation, removed in [#78747](https://github.com/WordPress/gutenberg/pull/78747), and nothing reads them any more. Note that the filter they drove was not platform-gated: a block type still declaring `supportedMobileTransforms` had its transforms filtered everywhere, and `getBlockTransforms` no longer filters them at all ([#81831](https://github.com/WordPress/gutenberg/pull/81831)).

### Bug Fixes

-   `getBlockAttributes` no longer breaks when a block has no content to parse, such as a self-closing shortcode: missing content is treated as empty markup instead of reaching the attribute matchers ([#81831](https://github.com/WordPress/gutenberg/pull/81831)).

## 15.27.0 (2026-08-26)

### New Features

-   Block variations and `block` type block transforms accept a `shortcut` property, declaring a keyboard shortcut that applies the variation or transform to the selected block. See the [block variations](https://developer.wordpress.org/block-editor/reference-guides/block-api/block-variations/) and [block transforms](https://developer.wordpress.org/block-editor/reference-guides/block-api/block-transforms/) documentation ([#81588](https://github.com/WordPress/gutenberg/pull/81588)).

## 15.26.0 (2026-08-12)

### Internal

-   Update `hpq` to 1.4.0 for its bundled TypeScript types ([#81199](https://github.com/WordPress/gutenberg/pull/81199)).

## 15.25.0 (2026-07-29)

### Internal

-   Update `memize` to 2.1.1 ([#80764](https://github.com/WordPress/gutenberg/pull/80764)).

## 15.24.0 (2026-07-14)

### Enhancements

-   Widen React peer dependency ranges to `^18 || ^19` to support both React 18 and React 19 environments ([#80024](https://github.com/WordPress/gutenberg/pull/80024)).

## 15.23.0 (2026-07-01)

## 15.22.0 (2026-06-24)

### Internal

- Replace `showdown` with `marked` for Markdown paste handling. Smaller bundle, modern maintenance, native types.

## 15.21.1 (2026-06-16)

## 15.21.0 (2026-06-10)

### Code Quality

-   Add missing `@types/react` dependency. [#78882](https://github.com/WordPress/gutenberg/pull/78882).

### Internal

-   Dependency updates ([#77954](https://github.com/WordPress/gutenberg/pull/77954)).

## 15.20.0 (2026-05-27)

### Bug Fix

- Fix `mergeSchemas` in `getBlockContentSchemaFromTransforms` to preserve array values (e.g. `classes`) instead of converting them to objects with numeric string keys when merging schemas ([#70615](https://github.com/WordPress/gutenberg/pull/70615)).
- Paste: Move leading and trailing spaces out of inline formatting elements (such as links) so the formatting wraps only its meaningful content. This corrects markup from editors like Google Docs that place the separating space inside the link.

## 15.19.0 (2026-05-14)

## 15.18.0 (2026-04-29)

- Update `registerBlockType` to accept the attributes type as a generic.
- Update `registerBlockVariation`, `unregisterBlockVariation` type signature to match the dispatch call.

## 15.17.0 (2026-04-15)

## 15.16.0 (2026-04-01)

## 15.15.0 (2026-03-18)

## 15.14.0 (2026-03-04)

## 15.13.0 (2026-02-18)

## 15.12.0 (2026-01-29)

## 15.11.0 (2026-01-16)

## 15.9.0 (2025-11-26)

## 15.8.0 (2025-11-12)

## 15.7.0 (2025-10-29)

## 15.6.0 (2025-10-17)

## 15.5.0 (2025-10-01)

## 15.4.0 (2025-09-17)

## 15.3.0 (2025-09-03)

## 15.2.0 (2025-08-20)

## 15.1.0 (2025-08-07)

## 15.0.0 (2025-07-23)

### Breaking changes

-   `registerBlockType`: Set default `apiVersion` when none is provided during client-side block registration ([#70750](https://github.com/WordPress/gutenberg/pull/70750)).

## 14.15.0 (2025-06-25)

## 14.14.0 (2025-06-04)

## 14.13.0 (2025-05-22)

## 14.12.0 (2025-05-07)

## 14.11.0 (2025-04-11)

## 14.10.0 (2025-03-27)

## 14.9.0 (2025-03-13)

## 14.8.0 (2025-02-28)

## 14.7.0 (2025-02-12)

## 14.6.0 (2025-01-29)

## 14.5.0 (2025-01-15)

## 14.4.0 (2025-01-02)

## 14.3.0 (2024-12-11)

## 14.2.0 (2024-11-27)

## 14.1.0 (2024-11-16)

## 14.0.0 (2024-10-30)

### Breaking changes

- Normalize `blockType.parent` to be an array. While string values were never supported, they appeared to work with some unintended side-effects that have been fixed by [#66250](https://github.com/WordPress/gutenberg/pull/66250). For that reason, we've added some code that automatically migrates strings to arrays — though it still raises a warning.

## 13.10.0 (2024-10-16)

## 13.9.0 (2024-10-03)

## 13.8.0 (2024-09-19)

## 13.7.0 (2024-09-05)

## 13.6.0 (2024-08-21)

## 13.5.0 (2024-08-07)

## 13.4.0 (2024-07-24)

## 13.3.0 (2024-07-10)

## 13.2.0 (2024-06-26)

## 13.1.0 (2024-06-15)

## 13.0.0 (2024-05-31)

### Breaking Changes

-   Variables like `process.env.IS_GUTENBERG_PLUGIN` have been replaced by `globalThis.IS_GUTENBERG_PLUGIN`. Build systems using `process.env` should be updated ([#61486](https://github.com/WordPress/gutenberg/pull/61486)).
-   Increase the minimum required Node.js version to v18.12.0 matching long-term support releases ([#31270](https://github.com/WordPress/gutenberg/pull/61930)). Learn more about [Node.js releases](https://nodejs.org/en/about/previous-releases).

## 12.35.0 (2024-05-16)

## 12.34.0 (2024-05-02)

## 12.33.0 (2024-04-19)

## 12.32.0 (2024-04-03)

## 12.31.0 (2024-03-21)

## 12.30.0 (2024-03-06)

## 12.29.0 (2024-02-21)

## 12.28.0 (2024-02-09)

## 12.27.0 (2024-01-24)

## 12.26.0 (2024-01-10)

## 12.25.0 (2023-12-13)

## 12.24.0 (2023-11-29)

## 12.23.0 (2023-11-16)

## 12.22.0 (2023-11-02)

## 12.21.0 (2023-10-18)

## 12.20.0 (2023-10-05)

## 12.19.0 (2023-09-20)

## 12.18.0 (2023-08-31)

## 12.17.0 (2023-08-16)

## 12.16.0 (2023-08-10)

## 12.15.0 (2023-07-20)

## 12.14.0 (2023-07-05)

## 12.13.0 (2023-06-23)

## 12.12.0 (2023-06-07)

## 12.11.0 (2023-05-24)

## 12.10.0 (2023-05-10)

## 12.9.0 (2023-04-26)

## 12.8.0 (2023-04-12)

## 12.7.0 (2023-03-29)

## 12.6.0 (2023-03-15)

## 12.5.0 (2023-03-01)

## 12.4.0 (2023-02-15)

## 12.3.0 (2023-02-01)

## 12.2.0 (2023-01-11)

## 12.1.0 (2023-01-02)

## 12.0.0 (2022-12-14)

### Breaking Changes

-   Updated dependencies to require React 18 ([45235](https://github.com/WordPress/gutenberg/pull/45235))

## 11.21.0 (2022-11-16)

## 11.20.0 (2022-11-02)

## 11.19.0 (2022-10-19)

## 11.18.0 (2022-10-05)

### Deprecations

-   Deprecate non-string descriptions ([#44455](https://github.com/WordPress/gutenberg/pull/44455)).

## 11.17.0 (2022-09-21)

-   The block attribute sources `children` and `node` have been deprecated. Please use the `html` source instead. See https://developer.wordpress.org/block-editor/how-to-guides/block-tutorial/introducing-attributes-and-editable-fields/ and the core blocks for examples.

## 11.16.0 (2022-09-13)

## 11.15.0 (2022-08-24)

### Bug Fixes

-   Packages: Replace `is-plain-obj` with `is-plain-object` ([#43511](https://github.com/WordPress/gutenberg/pull/43511)).

## 11.14.0 (2022-08-10)

## 11.13.0 (2022-07-27)

## 11.12.0 (2022-07-13)

### Deprecations

-   `withBlockContentContext` is no longer used by the block editor and therefore got deprecated ([#41395](https://github.com/WordPress/gutenberg/pull/41395)).

### New Features

-   The shortcode transformer now accepts a `transform` method to allow advanced controls over the transformed result. For instance, it's now possible to define custom `innerBlocks` for the transformed block. ([#42001](https://github.com/WordPress/gutenberg/pull/42001))

## 11.11.0 (2022-06-29)

## 11.10.0 (2022-06-15)

## 11.9.0 (2022-06-01)

## 11.8.0 (2022-05-18)

## 11.7.0 (2022-05-04)

## 11.6.0 (2022-04-21)

## 11.5.0 (2022-04-08)

## 11.4.0 (2022-03-23)

## 11.3.0 (2022-03-11)

## 11.2.0 (2022-01-27)

## 11.1.0 (2021-09-09)

### Bug Fixes

-   Register a block even when an invalid value provided for the icon setting ([#34350](https://github.com/WordPress/gutenberg/pull/34350)).

### New Features

-   The `isMatch` callback on block transforms now receives the block object (or block objects if `isMulti` is `true`) as its second argument.

## 11.0.0 (2021-07-29)

### Breaking Changes

-   Upgraded React components to work with v17.0 ([#29118](https://github.com/WordPress/gutenberg/pull/29118)). There are no new features in React v17.0 as explained in the [blog post](https://reactjs.org/blog/2020/10/20/react-v17.html).

## 10.0.0 (2021-07-21)

### Breaking Changes

-   The deprecated `registerBlockTypeFromMetadata` function was removed. Please use `registerBlockType` that covers the same functionality ([#32030](https://github.com/WordPress/gutenberg/pull/32030)).

## 9.1.0 (2021-05-20)

### New Features

-   `registerBlockType` method can be used to register a block type using the metadata loaded from `block.json` file ([#32030](https://github.com/WordPress/gutenberg/pull/32030)).

### Deprecations

-   `registerBlockTypeFromMetadata` was deprecated in favor of `registerBlockType` that support now the same functionality ([#32030](https://github.com/WordPress/gutenberg/pull/32030)).

## 9.0.0 (2021-05-14)

### Breaking Changes

-   Drop support for Internet Explorer 11 ([#31110](https://github.com/WordPress/gutenberg/pull/31110)). Learn more at https://make.wordpress.org/core/2021/04/22/ie-11-support-phase-out-plan/.
-   Increase the minimum Node.js version to v12 matching Long Term Support releases ([#31270](https://github.com/WordPress/gutenberg/pull/31270)). Learn more at https://nodejs.org/en/about/releases/.

### New Features

-   `registerBlockTypeFromMetadata` method can be used to register a block type using the metadata loaded from `block.json` file ([#30293](https://github.com/WordPress/gutenberg/pull/30293)).

## 8.0.0 (2021-03-17)

### Breaking Changes

-   Reverted `cloneBlock` back to its original logic that doesn't sanitize block's attributes. [#28379](https://github.com/WordPress/gutenberg/pull/29111)

## 7.0.0 (2021-02-01)

### Breaking Changes

-   `cloneBlock` now sanitizes the attributes to match the same logic `createBlock` has. [#28379](https://github.com/WordPress/gutenberg/pull/28379)

## 6.25.0 (2020-12-17)

### New Features

-   Added a store definition `store` for the blocks namespace to use with `@wordpress/data` API ([#26655](https://github.com/WordPress/gutenberg/pull/26655)).

## 6.13.0 (2020-04-01)

### New Features

-   Blocks can now be registered with an `defaultStylePicker` flag in the `supports` setting, allowing the default style picker to be removed.

## 6.4.0 (2019-08-05)

### Enhancements

-   Omitting `attributes` or `keywords` settings will now stub default values (an empty object or empty array, respectively).

### Bug Fixes

-   The `'blocks.registerBlockType'` filter is now applied to each of a block's deprecated settings as well as the block's main settings. Ensures `supports` settings like `anchor` work for deprecations.

## 6.3.0 (2019-05-21)

### New Features

-   Added a default implementation for `save` setting in `registerBlockType` which saves no markup in the post content.
-   Added wildcard block transforms which allows for transforming all/any blocks in another block.

## 6.1.0 (2019-03-06)

### New Features

-   Blocks' `transforms` will receive `innerBlocks` as the second argument (or an array of each block's respective `innerBlocks` for a multi-transform).

### Bug Fixes

-   Block validation will now correctly validate character references, resolving some issues where a standalone ampersand `&` followed later in markup by a character reference (e.g. `&amp;`) could wrongly mark a block as being invalid. ([#13512](https://github.com/WordPress/gutenberg/pull/13512))

## 6.0.5 (2019-01-03)

## 6.0.4 (2018-12-12)

## 6.0.3 (2018-11-30)

## 6.0.2 (2018-11-21)

## 6.0.1 (2018-11-20)

## 6.0.0 (2018-11-15)

### Breaking Changes

-   `isValidBlock` has been removed. Please use `isValidBlockContent` instead but keep in mind that the order of params has changed.

### Bug Fixes

-   The block validator is more lenient toward equivalent encoding forms.

## 5.3.1 (2018-11-12)

## 5.3.0 (2018-11-09)

### New Features

-   `getBlockAttributes`, `getBlockTransforms`, `getSaveContent`, `getSaveElement` and `isValidBlockContent` methods can now take also block's name as the first param ([#11490](https://github.com/WordPress/gutenberg/pull/11490)). Passing a block's type object continues to work as before.
-   `registerBlockStyles` and `unregisterBlockStyles` can be triggered at any moment (before or after block registration).

## 5.2.0 (2018-11-09)

-   Paste: Google Docs: fix nested formatting, sub, sup and del.
-   Expose @wordpress/editor to Gutenberg mobile.
-   Separate Paste Handler.

## 5.1.2 (2018-11-03)

## 5.1.1 (2018-10-30)

## 5.1.0 (2018-10-30)

### New Features

-   `isValidBlockContent` function has been added ([#10891](https://github.com/WordPress/gutenberg/pull/10891)).

### Deprecations

-   `isValidBlock` function has been deprecated ([#10891](https://github.com/WordPress/gutenberg/pull/10891)). Use `isValidBlockContent` instead.

## 5.0.0 (2018-10-29)

### Breaking Changes

-   Attribute type coercion has been removed. Omit the source to preserve type via serialized comment demarcation.
-   `setUnknownTypeHandlerName` has been removed. Please use `setFreeformContentHandlerName` and `setUnregisteredTypeHandlerName` instead.
-   `getUnknownTypeHandlerName` has been removed. Please use `getFreeformContentHandlerName` and `getUnregisteredTypeHandlerName` instead.

### New Features

-   Added a `unregisterBlockStyle()` function to remove a block style variation.

## 4.0.4 (2018-10-19)

## 4.0.3 (2018-10-18)

## 4.0.0 (2018-09-30)

### Breaking Changes

-   `getDefaultBlockForPostFormat` has been removed.

## 3.0.0 (2018-09-05)

### Breaking Changes

-   The `isSharedBlock` function is removed. Use `isReusableBlock` instead.
-   Change how required built-ins are polyfilled with Babel 7 ([#9171](https://github.com/WordPress/gutenberg/pull/9171)). If you're using an environment that has limited or no support for ES2015+ such as lower versions of IE then using [core-js](https://github.com/zloirock/core-js) or [@babel/polyfill](https://babeljs.io/docs/en/next/babel-polyfill) will add support for these methods.

### Deprecations

-   The `getDefaultBlockForPostFormat` function has been deprecated.
