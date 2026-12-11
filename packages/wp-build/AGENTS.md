# `@wordpress/build` guidance

Read the relevant sections of [README.md](./README.md) before changing build behavior, routes, widgets, or PHP templates.

## Conventions

-   Keep routes and widgets self-contained inside `routes/{name}/` and `widgets/{name}/` using file conventions (`stage.tsx`, `inspector.tsx`, `canvas.tsx`, `route.tsx`, `preload.php`, `widget.json`) instead of wiring them up in central PHP files.
-   Before adding or expanding a WordPress filter or action for a route or page feature, check whether a file convention in the route or widget directory can express it; reserve hooks for third-party extensions that do not own the route or page.
-   For PHP files in route/widget folders or generated `build/` registries, return an array or an anonymous closure rather than declaring named global functions, so they avoid naming collisions and need no prefixing transforms.

## PHP templates

-   Guard every standalone `.php.template` file against direct access with `if ( ! defined( 'ABSPATH' ) ) { exit; }` right after its file header, escape user-facing output, and use WordPress enqueue functions for inline scripts and styles (required for Plugin Check).
-   Do not wrap generated functions in `if ( ! function_exists( ... ) )`; symbols are already namespaced with `{{PREFIX}}`. Normalize hyphenated plugin names to underscores when substituting `{{PREFIX}}` into PHP identifiers.
-   Strip server-only fields (such as filesystem paths or PHP callbacks) before passing route or page data through `wp_json_encode()` into inline scripts.
-   When adding a `{{PLACEHOLDER}}` or changing what one expands to, update the sample replacements in [WpBuildTemplateParser.php](../../tools/phpstan/src/WpBuildTemplateParser.php).

## Verification

-   Unit tests in `lib/test/` run on Vitest, not Jest: `npm run test:unit:vitest -- packages/wp-build/lib/test/`.
-   Type-check `lib/` with `npm run typecheck -- packages/wp-build/tsconfig.json`, and run `npm run build` followed by PHPStan (`composer run-script phpstan`) and `vendor/bin/phpcs` on generated `build/` PHP files after editing templates.
