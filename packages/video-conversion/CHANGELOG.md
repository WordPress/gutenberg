<!-- Learn how to maintain this file at https://github.com/WordPress/gutenberg/tree/HEAD/packages#maintaining-changelogs. -->

## Unreleased

### New Features

-   Added `transcodeVideo`, which converts a video to MP4/H.264 or WebM/VP9, copying streams that already use the target codec and re-encoding the rest, and `getVideoCodec`, which reads the codec of a video. ([#79375](https://github.com/WordPress/gutenberg/pull/79375))
-   `transcodeVideo` takes an `onProgress` callback, and rejects with the `VIDEO_SIZE_LIMIT_ERROR_PREFIX` message prefix when a video is too long to re-encode. ([#89066](https://github.com/WordPress/gutenberg/pull/89066))

## 0.13.0 (2026-12-16)

## 0.12.0 (2026-12-02)

## 0.11.0 (2026-11-18)

## 0.10.0 (2026-11-04)

## 0.9.0 (2026-10-20)

### Breaking Changes

-   Raise the minimum required Node.js version to `>=22.13.0`, for stable `require(esm)` support ([#84313](https://github.com/WordPress/gutenberg/pull/84313)).

## 0.8.0 (2026-10-07)

## 0.7.0 (2026-09-23)

## 0.6.0 (2026-09-10)

### Internal

-   Enforce NodeNext module resolution in the build project so future declaration imports are checked against the package's published ESM resolution rules. ([#82088](https://github.com/WordPress/gutenberg/pull/82088))

## 0.5.0 (2026-08-26)

### Breaking Changes

-   Fix published ESM declaration imports for Node-style resolution. TypeScript consumers now require TypeScript 5 or newer. ([#82022](https://github.com/WordPress/gutenberg/pull/82022))

### Internal

-   Split tsconfig into a build project and a default dev project so dev files are type checked without publishing their declarations. ([#81514](https://github.com/WordPress/gutenberg/pull/81514))

## 0.4.0 (2026-08-12)

## 0.3.0 (2026-07-29)

### New Features

-   `convertGifToVideo` now enforces a budget on total decoded pixels (width × height × frame count, default 300 megapixels, exported as `DEFAULT_MAX_TOTAL_PIXELS`). Over-budget GIFs are rejected up front with the new `SIZE_LIMIT_ERROR_PREFIX` message prefix so callers can skip the conversion gracefully instead of churning the CPU for minutes ([#80376](https://github.com/WordPress/gutenberg/issues/80376)).

### Enhancements

-   Use a 10-second key frame interval when converting GIFs to video, roughly halving the output file size for long animations at no quality or encode-time cost ([#80266](https://github.com/WordPress/gutenberg/issues/80266)).

## 0.2.0 (2026-07-14)

### New Features

-   Initial release. Provides a WebCodecs-based wrapper for animated GIF to video (MP4/WebM) conversion. Uses the [mediabunny](https://github.com/Vanilagy/mediabunny) library internally for encoder orchestration.
