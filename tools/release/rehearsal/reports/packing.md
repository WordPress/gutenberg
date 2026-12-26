# Prepared npm artifact comparison

The packer builds from the same prepared commit as the saved Lerna release. The comparison uses the annotated package tags to identify the release set. For partial Lerna releases, it excludes versions the fixture uploaded on the first attempt from the packing list. It builds in a fresh checkout with a branch-local `npm ci`, compares each archive with the corresponding Lerna upload, and tests installation in a separate consumer project. The packing runs use Node.js 24.20.0 and npm 11.21.3. The Lerna reference uses 10.1.1 on development, stable, bugfix, and WordPress 7.2, and 9.0.7 on WordPress 7.1.

## Results

| Input | Prepared commit | Packed archives | File entries | Dev links | Mode changes | Source maps | Declared bins | Consumer checks |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Development | `2a87ab600ef` | 120 | 39,950 | 26 | 1 | 0 | 7 | 4 |
| Stable 24.6 | `7d66ba67f8d` | 120 | 39,451 | 27 | 1 | 0 | 7 | 4 |
| Bugfix | `74ca50d7b82` | 63 | 36,472 | 26 | 0 | 0 | 2 | 2 |
| WordPress 7.2 | `2ffd9c80e1c` | 118 | 37,067 | 19 | 1 | 0 | 7 | 4 |
| WordPress 7.1 | `2d689d4f6d5` | 121 | 34,950 | 17 | 1 | 1 | 7 | 4 |
| Already tagged | None | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| Bugfix without reachable tags | `5ca66f7dbcc` | 120 | 39,451 | 27 | 1 | 0 | 7 | 4 |
| Bugfix resume | `74ca50d7b82` | 53 | 32,708 | 26 | 0 | 0 | 2 | 0 |
| Development resume | `2a87ab600ef` | 110 | 39,607 | 26 | 0 | 0 | 6 | 4 |
| Newer development resume | `014bc2f792a` | 111 | 40,241 | 26 | 1 | 0 | 7 | 4 |
| Newer WordPress 7.1 | `cc4242d7fdc` | 60 | 32,017 | 15 | 0 | 0 | 1 | 2 |

Across 996 archives and 371,914 file entries, every file path matched, all 53 declared bin modes matched, and all 32 consumer checks passed. The 235 manifest field differences were development links. Six archives had one internal executable mode change each, and one source map included a different checkout path. The tagged input produced no archives.

The newer WordPress 7.1 run recorded 121 Lerna uploads. The 60 archives compared here match the prepared tags, and the 61 other Lerna uploads are outside the prepared release. The 60 archives also match the corresponding Lerna results from the refreshed run, which uploaded only the prepared set.

The consumer checks use the packed versions of `@wordpress/escape-html`, `@wordpress/hooks`, `@wordpress/i18n` and `@wordpress/element` when they are pending. They install from the loopback registry, load both CommonJS and ESM entry points, check that declarations exist, and compile both consumer module formats with TypeScript 7.0.2. Both representative packages selected by the full bugfix run were already in the first ten Lerna uploads in the bugfix resume, so that resume has no consumer checks. Each type probe verifies that the emitted declarations reject an incorrect input or return type.

## Differences from Lerna

The packed `devDependencies` preserve the prepared checkout's directory `file:` links. Lerna sometimes replaces a development-only directory link with a caret range. For example, the development build of `@wordpress/grid` retains `file:../icons` in `devDependencies`, where Lerna writes `^21.2.1-next.v.202612091300.0`. Its runtime dependency on `@wordpress/ui` is a caret range in both archives, and its development dependency on `@wordpress/ui` retains its local link in both. Local tooling links also remain in `devDependencies`.

npm 11.21.3 gives the internal `@wordpress/create-block/lib/index.js` file mode 0755. Lerna archives that file as 0644. The package declares `./index.js` as its executable; npm's bundled pacote bin check removes the first path component before comparing paths, so it also matches `lib/index.js`. The executable `index.js` and all file contents are identical in both archives. Packing `.` from the package directory, packing its absolute directory from the root, and packing via `--workspace` all produced the same modes. Adding `--no-bin-links` to the first command produced the same result. To reproduce, use npm 11.21.3 to pack a package with `"bin": { "bin": "./index.js" }`, a 0755 `index.js`, and a 0644 `lib/index.js`, and inspect the modes with `tar -tvf`.

In the original WordPress 7.1 comparison, the vips build embeds the checkout's absolute path to `node_modules/wasm-vips/lib/vips.js` in a single `sourcesContent` entry of `@wordpress/vips/build-module/worker.mjs.map`. The other map fields and the worker JavaScript match byte for byte. The comparison verifies the rest of the source map after substituting that import path.

In an offline fixture, Lerna 10.1.1 packed bare directory paths such as `../leaf` unchanged in runtime, optional and peer dependencies. The Lerna 9.0.7 project graph also omitted those links. Lerna 10.1.1 normalized the fixture's runtime and optional `file:../leaf` references and retained a peer-only `file:` reference. The replacement resolves both forms in all three fields and uses the prepared target version. The prepared manifests from the release runs gave matching published runtime, optional, and peer ranges.

The development `@wordpress/prettier-config` archive has a `types` field of `build-types` and no declaration at that path. The original WordPress 7.1 `@wordpress/lazy-import@2.51.1` archive declares `lib/index.js` in both `main` and `exports` and includes `lib/index.ts`. The same declarations and files are present on both sides of these comparisons.

## Compare against the saved release

Keep the complete [Lerna baseline run](lerna-baseline/README.md#reproduce), including the Git objects, registry tarballs, npm registry snapshot, and toolchain. The checked-in reports omit the checkout and tarballs. The [version preparation report](version-preparation.md#reproduce) documents the source refs for the newer WordPress 7.1 and development resume inputs. Recreating the combined CLI can change commit IDs. Use the same full run for both sides of each comparison.

In the following commands, set `packer` to an installed checkout containing `tools/release/pack-packages.mts`, `baseline` to the complete initial run, and `newer` to the complete run with the newer inputs. `REHEARSAL_SNAPSHOT` optionally points at the full saved registry snapshot if its recorded path no longer exists. Each command needs a free loopback port. These runs used the refreshed 3,710-file registry snapshot with listing SHA-256 `ad6ba2c600f5269209657c12595298786f5d96ef52d69e34c2137bccc1ffa8eb`.

```sh
node tools/release/rehearsal/compare-packing.mts "$packer" "$baseline" 48751 \
  development stable already-tagged-head
node tools/release/rehearsal/compare-packing.mts "$packer" "$baseline" 48752 \
  wp-7.2 wp-7.1
node tools/release/rehearsal/compare-packing.mts "$packer" "$baseline" 48753 \
  bugfix no-reachable-tag partial-publish-resume
node tools/release/rehearsal/compare-packing.mts "$packer" "$baseline" 48752 \
  development-partial-publish-resume
node tools/release/rehearsal/compare-packing.mts "$packer" "$newer" 48754 \
  development-partial-publish-resume wp-7.1
```

The runner prints its scratch directory. `summary.json` records counts, registry scope and consumer results. Each scenario's `comparison.json` lists changed fields, file paths, content digests, and modes. The command returns a failure for unexplained changes or a failed consumer probe. Read `commands.log` in the affected scenario for npm and compiler diagnostics.

The runner ignores tar entry order and timestamps. It compares manifests as JSON and hashes the bytes of all other files, including source maps, licenses, generated declarations and bundled JavaScript. It checks archive file modes and both tools' declared executable targets. Its consumer fixture copies the saved registry metadata and substitutes the new archives and their checksums. npm installs from the loopback registry with public registry fallback disabled. No npm upload or Git push runs.
