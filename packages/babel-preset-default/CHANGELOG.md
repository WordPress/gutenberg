<!-- Learn how to maintain this file at https://github.com/WordPress/gutenberg/tree/HEAD/packages#maintaining-changelogs. -->

## Unreleased

### Internal

-   Move the lists of the features to polyfill to the new `@wordpress/polyfill` package. The preset polyfills the same features, and keeps shipping the same `build/polyfill.js` and `build/polyfill.min.js`, now built by the Gutenberg build ([#87665](https://github.com/WordPress/gutenberg/pull/87665)).

## 10.3.0 (2026-12-02)

### Internal

-   Update `vitest` development dependency to 5.1.1 ([#87254](https://github.com/WordPress/gutenberg/pull/87254)).
-   Build the polyfill without `core-js-builder`. The built files now use ES2015 syntax ([#81914](https://github.com/WordPress/gutenberg/pull/81914)).

## 10.2.0 (2026-11-18)

### Internal

-   Update the Vitest development dependency to 5.1.0 ([#86509](https://github.com/WordPress/gutenberg/pull/86509)).

## 10.1.0 (2026-11-04)

### Enhancements

-   Always polyfill `Array.prototype.toSorted`, even when all supported browsers implement it natively ([#86159](https://github.com/WordPress/gutenberg/pull/86159)).

### Internal

-   Update the Vitest development dependency to 5.0.5 ([#86173](https://github.com/WordPress/gutenberg/pull/86173)).

## 10.0.0 (2026-10-20)

### Breaking Changes

-   Raise the minimum required Node.js version to `>=22.13.0`, for stable `require(esm)` support ([#84313](https://github.com/WordPress/gutenberg/pull/84313)).

### Enhancements

-   Add list of included polyfills to header comment when generating the bundle ([#84835](https://github.com/WordPress/gutenberg/pull/84835))

## 9.0.0 (2026-10-07)

### Breaking Changes

-   Upgrade React to v19 ([#83941](https://github.com/WordPress/gutenberg/pull/83941)).

## 8.56.0 (2026-09-23)

## 8.55.0 (2026-09-10)

## 8.54.0 (2026-08-26)

## 8.53.0 (2026-08-12)


## 8.52.0 (2026-07-29)

## 8.51.0 (2026-07-14)

## 8.50.0 (2026-07-01)

## 8.49.0 (2026-06-24)

## 8.48.1 (2026-06-16)

## 8.48.0 (2026-06-10)

## 8.47.0 (2026-05-27)

## 8.46.0 (2026-05-14)

## 8.45.0 (2026-04-29)

## 8.44.0 (2026-04-15)

## 8.43.0 (2026-04-01)

## 8.42.0 (2026-03-18)

## 8.41.0 (2026-03-04)

## 8.40.0 (2026-02-18)

## 8.39.0 (2026-01-29)

## 8.38.0 (2026-01-16)

## 8.36.0 (2025-11-26)

## 8.35.0 (2025-11-12)

## 8.34.0 (2025-10-29)

## 8.33.0 (2025-10-17)

## 8.32.0 (2025-10-01)

## 8.31.0 (2025-09-17)

## 8.30.0 (2025-09-03)

## 8.29.0 (2025-08-20)

## 8.28.0 (2025-08-07)

## 8.27.0 (2025-07-23)

## 8.26.0 (2025-06-25)

## 8.25.0 (2025-06-04)

## 8.24.0 (2025-05-22)

## 8.23.0 (2025-05-07)

## 8.22.0 (2025-04-11)

## 8.21.0 (2025-03-27)

## 8.20.0 (2025-03-13)

## 8.19.0 (2025-02-28)

## 8.18.0 (2025-02-12)

## 8.17.0 (2025-01-29)

## 8.16.0 (2025-01-15)

## 8.15.0 (2025-01-02)

## 8.14.0 (2024-12-11)

## 8.13.0 (2024-11-27)

## 8.12.0 (2024-11-16)

## 8.11.0 (2024-10-30)

## 8.10.0 (2024-10-16)

### Enhancements

-   The bundled `@babel/core` dependency has been updated from requiring `^7.16.0` to requiring `7.25.7` ([#36244](https://github.com/WordPress/gutenberg/pull/36244)).
-   The bundled `@babel/plugin-transform-react-jsx` dependency has been updated from requiring `^7.16.0` to requiring `7.25.7` ([#36244](https://github.com/WordPress/gutenberg/pull/36244)).
-   The bundled `@babel/plugin-transform-runtime` dependency has been updated from requiring `^7.16.0` to requiring `7.25.7` ([#36244](https://github.com/WordPress/gutenberg/pull/36244)).
-   The bundled `@babel/preset-env` dependency has been updated from requiring `^7.16.0` to requiring `7.25.7` ([#36244](https://github.com/WordPress/gutenberg/pull/36244)).
-   The bundled `@babel/preset-typescript` dependency has been updated from requiring `^7.16.0` to requiring `7.25.7` ([#36244](https://github.com/WordPress/gutenberg/pull/36244)).
-   The bundled `@babel/runtime` dependency has been updated from requiring `^7.16.0` to requiring `7.25.7` ([#36244](https://github.com/WordPress/gutenberg/pull/36244)).

## 8.9.0 (2024-10-03)

### Bug Fixes

-   Fix a bug in 8.8.1 due to missing files in the published package ([#65481](https://github.com/WordPress/gutenberg/pull/65481)).

## 8.8.0 (2024-09-19)

### Internal

-   Added `addPolyfillComments` option. When used, it will automatically add magic comments to mark files that need `wp-polyfill` ([#65292](https://github.com/WordPress/gutenberg/pull/65292)).

## 8.7.0 (2024-09-05)

## 8.6.0 (2024-08-21)

## 8.5.0 (2024-08-07)

## 8.4.0 (2024-07-24)

## 8.3.0 (2024-07-10)

## 8.2.0 (2024-06-26)

## 8.1.0 (2024-06-15)

## 8.0.0 (2024-05-31)

### Breaking Changes

**Note** If you're using @wordpress/scripts for building JS scripts to target WordPress 6.5 or earlier, you should not upgrade to this version and continue using @wordpress/babel-preset-default@7.

-   Use React's automatic runtime to transform JSX ([#61692](https://github.com/WordPress/gutenberg/pull/61692)).
-   Increase the minimum required Node.js version to v18.12.0 matching long-term support releases ([#31270](https://github.com/WordPress/gutenberg/pull/61930)). Learn more about [Node.js releases](https://nodejs.org/en/about/previous-releases).

## 7.42.0 (2024-05-16)

## 7.41.0 (2024-05-02)

## 7.40.0 (2024-04-19)

## 7.39.0 (2024-04-03)

## 7.38.0 (2024-03-21)

## 7.37.0 (2024-03-06)

## 7.36.0 (2024-02-21)

## 7.35.0 (2024-02-09)

## 7.34.0 (2024-01-24)

## 7.33.0 (2024-01-10)

## 7.32.0 (2023-12-13)

## 7.31.0 (2023-11-29)

## 7.30.0 (2023-11-16)

## 7.29.0 (2023-11-02)

## 7.28.0 (2023-10-18)

## 7.27.0 (2023-10-05)

### Internal

-   The bundled `browserslist` dependency has been updated from requiring `^4.21.9` to requiring `^4.21.10` ([#54657](https://github.com/WordPress/gutenberg/pull/54657)).

### Enhancements

-   Use `react` as the default scope variable for JSX pragma instead of `@wordpress/element`.

## 7.26.0 (2023-09-20)

## 7.25.0 (2023-08-31)

## 7.24.0 (2023-08-16)

## 7.23.0 (2023-08-10)

## 7.22.0 (2023-07-20)

## 7.21.0 (2023-07-05)

## 7.20.0 (2023-06-23)

## 7.19.0 (2023-06-07)

### Enhancements

-   Enable the `bugfixes` option in `@babel/preset-env` to remove unneeded transpilation ([#50994](https://github.com/WordPress/gutenberg/pull/50994)).

## 7.18.0 (2023-05-24)

## 7.17.0 (2023-05-10)

## 7.16.0 (2023-04-26)

## 7.15.0 (2023-04-12)

## 7.14.0 (2023-03-29)

### Enhancements

-   Exclude IE-only `setImmediate`/`clearImmediate` from list of polyfills.

## 7.13.0 (2023-03-15)

## 7.12.0 (2023-03-01)

## 7.11.0 (2023-02-15)

## 7.10.0 (2023-02-01)

## 7.9.0 (2023-01-11)

## 7.8.0 (2023-01-02)

## 7.7.0 (2022-12-14)

## 7.6.0 (2022-11-16)

## 7.5.0 (2022-11-02)

## 7.4.0 (2022-10-19)

## 7.3.0 (2022-10-05)

## 7.2.0 (2022-09-21)

## 7.0.0 (2022-08-24)

### Breaking Changes

-   Increase the minimum Node.js version to 14 ([#43141](https://github.com/WordPress/gutenberg/pull/43141)).

## 6.4.0 (2021-11-15)

### Enhancements

-   The bundled `@babel/core` dependency has been updated from requiring `^7.13.19` to requiring `^7.16.0` ([#36244](https://github.com/WordPress/gutenberg/pull/36244)).
-   The bundled `@babel/plugin-transform-react-jsx` dependency has been updated from requiring `^7.12.7` to requiring `^7.16.0` ([#36244](https://github.com/WordPress/gutenberg/pull/36244)).
-   The bundled `@babel/plugin-transform-runtime` dependency has been updated from requiring `^7.13.10` to requiring `^7.16.0` ([#36244](https://github.com/WordPress/gutenberg/pull/36244)).
-   The bundled `@babel/preset-env` dependency has been updated from requiring `^7.13.10` to requiring `^7.16.0` ([#36244](https://github.com/WordPress/gutenberg/pull/36244)).
-   The bundled `@babel/preset-typescript` dependency has been updated from requiring `^7.13.10` to requiring `^7.16.0` ([#36244](https://github.com/WordPress/gutenberg/pull/36244)).
-   The bundled `@babel/runtime` dependency has been updated from requiring `^7.13.10` to requiring `^7.16.0` ([#36244](https://github.com/WordPress/gutenberg/pull/36244)).
-   The bundled `browserslist` dependency has been updated from requiring `^4.16.6` to requiring `^4.17.6` ([#36244](https://github.com/WordPress/gutenberg/pull/36244)).
-   The bundled `core-js` dependency has been updated from requiring `^3.12.1` to requiring `^3.19.1` ([#36244](https://github.com/WordPress/gutenberg/pull/36244)).

## 6.2.0 (2021-05-31)

### New Features

-   New `build/polyfill.js` (minified version – `build/polyfill.min.js`) file is available that polyfills ECMAScript features missing in the [browsers supported](https://make.wordpress.org/core/handbook/best-practices/browser-support/) by the WordPress project. It's a drop-in replacement for the deprecated `@babel/polyfill` package ([#31279](https://github.com/WordPress/gutenberg/pull/31279)).

## 6.1.0 (2021-05-20)

### Bug Fixes

-   Configure `@babel/preset-env` preset to respect a local Browserslist configuration.

## 6.0.0 (2021-05-14)

### Breaking Changes

-   Drop support for Internet Explorer 11 ([#31110](https://github.com/WordPress/gutenberg/pull/31110)). Learn more at https://make.wordpress.org/core/2021/04/22/ie-11-support-phase-out-plan/.
-   Increase the minimum Node.js version to v12 matching Long Term Support releases ([#31270](https://github.com/WordPress/gutenberg/pull/31270)). Learn more at https://nodejs.org/en/about/releases/.

## 5.2.0 (2021-04-06)

### Enhancements

-   The bundled `@babel/core` dependency has been updated from requiring `^7.12.9` to requiring `^7.13.10` ([#30018](https://github.com/WordPress/gutenberg/pull/30018)).
-   The bundled `@babel/plugin-transform-runtime` dependency has been updated from requiring `^7.12.1` to requiring `^7.13.10` ([#30018](https://github.com/WordPress/gutenberg/pull/30018)).
-   The bundled `@babel/preset-env` dependency has been updated from requiring `^7.12.7` to requiring `^7.13.10` ([#30018](https://github.com/WordPress/gutenberg/pull/30018)).
-   The bundled `@babel/preset-typescript` dependency has been updated from requiring `^7.12.7` to requiring `^7.13.10` ([#30018](https://github.com/WordPress/gutenberg/pull/30018)).
-   The bundled `@babel/runtime` dependency has been updated from requiring `^7.12.5` to requiring `^7.13.10` ([#30018](https://github.com/WordPress/gutenberg/pull/30018)).

## 5.1.0 (2021-03-17)

### New Features

-   Added `@babel/preset-typescript` so that the preset can by default transpile TypeScript files, too.

## 5.0.0 (2021-01-21)

### Breaking Changes

-   Increase the minimum Node.js version to 12 ([#27934](https://github.com/WordPress/gutenberg/pull/27934)).

## 4.20.0 (2020-12-17)

### New Features

-   The bundled `@babel/core` dependency has been updated from requiring `^7.11.6` to requiring `^7.12.9`. All other Babel plugins were updated to the latest version (see [Highlights](https://babeljs.io/blog/2020/10/15/7.12.0)).

## 4.14.0 (2020-05-27)

### Breaking Changes

-   Revert enabling the `shippedProposals` flag. That flag enables the use of stage-3 proposals, but the goal of this preset is to only support stage-4 features. [#22083](https://github.com/WordPress/gutenberg/pull/22083)

### New Features

-   The bundled `@babel/core` dependency has been updated from requiring `^7.9.0` to requiring `^7.11.6`. All other Babel plugins were updated to the latest version (see Highlights: [7.11](https://babeljs.io/blog/2020/07/30/7.11.0) and [7.10](https://babeljs.io/blog/2020/05/25/7.10.0)).

## 4.12.0 (2020-04-15)

### New Features

-   The bundled `@babel/core` dependency has been updated from requiring `^7.8.3` to requiring `^7.9.0`. All other Babel plugins were updated to the latest version (see [Highlights](https://babeljs.io/blog/2020/03/16/7.9.0)).

## 4.10.0 (2020-02-04)

### New Features

-   The bundled `@babel/core` dependency has been updated from requiring `^7.4.4` to requiring `^7.8.3`. All other Babel plugins were updated to the latest version. `@babel/preset-env` has now ESMAScript 2020 support enabled by default (see [Highlights](https://babeljs.io/blog/2020/01/11/7.8.0#highlights)).

## 4.5.0 (2019-08-29)

### Bug Fixes

-   Added missing `@wordpress/element` dependency which is used internally.

## 4.4.0 (2019-08-05)

### Bug Fixes

-   Configure Babel to target your current version of Node as described in [Jest docs](https://jestjs.io/docs/en/getting-started#using-babel).
-   Added missing [core-js](https://www.npmjs.com/package/core-js) dependency ([#16259](https://github.com/WordPress/gutenberg/pull/16259)).

## 4.2.0 (2019-05-21)

### New Features

-   Handle `<></>` JSX Fragments with `@wordpress/element` `Fragment` ([#15120](https://github.com/WordPress/gutenberg/pull/15120)).
-   The bundled `@babel/core` dependency has been updated from requiring `^7.2.2` to requiring `^7.4.4`. Babel preset is now using `core-js@3` instead of `core-js@2` (see [Migration Guide](https://babeljs.io/blog/2019/03/19/7.4.0#migration-from-core-js-2)).

## 4.0.0 (2019-03-06)

### Breaking Changes

-   Removed `babel-core` dependency acting as Babel 7 bridge ([#13922](https://github.com/WordPress/gutenberg/pull/13922). Ensure all references to `babel-core` are replaced with `@babel/core` .
-   Preset updated to include `@wordpress/babel-plugin-import-jsx-pragma` plugin integration ([#13540](https://github.com/WordPress/gutenberg/pull/13540)). It should no longer be explicitly included in your Babel config.

### Bug Fixes

-   The runtime transform no longer disables [the `regenerator` option](https://babeljs.io/docs/en/babel-plugin-transform-runtime#regenerator). This should resolve issues where a file generated using the preset would assume the presence of a `regeneratorRuntime` object in the global scope. While this is not considered a breaking change, you may be mindful to consider that with transformed output now explicitly importing the runtime regenerator, bundle sizes may increase if you do not otherwise mitigate the additional import by either (a) overriding the option in your own Babel configuration extensions or (b) redefining the resolved value of `@babel/runtime/regenerator` using a feature like [Webpack's `externals` option](https://webpack.js.org/configuration/externals/).

## 3.0.0 (2018-09-30)

### Breaking Changes

-   The configured `@babel/preset-env` preset will no longer pass `useBuiltIns: 'usage'` as an option. It is therefore expected that a polyfill serve in its place, if necessary.

## 2.1.0 (2018-09-05)

### New Features

-   Plugin updated to work with the stable version of Babel 7 ([#9171](https://github.com/WordPress/gutenberg/pull/9171)).

## 2.0.0 (2018-07-12)

### Breaking Changes

-   Updated code to work with Babel 7 ([#7832](https://github.com/WordPress/gutenberg/pull/7832))

### Internal

-   Moved `@WordPress/packages` repository to `@WordPress/gutenberg` ([#7805](https://github.com/WordPress/gutenberg/pull/7805))

## 1.3.0 (2018-05-22)

### New Features

-   Added support for async generator functions ([#126](https://github.com/WordPress/packages/pull/126))

## 1.2.1 (2018-05-18)

### Internal

-   Fix: Standardized `package.json` format ([#119](https://github.com/WordPress/packages/pull/119))
