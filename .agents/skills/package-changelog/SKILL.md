---
name: package-changelog
description: Use when adding, consolidating, or reviewing changelog entries for Gutenberg packages across both Changie fragments and traditional CHANGELOG.md files. Triggered when the user asks to add or prepare changelogs for a PR/branch, or when preparing final PR submission once the code is ready for review.
---

# Package changelogs

Guidance and best practices for creating and maintaining package changelog entries.

## When to add changelog entries

- **Only when work is complete**: Do not generate changelog entries early in task exploration or while code is actively evolving. Wait until implementation is stabilized and ready for review or PR submission.
- **PR numbers**: You can add a Changie fragment before a PR exists. For a manual changelog, wait until you know the PR number. Never guess a PR number.
- Write one note for each distinct effect on consumers in each affected package. Omit incidental changes.
- **Verify consumer impact**: Purely internal refactors, test additions, or documentation do not strictly require changelog entries unless requested or impactful to package consumers.

## Discovering the package format

Do not assume which workflow a package uses:

1. **Check if the package uses Changie fragments**:
   - Inspect `.changie.yaml` at the repository root under `projects`.
   - Check if the target package's changelog path (e.g. `changelog: packages/<pkg>/CHANGELOG.md`) is listed.
   - If listed: the package uses **Changie fragments**.
   - If not listed: the package uses **traditional `CHANGELOG.md`** files.

2. **Discover valid `<Kind>` categories**:
   - Read `kinds` in `.changie.yaml` to inspect the allowed `label` values.
   - The category must match one of the configured `label` strings exactly.
   - **Do not invent custom kinds.** Always pick an exact label defined in `.changie.yaml`.

## Creating entries

### For packages using Changie fragments

Do not edit `packages/<package>/CHANGELOG.md` directly.

Create a fragment using non-interactive flags:
```bash
npm run changelog:add -- -j <package> -k "<Kind>" -b "<Description>" --interactive=false
```

Release preparation adds the PR link. To specify a known PR, add `-m "PR=<PR>"` or set `custom.PR` in the fragment. Leave it out when the PR is unknown. If you add explicit links to a new note, include the current PR.

Use `-j ui,components` when the kind and description apply to both packages. Use separate commands when they differ. For a PR that also affects manual packages, edit those packages' changelogs as described below.

Or write a fragment file directly at `.changes/unreleased/<package>__<kind>__<random>.yaml`, using a lowercase hyphenated kind and a fresh 12-character random hexadecimal suffix (`crypto.randomUUID().replaceAll( '-', '' ).slice( 0, 12 )` in Node.js):
```yaml
project: <package>
kind: <Kind>
body: <Description>
time: '<ISO-Timestamp>'
```

Use a fresh random suffix for each entry, including entries sharing the same PR, package, and kind. Existing fragments with older filename formats remain valid.

### For packages using traditional CHANGELOG.md

Add the entry under `## Unreleased` under the matching `### <Kind>` subheading in `packages/<package>/CHANGELOG.md`:
```markdown
-   <Description> ([#<PR>](https://github.com/WordPress/gutenberg/pull/<PR>)).
```

Keep entries in a subsection on consecutive lines without blank lines between bullets.

## Modifying or removing existing entries

When updating an entry based on review feedback, revisions, or implementation changes:

### For Changie packages

- Find the note in the branch diff under `.changes/unreleased/` by package and description. Filenames do not need a PR number. Update the existing note during review.
- Once a release branch includes the note, leave that fragment intact on trunk. Give later changes their own fragments. For a correction to the release, follow [Backporting package changelog entries](../../../docs/contributors/code/release/package-release-and-core-updates.md#backporting-package-changelog-entries).
- To credit multiple PRs for one change, put earlier numbers in `custom.RelatedPRs` as a quoted string such as `'12345,12346'` and keep the last number in `custom.PR`. Omit the links from `body`.
- **Edit the YAML file directly**:
  - Update `body` to refine or expand the description.
  - Update `kind` if reclassifying the change (must match an exact `label` from `.changie.yaml`).
- **To remove an entry**: Delete the fragment file directly from `.changes/unreleased/`.
- **Do not edit `packages/<package>/CHANGELOG.md` directly**.

### For traditional packages

- Locate the entry citing `[#<PR>](...)` under `## Unreleased` in `packages/<package>/CHANGELOG.md`.
- Edit the bullet line in place, or move it under the appropriate `### <Kind>` subheading if reclassifying.
- If removing an entry, delete the bullet line. Ensure no blank lines remain between remaining bullets in that subsection.

## Verification

- Preview Changie entries:
  ```bash
  npm run changelog:preview -- -p <package>
  ```
- Validate all notes with `npm run lint:changelogs`.
- For manual changelogs only, check that the entry cites the PR.
  ```bash
  npm run lint:changelogs -- --require-pr="<PR>" packages/<package>/CHANGELOG.md
  ```
