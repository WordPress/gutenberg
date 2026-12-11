# `@wordpress/build` guidance

`@wordpress/build` is a generic build tool used both in Gutenberg and by plugins targeting WordPress Core directly. Keep it free of Gutenberg-specific logic, and read the relevant sections of [README.md](./README.md) before changing build behavior, routes, widgets, or PHP templates.

## Design principles

-   **Routes and widgets are self-contained, file-based units.** Everything a route or widget needs (UI, lifecycle hooks, styles, metadata, server-side preloading) should live inside its own directory (`routes/{name}/`, `widgets/{name}/`) via file conventions (`stage.tsx`, `inspector.tsx`, `canvas.tsx`, `route.tsx`, `preload.php`, `widget.json`, etc.), not wired up in central PHP files or manual WordPress hooks.
-   **Design for developer experience, not legacy hook patterns.** Do not default to adding or expanding WordPress filters or actions just because a filter already exists. Reserve hooks for third-party extensions that do not own the route or page.
-   **Prefer `return`-based PHP files over global functions.** For PHP files in route/widget folders or generated `build/` registries, return an array or an anonymous closure rather than declaring named global functions, so they avoid naming collisions and do not need prefixing or Core-vs-plugin transforms.

## PHP templates and code generation

-   **Keep generated PHP compliant with Plugin Check.** Every standalone `.php.template` file must guard direct access with `if ( ! defined( 'ABSPATH' ) ) { exit; }` right after its file header, escape user-facing output, and use WordPress enqueue functions for inline scripts and styles.
-   **Do not wrap generated functions in `if ( ! function_exists( ... ) )`.** Generated symbols are already namespaced with `{{PREFIX}}`. Normalize hyphenated plugin names to underscores when substituting `{{PREFIX}}` into PHP identifiers.
-   **Never leak server data to the browser.** Strip server-only fields (such as filesystem paths or PHP callbacks on registered routes) before passing data through `wp_json_encode()` into inline scripts.
-   **Keep PHPStan template parsing in sync.** When adding a `{{PLACEHOLDER}}` to a `.php.template` file or changing what one expands to, update the sample replacements in [WpBuildTemplateParser.php](../../tools/phpstan/src/WpBuildTemplateParser.php).
-   **Experimental pages and routes.** Pages are stable by default; mark experimental pages with `"experimental": true` in `wpPlugin.pages`. Routes inherit their experimental status from their pages.
