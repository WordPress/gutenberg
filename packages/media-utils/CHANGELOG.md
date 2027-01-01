<!-- Learn how to maintain this file at https://github.com/WordPress/gutenberg/tree/HEAD/packages#maintaining-changelogs. -->

## Unreleased

## 6.4.0 (2026-12-16)

### Bug Fixes

-   `MediaUpload`: Fix a `TypeError` when opening the image editor for an image in an existing gallery ([#81285](https://github.com/WordPress/gutenberg/pull/81285)).

## 6.3.0 (2026-12-02)

### Bug Fixes

-   `sideloadMedia`: Report a sideload rejected by a multisite storage limit with the `STORAGE_LIMIT_REACHED` error code ([#86834](https://github.com/WordPress/gutenberg/pull/86834)).
-   `MediaEdit`: Show the image preview for attachments with `media_type` `image` and an empty `mime_type` ([#87207](https://github.com/WordPress/gutenberg/pull/87207)).
-   `MediaEdit`: Keep the compact control the same height after selecting media ([#87542](https://github.com/WordPress/gutenberg/pull/87542)).

## 6.2.0 (2026-11-18)

### Enhancements

-   `MediaUploadModal`: Query filters on attachment taxonomy fields by the taxonomy. ([#86458](https://github.com/WordPress/gutenberg/pull/86458))
-   `MediaUploadModal`: Add a `fields` prop for fields registered for attachments, shown alongside the modal's own as columns and filters. ([#86457](https://github.com/WordPress/gutenberg/pull/86457))

### Bug Fixes

-   `MediaUpload`: Keep the Media Library modal open when the component unmounts while it is in use, such as when replacing an image while the viewport crosses the medium breakpoint. The modal is removed once it closes ([#86882](https://github.com/WordPress/gutenberg/pull/86882)).

## 6.1.0 (2026-11-04)

### Enhancements

-   `MediaEdit`: Use design system's outline focus ring instead of previous box-shadow based implementation & only animate on items reorder. ([#84940](https://github.com/WordPress/gutenberg/pull/84940)).

## 6.0.0 (2026-10-20)

### Breaking Changes

-   Raise the minimum required Node.js version to `>=22.13.0`, for stable `require(esm)` support ([#84313](https://github.com/WordPress/gutenberg/pull/84313)).

## 5.57.0 (2026-10-07)

### Bug Fixes

-   Declare `react-dom` and `@types/react-dom` as peer dependencies, forwarding the peers of `@wordpress/element`, so strict package managers such as Yarn PnP can resolve them ([#83765](https://github.com/WordPress/gutenberg/pull/83765)).
-   `MediaUpload`: Fix `allowedTypes` being ignored when `gallery` prop is `true` ([#78257](https://github.com/WordPress/gutenberg/pull/78257)).

### Internal

-   Add `MediaEdit` and `MediaEditControl`, the media control of DataForm fields, as private APIs ([#84046](https://github.com/WordPress/gutenberg/pull/84046)).

## 5.56.0 (2026-09-23)

### New Features

-   `MediaUpload`: Add a `featuredImageFlow` prop that opens the featured image media frame. ([#83439](https://github.com/WordPress/gutenberg/pull/83439))

### Deprecations

-   `MediaUpload`: Deprecate the `unstableFeaturedImageFlow` prop in favor of `featuredImageFlow`. ([#83439](https://github.com/WordPress/gutenberg/pull/83439))

## 5.55.0 (2026-09-10)

### New Features

-   Media Library modal: Add an "Attached to" filter offering "Unattached" and an option for the post the modal was opened from, labelled with that post type's `uploaded_to_this_item` label as the classic media frame does. Adds `postId` and `postType` props supplying the post. The filter is not persisted with the rest of the view: it describes the task at hand rather than a standing preference ([#81974](https://github.com/WordPress/gutenberg/pull/81974)).

### Bug Fixes

-   Preserve array-valued fields in multipart form data so grouped image-size sideload requests reach the REST API as arrays ([#82353](https://github.com/WordPress/gutenberg/pull/82353)).

## 5.54.0 (2026-08-26)

### Enhancements

-   Media upload modal: Show thumbnails at their original aspect ratio inside the grid cell rather than cropping them to a square, so a media item's orientation is visible before it is inserted. Adds an "Original aspect ratio" toggle to the view options for switching back to cropped previews ([#81604](https://github.com/WordPress/gutenberg/pull/81604)).

### Bug Fixes

-   Report a server-side upload failure in plain language instead of passing on the REST client's `invalid_json` and `unknown_error` messages ([#81735](https://github.com/WordPress/gutenberg/pull/81735)).
-   Prevent editor block removal by stopping undo/redo event propagation when the Media Library modal is open ([#79898](https://github.com/WordPress/gutenberg/pull/79898)).

### Internal

-   Split tsconfig into a build project and a default dev project so dev files are type checked without publishing their declarations. ([#81514](https://github.com/WordPress/gutenberg/pull/81514))

## 5.53.0 (2026-08-12)

## 5.52.0 (2026-07-29)

### Internal

-   Remove the `window.__heicUploadSupport` type declaration, following the removal of the redundant flag ([#80452](https://github.com/WordPress/gutenberg/pull/80452)).

## 5.51.0 (2026-07-14)

### Enhancements

-   Use the emphasis font-weight token for UI emphasis ([#80093](https://github.com/WordPress/gutenberg/pull/80093)).
-   Widen React peer dependency ranges to `^18 || ^19` to support both React 18 and React 19 environments ([#80024](https://github.com/WordPress/gutenberg/pull/80024)).

## 5.50.0 (2026-07-01)

## 5.49.0 (2026-06-24)

## 5.48.1 (2026-06-16)

## 5.48.0 (2026-06-10)

### Code Quality

-   Add missing `@types/react` dependency. [#78882](https://github.com/WordPress/gutenberg/pull/78882).

## 5.47.0 (2026-05-27)

## 5.46.0 (2026-05-14)

## 5.45.0 (2026-04-29)

## 5.44.0 (2026-04-15)

## 5.43.0 (2026-04-01)

## 5.42.0 (2026-03-18)

## 5.41.0 (2026-03-04)

## 5.40.0 (2026-02-18)

## 5.39.0 (2026-01-29)

## 5.38.0 (2026-01-16)

## 5.36.0 (2025-11-26)

## 5.35.0 (2025-11-12)

## 5.34.0 (2025-10-29)

## 5.33.0 (2025-10-17)

## 5.32.0 (2025-10-01)

## 5.31.0 (2025-09-17)

## 5.30.0 (2025-09-03)

## 5.29.0 (2025-08-20)

## 5.28.0 (2025-08-07)

## 5.27.0 (2025-07-23)

## 5.26.0 (2025-06-25)

## 5.25.0 (2025-06-04)

## 5.24.0 (2025-05-22)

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

### New Features

-   Rewrite in TypeScript, exporting all the individual utility functions.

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

## 4.13.0 (2022-11-16)

## 4.12.0 (2022-11-02)

## 4.11.0 (2022-10-19)

## 4.10.0 (2022-10-05)

## 4.9.0 (2022-09-21)

## 4.8.0 (2022-09-13)

## 4.7.0 (2022-08-24)

## 4.6.0 (2022-08-10)

## 4.5.0 (2022-07-27)

## 4.4.0 (2022-07-13)

## 4.3.0 (2022-06-29)

## 4.2.0 (2022-06-15)

## 4.1.0 (2022-06-01)

## 4.0.0 (2022-05-18)

### Breaking Changes

-   The `onError` now always receives the `message` as a string ([#39448](https://github.com/WordPress/gutenberg/pull/39448)).

## 3.6.0 (2022-05-04)

## 3.5.0 (2022-04-21)

## 3.4.0 (2022-04-08)

## 3.3.0 (2022-03-23)

## 3.2.0 (2022-03-11)

## 3.1.0 (2022-01-27)

## 3.0.0 (2021-07-29)

### Breaking Changes

-   Upgraded React components to work with v17.0 ([#29118](https://github.com/WordPress/gutenberg/pull/29118)). There are no new features in React v17.0 as explained in the [blog post](https://reactjs.org/blog/2020/10/20/react-v17.html).

## 2.2.0 (2021-07-21)

## 2.1.0 (2021-05-20)

## 2.0.0 (2021-05-14)

### Breaking Changes

-   Drop support for Internet Explorer 11 ([#31110](https://github.com/WordPress/gutenberg/pull/31110)). Learn more at https://make.wordpress.org/core/2021/04/22/ie-11-support-phase-out-plan/.
-   Increase the minimum Node.js version to v12 matching Long Term Support releases ([#31270](https://github.com/WordPress/gutenberg/pull/31270)). Learn more at https://nodejs.org/en/about/releases/.

## 1.20.0 (2021-03-17)

## 0.1.0 (2019-01-03)

### New Features

-   Implemented first version of the package.
