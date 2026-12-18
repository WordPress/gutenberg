# @wordpress/knip-tools

Runs [Knip](https://knip.dev/) to find unused files and exports in `packages/`. This is a private workspace package and is not published to npm.

## Usage

Run `npm run lint:unused` from the repository root. It runs in CI.

The check reports three kinds of issue:

-   A file that no entry file imports.
-   An export that no other file imports.
-   An exported type that no other file imports.

It does not report the exports of a package's entry files, because those are its public API. It does not report dependencies either: `npm run lint:deps` and `npm run lint:published-deps` cover those.

It does not report unused files in test `fixtures` folders, because some tests load them by path. It also skips the exports of a few kinds of file, which `knip.ts` lists with the reason:

-   Store modules in `src/store/`, the `core-data` and `data` metadata stores, and the `editor` data views actions, because `createReduxStore()` exposes every export.
-   `@wordpress/components` files that export a component both by name and as the default, because docgen needs the named export. Knip can only skip a whole file, so the other exports of these files are not checked either.
-   Third-party code in `global-styles-ui`.

## Entry files

`knip.ts` reads each package's `package.json` and takes its entry files from `main`, `module`, `exports`, `wpScriptModuleExports` and `wpWorkers`. It maps each path in `build/` or `build-module/` back to `src/`. A wildcard, such as `./build-module/*` in `block-library`, publishes every module under it, so each of those source files is an entry, except tests, stories and fixtures. Every package also gets `src/index`, unit tests, stories and `.d.ts` files as entries. A new package needs no change to the config.

If Knip reports a file that is in use, the file is loaded in a way that `package.json` does not show, such as a script that PHP enqueues. Add it to `EXTRA_ENTRIES` in `knip.ts` with a comment that says how it is loaded.

## Fixing a report

Delete the unused file or export. Before you delete an export, search its own file for other uses. Knip does not report an export that its file uses, but it misses some uses, such as a computed key like `{ [ NAME ]: value }`. If the file still uses the export, remove only the `export` keyword.

## Suppressions

`suppressions.json` lists the issues that existed when the check was added. The check ignores them. It fails on a new issue, and on an entry that no longer applies.

After you fix a suppressed issue, run `npm run lint:unused:prune`. It removes the stale entries and formats the file. Pruning does not check for new issues, so run `npm run lint:unused` again, check that the diff of `suppressions.json` only removes entries, and commit it. Add an entry by hand only as a last resort, and explain in the PR why a code fix is not practical.

## Files

-   `knip.ts`: the Knip configuration. Paths in it are relative to the repository root.
-   `suppressions.json`: known issues that the check ignores.
-   `package.json`: the `lint` script, which sets the issue types.
