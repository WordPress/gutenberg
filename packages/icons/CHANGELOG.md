<!-- Learn how to maintain this file at https://github.com/WordPress/gutenberg/tree/HEAD/packages#maintaining-changelogs. -->

## Unreleased

### Internal

-   Tighten `keywords` validation in `validate-collection.cjs` to reject empty arrays, empty strings, duplicates within an entry, and terms that repeat the icon label ([#86589](https://github.com/WordPress/gutenberg/pull/86589)).

## 21.2.0 (2026-12-16)

### Enhancements

-   `gallery`: Redraw the icon with smaller frames that sit further apart, so it pairs with the icon of the Gallery Grid variation ([#86134](https://github.com/WordPress/gutenberg/pull/86134)).

## 21.1.0 (2026-12-02)

### Enhancements

-   `update`: redraw the icon as two curved arrows circling each other, so it reads as a cycle. The two straight diagonal arrows it carried read closer to a resize affordance ([#87088](https://github.com/WordPress/gutenberg/pull/87088)).
-   `update`, `replay`, `backup`: redraw the three on a shared round base, a 7.25 radius circle centred on the canvas with the same arrowhead, so they read as one family. The `update` arrows keep pointing clockwise, as in #87088, and the `backup` clock hands now meet at the centre of the circle ([#87101](https://github.com/WordPress/gutenberg/pull/87101)).
-   `plus`: draw the strokes with square endcaps. The glyph grows from 12 to about 14 pixels, closer in weight to the icons it sits beside, such as the comment icon in the admin bar ([#87384](https://github.com/WordPress/gutenberg/pull/87384)).

### Internal

-   Update Storybook development dependencies to 10.6.8 ([#87255](https://github.com/WordPress/gutenberg/pull/87255)).
-   Update `vitest` development dependency to 5.1.1 ([#87254](https://github.com/WordPress/gutenberg/pull/87254)).

## 21.0.0 (2026-11-18)

### Breaking Changes

-   Rename the `file` icon to `folder`. The drawing it carried was a folder, so that is what it is now called ([#86526](https://github.com/WordPress/gutenberg/pull/86526)).
-   Redraw `file` as a single document, the icon the library was missing. Import `folder` to keep the previous drawing ([#86526](https://github.com/WordPress/gutenberg/pull/86526)).
-   Remove the `copySmall` and `pinSmall` icons. Their full-size counterparts `copy` and `pin` have been optically rebalanced, so a bespoke small drawing is no longer needed ([#85453](https://github.com/WordPress/gutenberg/pull/85453)).
-   Remove the `cautionFilled`, `helpFilled` and `plusCircleFilled` icons in favour of `caution`, `help` and `plusCircle`, which are drawn entirely in strokes and can therefore be stroke-weight balanced for their context ([#85453](https://github.com/WordPress/gutenberg/pull/85453)).
-   Remove the `cancelCircleFilled` icon. It has no stroke-drawn counterpart; use `close` where a cancel affordance is needed ([#85453](https://github.com/WordPress/gutenberg/pull/85453)).
-   Remove the `bellUnread` icon. Compose an unread indicator from the `bell` icon and a separately positioned dot instead, so the dot can be separated from the bell with a ring in the surrounding surface colour ([#85453](https://github.com/WordPress/gutenberg/pull/85453)).
-   Redraw `copy` on the footprint the removed `copySmall` occupied, so it sits lighter in the dense contexts that icon served, such as the link preview and the post URL field ([#85453](https://github.com/WordPress/gutenberg/pull/85453)).

### New Features

-   Add the `getAspectRatioIcon` function, which returns an icon that draws the shape of an aspect ratio, to pass to `Icon` ([#86348](https://github.com/WordPress/gutenberg/pull/86348)).

### Enhancements

-   `manifest.json`: Map 45 more Dashicons to `core-admin` icons. To do so, add 33 icons to the `core-admin` collection, such as `cloud`, `megaphone`, `trash`, `lock` and `play`, and add `chevronUpDown`, `file` and `folder` from the `core` collection to the `core-admin` collection too ([#86708](https://github.com/WordPress/gutenberg/pull/86708)).
-   `formatItalic`: Adds serifs to the italic icon for legibility ([#86561](https://github.com/WordPress/gutenberg/pull/86561)).
-   `formatListNumbered`, `formatListNumberedRTL`, `postDate`, `queryPaginationNumbers`, `subscript`, `superscript` and `termCount`: enlarge the numerals and draw them from one construction, so they stay legible at small sizes ([#85450](https://github.com/WordPress/gutenberg/pull/85450)).
-   `postCommentsCount`: drop the lines of text and pair a single speech bubble with the number sign, so the two halves of the icon read at the same weight ([#85450](https://github.com/WordPress/gutenberg/pull/85450)).
-   `wordCount`: redraw the number sign to match `postCommentsCount` ([#85450](https://github.com/WordPress/gutenberg/pull/85450)).
-   `customPostType`: draw the asterisk with six spokes, matching the one in [#85442](https://github.com/WordPress/gutenberg/pull/85442) ([#85450](https://github.com/WordPress/gutenberg/pull/85450)).

### Bug Fixes

-   `cover`: Redraw the icon on the frame the other container icons share, such as `image` and `caption`, correcting a footprint that read a size larger than its neighbors, and align the bookmark with the top edge of that frame ([#86420](https://github.com/WordPress/gutenberg/pull/86420)).

### Internal

-   Update the Storybook development dependencies to 10.6.6 ([#86507](https://github.com/WordPress/gutenberg/pull/86507)).
-   Update the Vitest development dependency to 5.1.0 ([#86509](https://github.com/WordPress/gutenberg/pull/86509)).
-   Add a `normalize-svg` script that rewrites a design-tool SVG export into the markup the library uses, run it on staged icons before each commit, and validate every library icon against it in the build ([#86657](https://github.com/WordPress/gutenberg/pull/86657)).

## 20.0.0 (2026-11-04)

### Breaking Changes

-   Rename the `lockOutline` icon to `lock`, replacing the previous `lock` icon. The stroke-drawn outline is the drawing that pairs with `unlock`, so it becomes the canonical lock ([#85740](https://github.com/WordPress/gutenberg/pull/85740)).
-   Remove the `lockSmall` icon. Use `lock`, which is stroke-drawn and can therefore be scaled down for the dense contexts `lockSmall` served, such as the list view ([#85740](https://github.com/WordPress/gutenberg/pull/85740)).
-   Remove the `insertBefore` and `insertAfter` icons. These were old Dashicons that were never used; use `create` or `plus` instead ([#85445](https://github.com/WordPress/gutenberg/pull/85445)).
-   Remove the `offline` icon. It was added in error for a React Native client that is no longer used, so it has no direct replacement; `info` or `error` can stand in ([#85445](https://github.com/WordPress/gutenberg/pull/85445)).

### New Features

-   Add the `asterisk` icon to the `core` and `core-admin` collections, as a generic stand-in for an item whose type is not known ([#85442](https://github.com/WordPress/gutenberg/pull/85442)).
-   Add the `database` icon ([#85273](https://github.com/WordPress/gutenberg/pull/85273)).
-   Add the `formInput` and `formSelect` icons ([#84074](https://github.com/WordPress/gutenberg/pull/84074)).

### Enhancements

-   `manifest.json`: Add the `error`, `info` and `postComments` icons to the `core-admin` collection, and `postComments` to the `core` collection, to replace the Dashicons in the "At a Glance" dashboard widget ([#85452](https://github.com/WordPress/gutenberg/pull/85452)).
-   `manifest.json`: Add 39 icons from the `core` collection to the `core-admin` collection, so the admin interface can render them in place of the Dashicons they replace ([#85541](https://github.com/WordPress/gutenberg/pull/85541)).
-   `manifest.json`: New `dashicons` property, listing the Dashicon class names a `core-admin` icon replaces. `manifest.php` includes it too ([#85541](https://github.com/WordPress/gutenberg/pull/85541)).

### Bug Fixes

-   `postComments`: restore the second speech bubble, which was lost when the icon was converted to a stroke drawing ([#85275](https://github.com/WordPress/gutenberg/pull/85275)).

### Internal

-   Update the Vitest development dependency to 5.0.5 ([#86173](https://github.com/WordPress/gutenberg/pull/86173)).
-   Update Storybook development dependencies to 10.6.5 ([#86172](https://github.com/WordPress/gutenberg/pull/86172)).

## 19.0.0 (2026-10-20)

### Breaking Changes

-   Raise the minimum required Node.js version to `>=22.13.0`, for stable `require(esm)` support ([#84313](https://github.com/WordPress/gutenberg/pull/84313)).

### Enhancements

-   `tag`, `termCount`, `termName` and `postTerms`: mirror the tag so it leans the same way as the other angled icons, such as `brush`, `pin` and `plugins`. The number in `termCount` stays readable ([#84675](https://github.com/WordPress/gutenberg/pull/84675)).
-   `manifest.json`: Add 18 popular admin menu icons to the `core-admin` collection ([#85072](https://github.com/WordPress/gutenberg/pull/85072)).

## 18.0.0 (2026-10-07)

### Breaking Changes

-   Stroke-based icons now scale their stroke width with their size. A 1.5-unit stroke renders at 1px for a 16px icon, 1.25px for a 20px icon, and 1.5px for a 24px icon ([#84081](https://github.com/WordPress/gutenberg/pull/84081)).
-   Upgrade React to v19 ([#83941](https://github.com/WordPress/gutenberg/pull/83941)).

### New Features

-   Add the `justifySpaceAround` icon ([#83519](https://github.com/WordPress/gutenberg/pull/83519)).

### Enhancements
-   Add initial search keywords to the icon manifest to improve icon discoverability ([#83884](https://github.com/WordPress/gutenberg/pull/83884)).
-   `formatBold`: draw the B with heavier vertical strokes so it reads as bold at a glance ([#83321](https://github.com/WordPress/gutenberg/pull/83321)).
-   `justifySpaceBetween` and `justifySpaceEvenly`: redraw so the two icons share one construction with the new `justifySpaceAround`, differing only in where the blocks sit ([#83519](https://github.com/WordPress/gutenberg/pull/83519)).
-   `headingLevel1` to `headingLevel6`: enlarge the drawings to improve their optical balance with the rest of the set ([#83268](https://github.com/WordPress/gutenberg/pull/83268)).
-   `manifest.json`: Add optional `keywords` property to improve discoverability. ([#82367](https://github.com/WordPress/gutenberg/pull/82367))
-   `blockDefault` and `typography`: redraw. `blockDefault` outlines its two tabs rather than filling them, and `typography` redraws the lowercase "a" ([#84073](https://github.com/WordPress/gutenberg/pull/84073)).

### Bug Fixes

-   Declare `react-dom` and `@types/react-dom` as peer dependencies, forwarding the peers of `@wordpress/element`, so strict package managers such as Yarn PnP can resolve them ([#83765](https://github.com/WordPress/gutenberg/pull/83765)).

## 17.0.0 (2026-09-23)

### Breaking Changes

-   A further 236 icons are now stroke-based. Use CSS `color` rather than `fill` to recolor them. ([#82540](https://github.com/WordPress/gutenberg/pull/82540), [#82754](https://github.com/WordPress/gutenberg/pull/82754))

### New Features

-   Add the `fullscreenExit`, `justifySpaceEvenly` and `reaction` icons ([#83338](https://github.com/WordPress/gutenberg/pull/83338)).

### Enhancements

-   Redraw a further 236 icons as stroke-based for variable stroke-width support, following the convention introduced in [#78808](https://github.com/WordPress/gutenberg/pull/78808), and refine the already stroke-based `image` and `commentAuthorAvatar` drawings. Most retain their original footprint; the table icons, `capturePhoto`, and `image` are slightly smaller, and several drawings in the final batch change by design. ([#82540](https://github.com/WordPress/gutenberg/pull/82540), [#82754](https://github.com/WordPress/gutenberg/pull/82754))
-   `manifest.json`: The `public` property is now a tri-state. Omitting it keeps an icon in the JS library only; `true` ships it to WordPress Core and exposes it through the icons REST API, making it selectable in the Icon block; `false` ships it and registers it in the `core` collection for server-side use via `wp_get_icon()`, while hiding it from the REST API and the Icon block. ([#82634](https://github.com/WordPress/gutenberg/pull/82634))
-   `manifest.json`: The `public` field now only controls whether an icon ships to WordPress Core ([#83277](https://github.com/WordPress/gutenberg/pull/83277)).
-   The `brush`, `dashboard`, `link`, `media`, `page`, `pin`, `plugins`, `sites`, `tool`, `update` and `wordpress` icons now ship to WordPress Core as non-public icons: they are registered in the `core` collection and stay available to server-side code via `wp_get_icon()`, but are not exposed through the icons REST API and are not selectable in the Icon block. ([#82634](https://github.com/WordPress/gutenberg/pull/82634), [#79451](https://github.com/WordPress/gutenberg/pull/79451))
-   `manifest.json`: New `collections` property, listing the collections an icon is registered in once it ships to WordPress Core. It replaces the `public` property and introduces the `core-admin` collection, which is not public and holds the icons the WordPress admin interface renders. ([#83261](https://github.com/WordPress/gutenberg/pull/83261), [#79451](https://github.com/WordPress/gutenberg/pull/79451))
-   `comment` and `plugins`: redraw for better optical balance ([#83338](https://github.com/WordPress/gutenberg/pull/83338)).
-   `brush` and `media`: redraw. `brush` becomes a wide paintbrush rather than a pencil, which the existing `pencil` icon already covers, and `media` becomes a camera with music notes so it is no longer easily confused with `image` ([#83338](https://github.com/WordPress/gutenberg/pull/83338)).

### Bug Fixes

-   `cornerBottomLeft`, `cornerBottomRight`, `cornerTopLeft`, `cornerTopRight`, `sidesBottom`, `sidesHorizontal`, `sidesLeft`, `sidesRight`, `sidesTop` and `sidesVertical`: dim the rest of the box again, so each variant reads as one highlighted side or corner rather than a plain box. The dimming was dropped when these were redrawn as stroke icons. ([#82940](https://github.com/WordPress/gutenberg/pull/82940))
-   Correct malformed drawings for `formatIndent`, `formatIndentRTL`, `formatOutdent`, `formatOutdentRTL`, `lock`, and `post`, and restore the missing second bar in `pause`. ([#82540](https://github.com/WordPress/gutenberg/pull/82540), [#82754](https://github.com/WordPress/gutenberg/pull/82754))

### Internal

-   Remove obsolete Jest test dependencies and types ([#82975](https://github.com/WordPress/gutenberg/pull/82975)).
-   Run rendered icon tests in Vitest Browser Mode ([#80995](https://github.com/WordPress/gutenberg/pull/80995)).

## 16.0.0 (2026-09-10)

### Breaking Changes

-   The `search` icon is now stroke-based. Use CSS `color` rather than `fill` to recolor it. ([#82338](https://github.com/WordPress/gutenberg/pull/82338))
-   Stroke-based icons now declare `fill: none` via inline `style` on the outer `<svg>` instead of the `fill` attribute, so the source's intent survives ordinary third-party CSS overrides like `.foo svg { fill: currentColor }` without using `!important`. Consumers should use CSS `color` to recolor icons. A `fill` prop or ordinary CSS `fill` declaration no longer overrides the intrinsic `fill: none`; pass `style={ { fill: value } }` to deliberately replace it. ([#78808](https://github.com/WordPress/gutenberg/pull/78808))
-   Stroke-based icons use `vector-effect="non-scaling-stroke"`, so their stroke width stays constant when rendered outside the Icon block at sizes other than 24px. The Icon block deliberately restores the previous proportional stroke scaling. When new bundled icon elements run with an older externalized `wp.components.Icon`, supplying an unrelated `style` prop can replace the icon's intrinsic style; update the paired packages together to retain merged styles. ([#78808](https://github.com/WordPress/gutenberg/pull/78808))

### Enhancements

-   Redraw 35 icons as stroke-based for variable stroke-width support, and introduce the `vector-effect="non-scaling-stroke"` convention so stroke weight stays consistent across icon sizes (originally landed in [#78774](https://github.com/WordPress/gutenberg/pull/78774), reverted in [#78854](https://github.com/WordPress/gutenberg/pull/78854) due to CSS-override regressions, re-introduced here with the resilience fix): `addCard`, `addTemplate`, `cancelCircleFilled`, `caution`, `cautionFilled`, `code`, `commentAuthorAvatar`, `cover`, `currencyDollar`, `currencyEuro`, `currencyPound`, `drafts`, `help`, `helpFilled`, `image`, `info`, `lifesaver`, `link`, `linkOff`, `navigation`, `notAllowed`, `paragraph`, `pending`, `plusCircle`, `plusCircleFilled`, `published`, `scheduled`, `siteLogo`, `square`, `starEmpty`, `starFilled`, `starHalf`, `styles`, `time`, `tip`. ([#78808](https://github.com/WordPress/gutenberg/pull/78808))
-   Redraw a further 63 icons as stroke-based for variable stroke-width support, following the convention introduced in [#78808](https://github.com/WordPress/gutenberg/pull/78808): `alignCenter`, `alignJustify`, `alignLeft`, `alignNone`, `alignRight`, `arrowDownLeft`, `arrowDownRight`, `arrowDown`, `arrowLeft`, `arrowRight`, `arrowUpLeft`, `arrowUpRight`, `arrowUp`, `blockMeta`, `category`, `chartBar`, `check`, `chevronDownSmall`, `chevronDown`, `chevronLeftSmall`, `chevronLeft`, `chevronRightSmall`, `chevronRight`, `chevronUpDown`, `chevronUpSmall`, `chevronUp`, `closeSmall`, `close`, `create`, `download`, `handle`, `homeButton`, `justifyBottom`, `justifyCenterVertical`, `justifyCenter`, `justifyLeft`, `justifyRight`, `justifySpaceBetweenVertical`, `justifySpaceBetween`, `justifyStretchVertical`, `justifyStretch`, `justifyTop`, `lineDashed`, `lineDotted`, `lineSolid`, `listView`, `menu`, `next`, `plus`, `positionCenter`, `positionLeft`, `positionRight`, `previous`, `pullLeft`, `pullRight`, `pullquote`, `reset`, `resizeCornerNE`, `rss`, `separator`, `stretchFullWidth`, `stretchWide`, `upload`. ([#78812](https://github.com/WordPress/gutenberg/pull/78812))

### Bug Fixes

-   `Icon`: Merge a consumer-supplied `style` prop with the icon's intrinsic styles instead of replacing them, so styles like `fill: none` on stroke-based icons survive unless the consumer overrides the same property explicitly. ([#78808](https://github.com/WordPress/gutenberg/pull/78808))

## 15.5.0 (2026-08-26)

### Internal

-   Split tsconfig into a build project and a default dev project so dev files are type checked without publishing their declarations. ([#81516](https://github.com/WordPress/gutenberg/pull/81516))
-   Point tsconfig references at split dependencies' build projects. ([#81514](https://github.com/WordPress/gutenberg/pull/81514))

## 15.4.0 (2026-08-12)

### Enhancements

-   Add the `inlineImage` icon. ([#81271](https://github.com/WordPress/gutenberg/pull/81271))
-   Add the `playlistTrack` icon. ([#80959](https://github.com/WordPress/gutenberg/pull/80959))

### Internal

-   Remove obsolete dependency grouping comments as part of the repository-wide separator-free import migration. ([#81248](https://github.com/WordPress/gutenberg/pull/81248))

## 15.3.0 (2026-07-29)

### Enhancements

-   Normalize `keyboard-close`, `offline`, and `wordpress` to use the standard `viewBox="0 0 24 24"`. ([#80273](https://github.com/WordPress/gutenberg/pull/80273))

## 15.2.0 (2026-07-14)

### Enhancements

-   Widen React peer dependency ranges to `^18 || ^19` to support both React 18 and React 19 environments ([#80024](https://github.com/WordPress/gutenberg/pull/80024)).
-   Add Playlist icon. ([#80168](https://github.com/WordPress/gutenberg/pull/80168)).
-   Add new "sites" icon. ([#80094](https://github.com/WordPress/gutenberg/pull/80094)).

## 15.1.0 (2026-07-01)

## 15.0.0 (2026-06-24)

### Breaking Changes

-   Update all icons to render with `currentColor` by default. Consumers that style icons by setting inherited `fill` on a wrapper should set `color` instead, or pass `style={ { color: ... } }` to the icon. ([#79320](https://github.com/WordPress/gutenberg/pull/79320))

## 14.0.1 (2026-06-16)

## 14.0.0 (2026-06-10)

### Code Quality

-   Add missing `@types/react` dependency. [#78882](https://github.com/WordPress/gutenberg/pull/78882).

### Breaking Changes

-   Rename `timeToRead` icon to `time`. ([#78804](https://github.com/WordPress/gutenberg/pull/78804))
-   Remove `tab` icon. ([#77439](https://github.com/WordPress/gutenberg/pull/77439))

## 13.2.0 (2026-05-27)

## 13.1.0 (2026-05-14)

## 13.0.0 (2026-04-29)

### Breaking Changes

-   Rename Tabs-related icons: `tabs-menu` to `tab-list`, `tabs-menu-item` to `tab`, and `tab` to `tab-panel`. ([#77418](https://github.com/WordPress/gutenberg/pull/77418))

## 12.2.0 (2026-04-15)

## 12.1.0 (2026-04-01)

## 12.0.0 (2026-03-18)

### Breaking Changes

-   Rename `formatLtr` icon to `formatLTR`. ([#76074](https://github.com/WordPress/gutenberg/pull/76074))

## 11.8.0 (2026-03-04)

## 11.7.0 (2026-02-18)

### Enhancements

-   Add new `navigation-overlay` icon. ([#75249](https://github.com/WordPress/gutenberg/issues/75249))

## 11.6.0 (2026-01-29)

## 11.5.0 (2026-01-16)

## 11.3.0 (2025-11-26)

### Enhancements

-   Add new `cart` icon. ([#73509](https://github.com/WordPress/gutenberg/pull/73509))

## 11.2.0 (2025-11-12)

## 11.1.0 (2025-10-29)

## 11.0.0 (2025-10-17)

### Breaking Changes

-   Remove `edit` and `warning` icons, which were aliases to `pencil` and `cautionFilled`, respectively. Switch to SVG icons as canonical source format, letting the system auto-generate the React elements and index. ([#71878](https://github.com/WordPress/gutenberg/pull/71878)).
-   Ensure both SVG and generated TSX code in `src/` are included in the published package. ([#72299](https://github.com/WordPress/gutenberg/pull/72299))

### Enhancements

-   Update `check` to be more optically balanced. ([#72101](https://github.com/WordPress/gutenberg/pull/72101))
-   Add new `timeToRead` and `wordCount` icons. ([#72240](https://github.com/WordPress/gutenberg/pull/72240))

## 10.32.0 (2025-10-01)

## 10.31.0 (2025-09-17)

## 10.30.0 (2025-09-03)

## 10.29.0 (2025-08-20)

-   Breaking change: deprecate `moreHorizontalMobile` icon. This was added in error, and `moreHorizontal` should be used instead. ([#71172](https://github.com/WordPress/gutenberg/pull/71172))

## 10.28.0 (2025-08-07)

-   Add new `dashboard` icon ([#70300](https://github.com/WordPress/gutenberg/pull/70300)).

## 10.27.0 (2025-07-23)

-   Update `cancelCircleFilled`, `currencyDollar`, `currencyPound`, `currencyEuro`, `globe`, `helpFilled`, `siteLogo`, `swatch`, to have unified circular size footprints. ([https://github.com/WordPress/gutenberg/pull/70581](#70581)).
-   Update `help`, `plusCircle`, and `typography` icons to have a unified circular footprint that matches other circle icons. ([#70299](https://github.com/WordPress/gutenberg/pull/70299)).
-   Update `plusCircleFilled` to have unified circular size footprints. ([https://github.com/WordPress/gutenberg/pull/70650](#70650)).

## 10.26.0 (2025-06-25)

## 10.25.0 (2025-06-04)

## 10.24.0 (2025-05-22)

## 10.23.0 (2025-05-07)

## 10.22.0 (2025-04-11)

## 10.21.0 (2025-03-27)

## 10.20.0 (2025-03-13)

## 10.19.0 (2025-02-28)

## 10.18.0 (2025-02-12)

## 10.17.0 (2025-01-29)

## 10.16.0 (2025-01-15)

## 10.15.0 (2025-01-02)

-   Add new `caution` icon ([#66555](https://github.com/WordPress/gutenberg/pull/66555)).
-   Add new `error` icon ([#66555](https://github.com/WordPress/gutenberg/pull/66555)).
-   Deprecate `warning` icon and rename to `cautionFilled` ([#67895](https://github.com/WordPress/gutenberg/pull/67895)).

## 10.14.0 (2024-12-11)

## 10.13.0 (2024-11-27)

## 10.12.0 (2024-11-16)

## 10.11.0 (2024-10-30)

## 10.10.0 (2024-10-16)

### Enhancements

-   Update `cloudUpload` icon to improve visibility of the up arrow.

### New Features

-   Add new `cloudDownload` icon.
-   Update `unseen` icon to be a strike-through eye, rather than a closed eye, to match provide consistency. ([#65914](https://github.com/WordPress/gutenberg/pull/65914)).

## 10.9.0 (2024-10-03)

## 10.8.0 (2024-09-19)

### New Features

-   Add new `envelope` icon.

-   Add new `bell` and `bell-unread` icons.
-   Add new `arrowUpLeft` and `arrowDownRight` icons.

## 10.7.0 (2024-09-05)

## 10.6.0 (2024-08-21)

## 10.5.0 (2024-08-07)

### New Features

-   Add new `send` icon.

## 10.4.0 (2024-07-24)

## 10.3.0 (2024-07-10)

## 10.2.0 (2024-06-26)

## 10.1.0 (2024-06-15)

## 10.0.0 (2024-05-31)

### Breaking Changes

-   Increase the minimum required Node.js version to v18.12.0 matching long-term support releases ([#31270](https://github.com/WordPress/gutenberg/pull/61930)). Learn more about [Node.js releases](https://nodejs.org/en/about/previous-releases).

## 9.49.0 (2024-05-16)

## 9.48.0 (2024-05-02)

## 9.47.0 (2024-04-19)

## 9.46.0 (2024-04-03)

-   Add new `chevronDownSmall` icon.

## 9.45.0 (2024-03-21)

## 9.44.0 (2024-03-06)

## 9.43.0 (2024-02-21)

## 9.42.0 (2024-02-09)

## 9.41.0 (2024-01-24)

## 9.40.0 (2024-01-10)

## 9.39.0 (2023-12-13)

## 9.38.0 (2023-11-29)

## 9.37.0 (2023-11-16)

### New Features

-   Add new `funnel` icon.

## 9.36.0 (2023-11-02)

## 9.35.0 (2023-10-18)

## 9.34.0 (2023-10-05)

## 9.33.0 (2023-09-20)

### Enhancements

-   `<Icon>` now forwards ref to the underlying child component ([#54492](https://github.com/WordPress/gutenberg/pull/54492)).

## 9.32.0 (2023-08-31)

### Bug Fixes

-   Fixed invalid XML namespace on `alignJustify`, `customLink`, `mapMarker`, `postContent` and `title` ([#53955](https://github.com/WordPress/gutenberg/pull/53955)).

## 9.31.0 (2023-08-16)

## 9.30.0 (2023-08-10)

## 9.29.0 (2023-07-20)

## 9.28.0 (2023-07-05)

## 9.27.0 (2023-06-23)

## 9.26.0 (2023-06-07)

## 9.25.0 (2023-05-24)

### New Features

-   Add new `HeadingLevel` icons. ([#50856](https://github.com/WordPress/gutenberg/pull/50856))

## 9.24.0 (2023-05-10)

## 9.23.0 (2023-04-26)

## 9.22.0 (2023-04-12)

## 9.21.0 (2023-03-29)

## 9.20.0 (2023-03-15)

## 9.19.0 (2023-03-01)

## 9.18.0 (2023-02-15)

## 9.17.0 (2023-02-01)

## 9.16.0 (2023-01-11)

## 9.15.0 (2023-01-02)

## 9.14.0 (2022-12-14)

## 9.13.0 (2022-11-16)

## 9.12.0 (2022-11-02)

## 9.11.0 (2022-10-19)

## 9.10.0 (2022-10-05)

## 9.9.0 (2022-09-21)

## 9.8.0 (2022-09-13)

## 9.7.0 (2022-08-24)

## 9.6.0 (2022-08-10)

## 9.5.0 (2022-07-27)

## 9.4.0 (2022-07-13)

## 9.3.0 (2022-06-29)

## 9.2.0 (2022-06-15)

## 9.1.0 (2022-06-01)

## 9.0.0 (2022-05-18)

### Breaking Changes

-   Removed icons no longer used by the UI: `commentTitle`, `postTitle`, `queryTitle`, `archiveTitle`.

### Enhancements

-   Update the `title` icon to match g2 design language. ([#40596](https://github.com/WordPress/gutenberg/pull/40596))

## 8.4.0 (2022-05-04)

## 8.3.0 (2022-04-21)

### New Features

-   Add new `filter` icon. ([#40435](https://github.com/WordPress/gutenberg/pull/40435))

-   Add new `commentTitle` icon. ([#40419](https://github.com/WordPress/gutenberg/pull/40419))

## 8.2.0 (2022-04-08)

### New Features

-   Add new `row` and `copy` icons. ([#39690](https://github.com/WordPress/gutenberg/pull/39690))
-   Add new `listItem` icon. ([#39929](https://github.com/WordPress/gutenberg/pull/39929))

## 8.1.0 (2022-03-23)

## 8.0.0 (2022-03-11)

### Breaking Changes

-   Changed `dragHandle` footprint from 18x18 to 24x24 to match other icons. ([#39342](https://github.com/WordPress/gutenberg/pull/39342))

## 7.0.0 (2022-02-23)

### New Features

-   Added new icon: `post`, and refreshed the existing `pin` icon. ([#39139](https://github.com/WordPress/gutenberg/pull/39139))

### Breaking Changes

-   Removed icons that were added by mistake: `alignJustifyAlt`, `cogAlt`, `sparkles`, `trashFilled`. ([#38849](https://github.com/WordPress/gutenberg/pull/38849))

## 6.3.0 (2022-02-10)

### New Features

-   Added new block icon: `tip` ([#38424](https://github.com/WordPress/gutenberg/pull/38424)).
-   Added new query title, post terms icons, updated pagination, pagination next/prev, and pagination numbers icons: `tip` ([#38521](https://github.com/WordPress/gutenberg/pull/38521)).

## 6.2.0 (2022-01-27)

## 6.1.0 (2021-11-07)

### New Features

-   Added new block icons: `commentAuthorAvatar`, `commentAuthorName`, `commentContent` and `commentReplyLink` ([#36171](https://github.com/WordPress/gutenberg/pull/36171)).

## 6.0.0 (2021-10-12)

### Breaking Changes

-   Removed the `minus` icon, which was only used once in the block editor, in favor of the new `reset` icon which offers a more refined vector.

## 5.0.0 (2021-07-29)

### Breaking Changes

-   Upgraded React components to work with v17.0 ([#29118](https://github.com/WordPress/gutenberg/pull/29118)). There are no new features in React v17.0 as explained in the [blog post](https://reactjs.org/blog/2020/10/20/react-v17.html).

## 4.1.0 (2021-07-21)

## 4.0.0 (2021-05-20)

### Breaking Changes

-   Removed icons: `camera`, `chartLine`, `closeCircleFilled`, `controlsRepeat`, `expand`, as they all have better existing alternatives, and were unused by the block editor. Instead of `camera`, use `capturePhoto`. Instead of `chartLine`, use `chartBar` or `trendingUp` or `trendingDown`, instead of `closeCircleFilled`, use `close`, instead of `controlsRepeat` which was used for Reusable Blocks, consider `reusableBlock`, and instead of `expand`, use `fullscreen`.

## 3.0.0 (2021-05-14)

### Breaking Changes

-   Drop support for Internet Explorer 11 ([#31110](https://github.com/WordPress/gutenberg/pull/31110)). Learn more at https://make.wordpress.org/core/2021/04/22/ie-11-support-phase-out-plan/.
-   Increase the minimum Node.js version to v12 matching Long Term Support releases ([#31270](https://github.com/WordPress/gutenberg/pull/31270)). Learn more at https://nodejs.org/en/about/releases/.

## 2.10.0 (2021-03-17)

## 2.0.0 (2020-05-14)

### Breaking Changes

-   `star` icon removed as it is duplicative of `star-filled`. ([#21825](https://github.com/WordPress/gutenberg/pull/21825))

### New Features

-   Include TypeScript type declarations ([#21781](https://github.com/WordPress/gutenberg/pull/21781))

## 1.3.1 (2020-04-15)

### Bug Fixes

-   Hide TypeScript type declarations ([#21613](https://github.com/WordPress/gutenberg/pull/21613))
    after they were found to conflict with DefinitelyTyped provided declarations.

## 1.3.0 (2020-04-15)

-   Include TypeScript type declarations ([#21487](https://github.com/WordPress/gutenberg/pull/21487))

## 1.0.0 (2020-02-04)

Initial release.
