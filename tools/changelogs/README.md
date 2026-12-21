# @wordpress/changelog-tools

This private workspace runs [Changie](https://changie.dev) for Gutenberg contributors, CI and release tooling. Published packages have no dependency on it. For authoring instructions, see [Maintaining Changelogs](../../packages/README.md#maintaining-changelogs).

## How a release works

1.  Contributors add YAML files in `.changes/unreleased/`. The `projects` list in `.changie.yaml` selects which packages use fragments. Other packages keep their manual changelogs.
2.  The release tool and peer dependency check use fragment kinds to calculate the next version. Gutenberg looks up missing PR links before it passes that version to `changie batch` for each selected package. Changie writes one Markdown file for that release in `.changes/<package-name>/` and removes the fragments it used.
3.  `changie merge` rebuilds each package's `CHANGELOG.md` from its published files. The release commit carries the new file, the generated changelog and the fragment deletions back to the target branches. Fragments added on trunk after the cut stay pending.

The required `All` static check runs `npm run lint:changelogs -- --fragments-only`. It compiles pending fragments and compares the generated changelogs with a dry run of `changie merge`. In GitHub Actions, an error about a file shows up as an annotation on that file in the PR. Release preparation also checks the generated files. The optional presence check uses `--changed-since=<base-sha>` to find a valid fragment added or edited by the PR for each affected package. If a new fragment includes PR numbers, one must match the current PR. An edit to an existing note can keep the original citation. Manual packages still need a citation for that check. To fix a published note, edit its release file under `.changes/<package-name>/`, run `npm exec --workspace @wordpress/changelog-tools --no -- changie merge` and commit both files. Use `npm run changelog:preview -- <package-name>` to see pending notes.

The release and validation workspaces import the private package's TypeScript modules by package name. Node runs them without a build step. The validation workflow installs only the dependencies needed to run changelog checks.

## How PR links work

Release preparation keeps explicit `custom.PR` values. For each remaining note, it finds the most recent commit that added the file on the branch supplying the release. If a PR restores a reverted change, that PR gets the link. The tool asks GitHub for the merged PR associated with the commit. An exact merge commit takes precedence.

A backport merged through a PR normally links to that backport PR. When the source commit has no clear match, as with a direct cherry-pick, the tool checks the same path in trunk’s history. It can find an entry that a release has already removed. It skips this fallback if trunk has several additions for that path.

If the lookup is ambiguous or finds no PR, the tool warns and publishes the note without a link. If Git or GitHub fails, preparation stops before writing any inferred links. See [Preparing PR links](../../docs/contributors/code/release/package-release-and-core-updates.md#preparing-pr-links) for local requirements and recovery.

## Migrating a package to Changie

Merge the migration after the current npm release and its backports finish, before the next plugin release branch is cut. Check [Migrating between package releases](../../docs/contributors/code/release/package-release-and-core-updates.md#migrating-between-package-releases) if an older branch needs to publish a fix during the transition.

### 1. Test migration with dry run

Run the migration script with `--dry-run` to inspect how many released versions and pending unreleased entries will be extracted:

```bash
npm run changelog:migrate -- <package-name> --dry-run
```

Compare the counts with the manual changelog. Each pending bullet needs a supported category and a trailing Gutenberg PR link. Migration stops before writing if it cannot convert a note. For example, convert a prose-only `Stable Release` section into a bullet with the promotion PR link before retrying.

### 2. Execute migration

Run the migration script without the dry-run flag:

```bash
npm run changelog:migrate -- <package-name>
```

This performs three operations:

1.  Consolidates all published historical versions into a single baseline file under `.changes/<package-name>/<latest-version>.md`, following [Changie's backup migration guide](https://changie.dev/guide/backup/). Future releases generate their own individual version files alongside this baseline.
2.  Converts any entries currently under `## Unreleased` into individual fragment files under `.changes/unreleased/<package-name>__<kind>__<random>.yaml`. Both migration and `npm run changelog:add` use lowercase hyphenated kinds and a 12-character random hexadecimal suffix derived from a UUID. Migration preserves the order of bullets within each category. Updating a migration regenerates the suffixes.
3.  Replaces `packages/<package-name>/CHANGELOG.md` with the standard header and the full published history.

### 3. Register the package in `.changie.yaml`

Add the package entry to the `projects` list in the root `.changie.yaml`:

```yaml
projects:
  - label: Components
    key: components
    changelog: packages/components/CHANGELOG.md
  - label: UI
    key: ui
    changelog: packages/ui/CHANGELOG.md
  - label: <Package Title>
    key: <package-name>
    changelog: packages/<package-name>/CHANGELOG.md
```

The `key` must match the package directory name under `packages/`. The `changelog` destination is required and must resolve to that package's existing `packages/<package-name>/CHANGELOG.md`. Changelog lint and release preparation check every project's destination before compilation or release-file changes; native `changie merge --dry-run` alone does not check whether the destination can be written.

### 4. Verify the migration

Confirm the package builds, passes changelog linting, and renders expected outputs:

```bash
# Preview the extracted unreleased notes
npm run changelog:preview -- <package-name>

# Test full changelog merge without modifying disk
npm exec --workspace @wordpress/changelog-tools --no -- changie merge --dry-run

# Run repository changelog linter
npm run lint:changelogs
```

## Promoting a pre-1.0 package to stable 1.0.0

For packages published as `0.x.y` pre-releases, promote the package to stable `1.0.0` using:

```bash
npm run changelog:add -- -j <package-name> -k "Stable Release" -b "Mark package as stable and production-ready"
```

This creates a `Stable Release` fragment under `.changes/unreleased/`. During the next automated package release, the presence of the `Stable Release` fragment directs the release bumper to issue a major bump to `1.0.0`.

`Stable Release` is the last kind in the regular `npm run changelog:add` prompt. Shared fragment validation rejects this kind unless the target package has a `0.x` version, covering the authoring command and CI. The authoring command validates after writing the fragment and leaves rejected content available to correct.

Promotion takes precedence over other change kinds, including breaking changes. The generated changelog includes a note below the version heading and retains the `Stable Release` section as the last kind. The note also appears in unreleased previews and prerelease notes containing the promotion fragment.

### Aborting a local migration

Review `git status --short` and undo only changes from the migration. Other packages and contributors can have pending files in the same directory.

## Updating a migration branch when falling behind trunk

If a PR branch migrating a package falls behind `trunk`, new changes may have been merged into `packages/<package-name>/CHANGELOG.md` using the old changelog method.

Use `--update` only during an initial migration. It replaces that package's baseline and pending fragments, including when a release on trunk has emptied the manual `Unreleased` section. The command requires the manual `## Unreleased` heading, even when it has no entries. It stops if you kept the generated file during conflict resolution. Save any fragment edits first. The update creates new filenames, so commits that edit the old files may need to be reapplied.

1.  Restore the manual changelog from the trunk revision you are merging or rebasing onto. For `origin/trunk`, run the following command.

    ```bash
    git checkout origin/trunk -- packages/<package-name>/CHANGELOG.md
    ```

2.  Run the update command to clean up previous fragments and re-migrate:

    ```bash
    npm run changelog:migrate -- <package-name> --update
    ```

3.  Check the new baseline and preview the package's pending notes. Stage only the changes for this package, then continue the rebase or merge.

## Reverting a migrated package (Post-merge rollback)

If a package has already been migrated, merged into `trunk`, and maintainers decide to reverse the migration back to traditional manual `CHANGELOG.md` maintenance, follow these steps:

### 1. Run migration rollback

Manual entries require PR links. Set `custom.PR` on any pending fragment that lacks one before rolling back.

Use the migration script's `--rollback` flag:

```bash
npm run changelog:migrate -- <package-name> --rollback
```

The command checks that the generated changelogs match the release files. It compiles the package's pending fragments with the same command as `npm run changelog:preview`. If either check fails, the command leaves all files in place.

On success, the command restores `## Unreleased` above the published history in `packages/<package-name>/CHANGELOG.md`. It removes the package's release files and pending fragments, leaving unrelated files alone. The release tool recognizes a `Stable Release` heading anywhere in `Unreleased`, including after breaking changes.

### 2. Remove package from `.changie.yaml`

Remove the package from the `projects` list in `.changie.yaml`.

### 3. Verify and commit

Verify the restored changelog formatting:

```bash
npm run lint:changelogs
```

Commit the restored `packages/<package-name>/CHANGELOG.md` and updated `.changie.yaml`.
