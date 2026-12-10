# Polyfill

The lists that decide which ECMAScript features WordPress polyfills in the [browsers it supports](https://make.wordpress.org/core/handbook/best-practices/browser-support/). WordPress loads the polyfill built from them as the `wp-polyfill` script, and it is based on the [`core-js`](https://github.com/zloirock/core-js) project.

The features to polyfill are computed from [`@wordpress/browserslist-config`](https://github.com/WordPress/gutenberg/tree/HEAD/packages/browserslist-config/README.md), so a feature stops being polyfilled once every supported browser implements it. The two lists in this package adjust that result, and each one explains why a feature is on it:

- `exclusions` — features never polyfilled, even when a supported browser lacks them.
- `inclusions` — features always polyfilled, even when every supported browser implements them.

## Installation

Install the module

```bash
npm install @wordpress/polyfill --save
```

## Usage

The lists hold [`core-js` module names](https://github.com/zloirock/core-js/tree/master/packages/core-js/modules), and are meant for the two consumers that must agree on which features the polyfill covers: the build that bundles the `wp-polyfill` script, and [`@wordpress/babel-preset-default`](https://github.com/WordPress/gutenberg/tree/HEAD/packages/babel-preset-default/README.md), which marks the files needing it.

```js
const exclusions = require( '@wordpress/polyfill/exclusions' );
const inclusions = require( '@wordpress/polyfill/inclusions' );
```

## Contributing to this package

This is an individual package that's part of the Gutenberg project. The project is organized as a monorepo. It's made up of multiple self-contained software packages, each with a specific purpose. The packages in this monorepo are published to [npm](https://www.npmjs.com/) and used by [WordPress](https://make.wordpress.org/core/) as well as other software projects.

To find out more about contributing to this package or Gutenberg as a whole, please read the project's main [contributor guide](https://github.com/WordPress/gutenberg/tree/HEAD/CONTRIBUTING.md).

<br /><br /><p align="center"><img src="https://s.w.org/style/images/codeispoetry.png?1" alt="Code is Poetry." /></p>
