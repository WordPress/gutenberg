<!-- Learn how to maintain this file at https://github.com/WordPress/gutenberg/tree/HEAD/packages#maintaining-changelogs. -->

## Unreleased

### New Features

-   Add an `addEditedImage` action that applies flip, rotate and crop edits to an image with vips and uploads the result as a new attachment through the regular pipeline, the client-side counterpart of the REST `media/<id>/edit` endpoint. An image past the client memory budget fails with `IMAGE_EDIT_ERROR` before any decode is attempted, so the caller can hand the edit to the server. The upload size limit is checked against the edited file, so a crop that fits can be saved even when the original does not, and one that does not fit fails the same way ([#82362](https://github.com/WordPress/gutenberg/pull/82362)).
-   Export `exceedsClientProcessingMemory` and the `ImageDimensions` type, so a caller that already knows an image's dimensions can route it to the server without downloading it ([#82362](https://github.com/WordPress/gutenberg/pull/82362)).

## 0.47.0 (2026-12-16)

### Bug Fixes

-   Keep the uploaded file as `original_image` for images over the big image size threshold with EXIF rotation, instead of a rotated copy ([#83785](https://github.com/WordPress/gutenberg/pull/83785)).

## 0.46.0 (2026-12-02)

### Bug Fixes

-   Keep an image whose sub-sizes a multisite storage limit rejected, instead of deleting it, and list uploads that are missing sub-sizes so the editor can warn about them ([#86834](https://github.com/WordPress/gutenberg/pull/86834)).

### Internal

-   Update `uuid` dependency to 14.0.3 ([#87242](https://github.com/WordPress/gutenberg/pull/87242)).

## 0.45.0 (2026-11-18)

### New Features

-   Add `isClientSideSupportedFormat()` to tell whether client-side media processing supports a file's format, so callers outside the store, such as the core Media Library uploader, can route files without keeping their own list of formats ([#86541](https://github.com/WordPress/gutenberg/pull/86541)).

## 0.44.0 (2026-11-04)

### Bug Fixes

-   Preserve EXIF metadata when converting HEIC images to JPEG with client-side media processing ([#82040](https://github.com/WordPress/gutenberg/pull/82040)).
-   Finish uploading an image that wasm-vips can process but the browser cannot decode. The big image size threshold check let the `createImageBitmap()` rejection escape, leaving the upload stuck in thumbnail generation ([#83530](https://github.com/WordPress/gutenberg/pull/83530)).

## 0.43.0 (2026-10-20)

### Breaking Changes

-   Raise the minimum required Node.js version to `>=22.13.0`, for stable `require(esm)` support ([#84313](https://github.com/WordPress/gutenberg/pull/84313)).

### Enhancements

-   Add a `generateAnimatedImageSubsizes` store setting, carried in the REST API root index from the new `wp_generate_animated_image_subsizes` filter, and a matching `preserveAnimation` option on `vipsResizeImage`. Sub-sizes of animated GIF and WebP images, cropped ones included, keep their animation instead of flattening to the first frame unless the setting is `false` ([#80385](https://github.com/WordPress/gutenberg/pull/80385)).
-   Upgrade `wasm-vips` to 0.0.19, which can grow WASM memory up to 2 GiB, and raise the client-side image memory budgets accordingly ([#84980](https://github.com/WordPress/gutenberg/pull/84980)).

### Internal

-   Remove unused internal filename helpers and the orphaned URL dependency ([#85094](https://github.com/WordPress/gutenberg/pull/85094)).
-   Convert the private actions tests to TypeScript ([#84930](https://github.com/WordPress/gutenberg/pull/84930)).

## 0.42.0 (2026-10-07)

## 0.41.0 (2026-09-23)

### New Features

-   Add the `isHeicFile` export, which recognizes a HEIC/HEIF image from its file header rather than from the MIME type the browser infers from the file name ([#81737](https://github.com/WordPress/gutenberg/pull/81737)).

### Bug Fixes

-   Detect HEIC uploads from the file header rather than the file name, so a HEIC file with a wrong extension or an empty MIME type is converted instead of leaving the upload stuck, and abandon a stalled `ImageDecoder` decode after a timeout instead of hanging the upload ([#81737](https://github.com/WordPress/gutenberg/pull/81737)).
-   An upload step is no longer silently skipped when the same queue item is processed twice. `processItem` started the next operation without checking whether one was already running, so a re-entrant dispatch (a finishing child sideload pinging its parent, or `resumeQueue` walking the whole queue) ran the same handler a second time, and each run finished the operation, shifting two steps off the item's pipeline ([#83031](https://github.com/WordPress/gutenberg/pull/83031)).

## 0.40.0 (2026-09-10)

### Bug Fixes

-   A HEIC file that fails to convert for a reason other than a missing decoder, such as a damaged or truncated file or a canvas that could not be created, is no longer reported as the browser being unable to read HEIC. That message names a browser that would decode HEIC instead, which is no help when the codec was never the problem. It is now kept for the one case that earns it, where no decoding strategy is available at all; everything else reports a processing error ([#81123](https://github.com/WordPress/gutenberg/issues/81123)).

### Internal

-   Add a private `getFailureCount` selector, a running tally of top-level items cancelled because they failed. Failed items leave the queue just like successful ones, so this is the only record that an upload did not make it ([#81132](https://github.com/WordPress/gutenberg/issues/81132)).
-   Remove unused dependency `@wordpress/preferences` ([#82103](https://github.com/WordPress/gutenberg/pull/82103)).
-   Remove tsconfig project references to packages that are not dependencies ([#82106](https://github.com/WordPress/gutenberg/pull/82106)).

## 0.39.0 (2026-08-26)

### Internal

-   Split tsconfig into a build project and a default dev project so dev files are type checked without publishing their declarations. ([#81514](https://github.com/WordPress/gutenberg/pull/81514))

## 0.38.0 (2026-08-12)

### Enhancements

-   The error shown when a HEIC file cannot be converted now explains the failure in terms of the browser and operating system in use, and points at the browsers that do decode HEIC there, since HEIC decoding depends on OS-provided codecs. Exposed as the new `getHeicUnsupportedMessage` and `getHeicConversionAdvice` exports ([#81123](https://github.com/WordPress/gutenberg/issues/81123)).

### Bug Fixes

-   A failed `/finalize` request is no longer reported as a successful upload. Finalize is the server's commit point for the attachment metadata (responsive sub-sizes and the final `-scaled` file reference); when it fails, the item is now cancelled and the error surfaced instead of showing "upload complete" and keeping an attachment that is missing its registered sizes ([#80673](https://github.com/WordPress/gutenberg/issues/80673)).
## 0.37.0 (2026-07-29)

### Breaking Changes

-   `vipsResizeImage`, `vipsCompressImage`, and `vipsConvertImageFormat` now accept their optional parameters (`smartCrop`, `addSuffix`, `signal`, `scaledSuffix`, `quality`, `interlaced`, `stripMeta`, `maxBitdepth`) as a single trailing `options` object instead of positional arguments ([#80328](https://github.com/WordPress/gutenberg/issues/80328)).

### Enhancements

-   Honor the `image_strip_meta` and `image_max_bit_depth` filters for client-side processed images via the new `imageStripMeta` and `imageMaxBitDepth` settings, carried in the REST API root index ([#80216](https://github.com/WordPress/gutenberg/issues/80216)).
-   Animated GIF to video conversion is now abandoned after a timeout (default 30 seconds) and skipped entirely for GIFs whose total decoded pixels (width × height × frame count) exceed a budget. In both cases the original GIF upload is kept and no error is surfaced; a `SCRIPT_DEBUG` diagnostic explains the skip. Both knobs are configurable via the `TranscodeGif` operation args ([#80376](https://github.com/WordPress/gutenberg/issues/80376)).

### Bug Fixes

-   `cancelItem` no longer awaits the best-effort worker cancellation calls. A busy vips worker is synchronously blocked inside a wasm call and cannot answer the cancellation RPC until every operation already queued in the worker finishes, which for a large animated GIF left cancelled items stuck in the queue - and the parent attachment unfinalized - for minutes ([#80376](https://github.com/WordPress/gutenberg/issues/80376)).
-   Pass `isTransportOnly: true` to the `mediaUpload` setting when the queue uploads a file, so consumers that manage the upload lifecycle themselves (progress tracking, save locking) don't handle the same file twice ([#80369](https://github.com/WordPress/gutenberg/issues/80369)).

## 0.36.0 (2026-07-14)

### Enhancement

-   Honor the `wp_editor_set_quality` filter for client-side processed images. Sub-size resizing and transcoding now use the size-aware quality reported by the new `image_quality` field on the attachment upload response, instead of a hardcoded default.

### Enhancements

-   Widen React peer dependency ranges to `^18 || ^19` to support both React 18 and React 19 environments ([#80024](https://github.com/WordPress/gutenberg/pull/80024)).

## 0.35.0 (2026-07-01)

## 0.34.0 (2026-06-24)

### Enhancement

-   Add `ErrorCode` enum and localized `getErrorMessage()` helper. Existing `UploadError` throw sites now use enum values, and `ErrorCode` / `getErrorMessage` are exported from the package entry point ([#74917](https://github.com/WordPress/gutenberg/pull/74917)).
-   Log upload cancellations and batch completions via a `SCRIPT_DEBUG`-gated `console.debug` diagnostic; top-level cancellations without an `onError` handler are surfaced via `console.error` ([#74917](https://github.com/WordPress/gutenberg/pull/74917)).
-   Emit User Timings API entries for upload, sideload, resize, rotate, and transcode operations under a custom "Upload Media" DevTools track when `SCRIPT_DEBUG` is enabled ([#74917](https://github.com/WordPress/gutenberg/pull/74917)).

### Bug Fix

-   `uploadItem` no longer dispatches `finishOperation` twice when both `onFileChange` and `onSuccess` fire for the same attachment ([#74917](https://github.com/WordPress/gutenberg/pull/74917)).
-   Apply EXIF orientation to AVIF/HEIF sub-sizes when the orientation is stored in an EXIF tag rather than a native `irot` transform, which neither the server nor libvips auto-rotates ([#79384](https://github.com/WordPress/gutenberg/pull/79384)).

## 0.33.1 (2026-06-16)

## 0.33.0 (2026-06-10)

### Enhancement

-   UltraHDR (ISO 21496-1 gain map) JPEGs are now detected and resized via libvips's native `uhdrload`/`uhdrsave` pipeline, so gain maps are preserved automatically through the existing resize step ([#74873](https://github.com/WordPress/gutenberg/pull/74873)).
-   Automatically retry failed uploads with exponential backoff for transient (network/server) errors. Retry behavior is configurable via the `retry` store setting; non-transient failures and child sideloads are not retried. The upload queue can also be paused and resumed, allowing uploads to halt while the browser is offline and continue on reconnect ([#76765](https://github.com/WordPress/gutenberg/pull/76765)).

### Bug Fix

-   Route very large images, especially interlaced/progressive JPEGs, to server-side processing instead of attempting client-side processing that would exceed the 1 GiB wasm-vips memory cap and fail. [#78949](https://github.com/WordPress/gutenberg/pull/78949).

### Code Quality

-   Add missing `@types/react` dependency. [#78882](https://github.com/WordPress/gutenberg/pull/78882).

## 0.32.0 (2026-05-27)

### Bug Fix

-   Fix `-scaled` suffix propagating to every sub-size filename when an image exceeds `big_image_size_threshold`. Threshold scaling now runs as a sideload after the original is uploaded, so sub-sizes inherit the un-suffixed basename — matching WordPress core's `wp_create_image_subsizes()` naming.
-   Propagate the post-finalize attachment from `mediaFinalize` back to the queue so the block markup picks up the `-scaled` URL. Without this, oversized client-side uploads kept the unscaled original's URL in the block, and `wp_calculate_image_srcset()` could not match the `src` to any entry in `$image_meta['sizes']` — so the front-end `<img>` shipped without `srcset`.

## 0.31.0 (2026-05-14)

## 0.30.0 (2026-04-29)

### Enhancement

-   Remove sideload upload serialization: thumbnail uploads now run concurrently, governed by `maxConcurrentUploads` instead of being queued one-at-a-time per attachment ([#75257](https://github.com/WordPress/gutenberg/pull/75257)).

## 0.29.0 (2026-04-15)

## 0.28.0 (2026-04-01)

## 0.27.0 (2026-03-18)

## 0.26.0 (2026-03-04)

## 0.25.0 (2026-02-18)

## 0.24.0 (2026-01-29)

## 0.23.0 (2026-01-16)

## 0.21.0 (2025-11-26)

## 0.20.0 (2025-11-12)

## 0.19.0 (2025-10-29)

## 0.18.0 (2025-10-17)

## 0.17.0 (2025-10-01)

## 0.16.0 (2025-09-17)

## 0.15.0 (2025-09-03)

## 0.14.0 (2025-08-20)

## 0.13.0 (2025-08-07)

## 0.12.0 (2025-07-23)

## 0.11.0 (2025-06-25)

## 0.10.0 (2025-06-04)

## 0.9.0 (2025-05-22)

## 0.8.0 (2025-05-07)

## 0.7.0 (2025-04-11)

## 0.6.0 (2025-03-27)

## 0.5.0 (2025-03-13)

## 0.4.0 (2025-02-28)

## 0.3.0 (2025-02-12)

## 0.2.0 (2025-01-29)

## 0.1.0 (2025-01-15)

Initial release.
