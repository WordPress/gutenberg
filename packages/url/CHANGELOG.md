<!-- Learn how to maintain this file at https://github.com/WordPress/gutenberg/tree/HEAD/packages#maintaining-changelogs. -->

## Unreleased

### Bug Fixes

-   `isValidQueryString`: Accept `/` and `?` in a query string, as RFC 3986 allows. The link format no longer treats a URL such as `https://example.com/?next=/account` as invalid ([#89031](https://github.com/WordPress/gutenberg/issues/89031)).

## 5.4.0 (2026-12-16)

### Enhancements

-   `getAuthority`, `getFilename`, `getFragment`, `getPath`, `getProtocol`, `getQueryString`: Type the return value as `string | undefined` instead of `string | void`. `getFilename` also accepts an `undefined` URL ([#87875](https://github.com/WordPress/gutenberg/pull/87875)).

### Bug Fixes

-   `prependHTTP`, `prependHTTPS`: Don't prepend a protocol to a URL whose scheme contains digits, `+` or `-`, such as `chrome-extension://` or `web+demo://` ([#85515](https://github.com/WordPress/gutenberg/pull/85515)).
-   Preserve `?` and `/` inside URL fragments when validating and extracting them, including scroll-to-text fragments ([#84336](https://github.com/WordPress/gutenberg/pull/84336)).
-   `getQueryArgs`: Don't throw when a key is used both as a plain value and with brackets, such as `a=1&a[b]=2`. The later key wins, as in PHP. This also fixes `getQueryArg`, `hasQueryArg`, `addQueryArgs` and `removeQueryArgs` ([#88499](https://github.com/WordPress/gutenberg/pull/88499)).

## 5.3.0 (2026-12-02)

## 5.2.0 (2026-11-18)

### Bug Fixes

-   `getFilename`: Decode the filename so non-ASCII names read as written ([#86422](https://github.com/WordPress/gutenberg/pull/86422)).

## 5.1.0 (2026-11-04)

## 5.0.0 (2026-10-20)

### Breaking Changes

-   Raise the minimum required Node.js version to `>=22.13.0`, for stable `require(esm)` support ([#84313](https://github.com/WordPress/gutenberg/pull/84313)).

### Enhancements

-   `cleanForSlug`: Match what `sanitize_title()` returns in WordPress core when saving a post. Keep emoji, symbols and other non-ASCII characters, remove accents with the table of core's `remove_accents()`, strip the punctuation and invisible characters core strips, convert wide spaces and dashes to hyphens and `×` to `x`, strip HTML tags and comments like `strip_tags()`, keep percent-encoded octets, and keep what fits in 200 percent-encoded characters. Drop the `remove-accents` dependency ([#84896](https://github.com/WordPress/gutenberg/pull/84896)).

### Internal

-   Convert the tests to TypeScript, and split tsconfig into a build project and a default dev project so the tests are type checked without publishing their declarations ([#84916](https://github.com/WordPress/gutenberg/pull/84916)).

## 4.57.0 (2026-10-07)

## 4.56.0 (2026-09-23)

## 4.55.0 (2026-09-10)

## 4.54.0 (2026-08-26)

### Bug Fixes

-   `filterURLForDisplay`: Clamp the truncated file name's head slice at zero, so a small `maxLength` no longer returns a string longer than the untruncated one ([#81529](https://github.com/WordPress/gutenberg/pull/81529)).
-   `getQueryArgs`: Split each query argument on its first `=` only, so values containing `=` — base64 padding, JWTs, nested URLs — are no longer truncated, and ignore malformed pairs with no key instead of promoting the value to one ([#81066](https://github.com/WordPress/gutenberg/pull/81066)).
-   `normalizePath` no longer throws a `URIError` when a query parameter contains a malformed percent sequence, such as `/wp/v2/posts?search=50%off`. It now uses `safeDecodeURIComponent`, matching the fix already applied to `getQueryArgs` in [#45561](https://github.com/WordPress/gutenberg/pull/45561) ([#81086](https://github.com/WordPress/gutenberg/pull/81086)).
-   `normalizePath`: Take the query from the first `?` only, so a query containing a further `?` - a redirect target or a nested URL - is no longer discarded, and paths that differ only past that `?` no longer normalize to the same string ([#](https://github.com/WordPress/gutenberg/pull/)).

## 4.53.0 (2026-08-12)

## 4.52.0 (2026-07-29)

## 4.51.0 (2026-07-14)

## 4.50.0 (2026-07-01)

## 4.49.0 (2026-06-24)

## 4.48.1 (2026-06-16)

## 4.48.0 (2026-06-10)

## 4.47.0 (2026-05-27)

## 4.46.0 (2026-05-14)

## 4.45.0 (2026-04-29)

## 4.44.0 (2026-04-15)

## 4.43.0 (2026-04-01)

## 4.42.0 (2026-03-18)

## 4.41.0 (2026-03-04)

## 4.40.0 (2026-02-18)

## 4.39.0 (2026-01-29)

## 4.38.0 (2026-01-16)

## 4.36.0 (2025-11-26)

## 4.35.0 (2025-11-12)

## 4.34.0 (2025-10-29)

## 4.33.0 (2025-10-17)

## 4.32.0 (2025-10-01)

## 4.31.0 (2025-09-17)

## 4.30.0 (2025-09-03)

## 4.29.0 (2025-08-20)

## 4.28.0 (2025-08-07)

## 4.27.0 (2025-07-23)

## 4.26.0 (2025-06-25)

## 4.25.0 (2025-06-04)

## 4.24.0 (2025-05-22)

## 4.23.0 (2025-05-07)

## 4.22.0 (2025-04-11)

## 4.21.0 (2025-03-27)

## 4.20.0 (2025-03-13)

## 4.19.0 (2025-02-28)

## 4.18.0 (2025-02-12)

## 4.17.0 (2025-01-29)

## 4.16.0 (2025-01-15)

## 4.15.0 (2025-01-02)

## 4.14.0 (2024-12-11)

## 4.13.0 (2024-11-27)

## 4.12.0 (2024-11-16)

## 4.11.0 (2024-10-30)

## 4.10.0 (2024-10-16)

## 4.9.0 (2024-10-03)

## 4.8.0 (2024-09-19)

## 4.7.0 (2024-09-05)

## 4.6.0 (2024-08-21)

## 4.5.0 (2024-08-07)

## 4.4.0 (2024-07-24)

## 4.3.0 (2024-07-10)

## 4.2.0 (2024-06-26)

## 4.1.0 (2024-06-15)

## 4.0.0 (2024-05-31)

### Breaking Changes

-   Increase the minimum required Node.js version to v18.12.0 matching long-term support releases ([#31270](https://github.com/WordPress/gutenberg/pull/61930)). Learn more about [Node.js releases](https://nodejs.org/en/about/previous-releases).

## 3.59.0 (2024-05-16)

## 3.58.0 (2024-05-02)

## 3.57.0 (2024-04-19)

## 3.56.0 (2024-04-03)

## 3.55.0 (2024-03-21)

## 3.54.0 (2024-03-06)

## 3.53.0 (2024-02-21)

## 3.52.0 (2024-02-09)

## 3.51.0 (2024-01-24)

## 3.50.0 (2024-01-10)

## 3.49.0 (2023-12-13)

## 3.48.0 (2023-11-29)

## 3.47.0 (2023-11-16)

## 3.46.0 (2023-11-02)

## 3.45.0 (2023-10-18)

## 3.44.0 (2023-10-05)

## 3.43.0 (2023-09-20)

## 3.42.0 (2023-08-31)

## 3.41.0 (2023-08-16)

## 3.40.0 (2023-08-10)

## 3.39.0 (2023-07-20)

## 3.38.0 (2023-07-05)

## 3.37.0 (2023-06-23)

## 3.36.0 (2023-06-07)

## 3.35.0 (2023-05-24)

## 3.34.0 (2023-05-10)

## 3.33.0 (2023-04-26)

## 3.32.0 (2023-04-12)

## 3.31.0 (2023-03-29)

## 3.30.0 (2023-03-15)

## 3.29.0 (2023-03-01)

## 3.28.0 (2023-02-15)

## 3.27.0 (2023-02-01)

## 3.26.0 (2023-01-11)

## 3.25.0 (2023-01-02)

## 3.24.0 (2022-12-14)

## 3.23.0 (2022-11-16)

## 3.22.0 (2022-11-02)

## 3.21.0 (2022-10-19)

## 3.20.0 (2022-10-05)

## 3.19.0 (2022-09-21)

## 3.18.0 (2022-09-13)

## 3.17.0 (2022-08-24)

## 3.16.0 (2022-08-10)

## 3.15.0 (2022-07-27)

## 3.14.0 (2022-07-13)

## 3.13.0 (2022-06-29)

## 3.12.0 (2022-06-15)

## 3.11.0 (2022-06-01)

## 3.10.0 (2022-05-18)

## 3.9.0 (2022-05-04)

## 3.8.0 (2022-04-21)

## 3.7.0 (2022-04-08)

## 3.6.0 (2022-03-23)

## 3.5.0 (2022-03-11)

## 3.4.0 (2022-01-27)

## 3.3.0 (2021-11-07)

### New Features

-   Added new `normalizePath` function ([#35992](https://github.com/WordPress/gutenberg/pull/35992)).

## 3.2.3 (2021-10-12)

### Bug Fixes

-   Removed unused `react-native-url-polyfill` dependency ([#34687](https://github.com/WordPress/gutenberg/pull/34687)).

## 3.2.0 (2021-07-21)

## 3.1.0 (2021-05-20)

## 3.0.0 (2021-05-14)

### Breaking Changes

-   Drop support for Internet Explorer 11 ([#31110](https://github.com/WordPress/gutenberg/pull/31110)). Learn more at https://make.wordpress.org/core/2021/04/22/ie-11-support-phase-out-plan/.
-   Increase the minimum Node.js version to v12 matching Long Term Support releases ([#31270](https://github.com/WordPress/gutenberg/pull/31270)). Learn more at https://nodejs.org/en/about/releases/.

## 2.22.0 (2021-03-17)

## 2.21.0 (2021-01-05)

### New Features

-   Add optional argument `maxLength` for truncating URL in `filterURLForDisplay`

## 2.16.0 (2020-06-15)

### New Features

-   Added `getPathAndQueryString`.

## 2.14.0 (2020-04-30)

### Bug Fixes

-   `addQueryArgs` arguments are optional ([#21926](https://github.com/WordPress/gutenberg/pull/21926))

## 2.13.0 (2020-04-15)

### New Features

-   Include TypeScript type declarations ([#18942](https://github.com/WordPress/gutenberg/pull/18942))

# 2.12.0 (2020-04-01)

### Bug Fixes

-   `getQueryString` now correctly considers hash fragments when considering whether to return a query string. Previously, `getQueryString( 'https://example.com/#?foo' )` would wrongly return `'foo'` as its result. A hash fragment is always the last segment of a URL, and the querystring must always precede it ([see reference specification](https://url.spec.whatwg.org/#absolute-url-with-fragment-string)).

## 2.11.0 (2020-02-10)

### Bug Fixes

-   `isURL` now correctly returns `true` for many other forms of a valid URL, as it now conforms to the [URL Living Standard](https://url.spec.whatwg.org/) definition of a [valid URL string](https://url.spec.whatwg.org/#valid-url-string).

## 2.3.3 (2019-01-03)

### Bug Fixes

-   `addQueryArgs` will return only the querystring fragment if the passed `url` is undefined. Previously, an uncaught error would be thrown.
-   `addQueryArgs` will not append (or remove) a `?` if there are no query arguments to be added. Previously, `?` would be wrongly appended even if there was no querystring generated.

## 2.3.2 (2018-12-12)

## 2.3.1 (2018-11-20)

### Bug Fixes

-   The `isValidProtocol` function now correctly considers the protocol of the URL as only incorporating characters up to and including the colon (':').
-   `getFragment` is now greedier and matches fragments from the first occurrence of the '#' symbol instead of the last.

## 2.3.0 (2018-11-12)

### New Features

-   Added `getProtocol`.
-   Added `isValidProtocol`.
-   Added `getAuthority`
-   Added `isValidAuthority`.
-   Added `getPath`.
-   Added `isValidPath`.
-   Added `getQueryString`.
-   Added `isValidQueryString`.
-   Added `getFragment`.
-   Added `isValidFragment`.

## 2.2.0 (2018-10-29)

### New Features

-   Added `getQueryArg`.
-   Added `hasQueryArg`.
-   Added `removeQueryArgs`.

## 2.1.0 (2018-10-16)

### New Features

-   Added `safeDecodeURI`.

## 2.0.1 (2018-09-30)

### Bug Fixes

-   Fix typo in the `qs` dependency definition in the `package.json`

## 2.0.0 (2018-09-05)

### Breaking Changes

-   Change how required built-ins are polyfilled with Babel 7 ([#9171](https://github.com/WordPress/gutenberg/pull/9171)). If you're using an environment that has limited or no support for ES2015+ such as lower versions of IE then using [core-js](https://github.com/zloirock/core-js) or [@babel/polyfill](https://babeljs.io/docs/en/next/babel-polyfill) will add support for these methods.
