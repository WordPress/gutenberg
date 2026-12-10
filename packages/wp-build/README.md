# @wordpress/build

Build tool for WordPress plugins.

## Description

`@wordpress/build` is an opinionated build system designed for WordPress plugins. It provides:

- **Transpilation**: Converts TypeScript/JSX source code to both CommonJS (`build/`) and ESM (`build-module/`) formats using Rolldown
- **Style Compilation**: Processes SCSS files and CSS modules, generating LTR and RTL versions
- **Bundling**: Creates browser-ready bundles for WordPress scripts and modules
- **Translator Comments**: Keeps `translators:` comments next to the `__()`, `_x()`, `_n()` and `_nx()` calls they describe in the transpiled and unminified output, so `wp i18n make-pot` can extract them from the built files
- **PHP Generation**: Automatically generates PHP registration files for scripts, modules, and styles
- **Watch Mode**: Incremental rebuilds during development

## Installation

```bash
npm install @wordpress/build --save-dev
```

## Usage

### Production Build

```bash
wp-build
```

or via npm script:

```json
{
	"scripts": {
		"build": "wp-build"
	}
}
```

### Development Mode (Watch)

```bash
wp-build --watch
```

or via npm script:

```json
{
	"scripts": {
		"dev": "wp-build --watch"
	}
}
```

### Skipping Debug Assets

```bash
wp-build --no-script-debug
```

Builds only the minified `.min.js` and `.min.css` files, leaving out the non-minified copies used when `SCRIPT_DEBUG` is enabled. The generated registration code then loads the minified files even with `SCRIPT_DEBUG` on. Code that registers files from the build directory by hand should check the `has_debug_assets` key of the array that `build/constants.php` returns, the same way. The flag is ignored in watch mode.

`wp-build` does not empty the build directory, so remove it first to drop non-minified files left by an earlier build.

Without the non-minified files, `wp i18n make-pot` (which WordPress.org also runs to import plugin strings) skips `*.min.js` and reads JavaScript strings only from the `*.min.js.map` source maps. Ship those maps with the plugin, and do not exclude `*.map` in `.distignore`, or the plugin's JavaScript strings cannot be translated. This works because the maps embed the JavaScript that `wp-build` compiles each package to; `make-pot` cannot parse TypeScript, so it finds no strings in a source map that embeds TypeScript sources. Routes and widgets are built without source maps, so their strings are not extracted from a `--no-script-debug` build.

Gutenberg's own build does not support the flag yet. Its `lib/client-assets.php` registers some stylesheets by hand without checking `has_debug_assets`, so a Gutenberg build made with `--no-script-debug` requests missing non-minified files when `SCRIPT_DEBUG` is enabled.

### Build Concurrency

By default, `wp-build` limits concurrent Rolldown build jobs to half of the available CPU parallelism, rounded up. This prevents large projects from starting every package, route, and widget bundle at once.

### Testing Generated Styles

Generated CSS output skips automatic style injection in Node-based environments
when `NODE_ENV` is `test` and `process` is defined. Browsers have no `process`,
so they always receive styles. Node-based DOM implementations such as jsdom do
not reliably support modern CSS features, so tests that need actual styles in
the DOM should run in a browser environment.

## Browser support

JavaScript and CSS builds use [Browserslist](https://github.com/browserslist/browserslist)
when specifying build targets. You can either [provide your own](https://github.com/browserslist/browserslist#config-file),
or the default [`@wordpress/browserslist-config`](https://www.npmjs.com/package/@wordpress/browserslist-config)
will be used to follow [WordPress browser support](https://make.wordpress.org/core/handbook/best-practices/browser-support/).

## Package Configuration

Configure your `package.json` with the following optional fields:

### `wpScript`

Controls whether the package is exposed as a bundled WordPress script/module and accessible via the configured global variable.

- **`true`**: The package will be bundled and exposed as a WordPress script. It will be available in WordPress as part of the configured global (e.g., `wp.blockEditor`, `wp.data`, or a custom global name if configured differently).

- **Omitted or `false` (default)**: The package will not be exposed as a WordPress script. Use this for packages designed solely as dependencies for other packages. The package can still be used as a dependency via npm imports by other packages.

```json
{
	"wpScript": true
}
```

For more details on when to omit or set this to `false`, see the [package guidelines](../README.md#when-to-omit-or-set-wpscript-to-false).

### `wpScriptModuleExports`

Define script module entry points:

```json
{
	"wpScriptModuleExports": {
		"./interactivity": "./build-module/interactivity/index.js"
	}
}
```

### `wpScriptDefaultExport`

Handle default export wrapping:

```json
{
	"wpScriptDefaultExport": true
}
```

### `wpScriptExtraDependencies`

Additional script dependencies:

```json
{
	"wpScriptExtraDependencies": [ "wp-polyfill" ]
}
```

### `wpStyleEntryPoints`

Custom SCSS entry point patterns:

```json
{
	"wpStyleEntryPoints": {
		"style": "src/style.scss"
	}
}
```

### `wpCopyFiles`

Files to copy to `build/scripts/{package}/`, with optional PHP transformations:

```json
{
	"wpCopyFiles": {
		"files": [ "src/**/*.php", "src/*/block.json" ],
		"transforms": {
			"php": {
				"functionPrefix": "gutenberg_",
				"classSuffix": "_Gutenberg",
				"prefixFunctions": [ "wp_apply_colors_support" ],
				"suffixClasses": [ "WP_Navigation_Block_Renderer" ],
				"addActionPriority": 20,
				"flattenIndexFiles": true
			}
		}
	}
}
```

`files` are glob patterns relative to the package, and each file keeps its path relative to `src/`. The PHP transforms apply only to `.php` files, and are skipped when `IS_WORDPRESS_CORE` is set:

- `functionPrefix`: Prefix for the functions a file defines, replacing a `wp_` prefix, and for their uses.
- `prefixFunctions`: Other functions to prefix with `functionPrefix`.
- `classSuffix` and `suffixClasses`: Suffix to add to the given classes.
- `addActionPriority`: Priority to add to the `init` action registering a block.
- `filenameSuffix`: Suffix for the copied file's name, e.g. `-gutenberg` for `class-wp-style-engine-gutenberg.php`.
- `flattenIndexFiles`: Copy `{name}/index.php` to `{name}.php`.

In watch mode, a change to one of these PHP files copies only that file to the build, without rebuilding the package. Adding or removing a file rebuilds the package, but the build's copy of a removed file is not deleted.

### `wpWorkers`

Worker bundle definitions for packages that need self-contained Web Worker files.
Workers are bundled with all dependencies included and can be loaded via Blob URLs.

**String shorthand** — entry path only:

```json
{
	"wpWorkers": {
		"./worker": "./src/worker.ts"
	}
}
```

**Object format** — entry path with module resolve redirects:

```json
{
	"wpWorkers": {
		"./worker": {
			"entry": "./src/worker.ts",
			"resolve": {
				"vips-es6.js": "vips.js"
			}
		}
	}
}
```

The `resolve` map redirects module loads during bundling. Keys are filename
patterns to match; values are replacement filenames in the same directory.
This is useful when a dependency's ES module entry point uses `import.meta.url`,
which fails in Blob URL Worker contexts. By redirecting to an alternative
entry point (e.g., a CommonJS version), the issue is avoided.

## Root Configuration

Configure your root `package.json` with a `wpPlugin` object to control global namespace and externalization behavior:

### `wpPlugin.name`

Name used to prefix generated PHP functions. Must follow function name rules in PHP, i.e. valid name starts with a letter or underscore, followed by any number of letters, numbers, or underscores.

```json
{
	"wpPlugin": {
		"name": "myPlugin"
	}
}
```

### `wpPlugin.scriptGlobal`

The global variable name for your packages (e.g., `"wp"`, `"myPlugin"`). Set to `false` to disable global exposure:

```json
{
	"wpPlugin": {
		"scriptGlobal": "myPlugin"
	}
}
```

### `wpPlugin.packageNamespace`

The package scope to match for global exposure (without `@` prefix). Only packages matching `@{packageNamespace}/*` will expose globals:

```json
{
	"wpPlugin": {
		"scriptGlobal": "myPlugin",
		"packageNamespace": "my-plugin"
	}
}
```

### `wpPlugin.handlePrefix`

The prefix used for WordPress script handles in `.asset.php` files (e.g., `wp-data`, `my-plugin-editor`). Defaults to `packageNamespace`:

```json
{
	"wpPlugin": {
		"scriptGlobal": "myPlugin",
		"packageNamespace": "my-plugin",
		"handlePrefix": "mp"
	}
}
```

With this configuration:

- `@my-plugin/editor` → `window.myPlugin.editor` with handle `mp-editor`
- `@my-plugin/data` → `window.myPlugin.data` with handle `mp-data`

### `wpPlugin.externalNamespaces`

Additional package namespaces to externalize (consume as externals, not expose). Each namespace must be an object with `global` and optional `handlePrefix`:

```json
{
	"wpPlugin": {
		"externalNamespaces": {
			"woo": {
				"global": "woo",
				"handlePrefix": "woocommerce"
			},
			"acme": {
				"global": "acme",
				"handlePrefix": "acme-plugin"
			}
		}
	}
}
```

This allows your packages to consume third-party dependencies as externals:

- `import { Cart } from '@woo/cart'` → `window.woo.cart` with handle `woocommerce-cart`
- `import { Button } from '@acme/ui'` → `window.acme.ui` with handle `acme-plugin-ui`
- Dependencies are tracked in `.asset.php` files

If `handlePrefix` is omitted, it defaults to the namespace key (e.g., `"woo"` → `woo-cart`).

### `wpPlugin.externals`

Individual packages to read from a classic script's global instead of bundling, when the package does not follow a namespace's naming or other code on the page already loads it as a script. Each entry needs the script's `handle` and `global`:

```json
{
	"wpPlugin": {
		"externals": {
			"@acme/connection": {
				"handle": "acme-connection",
				"global": "AcmeConnection"
			}
		}
	}
}
```

- `import { useConnection } from '@acme/connection'` → `window.AcmeConnection` with handle `acme-connection`, in both scripts and script modules
- Only the exact package name matches: an import of a subpath, such as `@acme/connection/hooks`, is still bundled
- Your plugin must register the script under that handle
- Routes load the script; for other script modules, enqueue it on the page yourself, as with any classic script a module imports

### `wpPlugin.pages` (Experimental)

Define admin pages that support routes. Each page gets generated PHP functions for route registration and can be extended by other plugins.

Pages can be defined as simple strings or as objects with initialization modules:

```json
{
	"wpPlugin": {
		"pages": [
			"my-admin-page",
			{
				"id": "my-other-page",
				"init": [ "@my-plugin/my-page-init" ]
			}
		]
	}
}
```

**Page Configuration:**

- **String format**: `"my-admin-page"` - Simple page with no init modules
- **Object format**: `{ "id": "page-slug", "init": ["@scope/package"], "capability": "edit_theme_options", "experimental": true }` - Page with optional init modules
    - **`id`** (required): The page slug used in WordPress admin URLs
    - **`init`** (optional): Array of script module IDs to execute during page initialization
    - **`capability`** (optional, default `manage_options`): Capability a user needs to view the page. Full-page mode enforces this itself, since it renders outside the menu page callback flow; match it to the capability used when registering the page's menu entry.
    - **`experimental`** (optional, default `false`): When `true`, the page is excluded from WordPress Core builds (`IS_WORDPRESS_CORE=true`), along with any route that belongs only to experimental pages.

**Generated Files:**

This generates two page modes:

- `build/pages/my-admin-page/page.php` - Full-page mode (takes over entire admin screen with custom sidebar)
- `build/pages/my-admin-page/page-wp-admin.php` - WP-Admin mode (integrates within standard wp-admin interface)
- `build/pages.php` - Loader for all pages

Each mode provides route/menu registration functions and a render callback. Routes are automatically registered for both modes.

**Boot module:**

Pages boot through the `@wordpress/boot` script module, which ships with WordPress Core 7.0+ and the Gutenberg plugin. Plugins do not need their own `packages/boot`.

The generated page files use a plugin-local `build/modules/boot/index.min.asset.php` if it exists, and Core's copy in `wp-includes/js/dist/script-modules/boot/` otherwise. If neither is available, the page enqueues nothing and shows only the "This screen requires JavaScript" notice.

**Registering a menu item for WP-Admin mode:**

WP-Admin mode integrates within the standard WordPress admin interface (keeping the sidebar and header). Menu items should be registered with a simple slug and callback:

```php
add_submenu_page(
	'themes.php',                                      // Parent menu
	__( 'My Page', 'my-plugin' ),                     // Page title
	__( 'My Page', 'my-plugin' ),                     // Menu title
	'edit_theme_options',                              // Capability
	'my-admin-page-wp-admin',                          // Menu slug (simple)
	'my_plugin_my_admin_page_wp_admin_render_page'     // Callback from generated PHP (prefixed)
);
```

Note: The callback function name is prefixed with your plugin name (from `wpPlugin.name` in root `package.json`). For example, if your plugin name is `my-plugin`, the function will be `my_plugin_my_admin_page_wp_admin_render_page`.

The page slug is `my-admin-page-wp-admin` (your page ID + `-wp-admin`). WordPress routes all requests to this callback, and the JavaScript router handles internal navigation.

**Deep linking with the `p` query parameter:**

Users and extensions can link directly to specific routes using the `p` query parameter:

```php
// Link to a specific route
$url = admin_url( 'admin.php?page=my-admin-page-wp-admin&p=' . urlencode( '/settings' ) );
```

When the page loads, the JavaScript boot system reads the `p` parameter and navigates to that route automatically.

**Registering a menu item for full-page mode:**

Full-page mode takes over the entire admin screen with a custom sidebar:

```php
add_menu_page( 'Title', 'Menu', 'capability', 'my-admin-page', 'my_plugin_my_admin_page_render_page', 'icon', 20 );
```

**Preloading REST API data:**

Routes can declare their own preloaded REST paths via a `preload.php` file in the route directory (see [Route preloading (`preload.php`)](#route-preloading-preloadphp)). For page-wide preloads or third-party extensions adding paths to routes they do not own, both page modes also expose a filter:

- `{prefix}_{page_slug}_preload_paths` (full-page mode)
- `{prefix}_{page_slug}_wp_admin_preload_paths` (WP-Admin mode)

The filter receives `( $preload_paths, $matched_route, $route_params )`, where `$matched_route` is the registered route array matched against `$_GET['p']` (or `null` when unmatched) and `$route_params` is an associative array of raw URL-decoded path parameters (with trailing splat `$` exposed under `'*'`). Because `$route_params` values come directly from the request URL, validate or encode them (for example with `rawurlencode()`, `sanitize_key()`, or `absint()`) before interpolating them into REST paths.

```php
add_filter(
	'my_plugin_my_admin_page_wp_admin_preload_paths',
	function ( $preload_paths, $matched_route, $route_params ) {
		if ( $matched_route && '/items/$id' === $matched_route['path'] ) {
			$preload_paths[] = '/my-plugin/v1/items/' . rawurlencode( $route_params['id'] );
		}
		return $preload_paths;
	},
	10,
	3
);
```

**Init Modules:**
Init modules are JavaScript packages that execute during page initialization, after menu items and routes are registered and before the app renders. They're ideal for:

- Adding icons to menu items (icons can't be passed from PHP)
- Registering command palette entries

**Creating an Init Module:**

In `packages/my-page-init/package.json`:

```json
{
	"name": "@my-plugin/my-page-init",
	"wpScriptModuleExports": "./build-module/index.js",
	"dependencies": {
		"@wordpress/boot": "file:../boot",
		"@wordpress/data": "file:../data",
		"@wordpress/icons": "file:../icons"
	}
}
```

In `packages/my-page-init/src/index.ts`:

```typescript
import { home, styles } from '@wordpress/icons';
import { dispatch } from '@wordpress/data';
import { store as bootStore } from '@wordpress/boot';

/**
 * Initialize page - this function is mandatory.
 * All init modules must export an 'init' function.
 */
export async function init() {
	// Add icons to menu items
	dispatch( bootStore ).updateMenuItem( 'home', { icon: home } );
	dispatch( bootStore ).updateMenuItem( 'styles', { icon: styles } );
}
```

The `init()` function is **mandatory** - all init modules must export this named function. Init modules are loaded as static dependencies and executed sequentially after the boot system registers menu items and routes, before the app renders.

### Example: WordPress Core (Gutenberg)

```json
{
	"wpPlugin": {
		"scriptGlobal": "wp",
		"packageNamespace": "wordpress"
	}
}
```

This configuration:

- Packages like `@wordpress/data` expose `window.wp.data`
- Packages like `@wordpress/block-editor` expose `window.wp.blockEditor`
- All packages can consume `@wordpress/*` as externals

### Example: Third-Party Plugin

```json
{
	"wpPlugin": {
		"name": "acme",
		"scriptGlobal": "acme",
		"packageNamespace": "acme"
	}
}
```

This configuration:

- Packages like `@acme/editor` expose `window.acme.editor`
- Packages like `@acme/data` expose `window.acme.data`
- All packages can still consume `@wordpress/*` → `window.wp.*`
- All packages can still consume vendors (react, lodash) → `window.React`, `window.lodash`

### Behavior

- **Packages with `wpScript: true` matching the namespace**: Bundled with global exposure
- **Packages with `wpScript: true` not matching the namespace**: Bundled without global exposure
- **Dependencies**: `@wordpress/*` packages are always externalized to `wp.*` globals
- **Vendors**: React, lodash, jQuery, moment are always externalized to their standard globals
- **Asset files**: `.asset.php` files are always generated for WordPress dependency management

## SVG imports

SVG files can be imported from JavaScript. The file is inlined into the JavaScript and the import resolves to a `data:` URI:

```js
import logo from './logo.svg';

const Example = () => <img src={ logo } alt="" />;
```

Because the SVG travels with the JavaScript, it works in bundles and in transpiled packages (`build/`, `build-module/`) without a public path or an extra file to ship. Other image formats are not supported yet.

## Output Structure

The built tool generates several files in the `build/` directory, but the primary output is the PHP registration file.

Make sure to include the generated PHP file in your plugin file.

```php
require_once plugin_dir_path( __FILE__ ) . 'build/build.php';
```

## Routes (Experimental)

Routes provide a file-based routing system for WordPress admin pages. Each route must be associated with a page defined in `wpPlugin.pages` (see above). Create a `routes/` directory at your repository root with subdirectories for each route.

### Route Structure

```
routes/
  home/
    package.json    # Route configuration
    stage.tsx       # Main content component
    inspector.tsx   # Optional sidebar component
    canvas.tsx      # Optional custom canvas component
    route.tsx       # Optional lifecycle hooks (beforeLoad, loader, canvas, title)
    preload.php     # Optional server-side REST preload paths
```

### Route Configuration

In `routes/{route-name}/package.json`:

```json
{
	"route": {
		"path": "/",
		"page": "my-admin-page"
	}
}
```

For routes that should appear on multiple pages:

```json
{
	"route": {
		"path": "/settings",
		"page": [ "my-admin-page", "other-page" ]
	}
}
```

The `page` field can be either:

- **String**: Route belongs to a single page
- **Array**: Route appears on multiple pages (the build system will register the route for each page)

Each page ID must match one of the pages defined in `wpPlugin.pages` in your root `package.json`. This tells the build system which page(s) this route belongs to. It can also map to existing pages registered by other plugins.

Multi-page routes are useful for shared functionality across different admin pages, such as settings routes accessible from both a main page and a dedicated settings page.

Routes inherit their experimental status from their pages: a route is excluded from WordPress Core builds only when every page it belongs to is marked `"experimental": true` in `wpPlugin.pages`.

### Components

**stage.tsx** - Main content (required):

```tsx
export const stage = () => <div>Content</div>;
```

**inspector.tsx** - Sidebar content (optional):

```tsx
export const inspector = () => <div>Inspector</div>;
```

**canvas.tsx** - Custom canvas component (optional):

```tsx
export const canvas = () => <div>Custom Canvas</div>;
```

The canvas is a full-screen area typically used for editor previews. To use a custom canvas, export it from `canvas.tsx` and return `null` from `route.canvas()`.

### Lifecycle hooks (`route.tsx`)

Export a `route` object with optional hooks. Each hook receives `{ params, search }` — path parameters and query string values from the URL.

- **`beforeLoad`** — Runs before navigation completes. Use for auth checks, validation, or redirects. Throw `redirect()` or `notFound()` from `@wordpress/route` to abort navigation.
- **`loader`** — Runs while the route is loading. Use to preload data (for example, `resolveSelect` from `@wordpress/data`) so `stage` components can read from the store without a loading state. May return an object whose properties are merged into the route's loader data. For data that must be available before the JavaScript application loads, use [`rest_preload_api_request()`](https://developer.wordpress.org/reference/functions/rest_preload_api_request/) in your page's PHP render callback instead.
- **`canvas`** — Runs in parallel with `loader`. Controls which canvas is rendered depending on return values:
    - `CanvasData` (`{ postType, postId, isPreview?, editLink? }`) → default WordPress editor canvas
    - `null` → custom `canvas.tsx` component (if provided)
    - `undefined` or omitted → no canvas
- **`title`** — Runs in parallel with `loader`. Returns the page's title as a string, or a promise of a string. After each navigation within the application, the title is announced to screen readers and used to update the document title. Every route should define it: without it, screen reader users do not hear that the page changed, and the browser tab keeps the title of the previous page.

```tsx
export const route = {
	beforeLoad: ( { params, search } ) => {
		// Pre-navigation validation, auth checks
	},
	loader: ( { params, search } ) => {
		// Data preloading
	},
	canvas: ( { params, search } ) => {
		// Return CanvasData to use default canvas (editor)
		return {
			postType: params.type,
			postId: params.id,
			isPreview: true,
			editLink: `/types/${ params.type }/edit/${ params.id }`,
		};

		// Return null to use custom canvas.tsx component
		// return null;

		// Return undefined to show no canvas
		// return undefined;
	},
	title: ( { params, search } ) => {
		// Return the page title
		return __( 'Settings', 'my-plugin' );
	},
};
```

### Route preloading (`preload.php`)

To preload REST API responses on the server for a specific route, add a `preload.php` file to the route directory. It is copied to `build/routes/{route-name}/preload.php` and evaluated when the incoming `$_GET['p']` path matches the route.

Return an array of REST paths (each a string for `GET` or a `[ path, method ]` tuple) for static routes:

```php
<?php
if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

return array(
	'/wp/v2/entity-fields?kind=postType&name=attachment',
	array( '/wp/v2/settings', 'OPTIONS' ),
);
```

For routes with dynamic parameters, return a callable receiving `$params` (the raw URL-decoded path parameters, with trailing splat `$` under `'*'`). Validate or encode parameter values before interpolating them into REST paths:

```php
<?php
if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

return static function ( $params ) {
	$post_type = isset( $params['type'] ) ? sanitize_key( $params['type'] ) : '';
	if ( '' === $post_type || ! post_type_exists( $post_type ) ) {
		return array();
	}

	return array(
		add_query_arg(
			array(
				'kind' => 'postType',
				'name' => $post_type,
			),
			'/wp/v2/entity-fields'
		),
	);
};
```

### Routes build output

The build system generates:

- `build/routes/{route-name}/content.js` - Bundled stage/inspector/canvas components
- `build/routes/{route-name}/route.js` - Bundled lifecycle hooks (if present)
- `build/routes/registry.php` - Route registry data
- `build/routes.php` - Route registration logic

The boot package in Gutenberg will automatically use these routes and make them available.

## Widgets (Experimental)

> [!NOTE]
> Widgets are still experimental. “Experimental” means this is an early implementation subject to drastic and breaking changes.

Widgets provide a file-based discovery system for building self-contained UI components that are registered as WordPress script modules. Each widget lives in its own directory under `widgets/` at the repository root.

### Widget Structure

```text
widgets/
  hello-world/
    widget.json       # Static discovery metadata (required)
    widget.ts         # Runtime values entry point (optional)
    render.tsx        # UI component entry point (optional)
    style.module.css  # Optional styles, imported from render.tsx and injected at runtime
    package.json      # Optional npm dependencies manifest
```

### Why two entries?

Widgets use a dual-entry pattern, similar in spirit to how blocks split metadata between `block.json` and `edit.js`:

| Concern                                                            | Lives in          | Reason                                                                                                                           |
| ------------------------------------------------------------------ | ----------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| Identity (`name`)                                                  | `widget.json`     | server needs it to register; the record carries it to the client                                                                 |
| Translatable metadata (`title`, `description`, `help`, `keywords`) | `widget.json`     | translated server-side via `textdomain`, so the host receives localized strings without a JS runtime                             |
| Framing (`category`, `presentation`)                               | `widget.json`     | plain JSON the host reads without a JS runtime                                                                                   |
| Icon and actions (`icon`, `actions`)                               | `widget.json`     | plain JSON; the icon is a registered name resolved client-side, action labels are translated server-side via `textdomain`        |
| Attribute schema (types, options, labels, `relevance`)             | `widget.json`     | plain JSON; labels translated server-side via `textdomain`; a `widget.ts` entry with the same `id` adds what JSON cannot express |
| `example` attributes                                               | `widget.json`     | plain JSON; a `widget.ts` `example` wins when its values need code                                                               |
| Attribute props that need code                                     | `widget.ts`       | runtime values                                                                                                                   |

Rule of thumb: anything the host needs before loading a widget's module — identity, translatable copy, framing, attribute schema, example attributes — goes in `widget.json`, which the build forwards to `build/widgets/registry.php` and exposes through the REST API. Anything that needs code (an attribute's `Edit` component or custom validator, an `example` with runtime values) goes in `widget.ts`.

### `widget.json` — static discovery metadata

```json
{
	"name": "my-plugin/hello-world",
	"title": "Hello World",
	"description": "A simple example widget.",
	"help": {
		"content": "A short note for compact surfaces such as tooltips."
	},
	"example": {
		"attributes": { "greeting": "World", "showDate": true }
	},
	"category": "demo",
	"textdomain": "my-plugin"
}
```

**Fields:**

- **`name`** (required): Namespaced identifier (e.g., `"my-plugin/hello-world"`)
- **`title`** (optional): Human-readable title. Translated server-side using `textdomain`.
- **`description`** (optional): Short description. Translated server-side using `textdomain`.
- **`help`** (optional): Contextual help note for compact surfaces. An object with `content` (may carry `<em>`/`<strong>`) and optional `links` (`label`, `href`). Translated server-side using `textdomain`.
- **`icon`** (optional): Registered icon name (`collection/icon-name`), resolved client-side through the site's icon registry. A name that does not match the shape is dropped at registration.
- **`actions`** (optional): Declarative actions, each with `id`, `label` and `href`, plus optional `icon`, `relevance` (`high`, `medium`, `low`), `download` and `openInNewTab`. Labels are translated server-side using `textdomain`. A relative `href` naming a file in the widget directory resolves to its URL at registration; `data:` and `javascript:` hrefs are rejected.
- **`keywords`** (optional): Search aliases. Translated server-side using `textdomain`.
- **`attributes`** (optional): Attribute schema, one entry per attribute with the JSON-expressible subset of a DataViews `Field` (`id`, `type`, `label`, `elements`, `isValid` without `custom`, ...) plus an optional `relevance` (`high`, `medium`, `low`). `type` may name a registered field type. `label`, `header`, `description`, `placeholder`, and option labels and descriptions are translated server-side using `textdomain`.
- **`example`** (optional): Structured example, `{ "attributes": { … } }`: the attributes hosts preview the widget with, and apply to a new instance created without any. JSON values only; an `example` in `widget.ts` wins over it.
- **`category`** (optional): Grouping category for filtering
- **`presentation`** (optional): Rendering intent (`framed`, `content-bleed`, `full-bleed`)
- **`textdomain`** (optional): Gettext text domain for translating `title`, `description`, `help`, `keywords`, action labels and attribute labels

### `widget.ts` — runtime values

Optional. Exports a default object with what needs code: attribute entries that add an `Edit` component or a custom validator to a `widget.json` attribute with the same `id`, and an `example` whose values only exist at runtime, which wins over the `widget.json` one. The build system injects the `render_module` handle at registration time, so authors don't need to declare it.

```ts
import type { WidgetAttributeField } from '@wordpress/widget-primitives';
import { GreetingControl } from './greeting-control';

type HelloWorldAttributes = {
	greeting: string;
	showDate: boolean;
};

const widget = {
	attributes: [ { id: 'greeting', Edit: GreetingControl } ] satisfies Partial<
		WidgetAttributeField< HelloWorldAttributes >
	>[],
};

export default widget;
```

Entries merge by `id` with the `widget.json` schema: the JSON value wins a shared key, the module adds the rest, and `isValid` merges rule by rule so JSON rules and a module `custom` validator coexist. A widget whose attributes and example are plain data needs no `widget.ts`.

### `render.tsx` — UI component

The render entry receives `attributes` matching the schema declared in `widget.json` and, when the host allows edits, `setAttributes`. Styles are imported from the entry, as a CSS Module (`style.module.css`) or a plain `.css` / `.scss` file, and injected at runtime.

```tsx
interface HelloWorldRenderProps {
	attributes: {
		greeting?: string;
		showDate?: boolean;
	};
}

export default function HelloWorld( { attributes }: HelloWorldRenderProps ) {
	return (
		<div>
			Hello, { attributes.greeting ?? 'World' }!
			{ attributes.showDate && (
				<time>{ new Date().toLocaleDateString() }</time>
			) }
		</div>
	);
}
```

All non-JSON entries are optional. Either entry may use any of `.js`, `.jsx`, `.mjs`, `.cjs`, `.ts`, `.tsx`, `.mts` or `.cts`; ship one file per entry.

### Widgets Build Output

The build system generates:

- `build/widgets/{widget-name}/render.min.js` + `render.js` — Bundled UI component (ESM), when the widget ships a `render.*` entry
- `build/widgets/{widget-name}/render.min.asset.php` — Asset metadata for render module
- `build/widgets/{widget-name}/widget.min.js` + `widget.js` — Bundled metadata (ESM), when the widget ships a `widget.*` entry
- `build/widgets/{widget-name}/widget.min.asset.php` — Asset metadata for widget module
- `build/widgets/registry.php` — Widget registry data
- `build/widgets.php` — Script module registration logic

### PHP Registration

The generated `widgets.php` registers each widget's entries as script modules via `wp_register_script_module()`. Module handles follow the pattern:

```text
{handlePrefix}/widgets/{widget-dir-name}/render
{handlePrefix}/widgets/{widget-dir-name}/widget
```

Registration is hooked into the `init` action. The `SCRIPT_DEBUG` constant controls whether minified (`.min.js`) or non-minified (`.js`) files are loaded. Builds made with `--no-script-debug` do not include the non-minified files, so they always load the minified ones.

### Watch Mode

In development (`wp-build --watch`), widget source files are watched for changes. When a file inside `widgets/{name}/` changes, only that widget is rebuilt.

## Contributing to this package

This is an individual package that's part of the Gutenberg project. The project is organized as a monorepo. It's made up of multiple self-contained software packages, each with a specific purpose.

The packages in this monorepo are published to [npm](https://www.npmjs.com/) and used by [WordPress](https://make.wordpress.org/core/) as well as other software projects.

To find out more about contributing to this package or Gutenberg as a whole, please read the project's main [contributor guide](https://github.com/WordPress/gutenberg/tree/HEAD/CONTRIBUTING.md).

## License

GPL-2.0-or-later © The WordPress Contributors
