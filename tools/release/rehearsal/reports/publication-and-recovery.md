# Publication and recovery

The replacement publishes only missing versions named by the prepared commit and its annotated package tags. The production workflow still uses Lerna. These tests used a loopback npm registry, test credentials and a separate bare Git remote for each case. The runner started each retry from a fresh clone, including the retries after the fixture had accepted ten uploads from Lerna.

## Results

The table counts accepted uploads. A rejected upload does not count. A lost response counts once when the registry stored the archive. Every completed publication had the expected set of package tags, the prepared commit on the publishing branch, public access, matching `gitHead` and the route's dist-tag on every upload. The final checks found no prepared refs. The stable and bugfix backport trees matched the Lerna reference.

| Case | Prepared commit | Initial uploads | Further uploads | Result |
| --- | --- | ---: | ---: | --- |
| `lerna-bugfix` | `74ca50d7b82` | 10 | 53 | Recovered the Lerna release and backported to trunk. |
| `lerna-next` | `2a87ab600ef` | 10 | 110 | Recovered the Lerna release on `wp/next`. |
| `bugfix` | `74ca50d7b82` | 10 | 53 | Resumed after the branch, tags and cleanup pushes failed in turn. |
| `next` | `2a87ab600ef` | 10 | 110 | Completed the release from the saved replacement record. |
| `stable` | `7d66ba67f8d` | 120 | 0 | Recovered a rejected trunk push and backported to trunk and `release/24.6`. |
| `wp-7.2` | `2ffd9c80e1c` | 118 | 0 | Updated the publishing branch and retained the staging branch. |
| `wp-7.1` | `2d689d4f6d5` | 121 | 0 | Updated the publishing branch and retained the staging branch. |
| `wp-7.1` newer input | `cc4242d7fdc` | 60 | 0 | Published only the prepared set. |
| `cancel` | `74ca50d7b82` | 0 | 0 | After rejection of the first upload, checked all 63 versions and removed the 67 prepared refs. |
| `empty` | None | 0 | 0 | No registry requests or pushes. |
| `legacy-cleanup` | `74ca50d7b82` | 0 | 0 | Removed the 65 saved Lerna refs left by the earlier failed retry. No registry requests or changes to public refs. |

For both replacement partial releases, the registry accepted upload six and closed the connection without responding. The publisher queried that package before the next upload. The registry then rejected further uploads after accepting ten. All four partial releases refused cancellation and kept the saved refs unchanged. The publisher sent each version once.

On the bugfix retry the fixture rejected the version commit push after npm publication finished. The next checkout pushed the branch but the remote rejected the tags. A third checkout published the tags and backported both commits, then the remote rejected deletion of the prepared refs. The final checkout removed those refs with no npm requests, even after the fixture removed a dist-tag. The stable retry also made no npm requests.

The earlier [Lerna cleanup retry](lerna-baseline/README.md#results) conflicted while applying the changelog again. The replacement checks for a cherry-pick source or an equivalent patch, then verifies the prepared versions at the destination. The `legacy-cleanup` case uses the saved unmarked backports. The release tests also check reverted backports with and without a source marker, a removed manifest, incomplete saved tags, conflicting public refs, authentication, lookup and identity errors, cancellation after a Lerna upload outside the saved set, a missing executable in the last package and a changed archive digest. See the independent Lerna cleanup fix at <https://github.com/WordPress/gutenberg/pull/88603>.

The newer WordPress 7.1 Lerna run uploaded 61 versions outside the prepared set when the old snapshot lacked those versions. On the refreshed snapshot both tools uploaded 60. The replacement gets the list from the prepared release before querying the registry. A separate test uses an unpublished third package to check that it never joins a two-package release.

## Development install flags

Both forms of `npm ci` installed the dependencies and ran the lifecycle scripts on each of `2a87ab600ef` and `014bc2f792a`. All four installs left tracked files unchanged. These lockfiles did not require `--legacy-peer-deps` in the tested environment. Preparation records the install arguments for the replacement to reuse. A Lerna development release has no such record, so the publisher uses the route's existing `--legacy-peer-deps` setting.

## Reproduce

Use the [Lerna baseline](lerna-baseline/README.md#reproduce) and the [newer source inputs](version-preparation.md#reproduce). Keep the complete run directories, including Git objects, the installed CLI, the Git wrapper and the recorded toolchain. The runs used Node.js 24.20.0 and npm 11.21.3. The baseline clock was 2026-12-09 13:00 UTC, the stable replay used 2026-12-02 16:23 UTC and the newer run used 2026-12-14 17:00 UTC. The refreshed registry snapshot had 3,710 files and listing SHA-256 `ad6ba2c600f5269209657c12595298786f5d96ef52d69e34c2137bccc1ffa8eb`. Snapshot reads are offline.

Use an installed publisher checkout at the testing-only commit. The integrated implementation is <https://github.com/WordPress/gutenberg/commit/a66a383a58af43836a810738d3d98259d9b98993>. The long runs started during development. The final tests cover the subsequent temporary directory fix and destination version checks. The interrupted Lerna cleanup was also replayed after the destination check was added. The first command below runs all the baseline scenarios. To limit it to one or more cases, append the case names in the table. The two Lerna cases start the reference CLI with the recorded toolchain. The other publication cases replay preparation after source sync and check the commit ID against the reference before calling the publisher.

```sh
root="${TMPDIR:-/tmp}/gutenberg-npm-release-rehearsal"
baseline="$root/runs/lerna-baseline-replay"
newer="$root/runs/newer-inputs"
node tools/release/rehearsal/rehearse-publication.mts . "$baseline" "$root/snapshot"
node tools/release/rehearsal/rehearse-publication.mts . "$newer" "$root/snapshot" wp-7.1
node tools/release/rehearsal/resume-installs.mts "$baseline" "$root/snapshot"
node tools/release/rehearsal/resume-installs.mts "$newer" "$root/snapshot"
npm run test:unit -- tools/release/test/publish-packages.test.mts --testTimeout=60000
```

Each case prints the path to its log, request and push records, and final state directory. See [archive comparisons and consumer checks](packing.md) for the file and manifest differences and [WordPress package selection](wp-package-selection.md) for the limitations of using Git tags to decide which packages need a release.
