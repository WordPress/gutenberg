<!-- Learn how to maintain this file at https://github.com/WordPress/gutenberg/tree/HEAD/packages#maintaining-changelogs. -->

## Unreleased

### New Features

-   `get_component_details` now includes the guides for migrating to the component from a legacy component, such as the `ToggleControl` migration guide in the `SwitchControl` details ([#88422](https://github.com/WordPress/gutenberg/pull/88422)).

### Bug Fixes

-   The server no longer advertises the `tools.listChanged` capability, because its list of tools never changes ([#88317](https://github.com/WordPress/gutenberg/pull/88317)).

### Internal

-   Update `@modelcontextprotocol/server` from a prerelease to the stable 2.x version, and remove the `@cfworker/json-schema` dependency, which the stable version does not use ([#88308](https://github.com/WordPress/gutenberg/pull/88308)).

## 0.18.0 (2026-12-02)

### Enhancements

-   `get_components` now shows only the first paragraph of each component description. `get_component_details` still shows the full description ([#87778](https://github.com/WordPress/gutenberg/pull/87778)).
-   `get_component_details` now shows the package above the component description, which improves how an agent can understand the component's package when its description includes subheadings ([#87778](https://github.com/WordPress/gutenberg/pull/87778)).

### Bug Fixes

-   Fix the `get_components` tool description, which incorrectly stated that the list includes package names ([#87778](https://github.com/WordPress/gutenberg/pull/87778)).

## 0.17.0 (2026-11-18)

### Enhancements

-   `get_component_details` now includes each example's story description above its code snippet ([#86815](https://github.com/WordPress/gutenberg/pull/86815)).
-   Add `Page` from `@wordpress/admin-ui` to the component catalog, and name `@wordpress/admin-ui` as a component source in the server instructions ([#86615](https://github.com/WordPress/gutenberg/pull/86615)).

## 0.16.0 (2026-11-04)

### New Features

-   Add `get_patterns` and `get_pattern_details` tools, serving the design system pattern guidance (copy to clipboard, destructive actions, error messages, save and submit) from the Storybook docs manifest. The server instructions now describe how patterns, components, and design tokens relate, and which tools to call for each kind of request ([#84864](https://github.com/WordPress/gutenberg/pull/84864)).

## 0.15.0 (2026-10-20)

### Breaking Changes

-   Raise the minimum required Node.js version to `>=22.13.0`, for stable `require(esm)` support ([#84313](https://github.com/WordPress/gutenberg/pull/84313)).

## 0.14.0 (2026-10-07)

## 0.13.0 (2026-09-23)

## 0.12.0 (2026-09-10)

### Internal

-   Enforce NodeNext module resolution in the build project so future declaration imports are checked against the package's published ESM resolution rules. ([#82088](https://github.com/WordPress/gutenberg/pull/82088))

## 0.11.0 (2026-08-26)

### Breaking Changes

-   Fix published ESM declaration imports for Node-style resolution. TypeScript consumers now require TypeScript 5 or newer. ([#82022](https://github.com/WordPress/gutenberg/pull/82022))

### Internal

-   Split tsconfig into a build project and a default dev project so dev files are type checked without publishing their declarations. ([#81514](https://github.com/WordPress/gutenberg/pull/81514))

## 0.10.0 (2026-08-12)

## 0.9.0 (2026-07-29)

## 0.8.0 (2026-07-14)

### Bug Fixes

-   Fix error caused by changes in upstream package APIs prerelease version ([#80061](https://github.com/WordPress/gutenberg/pull/80061)).

## 0.7.0 (2026-07-01)

## 0.6.0 (2026-06-24)

### Bug Fixes

-   Remove implicit dependency on `storybook` in TypeScript types ([#79132](https://github.com/WordPress/gutenberg/pull/79132)).

## 0.5.1 (2026-06-16)

## 0.5.0 (2026-06-10)

## 0.4.0 (2026-05-27)

### Enhancements

-   `get_component_details` now optionally accepts an array of component names so multiple components can be fetched in a single call ([#78185](https://github.com/WordPress/gutenberg/pull/78185)).
-   The server now provides instructions on how AI agents should be expected to use it, improving discoverability and tool call efficiency ([#78186](https://github.com/WordPress/gutenberg/pull/78186)).

## 0.3.0 (2026-05-14)

## 0.2.0 (2026-04-29)

-   Initial release.

## 0.2.0 (2026-04-29)

-   Initial release.
