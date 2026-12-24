<!-- Learn how to maintain this file at https://github.com/WordPress/gutenberg/tree/HEAD/packages#maintaining-changelogs. -->

## Unreleased

### Bug Fixes

-   `MediaEdit`: Fix the horizontal move buttons moving items the wrong way in RTL languages ([#89070](https://github.com/WordPress/gutenberg/pull/89070)).

### Internal

-   `MediaEdit`: Read the `__experimentalDataViewsMediaModal` flag from a typed global instead of casting `window` ([#88931](https://github.com/WordPress/gutenberg/pull/88931)).

## 0.54.0 (2026-12-16)

### Enhancements

-   `MediaEdit`: Use the `--wpds-border-radius-*` tokens for its corner radii, so it follows the `cornerRadius` setting of `ThemeProvider` ([#87492](https://github.com/WordPress/gutenberg/pull/87492)).

## 0.53.0 (2026-12-02)

### Internal

-   Update `vitest` development dependency to 5.1.1 ([#87254](https://github.com/WordPress/gutenberg/pull/87254)).

## 0.52.0 (2026-11-18)

### Internal

-   Update the Vitest development dependency to 5.1.0 ([#86509](https://github.com/WordPress/gutenberg/pull/86509)).

## 0.51.0 (2026-11-04)

### Enhancements

- `MediaEdit`: Prevent animation on item removal for multiple select ([#85372](https://github.com/WordPress/gutenberg/pull/85372)).

### Internal

-   Update the Vitest development dependency to 5.0.5 ([#86173](https://github.com/WordPress/gutenberg/pull/86173)).

## 0.50.0 (2026-10-20)

### Breaking Changes

-   Raise the minimum required Node.js version to `>=22.13.0`, for stable `require(esm)` support ([#84313](https://github.com/WordPress/gutenberg/pull/84313)).
-   Remove the `deletePost`, `duplicatePattern`, `duplicatePost`, `duplicateTemplatePart`, `exportPattern`, `permanentlyDeletePost`, `renamePost`, `reorderPage`, `resetPost`, `restorePost`, `trashPost`, `viewPost` and `viewPostRevisions` actions, which moved to the `@wordpress/core-actions` script modules ([#84643](https://github.com/WordPress/gutenberg/pull/84643)).
-   Remove `CreateTemplatePartModal`, which moved to the private APIs of `@wordpress/patterns` ([#84643](https://github.com/WordPress/gutenberg/pull/84643)).
-   Remove the `authorField`, `commentStatusField`, `dateField`, `descriptionField`, `discussionField`, `excerptField`, `featuredImageField`, `formatField`, `lastEditedDateField`, `notesField`, `pageTitleField`, `parentField`, `passwordField`, `patternDescriptionField`, `patternSyncStatusField`, `patternTitleField`, `pingStatusField`, `postContentInfoField`, `postsPageTitleField`, `postsPerPageField`, `readOnlyDescriptionField`, `scheduledDateField`, `siteDiscussionField`, `slugField`, `statusField`, `stickyField`, `templateAuthorField`, `templateField`, `templatePartAuthorField`, `templateTitleField` and `titleField` fields, which moved to the `@wordpress/core-fields` script modules ([#84897](https://github.com/WordPress/gutenberg/pull/84897)).
-   Remove `orderField`, which nothing used ([#84897](https://github.com/WordPress/gutenberg/pull/84897)).
-   Remove the `BasePost`, `BasePostWithEmbeddedAuthor`, `Pattern` and `PostType` types, which only described the records of the removed fields ([#84897](https://github.com/WordPress/gutenberg/pull/84897)).

### Enhancements

-   Template field: Migrate template selection to `@wordpress/ui` `SelectControl` ([#84345](https://github.com/WordPress/gutenberg/pull/84345)).

### Bug Fixes

-   `PageTitleView`: Keep the page-type badge on a single line, so a list row with the `Privacy Policy Page` badge no longer grows and jumps when hovering reveals the primary action. ([#84368](https://github.com/WordPress/gutenberg/pull/84368))
-   Status and slug fields: When the post's `_links` lack the `wp:action-publish` relation, disable the status field and show only the permalink in the slug control, so a user who can't publish gets what the classic sidebar shows. ([#84371](https://github.com/WordPress/gutenberg/pull/84371))
-   `SlugEdit`: Keep the external link icon on the same line as the permalink when the slug can't be edited. ([#84371](https://github.com/WordPress/gutenberg/pull/84371))

## 0.49.0 (2026-10-07)

### Breaking Changes

-   Upgrade React to v19 ([#83941](https://github.com/WordPress/gutenberg/pull/83941)).

### Enhancements

-   `MediaEdit`: Use design system's outine focus ring instead of previous box-shadow based implementation. ([#83854](https://github.com/WordPress/gutenberg/pull/83854))

### Bug Fixes

-   `trashPost`, `permanentlyDeletePost`: Offer "Permanently delete" instead of "Trash" for posts without the `wp:action-trash` REST link. Requires WordPress 7.2 or the Gutenberg plugin ([#84045](https://github.com/WordPress/gutenberg/pull/84045)).
-   `AuthorView`: Fetch the author through the users list in the `view` context, so users who can't edit other users still see the author's name and avatar, including for authors without published posts. ([#83498](https://github.com/WordPress/gutenberg/pull/83498))
-   Declare `react-dom` and `@types/react-dom` as peer dependencies, forwarding the peers of `@wordpress/element`, so strict package managers such as Yarn PnP can resolve them ([#83765](https://github.com/WordPress/gutenberg/pull/83765)).
-   `MediaEdit`: Show a checkerboard background behind image previews, so images with transparent backgrounds stay visible, as in the classic featured image panel. ([#83846](https://github.com/WordPress/gutenberg/pull/83846))

## 0.48.0 (2026-09-23)

### Enhancements

-   Featured image field: support the `editor.PostFeaturedImage` filter in the post summary. ([#83133](https://github.com/WordPress/gutenberg/pull/83133))
-   Excerpt field: render nothing when the excerpt is empty. ([#82423](https://github.com/WordPress/gutenberg/pull/82423))
-   Featured image field: support the `editor.MediaUpload` filter in the post summary and open the featured-image media frame, as the classic panel does. ([#82678](https://github.com/WordPress/gutenberg/pull/82678))

### Bug Fixes

-   Hide the date, author and password fields when the post's `_links` lack the `wp:action-publish` / `wp:action-assign-author` relations, matching the classic sidebar. ([#82844](https://github.com/WordPress/gutenberg/pull/82844))
-   Template field: Show it on block themes to users who can't create templates, like the post editor's template panel. ([#82857](https://github.com/WordPress/gutenberg/pull/82857))
-   `MediaEdit`: Show a message instead of the picker when the user lacks permission to upload media. ([#82720](https://github.com/WordPress/gutenberg/pull/82720))
-   Featured image field: label the button that sets the image with the post type's `set_featured_image` label and title the DataViews media modal with its `featured_image` label, as the classic panel does. ([#83445](https://github.com/WordPress/gutenberg/pull/83445))

### Internal

-   Featured image field: pass the stabilized `featuredImageFlow` prop to `MediaEdit` alongside the deprecated `unstableFeaturedImageFlow`, so plugins reading either name still recognize the featured image. ([#83439](https://github.com/WordPress/gutenberg/pull/83439))
- 	Replace deprecated `word-break: break-word` with `overflow-wrap: anywhere` on the slug permalink help link to clear the Stylelint suppression. ([#82693](https://github.com/WordPress/gutenberg/pull/82693))

## 0.47.0 (2026-09-10)

### Enhancements

-   Show a "Privacy Policy Page" badge next to the title of the page assigned in Settings > Privacy, alongside the existing "Homepage" and "Posts Page" badges ([#82422](https://github.com/WordPress/gutenberg/pull/82422)).
-   Append an ellipsis (`…`) to the labels of the actions that open a dialog requiring further input or confirmation (`Delete…`, `Trash…`, `Permanently delete…`, `Rename…`, `Duplicate…`, `Reset…`, `Order…`), following the menu ellipsis guideline. The dialog titles keep the ellipsis-free wording. ([#81994](https://github.com/WordPress/gutenberg/pull/81994))
-   `PageTitleView`: Migrate the page-type badge from the private Components `Badge` to `@wordpress/ui` `Badge`. ([#82499](https://github.com/WordPress/gutenberg/pull/82499))

### Bug Fixes

-   `author`: Drop the custom `sort` callback, which read `_embedded.author` from the arguments although `Field.sort` receives the field values (the author ids), so every comparison returned `0` and in-memory sorting by author was a no-op. The field now sorts by author id through the `integer` type, matching the order the REST API returns for `orderby=author` ([#82559](https://github.com/WordPress/gutenberg/pull/82559)).
-   Hide the slug field for posts without a permalink, such as posts of non-public post types, matching the classic post URL panel ([#82341](https://github.com/WordPress/gutenberg/pull/82341)).
-   Normalize special characters in exported pattern filenames to prevent broken or unreadable files. ([#77033](https://github.com/WordPress/gutenberg/pull/77033))

### Internal

-   `pingStatusField`: Replace the custom `Edit` component with the built-in checkbox control of the `boolean` field type. The field now exposes the REST API's `open` / `closed` value as a boolean through `getValue` and `setValue`, and passes the help link as the field's `description` ([#82539](https://github.com/WordPress/gutenberg/pull/82539)).
-   `MediaEdit`: Space `ValidityIndicator` with `Stack` now that the indicator has no outer margin. ([#82267](https://github.com/WordPress/gutenberg/pull/82267))
-   Remove the template activation (`active_templates`) experiment checks from the rename, reset, and duplicate actions ([#82241](https://github.com/WordPress/gutenberg/pull/82241)).
-   Remove unused dependencies `@wordpress/hooks`, `@wordpress/primitives`, `@wordpress/router`, etc. ([#82103](https://github.com/WordPress/gutenberg/pull/82103)).
-   Update a source reference after its JSX file moved to the `.jsx` extension ([#80990](https://github.com/WordPress/gutenberg/pull/80990)).
-   Remove tsconfig project references to packages that are not dependencies ([#82106](https://github.com/WordPress/gutenberg/pull/82106)).

## 0.46.0 (2026-08-26)

### Enhancements

-   Export `build-style/*`, so the stylesheet can be imported as `@wordpress/fields/build-style/style.css` [#81769](https://github.com/WordPress/gutenberg/pull/81769)).

### Internal

-   Split tsconfig into a build project and a default dev project so dev files are type checked without publishing their declarations. ([#81516](https://github.com/WordPress/gutenberg/pull/81516))
-   Point tsconfig references at split dependencies' build projects. ([#81509](https://github.com/WordPress/gutenberg/pull/81509), [#81514](https://github.com/WordPress/gutenberg/pull/81514), [#81515](https://github.com/WordPress/gutenberg/pull/81515))
-   `parent`: Narrow the combobox `onChange` handler parameter to `string | null`, following the upstream `ComboboxControl` type fix that removed the accidental `undefined` from the callback type. ([#81568](https://github.com/WordPress/gutenberg/pull/81568))
-   `CreateTemplatePartModal`: Migrate the `utils` helpers to TypeScript. ([#81808](https://github.com/WordPress/gutenberg/pull/81808))
-   `MediaEdit`: Render the validity message with `ValidityIndicator` from `@wordpress/ui` instead of hand-rolled markup styled by `@wordpress/components` global class names. The valid state now shows the success icon rather than the error icon. ([#81230](https://github.com/WordPress/gutenberg/issues/81230)) ([#81574](https://github.com/WordPress/gutenberg/pull/81574))

## 0.45.0 (2026-08-12)

### Bug Fixes

-   `MediaEdit`: Decode HTML entities when displaying attachment titles. ([#81269](https://github.com/WordPress/gutenberg/pull/81269))

### Internal

-   Remove obsolete dependency grouping comments as part of the repository-wide separator-free import migration. ([#81248](https://github.com/WordPress/gutenberg/pull/81248))

## 0.44.0 (2026-07-29)

## 0.43.0 (2026-07-14)

### Enhancements

-   `Slug`: Use the emphasis font-weight token for help text ([#80093](https://github.com/WordPress/gutenberg/pull/80093)).

-   Widen React peer dependency ranges to `^18 || ^19` to support both React 18 and React 19 environments ([#80024](https://github.com/WordPress/gutenberg/pull/80024)).

-   `MediaEdit`: Update validation error message to be announced by screen readers. ([#79600](https://github.com/WordPress/gutenberg/pull/79600))

## 0.42.0 (2026-07-01)

## 0.41.0 (2026-06-24)

## 0.40.1 (2026-06-16)

## 0.40.0 (2026-06-10)

### Code Quality

-   Add missing `@types/react` dependency. [#78882](https://github.com/WordPress/gutenberg/pull/78882).

### Internal

-   Migrate `Tooltip` consumers from `@wordpress/components` to the new compositional `Tooltip` in `@wordpress/ui` ([#78691](https://github.com/WordPress/gutenberg/pull/78691)).

## 0.39.0 (2026-05-27)

## 0.38.0 (2026-05-14)

## 0.37.0 (2026-04-29)

## 0.36.0 (2026-04-15)

## 0.35.0 (2026-04-01)

## 0.34.0 (2026-03-18)

## 0.33.0 (2026-03-04)

## 0.32.0 (2026-02-18)

## 0.31.0 (2026-01-29)

## 0.30.0 (2026-01-16)

## 0.28.0 (2025-11-26)

## 0.27.0 (2025-11-12)

## 0.26.0 (2025-10-29)

## 0.25.0 (2025-10-17)

## 0.24.0 (2025-10-01)

## 0.23.0 (2025-09-17)

## 0.22.0 (2025-09-03)

### Enhancements

-   Update the base `titleField` to enable hiding. [#71369](https://github.com/WordPress/gutenberg/pull/71369)

## 0.21.0 (2025-08-20)

## 0.20.0 (2025-08-07)

## 0.19.0 (2025-07-23)

## 0.18.0 (2025-06-25)

## 0.17.0 (2025-06-04)

## 0.16.0 (2025-05-22)

## 0.15.0 (2025-05-07)

## 0.14.0 (2025-04-11)

## 0.13.0 (2025-03-27)

## 0.12.0 (2025-03-13)

## 0.11.0 (2025-02-28)

## 0.10.0 (2025-02-12)

## 0.9.0 (2025-01-29)

## 0.8.0 (2025-01-15)

## 0.7.0 (2025-01-02)

## 0.6.0 (2024-12-11)

## 0.5.0 (2024-11-27)

## 0.4.0 (2024-11-16)

## 0.3.0 (2024-10-30)

## 0.2.0 (2024-10-16)

## 0.1.0 (2024-10-03)

Initial release.
