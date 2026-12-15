# npm release rehearsal: lerna-combined-e1bab39-20261214-2057

CLI under test: `aaf68940aa3d8e760f0a209ba2a59e7fba81ec9e` (Merge commit 'e03a85ec2c6' into rehearsal/combined-cli-20261214).

## Inputs

| Input | Value |
| --- | --- |
| Fixed UTC time | 2026-12-09T13:00:00Z |
| Source repository tags | 29635 (list SHA-256 `0cefa0e7c2e3155344350ffee2dbb1b136d64a80efa9be9724c62242ab99b514`) |
| `trunk` | `a25c92d39f5e459c9fe3a2cc6afeef2fa7c6f8e1` |
| `wp/next` | `7fc9f6676debc888d2f071d17cb71837040d4b48` |
| `wp/latest` | `7f19202f61aeba8f4bdce892a1a0df485ad76e2b` |
| `wp/7.2` | `616b106293ce00eda335743991c001e58e8f3db3` |
| `wp/7.1` | `3ba7801b3f207f8a286a44fcd837227568f157e4` |
| `release/24.6` | `1f308de991d91e4491d6d94285d9a38b1aa52578` |
| Node.js | v24.20.0 (node-v24.20.0-darwin-arm64.tar.gz, SHA-256 `40e5607e5ecb3db9192723776da2d75d966260fc74a7a9e731c1bd67dda96bc8`) |
| npm | 11.21.3 (installed as `npm@^11.18.0`) |
| Git | git version 2.54.0 (Apple Git-157) |
| Platform | darwin-arm64 |
| Registry | <http://127.0.0.1:48730/> |
| Snapshot | `<root>/snapshot`: 3710 files, SHA-256 of listing `14c93878263fbb2849ecc4d58ace851d299cd1bb6fcf2b197fccec03d14a1e95` |

Every CLI step runs `node --import freeze-clock.mts tools/release/cli.js <route args> --ci --repository-path <publishing checkout>` in the CLI checkout, with the Node.js and npm above first on `PATH`, an empty `HOME`, `NPM_CONFIG_USERCONFIG` and `NODE_AUTH_TOKEN` as actions/setup-node sets them for the fixture registry, and a `git` wrapper that sets `GIT_AUTHOR_DATE` and `GIT_COMMITTER_DATE` to the fixed time of the scenario. `run.json` lists every command with its exit status.

## Summary

| Scenario | Steps (exit status) | Uploads | Package tags | Checks | Duration |
| --- | --- | ---: | ---: | --- | ---: |
| development | 0 | 120 | 120 | 8 passed | 4.6 min |
| stable | 0 | 120 | 120 | 12 passed | 5.4 min |
| bugfix | 0 | 63 | 63 | 9 passed | 4.4 min |
| wp-7.2 | 0 | 118 | 118 | 8 passed | 4.3 min |
| wp-7.1 | 0 | 121 | 121 | 8 passed | 3.8 min |
| already-tagged-head | 0 | 0 | 0 | 6 passed | 1.0 min |
| no-reachable-tag | 0 | 120 | 120 | 10 passed | 4.1 min |
| partial-publish-resume | 1, 0 | 63 | 63 | 13 passed | 8.0 min |
| development-partial-publish-resume | 1, 0 | 120 | 120 | 12 passed | 8.7 min |
| lost-response | 0, skipped | 63 | 63 | 11 passed | 5.4 min |
| git-metadata-branch | 1, 0 | 63 | 63 | 11 passed | 5.1 min |
| git-metadata-tags | 1, 0 | 63 | 63 | 11 passed | 5.1 min |
| interrupted-backport | 1, 0 | 120 | 120 | 12 passed | 5.4 min |
| interrupted-cleanup | 1, 1 | 63 | 63 | 1 of 3 failed | 4.7 min |
| identity-conflict | 1 | 0 | 0 | 4 passed | 1.3 min |
| cancel-before-upload | not run | | | The Lerna-based CLI has no cancel command. Prepared refs can only be deleted by hand. | |

## development

Development release from trunk to `wp/next` with the `next` dist-tag.

| Step | Expected | Exit | Uploads | Rejected pushes | Duration |
| --- | --- | ---: | ---: | ---: | ---: |
| 1. release | success | 0 | 120 | 0 | 4.3 min |

### development: checks

- Pass: step 1 ends in success
- Pass: all package tags point to one version commit
- Pass: every uploaded version has a pushed package tag
- Pass: every pushed package tag has an uploaded version
- Pass: every upload records the version commit as gitHead
- Pass: the next dist-tag points at every uploaded version
- Pass: wp/next contains the version commit
- Pass: no prepared release refs remain

### development: Git

Version commits: `2a87ab600ef5c5fb95f6df5ae7b781b7c838fbca`. Package tags created: 120 (120 annotated).

- `wp/next`: `c788f318df1f` Merge changes published in the Gutenberg plugin "trunk" branch (11582 files); `abce9d532247` Update changelog files (84 files); `2a87ab600ef5` chore(release): publish (121 files)

### development: registry

Uploads: 120. Requests: POST 200 ×2, GET 200 ×2497, GET 404 ×14, PUT 201 publish ×120.

<details><summary>Uploaded versions</summary>

| Package | Version | gitHead | Files | Unpacked bytes |
| --- | --- | --- | ---: | ---: |
| @wordpress/asset-loader | 2.3.1-next.v.202612091300.0 | `2a87ab600ef5` | 10 | 93043 |
| @wordpress/autop | 5.3.1-next.v.202612091300.0 | `2a87ab600ef5` | 9 | 102494 |
| @wordpress/blob | 5.3.1-next.v.202612091300.0 | `2a87ab600ef5` | 9 | 55327 |
| @wordpress/dependency-extraction-webpack-plugin | 8.0.1-next.v.202612091300.0 | `2a87ab600ef5` | 6 | 79229 |
| @wordpress/block-serialization-spec-parser | 6.4.1-next.v.202612091300.0 | `2a87ab600ef5` | 12 | 172012 |
| @wordpress/e2e-test-utils-playwright | 3.4.1-next.v.202612091300.0 | `2a87ab600ef5` | 243 | 327657 |
| @wordpress/babel-plugin-import-jsx-pragma | 6.3.1-next.v.202612091300.0 | `2a87ab600ef5` | 4 | 45005 |
| @wordpress/create-block-tutorial-template | 5.3.1-next.v.202612091300.0 | `2a87ab600ef5` | 11 | 55693 |
| @wordpress/create-block | 5.3.2-next.v.202612091300.0 | `2a87ab600ef5` | 37 | 100735 |
| @wordpress/env | 12.3.2-next.v.202612091300.0 | `2a87ab600ef5` | 85 | 473072 |
| @wordpress/docgen | 4.2.1-next.v.202612091300.0 | `2a87ab600ef5` | 18 | 92421 |
| @wordpress/design-system-mcp | 0.18.2-next.v.202612091300.0 | `2a87ab600ef5` | 55 | 117076 |
| @wordpress/dom-ready | 5.3.1-next.v.202612091300.0 | `2a87ab600ef5` | 9 | 43456 |
| @wordpress/babel-plugin-makepot | 7.3.1-next.v.202612091300.0 | `2a87ab600ef5` | 4 | 49983 |
| @wordpress/html-entities | 5.3.1-next.v.202612091300.0 | `2a87ab600ef5` | 11 | 51467 |
| @wordpress/interactivity | 8.3.1-next.v.202612091300.0 | `2a87ab600ef5` | 157 | 612538 |
| @wordpress/is-shallow-equal | 6.3.1-next.v.202612091300.0 | `2a87ab600ef5` | 24 | 63633 |
| @wordpress/kebab-case | 2.3.1-next.v.202612091300.0 | `2a87ab600ef5` | 11 | 49299 |
| @wordpress/latex-to-mathml | 2.3.1-next.v.202612091300.0 | `2a87ab600ef5` | 18 | 53864 |
| @wordpress/npm-package-json-lint-config | 6.3.1-next.v.202612091300.0 | `2a87ab600ef5` | 4 | 42738 |
| @wordpress/hooks | 5.3.1-next.v.202612091300.0 | `2a87ab600ef5` | 86 | 194121 |
| @wordpress/base-styles | 15.3.1-next.v.202612091300.0 | `2a87ab600ef5` | 19 | 118743 |
| @wordpress/prettier-config | 5.3.1-next.v.202612091300.0 | `2a87ab600ef5` | 4 | 39813 |
| @wordpress/priority-queue | 4.3.1-next.v.202612091300.0 | `2a87ab600ef5` | 23 | 79205 |
| @wordpress/private-apis | 3.3.1-next.v.202612091300.0 | `2a87ab600ef5` | 16 | 90117 |
| @wordpress/react-inert-value | 2.3.1-next.v.202612091300.0 | `2a87ab600ef5` | 11 | 48340 |
| @wordpress/readable-js-assets-webpack-plugin | 4.3.1-next.v.202612091300.0 | `2a87ab600ef5` | 4 | 40781 |
| @wordpress/redux-routine | 6.3.1-next.v.202612091300.0 | `2a87ab600ef5` | 40 | 82316 |
| @wordpress/shortcode | 5.3.1-next.v.202612091300.0 | `2a87ab600ef5` | 16 | 115066 |
| @wordpress/postcss-themes | 7.3.1-next.v.202612091300.0 | `2a87ab600ef5` | 4 | 40463 |
| @wordpress/browserslist-config | 7.3.1-next.v.202612091300.0 | `2a87ab600ef5` | 4 | 39415 |
| @wordpress/style-runtime | 0.17.1-next.v.202612091300.0 | `2a87ab600ef5` | 10 | 67279 |
| @wordpress/token-list | 4.3.1-next.v.202612091300.0 | `2a87ab600ef5` | 11 | 82206 |
| @wordpress/url | 5.4.1-next.v.202612091300.0 | `2a87ab600ef5` | 214 | 341706 |
| @wordpress/warning | 4.3.1-next.v.202612091300.0 | `2a87ab600ef5` | 19 | 50975 |
| @wordpress/wordcount | 5.3.1-next.v.202612091300.0 | `2a87ab600ef5` | 86 | 115267 |
| @wordpress/worker-threads | 2.3.1-next.v.202612091300.0 | `2a87ab600ef5` | 32 | 118839 |
| @wordpress/block-serialization-default-parser | 6.3.1-next.v.202612091300.0 | `2a87ab600ef5` | 9 | 121311 |
| @wordpress/undo-manager | 2.3.1-next.v.202612091300.0 | `2a87ab600ef5` | 16 | 76432 |
| @wordpress/style-engine | 3.3.1-next.v.202612091300.0 | `2a87ab600ef5` | 142 | 331733 |
| @wordpress/create-block-interactive-template | 3.3.1-next.v.202612091300.0 | `2a87ab600ef5` | 22 | 63781 |
| @wordpress/i18n | 7.3.1-next.v.202612091300.0 | `2a87ab600ef5` | 39 | 178117 |
| @wordpress/route | 0.27.1-next.v.202612091300.0 | `2a87ab600ef5` | 24 | 56745 |
| @wordpress/postcss-plugins-preset | 6.3.1-next.v.202612091300.0 | `2a87ab600ef5` | 4 | 38836 |
| @wordpress/babel-preset-default | 10.3.1-next.v.202612091300.0 | `2a87ab600ef5` | 9 | 160579 |
| @wordpress/video-conversion | 0.12.1-next.v.202612091300.0 | `2a87ab600ef5` | 33 | 2784920 |
| @wordpress/deprecated | 5.3.1-next.v.202612091300.0 | `2a87ab600ef5` | 9 | 55025 |
| @wordpress/escape-html | 4.3.1-next.v.202612091300.0 | `2a87ab600ef5` | 15 | 66186 |
| @wordpress/vips | 5.3.2-next.v.202612091300.0 | `2a87ab600ef5` | 54 | 94935312 |
| @wordpress/a11y | 5.3.1-next.v.202612091300.0 | `2a87ab600ef5` | 45 | 78157 |
| @wordpress/api-fetch | 8.4.1-next.v.202612091300.0 | `2a87ab600ef5` | 102 | 243561 |
| @wordpress/keycodes | 5.3.2-next.v.202612091300.0 | `2a87ab600ef5` | 21 | 126797 |
| @wordpress/date | 6.3.1-next.v.202612091300.0 | `2a87ab600ef5` | 16 | 168270 |
| @wordpress/dom | 5.4.1-next.v.202612091300.0 | `2a87ab600ef5` | 364 | 596560 |
| @wordpress/element | 10.3.1-next.v.202612091300.0 | `2a87ab600ef5` | 68 | 353174 |
| @wordpress/interactivity-router | 3.3.1-next.v.202612091300.0 | `2a87ab600ef5` | 91 | 662255 |
| @wordpress/sync | 3.3.1-next.v.202612091300.0 | `2a87ab600ef5` | 155 | 1020443 |
| @wordpress/preferences-persistence | 3.3.1-next.v.202612091300.0 | `2a87ab600ef5` | 132 | 280509 |
| @wordpress/primitives | 5.3.1-next.v.202612091300.0 | `2a87ab600ef5` | 45 | 70417 |
| @wordpress/compose | 9.3.2-next.v.202612091300.0 | `2a87ab600ef5` | 405 | 918129 |
| @wordpress/react-i18n | 5.3.1-next.v.202612091300.0 | `2a87ab600ef5` | 10 | 63872 |
| @wordpress/e2e-tests | 11.0.1-next.v.202612091300.0 | `2a87ab600ef5` | 361 | 480271 |
| @wordpress/icons | 21.2.1-next.v.202612091300.0 | `2a87ab600ef5` | 2745 | 1934063 |
| @wordpress/router | 2.3.1-next.v.202612091300.0 | `2a87ab600ef5` | 36 | 97087 |
| @wordpress/data | 11.3.1-next.v.202612091300.0 | `2a87ab600ef5` | 291 | 1066147 |
| @wordpress/theme | 5.2.1-next.v.202612091300.0 | `2a87ab600ef5` | 80 | 602590 |
| @wordpress/data-controls | 5.3.1-next.v.202612091300.0 | `2a87ab600ef5` | 11 | 72897 |
| @wordpress/keyboard-shortcuts | 6.3.1-next.v.202612091300.0 | `2a87ab600ef5` | 69 | 195024 |
| @wordpress/rich-text | 9.0.2-next.v.202612091300.0 | `2a87ab600ef5` | 443 | 1077588 |
| @wordpress/upload-media | 0.46.1-next.v.202612091300.0 | `2a87ab600ef5` | 243 | 1608055 |
| @wordpress/abilities | 0.28.1-next.v.202612091300.0 | `2a87ab600ef5` | 72 | 325516 |
| @wordpress/viewport | 7.3.1-next.v.202612091300.0 | `2a87ab600ef5` | 68 | 107199 |
| @wordpress/nux | 11.3.1-next.v.202612091300.0 | `2a87ab600ef5` | 41 | 68787 |
| @wordpress/eslint-plugin | 30.0.1-next.v.202612091300.0 | `2a87ab600ef5` | 109 | 351806 |
| @wordpress/theme-build-tools | 1.2.1-next.v.202612091300.0 | `2a87ab600ef5` | 27 | 86163 |
| @wordpress/reusable-blocks | 7.3.1-next.v.202612091300.0 | `2a87ab600ef5` | 37 | 69461 |
| @wordpress/ui | 0.29.1-next.v.202612091300.0 | `2a87ab600ef5` | 2852 | 14104306 |
| @wordpress/annotations | 4.3.1-next.v.202612091300.0 | `2a87ab600ef5` | 70 | 159889 |
| @wordpress/blocks | 17.4.1-next.v.202612091300.0 | `2a87ab600ef5` | 511 | 2381168 |
| @wordpress/core-abilities | 0.26.1-next.v.202612091300.0 | `2a87ab600ef5` | 10 | 61954 |
| @wordpress/stylelint-config | 27.3.1-next.v.202612091300.0 | `2a87ab600ef5` | 8 | 34012 |
| @wordpress/build | 0.29.1-next.v.202612091300.0 | `2a87ab600ef5` | 37 | 299533 |
| @wordpress/grid | 0.14.1-next.v.202612091300.0 | `2a87ab600ef5` | 175 | 1174472 |
| @wordpress/global-styles-engine | 2.3.1-next.v.202612091300.0 | `2a87ab600ef5` | 218 | 1231651 |
| @wordpress/components | 45.2.1-next.v.202612091300.0 | `2a87ab600ef5` | 4117 | 16233574 |
| @wordpress/scripts | 37.4.1-next.v.202612091300.0 | `2a87ab600ef5` | 48 | 179245 |
| @wordpress/admin-ui | 3.4.1-next.v.202612091300.0 | `2a87ab600ef5` | 61 | 246160 |
| @wordpress/image-cropper | 2.3.1-next.v.202612091300.0 | `2a87ab600ef5` | 50 | 148222 |
| @wordpress/notices | 6.3.1-next.v.202612091300.0 | `2a87ab600ef5` | 114 | 290002 |
| @wordpress/preferences | 5.3.2-next.v.202612091300.0 | `2a87ab600ef5` | 141 | 209594 |
| @wordpress/server-side-render | 7.3.1-next.v.202612091300.0 | `2a87ab600ef5` | 37 | 129860 |
| @wordpress/image-editor | 0.2.1-next.v.202612091300.0 | `2a87ab600ef5` | 255 | 1516610 |
| @wordpress/dataviews | 22.3.1-next.v.202612091300.0 | `2a87ab600ef5` | 1306 | 6422052 |
| @wordpress/plugins | 8.3.1-next.v.202612091300.0 | `2a87ab600ef5` | 48 | 127010 |
| @wordpress/commands | 2.3.1-next.v.202612091300.0 | `2a87ab600ef5` | 115 | 301041 |
| @wordpress/widget-primitives | 0.13.1-next.v.202612091300.0 | `2a87ab600ef5` | 155 | 416481 |
| @wordpress/interface | 11.3.2-next.v.202612091300.0 | `2a87ab600ef5` | 174 | 366147 |
| @wordpress/core-data | 9.4.1-next.v.202612091300.0 | `2a87ab600ef5` | 906 | 4300526 |
| @wordpress/patterns | 3.3.1-next.v.202612091300.0 | `2a87ab600ef5` | 198 | 492817 |
| @wordpress/block-library | 12.4.1-next.v.202612091300.0 | `2a87ab600ef5` | 7518 | 19689591 |
| @wordpress/block-editor | 20.3.1-next.v.202612091300.0 | `2a87ab600ef5` | 5230 | 21820062 |
| @wordpress/core-commands | 2.3.1-next.v.202612091300.0 | `2a87ab600ef5` | 57 | 165842 |
| @wordpress/media-editor | 0.25.1-next.v.202612091300.0 | `2a87ab600ef5` | 243 | 974097 |
| @wordpress/media-fields | 0.26.1-next.v.202612091300.0 | `2a87ab600ef5` | 167 | 270180 |
| @wordpress/widget-dashboard | 0.14.1-next.v.202612091300.0 | `2a87ab600ef5` | 559 | 1639334 |
| @wordpress/views | 3.3.1-next.v.202612091300.0 | `2a87ab600ef5` | 57 | 193817 |
| @wordpress/list-reusable-blocks | 6.3.1-next.v.202612091300.0 | `2a87ab600ef5` | 45 | 97964 |
| @wordpress/global-styles-ui | 2.3.2-next.v.202612091300.0 | `2a87ab600ef5` | 743 | 4464652 |
| @wordpress/format-library | 6.3.2-next.v.202612091300.0 | `2a87ab600ef5` | 164 | 507270 |
| @wordpress/widgets | 5.3.1-next.v.202612091300.0 | `2a87ab600ef5` | 163 | 358308 |
| @wordpress/media-utils | 6.3.1-next.v.202612091300.0 | `2a87ab600ef5` | 216 | 850661 |
| @wordpress/customize-widgets | 6.4.1-next.v.202612091300.0 | `2a87ab600ef5` | 358 | 714209 |
| @wordpress/editor | 16.4.1-next.v.202612091300.0 | `2a87ab600ef5` | 2829 | 11173295 |
| @wordpress/edit-widgets | 7.4.1-next.v.202612091300.0 | `2a87ab600ef5` | 384 | 915646 |
| @wordpress/fields | 0.54.1-next.v.202612091300.0 | `2a87ab600ef5` | 39 | 284296 |
| @wordpress/block-directory | 6.4.1-next.v.202612091300.0 | `2a87ab600ef5` | 234 | 422332 |
| @wordpress/lazy-editor | 2.3.1-next.v.202612091300.0 | `2a87ab600ef5` | 58 | 139024 |
| @wordpress/edit-post | 9.4.1-next.v.202612091300.0 | `2a87ab600ef5` | 301 | 864704 |
| @wordpress/edit-site | 8.4.1-next.v.202612091300.0 | `2a87ab600ef5` | 983 | 2683525 |
| @wordpress/boot | 0.29.1-next.v.202612091300.0 | `2a87ab600ef5` | 197 | 625913 |

</details>

### development: consumer installs

- Pass: `@wordpress/escape-html@4.3.1-next.v.202612091300.0`: require 7 exports, import 7 exports, types `build-types` present
- Pass: `@wordpress/hooks@5.3.1-next.v.202612091300.0`: require 22 exports, import 22 exports, types `build-types` present
- Pass: `@wordpress/i18n@7.3.1-next.v.202612091300.0`: require 13 exports, import 13 exports, types `build-types` present
- Pass: `@wordpress/element@10.3.1-next.v.202612091300.0`: require 45 exports, import 45 exports, types `build-types` present

## stable

Stable release: sync `wp/latest` with the plugin release branch, minor bump, `latest` dist-tag, backports to trunk and the plugin release branch. Replays the 24.6 release from its 2026-12-02 source state and compares the commits with the real ones.

| Step | Expected | Exit | Uploads | Rejected pushes | Duration |
| --- | --- | ---: | ---: | ---: | ---: |
| 1. release | success | 0 | 120 | 0 | 5.1 min |

### stable: checks

- Pass: step 1 ends in success
- Pass: all package tags point to one version commit
- Pass: every uploaded version has a pushed package tag
- Pass: every pushed package tag has an uploaded version
- Pass: every upload records the version commit as gitHead
- Pass: the latest dist-tag points at every uploaded version
- Pass: wp/latest contains the version commit
- Pass: no prepared release refs remain
- Pass: trunk received the version commit backport
- Pass: release/24.6 received the version commit backport
- Pass: the "Update changelog files" commit has the same tree as 2c303d554f3f from the real release
- Pass: the "chore(release): publish" commit has the same tree as 7f19202f61ae from the real release

### stable: Git

Version commits: `7d66ba67f8dd1a2921c3e49727d17bd51dca732f`. Package tags created: 120 (120 annotated).

- `release/24.6`: `64feea1bf54a` Update changelog files (240 files); `4c74628f1a07` chore(release): publish (121 files)
- `trunk`: `6a82f09fdcfd` Update changelog files (240 files); `f323ac26331f` chore(release): publish (121 files)
- `wp/latest`: `3ef1634fbfa6` Merge changes published in the Gutenberg plugin "release/24.6" branch (3474 files); `ef8266fd3952` Update changelog files (240 files); `7d66ba67f8dd` chore(release): publish (121 files)

### stable: registry

Uploads: 120. Requests: POST 200 ×2, GET 200 ×2563, GET 404 ×14, PUT 201 publish ×120.

<details><summary>Uploaded versions</summary>

| Package | Version | gitHead | Files | Unpacked bytes |
| --- | --- | --- | ---: | ---: |
| @wordpress/asset-loader | 2.3.0 | `7d66ba67f8dd` | 10 | 93021 |
| @wordpress/autop | 5.3.0 | `7d66ba67f8dd` | 9 | 102472 |
| @wordpress/blob | 5.3.0 | `7d66ba67f8dd` | 9 | 55305 |
| @wordpress/create-block | 5.3.0 | `7d66ba67f8dd` | 36 | 99918 |
| @wordpress/dependency-extraction-webpack-plugin | 7.3.0 | `7d66ba67f8dd` | 6 | 76302 |
| @wordpress/babel-plugin-import-jsx-pragma | 6.3.0 | `7d66ba67f8dd` | 4 | 44983 |
| @wordpress/base-styles | 15.2.0 | `7d66ba67f8dd` | 19 | 117676 |
| @wordpress/block-serialization-spec-parser | 6.3.0 | `7d66ba67f8dd` | 11 | 169917 |
| @wordpress/browserslist-config | 7.3.0 | `7d66ba67f8dd` | 4 | 39393 |
| @wordpress/babel-plugin-makepot | 7.3.0 | `7d66ba67f8dd` | 4 | 49961 |
| @wordpress/create-block-tutorial-template | 5.3.0 | `7d66ba67f8dd` | 11 | 55671 |
| @wordpress/e2e-test-utils-playwright | 3.4.0 | `7d66ba67f8dd` | 243 | 327635 |
| @wordpress/dom-ready | 5.3.0 | `7d66ba67f8dd` | 9 | 43434 |
| @wordpress/docgen | 4.2.0 | `7d66ba67f8dd` | 18 | 92399 |
| @wordpress/design-system-mcp | 0.18.0 | `7d66ba67f8dd` | 55 | 116755 |
| @wordpress/env | 12.3.0 | `7d66ba67f8dd` | 81 | 459429 |
| @wordpress/hooks | 5.3.0 | `7d66ba67f8dd` | 86 | 194099 |
| @wordpress/html-entities | 5.3.0 | `7d66ba67f8dd` | 11 | 51445 |
| @wordpress/interactivity | 8.3.0 | `7d66ba67f8dd` | 157 | 612582 |
| @wordpress/is-shallow-equal | 6.3.0 | `7d66ba67f8dd` | 24 | 63611 |
| @wordpress/kebab-case | 2.3.0 | `7d66ba67f8dd` | 11 | 49277 |
| @wordpress/latex-to-mathml | 2.3.0 | `7d66ba67f8dd` | 18 | 53842 |
| @wordpress/create-block-interactive-template | 3.3.0 | `7d66ba67f8dd` | 22 | 63759 |
| @wordpress/escape-html | 4.3.0 | `7d66ba67f8dd` | 15 | 66164 |
| @wordpress/postcss-themes | 7.3.0 | `7d66ba67f8dd` | 4 | 40441 |
| @wordpress/prettier-config | 5.3.0 | `7d66ba67f8dd` | 4 | 39791 |
| @wordpress/priority-queue | 4.3.0 | `7d66ba67f8dd` | 23 | 79183 |
| @wordpress/private-apis | 3.3.0 | `7d66ba67f8dd` | 16 | 89501 |
| @wordpress/react-inert-value | 2.3.0 | `7d66ba67f8dd` | 11 | 48318 |
| @wordpress/readable-js-assets-webpack-plugin | 4.3.0 | `7d66ba67f8dd` | 4 | 40825 |
| @wordpress/redux-routine | 6.3.0 | `7d66ba67f8dd` | 40 | 82294 |
| @wordpress/shortcode | 5.3.0 | `7d66ba67f8dd` | 16 | 115044 |
| @wordpress/style-engine | 3.3.0 | `7d66ba67f8dd` | 142 | 331711 |
| @wordpress/style-runtime | 0.17.0 | `7d66ba67f8dd` | 10 | 67257 |
| @wordpress/npm-package-json-lint-config | 6.3.0 | `7d66ba67f8dd` | 4 | 42716 |
| @wordpress/url | 5.3.0 | `7d66ba67f8dd` | 214 | 339085 |
| @wordpress/warning | 4.3.0 | `7d66ba67f8dd` | 19 | 50953 |
| @wordpress/wordcount | 5.3.0 | `7d66ba67f8dd` | 86 | 115245 |
| @wordpress/worker-threads | 2.3.0 | `7d66ba67f8dd` | 32 | 118837 |
| @wordpress/block-serialization-default-parser | 6.3.0 | `7d66ba67f8dd` | 9 | 121267 |
| @wordpress/postcss-plugins-preset | 6.3.0 | `7d66ba67f8dd` | 4 | 38792 |
| @wordpress/deprecated | 5.3.0 | `7d66ba67f8dd` | 9 | 54981 |
| @wordpress/i18n | 7.3.0 | `7d66ba67f8dd` | 39 | 178073 |
| @wordpress/undo-manager | 2.3.0 | `7d66ba67f8dd` | 16 | 76388 |
| @wordpress/element | 10.3.0 | `7d66ba67f8dd` | 68 | 353130 |
| @wordpress/token-list | 4.3.0 | `7d66ba67f8dd` | 11 | 82184 |
| @wordpress/babel-preset-default | 10.3.0 | `7d66ba67f8dd` | 9 | 160513 |
| @wordpress/video-conversion | 0.12.0 | `7d66ba67f8dd` | 33 | 2785003 |
| @wordpress/route | 0.27.0 | `7d66ba67f8dd` | 24 | 56701 |
| @wordpress/vips | 5.3.0 | `7d66ba67f8dd` | 54 | 99945204 |
| @wordpress/date | 6.3.0 | `7d66ba67f8dd` | 16 | 168226 |
| @wordpress/a11y | 5.3.0 | `7d66ba67f8dd` | 45 | 78091 |
| @wordpress/primitives | 5.3.0 | `7d66ba67f8dd` | 45 | 70373 |
| @wordpress/keycodes | 5.3.0 | `7d66ba67f8dd` | 21 | 124603 |
| @wordpress/react-i18n | 5.3.0 | `7d66ba67f8dd` | 10 | 63806 |
| @wordpress/api-fetch | 8.3.0 | `7d66ba67f8dd` | 102 | 241947 |
| @wordpress/dom | 5.3.0 | `7d66ba67f8dd` | 364 | 596368 |
| @wordpress/interactivity-router | 3.3.0 | `7d66ba67f8dd` | 91 | 662200 |
| @wordpress/icons | 21.1.0 | `7d66ba67f8dd` | 2745 | 1933384 |
| @wordpress/preferences-persistence | 3.3.0 | `7d66ba67f8dd` | 132 | 280465 |
| @wordpress/sync | 3.3.0 | `7d66ba67f8dd` | 155 | 1020397 |
| @wordpress/compose | 9.3.0 | `7d66ba67f8dd` | 405 | 917947 |
| @wordpress/e2e-tests | 10.3.0 | `7d66ba67f8dd` | 362 | 479968 |
| @wordpress/data | 11.3.0 | `7d66ba67f8dd` | 291 | 1066235 |
| @wordpress/router | 2.3.0 | `7d66ba67f8dd` | 36 | 96977 |
| @wordpress/theme | 5.1.0 | `7d66ba67f8dd` | 77 | 595848 |
| @wordpress/data-controls | 5.3.0 | `7d66ba67f8dd` | 11 | 72809 |
| @wordpress/rich-text | 9.0.0 | `7d66ba67f8dd` | 443 | 1075960 |
| @wordpress/reusable-blocks | 7.3.0 | `7d66ba67f8dd` | 37 | 69395 |
| @wordpress/keyboard-shortcuts | 6.3.0 | `7d66ba67f8dd` | 69 | 194936 |
| @wordpress/upload-media | 0.46.0 | `7d66ba67f8dd` | 243 | 1608169 |
| @wordpress/viewport | 7.3.0 | `7d66ba67f8dd` | 68 | 107111 |
| @wordpress/abilities | 0.27.0 | `7d66ba67f8dd` | 72 | 321823 |
| @wordpress/nux | 11.3.0 | `7d66ba67f8dd` | 41 | 68721 |
| @wordpress/eslint-plugin | 29.0.0 | `7d66ba67f8dd` | 103 | 311246 |
| @wordpress/theme-build-tools | 1.2.0 | `7d66ba67f8dd` | 27 | 86119 |
| @wordpress/ui | 0.28.0 | `7d66ba67f8dd` | 2757 | 13169020 |
| @wordpress/blocks | 17.3.0 | `7d66ba67f8dd` | 511 | 2350839 |
| @wordpress/annotations | 4.3.0 | `7d66ba67f8dd` | 70 | 159779 |
| @wordpress/core-abilities | 0.26.0 | `7d66ba67f8dd` | 10 | 61866 |
| @wordpress/stylelint-config | 27.3.0 | `7d66ba67f8dd` | 8 | 33924 |
| @wordpress/build | 0.29.0 | `7d66ba67f8dd` | 37 | 299423 |
| @wordpress/components | 45.1.0 | `7d66ba67f8dd` | 4115 | 16211730 |
| @wordpress/global-styles-engine | 2.3.0 | `7d66ba67f8dd` | 210 | 1201633 |
| @wordpress/grid | 0.13.0 | `7d66ba67f8dd` | 175 | 1174318 |
| @wordpress/scripts | 37.3.0 | `7d66ba67f8dd` | 47 | 177820 |
| @wordpress/admin-ui | 3.3.0 | `7d66ba67f8dd` | 67 | 246082 |
| @wordpress/image-cropper | 2.3.0 | `7d66ba67f8dd` | 50 | 148112 |
| @wordpress/image-editor | 0.2.0 | `7d66ba67f8dd` | 255 | 1516456 |
| @wordpress/dataviews | 22.2.0 | `7d66ba67f8dd` | 1297 | 6417730 |
| @wordpress/plugins | 8.3.0 | `7d66ba67f8dd` | 48 | 126834 |
| @wordpress/preferences | 5.3.0 | `7d66ba67f8dd` | 134 | 196344 |
| @wordpress/notices | 6.3.0 | `7d66ba67f8dd` | 114 | 289804 |
| @wordpress/server-side-render | 7.3.0 | `7d66ba67f8dd` | 37 | 129662 |
| @wordpress/widget-primitives | 0.13.0 | `7d66ba67f8dd` | 155 | 416382 |
| @wordpress/commands | 2.3.0 | `7d66ba67f8dd` | 115 | 300574 |
| @wordpress/interface | 11.3.0 | `7d66ba67f8dd` | 174 | 365932 |
| @wordpress/widget-dashboard | 0.13.0 | `7d66ba67f8dd` | 558 | 1618398 |
| @wordpress/core-data | 9.3.0 | `7d66ba67f8dd` | 906 | 4304927 |
| @wordpress/patterns | 3.3.0 | `7d66ba67f8dd` | 198 | 491757 |
| @wordpress/block-library | 12.3.0 | `7d66ba67f8dd` | 7498 | 19527121 |
| @wordpress/block-editor | 20.2.0 | `7d66ba67f8dd` | 5224 | 21621699 |
| @wordpress/core-commands | 2.3.0 | `7d66ba67f8dd` | 57 | 165578 |
| @wordpress/views | 3.3.0 | `7d66ba67f8dd` | 57 | 193751 |
| @wordpress/media-editor | 0.24.0 | `7d66ba67f8dd` | 243 | 976810 |
| @wordpress/list-reusable-blocks | 6.3.0 | `7d66ba67f8dd` | 45 | 97675 |
| @wordpress/media-fields | 0.26.0 | `7d66ba67f8dd` | 167 | 269996 |
| @wordpress/widgets | 5.3.0 | `7d66ba67f8dd` | 163 | 357717 |
| @wordpress/format-library | 6.3.0 | `7d66ba67f8dd` | 164 | 508848 |
| @wordpress/global-styles-ui | 2.3.0 | `7d66ba67f8dd` | 743 | 4461772 |
| @wordpress/media-utils | 6.3.0 | `7d66ba67f8dd` | 216 | 849244 |
| @wordpress/fields | 0.53.0 | `7d66ba67f8dd` | 39 | 283113 |
| @wordpress/editor | 16.3.0 | `7d66ba67f8dd` | 2828 | 11070318 |
| @wordpress/edit-widgets | 7.3.0 | `7d66ba67f8dd` | 344 | 877491 |
| @wordpress/customize-widgets | 6.3.0 | `7d66ba67f8dd` | 281 | 623003 |
| @wordpress/lazy-editor | 2.3.0 | `7d66ba67f8dd` | 58 | 138608 |
| @wordpress/block-directory | 6.3.0 | `7d66ba67f8dd` | 189 | 392778 |
| @wordpress/edit-site | 8.3.0 | `7d66ba67f8dd` | 845 | 2574878 |
| @wordpress/edit-post | 9.3.0 | `7d66ba67f8dd` | 266 | 825199 |
| @wordpress/boot | 0.28.0 | `7d66ba67f8dd` | 191 | 619620 |

</details>

### stable: consumer installs

- Pass: `@wordpress/escape-html@4.3.0`: require 7 exports, import 7 exports, types `build-types` present
- Pass: `@wordpress/hooks@5.3.0`: require 22 exports, import 22 exports, types `build-types` present
- Pass: `@wordpress/i18n@7.3.0`: require 13 exports, import 13 exports, types `build-types` present
- Pass: `@wordpress/element@10.3.0`: require 45 exports, import 45 exports, types `build-types` present

## bugfix

Bugfix release on `wp/latest` after one change to `@wordpress/escape-html`, backported to trunk.

Input commits: `trunk` at `8d9e1c7170be74dbc5cc3795f973f23e21e9cfb8`, `wp/latest` at `2f030acb23c87ca83f236b59265145b5d61bf0b9`.

| Step | Expected | Exit | Uploads | Rejected pushes | Duration |
| --- | --- | ---: | ---: | ---: | ---: |
| 1. release | success | 0 | 63 | 0 | 4.2 min |

### bugfix: checks

- Pass: step 1 ends in success
- Pass: all package tags point to one version commit
- Pass: every uploaded version has a pushed package tag
- Pass: every pushed package tag has an uploaded version
- Pass: every upload records the version commit as gitHead
- Pass: the latest dist-tag points at every uploaded version
- Pass: wp/latest contains the version commit
- Pass: no prepared release refs remain
- Pass: trunk received the version commit backport

### bugfix: Git

Version commits: `74ca50d7b8296eab5048dcdd8f896121af2244c4`. Package tags created: 63 (63 annotated).

- `trunk`: `455c98af736b` Update changelog files (2 files); `233eea406c67` chore(release): publish (64 files)
- `wp/latest`: `7556d4f95fec` Update changelog files (2 files); `74ca50d7b829` chore(release): publish (64 files)

### bugfix: registry

Uploads: 63. Requests: POST 200 ×2, GET 200 ×2449, GET 404 ×14, PUT 201 publish ×63.

<details><summary>Uploaded versions</summary>

| Package | Version | gitHead | Files | Unpacked bytes |
| --- | --- | --- | ---: | ---: |
| @wordpress/escape-html | 4.3.1 | `74ca50d7b829` | 15 | 66254 |
| @wordpress/element | 10.3.1 | `74ca50d7b829` | 68 | 353130 |
| @wordpress/compose | 9.3.1 | `74ca50d7b829` | 405 | 917947 |
| @wordpress/primitives | 5.3.1 | `74ca50d7b829` | 45 | 70373 |
| @wordpress/react-i18n | 5.3.1 | `74ca50d7b829` | 10 | 63806 |
| @wordpress/router | 2.3.1 | `74ca50d7b829` | 36 | 96977 |
| @wordpress/data | 11.3.1 | `74ca50d7b829` | 291 | 1066235 |
| @wordpress/theme | 5.1.1 | `74ca50d7b829` | 77 | 595848 |
| @wordpress/icons | 21.1.1 | `74ca50d7b829` | 2745 | 1933384 |
| @wordpress/abilities | 0.27.1 | `74ca50d7b829` | 72 | 321823 |
| @wordpress/keyboard-shortcuts | 6.3.1 | `74ca50d7b829` | 69 | 194936 |
| @wordpress/rich-text | 9.0.1 | `74ca50d7b829` | 443 | 1075960 |
| @wordpress/reusable-blocks | 7.3.1 | `74ca50d7b829` | 37 | 69395 |
| @wordpress/data-controls | 5.3.1 | `74ca50d7b829` | 11 | 72809 |
| @wordpress/nux | 11.3.1 | `74ca50d7b829` | 41 | 68721 |
| @wordpress/ui | 0.28.1 | `74ca50d7b829` | 2757 | 13169020 |
| @wordpress/viewport | 7.3.1 | `74ca50d7b829` | 68 | 107111 |
| @wordpress/core-abilities | 0.26.1 | `74ca50d7b829` | 10 | 61866 |
| @wordpress/blocks | 17.3.1 | `74ca50d7b829` | 511 | 2350839 |
| @wordpress/annotations | 4.3.1 | `74ca50d7b829` | 70 | 159779 |
| @wordpress/upload-media | 0.46.1 | `74ca50d7b829` | 243 | 1608169 |
| @wordpress/theme-build-tools | 1.2.1 | `74ca50d7b829` | 27 | 86119 |
| @wordpress/eslint-plugin | 29.0.1 | `74ca50d7b829` | 103 | 311246 |
| @wordpress/grid | 0.13.1 | `74ca50d7b829` | 175 | 1174318 |
| @wordpress/global-styles-engine | 2.3.1 | `74ca50d7b829` | 210 | 1201633 |
| @wordpress/stylelint-config | 27.3.1 | `74ca50d7b829` | 8 | 33924 |
| @wordpress/build | 0.29.1 | `74ca50d7b829` | 37 | 299423 |
| @wordpress/components | 45.1.1 | `74ca50d7b829` | 4115 | 16211730 |
| @wordpress/scripts | 37.3.1 | `74ca50d7b829` | 47 | 177820 |
| @wordpress/notices | 6.3.1 | `74ca50d7b829` | 114 | 289804 |
| @wordpress/plugins | 8.3.1 | `74ca50d7b829` | 48 | 126834 |
| @wordpress/admin-ui | 3.3.1 | `74ca50d7b829` | 67 | 246082 |
| @wordpress/image-cropper | 2.3.1 | `74ca50d7b829` | 50 | 148112 |
| @wordpress/server-side-render | 7.3.1 | `74ca50d7b829` | 37 | 129662 |
| @wordpress/image-editor | 0.2.1 | `74ca50d7b829` | 255 | 1516456 |
| @wordpress/dataviews | 22.2.1 | `74ca50d7b829` | 1297 | 6417730 |
| @wordpress/preferences | 5.3.1 | `74ca50d7b829` | 134 | 196344 |
| @wordpress/widget-primitives | 0.13.1 | `74ca50d7b829` | 155 | 416382 |
| @wordpress/commands | 2.3.1 | `74ca50d7b829` | 115 | 300574 |
| @wordpress/interface | 11.3.1 | `74ca50d7b829` | 174 | 365932 |
| @wordpress/widget-dashboard | 0.13.1 | `74ca50d7b829` | 558 | 1618398 |
| @wordpress/core-data | 9.3.1 | `74ca50d7b829` | 906 | 4304927 |
| @wordpress/block-library | 12.3.1 | `74ca50d7b829` | 7498 | 19527121 |
| @wordpress/patterns | 3.3.1 | `74ca50d7b829` | 198 | 491757 |
| @wordpress/block-editor | 20.2.1 | `74ca50d7b829` | 5224 | 21621699 |
| @wordpress/core-commands | 2.3.1 | `74ca50d7b829` | 57 | 165578 |
| @wordpress/list-reusable-blocks | 6.3.1 | `74ca50d7b829` | 45 | 97675 |
| @wordpress/views | 3.3.1 | `74ca50d7b829` | 57 | 193751 |
| @wordpress/media-editor | 0.24.1 | `74ca50d7b829` | 243 | 976810 |
| @wordpress/media-fields | 0.26.1 | `74ca50d7b829` | 167 | 269996 |
| @wordpress/format-library | 6.3.1 | `74ca50d7b829` | 164 | 508848 |
| @wordpress/global-styles-ui | 2.3.1 | `74ca50d7b829` | 743 | 4461772 |
| @wordpress/widgets | 5.3.1 | `74ca50d7b829` | 163 | 357717 |
| @wordpress/media-utils | 6.3.1 | `74ca50d7b829` | 216 | 849244 |
| @wordpress/fields | 0.53.1 | `74ca50d7b829` | 39 | 283113 |
| @wordpress/customize-widgets | 6.3.1 | `74ca50d7b829` | 281 | 623003 |
| @wordpress/editor | 16.3.1 | `74ca50d7b829` | 2828 | 11070318 |
| @wordpress/edit-widgets | 7.3.1 | `74ca50d7b829` | 344 | 877491 |
| @wordpress/lazy-editor | 2.3.1 | `74ca50d7b829` | 58 | 138608 |
| @wordpress/block-directory | 6.3.1 | `74ca50d7b829` | 189 | 392778 |
| @wordpress/edit-post | 9.3.1 | `74ca50d7b829` | 266 | 825199 |
| @wordpress/edit-site | 8.3.1 | `74ca50d7b829` | 845 | 2574878 |
| @wordpress/boot | 0.28.1 | `74ca50d7b829` | 191 | 619620 |

</details>

### bugfix: consumer installs

- Pass: `@wordpress/escape-html@4.3.1`: require 7 exports, import 7 exports, types `build-types` present
- Pass: `@wordpress/element@10.3.1`: require 45 exports, import 45 exports, types `build-types` present

## wp-7.2

WordPress 7.2 release from `wp/7.2` after one change to `@wordpress/escape-html`, with the branch's own Lerna.

Input commits: `trunk` at `8d9e1c7170be74dbc5cc3795f973f23e21e9cfb8`, `wp/7.2` at `83bd3e05ac86210afaa9688d8d5d5fe86290ad76`.

| Step | Expected | Exit | Uploads | Rejected pushes | Duration |
| --- | --- | ---: | ---: | ---: | ---: |
| 1. release | success | 0 | 118 | 0 | 4.1 min |

### wp-7.2: checks

- Pass: step 1 ends in success
- Pass: all package tags point to one version commit
- Pass: every uploaded version has a pushed package tag
- Pass: every pushed package tag has an uploaded version
- Pass: every upload records the version commit as gitHead
- Pass: the wp-7.2 dist-tag points at every uploaded version
- Pass: wp/7.2 contains the version commit
- Pass: no prepared release refs remain

### wp-7.2: Git

Version commits: `2ffd9c80e1cb892be647236c290ee528dcb462c7`. Package tags created: 118 (118 annotated).

- `publish-npm-packages/wp/7.2`: `2ffd9c80e1cb` chore(release): publish (119 files)
- `wp/7.2`: `2ffd9c80e1cb` chore(release): publish (119 files)
- created `refs/heads/publish-npm-packages/wp/7.2`

### wp-7.2: registry

Uploads: 118. Requests: POST 200 ×2, GET 200 ×2808, GET 404 ×14, PUT 201 publish ×118.

<details><summary>Uploaded versions</summary>

| Package | Version | gitHead | Files | Unpacked bytes |
| --- | --- | --- | ---: | ---: |
| @wordpress/asset-loader | 2.0.1 | `2ffd9c80e1cb` | 10 | 96354 |
| @wordpress/autop | 5.0.1 | `2ffd9c80e1cb` | 9 | 103451 |
| @wordpress/blob | 5.0.1 | `2ffd9c80e1cb` | 9 | 53815 |
| @wordpress/dependency-extraction-webpack-plugin | 7.0.1 | `2ffd9c80e1cb` | 6 | 76274 |
| @wordpress/e2e-test-utils-playwright | 3.1.1 | `2ffd9c80e1cb` | 235 | 326365 |
| @wordpress/babel-plugin-import-jsx-pragma | 6.0.1 | `2ffd9c80e1cb` | 4 | 44983 |
| @wordpress/babel-plugin-makepot | 7.0.1 | `2ffd9c80e1cb` | 4 | 49961 |
| @wordpress/escape-html | 4.0.1 | `2ffd9c80e1cb` | 15 | 61617 |
| @wordpress/dom-ready | 5.0.1 | `2ffd9c80e1cb` | 9 | 43909 |
| @wordpress/base-styles | 14.0.1 | `2ffd9c80e1cb` | 19 | 118347 |
| @wordpress/design-system-mcp | 0.15.1 | `2ffd9c80e1cb` | 40 | 91119 |
| @wordpress/docgen | 3.0.1 | `2ffd9c80e1cb` | 18 | 92697 |
| @wordpress/env | 12.0.1 | `2ffd9c80e1cb` | 76 | 426535 |
| @wordpress/hooks | 5.0.1 | `2ffd9c80e1cb` | 88 | 200878 |
| @wordpress/html-entities | 5.0.1 | `2ffd9c80e1cb` | 11 | 50224 |
| @wordpress/create-block | 5.0.1 | `2ffd9c80e1cb` | 34 | 96803 |
| @wordpress/block-serialization-spec-parser | 6.0.1 | `2ffd9c80e1cb` | 11 | 168145 |
| @wordpress/is-shallow-equal | 6.0.1 | `2ffd9c80e1cb` | 24 | 65517 |
| @wordpress/kebab-case | 2.0.1 | `2ffd9c80e1cb` | 11 | 49936 |
| @wordpress/latex-to-mathml | 2.0.1 | `2ffd9c80e1cb` | 18 | 55104 |
| @wordpress/npm-package-json-lint-config | 6.0.1 | `2ffd9c80e1cb` | 4 | 42716 |
| @wordpress/postcss-themes | 7.0.1 | `2ffd9c80e1cb` | 4 | 40441 |
| @wordpress/prettier-config | 5.0.1 | `2ffd9c80e1cb` | 4 | 39791 |
| @wordpress/priority-queue | 4.0.1 | `2ffd9c80e1cb` | 25 | 76891 |
| @wordpress/interactivity | 8.0.1 | `2ffd9c80e1cb` | 159 | 596514 |
| @wordpress/browserslist-config | 7.0.1 | `2ffd9c80e1cb` | 4 | 39393 |
| @wordpress/react-inert-value | 2.0.1 | `2ffd9c80e1cb` | 11 | 47937 |
| @wordpress/readable-js-assets-webpack-plugin | 4.0.1 | `2ffd9c80e1cb` | 4 | 40825 |
| @wordpress/redux-routine | 6.0.1 | `2ffd9c80e1cb` | 39 | 79534 |
| @wordpress/shortcode | 5.0.1 | `2ffd9c80e1cb` | 18 | 117015 |
| @wordpress/style-engine | 3.0.1 | `2ffd9c80e1cb` | 137 | 320066 |
| @wordpress/style-runtime | 0.14.1 | `2ffd9c80e1cb` | 10 | 65591 |
| @wordpress/token-list | 4.0.1 | `2ffd9c80e1cb` | 11 | 85105 |
| @wordpress/url | 5.0.1 | `2ffd9c80e1cb` | 216 | 355481 |
| @wordpress/private-apis | 3.0.1 | `2ffd9c80e1cb` | 18 | 89914 |
| @wordpress/create-block-tutorial-template | 5.0.1 | `2ffd9c80e1cb` | 11 | 55602 |
| @wordpress/wordcount | 5.0.1 | `2ffd9c80e1cb` | 88 | 124294 |
| @wordpress/worker-threads | 2.0.1 | `2ffd9c80e1cb` | 34 | 120688 |
| @wordpress/element | 10.0.1 | `2ffd9c80e1cb` | 72 | 346108 |
| @wordpress/deprecated | 5.0.1 | `2ffd9c80e1cb` | 9 | 54410 |
| @wordpress/i18n | 7.0.1 | `2ffd9c80e1cb` | 43 | 175006 |
| @wordpress/block-serialization-default-parser | 6.0.1 | `2ffd9c80e1cb` | 9 | 114561 |
| @wordpress/undo-manager | 2.0.1 | `2ffd9c80e1cb` | 18 | 80299 |
| @wordpress/postcss-plugins-preset | 6.0.1 | `2ffd9c80e1cb` | 4 | 38792 |
| @wordpress/route | 0.24.1 | `2ffd9c80e1cb` | 24 | 58229 |
| @wordpress/warning | 4.0.1 | `2ffd9c80e1cb` | 19 | 51922 |
| @wordpress/create-block-interactive-template | 3.0.1 | `2ffd9c80e1cb` | 22 | 63690 |
| @wordpress/primitives | 5.0.1 | `2ffd9c80e1cb` | 49 | 73477 |
| @wordpress/video-conversion | 0.9.1 | `2ffd9c80e1cb` | 34 | 2867457 |
| @wordpress/a11y | 5.0.1 | `2ffd9c80e1cb` | 45 | 80443 |
| @wordpress/keycodes | 5.0.1 | `2ffd9c80e1cb` | 21 | 117384 |
| @wordpress/api-fetch | 8.0.1 | `2ffd9c80e1cb` | 104 | 252927 |
| @wordpress/react-i18n | 5.0.1 | `2ffd9c80e1cb` | 10 | 61740 |
| @wordpress/date | 6.0.1 | `2ffd9c80e1cb` | 18 | 167268 |
| @wordpress/dom | 5.0.1 | `2ffd9c80e1cb` | 347 | 521223 |
| @wordpress/icons | 19.0.1 | `2ffd9c80e1cb` | 2814 | 2255937 |
| @wordpress/babel-preset-default | 10.0.1 | `2ffd9c80e1cb` | 8 | 170110 |
| @wordpress/interactivity-router | 3.0.1 | `2ffd9c80e1cb` | 90 | 652687 |
| @wordpress/preferences-persistence | 3.0.1 | `2ffd9c80e1cb` | 136 | 282151 |
| @wordpress/sync | 3.0.1 | `2ffd9c80e1cb` | 149 | 985882 |
| @wordpress/vips | 5.0.1 | `2ffd9c80e1cb` | 55 | 157704678 |
| @wordpress/compose | 9.0.1 | `2ffd9c80e1cb` | 414 | 904212 |
| @wordpress/e2e-tests | 10.0.1 | `2ffd9c80e1cb` | 360 | 475259 |
| @wordpress/data | 11.0.1 | `2ffd9c80e1cb` | 307 | 1041546 |
| @wordpress/router | 2.0.1 | `2ffd9c80e1cb` | 38 | 103027 |
| @wordpress/theme | 3.0.1 | `2ffd9c80e1cb` | 97 | 545600 |
| @wordpress/abilities | 0.24.1 | `2ffd9c80e1cb` | 78 | 327988 |
| @wordpress/data-controls | 5.0.1 | `2ffd9c80e1cb` | 11 | 68335 |
| @wordpress/keyboard-shortcuts | 6.0.1 | `2ffd9c80e1cb` | 73 | 177082 |
| @wordpress/rich-text | 8.0.1 | `2ffd9c80e1cb` | 454 | 1121028 |
| @wordpress/nux | 11.0.1 | `2ffd9c80e1cb` | 41 | 69196 |
| @wordpress/upload-media | 0.43.1 | `2ffd9c80e1cb` | 245 | 1558613 |
| @wordpress/reusable-blocks | 7.0.1 | `2ffd9c80e1cb` | 41 | 71975 |
| @wordpress/viewport | 7.0.1 | `2ffd9c80e1cb` | 70 | 111629 |
| @wordpress/ui | 0.25.1 | `2ffd9c80e1cb` | 2927 | 12506760 |
| @wordpress/eslint-plugin | 28.0.1 | `2ffd9c80e1cb` | 101 | 306585 |
| @wordpress/stylelint-config | 27.0.1 | `2ffd9c80e1cb` | 8 | 32490 |
| @wordpress/build | 0.26.1 | `2ffd9c80e1cb` | 33 | 261814 |
| @wordpress/core-abilities | 0.23.1 | `2ffd9c80e1cb` | 10 | 62596 |
| @wordpress/annotations | 4.0.1 | `2ffd9c80e1cb` | 74 | 165153 |
| @wordpress/blocks | 17.0.1 | `2ffd9c80e1cb` | 510 | 2287083 |
| @wordpress/grid | 0.10.1 | `2ffd9c80e1cb` | 174 | 1170089 |
| @wordpress/global-styles-engine | 2.0.1 | `2ffd9c80e1cb` | 214 | 1195089 |
| @wordpress/components | 43.0.1 | `2ffd9c80e1cb` | 4440 | 16424186 |
| @wordpress/scripts | 37.0.1 | `2ffd9c80e1cb` | 47 | 177769 |
| @wordpress/admin-ui | 3.0.1 | `2ffd9c80e1cb` | 75 | 243604 |
| @wordpress/dataviews | 21.0.1 | `2ffd9c80e1cb` | 1315 | 6704378 |
| @wordpress/image-cropper | 2.0.1 | `2ffd9c80e1cb` | 54 | 154985 |
| @wordpress/notices | 6.0.1 | `2ffd9c80e1cb` | 117 | 267442 |
| @wordpress/plugins | 8.0.1 | `2ffd9c80e1cb` | 54 | 126756 |
| @wordpress/preferences | 5.0.1 | `2ffd9c80e1cb` | 144 | 210850 |
| @wordpress/server-side-render | 7.0.1 | `2ffd9c80e1cb` | 39 | 133599 |
| @wordpress/widget-primitives | 0.10.1 | `2ffd9c80e1cb` | 155 | 417274 |
| @wordpress/commands | 2.0.1 | `2ffd9c80e1cb` | 121 | 311190 |
| @wordpress/interface | 11.0.1 | `2ffd9c80e1cb` | 196 | 400492 |
| @wordpress/widget-dashboard | 0.10.1 | `2ffd9c80e1cb` | 621 | 1650800 |
| @wordpress/core-data | 9.0.1 | `2ffd9c80e1cb` | 930 | 4095611 |
| @wordpress/patterns | 3.0.1 | `2ffd9c80e1cb` | 134 | 465171 |
| @wordpress/block-library | 12.0.1 | `2ffd9c80e1cb` | 5248 | 18673588 |
| @wordpress/block-editor | 19.0.1 | `2ffd9c80e1cb` | 5069 | 20727848 |
| @wordpress/list-reusable-blocks | 6.0.1 | `2ffd9c80e1cb` | 47 | 103743 |
| @wordpress/core-commands | 2.0.1 | `2ffd9c80e1cb` | 34 | 164633 |
| @wordpress/media-fields | 0.23.1 | `2ffd9c80e1cb` | 171 | 292760 |
| @wordpress/media-editor | 0.21.1 | `2ffd9c80e1cb` | 476 | 2249848 |
| @wordpress/views | 3.0.1 | `2ffd9c80e1cb` | 61 | 192063 |
| @wordpress/format-library | 6.0.1 | `2ffd9c80e1cb` | 180 | 539456 |
| @wordpress/widgets | 5.0.1 | `2ffd9c80e1cb` | 112 | 343122 |
| @wordpress/global-styles-ui | 2.0.1 | `2ffd9c80e1cb` | 733 | 4755613 |
| @wordpress/media-utils | 6.0.1 | `2ffd9c80e1cb` | 204 | 840489 |
| @wordpress/customize-widgets | 6.0.1 | `2ffd9c80e1cb` | 207 | 633878 |
| @wordpress/editor | 16.0.1 | `2ffd9c80e1cb` | 2728 | 10809904 |
| @wordpress/edit-widgets | 7.0.1 | `2ffd9c80e1cb` | 253 | 856406 |
| @wordpress/fields | 0.50.1 | `2ffd9c80e1cb` | 43 | 291254 |
| @wordpress/block-directory | 6.0.1 | `2ffd9c80e1cb` | 148 | 398785 |
| @wordpress/lazy-editor | 2.0.1 | `2ffd9c80e1cb` | 60 | 146896 |
| @wordpress/edit-post | 9.0.1 | `2ffd9c80e1cb` | 196 | 802396 |
| @wordpress/edit-site | 8.0.1 | `2ffd9c80e1cb` | 644 | 2679600 |
| @wordpress/boot | 0.25.1 | `2ffd9c80e1cb` | 183 | 556729 |

</details>

### wp-7.2: consumer installs

- Pass: `@wordpress/escape-html@4.0.1`: require 7 exports, import 7 exports, types `build-types` present
- Pass: `@wordpress/hooks@5.0.1`: require 22 exports, import 22 exports, types `build-types` present
- Pass: `@wordpress/i18n@7.0.1`: require 13 exports, import 13 exports, types `build-types` present
- Pass: `@wordpress/element@10.0.1`: require 45 exports, import 45 exports, types `build-types` present

## wp-7.1

WordPress 7.1 release from `wp/7.1` after one change to `@wordpress/escape-html`, with the branch's own Lerna.

Input commits: `trunk` at `8d9e1c7170be74dbc5cc3795f973f23e21e9cfb8`, `wp/7.1` at `79ae6f4d49ebb695c4cb8de9ad4ffb7a3b726a9e`.

| Step | Expected | Exit | Uploads | Rejected pushes | Duration |
| --- | --- | ---: | ---: | ---: | ---: |
| 1. release | success | 0 | 121 | 0 | 3.5 min |

### wp-7.1: checks

- Pass: step 1 ends in success
- Pass: all package tags point to one version commit
- Pass: every uploaded version has a pushed package tag
- Pass: every pushed package tag has an uploaded version
- Pass: every upload records the version commit as gitHead
- Pass: the wp-7.1 dist-tag points at every uploaded version
- Pass: wp/7.1 contains the version commit
- Pass: no prepared release refs remain

### wp-7.1: Git

Version commits: `2d689d4f6d5c629ad092c7955036c55c61fd91dc`. Package tags created: 121 (121 annotated).

- `publish-npm-packages/wp/7.1`: `2d689d4f6d5c` chore(release): publish (122 files)
- `wp/7.1`: `2d689d4f6d5c` chore(release): publish (122 files)
- created `refs/heads/publish-npm-packages/wp/7.1`

### wp-7.1: registry

Uploads: 121. Requests: POST 200 ×2, GET 200 ×1396, GET 404 ×12, PUT 201 publish ×121.

<details><summary>Uploaded versions</summary>

| Package | Version | gitHead | Files | Unpacked bytes |
| --- | --- | --- | ---: | ---: |
| @wordpress/autop | 4.51.1 | `2d689d4f6d5c` | 12 | 144430 |
| @wordpress/asset-loader | 1.17.1 | `2d689d4f6d5c` | 11 | 96877 |
| @wordpress/blob | 4.51.1 | `2d689d4f6d5c` | 12 | 64156 |
| @wordpress/dependency-extraction-webpack-plugin | 6.51.1 | `2d689d4f6d5c` | 6 | 73875 |
| @wordpress/dom-ready | 4.51.1 | `2d689d4f6d5c` | 12 | 50457 |
| @wordpress/e2e-test-utils-playwright | 1.51.1 | `2d689d4f6d5c` | 239 | 322521 |
| @wordpress/hooks | 4.51.1 | `2d689d4f6d5c` | 89 | 207751 |
| @wordpress/escape-html | 3.51.1 | `2d689d4f6d5c` | 19 | 73024 |
| @wordpress/babel-plugin-import-jsx-pragma | 5.51.1 | `2d689d4f6d5c` | 4 | 44983 |
| @wordpress/base-styles | 11.0.1 | `2d689d4f6d5c` | 19 | 109601 |
| @wordpress/babel-plugin-makepot | 6.51.1 | `2d689d4f6d5c` | 4 | 49999 |
| @wordpress/browserslist-config | 6.51.1 | `2d689d4f6d5c` | 4 | 39393 |
| @wordpress/block-serialization-spec-parser | 5.51.1 | `2d689d4f6d5c` | 11 | 167599 |
| @wordpress/create-block-tutorial-template | 4.51.1 | `2d689d4f6d5c` | 11 | 55343 |
| @wordpress/design-system-mcp | 0.8.1 | `2d689d4f6d5c` | 48 | 91749 |
| @wordpress/docgen | 2.51.1 | `2d689d4f6d5c` | 18 | 92742 |
| @wordpress/env | 11.11.1 | `2d689d4f6d5c` | 74 | 413009 |
| @wordpress/html-entities | 4.51.1 | `2d689d4f6d5c` | 12 | 54318 |
| @wordpress/interactivity | 6.51.1 | `2d689d4f6d5c` | 100 | 622437 |
| @wordpress/jest-console | 8.51.1 | `2d689d4f6d5c` | 20 | 69624 |
| @wordpress/jest-puppeteer-axe | 7.51.1 | `2d689d4f6d5c` | 8 | 61078 |
| @wordpress/latex-to-mathml | 1.19.1 | `2d689d4f6d5c` | 16 | 50200 |
| @wordpress/create-block-interactive-template | 2.51.1 | `2d689d4f6d5c` | 22 | 63601 |
| @wordpress/npm-package-json-lint-config | 5.51.1 | `2d689d4f6d5c` | 4 | 42691 |
| @wordpress/postcss-themes | 6.51.1 | `2d689d4f6d5c` | 4 | 40449 |
| @wordpress/prettier-config | 4.51.1 | `2d689d4f6d5c` | 4 | 39785 |
| @wordpress/priority-queue | 3.51.1 | `2d689d4f6d5c` | 26 | 81384 |
| @wordpress/private-apis | 1.51.1 | `2d689d4f6d5c` | 19 | 90610 |
| @wordpress/project-management-automation | 2.51.1 | `2d689d4f6d5c` | 40 | 154266 |
| @wordpress/readable-js-assets-webpack-plugin | 3.51.1 | `2d689d4f6d5c` | 4 | 40861 |
| @wordpress/redux-routine | 5.51.1 | `2d689d4f6d5c` | 47 | 87325 |
| @wordpress/shortcode | 4.51.1 | `2d689d4f6d5c` | 19 | 121576 |
| @wordpress/style-engine | 2.51.1 | `2d689d4f6d5c` | 139 | 317826 |
| @wordpress/style-runtime | 0.7.1 | `2d689d4f6d5c` | 11 | 65743 |
| @wordpress/lazy-import | 2.51.1 | `2d689d4f6d5c` | 9 | 102335 |
| @wordpress/token-list | 3.51.1 | `2d689d4f6d5c` | 12 | 89113 |
| @wordpress/url | 4.51.1 | `2d689d4f6d5c` | 210 | 289747 |
| @wordpress/warning | 3.51.1 | `2d689d4f6d5c` | 20 | 56142 |
| @wordpress/wordcount | 4.51.1 | `2d689d4f6d5c` | 89 | 130871 |
| @wordpress/worker-threads | 1.11.1 | `2d689d4f6d5c` | 35 | 122198 |
| @wordpress/deprecated | 4.51.1 | `2d689d4f6d5c` | 12 | 62726 |
| @wordpress/i18n | 6.24.1 | `2d689d4f6d5c` | 44 | 183189 |
| @wordpress/postcss-plugins-preset | 5.51.1 | `2d689d4f6d5c` | 4 | 38854 |
| @wordpress/block-serialization-default-parser | 5.51.1 | `2d689d4f6d5c` | 11 | 115672 |
| @wordpress/jest-preset-default | 12.51.1 | `2d689d4f6d5c` | 8 | 44226 |
| @wordpress/route | 0.17.1 | `2d689d4f6d5c` | 25 | 59001 |
| @wordpress/create-block | 4.94.1 | `2d689d4f6d5c` | 34 | 97547 |
| @wordpress/is-shallow-equal | 5.51.1 | `2d689d4f6d5c` | 25 | 71642 |
| @wordpress/babel-preset-default | 8.51.1 | `2d689d4f6d5c` | 8 | 172428 |
| @wordpress/video-conversion | 0.2.1 | `2d689d4f6d5c` | 35 | 2859359 |
| @wordpress/date | 5.51.1 | `2d689d4f6d5c` | 19 | 171326 |
| @wordpress/dom | 4.51.1 | `2d689d4f6d5c` | 333 | 508188 |
| @wordpress/element | 8.3.1 | `2d689d4f6d5c` | 73 | 346954 |
| @wordpress/a11y | 4.51.1 | `2d689d4f6d5c` | 57 | 98373 |
| @wordpress/build | 0.19.1 | `2d689d4f6d5c` | 33 | 283248 |
| @wordpress/keycodes | 4.51.1 | `2d689d4f6d5c` | 20 | 144338 |
| @wordpress/api-fetch | 7.51.1 | `2d689d4f6d5c` | 105 | 247959 |
| @wordpress/undo-manager | 1.51.1 | `2d689d4f6d5c` | 19 | 82607 |
| @wordpress/interactivity-router | 2.51.1 | `2d689d4f6d5c` | 70 | 412234 |
| @wordpress/primitives | 4.51.1 | `2d689d4f6d5c` | 43 | 74605 |
| @wordpress/react-i18n | 4.51.1 | `2d689d4f6d5c` | 11 | 66050 |
| @wordpress/preferences-persistence | 2.51.1 | `2d689d4f6d5c` | 76 | 225057 |
| @wordpress/compose | 8.4.1 | `2d689d4f6d5c` | 400 | 894710 |
| @wordpress/sync | 1.51.1 | `2d689d4f6d5c` | 183 | 993736 |
| @wordpress/e2e-tests | 9.16.1 | `2d689d4f6d5c` | 314 | 374332 |
| @wordpress/icons | 15.2.1 | `2d689d4f6d5c` | 2752 | 2060016 |
| @wordpress/router | 1.51.1 | `2d689d4f6d5c` | 39 | 106688 |
| @wordpress/data | 10.51.1 | `2d689d4f6d5c` | 308 | 1010521 |
| @wordpress/theme | 1.0.1 | `2d689d4f6d5c` | 102 | 393984 |
| @wordpress/vips | 2.4.1 | `2d689d4f6d5c` | 54 | 149438855 |
| @wordpress/abilities | 0.17.1 | `2d689d4f6d5c` | 79 | 318195 |
| @wordpress/keyboard-shortcuts | 5.51.1 | `2d689d4f6d5c` | 74 | 174509 |
| @wordpress/data-controls | 4.51.1 | `2d689d4f6d5c` | 12 | 72736 |
| @wordpress/viewport | 6.51.1 | `2d689d4f6d5c` | 71 | 117838 |
| @wordpress/rich-text | 7.51.1 | `2d689d4f6d5c` | 446 | 1051563 |
| @wordpress/nux | 10.3.1 | `2d689d4f6d5c` | 42 | 74807 |
| @wordpress/ui | 0.18.1 | `2d689d4f6d5c` | 1871 | 5834338 |
| @wordpress/eslint-plugin | 25.7.1 | `2d689d4f6d5c` | 102 | 300708 |
| @wordpress/stylelint-config | 24.0.1 | `2d689d4f6d5c` | 8 | 30001 |
| @wordpress/core-abilities | 0.16.1 | `2d689d4f6d5c` | 11 | 62654 |
| @wordpress/annotations | 3.51.1 | `2d689d4f6d5c` | 75 | 170934 |
| @wordpress/blocks | 15.24.1 | `2d689d4f6d5c` | 504 | 2245307 |
| @wordpress/grid | 0.3.1 | `2d689d4f6d5c` | 158 | 1047738 |
| @wordpress/components | 37.0.1 | `2d689d4f6d5c` | 5452 | 21633770 |
| @wordpress/scripts | 33.0.1 | `2d689d4f6d5c` | 48 | 161828 |
| @wordpress/global-styles-engine | 1.18.1 | `2d689d4f6d5c` | 222 | 1174902 |
| @wordpress/admin-ui | 2.6.1 | `2d689d4f6d5c` | 80 | 220076 |
| @wordpress/image-cropper | 1.15.1 | `2d689d4f6d5c` | 57 | 157845 |
| @wordpress/notices | 5.51.1 | `2d689d4f6d5c` | 82 | 189466 |
| @wordpress/plugins | 7.51.1 | `2d689d4f6d5c` | 55 | 133464 |
| @wordpress/preferences | 4.51.1 | `2d689d4f6d5c` | 145 | 217851 |
| @wordpress/server-side-render | 6.27.1 | `2d689d4f6d5c` | 33 | 129565 |
| @wordpress/commands | 1.51.1 | `2d689d4f6d5c` | 78 | 267372 |
| @wordpress/upload-media | 0.36.1 | `2d689d4f6d5c` | 245 | 1483552 |
| @wordpress/interface | 9.36.1 | `2d689d4f6d5c` | 101 | 336771 |
| @wordpress/core-data | 7.51.1 | `2d689d4f6d5c` | 846 | 3457684 |
| @wordpress/patterns | 2.51.1 | `2d689d4f6d5c` | 123 | 396187 |
| @wordpress/reusable-blocks | 5.51.1 | `2d689d4f6d5c` | 62 | 178913 |
| @wordpress/dataviews | 17.2.1 | `2d689d4f6d5c` | 1240 | 6707581 |
| @wordpress/format-library | 5.51.1 | `2d689d4f6d5c` | 129 | 463619 |
| @wordpress/block-editor | 16.0.1 | `2d689d4f6d5c` | 3253 | 17900409 |
| @wordpress/block-library | 10.2.1 | `2d689d4f6d5c` | 5345 | 18516134 |
| @wordpress/list-reusable-blocks | 5.51.1 | `2d689d4f6d5c` | 58 | 118773 |
| @wordpress/media-editor | 0.14.1 | `2d689d4f6d5c` | 508 | 3175230 |
| @wordpress/media-fields | 0.16.1 | `2d689d4f6d5c` | 186 | 308323 |
| @wordpress/widget-primitives | 0.3.1 | `2d689d4f6d5c` | 92 | 219866 |
| @wordpress/views | 1.18.1 | `2d689d4f6d5c` | 62 | 179860 |
| @wordpress/core-commands | 1.51.1 | `2d689d4f6d5c` | 35 | 169168 |
| @wordpress/widgets | 4.51.1 | `2d689d4f6d5c` | 113 | 347184 |
| @wordpress/global-styles-ui | 1.18.1 | `2d689d4f6d5c` | 717 | 4585346 |
| @wordpress/widget-dashboard | 0.3.1 | `2d689d4f6d5c` | 434 | 986331 |
| @wordpress/media-utils | 5.51.1 | `2d689d4f6d5c` | 174 | 545778 |
| @wordpress/fields | 0.43.1 | `2d689d4f6d5c` | 546 | 1345421 |
| @wordpress/customize-widgets | 5.51.1 | `2d689d4f6d5c` | 206 | 607852 |
| @wordpress/edit-widgets | 6.51.1 | `2d689d4f6d5c` | 254 | 844735 |
| @wordpress/editor | 14.51.1 | `2d689d4f6d5c` | 2576 | 9786815 |
| @wordpress/block-directory | 5.51.1 | `2d689d4f6d5c` | 149 | 403775 |
| @wordpress/edit-post | 8.51.1 | `2d689d4f6d5c` | 199 | 828588 |
| @wordpress/lazy-editor | 1.17.1 | `2d689d4f6d5c` | 61 | 136895 |
| @wordpress/edit-site | 7.0.1 | `2d689d4f6d5c` | 690 | 3176550 |
| @wordpress/boot | 0.18.1 | `2d689d4f6d5c` | 161 | 351813 |

</details>

### wp-7.1: consumer installs

- Pass: `@wordpress/escape-html@3.51.1`: require 7 exports, import 7 exports, types `build-types` present
- Pass: `@wordpress/hooks@4.51.1`: require 22 exports, import 22 exports, types `build-types` present
- Pass: `@wordpress/i18n@6.24.1`: require 13 exports, import 13 exports, types `build-types` present
- Pass: `@wordpress/element@8.3.1`: require 45 exports, import 45 exports, types `build-types` present

## already-tagged-head

Bugfix release on `wp/latest` with no new commits, so HEAD is the previous version commit and has its package tags.

| Step | Expected | Exit | Uploads | Rejected pushes | Duration |
| --- | --- | ---: | ---: | ---: | ---: |
| 1. release | success | 0 | 0 | 0 | 0.8 min |

### already-tagged-head: checks

- Pass: step 1 ends in success
- Pass: the starting HEAD has a package release tag
- Pass: nothing is uploaded
- Pass: no remote refs are pushed
- Pass: remote refs are unchanged
- Pass: no prepared release refs remain

### already-tagged-head: Git

Version commits: none. Package tags created: 0 (0 annotated).


### already-tagged-head: registry

Uploads: 0. Requests: POST 200 ×1, GET 200 ×2201.

## no-reachable-tag

Bugfix release on `wp/latest` after one change to `@wordpress/escape-html`, with no release tags in the remote.

Input commits: `trunk` at `8d9e1c7170be74dbc5cc3795f973f23e21e9cfb8`, `wp/latest` at `2f030acb23c87ca83f236b59265145b5d61bf0b9`.

| Step | Expected | Exit | Uploads | Rejected pushes | Duration |
| --- | --- | ---: | ---: | ---: | ---: |
| 1. release | success | 0 | 120 | 0 | 4.0 min |

### no-reachable-tag: checks

- Pass: step 1 ends in success
- Pass: all package tags point to one version commit
- Pass: every uploaded version has a pushed package tag
- Pass: every pushed package tag has an uploaded version
- Pass: every upload records the version commit as gitHead
- Pass: the latest dist-tag points at every uploaded version
- Pass: wp/latest contains the version commit
- Pass: no prepared release refs remain
- Pass: trunk received the version commit backport
- Pass: every eligible package is uploaded once (120 uploads, 120 eligible, 0 missing)

### no-reachable-tag: Git

Version commits: `5ca66f7dbcc19677ba1e00107501b68cf3e02097`. Package tags created: 120 (120 annotated).

- `trunk`: `455c98af736b` Update changelog files (2 files); `ff94e28fb01a` chore(release): publish (121 files)
- `wp/latest`: `7556d4f95fec` Update changelog files (2 files); `5ca66f7dbcc1` chore(release): publish (121 files)

### no-reachable-tag: registry

Uploads: 120. Requests: POST 200 ×2, GET 200 ×2563, GET 404 ×14, PUT 201 publish ×120.

<details><summary>Uploaded versions</summary>

| Package | Version | gitHead | Files | Unpacked bytes |
| --- | --- | --- | ---: | ---: |
| @wordpress/blob | 5.3.1 | `5ca66f7dbcc1` | 9 | 55305 |
| @wordpress/asset-loader | 2.3.1 | `5ca66f7dbcc1` | 10 | 93021 |
| @wordpress/autop | 5.3.1 | `5ca66f7dbcc1` | 9 | 102472 |
| @wordpress/dependency-extraction-webpack-plugin | 7.3.1 | `5ca66f7dbcc1` | 6 | 76302 |
| @wordpress/dom-ready | 5.3.1 | `5ca66f7dbcc1` | 9 | 43434 |
| @wordpress/e2e-test-utils-playwright | 3.4.1 | `5ca66f7dbcc1` | 243 | 327635 |
| @wordpress/babel-plugin-import-jsx-pragma | 6.3.1 | `5ca66f7dbcc1` | 4 | 44983 |
| @wordpress/babel-plugin-makepot | 7.3.1 | `5ca66f7dbcc1` | 4 | 49961 |
| @wordpress/base-styles | 15.2.1 | `5ca66f7dbcc1` | 19 | 117676 |
| @wordpress/block-serialization-spec-parser | 6.3.1 | `5ca66f7dbcc1` | 11 | 169917 |
| @wordpress/create-block-tutorial-template | 5.3.1 | `5ca66f7dbcc1` | 11 | 55671 |
| @wordpress/create-block | 5.3.1 | `5ca66f7dbcc1` | 36 | 99918 |
| @wordpress/browserslist-config | 7.3.1 | `5ca66f7dbcc1` | 4 | 39393 |
| @wordpress/design-system-mcp | 0.18.1 | `5ca66f7dbcc1` | 55 | 116755 |
| @wordpress/docgen | 4.2.1 | `5ca66f7dbcc1` | 18 | 92399 |
| @wordpress/env | 12.3.1 | `5ca66f7dbcc1` | 81 | 459429 |
| @wordpress/hooks | 5.3.1 | `5ca66f7dbcc1` | 86 | 194099 |
| @wordpress/html-entities | 5.3.1 | `5ca66f7dbcc1` | 11 | 51445 |
| @wordpress/interactivity | 8.3.1 | `5ca66f7dbcc1` | 157 | 612582 |
| @wordpress/is-shallow-equal | 6.3.1 | `5ca66f7dbcc1` | 24 | 63611 |
| @wordpress/kebab-case | 2.3.1 | `5ca66f7dbcc1` | 11 | 49277 |
| @wordpress/escape-html | 4.3.1 | `5ca66f7dbcc1` | 15 | 66254 |
| @wordpress/create-block-interactive-template | 3.3.1 | `5ca66f7dbcc1` | 22 | 63759 |
| @wordpress/latex-to-mathml | 2.3.1 | `5ca66f7dbcc1` | 18 | 53842 |
| @wordpress/npm-package-json-lint-config | 6.3.1 | `5ca66f7dbcc1` | 4 | 42716 |
| @wordpress/postcss-themes | 7.3.1 | `5ca66f7dbcc1` | 4 | 40441 |
| @wordpress/prettier-config | 5.3.1 | `5ca66f7dbcc1` | 4 | 39791 |
| @wordpress/priority-queue | 4.3.1 | `5ca66f7dbcc1` | 23 | 79183 |
| @wordpress/private-apis | 3.3.1 | `5ca66f7dbcc1` | 16 | 89501 |
| @wordpress/react-inert-value | 2.3.1 | `5ca66f7dbcc1` | 11 | 48318 |
| @wordpress/readable-js-assets-webpack-plugin | 4.3.1 | `5ca66f7dbcc1` | 4 | 40825 |
| @wordpress/redux-routine | 6.3.1 | `5ca66f7dbcc1` | 40 | 82294 |
| @wordpress/shortcode | 5.3.1 | `5ca66f7dbcc1` | 16 | 115044 |
| @wordpress/style-engine | 3.3.1 | `5ca66f7dbcc1` | 142 | 331711 |
| @wordpress/token-list | 4.3.1 | `5ca66f7dbcc1` | 11 | 82184 |
| @wordpress/url | 5.3.1 | `5ca66f7dbcc1` | 214 | 339085 |
| @wordpress/warning | 4.3.1 | `5ca66f7dbcc1` | 19 | 50953 |
| @wordpress/wordcount | 5.3.1 | `5ca66f7dbcc1` | 86 | 115245 |
| @wordpress/worker-threads | 2.3.1 | `5ca66f7dbcc1` | 32 | 118837 |
| @wordpress/block-serialization-default-parser | 6.3.1 | `5ca66f7dbcc1` | 9 | 121267 |
| @wordpress/postcss-plugins-preset | 6.3.1 | `5ca66f7dbcc1` | 4 | 38792 |
| @wordpress/deprecated | 5.3.1 | `5ca66f7dbcc1` | 9 | 54981 |
| @wordpress/i18n | 7.3.1 | `5ca66f7dbcc1` | 39 | 178073 |
| @wordpress/undo-manager | 2.3.1 | `5ca66f7dbcc1` | 16 | 76388 |
| @wordpress/element | 10.3.1 | `5ca66f7dbcc1` | 68 | 353130 |
| @wordpress/style-runtime | 0.17.1 | `5ca66f7dbcc1` | 10 | 67257 |
| @wordpress/route | 0.27.1 | `5ca66f7dbcc1` | 24 | 56701 |
| @wordpress/babel-preset-default | 10.3.1 | `5ca66f7dbcc1` | 9 | 160513 |
| @wordpress/video-conversion | 0.12.1 | `5ca66f7dbcc1` | 33 | 2785003 |
| @wordpress/vips | 5.3.1 | `5ca66f7dbcc1` | 54 | 99945204 |
| @wordpress/api-fetch | 8.3.1 | `5ca66f7dbcc1` | 102 | 241947 |
| @wordpress/date | 6.3.1 | `5ca66f7dbcc1` | 16 | 168226 |
| @wordpress/dom | 5.3.1 | `5ca66f7dbcc1` | 364 | 596368 |
| @wordpress/a11y | 5.3.1 | `5ca66f7dbcc1` | 45 | 78091 |
| @wordpress/primitives | 5.3.1 | `5ca66f7dbcc1` | 45 | 70373 |
| @wordpress/keycodes | 5.3.1 | `5ca66f7dbcc1` | 21 | 124603 |
| @wordpress/react-i18n | 5.3.1 | `5ca66f7dbcc1` | 10 | 63806 |
| @wordpress/preferences-persistence | 3.3.1 | `5ca66f7dbcc1` | 132 | 280465 |
| @wordpress/sync | 3.3.1 | `5ca66f7dbcc1` | 155 | 1020397 |
| @wordpress/interactivity-router | 3.3.1 | `5ca66f7dbcc1` | 91 | 662200 |
| @wordpress/icons | 21.1.1 | `5ca66f7dbcc1` | 2745 | 1933384 |
| @wordpress/compose | 9.3.1 | `5ca66f7dbcc1` | 405 | 917947 |
| @wordpress/e2e-tests | 10.3.1 | `5ca66f7dbcc1` | 362 | 479968 |
| @wordpress/router | 2.3.1 | `5ca66f7dbcc1` | 36 | 96977 |
| @wordpress/data | 11.3.1 | `5ca66f7dbcc1` | 291 | 1066235 |
| @wordpress/theme | 5.1.1 | `5ca66f7dbcc1` | 77 | 595848 |
| @wordpress/keyboard-shortcuts | 6.3.1 | `5ca66f7dbcc1` | 69 | 194936 |
| @wordpress/abilities | 0.27.1 | `5ca66f7dbcc1` | 72 | 321823 |
| @wordpress/data-controls | 5.3.1 | `5ca66f7dbcc1` | 11 | 72809 |
| @wordpress/nux | 11.3.1 | `5ca66f7dbcc1` | 41 | 68721 |
| @wordpress/rich-text | 9.0.1 | `5ca66f7dbcc1` | 443 | 1075960 |
| @wordpress/upload-media | 0.46.1 | `5ca66f7dbcc1` | 243 | 1608169 |
| @wordpress/viewport | 7.3.1 | `5ca66f7dbcc1` | 68 | 107111 |
| @wordpress/reusable-blocks | 7.3.1 | `5ca66f7dbcc1` | 37 | 69395 |
| @wordpress/theme-build-tools | 1.2.1 | `5ca66f7dbcc1` | 27 | 86119 |
| @wordpress/eslint-plugin | 29.0.1 | `5ca66f7dbcc1` | 103 | 311246 |
| @wordpress/core-abilities | 0.26.1 | `5ca66f7dbcc1` | 10 | 61866 |
| @wordpress/ui | 0.28.1 | `5ca66f7dbcc1` | 2757 | 13169020 |
| @wordpress/annotations | 4.3.1 | `5ca66f7dbcc1` | 70 | 159779 |
| @wordpress/blocks | 17.3.1 | `5ca66f7dbcc1` | 511 | 2350839 |
| @wordpress/stylelint-config | 27.3.1 | `5ca66f7dbcc1` | 8 | 33924 |
| @wordpress/build | 0.29.1 | `5ca66f7dbcc1` | 37 | 299423 |
| @wordpress/grid | 0.13.1 | `5ca66f7dbcc1` | 175 | 1174318 |
| @wordpress/components | 45.1.1 | `5ca66f7dbcc1` | 4115 | 16211730 |
| @wordpress/scripts | 37.3.1 | `5ca66f7dbcc1` | 47 | 177820 |
| @wordpress/global-styles-engine | 2.3.1 | `5ca66f7dbcc1` | 210 | 1201633 |
| @wordpress/admin-ui | 3.3.1 | `5ca66f7dbcc1` | 67 | 246082 |
| @wordpress/image-cropper | 2.3.1 | `5ca66f7dbcc1` | 50 | 148112 |
| @wordpress/image-editor | 0.2.1 | `5ca66f7dbcc1` | 255 | 1516456 |
| @wordpress/dataviews | 22.2.1 | `5ca66f7dbcc1` | 1297 | 6417730 |
| @wordpress/notices | 6.3.1 | `5ca66f7dbcc1` | 114 | 289804 |
| @wordpress/plugins | 8.3.1 | `5ca66f7dbcc1` | 48 | 126834 |
| @wordpress/server-side-render | 7.3.1 | `5ca66f7dbcc1` | 37 | 129662 |
| @wordpress/preferences | 5.3.1 | `5ca66f7dbcc1` | 134 | 196344 |
| @wordpress/widget-primitives | 0.13.1 | `5ca66f7dbcc1` | 155 | 416382 |
| @wordpress/commands | 2.3.1 | `5ca66f7dbcc1` | 115 | 300574 |
| @wordpress/interface | 11.3.1 | `5ca66f7dbcc1` | 174 | 365932 |
| @wordpress/widget-dashboard | 0.13.1 | `5ca66f7dbcc1` | 558 | 1618398 |
| @wordpress/patterns | 3.3.1 | `5ca66f7dbcc1` | 198 | 491757 |
| @wordpress/core-data | 9.3.1 | `5ca66f7dbcc1` | 906 | 4304927 |
| @wordpress/block-library | 12.3.1 | `5ca66f7dbcc1` | 7498 | 19527121 |
| @wordpress/block-editor | 20.2.1 | `5ca66f7dbcc1` | 5224 | 21621699 |
| @wordpress/core-commands | 2.3.1 | `5ca66f7dbcc1` | 57 | 165578 |
| @wordpress/list-reusable-blocks | 6.3.1 | `5ca66f7dbcc1` | 45 | 97675 |
| @wordpress/media-fields | 0.26.1 | `5ca66f7dbcc1` | 167 | 269996 |
| @wordpress/media-editor | 0.24.1 | `5ca66f7dbcc1` | 243 | 976810 |
| @wordpress/views | 3.3.1 | `5ca66f7dbcc1` | 57 | 193751 |
| @wordpress/widgets | 5.3.1 | `5ca66f7dbcc1` | 163 | 357717 |
| @wordpress/format-library | 6.3.1 | `5ca66f7dbcc1` | 164 | 508848 |
| @wordpress/media-utils | 6.3.1 | `5ca66f7dbcc1` | 216 | 849244 |
| @wordpress/global-styles-ui | 2.3.1 | `5ca66f7dbcc1` | 743 | 4461772 |
| @wordpress/edit-widgets | 7.3.1 | `5ca66f7dbcc1` | 344 | 877491 |
| @wordpress/fields | 0.53.1 | `5ca66f7dbcc1` | 39 | 283113 |
| @wordpress/customize-widgets | 6.3.1 | `5ca66f7dbcc1` | 281 | 623003 |
| @wordpress/editor | 16.3.1 | `5ca66f7dbcc1` | 2828 | 11070318 |
| @wordpress/lazy-editor | 2.3.1 | `5ca66f7dbcc1` | 58 | 138608 |
| @wordpress/block-directory | 6.3.1 | `5ca66f7dbcc1` | 189 | 392778 |
| @wordpress/edit-site | 8.3.1 | `5ca66f7dbcc1` | 845 | 2574878 |
| @wordpress/edit-post | 9.3.1 | `5ca66f7dbcc1` | 266 | 825199 |
| @wordpress/boot | 0.28.1 | `5ca66f7dbcc1` | 191 | 619620 |

</details>

## partial-publish-resume

Bugfix release whose uploads fail after 10 packages; a rerun from a fresh checkout resumes it.

Input commits: `trunk` at `8d9e1c7170be74dbc5cc3795f973f23e21e9cfb8`, `wp/latest` at `2f030acb23c87ca83f236b59265145b5d61bf0b9`.

| Step | Expected | Exit | Uploads | Rejected pushes | Duration |
| --- | --- | ---: | ---: | ---: | ---: |
| 1. uploads fail after 10 packages | failure | 1 | 10 | 0 | 4.6 min |
| 2. resume from a fresh checkout | success | 0 | 53 | 0 | 3.1 min |

Last CLI output of each failed step:

```text
lerna ERR! errno "undefined" is not a valid exit code - exiting with code 1
lerna WARN notice Package failed to publish: @wordpress/upload-media
lerna ERR! E500 Rehearsal fault: upload rejected
lerna ERR! errno "undefined" is not a valid exit code - exiting with code 1
lerna WARN notice Package failed to publish: @wordpress/eslint-plugin
lerna ERR! E500 Rehearsal fault: upload rejected
lerna ERR! errno "undefined" is not a valid exit code - exiting with code 1
lerna WARN notice Package failed to publish: @wordpress/reusable-blocks
lerna ERR! E500 Rehearsal fault: upload rejected
lerna ERR! errno "undefined" is not a valid exit code - exiting with code 1
lerna WARN notice Package failed to publish: @wordpress/nux
lerna ERR! E500 Rehearsal fault: upload rejected
lerna ERR! errno "undefined" is not a valid exit code - exiting with code 1
lerna WARN notice Package failed to publish: @wordpress/theme-build-tools
lerna ERR! E500 Rehearsal fault: upload rejected
lerna ERR! errno "undefined" is not a valid exit code - exiting with code 1
lerna WARN notice Package failed to publish: @wordpress/rich-text
lerna ERR! E500 Rehearsal fault: upload rejected
lerna ERR! errno "undefined" is not a valid exit code - exiting with code 1
lerna WARN notice Package failed to publish: @wordpress/ui
lerna ERR! E500 Rehearsal fault: upload rejected
lerna ERR! errno "undefined" is not a valid exit code - exiting with code 1
npm exec --no -- lerna publish from-package --dist-tag latest --git-head 74ca50d7b8296eab5048dcdd8f896121af2244c4 --yes --no-verify-access failed (exit code 1).

[exit 1 after 278809ms]
```


### partial-publish-resume: checks

- Pass: step 1 ends in failure
- Pass: step 2 ends in success
- Pass: all package tags point to one version commit
- Pass: every uploaded version has a pushed package tag
- Pass: every pushed package tag has an uploaded version
- Pass: every upload records the version commit as gitHead
- Pass: the latest dist-tag points at every uploaded version
- Pass: wp/latest contains the version commit
- Pass: no prepared release refs remain
- Pass: trunk received the version commit backport
- Pass: the first run uploads 10 versions and the resumed run uploads more
- Pass: the resumed run uploads only versions the first run did not
- Pass: the resumed run publishes the commit prepared by the first run

### partial-publish-resume: Git

Version commits: `74ca50d7b8296eab5048dcdd8f896121af2244c4`. Package tags created: 63 (63 annotated).

- `trunk`: `455c98af736b` Update changelog files (2 files); `233eea406c67` chore(release): publish (64 files)
- `wp/latest`: `7556d4f95fec` Update changelog files (2 files); `74ca50d7b829` chore(release): publish (64 files)

### partial-publish-resume: registry

Uploads: 63. Requests: POST 200 ×3, GET 200 ×5018, GET 404 ×42, PUT 201 publish ×63, PUT 500 publish fail ×22.

<details><summary>Uploaded versions</summary>

| Package | Version | gitHead | Files | Unpacked bytes |
| --- | --- | --- | ---: | ---: |
| @wordpress/escape-html | 4.3.1 | `74ca50d7b829` | 15 | 66254 |
| @wordpress/element | 10.3.1 | `74ca50d7b829` | 68 | 353130 |
| @wordpress/primitives | 5.3.1 | `74ca50d7b829` | 45 | 70373 |
| @wordpress/compose | 9.3.1 | `74ca50d7b829` | 405 | 917947 |
| @wordpress/icons | 21.1.1 | `74ca50d7b829` | 2745 | 1933384 |
| @wordpress/react-i18n | 5.3.1 | `74ca50d7b829` | 10 | 63806 |
| @wordpress/data | 11.3.1 | `74ca50d7b829` | 291 | 1066235 |
| @wordpress/theme | 5.1.1 | `74ca50d7b829` | 77 | 595848 |
| @wordpress/router | 2.3.1 | `74ca50d7b829` | 36 | 96977 |
| @wordpress/abilities | 0.27.1 | `74ca50d7b829` | 72 | 321823 |
| @wordpress/core-abilities | 0.26.1 | `74ca50d7b829` | 10 | 61866 |
| @wordpress/data-controls | 5.3.1 | `74ca50d7b829` | 11 | 72809 |
| @wordpress/keyboard-shortcuts | 6.3.1 | `74ca50d7b829` | 69 | 194936 |
| @wordpress/rich-text | 9.0.1 | `74ca50d7b829` | 443 | 1075960 |
| @wordpress/nux | 11.3.1 | `74ca50d7b829` | 41 | 68721 |
| @wordpress/eslint-plugin | 29.0.1 | `74ca50d7b829` | 103 | 311246 |
| @wordpress/upload-media | 0.46.1 | `74ca50d7b829` | 243 | 1608169 |
| @wordpress/reusable-blocks | 7.3.1 | `74ca50d7b829` | 37 | 69395 |
| @wordpress/viewport | 7.3.1 | `74ca50d7b829` | 68 | 107111 |
| @wordpress/ui | 0.28.1 | `74ca50d7b829` | 2757 | 13169020 |
| @wordpress/theme-build-tools | 1.2.1 | `74ca50d7b829` | 27 | 86119 |
| @wordpress/annotations | 4.3.1 | `74ca50d7b829` | 70 | 159779 |
| @wordpress/blocks | 17.3.1 | `74ca50d7b829` | 511 | 2350839 |
| @wordpress/grid | 0.13.1 | `74ca50d7b829` | 175 | 1174318 |
| @wordpress/stylelint-config | 27.3.1 | `74ca50d7b829` | 8 | 33924 |
| @wordpress/build | 0.29.1 | `74ca50d7b829` | 37 | 299423 |
| @wordpress/components | 45.1.1 | `74ca50d7b829` | 4115 | 16211730 |
| @wordpress/global-styles-engine | 2.3.1 | `74ca50d7b829` | 210 | 1201633 |
| @wordpress/scripts | 37.3.1 | `74ca50d7b829` | 47 | 177820 |
| @wordpress/admin-ui | 3.3.1 | `74ca50d7b829` | 67 | 246082 |
| @wordpress/image-cropper | 2.3.1 | `74ca50d7b829` | 50 | 148112 |
| @wordpress/notices | 6.3.1 | `74ca50d7b829` | 114 | 289804 |
| @wordpress/server-side-render | 7.3.1 | `74ca50d7b829` | 37 | 129662 |
| @wordpress/plugins | 8.3.1 | `74ca50d7b829` | 48 | 126834 |
| @wordpress/dataviews | 22.2.1 | `74ca50d7b829` | 1297 | 6417730 |
| @wordpress/preferences | 5.3.1 | `74ca50d7b829` | 134 | 196344 |
| @wordpress/image-editor | 0.2.1 | `74ca50d7b829` | 255 | 1516456 |
| @wordpress/widget-primitives | 0.13.1 | `74ca50d7b829` | 155 | 416382 |
| @wordpress/commands | 2.3.1 | `74ca50d7b829` | 115 | 300574 |
| @wordpress/interface | 11.3.1 | `74ca50d7b829` | 174 | 365932 |
| @wordpress/widget-dashboard | 0.13.1 | `74ca50d7b829` | 558 | 1618398 |
| @wordpress/patterns | 3.3.1 | `74ca50d7b829` | 198 | 491757 |
| @wordpress/core-data | 9.3.1 | `74ca50d7b829` | 906 | 4304927 |
| @wordpress/block-library | 12.3.1 | `74ca50d7b829` | 7498 | 19527121 |
| @wordpress/core-commands | 2.3.1 | `74ca50d7b829` | 57 | 165578 |
| @wordpress/list-reusable-blocks | 6.3.1 | `74ca50d7b829` | 45 | 97675 |
| @wordpress/media-editor | 0.24.1 | `74ca50d7b829` | 243 | 976810 |
| @wordpress/media-fields | 0.26.1 | `74ca50d7b829` | 167 | 269996 |
| @wordpress/views | 3.3.1 | `74ca50d7b829` | 57 | 193751 |
| @wordpress/block-editor | 20.2.1 | `74ca50d7b829` | 5224 | 21621699 |
| @wordpress/media-utils | 6.3.1 | `74ca50d7b829` | 216 | 849244 |
| @wordpress/format-library | 6.3.1 | `74ca50d7b829` | 164 | 508848 |
| @wordpress/global-styles-ui | 2.3.1 | `74ca50d7b829` | 743 | 4461772 |
| @wordpress/widgets | 5.3.1 | `74ca50d7b829` | 163 | 357717 |
| @wordpress/fields | 0.53.1 | `74ca50d7b829` | 39 | 283113 |
| @wordpress/editor | 16.3.1 | `74ca50d7b829` | 2828 | 11070318 |
| @wordpress/edit-widgets | 7.3.1 | `74ca50d7b829` | 344 | 877491 |
| @wordpress/customize-widgets | 6.3.1 | `74ca50d7b829` | 281 | 623003 |
| @wordpress/lazy-editor | 2.3.1 | `74ca50d7b829` | 58 | 138608 |
| @wordpress/block-directory | 6.3.1 | `74ca50d7b829` | 189 | 392778 |
| @wordpress/edit-post | 9.3.1 | `74ca50d7b829` | 266 | 825199 |
| @wordpress/edit-site | 8.3.1 | `74ca50d7b829` | 845 | 2574878 |
| @wordpress/boot | 0.28.1 | `74ca50d7b829` | 191 | 619620 |

</details>

## development-partial-publish-resume

Development release whose uploads fail after 10 packages; a rerun from a fresh checkout resumes it.

| Step | Expected | Exit | Uploads | Rejected pushes | Duration |
| --- | --- | ---: | ---: | ---: | ---: |
| 1. uploads fail after 10 packages | failure | 1 | 10 | 0 | 5.3 min |
| 2. resume from a fresh checkout | success | 0 | 110 | 0 | 3.2 min |

Last CLI output of each failed step:

```text
lerna ERR! errno "undefined" is not a valid exit code - exiting with code 1
lerna WARN notice Package failed to publish: @wordpress/style-runtime
lerna ERR! E500 Rehearsal fault: upload rejected
lerna ERR! errno "undefined" is not a valid exit code - exiting with code 1
lerna WARN notice Package failed to publish: @wordpress/token-list
lerna ERR! E500 Rehearsal fault: upload rejected
lerna ERR! errno "undefined" is not a valid exit code - exiting with code 1
lerna WARN notice Package failed to publish: @wordpress/url
lerna ERR! E500 Rehearsal fault: upload rejected
lerna ERR! errno "undefined" is not a valid exit code - exiting with code 1
lerna WARN notice Package failed to publish: @wordpress/warning
lerna ERR! E500 Rehearsal fault: upload rejected
lerna ERR! errno "undefined" is not a valid exit code - exiting with code 1
lerna WARN notice Package failed to publish: @wordpress/wordcount
lerna ERR! E500 Rehearsal fault: upload rejected
lerna ERR! errno "undefined" is not a valid exit code - exiting with code 1
lerna WARN notice Package failed to publish: @wordpress/worker-threads
lerna ERR! E500 Rehearsal fault: upload rejected
lerna ERR! errno "undefined" is not a valid exit code - exiting with code 1
lerna WARN notice Package failed to publish: @wordpress/readable-js-assets-webpack-plugin
lerna ERR! E500 Rehearsal fault: upload rejected
lerna ERR! errno "undefined" is not a valid exit code - exiting with code 1
npm exec --no -- lerna publish from-package --dist-tag next --git-head 2a87ab600ef5c5fb95f6df5ae7b781b7c838fbca --yes --no-verify-access failed (exit code 1).

[exit 1 after 315973ms]
```


### development-partial-publish-resume: checks

- Pass: step 1 ends in failure
- Pass: step 2 ends in success
- Pass: all package tags point to one version commit
- Pass: every uploaded version has a pushed package tag
- Pass: every pushed package tag has an uploaded version
- Pass: every upload records the version commit as gitHead
- Pass: the next dist-tag points at every uploaded version
- Pass: wp/next contains the version commit
- Pass: no prepared release refs remain
- Pass: the first run uploads 10 versions and the resumed run uploads more
- Pass: the resumed run uploads only versions the first run did not
- Pass: the resumed run publishes the commit prepared by the first run

### development-partial-publish-resume: Git

Version commits: `2a87ab600ef5c5fb95f6df5ae7b781b7c838fbca`. Package tags created: 120 (120 annotated).

- `wp/next`: `c788f318df1f` Merge changes published in the Gutenberg plugin "trunk" branch (11582 files); `abce9d532247` Update changelog files (84 files); `2a87ab600ef5` chore(release): publish (121 files)

### development-partial-publish-resume: registry

Uploads: 120. Requests: POST 200 ×3, GET 200 ×5114, GET 404 ×42, PUT 201 publish ×120, PUT 500 publish fail ×62.

<details><summary>Uploaded versions</summary>

| Package | Version | gitHead | Files | Unpacked bytes |
| --- | --- | --- | ---: | ---: |
| @wordpress/autop | 5.3.1-next.v.202612091300.0 | `2a87ab600ef5` | 9 | 102494 |
| @wordpress/asset-loader | 2.3.1-next.v.202612091300.0 | `2a87ab600ef5` | 10 | 93043 |
| @wordpress/blob | 5.3.1-next.v.202612091300.0 | `2a87ab600ef5` | 9 | 55327 |
| @wordpress/block-serialization-spec-parser | 6.4.1-next.v.202612091300.0 | `2a87ab600ef5` | 12 | 172012 |
| @wordpress/dependency-extraction-webpack-plugin | 8.0.1-next.v.202612091300.0 | `2a87ab600ef5` | 6 | 79229 |
| @wordpress/e2e-test-utils-playwright | 3.4.1-next.v.202612091300.0 | `2a87ab600ef5` | 243 | 327657 |
| @wordpress/dom-ready | 5.3.1-next.v.202612091300.0 | `2a87ab600ef5` | 9 | 43456 |
| @wordpress/babel-plugin-import-jsx-pragma | 6.3.1-next.v.202612091300.0 | `2a87ab600ef5` | 4 | 45005 |
| @wordpress/babel-plugin-makepot | 7.3.1-next.v.202612091300.0 | `2a87ab600ef5` | 4 | 49983 |
| @wordpress/create-block | 5.3.2-next.v.202612091300.0 | `2a87ab600ef5` | 37 | 100735 |
| @wordpress/block-serialization-default-parser | 6.3.1-next.v.202612091300.0 | `2a87ab600ef5` | 9 | 121311 |
| @wordpress/escape-html | 4.3.1-next.v.202612091300.0 | `2a87ab600ef5` | 15 | 66186 |
| @wordpress/hooks | 5.3.1-next.v.202612091300.0 | `2a87ab600ef5` | 86 | 194121 |
| @wordpress/html-entities | 5.3.1-next.v.202612091300.0 | `2a87ab600ef5` | 11 | 51467 |
| @wordpress/npm-package-json-lint-config | 6.3.1-next.v.202612091300.0 | `2a87ab600ef5` | 4 | 42738 |
| @wordpress/interactivity | 8.3.1-next.v.202612091300.0 | `2a87ab600ef5` | 157 | 612538 |
| @wordpress/is-shallow-equal | 6.3.1-next.v.202612091300.0 | `2a87ab600ef5` | 24 | 63633 |
| @wordpress/base-styles | 15.3.1-next.v.202612091300.0 | `2a87ab600ef5` | 19 | 118743 |
| @wordpress/kebab-case | 2.3.1-next.v.202612091300.0 | `2a87ab600ef5` | 11 | 49299 |
| @wordpress/latex-to-mathml | 2.3.1-next.v.202612091300.0 | `2a87ab600ef5` | 18 | 53864 |
| @wordpress/browserslist-config | 7.3.1-next.v.202612091300.0 | `2a87ab600ef5` | 4 | 39415 |
| @wordpress/create-block-interactive-template | 3.3.1-next.v.202612091300.0 | `2a87ab600ef5` | 22 | 63781 |
| @wordpress/prettier-config | 5.3.1-next.v.202612091300.0 | `2a87ab600ef5` | 4 | 39813 |
| @wordpress/create-block-tutorial-template | 5.3.1-next.v.202612091300.0 | `2a87ab600ef5` | 11 | 55693 |
| @wordpress/docgen | 4.2.1-next.v.202612091300.0 | `2a87ab600ef5` | 18 | 92421 |
| @wordpress/postcss-themes | 7.3.1-next.v.202612091300.0 | `2a87ab600ef5` | 4 | 40463 |
| @wordpress/design-system-mcp | 0.18.2-next.v.202612091300.0 | `2a87ab600ef5` | 55 | 117076 |
| @wordpress/env | 12.3.2-next.v.202612091300.0 | `2a87ab600ef5` | 85 | 473072 |
| @wordpress/priority-queue | 4.3.1-next.v.202612091300.0 | `2a87ab600ef5` | 23 | 79205 |
| @wordpress/private-apis | 3.3.1-next.v.202612091300.0 | `2a87ab600ef5` | 16 | 90117 |
| @wordpress/react-inert-value | 2.3.1-next.v.202612091300.0 | `2a87ab600ef5` | 11 | 48340 |
| @wordpress/readable-js-assets-webpack-plugin | 4.3.1-next.v.202612091300.0 | `2a87ab600ef5` | 4 | 40781 |
| @wordpress/redux-routine | 6.3.1-next.v.202612091300.0 | `2a87ab600ef5` | 40 | 82316 |
| @wordpress/shortcode | 5.3.1-next.v.202612091300.0 | `2a87ab600ef5` | 16 | 115066 |
| @wordpress/style-engine | 3.3.1-next.v.202612091300.0 | `2a87ab600ef5` | 142 | 331733 |
| @wordpress/style-runtime | 0.17.1-next.v.202612091300.0 | `2a87ab600ef5` | 10 | 67279 |
| @wordpress/token-list | 4.3.1-next.v.202612091300.0 | `2a87ab600ef5` | 11 | 82206 |
| @wordpress/url | 5.4.1-next.v.202612091300.0 | `2a87ab600ef5` | 214 | 341706 |
| @wordpress/warning | 4.3.1-next.v.202612091300.0 | `2a87ab600ef5` | 19 | 50975 |
| @wordpress/wordcount | 5.3.1-next.v.202612091300.0 | `2a87ab600ef5` | 86 | 115267 |
| @wordpress/worker-threads | 2.3.1-next.v.202612091300.0 | `2a87ab600ef5` | 32 | 118839 |
| @wordpress/element | 10.3.1-next.v.202612091300.0 | `2a87ab600ef5` | 68 | 353174 |
| @wordpress/deprecated | 5.3.1-next.v.202612091300.0 | `2a87ab600ef5` | 9 | 55025 |
| @wordpress/i18n | 7.3.1-next.v.202612091300.0 | `2a87ab600ef5` | 39 | 178117 |
| @wordpress/undo-manager | 2.3.1-next.v.202612091300.0 | `2a87ab600ef5` | 16 | 76432 |
| @wordpress/postcss-plugins-preset | 6.3.1-next.v.202612091300.0 | `2a87ab600ef5` | 4 | 38836 |
| @wordpress/route | 0.27.1-next.v.202612091300.0 | `2a87ab600ef5` | 24 | 56745 |
| @wordpress/babel-preset-default | 10.3.1-next.v.202612091300.0 | `2a87ab600ef5` | 9 | 160579 |
| @wordpress/video-conversion | 0.12.1-next.v.202612091300.0 | `2a87ab600ef5` | 33 | 2784920 |
| @wordpress/primitives | 5.3.1-next.v.202612091300.0 | `2a87ab600ef5` | 45 | 70417 |
| @wordpress/dom | 5.4.1-next.v.202612091300.0 | `2a87ab600ef5` | 364 | 596560 |
| @wordpress/date | 6.3.1-next.v.202612091300.0 | `2a87ab600ef5` | 16 | 168270 |
| @wordpress/a11y | 5.3.1-next.v.202612091300.0 | `2a87ab600ef5` | 45 | 78157 |
| @wordpress/api-fetch | 8.4.1-next.v.202612091300.0 | `2a87ab600ef5` | 102 | 243561 |
| @wordpress/keycodes | 5.3.2-next.v.202612091300.0 | `2a87ab600ef5` | 21 | 126797 |
| @wordpress/react-i18n | 5.3.1-next.v.202612091300.0 | `2a87ab600ef5` | 10 | 63872 |
| @wordpress/preferences-persistence | 3.3.1-next.v.202612091300.0 | `2a87ab600ef5` | 132 | 280509 |
| @wordpress/interactivity-router | 3.3.1-next.v.202612091300.0 | `2a87ab600ef5` | 91 | 662255 |
| @wordpress/sync | 3.3.1-next.v.202612091300.0 | `2a87ab600ef5` | 155 | 1020443 |
| @wordpress/compose | 9.3.2-next.v.202612091300.0 | `2a87ab600ef5` | 405 | 918129 |
| @wordpress/vips | 5.3.2-next.v.202612091300.0 | `2a87ab600ef5` | 54 | 94935312 |
| @wordpress/icons | 21.2.1-next.v.202612091300.0 | `2a87ab600ef5` | 2745 | 1934063 |
| @wordpress/e2e-tests | 11.0.1-next.v.202612091300.0 | `2a87ab600ef5` | 361 | 480271 |
| @wordpress/router | 2.3.1-next.v.202612091300.0 | `2a87ab600ef5` | 36 | 97087 |
| @wordpress/data | 11.3.1-next.v.202612091300.0 | `2a87ab600ef5` | 291 | 1066147 |
| @wordpress/theme | 5.2.1-next.v.202612091300.0 | `2a87ab600ef5` | 80 | 602590 |
| @wordpress/data-controls | 5.3.1-next.v.202612091300.0 | `2a87ab600ef5` | 11 | 72897 |
| @wordpress/keyboard-shortcuts | 6.3.1-next.v.202612091300.0 | `2a87ab600ef5` | 69 | 195024 |
| @wordpress/abilities | 0.28.1-next.v.202612091300.0 | `2a87ab600ef5` | 72 | 325516 |
| @wordpress/rich-text | 9.0.2-next.v.202612091300.0 | `2a87ab600ef5` | 443 | 1077588 |
| @wordpress/upload-media | 0.46.1-next.v.202612091300.0 | `2a87ab600ef5` | 243 | 1608055 |
| @wordpress/viewport | 7.3.1-next.v.202612091300.0 | `2a87ab600ef5` | 68 | 107199 |
| @wordpress/nux | 11.3.1-next.v.202612091300.0 | `2a87ab600ef5` | 41 | 68787 |
| @wordpress/reusable-blocks | 7.3.1-next.v.202612091300.0 | `2a87ab600ef5` | 37 | 69461 |
| @wordpress/eslint-plugin | 30.0.1-next.v.202612091300.0 | `2a87ab600ef5` | 109 | 351806 |
| @wordpress/theme-build-tools | 1.2.1-next.v.202612091300.0 | `2a87ab600ef5` | 27 | 86163 |
| @wordpress/annotations | 4.3.1-next.v.202612091300.0 | `2a87ab600ef5` | 70 | 159889 |
| @wordpress/ui | 0.29.1-next.v.202612091300.0 | `2a87ab600ef5` | 2852 | 14104306 |
| @wordpress/blocks | 17.4.1-next.v.202612091300.0 | `2a87ab600ef5` | 511 | 2381168 |
| @wordpress/core-abilities | 0.26.1-next.v.202612091300.0 | `2a87ab600ef5` | 10 | 61954 |
| @wordpress/stylelint-config | 27.3.1-next.v.202612091300.0 | `2a87ab600ef5` | 8 | 34012 |
| @wordpress/build | 0.29.1-next.v.202612091300.0 | `2a87ab600ef5` | 37 | 299533 |
| @wordpress/grid | 0.14.1-next.v.202612091300.0 | `2a87ab600ef5` | 175 | 1174472 |
| @wordpress/components | 45.2.1-next.v.202612091300.0 | `2a87ab600ef5` | 4117 | 16233574 |
| @wordpress/global-styles-engine | 2.3.1-next.v.202612091300.0 | `2a87ab600ef5` | 218 | 1231651 |
| @wordpress/scripts | 37.4.1-next.v.202612091300.0 | `2a87ab600ef5` | 48 | 179245 |
| @wordpress/admin-ui | 3.4.1-next.v.202612091300.0 | `2a87ab600ef5` | 61 | 246160 |
| @wordpress/image-cropper | 2.3.1-next.v.202612091300.0 | `2a87ab600ef5` | 50 | 148222 |
| @wordpress/image-editor | 0.2.1-next.v.202612091300.0 | `2a87ab600ef5` | 255 | 1516610 |
| @wordpress/notices | 6.3.1-next.v.202612091300.0 | `2a87ab600ef5` | 114 | 290002 |
| @wordpress/server-side-render | 7.3.1-next.v.202612091300.0 | `2a87ab600ef5` | 37 | 129860 |
| @wordpress/plugins | 8.3.1-next.v.202612091300.0 | `2a87ab600ef5` | 48 | 127010 |
| @wordpress/dataviews | 22.3.1-next.v.202612091300.0 | `2a87ab600ef5` | 1306 | 6422052 |
| @wordpress/preferences | 5.3.2-next.v.202612091300.0 | `2a87ab600ef5` | 141 | 209594 |
| @wordpress/widget-primitives | 0.13.1-next.v.202612091300.0 | `2a87ab600ef5` | 155 | 416481 |
| @wordpress/interface | 11.3.2-next.v.202612091300.0 | `2a87ab600ef5` | 174 | 366147 |
| @wordpress/commands | 2.3.1-next.v.202612091300.0 | `2a87ab600ef5` | 115 | 301041 |
| @wordpress/widget-dashboard | 0.14.1-next.v.202612091300.0 | `2a87ab600ef5` | 559 | 1639334 |
| @wordpress/core-data | 9.4.1-next.v.202612091300.0 | `2a87ab600ef5` | 906 | 4300526 |
| @wordpress/block-library | 12.4.1-next.v.202612091300.0 | `2a87ab600ef5` | 7518 | 19689591 |
| @wordpress/patterns | 3.3.1-next.v.202612091300.0 | `2a87ab600ef5` | 198 | 492817 |
| @wordpress/core-commands | 2.3.1-next.v.202612091300.0 | `2a87ab600ef5` | 57 | 165842 |
| @wordpress/list-reusable-blocks | 6.3.1-next.v.202612091300.0 | `2a87ab600ef5` | 45 | 97964 |
| @wordpress/media-editor | 0.25.1-next.v.202612091300.0 | `2a87ab600ef5` | 243 | 974097 |
| @wordpress/views | 3.3.1-next.v.202612091300.0 | `2a87ab600ef5` | 57 | 193817 |
| @wordpress/media-fields | 0.26.1-next.v.202612091300.0 | `2a87ab600ef5` | 167 | 270180 |
| @wordpress/block-editor | 20.3.1-next.v.202612091300.0 | `2a87ab600ef5` | 5230 | 21820062 |
| @wordpress/media-utils | 6.3.1-next.v.202612091300.0 | `2a87ab600ef5` | 216 | 850661 |
| @wordpress/format-library | 6.3.2-next.v.202612091300.0 | `2a87ab600ef5` | 164 | 507270 |
| @wordpress/widgets | 5.3.1-next.v.202612091300.0 | `2a87ab600ef5` | 163 | 358308 |
| @wordpress/global-styles-ui | 2.3.2-next.v.202612091300.0 | `2a87ab600ef5` | 743 | 4464652 |
| @wordpress/fields | 0.54.1-next.v.202612091300.0 | `2a87ab600ef5` | 39 | 284296 |
| @wordpress/customize-widgets | 6.4.1-next.v.202612091300.0 | `2a87ab600ef5` | 358 | 714209 |
| @wordpress/edit-widgets | 7.4.1-next.v.202612091300.0 | `2a87ab600ef5` | 384 | 915646 |
| @wordpress/editor | 16.4.1-next.v.202612091300.0 | `2a87ab600ef5` | 2829 | 11173295 |
| @wordpress/block-directory | 6.4.1-next.v.202612091300.0 | `2a87ab600ef5` | 234 | 422332 |
| @wordpress/edit-post | 9.4.1-next.v.202612091300.0 | `2a87ab600ef5` | 301 | 864704 |
| @wordpress/edit-site | 8.4.1-next.v.202612091300.0 | `2a87ab600ef5` | 983 | 2683525 |
| @wordpress/lazy-editor | 2.3.1-next.v.202612091300.0 | `2a87ab600ef5` | 58 | 139024 |
| @wordpress/boot | 0.29.1-next.v.202612091300.0 | `2a87ab600ef5` | 197 | 625913 |

</details>

## lost-response

Bugfix release where the registry stores the 6th upload but closes the connection without a response.

Input commits: `trunk` at `8d9e1c7170be74dbc5cc3795f973f23e21e9cfb8`, `wp/latest` at `2f030acb23c87ca83f236b59265145b5d61bf0b9`.

| Step | Expected | Exit | Uploads | Rejected pushes | Duration |
| --- | --- | ---: | ---: | ---: | ---: |
| 1. the 6th upload is stored but its response is lost | any | 0 | 63 | 0 | 5.2 min |
| 2. resume from a fresh checkout | success | skipped | - | - | - |

### lost-response: checks

- Pass: step 1 runs
- Pass: step 2 ends in success
- Pass: all package tags point to one version commit
- Pass: every uploaded version has a pushed package tag
- Pass: every pushed package tag has an uploaded version
- Pass: every upload records the version commit as gitHead
- Pass: the latest dist-tag points at every uploaded version
- Pass: wp/latest contains the version commit
- Pass: no prepared release refs remain
- Pass: trunk received the version commit backport
- Pass: no version is uploaded twice

### lost-response: Git

Version commits: `74ca50d7b8296eab5048dcdd8f896121af2244c4`. Package tags created: 63 (63 annotated).

- `trunk`: `455c98af736b` Update changelog files (2 files); `233eea406c67` chore(release): publish (64 files)
- `wp/latest`: `7556d4f95fec` Update changelog files (2 files); `74ca50d7b829` chore(release): publish (64 files)

### lost-response: registry

Uploads: 63. Requests: POST 200 ×2, GET 200 ×2633, GET 404 ×28, PUT 201 publish ×62, PUT dropped publish drop ×1.

<details><summary>Uploaded versions</summary>

| Package | Version | gitHead | Files | Unpacked bytes |
| --- | --- | --- | ---: | ---: |
| @wordpress/escape-html | 4.3.1 | `74ca50d7b829` | 15 | 66254 |
| @wordpress/element | 10.3.1 | `74ca50d7b829` | 68 | 353130 |
| @wordpress/compose | 9.3.1 | `74ca50d7b829` | 405 | 917947 |
| @wordpress/primitives | 5.3.1 | `74ca50d7b829` | 45 | 70373 |
| @wordpress/react-i18n | 5.3.1 | `74ca50d7b829` | 10 | 63806 |
| @wordpress/data | 11.3.1 | `74ca50d7b829` | 291 | 1066235 |
| @wordpress/router | 2.3.1 | `74ca50d7b829` | 36 | 96977 |
| @wordpress/theme | 5.1.1 | `74ca50d7b829` | 77 | 595848 |
| @wordpress/icons | 21.1.1 | `74ca50d7b829` | 2745 | 1933384 |
| @wordpress/eslint-plugin | 29.0.1 | `74ca50d7b829` | 103 | 311246 |
| @wordpress/theme-build-tools | 1.2.1 | `74ca50d7b829` | 27 | 86119 |
| @wordpress/stylelint-config | 27.3.1 | `74ca50d7b829` | 8 | 33924 |
| @wordpress/ui | 0.28.1 | `74ca50d7b829` | 2757 | 13169020 |
| @wordpress/build | 0.29.1 | `74ca50d7b829` | 37 | 299423 |
| @wordpress/scripts | 37.3.1 | `74ca50d7b829` | 47 | 177820 |
| @wordpress/grid | 0.13.1 | `74ca50d7b829` | 175 | 1174318 |
| @wordpress/abilities | 0.27.1 | `74ca50d7b829` | 72 | 321823 |
| @wordpress/data-controls | 5.3.1 | `74ca50d7b829` | 11 | 72809 |
| @wordpress/keyboard-shortcuts | 6.3.1 | `74ca50d7b829` | 69 | 194936 |
| @wordpress/rich-text | 9.0.1 | `74ca50d7b829` | 443 | 1075960 |
| @wordpress/upload-media | 0.46.1 | `74ca50d7b829` | 243 | 1608169 |
| @wordpress/nux | 11.3.1 | `74ca50d7b829` | 41 | 68721 |
| @wordpress/reusable-blocks | 7.3.1 | `74ca50d7b829` | 37 | 69395 |
| @wordpress/core-abilities | 0.26.1 | `74ca50d7b829` | 10 | 61866 |
| @wordpress/viewport | 7.3.1 | `74ca50d7b829` | 68 | 107111 |
| @wordpress/blocks | 17.3.1 | `74ca50d7b829` | 511 | 2350839 |
| @wordpress/annotations | 4.3.1 | `74ca50d7b829` | 70 | 159779 |
| @wordpress/components | 45.1.1 | `74ca50d7b829` | 4115 | 16211730 |
| @wordpress/global-styles-engine | 2.3.1 | `74ca50d7b829` | 210 | 1201633 |
| @wordpress/admin-ui | 3.3.1 | `74ca50d7b829` | 67 | 246082 |
| @wordpress/image-cropper | 2.3.1 | `74ca50d7b829` | 50 | 148112 |
| @wordpress/notices | 6.3.1 | `74ca50d7b829` | 114 | 289804 |
| @wordpress/image-editor | 0.2.1 | `74ca50d7b829` | 255 | 1516456 |
| @wordpress/plugins | 8.3.1 | `74ca50d7b829` | 48 | 126834 |
| @wordpress/server-side-render | 7.3.1 | `74ca50d7b829` | 37 | 129662 |
| @wordpress/dataviews | 22.2.1 | `74ca50d7b829` | 1297 | 6417730 |
| @wordpress/preferences | 5.3.1 | `74ca50d7b829` | 134 | 196344 |
| @wordpress/widget-primitives | 0.13.1 | `74ca50d7b829` | 155 | 416382 |
| @wordpress/commands | 2.3.1 | `74ca50d7b829` | 115 | 300574 |
| @wordpress/interface | 11.3.1 | `74ca50d7b829` | 174 | 365932 |
| @wordpress/widget-dashboard | 0.13.1 | `74ca50d7b829` | 558 | 1618398 |
| @wordpress/patterns | 3.3.1 | `74ca50d7b829` | 198 | 491757 |
| @wordpress/core-data | 9.3.1 | `74ca50d7b829` | 906 | 4304927 |
| @wordpress/block-editor | 20.2.1 | `74ca50d7b829` | 5224 | 21621699 |
| @wordpress/block-library | 12.3.1 | `74ca50d7b829` | 7498 | 19527121 |
| @wordpress/list-reusable-blocks | 6.3.1 | `74ca50d7b829` | 45 | 97675 |
| @wordpress/core-commands | 2.3.1 | `74ca50d7b829` | 57 | 165578 |
| @wordpress/media-fields | 0.26.1 | `74ca50d7b829` | 167 | 269996 |
| @wordpress/views | 3.3.1 | `74ca50d7b829` | 57 | 193751 |
| @wordpress/media-editor | 0.24.1 | `74ca50d7b829` | 243 | 976810 |
| @wordpress/global-styles-ui | 2.3.1 | `74ca50d7b829` | 743 | 4461772 |
| @wordpress/format-library | 6.3.1 | `74ca50d7b829` | 164 | 508848 |
| @wordpress/widgets | 5.3.1 | `74ca50d7b829` | 163 | 357717 |
| @wordpress/media-utils | 6.3.1 | `74ca50d7b829` | 216 | 849244 |
| @wordpress/customize-widgets | 6.3.1 | `74ca50d7b829` | 281 | 623003 |
| @wordpress/fields | 0.53.1 | `74ca50d7b829` | 39 | 283113 |
| @wordpress/edit-widgets | 7.3.1 | `74ca50d7b829` | 344 | 877491 |
| @wordpress/editor | 16.3.1 | `74ca50d7b829` | 2828 | 11070318 |
| @wordpress/lazy-editor | 2.3.1 | `74ca50d7b829` | 58 | 138608 |
| @wordpress/block-directory | 6.3.1 | `74ca50d7b829` | 189 | 392778 |
| @wordpress/edit-post | 9.3.1 | `74ca50d7b829` | 266 | 825199 |
| @wordpress/edit-site | 8.3.1 | `74ca50d7b829` | 845 | 2574878 |
| @wordpress/boot | 0.28.1 | `74ca50d7b829` | 191 | 619620 |

</details>

## git-metadata-branch

Bugfix release where npm publication completes but the release branch push is rejected; a rerun publishes the Git metadata.

Input commits: `trunk` at `8d9e1c7170be74dbc5cc3795f973f23e21e9cfb8`, `wp/latest` at `2f030acb23c87ca83f236b59265145b5d61bf0b9`.

| Step | Expected | Exit | Uploads | Rejected pushes | Duration |
| --- | --- | ---: | ---: | ---: | ---: |
| 1. reject the version commit push to wp/latest | failure | 1 | 63 | 3 | 3.5 min |
| 2. resume from a fresh checkout | success | 0 | 0 | 0 | 1.4 min |

Last CLI output of each failed step:

```text
git ls-remote --tags origin "refs/tags/@wordpress/preferences@5.3.1" "refs/tags/@wordpress/preferences@5.3.1^{}"
git ls-remote --tags origin "refs/tags/@wordpress/primitives@5.3.1" "refs/tags/@wordpress/primitives@5.3.1^{}"
git ls-remote --tags origin "refs/tags/@wordpress/react-i18n@5.3.1" "refs/tags/@wordpress/react-i18n@5.3.1^{}"
git ls-remote --tags origin "refs/tags/@wordpress/reusable-blocks@7.3.1" "refs/tags/@wordpress/reusable-blocks@7.3.1^{}"
git ls-remote --tags origin "refs/tags/@wordpress/rich-text@9.0.1" "refs/tags/@wordpress/rich-text@9.0.1^{}"
git ls-remote --tags origin "refs/tags/@wordpress/router@2.3.1" "refs/tags/@wordpress/router@2.3.1^{}"
git ls-remote --tags origin "refs/tags/@wordpress/scripts@37.3.1" "refs/tags/@wordpress/scripts@37.3.1^{}"
git ls-remote --tags origin "refs/tags/@wordpress/server-side-render@7.3.1" "refs/tags/@wordpress/server-side-render@7.3.1^{}"
git ls-remote --tags origin "refs/tags/@wordpress/stylelint-config@27.3.1" "refs/tags/@wordpress/stylelint-config@27.3.1^{}"
git ls-remote --tags origin "refs/tags/@wordpress/theme-build-tools@1.2.1" "refs/tags/@wordpress/theme-build-tools@1.2.1^{}"
git ls-remote --tags origin "refs/tags/@wordpress/theme@5.1.1" "refs/tags/@wordpress/theme@5.1.1^{}"
git ls-remote --tags origin "refs/tags/@wordpress/ui@0.28.1" "refs/tags/@wordpress/ui@0.28.1^{}"
git ls-remote --tags origin "refs/tags/@wordpress/upload-media@0.46.1" "refs/tags/@wordpress/upload-media@0.46.1^{}"
git ls-remote --tags origin "refs/tags/@wordpress/viewport@7.3.1" "refs/tags/@wordpress/viewport@7.3.1^{}"
git ls-remote --tags origin "refs/tags/@wordpress/views@3.3.1" "refs/tags/@wordpress/views@3.3.1^{}"
git ls-remote --tags origin "refs/tags/@wordpress/widget-dashboard@0.13.1" "refs/tags/@wordpress/widget-dashboard@0.13.1^{}"
git ls-remote --tags origin "refs/tags/@wordpress/widget-primitives@0.13.1" "refs/tags/@wordpress/widget-primitives@0.13.1^{}"
git ls-remote --tags origin "refs/tags/@wordpress/widgets@5.3.1" "refs/tags/@wordpress/widgets@5.3.1^{}"
remote: rehearsal: rejected update of refs/heads/wp/latest (reject version commit)        
To file://<root>/runs/lerna-combined-e1bab39-20261214-2057/scenarios/git-metadata-branch/remote.git
 ! [remote rejected]     74ca50d7b8296eab5048dcdd8f896121af2244c4 -> wp/latest (pre-receive hook declined)
error: failed to push some refs to 'file://<root>/runs/lerna-combined-e1bab39-20261214-2057/scenarios/git-metadata-branch/remote.git'


[exit 1 after 207361ms]
```


### git-metadata-branch: checks

- Pass: step 1 ends in failure
- Pass: step 2 ends in success
- Pass: all package tags point to one version commit
- Pass: every uploaded version has a pushed package tag
- Pass: every pushed package tag has an uploaded version
- Pass: every upload records the version commit as gitHead
- Pass: the latest dist-tag points at every uploaded version
- Pass: wp/latest contains the version commit
- Pass: no prepared release refs remain
- Pass: trunk received the version commit backport
- Pass: the resumed run uploads nothing

### git-metadata-branch: Git

Version commits: `74ca50d7b8296eab5048dcdd8f896121af2244c4`. Package tags created: 63 (63 annotated).

- `trunk`: `455c98af736b` Update changelog files (2 files); `233eea406c67` chore(release): publish (64 files)
- `wp/latest`: `7556d4f95fec` Update changelog files (2 files); `74ca50d7b829` chore(release): publish (64 files)

### git-metadata-branch: registry

Uploads: 63. Requests: POST 200 ×3, GET 200 ×4778, GET 404 ×14, PUT 201 publish ×63.

<details><summary>Uploaded versions</summary>

| Package | Version | gitHead | Files | Unpacked bytes |
| --- | --- | --- | ---: | ---: |
| @wordpress/escape-html | 4.3.1 | `74ca50d7b829` | 15 | 66254 |
| @wordpress/element | 10.3.1 | `74ca50d7b829` | 68 | 353130 |
| @wordpress/compose | 9.3.1 | `74ca50d7b829` | 405 | 917947 |
| @wordpress/primitives | 5.3.1 | `74ca50d7b829` | 45 | 70373 |
| @wordpress/react-i18n | 5.3.1 | `74ca50d7b829` | 10 | 63806 |
| @wordpress/router | 2.3.1 | `74ca50d7b829` | 36 | 96977 |
| @wordpress/data | 11.3.1 | `74ca50d7b829` | 291 | 1066235 |
| @wordpress/theme | 5.1.1 | `74ca50d7b829` | 77 | 595848 |
| @wordpress/icons | 21.1.1 | `74ca50d7b829` | 2745 | 1933384 |
| @wordpress/abilities | 0.27.1 | `74ca50d7b829` | 72 | 321823 |
| @wordpress/data-controls | 5.3.1 | `74ca50d7b829` | 11 | 72809 |
| @wordpress/keyboard-shortcuts | 6.3.1 | `74ca50d7b829` | 69 | 194936 |
| @wordpress/nux | 11.3.1 | `74ca50d7b829` | 41 | 68721 |
| @wordpress/rich-text | 9.0.1 | `74ca50d7b829` | 443 | 1075960 |
| @wordpress/upload-media | 0.46.1 | `74ca50d7b829` | 243 | 1608169 |
| @wordpress/viewport | 7.3.1 | `74ca50d7b829` | 68 | 107111 |
| @wordpress/reusable-blocks | 7.3.1 | `74ca50d7b829` | 37 | 69395 |
| @wordpress/theme-build-tools | 1.2.1 | `74ca50d7b829` | 27 | 86119 |
| @wordpress/eslint-plugin | 29.0.1 | `74ca50d7b829` | 103 | 311246 |
| @wordpress/core-abilities | 0.26.1 | `74ca50d7b829` | 10 | 61866 |
| @wordpress/ui | 0.28.1 | `74ca50d7b829` | 2757 | 13169020 |
| @wordpress/annotations | 4.3.1 | `74ca50d7b829` | 70 | 159779 |
| @wordpress/blocks | 17.3.1 | `74ca50d7b829` | 511 | 2350839 |
| @wordpress/stylelint-config | 27.3.1 | `74ca50d7b829` | 8 | 33924 |
| @wordpress/build | 0.29.1 | `74ca50d7b829` | 37 | 299423 |
| @wordpress/grid | 0.13.1 | `74ca50d7b829` | 175 | 1174318 |
| @wordpress/components | 45.1.1 | `74ca50d7b829` | 4115 | 16211730 |
| @wordpress/global-styles-engine | 2.3.1 | `74ca50d7b829` | 210 | 1201633 |
| @wordpress/scripts | 37.3.1 | `74ca50d7b829` | 47 | 177820 |
| @wordpress/admin-ui | 3.3.1 | `74ca50d7b829` | 67 | 246082 |
| @wordpress/image-cropper | 2.3.1 | `74ca50d7b829` | 50 | 148112 |
| @wordpress/notices | 6.3.1 | `74ca50d7b829` | 114 | 289804 |
| @wordpress/image-editor | 0.2.1 | `74ca50d7b829` | 255 | 1516456 |
| @wordpress/preferences | 5.3.1 | `74ca50d7b829` | 134 | 196344 |
| @wordpress/plugins | 8.3.1 | `74ca50d7b829` | 48 | 126834 |
| @wordpress/server-side-render | 7.3.1 | `74ca50d7b829` | 37 | 129662 |
| @wordpress/dataviews | 22.2.1 | `74ca50d7b829` | 1297 | 6417730 |
| @wordpress/commands | 2.3.1 | `74ca50d7b829` | 115 | 300574 |
| @wordpress/interface | 11.3.1 | `74ca50d7b829` | 174 | 365932 |
| @wordpress/widget-primitives | 0.13.1 | `74ca50d7b829` | 155 | 416382 |
| @wordpress/patterns | 3.3.1 | `74ca50d7b829` | 198 | 491757 |
| @wordpress/block-library | 12.3.1 | `74ca50d7b829` | 7498 | 19527121 |
| @wordpress/core-data | 9.3.1 | `74ca50d7b829` | 906 | 4304927 |
| @wordpress/widget-dashboard | 0.13.1 | `74ca50d7b829` | 558 | 1618398 |
| @wordpress/block-editor | 20.2.1 | `74ca50d7b829` | 5224 | 21621699 |
| @wordpress/core-commands | 2.3.1 | `74ca50d7b829` | 57 | 165578 |
| @wordpress/list-reusable-blocks | 6.3.1 | `74ca50d7b829` | 45 | 97675 |
| @wordpress/media-editor | 0.24.1 | `74ca50d7b829` | 243 | 976810 |
| @wordpress/media-fields | 0.26.1 | `74ca50d7b829` | 167 | 269996 |
| @wordpress/views | 3.3.1 | `74ca50d7b829` | 57 | 193751 |
| @wordpress/widgets | 5.3.1 | `74ca50d7b829` | 163 | 357717 |
| @wordpress/global-styles-ui | 2.3.1 | `74ca50d7b829` | 743 | 4461772 |
| @wordpress/format-library | 6.3.1 | `74ca50d7b829` | 164 | 508848 |
| @wordpress/media-utils | 6.3.1 | `74ca50d7b829` | 216 | 849244 |
| @wordpress/customize-widgets | 6.3.1 | `74ca50d7b829` | 281 | 623003 |
| @wordpress/fields | 0.53.1 | `74ca50d7b829` | 39 | 283113 |
| @wordpress/edit-widgets | 7.3.1 | `74ca50d7b829` | 344 | 877491 |
| @wordpress/editor | 16.3.1 | `74ca50d7b829` | 2828 | 11070318 |
| @wordpress/edit-post | 9.3.1 | `74ca50d7b829` | 266 | 825199 |
| @wordpress/lazy-editor | 2.3.1 | `74ca50d7b829` | 58 | 138608 |
| @wordpress/block-directory | 6.3.1 | `74ca50d7b829` | 189 | 392778 |
| @wordpress/edit-site | 8.3.1 | `74ca50d7b829` | 845 | 2574878 |
| @wordpress/boot | 0.28.1 | `74ca50d7b829` | 191 | 619620 |

</details>

## git-metadata-tags

Bugfix release where npm publication and the branch push complete but package tag pushes are rejected; a rerun pushes the tags.

Input commits: `trunk` at `8d9e1c7170be74dbc5cc3795f973f23e21e9cfb8`, `wp/latest` at `2f030acb23c87ca83f236b59265145b5d61bf0b9`.

| Step | Expected | Exit | Uploads | Rejected pushes | Duration |
| --- | --- | ---: | ---: | ---: | ---: |
| 1. reject package tag pushes | failure | 1 | 63 | 75 | 3.4 min |
| 2. resume from a fresh checkout | success | 0 | 0 | 0 | 1.4 min |

Last CLI output of each failed step:

```text
 ! [remote rejected]     @wordpress/block-editor@20.2.1 -> @wordpress/block-editor@20.2.1 (pre-receive hook declined)
 ! [remote rejected]     @wordpress/block-library@12.3.1 -> @wordpress/block-library@12.3.1 (pre-receive hook declined)
 ! [remote rejected]     @wordpress/blocks@17.3.1 -> @wordpress/blocks@17.3.1 (pre-receive hook declined)
 ! [remote rejected]     @wordpress/boot@0.28.1 -> @wordpress/boot@0.28.1 (pre-receive hook declined)
 ! [remote rejected]     @wordpress/build@0.29.1 -> @wordpress/build@0.29.1 (pre-receive hook declined)
 ! [remote rejected]     @wordpress/commands@2.3.1 -> @wordpress/commands@2.3.1 (pre-receive hook declined)
 ! [remote rejected]     @wordpress/components@45.1.1 -> @wordpress/components@45.1.1 (pre-receive hook declined)
 ! [remote rejected]     @wordpress/compose@9.3.1 -> @wordpress/compose@9.3.1 (pre-receive hook declined)
 ! [remote rejected]     @wordpress/core-abilities@0.26.1 -> @wordpress/core-abilities@0.26.1 (pre-receive hook declined)
 ! [remote rejected]     @wordpress/core-commands@2.3.1 -> @wordpress/core-commands@2.3.1 (pre-receive hook declined)
 ! [remote rejected]     @wordpress/core-data@9.3.1 -> @wordpress/core-data@9.3.1 (pre-receive hook declined)
 ! [remote rejected]     @wordpress/customize-widgets@6.3.1 -> @wordpress/customize-widgets@6.3.1 (pre-receive hook declined)
 ! [remote rejected]     @wordpress/data-controls@5.3.1 -> @wordpress/data-controls@5.3.1 (pre-receive hook declined)
 ! [remote rejected]     @wordpress/data@11.3.1 -> @wordpress/data@11.3.1 (pre-receive hook declined)
 ! [remote rejected]     @wordpress/dataviews@22.2.1 -> @wordpress/dataviews@22.2.1 (pre-receive hook declined)
 ! [remote rejected]     @wordpress/edit-post@9.3.1 -> @wordpress/edit-post@9.3.1 (pre-receive hook declined)
 ! [remote rejected]     @wordpress/edit-site@8.3.1 -> @wordpress/edit-site@8.3.1 (pre-receive hook declined)
 ! [remote rejected]     @wordpress/edit-widgets@7.3.1 -> @wordpress/edit-widgets@7.3.1 (pre-receive hook declined)
 ! [remote rejected]     @wordpress/editor@16.3.1 -> @wordpress/editor@16.3.1 (pre-receive hook declined)
 ! [remote rejected]     @wordpress/element@10.3.1 -> @wordpress/element@10.3.1 (pre-receive hook declined)
 ! [remote rejected]     @wordpress/escape-html@4.3.1 -> @wordpress/escape-html@4.3.1 (pre-receive hook declined)
error: failed to push some refs to 'file://<root>/runs/lerna-combined-e1bab39-20261214-2057/scenarios/git-metadata-tags/remote.git'


[exit 1 after 206847ms]
```


### git-metadata-tags: checks

- Pass: step 1 ends in failure
- Pass: step 2 ends in success
- Pass: all package tags point to one version commit
- Pass: every uploaded version has a pushed package tag
- Pass: every pushed package tag has an uploaded version
- Pass: every upload records the version commit as gitHead
- Pass: the latest dist-tag points at every uploaded version
- Pass: wp/latest contains the version commit
- Pass: no prepared release refs remain
- Pass: trunk received the version commit backport
- Pass: the resumed run uploads nothing

### git-metadata-tags: Git

Version commits: `74ca50d7b8296eab5048dcdd8f896121af2244c4`. Package tags created: 63 (63 annotated).

- `trunk`: `455c98af736b` Update changelog files (2 files); `233eea406c67` chore(release): publish (64 files)
- `wp/latest`: `7556d4f95fec` Update changelog files (2 files); `74ca50d7b829` chore(release): publish (64 files)

### git-metadata-tags: registry

Uploads: 63. Requests: POST 200 ×3, GET 200 ×4778, GET 404 ×14, PUT 201 publish ×63.

<details><summary>Uploaded versions</summary>

| Package | Version | gitHead | Files | Unpacked bytes |
| --- | --- | --- | ---: | ---: |
| @wordpress/escape-html | 4.3.1 | `74ca50d7b829` | 15 | 66254 |
| @wordpress/element | 10.3.1 | `74ca50d7b829` | 68 | 353130 |
| @wordpress/compose | 9.3.1 | `74ca50d7b829` | 405 | 917947 |
| @wordpress/primitives | 5.3.1 | `74ca50d7b829` | 45 | 70373 |
| @wordpress/react-i18n | 5.3.1 | `74ca50d7b829` | 10 | 63806 |
| @wordpress/router | 2.3.1 | `74ca50d7b829` | 36 | 96977 |
| @wordpress/data | 11.3.1 | `74ca50d7b829` | 291 | 1066235 |
| @wordpress/theme | 5.1.1 | `74ca50d7b829` | 77 | 595848 |
| @wordpress/icons | 21.1.1 | `74ca50d7b829` | 2745 | 1933384 |
| @wordpress/data-controls | 5.3.1 | `74ca50d7b829` | 11 | 72809 |
| @wordpress/abilities | 0.27.1 | `74ca50d7b829` | 72 | 321823 |
| @wordpress/rich-text | 9.0.1 | `74ca50d7b829` | 443 | 1075960 |
| @wordpress/upload-media | 0.46.1 | `74ca50d7b829` | 243 | 1608169 |
| @wordpress/eslint-plugin | 29.0.1 | `74ca50d7b829` | 103 | 311246 |
| @wordpress/keyboard-shortcuts | 6.3.1 | `74ca50d7b829` | 69 | 194936 |
| @wordpress/viewport | 7.3.1 | `74ca50d7b829` | 68 | 107111 |
| @wordpress/ui | 0.28.1 | `74ca50d7b829` | 2757 | 13169020 |
| @wordpress/reusable-blocks | 7.3.1 | `74ca50d7b829` | 37 | 69395 |
| @wordpress/core-abilities | 0.26.1 | `74ca50d7b829` | 10 | 61866 |
| @wordpress/nux | 11.3.1 | `74ca50d7b829` | 41 | 68721 |
| @wordpress/theme-build-tools | 1.2.1 | `74ca50d7b829` | 27 | 86119 |
| @wordpress/annotations | 4.3.1 | `74ca50d7b829` | 70 | 159779 |
| @wordpress/blocks | 17.3.1 | `74ca50d7b829` | 511 | 2350839 |
| @wordpress/grid | 0.13.1 | `74ca50d7b829` | 175 | 1174318 |
| @wordpress/stylelint-config | 27.3.1 | `74ca50d7b829` | 8 | 33924 |
| @wordpress/build | 0.29.1 | `74ca50d7b829` | 37 | 299423 |
| @wordpress/components | 45.1.1 | `74ca50d7b829` | 4115 | 16211730 |
| @wordpress/global-styles-engine | 2.3.1 | `74ca50d7b829` | 210 | 1201633 |
| @wordpress/scripts | 37.3.1 | `74ca50d7b829` | 47 | 177820 |
| @wordpress/admin-ui | 3.3.1 | `74ca50d7b829` | 67 | 246082 |
| @wordpress/image-cropper | 2.3.1 | `74ca50d7b829` | 50 | 148112 |
| @wordpress/dataviews | 22.2.1 | `74ca50d7b829` | 1297 | 6417730 |
| @wordpress/notices | 6.3.1 | `74ca50d7b829` | 114 | 289804 |
| @wordpress/image-editor | 0.2.1 | `74ca50d7b829` | 255 | 1516456 |
| @wordpress/plugins | 8.3.1 | `74ca50d7b829` | 48 | 126834 |
| @wordpress/preferences | 5.3.1 | `74ca50d7b829` | 134 | 196344 |
| @wordpress/server-side-render | 7.3.1 | `74ca50d7b829` | 37 | 129662 |
| @wordpress/widget-primitives | 0.13.1 | `74ca50d7b829` | 155 | 416382 |
| @wordpress/commands | 2.3.1 | `74ca50d7b829` | 115 | 300574 |
| @wordpress/interface | 11.3.1 | `74ca50d7b829` | 174 | 365932 |
| @wordpress/widget-dashboard | 0.13.1 | `74ca50d7b829` | 558 | 1618398 |
| @wordpress/core-data | 9.3.1 | `74ca50d7b829` | 906 | 4304927 |
| @wordpress/patterns | 3.3.1 | `74ca50d7b829` | 198 | 491757 |
| @wordpress/block-editor | 20.2.1 | `74ca50d7b829` | 5224 | 21621699 |
| @wordpress/block-library | 12.3.1 | `74ca50d7b829` | 7498 | 19527121 |
| @wordpress/core-commands | 2.3.1 | `74ca50d7b829` | 57 | 165578 |
| @wordpress/media-editor | 0.24.1 | `74ca50d7b829` | 243 | 976810 |
| @wordpress/list-reusable-blocks | 6.3.1 | `74ca50d7b829` | 45 | 97675 |
| @wordpress/views | 3.3.1 | `74ca50d7b829` | 57 | 193751 |
| @wordpress/media-fields | 0.26.1 | `74ca50d7b829` | 167 | 269996 |
| @wordpress/format-library | 6.3.1 | `74ca50d7b829` | 164 | 508848 |
| @wordpress/global-styles-ui | 2.3.1 | `74ca50d7b829` | 743 | 4461772 |
| @wordpress/widgets | 5.3.1 | `74ca50d7b829` | 163 | 357717 |
| @wordpress/media-utils | 6.3.1 | `74ca50d7b829` | 216 | 849244 |
| @wordpress/fields | 0.53.1 | `74ca50d7b829` | 39 | 283113 |
| @wordpress/edit-widgets | 7.3.1 | `74ca50d7b829` | 344 | 877491 |
| @wordpress/customize-widgets | 6.3.1 | `74ca50d7b829` | 281 | 623003 |
| @wordpress/editor | 16.3.1 | `74ca50d7b829` | 2828 | 11070318 |
| @wordpress/lazy-editor | 2.3.1 | `74ca50d7b829` | 58 | 138608 |
| @wordpress/block-directory | 6.3.1 | `74ca50d7b829` | 189 | 392778 |
| @wordpress/edit-site | 8.3.1 | `74ca50d7b829` | 845 | 2574878 |
| @wordpress/edit-post | 9.3.1 | `74ca50d7b829` | 266 | 825199 |
| @wordpress/boot | 0.28.1 | `74ca50d7b829` | 191 | 619620 |

</details>

## interrupted-backport

Stable release where the trunk backport push is rejected after publication; a rerun finishes the backports. Uses the 24.6 release source state.

| Step | Expected | Exit | Uploads | Rejected pushes | Duration |
| --- | --- | ---: | ---: | ---: | ---: |
| 1. reject pushes to trunk | failure | 1 | 120 | 1 | 4.3 min |
| 2. resume from a fresh checkout | success | 0 | 0 | 0 | 0.8 min |

Last CLI output of each failed step:

```text
 - @wordpress/widget-dashboard@0.13.0
 - @wordpress/widget-primitives@0.13.0
 - @wordpress/widgets@5.3.0
 - @wordpress/wordcount@5.3.0
 - @wordpress/worker-threads@2.3.0
lerna success published 120 packages
>> Checking npm authentication.
>> Authenticated as "rehearsal".
>> Verifying target package versions and dist-tags.
>> Pushing release branch to remote.
>> Pushing package tags to remote.
>> Pushing package tags to remote.
>> Pushing package tags to remote.
>> Pushing package tags to remote.
>> Pushing package tags to remote.
>> Backporting commits to "trunk".
To file://<root>/runs/lerna-combined-e1bab39-20261214-2057/scenarios/interrupted-backport/remote.git
!	refs/heads/trunk:refs/heads/trunk	[remote rejected] (pre-receive hook declined)
Done
Pushing to file://<root>/runs/lerna-combined-e1bab39-20261214-2057/scenarios/interrupted-backport/remote.git
remote: rehearsal: rejected update of refs/heads/trunk (reject trunk)        
error: failed to push some refs to 'file://<root>/runs/lerna-combined-e1bab39-20261214-2057/scenarios/interrupted-backport/remote.git'


[exit 1 after 257419ms]
```


### interrupted-backport: checks

- Pass: step 1 ends in failure
- Pass: step 2 ends in success
- Pass: all package tags point to one version commit
- Pass: every uploaded version has a pushed package tag
- Pass: every pushed package tag has an uploaded version
- Pass: every upload records the version commit as gitHead
- Pass: the latest dist-tag points at every uploaded version
- Pass: wp/latest contains the version commit
- Pass: no prepared release refs remain
- Pass: trunk received the version commit backport
- Pass: release/24.6 received the version commit backport
- Pass: the resumed run uploads nothing

### interrupted-backport: Git

Version commits: `7d66ba67f8dd1a2921c3e49727d17bd51dca732f`. Package tags created: 120 (120 annotated).

- `release/24.6`: `64feea1bf54a` Update changelog files (240 files); `4c74628f1a07` chore(release): publish (121 files)
- `trunk`: `6a82f09fdcfd` Update changelog files (240 files); `f323ac26331f` chore(release): publish (121 files)
- `wp/latest`: `3ef1634fbfa6` Merge changes published in the Gutenberg plugin "release/24.6" branch (3474 files); `ef8266fd3952` Update changelog files (240 files); `7d66ba67f8dd` chore(release): publish (121 files)

### interrupted-backport: registry

Uploads: 120. Requests: POST 200 ×2, GET 200 ×2563, GET 404 ×14, PUT 201 publish ×120.

<details><summary>Uploaded versions</summary>

| Package | Version | gitHead | Files | Unpacked bytes |
| --- | --- | --- | ---: | ---: |
| @wordpress/asset-loader | 2.3.0 | `7d66ba67f8dd` | 10 | 93021 |
| @wordpress/autop | 5.3.0 | `7d66ba67f8dd` | 9 | 102472 |
| @wordpress/blob | 5.3.0 | `7d66ba67f8dd` | 9 | 55305 |
| @wordpress/dependency-extraction-webpack-plugin | 7.3.0 | `7d66ba67f8dd` | 6 | 76302 |
| @wordpress/e2e-test-utils-playwright | 3.4.0 | `7d66ba67f8dd` | 243 | 327635 |
| @wordpress/dom-ready | 5.3.0 | `7d66ba67f8dd` | 9 | 43434 |
| @wordpress/babel-plugin-import-jsx-pragma | 6.3.0 | `7d66ba67f8dd` | 4 | 44983 |
| @wordpress/babel-plugin-makepot | 7.3.0 | `7d66ba67f8dd` | 4 | 49961 |
| @wordpress/escape-html | 4.3.0 | `7d66ba67f8dd` | 15 | 66164 |
| @wordpress/base-styles | 15.2.0 | `7d66ba67f8dd` | 19 | 117676 |
| @wordpress/block-serialization-spec-parser | 6.3.0 | `7d66ba67f8dd` | 11 | 169917 |
| @wordpress/browserslist-config | 7.3.0 | `7d66ba67f8dd` | 4 | 39393 |
| @wordpress/create-block-interactive-template | 3.3.0 | `7d66ba67f8dd` | 22 | 63759 |
| @wordpress/create-block | 5.3.0 | `7d66ba67f8dd` | 36 | 99918 |
| @wordpress/design-system-mcp | 0.18.0 | `7d66ba67f8dd` | 55 | 116755 |
| @wordpress/docgen | 4.2.0 | `7d66ba67f8dd` | 18 | 92399 |
| @wordpress/env | 12.3.0 | `7d66ba67f8dd` | 81 | 459429 |
| @wordpress/hooks | 5.3.0 | `7d66ba67f8dd` | 86 | 194099 |
| @wordpress/html-entities | 5.3.0 | `7d66ba67f8dd` | 11 | 51445 |
| @wordpress/interactivity | 8.3.0 | `7d66ba67f8dd` | 157 | 612582 |
| @wordpress/is-shallow-equal | 6.3.0 | `7d66ba67f8dd` | 24 | 63611 |
| @wordpress/kebab-case | 2.3.0 | `7d66ba67f8dd` | 11 | 49277 |
| @wordpress/create-block-tutorial-template | 5.3.0 | `7d66ba67f8dd` | 11 | 55671 |
| @wordpress/npm-package-json-lint-config | 6.3.0 | `7d66ba67f8dd` | 4 | 42716 |
| @wordpress/postcss-themes | 7.3.0 | `7d66ba67f8dd` | 4 | 40441 |
| @wordpress/prettier-config | 5.3.0 | `7d66ba67f8dd` | 4 | 39791 |
| @wordpress/priority-queue | 4.3.0 | `7d66ba67f8dd` | 23 | 79183 |
| @wordpress/private-apis | 3.3.0 | `7d66ba67f8dd` | 16 | 89501 |
| @wordpress/react-inert-value | 2.3.0 | `7d66ba67f8dd` | 11 | 48318 |
| @wordpress/readable-js-assets-webpack-plugin | 4.3.0 | `7d66ba67f8dd` | 4 | 40825 |
| @wordpress/redux-routine | 6.3.0 | `7d66ba67f8dd` | 40 | 82294 |
| @wordpress/shortcode | 5.3.0 | `7d66ba67f8dd` | 16 | 115044 |
| @wordpress/style-engine | 3.3.0 | `7d66ba67f8dd` | 142 | 331711 |
| @wordpress/style-runtime | 0.17.0 | `7d66ba67f8dd` | 10 | 67257 |
| @wordpress/latex-to-mathml | 2.3.0 | `7d66ba67f8dd` | 18 | 53842 |
| @wordpress/token-list | 4.3.0 | `7d66ba67f8dd` | 11 | 82184 |
| @wordpress/url | 5.3.0 | `7d66ba67f8dd` | 214 | 339085 |
| @wordpress/warning | 4.3.0 | `7d66ba67f8dd` | 19 | 50953 |
| @wordpress/wordcount | 5.3.0 | `7d66ba67f8dd` | 86 | 115245 |
| @wordpress/worker-threads | 2.3.0 | `7d66ba67f8dd` | 32 | 118837 |
| @wordpress/element | 10.3.0 | `7d66ba67f8dd` | 68 | 353130 |
| @wordpress/block-serialization-default-parser | 6.3.0 | `7d66ba67f8dd` | 9 | 121267 |
| @wordpress/postcss-plugins-preset | 6.3.0 | `7d66ba67f8dd` | 4 | 38792 |
| @wordpress/deprecated | 5.3.0 | `7d66ba67f8dd` | 9 | 54981 |
| @wordpress/i18n | 7.3.0 | `7d66ba67f8dd` | 39 | 178073 |
| @wordpress/undo-manager | 2.3.0 | `7d66ba67f8dd` | 16 | 76388 |
| @wordpress/route | 0.27.0 | `7d66ba67f8dd` | 24 | 56701 |
| @wordpress/babel-preset-default | 10.3.0 | `7d66ba67f8dd` | 9 | 160513 |
| @wordpress/video-conversion | 0.12.0 | `7d66ba67f8dd` | 33 | 2785003 |
| @wordpress/primitives | 5.3.0 | `7d66ba67f8dd` | 45 | 70373 |
| @wordpress/vips | 5.3.0 | `7d66ba67f8dd` | 54 | 99945204 |
| @wordpress/a11y | 5.3.0 | `7d66ba67f8dd` | 45 | 78091 |
| @wordpress/api-fetch | 8.3.0 | `7d66ba67f8dd` | 102 | 241947 |
| @wordpress/react-i18n | 5.3.0 | `7d66ba67f8dd` | 10 | 63806 |
| @wordpress/date | 6.3.0 | `7d66ba67f8dd` | 16 | 168226 |
| @wordpress/dom | 5.3.0 | `7d66ba67f8dd` | 364 | 596368 |
| @wordpress/keycodes | 5.3.0 | `7d66ba67f8dd` | 21 | 124603 |
| @wordpress/icons | 21.1.0 | `7d66ba67f8dd` | 2745 | 1933384 |
| @wordpress/interactivity-router | 3.3.0 | `7d66ba67f8dd` | 91 | 662200 |
| @wordpress/preferences-persistence | 3.3.0 | `7d66ba67f8dd` | 132 | 280465 |
| @wordpress/sync | 3.3.0 | `7d66ba67f8dd` | 155 | 1020397 |
| @wordpress/compose | 9.3.0 | `7d66ba67f8dd` | 405 | 917947 |
| @wordpress/e2e-tests | 10.3.0 | `7d66ba67f8dd` | 362 | 479968 |
| @wordpress/data | 11.3.0 | `7d66ba67f8dd` | 291 | 1066235 |
| @wordpress/router | 2.3.0 | `7d66ba67f8dd` | 36 | 96977 |
| @wordpress/theme | 5.1.0 | `7d66ba67f8dd` | 77 | 595848 |
| @wordpress/data-controls | 5.3.0 | `7d66ba67f8dd` | 11 | 72809 |
| @wordpress/abilities | 0.27.0 | `7d66ba67f8dd` | 72 | 321823 |
| @wordpress/rich-text | 9.0.0 | `7d66ba67f8dd` | 443 | 1075960 |
| @wordpress/keyboard-shortcuts | 6.3.0 | `7d66ba67f8dd` | 69 | 194936 |
| @wordpress/viewport | 7.3.0 | `7d66ba67f8dd` | 68 | 107111 |
| @wordpress/reusable-blocks | 7.3.0 | `7d66ba67f8dd` | 37 | 69395 |
| @wordpress/upload-media | 0.46.0 | `7d66ba67f8dd` | 243 | 1608169 |
| @wordpress/nux | 11.3.0 | `7d66ba67f8dd` | 41 | 68721 |
| @wordpress/eslint-plugin | 29.0.0 | `7d66ba67f8dd` | 103 | 311246 |
| @wordpress/theme-build-tools | 1.2.0 | `7d66ba67f8dd` | 27 | 86119 |
| @wordpress/ui | 0.28.0 | `7d66ba67f8dd` | 2757 | 13169020 |
| @wordpress/core-abilities | 0.26.0 | `7d66ba67f8dd` | 10 | 61866 |
| @wordpress/annotations | 4.3.0 | `7d66ba67f8dd` | 70 | 159779 |
| @wordpress/blocks | 17.3.0 | `7d66ba67f8dd` | 511 | 2350839 |
| @wordpress/stylelint-config | 27.3.0 | `7d66ba67f8dd` | 8 | 33924 |
| @wordpress/build | 0.29.0 | `7d66ba67f8dd` | 37 | 299423 |
| @wordpress/grid | 0.13.0 | `7d66ba67f8dd` | 175 | 1174318 |
| @wordpress/components | 45.1.0 | `7d66ba67f8dd` | 4115 | 16211730 |
| @wordpress/global-styles-engine | 2.3.0 | `7d66ba67f8dd` | 210 | 1201633 |
| @wordpress/scripts | 37.3.0 | `7d66ba67f8dd` | 47 | 177820 |
| @wordpress/admin-ui | 3.3.0 | `7d66ba67f8dd` | 67 | 246082 |
| @wordpress/image-cropper | 2.3.0 | `7d66ba67f8dd` | 50 | 148112 |
| @wordpress/image-editor | 0.2.0 | `7d66ba67f8dd` | 255 | 1516456 |
| @wordpress/notices | 6.3.0 | `7d66ba67f8dd` | 114 | 289804 |
| @wordpress/plugins | 8.3.0 | `7d66ba67f8dd` | 48 | 126834 |
| @wordpress/dataviews | 22.2.0 | `7d66ba67f8dd` | 1297 | 6417730 |
| @wordpress/preferences | 5.3.0 | `7d66ba67f8dd` | 134 | 196344 |
| @wordpress/server-side-render | 7.3.0 | `7d66ba67f8dd` | 37 | 129662 |
| @wordpress/widget-primitives | 0.13.0 | `7d66ba67f8dd` | 155 | 416382 |
| @wordpress/commands | 2.3.0 | `7d66ba67f8dd` | 115 | 300574 |
| @wordpress/interface | 11.3.0 | `7d66ba67f8dd` | 174 | 365932 |
| @wordpress/widget-dashboard | 0.13.0 | `7d66ba67f8dd` | 558 | 1618398 |
| @wordpress/patterns | 3.3.0 | `7d66ba67f8dd` | 198 | 491757 |
| @wordpress/core-data | 9.3.0 | `7d66ba67f8dd` | 906 | 4304927 |
| @wordpress/block-library | 12.3.0 | `7d66ba67f8dd` | 7498 | 19527121 |
| @wordpress/block-editor | 20.2.0 | `7d66ba67f8dd` | 5224 | 21621699 |
| @wordpress/core-commands | 2.3.0 | `7d66ba67f8dd` | 57 | 165578 |
| @wordpress/list-reusable-blocks | 6.3.0 | `7d66ba67f8dd` | 45 | 97675 |
| @wordpress/media-fields | 0.26.0 | `7d66ba67f8dd` | 167 | 269996 |
| @wordpress/media-editor | 0.24.0 | `7d66ba67f8dd` | 243 | 976810 |
| @wordpress/views | 3.3.0 | `7d66ba67f8dd` | 57 | 193751 |
| @wordpress/format-library | 6.3.0 | `7d66ba67f8dd` | 164 | 508848 |
| @wordpress/global-styles-ui | 2.3.0 | `7d66ba67f8dd` | 743 | 4461772 |
| @wordpress/widgets | 5.3.0 | `7d66ba67f8dd` | 163 | 357717 |
| @wordpress/media-utils | 6.3.0 | `7d66ba67f8dd` | 216 | 849244 |
| @wordpress/customize-widgets | 6.3.0 | `7d66ba67f8dd` | 281 | 623003 |
| @wordpress/edit-widgets | 7.3.0 | `7d66ba67f8dd` | 344 | 877491 |
| @wordpress/editor | 16.3.0 | `7d66ba67f8dd` | 2828 | 11070318 |
| @wordpress/fields | 0.53.0 | `7d66ba67f8dd` | 39 | 283113 |
| @wordpress/lazy-editor | 2.3.0 | `7d66ba67f8dd` | 58 | 138608 |
| @wordpress/block-directory | 6.3.0 | `7d66ba67f8dd` | 189 | 392778 |
| @wordpress/edit-post | 9.3.0 | `7d66ba67f8dd` | 266 | 825199 |
| @wordpress/edit-site | 8.3.0 | `7d66ba67f8dd` | 845 | 2574878 |
| @wordpress/boot | 0.28.0 | `7d66ba67f8dd` | 191 | 619620 |

</details>

## interrupted-cleanup

Bugfix release where deleting the prepared release refs is rejected; a rerun finishes cleanup.

Input commits: `trunk` at `8d9e1c7170be74dbc5cc3795f973f23e21e9cfb8`, `wp/latest` at `2f030acb23c87ca83f236b59265145b5d61bf0b9`.

| Step | Expected | Exit | Uploads | Rejected pushes | Duration |
| --- | --- | ---: | ---: | ---: | ---: |
| 1. reject prepared ref deletion | failure | 1 | 63 | 25 | 3.7 min |
| 2. resume from a fresh checkout | success | 1 | 0 | 0 | 0.7 min |

Last CLI output of each failed step:

```text
 ! [remote rejected]       refs/npm-release/wp-latest/tags/@wordpress/block-directory@6.3.1 (pre-receive hook declined)
 ! [remote rejected]       refs/npm-release/wp-latest/tags/@wordpress/block-editor@20.2.1 (pre-receive hook declined)
 ! [remote rejected]       refs/npm-release/wp-latest/tags/@wordpress/block-library@12.3.1 (pre-receive hook declined)
 ! [remote rejected]       refs/npm-release/wp-latest/tags/@wordpress/blocks@17.3.1 (pre-receive hook declined)
 ! [remote rejected]       refs/npm-release/wp-latest/tags/@wordpress/boot@0.28.1 (pre-receive hook declined)
 ! [remote rejected]       refs/npm-release/wp-latest/tags/@wordpress/build@0.29.1 (pre-receive hook declined)
 ! [remote rejected]       refs/npm-release/wp-latest/tags/@wordpress/commands@2.3.1 (pre-receive hook declined)
 ! [remote rejected]       refs/npm-release/wp-latest/tags/@wordpress/components@45.1.1 (pre-receive hook declined)
 ! [remote rejected]       refs/npm-release/wp-latest/tags/@wordpress/compose@9.3.1 (pre-receive hook declined)
 ! [remote rejected]       refs/npm-release/wp-latest/tags/@wordpress/core-abilities@0.26.1 (pre-receive hook declined)
 ! [remote rejected]       refs/npm-release/wp-latest/tags/@wordpress/core-commands@2.3.1 (pre-receive hook declined)
 ! [remote rejected]       refs/npm-release/wp-latest/tags/@wordpress/core-data@9.3.1 (pre-receive hook declined)
 ! [remote rejected]       refs/npm-release/wp-latest/tags/@wordpress/customize-widgets@6.3.1 (pre-receive hook declined)
 ! [remote rejected]       refs/npm-release/wp-latest/tags/@wordpress/data-controls@5.3.1 (pre-receive hook declined)
 ! [remote rejected]       refs/npm-release/wp-latest/tags/@wordpress/data@11.3.1 (pre-receive hook declined)
 ! [remote rejected]       refs/npm-release/wp-latest/tags/@wordpress/dataviews@22.2.1 (pre-receive hook declined)
 ! [remote rejected]       refs/npm-release/wp-latest/tags/@wordpress/edit-post@9.3.1 (pre-receive hook declined)
 ! [remote rejected]       refs/npm-release/wp-latest/tags/@wordpress/edit-site@8.3.1 (pre-receive hook declined)
 ! [remote rejected]       refs/npm-release/wp-latest/tags/@wordpress/edit-widgets@7.3.1 (pre-receive hook declined)
 ! [remote rejected]       refs/npm-release/wp-latest/tags/@wordpress/editor@16.3.1 (pre-receive hook declined)
 ! [remote rejected]       refs/npm-release/wp-latest/tags/@wordpress/element@10.3.1 (pre-receive hook declined)
error: failed to push some refs to 'file://<root>/runs/lerna-combined-e1bab39-20261214-2057/scenarios/interrupted-cleanup/remote.git'


[exit 1 after 222542ms]
```

```text

$ (cd <root>/runs/lerna-combined-e1bab39-20261214-2057/cli) <root>/toolchain/node-v24.20.0-darwin-arm64/bin/node --import file://<source repo>/tools/release/rehearsal/freeze-clock.mts tools/release/cli.js npm-bugfix --ci --repository-path <root>/runs/lerna-combined-e1bab39-20261214-2057/scenarios/interrupted-cleanup/step-2/publish

💃 Time to publish WordPress packages to npm 🕺

 To perform a release you'll have to be a member of the WordPress Team on npm.
 Welcome! This tool helps with npm publishing a new bugfix version of WordPress packages.
 Make sure that all required changes have been already cherry-picked to the `wp/latest` release branch.

>> Resuming the prepared release commit 74ca50d7b8296eab5048dcdd8f896121af2244c4 from a previous run.
>> Git metadata is already published on wp/latest; continuing finalization.
>> Backporting commits to "trunk".
Auto-merging packages/escape-html/package.json
CONFLICT (content): Merge conflict in packages/escape-html/package.json
error: could not apply 7556d4f95f... Update changelog files
hint: After resolving the conflicts, mark them with
hint: "git add/rm <pathspec>", then run
hint: "git cherry-pick --continue".
hint: You can instead skip this commit with "git cherry-pick --skip".
hint: To abort and get back to the state before "git cherry-pick",
hint: run "git cherry-pick --abort".
hint: Disable this message with "git config set advice.mergeConflict false"


[exit 1 after 43760ms]
```


### interrupted-cleanup: checks

- Pass: step 1 ends in failure
- **Fail**: step 2 ends in success
- Pass: the resumed run uploads nothing

### interrupted-cleanup: Git

Version commits: `74ca50d7b8296eab5048dcdd8f896121af2244c4`. Package tags created: 63 (63 annotated).

- `trunk`: `455c98af736b` Update changelog files (2 files); `233eea406c67` chore(release): publish (64 files)
- `wp/latest`: `7556d4f95fec` Update changelog files (2 files); `74ca50d7b829` chore(release): publish (64 files)
- prepared release refs created and still present at the end: 65

### interrupted-cleanup: registry

Uploads: 63. Requests: POST 200 ×2, GET 200 ×2449, GET 404 ×14, PUT 201 publish ×63.

<details><summary>Uploaded versions</summary>

| Package | Version | gitHead | Files | Unpacked bytes |
| --- | --- | --- | ---: | ---: |
| @wordpress/escape-html | 4.3.1 | `74ca50d7b829` | 15 | 66254 |
| @wordpress/element | 10.3.1 | `74ca50d7b829` | 68 | 353130 |
| @wordpress/compose | 9.3.1 | `74ca50d7b829` | 405 | 917947 |
| @wordpress/primitives | 5.3.1 | `74ca50d7b829` | 45 | 70373 |
| @wordpress/react-i18n | 5.3.1 | `74ca50d7b829` | 10 | 63806 |
| @wordpress/data | 11.3.1 | `74ca50d7b829` | 291 | 1066235 |
| @wordpress/router | 2.3.1 | `74ca50d7b829` | 36 | 96977 |
| @wordpress/theme | 5.1.1 | `74ca50d7b829` | 77 | 595848 |
| @wordpress/icons | 21.1.1 | `74ca50d7b829` | 2745 | 1933384 |
| @wordpress/keyboard-shortcuts | 6.3.1 | `74ca50d7b829` | 69 | 194936 |
| @wordpress/data-controls | 5.3.1 | `74ca50d7b829` | 11 | 72809 |
| @wordpress/rich-text | 9.0.1 | `74ca50d7b829` | 443 | 1075960 |
| @wordpress/reusable-blocks | 7.3.1 | `74ca50d7b829` | 37 | 69395 |
| @wordpress/abilities | 0.27.1 | `74ca50d7b829` | 72 | 321823 |
| @wordpress/nux | 11.3.1 | `74ca50d7b829` | 41 | 68721 |
| @wordpress/viewport | 7.3.1 | `74ca50d7b829` | 68 | 107111 |
| @wordpress/upload-media | 0.46.1 | `74ca50d7b829` | 243 | 1608169 |
| @wordpress/theme-build-tools | 1.2.1 | `74ca50d7b829` | 27 | 86119 |
| @wordpress/eslint-plugin | 29.0.1 | `74ca50d7b829` | 103 | 311246 |
| @wordpress/annotations | 4.3.1 | `74ca50d7b829` | 70 | 159779 |
| @wordpress/ui | 0.28.1 | `74ca50d7b829` | 2757 | 13169020 |
| @wordpress/blocks | 17.3.1 | `74ca50d7b829` | 511 | 2350839 |
| @wordpress/core-abilities | 0.26.1 | `74ca50d7b829` | 10 | 61866 |
| @wordpress/stylelint-config | 27.3.1 | `74ca50d7b829` | 8 | 33924 |
| @wordpress/build | 0.29.1 | `74ca50d7b829` | 37 | 299423 |
| @wordpress/grid | 0.13.1 | `74ca50d7b829` | 175 | 1174318 |
| @wordpress/components | 45.1.1 | `74ca50d7b829` | 4115 | 16211730 |
| @wordpress/global-styles-engine | 2.3.1 | `74ca50d7b829` | 210 | 1201633 |
| @wordpress/scripts | 37.3.1 | `74ca50d7b829` | 47 | 177820 |
| @wordpress/admin-ui | 3.3.1 | `74ca50d7b829` | 67 | 246082 |
| @wordpress/image-editor | 0.2.1 | `74ca50d7b829` | 255 | 1516456 |
| @wordpress/image-cropper | 2.3.1 | `74ca50d7b829` | 50 | 148112 |
| @wordpress/notices | 6.3.1 | `74ca50d7b829` | 114 | 289804 |
| @wordpress/plugins | 8.3.1 | `74ca50d7b829` | 48 | 126834 |
| @wordpress/preferences | 5.3.1 | `74ca50d7b829` | 134 | 196344 |
| @wordpress/dataviews | 22.2.1 | `74ca50d7b829` | 1297 | 6417730 |
| @wordpress/server-side-render | 7.3.1 | `74ca50d7b829` | 37 | 129662 |
| @wordpress/commands | 2.3.1 | `74ca50d7b829` | 115 | 300574 |
| @wordpress/interface | 11.3.1 | `74ca50d7b829` | 174 | 365932 |
| @wordpress/widget-primitives | 0.13.1 | `74ca50d7b829` | 155 | 416382 |
| @wordpress/patterns | 3.3.1 | `74ca50d7b829` | 198 | 491757 |
| @wordpress/core-data | 9.3.1 | `74ca50d7b829` | 906 | 4304927 |
| @wordpress/block-editor | 20.2.1 | `74ca50d7b829` | 5224 | 21621699 |
| @wordpress/block-library | 12.3.1 | `74ca50d7b829` | 7498 | 19527121 |
| @wordpress/widget-dashboard | 0.13.1 | `74ca50d7b829` | 558 | 1618398 |
| @wordpress/core-commands | 2.3.1 | `74ca50d7b829` | 57 | 165578 |
| @wordpress/views | 3.3.1 | `74ca50d7b829` | 57 | 193751 |
| @wordpress/media-editor | 0.24.1 | `74ca50d7b829` | 243 | 976810 |
| @wordpress/list-reusable-blocks | 6.3.1 | `74ca50d7b829` | 45 | 97675 |
| @wordpress/media-fields | 0.26.1 | `74ca50d7b829` | 167 | 269996 |
| @wordpress/widgets | 5.3.1 | `74ca50d7b829` | 163 | 357717 |
| @wordpress/format-library | 6.3.1 | `74ca50d7b829` | 164 | 508848 |
| @wordpress/global-styles-ui | 2.3.1 | `74ca50d7b829` | 743 | 4461772 |
| @wordpress/media-utils | 6.3.1 | `74ca50d7b829` | 216 | 849244 |
| @wordpress/fields | 0.53.1 | `74ca50d7b829` | 39 | 283113 |
| @wordpress/customize-widgets | 6.3.1 | `74ca50d7b829` | 281 | 623003 |
| @wordpress/edit-widgets | 7.3.1 | `74ca50d7b829` | 344 | 877491 |
| @wordpress/editor | 16.3.1 | `74ca50d7b829` | 2828 | 11070318 |
| @wordpress/block-directory | 6.3.1 | `74ca50d7b829` | 189 | 392778 |
| @wordpress/edit-post | 9.3.1 | `74ca50d7b829` | 266 | 825199 |
| @wordpress/lazy-editor | 2.3.1 | `74ca50d7b829` | 58 | 138608 |
| @wordpress/edit-site | 8.3.1 | `74ca50d7b829` | 845 | 2574878 |
| @wordpress/boot | 0.28.1 | `74ca50d7b829` | 191 | 619620 |

</details>

## identity-conflict

Bugfix release where the registry already has the next `@wordpress/escape-html` version from another commit.

Input commits: `trunk` at `8d9e1c7170be74dbc5cc3795f973f23e21e9cfb8`, `wp/latest` at `2f030acb23c87ca83f236b59265145b5d61bf0b9`.

Seeded registry versions with gitHead `0000000000000000000000000000000000000000`: `@wordpress/escape-html@4.3.1`.

| Step | Expected | Exit | Uploads | Rejected pushes | Duration |
| --- | --- | ---: | ---: | ---: | ---: |
| 1. release | failure | 1 | 0 | 0 | 1.1 min |

Last CLI output of each failed step:

```text
 - @wordpress/theme-build-tools: 1.2.0 => 1.2.1
 - @wordpress/ui: 0.28.0 => 0.28.1
 - @wordpress/upload-media: 0.46.0 => 0.46.1
 - @wordpress/viewport: 7.3.0 => 7.3.1
 - @wordpress/views: 3.3.0 => 3.3.1
 - @wordpress/widget-dashboard: 0.13.0 => 0.13.1
 - @wordpress/widget-primitives: 0.13.0 => 0.13.1
 - @wordpress/widgets: 5.3.0 => 5.3.1
 - @wordpress/build: 0.29.0 => 0.29.1

lerna info auto-confirmed 
lerna info execute Skipping git push
lerna info execute Skipping releases
lerna WARN ECYCLE Dependency cycles detected, you should fix these!
lerna WARN ECYCLE @wordpress/block-editor -> @wordpress/block-library -> @wordpress/block-editor
lerna WARN ECYCLE @wordpress/block-library -> @wordpress/core-data -> @wordpress/block-library
lerna WARN ECYCLE @wordpress/block-editor -> @wordpress/block-library -> @wordpress/core-data -> @wordpress/block-editor
lerna WARN ECYCLE @wordpress/block-editor -> @wordpress/block-library -> @wordpress/patterns -> @wordpress/block-editor
lerna success version finished
>> Checking npm authentication.
>> Authenticated as "rehearsal".
>> Verifying target package versions and dist-tags.
@wordpress/escape-html@4.3.1 exists in the npm registry with gitHead 0000000000000000000000000000000000000000, expected 74ca50d7b8296eab5048dcdd8f896121af2244c4.

[exit 1 after 65840ms]
```


### identity-conflict: checks

- Pass: step 1 ends in failure
- Pass: the seeded version is rejected for its gitHead
- Pass: nothing is uploaded
- Pass: no package tags are pushed

### identity-conflict: Git

Version commits: none. Package tags created: 0 (0 annotated).

- `wp/latest`: `7556d4f95fec` Update changelog files (2 files)

### identity-conflict: registry

Uploads: 0. Requests: POST 200 ×2, GET 200 ×2227.

## cancel-before-upload

Cancel a prepared release before any upload and confirm that no version reached the registry.

Not run: The Lerna-based CLI has no cancel command. Prepared refs can only be deleted by hand.
