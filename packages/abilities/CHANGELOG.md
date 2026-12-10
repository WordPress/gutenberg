<!-- Learn how to maintain this file at https://github.com/WordPress/gutenberg/tree/HEAD/packages#maintaining-changelogs. -->

## Unreleased

## 0.28.0-next.0 (2026-12-10)

### Enhancements

-   `executeAbility()` now rejects with the `ability_output_schema_mismatch` error code instead of `ability_invalid_output` when output validation fails, matching the server. Unless the ability is annotated as `readonly`, the message now says the requested action may already have taken effect, so callers should check the outcome before retrying ([#88009](https://github.com/WordPress/gutenberg/pull/88009)).

## 0.27.0 (2026-12-02)

### Bug Fixes

-   Accept a date-time without a time zone offset, such as `2026-10-21T09:30:00`, in the `date-time` schema format, as the server does ([#86845](https://github.com/WordPress/gutenberg/pull/86845)).
-   Validate the `uri` schema format with the URL parser of the platform, so that URLs with non-ASCII characters, such as a permalink under a non-ASCII permalink structure, are accepted ([#86844](https://github.com/WordPress/gutenberg/pull/86844)).

## 0.26.0 (2026-11-18)

## 0.25.0 (2026-11-04)

## 0.24.0 (2026-10-20)

### Breaking Changes

-   Raise the minimum required Node.js version to `>=22.13.0`, for stable `require(esm)` support ([#84313](https://github.com/WordPress/gutenberg/pull/84313)).

## 0.23.0 (2026-10-07)

### Bug Fixes

-   Declare `react`, `react-dom`, and their types as peer dependencies, forwarding the peers of `@wordpress/data`, so strict package managers such as Yarn PnP can resolve them ([#83765](https://github.com/WordPress/gutenberg/pull/83765)).

## 0.22.0 (2026-09-23)

## 0.21.0 (2026-09-10)

### Internal

-   Remove tsconfig project references to packages that are not dependencies ([#82106](https://github.com/WordPress/gutenberg/pull/82106)).

## 0.20.0 (2026-08-26)

### Internal

-   Split tsconfig into a build project and a default dev project so dev files are type checked without publishing their declarations. ([#81517](https://github.com/WordPress/gutenberg/pull/81517))

## 0.19.0 (2026-08-12)

## 0.18.0 (2026-07-29)

## 0.17.0 (2026-07-14)

## 0.16.0 (2026-07-01)

## 0.15.0 (2026-06-24)

## 0.14.1 (2026-06-16)

## 0.14.0 (2026-06-10)

## 0.13.0 (2026-05-27)

## 0.12.0 (2026-05-14)

## 0.11.0 (2026-04-29)

## 0.10.0 (2026-04-15)

## 0.9.0 (2026-04-01)

## 0.8.0 (2026-03-18)

## 0.7.0 (2026-03-04)

## 0.6.0 (2026-02-18)

## 0.5.0 (2026-01-29)

## 0.4.0 (2026-01-16)

## 0.2.0 (2025-11-26)

## 0.1.0 (Unreleased)

### New Features

-   Initial release of the WordPress Abilities API client library.
