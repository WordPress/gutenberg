# Packages releases to NPM and WordPress Core updates

The Gutenberg repository follows the [WordPress SVN repository's](https://make.wordpress.org/core/handbook/about/release-cycle/) branching strategy for every major WordPress release. In addition to that, it also contains two other special branches that control npm publishing workflows:

-   The `wp/latest` branch contains the same version of packages as those published to npm with the `latest` distribution tag. The goal here is to have this branch synchronized with the last Gutenberg plugin release, and the only exception would be an unplanned [bugfix release](#standalone-bugfix-package-releases).
-   The `wp/next` branch contains the same version of packages as those published to npm with the `next` distribution tag. It always gets synchronized with the `trunk` branch. Projects should use those packages for development or testing purposes only.
-   A Gutenberg branch `wp/X.Y` (example `wp/6.2`) targeting a specific WordPress major release (including its further minor increments) gets created based on the current Gutenberg plugin release branch `release/X.Y` (example `release/15.1`) shortly after the last release planned for inclusion in the next major WordPress release.

Release types and their schedule:

-   [Synchronizing Gutenberg Plugin](#synchronizing-the-gutenberg-plugin) (`latest` dist tag) – publishing happens automatically every two weeks based on the newly created `release/X.Y` (example `release/12.8`) branch with the RC1 version of the Gutenberg plugin.
-   [WordPress Releases](#wordpress-releases) (`wp-X.Y` dist tag, example `wp-6.2`) – publishing gets triggered on demand from the `wp/X.Y` (example `wp/6.2`) branch. Once we reach the point in the WordPress major release cycle (shortly before Beta 1) where we only cherry-pick commits from the Gutenberg repository to the WordPress core, we use `wp/X.Y` branch (created from `release/X.Y` branch, example `release/15.1`) for npm publishing with the `wp-X.Y` dist-tag. It's also possible to use older branches to backport bug or security fixes to the corresponding older versions of WordPress Core.
-   [Development Releases](#development-releases) (`next` dist tag) – it is also possible to perform development releases at any time when there is a need to test the upcoming changes.

There is also an option to perform [Standalone Bugfix Package Releases](#standalone-bugfix-package-releases) at will. It should be reserved only for critical bug fixes or security releases that must be published to _npm_ outside of regular cycles.

## Synchronizing the Gutenberg plugin

For each Gutenberg plugin release, we also publish to npm an updated version of WordPress packages. This is automated with the [Release Tool](https://github.com/WordPress/gutenberg/blob/trunk/.github/workflows/build-plugin-zip.yml) that handles releases for the Gutenberg plugin. A successful RC1 release triggers the npm publishing job, and this needs to be approved by a Gutenberg Core team member. Locate the ["Build Gutenberg Plugin Zip" workflow](https://github.com/WordPress/gutenberg/actions/workflows/build-plugin-zip.yml) for the new version, and have it [approved](https://docs.github.com/en/actions/how-tos/managing-workflow-runs-and-deployments/managing-deployments/reviewing-deployments#approving-or-rejecting-a-job).

We deliberately update the `wp/latest` branch within the Gutenberg repo with the content from the Gutenberg release `release/X.Y` (example `release/12.7`) branch at the time of the Gutenberg RC1 release. This is done to ensure that the `wp/latest` branch is as close as possible to the latest version of the Gutenberg plugin. It also practically removes the chances of conflicts while backporting to `trunk` commits with updates applied during publishing to `package.json` and `CHANGELOG.md` files. In the past, we had many issues in that aspect when doing npm publishing after the regular Gutenberg release a week later. When publishing the new package versions to npm, we pick at least the `minor` version bump to account for future bugfix or security releases.

Behind the scenes, all steps are automated via `npm exec --no release-cli -- npm-latest`. For the record, the manual process would look very close to the following steps:

1. Ensure the WordPress `trunk` branch is open for enhancements.
2. Get the last published Gutenberg release branch with `git fetch`.
3. Check out the `wp/latest` branch.
4. Remove all files from the current branch: `git rm -r .`.
5. Check out all the files from the release branch: `git checkout release/x.x -- .`.
6. Commit the sync locally on `wp/latest` with `git commit -m "Merge changes published in the Gutenberg plugin vX.X release"`.
7. Update package changelogs and versions:
    - For packages configured with Changie, [prepare the PR links](#preparing-pr-links). Batch each package’s notes with `npm exec --workspace @wordpress/changelog-tools --no -- changie batch <version> --project <package-name>`, then merge the compiled changelogs: `npm exec --workspace @wordpress/changelog-tools --no -- changie merge`.
    - For traditional packages not yet using Changie, update `CHANGELOG.md` directly by replacing `## Unreleased` with `## Unreleased\n\n## <version> (<date>)`.
    - When calculating versions, assume the package versions are written using this format `major.minor.patch` and make sure at least the `minor` version bump is applied. For example, if the changelog of the package to be released indicates that the next unreleased version is `5.6.1`, choose `5.7.0` as the `minor` version bump. This is important as the patch version numbers should be reserved in case bug fixes are needed for a minor WordPress release (see below).
    - Commit the updated changelogs, fragment removals, and version files to the `wp/latest` branch. Check that the commit applies to [both backport destinations](#backporting-package-changelog-entries). Keep both commits local during preparation.
8. Log-in to npm via the console: `npm login`. Note that you should have 2FA enabled.
9. From the `wp/latest` branch, install npm dependencies with `npm ci`.
10. Run the script `npm exec --no -- lerna publish --no-private`.
    - When asked for the version numbers to choose for each package pick the values of the updated CHANGELOG files.
    - You'll be asked for your One-Time Password (OTP) a couple of times. This is the code from the 2FA authenticator app you use. Depending on how many packages are to be released you may be asked for more than one OTP, as they tend to expire before all packages are released.
    - If the publishing process ends up incomplete (perhaps because it timed-out or a bad OTP was introduced), inspect npm state before resuming with [`npm exec --no -- lerna publish from-package`](https://lerna.js.org/docs/features/version-and-publish#from-package). See [Recovering from a partial npm publish](#recovering-from-a-partial-npm-publish).
11. Finally, now that the npm packages are published, cherry-pick the commits created by lerna ("Publish") and the changelog/version updates (including `CHANGELOG.md`, `package.json`, and `.changes/` files) into the `trunk` branch of Gutenberg.

### Preparing PR links

For a local automated release, use a GitHub CLI version that supports `gh api --paginate --slurp`. Sign in with `gh auth login --hostname github.com` or provide a `GH_TOKEN` with read access to pull requests. The release tool looks up missing PR numbers before batching. If any notes need a lookup, a shallow checkout first fetches the full Git history. Notes with an explicit `custom.PR` skip the lookup. If a lookup fails, check GitHub access and retry from a fresh checkout. If no single merged PR matches, the tool warns and omits the link.

When running `changie batch` by hand, set `custom.PR` in the pending YAML files first. The standalone command only renders links already in the files.

### Migrating between package releases

Merge a package migration after the current npm release and both backports finish, before the next plugin release branch is cut. The next regular release will then use the same format as trunk. Wait for any [prepared release](#recovering-from-a-partial-npm-publish) to finish before changing formats.

When preparing a regular or standalone bugfix release, the release tool compares each package it will version with trunk. If the changelog formats differ, it stops before changing versions or pushing the local sync to `wp/latest`.

If the check stops a release, update the source branch (`release/X.Y` for a regular release or `wp/latest` for a standalone fix). For a package that has switched to fragments on trunk, follow these steps. If the branch predates the tooling, bring over the tooling and release integration first.

1. Check that the source branch and trunk have the same published history. Bring over the package's project configuration, shared template, published files and generated changelog from trunk. Keep the existing configuration for other packages.
2. Match each pending note on the source branch to the exact fragment on trunk, including its filename. Copy only those fragments. Leave later changes on trunk. For a release-only fix, create a fragment on the source branch.
3. Run `npm run changelog:preview -- <package-name>` and `npm run lint:changelogs` on the source branch. Check that every note intended for this release appears once. Commit the changes and retry the release.

If an older run has already published and the backport conflicts on a migrated changelog, **do not publish again**. Complete the backport manually. Apply the published changelog commit on trunk. For each affected package, copy only the shipped version section, including its heading and date, into `.changes/<package-name>/<version>.md`. Remove only the fragments included in that release. Run `npm exec --workspace @wordpress/changelog-tools --no -- changie merge`, check the remaining notes and run changelog lint. Stage the generated changelog, version file and fragment deletions, finish the cherry-pick, then apply the published version commit. For a regular release, also verify both commits reached the plugin release branch. Verify the [prepared release](#recovering-from-a-partial-npm-publish) before cleaning up its state.

### Recovering from a partial npm publish

If npm publishing fails part-way through, do not assume every target package version is still unpublished. Some expected versions may already exist on npm while the release branch, package tags, or dist-tags still need recovery.

Before restarting any mutating step, inspect the npm registry state for the packages listed in the failed job. Do not infer the remaining work from the package where the job stopped; retries or manual recovery attempts can leave a non-contiguous set of package versions published.

First, re-run the failed workflow with the same release type. Before it prepares another release, the release tool looks for the commit and package tags saved by the failed run. If it finds them, it checks out that exact commit and resumes publication, Git metadata, or finalization from the last verified state.

Prepared state is stored under a namespace for the target release branch:

-   `latest` and `bugfix`: `refs/npm-release/wp-latest/*`
-   `next`: `refs/npm-release/wp-next/*`
-   WordPress `X.Y`: `refs/npm-release/wp-X.Y/*`

The release tool sends the prepared commit with the release type and, when applicable, the plugin release branch. It then uploads the package tags in batches and writes the `commit` reference last. If this reference is missing, a retry discards the incomplete recovery data and starts from the release branch.

WordPress `X.Y` releases also keep a `publish-npm-packages/wp/X.Y` branch, described in [WordPress releases](#wordpress-releases). It is not part of the prepared state: cleanup never deletes it, and you should not delete it either.

Inspect all prepared releases, or one target, without changing them:

```sh
git ls-remote --refs origin 'refs/npm-release/*'
git ls-remote --refs origin 'refs/npm-release/wp-latest/*'
```

Do not delete prepared state to bypass an unknown or incomplete release. Re-run the matching release type first. If registry, release-branch, and package-tag checks prove that the prepared release is complete or no longer needed, delete each exact ref returned by `git ls-remote` individually:

```sh
git push origin --delete '<exact-ref-from-git-ls-remote>'
```

For one package:

```sh
git rev-parse HEAD
npm view @wordpress/components@X.Y.Z version gitHead --json
npm dist-tag ls @wordpress/components
```

To inspect all package versions from the current release branch:

```sh
git rev-parse HEAD
npm exec --no -- lerna list --json --no-private | jq -r '.[] | "\(.name)@\(.version)"' | while read package_version; do
	package="${package_version%@*}"
	version="${package_version##*@}"
	echo "$package@$version"
	npm view "$package@$version" version gitHead --json || true
	npm dist-tag ls "$package"
done
```

Resume manually only when each target already on npm reports the expected version, its registry `gitHead` matches the prepared release commit printed by `git rev-parse HEAD`, and the expected dist-tag points to it. If the workflow has no prepared state to resume, continue either with [`npm exec --no -- lerna publish from-package`](https://lerna.js.org/docs/features/version-and-publish#from-package), which publishes local package versions that are not yet on npm and skips the ones that already made it, or the workflow's generated recovery command when one is printed.

When a workflow run prints branch or package-tag recovery commands after npm publishing succeeds but Git metadata publication fails, prefer those run-specific commands over starting a fresh release.

## WordPress releases

The following workflow is needed when bug or security fixes need to be backported into WordPress Core. This can happen in a few use-cases:

-   During the `beta` and `RC` periods of the WordPress release cycle when `wp/X.Y` (example `wp/5.7`) branch for the release is already present.
-   For WordPress minor releases and WordPress security releases (example `5.1.1`).

1. Check out the relevant WordPress major branch (If the minor release is `5.2.1`, check out `wp/5.2`).
2. Create a feature branch from that branch, and cherry-pick the merge commits for the needed bug fixes onto it. The cherry-picking process can be automated with the [`npm run other:cherry-pick`](/docs/contributors/code/auto-cherry-picking.md) script.
3. Create a Pull Request from this branch targeting the WordPress major branch used above.
4. Merge the Pull Request using the "Rebase and Merge" button to keep the history of the commits.

Now, the `wp/X.Y` branch is ready for publishing npm packages. In order to start the process, go to Gutenberg's GitHub repository's Actions tab, and locate the ["Publish npm packages" action](https://github.com/WordPress/gutenberg/actions/workflows/publish-npm-packages.yml). Note the blue banner that says "This workflow has a `workflow_dispatch` event trigger.", and expand the "Run workflow" dropdown on its right hand side.

![Run workflow dropdown for npm publishing](https://developer.wordpress.org/files/2023/07/image-2.png)

To publish packages to npm for the WordPress major release, select `trunk` as the branch to run the workflow from (this means that the script used to run the workflow comes from the trunk branch, though the packages themselves will published from the release branch as long as the correct "Release type" is selected below), then select `wp` from the "Release type" dropdown and enter `X.Y` (example `5.2`) in the "WordPress major release" input field. Finally, press the green "Run workflow" button. It triggers the npm publishing job, and this needs to be approved by a Gutenberg Core team member. Locate the ["Publish npm packages" action](https://github.com/WordPress/gutenberg/actions/workflows/publish-npm-packages.yml) for the current publishing, and have it [approved](https://docs.github.com/en/actions/how-tos/managing-workflow-runs-and-deployments/managing-deployments/reviewing-deployments#approving-or-rejecting-a-job).

For WordPress `X.Y` releases, the tool first pushes the prepared version commit to the protected `publish-npm-packages/wp/X.Y` branch. The workflow uses an app token with permission to update workflow files because [GitHub can time out when it checks changes on older branches](https://github.com/WordPress/gutenberg/pull/88463). The staging branch stays in place between releases. After a completed release it points at the released version commit, which `wp/X.Y` also contains. After an unfinished one it may hold a version commit that `wp/X.Y` never received, which the next release replaces.

For the record, the manual process would look like the following:

1. Check out the WordPress branch used before (example `wp/5.2`).
2. `git pull`.
3. Install npm dependencies with `npm ci`.
4. Run the `npm exec --no -- lerna publish patch --no-private --dist-tag wp-5.2` command (see more in [package release process]) but when asked for the version numbers to choose for each package, (assuming the package versions are written using this format `major.minor.patch`) make sure to bump only the `patch` version number. For example, if the last published package version for this WordPress branch was `5.6.0`, choose `5.6.1` as a version.

**Note:** For WordPress `5.0` and WordPress `5.1`, a different release process was used. This means that when choosing npm package versions targeting these two releases, you won't be able to use the next `patch` version number as it may have been already used. You should use the "metadata" modifier for these. For example, if the last published package version for this WordPress branch was `5.6.1`, choose `5.6.1+patch.1` as a version.

1. Optionally update the `CHANGELOG.md` files of the published packages with the new released versions and commit to the corresponding branch (Example `wp/5.2`).
2. Cherry-pick the CHANGELOG update commits, if any, into the `trunk` branch of Gutenberg.

Now, the npm packages should be ready and a patch can be created and committed into the corresponding WordPress SVN branch.

## Standalone bugfix package releases

### Backporting package changelog entries

For a regular npm release, the release tool backports the changelog and version commits to trunk and the plugin release branch. A standalone fix goes back to trunk only. New fragments on trunk stay pending.

If a standalone fix ships after the plugin branch is cut and before its regular npm release, check whether the plugin branch includes the fix. Bring over any missing code, then cherry-pick the fix's changelog and version commits from trunk, in that order. Verify that the published note appears once and its fragment is gone before starting or retrying the regular release.

When a release includes a package that uses fragments, the tool checks whether Git can apply the changelog commit to each destination. It keeps the sync and changelog commits local during preparation. Before publishing, the tool saves the [prepared release](#recovering-from-a-partial-npm-publish) for retries. It updates `wp/latest` only after it verifies publication on npm.

If installation, versioning or authentication fails before the tool saves the release, retry from a fresh checkout. The remote still contains the pending notes. When you use `--repository-path`, the tool stops if the local release branch differs from the remote or the checkout has uncommitted changes. Save any local work before switching checkouts.

The backport check requires [Git 2.40](https://github.com/git/git/blob/v2.40.0/Documentation/RelNotes/2.40.0.txt) or later for `git merge-tree --merge-base`. For a manual check, fetch the destination branches. With the local changelog commit at `HEAD`, run `git merge-tree --write-tree --merge-base=HEAD^ origin/trunk HEAD`. For a regular release, repeat the command with `origin/release/X.Y` in place of `origin/trunk`. Continue only if each command exits successfully.

If the check reports a conflict, keep the same filename and contents for a note on both branches. For a correction that belongs in this release, apply it to the release source and trunk. Put a later change in a separate fragment on trunk. Retry the release from a fresh checkout after resolving the conflict.

The check uses the branches as they stood during preparation. A later edit can still conflict. Avoid editing, moving or deleting a fragment on trunk once the release branch includes it.

If a backport reports a modify/delete conflict on a fragment after npm publication, save the correction and identify the version that shipped. Restore the original fragment on the affected branch from the release cut. Keep any separate, unreleased change in a new fragment. Re-run the same workflow using the [prepared release](#recovering-from-a-partial-npm-publish). It checks the published versions and resumes the backport. Do not start a new release. Apply wording corrections to the published version file after the backport, run `npm exec --workspace @wordpress/changelog-tools --no -- changie merge`, and commit the corrected file and generated changelog.

If the target will publish a package back to trunk, first check [Migrating between package releases](#migrating-between-package-releases). For other targets that need a changelog entry and still use manual changelogs, copy the rendered entry into that branch's package `CHANGELOG.md` under the appropriate `Unreleased` subsection. On the source branch, run `npm run changelog:preview -- -p <package-name>` (for example, `npm run changelog:preview -- -p ui`) to render pending entries; for an already-released entry, copy it from the source branch's package `CHANGELOG.md` instead. Keep the category and description. Add the source PR link if the preview omits it. Exclude the corresponding `.changes/unreleased/` fragment from the backport. Whether a package uses fragments is determined by the target branch's `.changie.yaml` `projects` list, not the source branch's configuration. This does not add a package-changelog requirement to Gutenberg plugin or WordPress Core backports.

### Publishing a standalone bugfix

The following workflow is needed when packages require bug fixes or security releases to be published to _npm_ outside of a regular release cycle.

Note: Both the `trunk` and `wp/latest` branches are restricted and can only be _pushed_ to by the Gutenberg Core team.

Identify the commit hashes from the pull requests that need to be ported from the repo `trunk` branch to `wp/latest`

The `wp/latest` branch now needs to be prepared to release and publish the packages to _npm_.

Open a terminal and perform the following steps:

1. `git checkout trunk`
2. `git pull`
3. `git checkout wp/latest`
4. `git pull`

Before porting commits check that the `wp/latest` branch does not have any outstanding packages waiting to be published:

1. `git checkout wp/latest`
2. `npm ci`
3. `npm exec --no -- lerna updated`

Now _cherry-pick_ the commits from `trunk` to `wp/latest`, use `-m 1 commithash` if the commit was a pull request merge commit:

1. `git cherry-pick -m 1 cb150a2`
2. `git push`

Check which packages will ship the fix. For a package that uses fragments, verify that `wp/latest` includes the same fragment as trunk and check `npm run changelog:preview -- <package-name>`. For other packages, check the pending entries in `CHANGELOG.md`.

1. `git checkout wp/latest`
2. `npm ci`
3. `npm exec --no -- lerna updated`
   Example:

   ```shell
   npm exec --no -- lerna updated
   @wordpress/e2e-tests
   @wordpress/jest-preset-default
   @wordpress/scripts
   lerna success found 3 packages ready to publish
   ```

Check the versions listed in the current `CHANGELOG.md` file, looking through the commit history of a package e.g [@wordpress/scripts](https://github.com/WordPress/gutenberg/commits/HEAD/packages/scripts) and look out for _"chore(release): publish"_ and _"Update changelogs"_ commits to determine recent version bumps, then looking at the commits since the most recent release should aid with discovering what changes have occurred since the last release.

To correct a released note in a generated changelog, edit its version file under `.changes/<package-name>/` and run `npm exec --workspace @wordpress/changelog-tools --no -- changie merge`.

Now, the `wp/latest` branch is ready for publishing npm packages. In order to start the process, go to Gutenberg's GitHub repository's Actions tab, and locate the ["Publish npm packages" action](https://github.com/WordPress/gutenberg/actions/workflows/publish-npm-packages.yml). Note the blue banner that says "This workflow has a `workflow_dispatch` event trigger.", and expand the "Run workflow" dropdown on its right hand side.

![Run workflow dropdown for npm publishing](https://developer.wordpress.org/files/2023/07/image-6.png)

To publish packages to npm with bugfixes, select `bugfix` from the "Release type" dropdown and leave empty "WordPress major release" input field. Finally, press the green "Run workflow" button. It triggers the npm publishing job, and this needs to be approved by a Gutenberg Core team member. Locate the ["Publish npm packages" action](https://github.com/WordPress/gutenberg/actions/workflows/publish-npm-packages.yml) for the current publishing, and have it [approved](https://docs.github.com/en/actions/how-tos/managing-workflow-runs-and-deployments/managing-deployments/reviewing-deployments#approving-or-rejecting-a-job).

Behind the scenes, the rest of the process is automated with `npm exec --no release-cli -- npm-bugfix` command. For the record, the manual process would look very close to the following steps:

1. Check out the `wp/latest` branch.
2. Update the changelogs of the packages with the new publish version calculated and commit to the `wp/latest` branch. For Changie packages, [prepare the PR links](#preparing-pr-links) and batch using `npm exec --workspace @wordpress/changelog-tools --no -- changie batch <version> --project <package-name>` and `npm exec --workspace @wordpress/changelog-tools --no -- changie merge`; for other packages, edit `CHANGELOG.md` directly.
3. Log-in to npm via the console: `npm login`. Note that you should have 2FA enabled.
4. From the `wp/latest` branch, install npm dependencies with `npm ci`.
5. Run the script `npm exec --no -- lerna publish --no-private`.
    - When asked for the version numbers to choose for each package pick the values of the updated CHANGELOG files.
    - You'll be asked for your One-Time Password (OTP) a couple of times. This is the code from the 2FA authenticator app you use. Depending on how many packages are to be released you may be asked for more than one OTP, as they tend to expire before all packages are released.
    - If the publishing process ends up incomplete (perhaps because it timed-out or a bad OTP was introduced), inspect npm state before resuming with [`npm exec --no -- lerna publish from-package`](https://lerna.js.org/docs/features/version-and-publish#from-package). See [Recovering from a partial npm publish](#recovering-from-a-partial-npm-publish).
6. Finally, now that the npm packages are published, cherry-pick the commits created by lerna ("Publish") and the changelog/version updates into the `trunk` branch of Gutenberg.

## Development releases

As noted in the [Synchronizing Gutenberg Plugin](#synchronizing-the-gutenberg-plugin) section, packages publishing happens every two weeks from the `wp/latest` branch. It's also possible to use the development release to test the upcoming changes present in the `trunk` branch at any time. We are taking advantage of [package distribution tags](https://docs.npmjs.com/cli/v7/commands/npm-dist-tag) that make it possible to consume the future version of the codebase according to npm guidelines:

> By default, the `latest` tag is used by npm to identify the current version of a package, and `npm install <pkg>` (without any `@<version>` or `@<tag>` specifier) installs the `latest` tag. Typically, projects only use the `latest` tag for stable release versions, and use other tags for unstable versions such as prereleases.

In our case, we use the `next` distribution tag for code. Developers that want to install such a version of the package need to type:

```bash
npm install @wordpress/components@next
```

In order to start the publishing process for development version of npm packages, go to Gutenberg's GitHub repository's Actions tab, and locate the ["Publish npm packages" action](https://github.com/WordPress/gutenberg/actions/workflows/publish-npm-packages.yml). Note the blue banner that says "This workflow has a `workflow_dispatch` event trigger.", and expand the "Run workflow" dropdown on its right hand side.

![Run workflow dropdown for npm publishing](https://developer.wordpress.org/files/2023/07/image-4.png)

To publish development packages to npm, select `development` from the "Release type" dropdown and leave empty "WordPress major release" input field. Finally, press the green "Run workflow" button. It triggers the npm publishing job, and this needs to be approved by a Gutenberg Core team member. Locate the ["Publish npm packages" action](https://github.com/WordPress/gutenberg/actions/workflows/publish-npm-packages.yml) for the current publishing, and have it [approved](https://docs.github.com/en/actions/how-tos/managing-workflow-runs-and-deployments/managing-deployments/reviewing-deployments#approving-or-rejecting-a-job).

Behind the scenes, the release process is fully automated via `npm exec --no release-cli -- npm-next` command. It ensures
the `wp/next` branch is synchronized with the latest release branch (`release/X.Y`) created for the Gutenberg plugin. To avoid version collisions, development releases include a timestamp, for example, `@wordpress/block-editor@5.2.10-next.v.202607130915.0`.

[package release process]: https://github.com/WordPress/gutenberg/blob/HEAD/packages/README.md#releasing-packages
