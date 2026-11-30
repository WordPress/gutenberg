# Dependency Extraction Rolldown Plugin

This [Rolldown](https://rolldown.rs) plugin serves two purposes:

- Externalize dependencies that are available as shared scripts or script modules on WordPress sites.
- Add an asset file next to each bundle that declares the list of WordPress script or script module dependencies, together with a version hash computed from the bundle contents.

This allows bundles produced by Rolldown to leverage WordPress script dependency sharing without an error-prone process of manually maintaining a dependency list. It is the Rolldown counterpart of [`@wordpress/dependency-extraction-webpack-plugin`](https://github.com/WordPress/gutenberg/tree/HEAD/packages/dependency-extraction-webpack-plugin/README.md), and is what [`@wordpress/build`](https://github.com/WordPress/gutenberg/tree/HEAD/packages/wp-build/README.md) uses internally.

## Installation

Install the module

```bash
npm install @wordpress/dependency-extraction-rolldown-plugin --save-dev
```

**Note**: This package requires Node.js version with long-term support status (check [Active LTS or Maintenance LTS releases](https://nodejs.org/en/about/previous-releases)). It also requires Rolldown 1.0.0 or newer.

This is a Rolldown plugin, not a Vite plugin: it relies on Rolldown-only hooks and output options, and does nothing for a dev server. It works in [`rolldown-vite`](https://vite.dev/guide/rolldown), but not in a Rollup-based Vite build.

## Usage

`wordPressExternals` creates a plugin instance for a single bundle. A plugin that bundles its own code and imports WordPress packages needs no configuration at all:

```js
import { build } from 'rolldown';
import wordPressExternals from '@wordpress/dependency-extraction-rolldown-plugin';

await build( {
	input: 'src/index.js',
	plugins: [ wordPressExternals() ],
	output: {
		file: 'build/index.min.js',
		format: 'iife',
	},
} );
```

`@wordpress/*` imports are externalized without any configuration, and so are the vendor libraries that WordPress ships as scripts (`react`, `react-dom`, `moment`, `lodash`, `jquery`). The asset file is named after the bundle. For `src/index.js` importing `@wordpress/blocks`, `@wordpress/element` and `@wordpress/i18n`, that writes `build/index.min.asset.php`:

```php
<?php return array('dependencies' => array('wp-blocks', 'wp-element', 'wp-i18n'), 'version' => '7e0e609a8f0d…');
```

### Options

| Option               | Default           | Description                                                                                                      |
| -------------------- | ----------------- | ---------------------------------------------------------------------------------------------------------------- |
| `assetName`          | the bundle's name | Base name of the asset file, needed only for a bundle written with `output.dir`, which has no file name to take. |
| `format`             | `'iife'`          | `iife` for a classic script, `esm` for a script module. Match it to the output format.                           |
| `extraDependencies`  | `[]`              | Handles to add to the asset file on top of the discovered ones.                                                  |
| `generateAssetFile`  | `true`            | Whether to write the asset file. Set it to `false` for the unminified twin of a bundle.                          |
| `externalNamespaces` | `{}`              | Namespaces to externalize besides `@wordpress/*`, described [below](#externalizing-other-namespaces).            |

### Externalizing other namespaces

`externalNamespaces` externalizes namespaces beyond `@wordpress/*`, each one exposed on a global the way WordPress exposes `@wordpress/*` as `window.wp.*`. It takes a namespace without its `@`, mapped to the `global` it is read from and an optional `handlePrefix` for the handles written to the asset file, defaulting to the namespace itself:

```js
wordPressExternals( {
	externalNamespaces: {
		woo: { global: 'woo', handlePrefix: 'woocommerce' },
		'my-plugin': { global: 'myPlugin', handlePrefix: 'mp' },
	},
} );
```

An import of `@my-plugin/data` then reads `window.myPlugin.data` and adds the `mp-data` handle to the asset file. The `wordpress` namespace is built in and can't be reconfigured.

Your own packages belong here too, when your plugin ships several of them as separate WordPress scripts, so that imports between them are externalized instead of each bundle inlining a copy. Exposing each package on the global is a separate job, which [`@wordpress/build`](https://github.com/WordPress/gutenberg/tree/HEAD/packages/wp-build/README.md) does through its `wpPlugin` configuration.

The plugin decides what to externalize by reading the `wpScript` and `wpScriptModuleExports` fields of each imported package, so those packages have to be installed and resolvable from the importing file. An import that does not resolve is left out of the asset file, and Rolldown reports it as an `UNRESOLVED_IMPORT` warning.

An externalized script is read from its global through a generated module, so an import of `@wordpress/blocks` compiles to `module.exports = window.wp.blocks`, in both formats. Script modules stay external imports for the browser's import map to resolve, which is why `format` decides what a package that is both gets treated as.

### Asset files

Use the asset file to register the script in PHP, so WordPress enqueues the shared scripts the bundle expects and busts the cache when the bundle changes:

```php
$asset = require __DIR__ . '/build/index.min.asset.php';
wp_enqueue_script( 'my-script', plugins_url( 'build/index.min.js', __FILE__ ), $asset['dependencies'], $asset['version'] );
```

An `esm` build also records `module_dependencies`, each entry declaring whether the script module is imported statically or dynamically, which is the shape [`wp_register_script_module()`](https://developer.wordpress.org/reference/functions/wp_register_script_module/) expects.

## Contributing to this package

This is an individual package that's part of the Gutenberg project. The project is organized as a monorepo. It's made up of multiple self-contained software packages, each with a specific purpose. The packages in this monorepo are published to [npm](https://www.npmjs.com/) and used by [WordPress](https://make.wordpress.org/core/) as well as other software projects.

To find out more about contributing to this package or Gutenberg as a whole, please read the project's main [contributor guide](https://github.com/WordPress/gutenberg/tree/HEAD/CONTRIBUTING.md).

<br /><br /><p align="center"><img src="https://s.w.org/style/images/codeispoetry.png?1" alt="Code is Poetry." /></p>
