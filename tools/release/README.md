# Release tools

## Prepare npm package versions locally

Run `prepare-versions.mts` from a checkout with the release tools installed. Point it at a separate publishing clone after syncing the sources and fetching the release tags, before updating the changelogs. Match the release workflow’s history depth, Node.js and npm versions. Configure a Git author and committer in the publishing clone.

Choose the command for the release you want to check.

```sh
node tools/release/prepare-versions.mts ../publish next --dry-run
node tools/release/prepare-versions.mts ../publish latest --semver minor --dry-run
node tools/release/prepare-versions.mts ../publish bugfix --dry-run
node tools/release/prepare-versions.mts ../publish wp --wp-version 7.2 --dry-run
```

| Release | Publishing checkout | Version preparation |
| --- | --- | --- |
| Development (`next`) | `wp/next` synced from `trunk` | Use `-next.0` in changelog headings, a UTC timestamp in prerelease versions and `--legacy-peer-deps` for the root lockfile. |
| Stable (`latest`) | `wp/latest` synced from `release/X.Y` | Use the workflow's minimum minor bump, including public packages with no unreleased entries in their changelogs. |
| Bugfix (`bugfix`) | `wp/latest` with the fixes applied | Update public changelogs with unreleased entries. The minimum bump is patch. |
| WordPress (`wp`) | `wp/X.Y` with the fixes applied | Skip changelogs and use a patch bump. |

The default increment is patch. For `latest`, the command infers `release/X.Y` from the synced plugin version. Use `--plugin-release-branch release/X.Y` to specify the source branch explicitly. To reproduce the changelog date and development prerelease identifier, supply a UTC time such as `--time 2026-12-09T13:00:00Z`.

With or without `--dry-run`, `HEAD` must be on a local branch whose commit descends from the route's publishing branch, either the local branch of that name or a remote-tracking branch such as `origin/wp/7.2`. A working branch cut from the publishing branch qualifies.

A dry run reads the committed tree at `HEAD` and ignores uncommitted changes. It prepares the commits and annotated tags in a temporary repository and prints JSON. It discards that repository on exit. The commit IDs in the output refer to the temporary repository. Neither mode pushes Git refs or uploads packages. npm may read the registry to update the lockfile.

Omit `--dry-run` in a clean, disposable clone to keep the commits and tags locally. Linked worktrees share tags, so use an independent clone. The command also saves its JSON under the Git directory, outside the version commit. The JSON identifies the release type, publishing branch, npm dist-tag, the checked-out branch (`inputRef`) and its input commit, the changelog and version commits, and each selected package's name, version and Git tag. If no packages need a release, `packages` is empty and `publishCommit` is `null`.

To find the saved records and inspect the version commit, run these commands in the publishing clone.

```sh
ls "$(git rev-parse --git-path prepare-versions)"
git show --stat HEAD
git tag --points-at HEAD
```

Keep the clone and its record together. If installing the local refs is killed, or fails without restoring the checkout to its input, the pending record stays at `git rev-parse --git-path prepare-versions.lock`, and later runs refuse to start until you remove it. The version commit is `publishCommit`, or `changelogCommit` when `publishCommit` is `null`. Compare `HEAD` with the record:

- `HEAD` is at `inputCommit` and `git status` is clean: the refs and files are unchanged. Delete the pending record.
- `HEAD` is at `inputCommit` and `git status` lists changes: the version changes are staged and the refs are unchanged. Run `git reset --hard`, then delete the pending record.
- `HEAD` is at the version commit: the refs moved. Check `git status` and that `git tag --points-at HEAD` lists the record's tags, then save the pending record under its SHA-256 digest.

```sh
pending="$(git rev-parse --git-path prepare-versions.lock)"
mv "$pending" "$(git rev-parse --git-path prepare-versions)/$(shasum -a 256 "$pending" | cut -d ' ' -f 1).json"
```

To repeat the comparison, start from the same input in a fresh clone.

Production recovery uses the remote refs saved by the publishing workflow.

## Preview npm package versions

Run the version planner from an installed release-tools checkout. Point it at the publishing checkout after syncing sources, committing any changelog changes, and fetching the tags available to versioning. The planner reads the target checkout's committed `HEAD`, its first-parent history, and its local annotated tags.

```sh
node tools/release/version-plan.mts /path/to/publishing-checkout patch
node tools/release/version-plan.mts /path/to/publishing-checkout minor
node tools/release/version-plan.mts /path/to/publishing-checkout prepatch next.v.202612141300
```

Use the increment passed to `lerna version` for the release being compared. For development releases, supply the same UTC prerelease identifier. The JSON output includes the input commit, the baseline tag and its commit (both `null` when no tag is reachable), and the selected public packages with current versions, predicted versions, and proposed tag names.

The planner reads the publishing branch's `lerna.json` for independent versioning under `packages/*` and its path exclusions. It selects every public package when no annotated tag is reachable on the first-parent history and returns an empty plan when that tag is at `HEAD`. A shallow checkout can therefore produce a different plan than a full checkout.

The preview reads Git data without changing the checkout or contacting the registry.

## Apply the version plan in a disposable checkout

Add `--apply` to update the package manifests and lockfiles in a clean checkout. Use the publishing branch's npm toolchain. For development releases, add `--legacy-peer-deps` to use the same lockfile settings as `prepare-versions.mts next`.

```sh
node tools/release/version-plan.mts /path/to/disposable-checkout patch --apply
node tools/release/version-plan.mts /path/to/disposable-checkout prepatch next.v.202612141300 --apply --legacy-peer-deps
```

The updates are left unstaged for comparison with `lerna version`. While it runs, `--apply` holds `version-plan.lock` in the Git directory; if a killed run leaves the lock behind, discard the checkout's changes and delete the lock before applying again. Use the release CLI for publication.

## Pack a prepared release

`packPackages` in `pack-packages.mts` takes a clean publishing checkout at the prepared commit, the exact name and version of each package still missing from the registry, and an output directory. Install the publishing branch's dependencies with its release toolchain before calling it. Supply an output directory outside the publishing checkout.

The packer runs the publishing branch's `prepublish`, `prepare`, `prepublishOnly`, `prepack` and `postpack` hooks where present, including the root build. It uses npm's file selection and preserves each package's license or includes the root license. It temporarily converts directory links such as `file:../icons` and `../icons` in runtime, optional and peer fields to caret ranges for the prepared workspace versions. A runtime or optional dependency on a workspace package must be such a link. The packer rejects any other specifier there, where Lerna publishes a registry range raised to `^<local version>`. Peer ranges on workspace packages and packed development dependencies retain their committed values. The archive manifest records the prepared commit as `gitHead`.

The function restores the package manifests and removes temporary licenses after packing. It returns absolute tarball paths and SHA-512 integrity values after validating every archive. An empty package list returns immediately. Use the release CLI for production publication.

To stop packing, pass `{ signal }` with an `AbortSignal` as the fifth argument. The packer then leaves process signals to the caller. Abort the signal on an interrupt so that the packer restores the checkout before the process exits. Without a signal, the packer stops on SIGINT, SIGTERM, SIGHUP and SIGQUIT and removes its listeners before it returns. In both cases it restores the checkout, discards the staged archives and rejects with an `Error`. After a process signal, the error's `cause` is the signal name, and the caller chooses how the process exits. A process that ends without the restore, for example after SIGKILL, leaves the rewritten manifests and copied licenses in the checkout. The next run refuses the checkout and lists the changed paths.

## Publish and recover npm releases

Run the [prepared npm publisher](npm-publication.md) to upload validated archives or resume a prepared release in a fresh publishing clone. The development workflow uses the prepared publisher for `npm-next`, including recovery of releases started with Lerna. Stable, bugfix and WordPress releases still use Lerna.
