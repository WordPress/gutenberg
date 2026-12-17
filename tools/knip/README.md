# @wordpress/knip-tools

Runs [Knip](https://knip.dev/) to find unused files and exports. This is a private workspace package and is not published to npm.

## Usage

Run `npm run lint:unused` from the repository root. It runs in CI.

The check covers `packages/edit-site` only for now. It reports three kinds of issue:

-   A file that no entry file imports.
-   An export that no other file imports.
-   An exported type that no other file imports.

It does not report the exports of a package's entry file, because those are its public API. It does not report dependencies either: `npm run lint:deps` and `npm run lint:published-deps` cover those.

## Fixing a report

Delete the unused file or export. When an export is only used inside its own file, Knip does not report it, so you do not need to remove the `export` keyword.

If Knip reports a file that is in use, the file is loaded in a way that Knip cannot see, such as a global type declaration. Add it to `entry` in `knip.jsonc` with a comment that says how it is loaded.

## Suppressions

`suppressions.json` lists known issues that the check ignores. It does not exist yet, because the covered code has no known issues. The check fails on a new issue, and on an entry that no longer applies, so the file can only shrink.

-   To add a package with existing issues, add it to `knip.jsonc` and to the `--workspace` list in `package.json`, then run `npm run lint:unused -- --suppress-all`.
-   After you fix a suppressed issue, run `npm run lint:unused -- --prune-suppressions`.

## Files

-   `knip.jsonc`: the Knip configuration. Paths in it are relative to the repository root.
-   `package.json`: the `lint` script, which sets the covered workspaces and the issue types.
