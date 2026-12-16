# npm version preparation comparison

The local version command at <https://github.com/WordPress/gutenberg/commit/ef37f0cf30f4b65c8a5b8dd0f9688725931de704> matched the Lerna release CLI in ten comparisons. Each started after source sync, before changelog preparation. The comparison ran no uploads or Git pushes.

## Results

Both tools produced the same changelog and version commit IDs wherever those commits existed. The IDs verify the parent, tree, message, author and committer. The trees include the changelogs, provisional versions, final manifests and lockfile. Each package in the local JSON record matched the name and version in Lerna's commit. Every annotated tag had the same object ID, including its target, tagger and message. The tagged input produced no commit or tag.

| Input | Before changelogs | Changelogs | Changelog commit | Changelog tree | Version commit | Version tree | Tags |
| --- | --- | ---: | --- | --- | --- | --- | ---: |
| Development | `c788f318df1` | 42 | `abce9d53224` | `8ed3df499ea` | `2a87ab600ef` | `f0334d074c0` | 120 |
| Stable 24.6 | `3ef1634fbfa` | 120 | `ef8266fd395` | `2017e37776c` | `7d66ba67f8d` | `5be97decefc` | 120 |
| Bugfix | `2f030acb23c` | 1 | `7556d4f95fe` | `fd32a623fc4` | `74ca50d7b82` | `74d1b1a750f` | 63 |
| WordPress 7.2 | `83bd3e05ac8` | 0 | None | None | `2ffd9c80e1c` | `7846242d53a` | 118 |
| WordPress 7.1 | `79ae6f4d49e` | 0 | None | None | `2d689d4f6d5` | `e1af97eb511` | 121 |
| Already tagged | `7f19202f61a` | 0 | None | None | None | Unchanged | 0 |
| Bugfix without tags | `2f030acb23c` | 1 | `7556d4f95fe` | `fd32a623fc4` | `5ca66f7dbcc` | `9456a70fe7f` | 120 |
| Development before interruption | `c788f318df1` | 42 | `abce9d53224` | `8ed3df499ea` | `2a87ab600ef` | `f0334d074c0` | 120 |
| Newer WordPress 7.1 | `34574025cd6` | 0 | None | None | `cc4242d7fdc` | `32d06958dca` | 60 |
| Newer development before interruption | `3f5ecfa983a` | 52 | `88088324408` | `a2e4c1e86a6` | `014bc2f792a` | `29a60d75925` | 121 |

The interruption cases compare the first attempt up to version preparation. The baseline development input appears twice. Publication and recovery are separate checks.

## Why the package counts differ between inputs

-   With a reachable baseline the bugfix selects `escape-html` and 62 dependents. Without tags the same input selects all 120 public packages.
-   The original WordPress checkouts have no reachable tag within their shallow history. The newer WordPress 7.1 input has an annotated baseline and selects 60 packages.
-   The earlier full run on that newer WordPress 7.1 input uploaded 121 packages to the local registry. The registry snapshot lacked 61 versions outside the preparation set, so Lerna's `from-package` scan included them. Refreshing the snapshot reduced uploads to 60 with the same version commit and tags. The comparison uses the version commit's package list and annotated tags independently of upload counts.

## Reproduce

Follow the [Lerna baseline instructions](lerna-baseline/README.md#reproduce) for the source refs, combined CLI, fixed clock and registry snapshot. Keep the full run directory, including the installed CLI and publishing checkouts. The committed JSON omits the Git objects and dependencies. Run [the comparison](../README.md#comparing-version-preparation) against the implementation checkout. It runs the saved CLI's changelog step and the publishing checkout's `lerna version --no-private --no-push --yes` offline. It fixes Git identities and dates, uses the same shallow history and tags on both sides, and uses legacy peer resolution only for development.

The runs used Node.js 24.20.0, npm 11.21.3, Lerna 9.0.7 for WordPress 7.1 and Lerna 10.1.1 elsewhere. The stable replay uses the pinned 24.6 release inputs and time. For the two newer cases, use the same combined CLI as trunk, include the 121 annotated tags at `2b1b687359a` in the source clone, and substitute these inputs in the baseline command.

```sh
--ref "trunk=$cli_ref" \
--ref wp/next=e6cecc795600c29cfda8de26b9580f60cac707e3 \
--ref wp/latest=7f19202f61aeba8f4bdce892a1a0df485ad76e2b \
--ref wp/7.2=616b106293ce00eda335743991c001e58e8f3db3 \
--ref wp/7.1=2b1b687359adfa57f63f90eb34cf9149edc255be \
--ref release/24.6=f77355d39924c96c204b6f1a21153a5d8c3d6747 \
--time 2026-12-14T17:00:00Z \
--scenario wp-7.1,development-partial-publish-resume \
--run-id newer-inputs
```

Pass `wp-7.1 development-partial-publish-resume` after the newer run directory in the comparison command. Recreating the combined CLI commit with a different timestamp can change the development input commit and the IDs derived from it. Compare both tools against the same run.
