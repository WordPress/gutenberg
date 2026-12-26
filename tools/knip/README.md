# @wordpress/knip-tools

Runs [Knip](https://knip.dev/) to find unused files and exports in `packages/`. This is a private workspace package and is not published to npm.

## Usage

Run `npm run lint:unused` from the repository root. It runs in CI and fails on any issue it reports.

It does not report the exports of a package's entry files, because those are its public API. It does not report dependencies either: `npm run lint:deps` and `npm run lint:published-deps` cover those.

## How it works

`knip.ts` takes each package's entry files from its `package.json`, so a new package needs no change to the config. It also lists the few files and exports that the check skips. A comment next to each rule says why. If a path in `knip.ts` stops matching a file, the check fails, so update or remove it. The `lint` script in `package.json` sets the issue types.

## Fixing a report

Delete the unused file or export. Before you delete an export, search its own file for other uses. Knip does not report an export that its file uses, but it misses some uses, such as a computed key like `{ [ NAME ]: value }`. If the file still uses the export, remove only the `export` keyword.

If Knip reports a file that is in use, the file is loaded in a way that `package.json` does not show, such as a script that PHP enqueues. Add it as an extra entry in `knip.ts`, with a comment that says how it is loaded.
