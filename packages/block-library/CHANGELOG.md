<!-- Learn how to maintain this file at https://github.com/WordPress/gutenberg/tree/HEAD/packages#maintaining-changelogs. -->

## Unreleased

### New Features

-   Add Description List, Description Term, and Description Detail blocks ([#81728](https://github.com/WordPress/gutenberg/pull/81728)).

### Enhancements

-   Navigation and Custom HTML: Match the lighter border and larger corner radius of the `Placeholder` component in the selected Navigation placeholder and the Custom HTML marker ([#88573](https://github.com/WordPress/gutenberg/pull/88573)).
-   Image: Show a spinner in the lightbox while the next image loads after a swipe ([#88793](https://github.com/WordPress/gutenberg/pull/88793)).
-   Search: Move the block's own Width setting to the `dimensions.width` block support, so width is set from the Dimensions panel and can be set in Global Styles. Existing `width` and `widthUnit` attributes keep rendering and migrate when a post is re-saved ([#82224](https://github.com/WordPress/gutenberg/pull/82224)).
-   Search: Stop registering the legacy `width` and `widthUnit` attributes ([#89074](https://github.com/WordPress/gutenberg/pull/89074)).
-   Comments Title: Show "Title" instead of "Post Title" in the template preview, like the Title block ([#89003](https://github.com/WordPress/gutenberg/pull/89003)).
-   Query Pagination: Run the `paginate_links` filter on the Next Page and Previous Page links of a custom query, like the Page Numbers block ([#89112](https://github.com/WordPress/gutenberg/pull/89112)).
-   Table of Contents: List headings that are shallower than the first heading, and end a section at a shallower heading, instead of leaving them out ([#88136](https://github.com/WordPress/gutenberg/pull/88136)).
-   Archives: Make the label above the dropdown editable in the editor canvas ([#70492](https://github.com/WordPress/gutenberg/pull/70492)).

### Bug Fixes

-   Buttons: Preserve the link target and `rel` when transforming a Paragraph into Buttons ([#88551](https://github.com/WordPress/gutenberg/pull/88551)).
-   Verse, Preformatted and Code: Keep newlines from the HTML source out of the block when transforming a Paragraph (or a Quote into Verse). A newline after a `<br>` is dropped and any other one becomes a space, so classic content no longer gains a blank line between lines ([#88871](https://github.com/WordPress/gutenberg/pull/88871)).
-   Query Loop: Show the query settings when the block is the root of a pattern, without having to edit the pattern ([#88986](https://github.com/WordPress/gutenberg/pull/88986)).
-   Navigation: Show submenu dropdowns and the overlay menu above sticky blocks ([#87262](https://github.com/WordPress/gutenberg/pull/87262)).
-   Navigation Submenu: Wrap a Login/out block in a list item, so the submenu stays a valid list. Submenus now use the Navigation block's `block_core_navigation_listable_blocks` list, so a third-party block is wrapped only when a plugin adds it to that filter ([#87811](https://github.com/WordPress/gutenberg/pull/87811)).
-   Navigation: Wrap Login/out in a list item, like Site Title and Site Logo, so it stays inside the menu list instead of splitting it. A wrapped block hidden on a viewport now hides its list item too, instead of leaving an empty one ([#87811](https://github.com/WordPress/gutenberg/pull/87811)).
-   Comments Link: Show the link when comments are closed but the post has comments, like the Comments block, and quote its `href` attribute ([#88691](https://github.com/WordPress/gutenberg/pull/88691)).
-   Cover: Stop the featured image effect re-running after its own writes, and skip it in previews, which made a Cover in a template part inside a Query Loop re-render in an endless loop ([#76521](https://github.com/WordPress/gutenberg/pull/76521)).
-   Template Part: Show the description of a template part's area when the part has none of its own, instead of a blank line ([#88737](https://github.com/WordPress/gutenberg/pull/88737)).
-   Query Total, Post Template, Query No Results and the Query Pagination blocks: Use page 1 when the page number in the URL is 0, negative or not a number. Query Total no longer shows a negative range, and the Post Template no longer lists no posts or the posts of another page ([#88734](https://github.com/WordPress/gutenberg/pull/88734)).
-   Classic: "Convert to blocks" changes blocks that are not allowed into allowed ones, such as a link in a Paragraph instead of an Embed, so the conversion no longer does nothing ([#84183](https://github.com/WordPress/gutenberg/pull/84183)).
-   Media & Text: Ignore an unsupported file dropped on the placeholder, instead of showing a loading spinner that never finishes ([#88911](https://github.com/WordPress/gutenberg/pull/88911)).
-   Table: Keep the rows of every `tbody` when converting pasted HTML ([#88946](https://github.com/WordPress/gutenberg/pull/88946)).
-   Image: Reserve less vertical space around the enlarged lightbox image on small landscape screens, such as a rotated phone, and keep the lightbox within the visible area when browser toolbars are showing ([#82825](https://github.com/WordPress/gutenberg/pull/82825)).
-   Navigation: Don't add a published page created from the link UI as a Navigation Link when the Navigation block has a Page List, which already lists it ([#87381](https://github.com/WordPress/gutenberg/pull/87381)).
-   Navigation: Lower the specificity of the click-to-open submenu toggle's reset styles, so custom CSS can change its background, border and font styles ([#88393](https://github.com/WordPress/gutenberg/pull/88393)).
-   Navigation: Load the menu a `ref` points to only when it is a navigation menu, and show the fallback otherwise ([#89010](https://github.com/WordPress/gutenberg/pull/89010)).
-   Gallery: Stop showing the "all files need to be image formats" notice when images are selected from the experimental media upload modal ([#89007](https://github.com/WordPress/gutenberg/pull/89007)).
-   Gallery: Keep the width and height of the original image blocks when previewing the transform from Image to Gallery ([#89170](https://github.com/WordPress/gutenberg/pull/89170)).
-   Tabs: Save the default tab as an `isDefault` attribute on its Tab Panel instead of the Tabs block's `activeTabIndex`, so it stays on the same tab panel when tab panels are moved, duplicated or deleted ([#87156](https://github.com/WordPress/gutenberg/pull/87156)).
-   Image: Make lightbox arrow keys, navigation icons, and swipe direction work in RTL languages ([#89163](https://github.com/WordPress/gutenberg/pull/89163)).
-   Navigation: Prevent a fatal error when a typography value in the block's `style` attribute, such as `fontStyle`, is not a string ([#89184](https://github.com/WordPress/gutenberg/pull/89184)).

## 12.4.0 (2026-12-16)

### Enhancements

-   Navigation Submenu: Target `.wp-block-navigation-submenu > .wp-block-navigation__submenu-container` for `border`, `color`, and `spacing.padding` selectors in `block.json` so `theme.json` and Global Styles apply to the dropdown container instead of the parent list item ([#85278](https://github.com/WordPress/gutenberg/pull/85278)).
-   Post Featured Image: Add a "Feature the first image" toggle for the `useFirstImageFromPost` attribute, offered in Query Loops ([#76817](https://github.com/WordPress/gutenberg/pull/76817)).
-   Add TypeScript types for single-block imports from `build-module` by mapping each `.mjs` file to its declaration in `build-types` ([#88084](https://github.com/WordPress/gutenberg/pull/88084)).
-   Tab List: Add font style support ([#87824](https://github.com/WordPress/gutenberg/pull/87824)).
-   Search: Support array values in the `query` attribute by rendering one `name[]` hidden input per value, so a block variation can limit search to several post types ([#83343](https://github.com/WordPress/gutenberg/pull/83343)).
-   Accordion Heading: Use the `text-decoration-line` longhand instead of the `text-decoration` shorthand for the title's hover underline, so it no longer resets the text decoration style, color and thickness a theme sets ([#75354](https://github.com/WordPress/gutenberg/pull/75354)).
-   Cover: Offer "Embed video from URL" in the Media control of the block settings sidebar, as in the block toolbar ([#87598](https://github.com/WordPress/gutenberg/pull/87598)).
-   Cover: Add "Insert from URL" for the background image or video, in the placeholder, the toolbar and the sidebar Media control. A link to an allowed video provider, such as YouTube, is added as an embedded video background ([#88440](https://github.com/WordPress/gutenberg/pull/88440)).
-   Image, Gallery, Cover, Audio, Video, Site Logo, and Playlist: Open toolbar media and text popovers with the default popover instead of the high-contrast `toolbar` variant ([#84567](https://github.com/WordPress/gutenberg/pull/84567)).

### Bug Fixes

-   Latest Posts: Keep lazy-loaded featured images at their size instead of stretching them to the full column width ([#88628](https://github.com/WordPress/gutenberg/pull/88628)).
-   Cover, Video: Keep the poster image when transforming a Video block into a Cover block or a Cover block into a Video block ([#88562](https://github.com/WordPress/gutenberg/pull/88562)).
-   Page List: Apply the Navigation block's submenu and overlay colors to the submenu container instead of to each submenu item, matching the Navigation Submenu block, so the dropdown panel itself takes the overlay background ([#87675](https://github.com/WordPress/gutenberg/pull/87675)).
-   Navigation Link, Navigation Submenu: Don't render links to categories, tags and other terms that have been deleted, as is already done for deleted posts and pages ([#88354](https://github.com/WordPress/gutenberg/pull/88354)).
-   Post Featured Image: Don't show the first content image of a password-protected post as its fallback, and show the same image in the editor as on the front end, including one inserted by URL or inside a Cover block ([#76817](https://github.com/WordPress/gutenberg/pull/76817)).
-   Home Link: Show "Home" as the placeholder of an empty label in the editor canvas and the Text field, matching the label rendered on the front end, instead of showing it as label text that is not saved ([#88198](https://github.com/WordPress/gutenberg/pull/88198)).
-   Query Pagination: Add missing `attributes` and `supports` to the wrapper `div` deprecation so migrated blocks preserve them ([#88300](https://github.com/WordPress/gutenberg/pull/88300)).
-   Post Date: Return migrated attributes for other `displayType` values in the `v2` deprecation while preserving `anchor` and empty `datetime` attributes ([#88294](https://github.com/WordPress/gutenberg/pull/88294)).
-   Site Logo: Reset block settings and remove media when choosing "Reset all" in the Settings and Media panels ([#88289](https://github.com/WordPress/gutenberg/pull/88289)).
-   Categories: Remove the unused `isResolvingTaxonomies` read from the taxonomy `useEntityRecords` call ([#88144](https://github.com/WordPress/gutenberg/pull/88144)).
-   Comment Template: Key comment list items by `commentId` instead of array index ([#88126](https://github.com/WordPress/gutenberg/pull/88126)).
-   Latest Posts: Apply the block's excerpt length setting on the front end and in the editor preview even when a theme or plugin filters `excerpt_length` ([#87521](https://github.com/WordPress/gutenberg/pull/87521)).
-   Comment Date: Show the comment date in the selected date format in the editor, instead of the raw date string ([#88034](https://github.com/WordPress/gutenberg/pull/88034)).
-   Unsupported: Return the original block's title as the accessibility label when that block type is registered, instead of throwing an error ([#87976](https://github.com/WordPress/gutenberg/pull/87976)).
-   Comment Author Avatar: Use numbers for the minimum and maximum of the image size control, so its reset fill is drawn correctly ([#87974](https://github.com/WordPress/gutenberg/pull/87974)).
-   Buttons: Don't offer the transform from Paragraph for paragraphs containing footnotes, preventing text corruption and footnote loss ([#87727](https://github.com/WordPress/gutenberg/pull/87727)).
-   Post Navigation Link: Keep the custom label on the front end when an arrow is shown ([#86122](https://github.com/WordPress/gutenberg/pull/86122)).
-   Navigation: Make "Create new Menu" in the placeholder's menu selector create a menu instead of throwing an error, and give the menus in the block settings and List View menu selectors their "Switch to" accessible names ([#87983](https://github.com/WordPress/gutenberg/pull/87983)).
-   Post Title: Show the title as a link in the editor when "Make title a link" is on and there is no post to show, such as in the template editor, so link colors and hover styles match the front end ([#88296](https://github.com/WordPress/gutenberg/pull/88296)).
-   List, Pullquote: Keep the HTML anchor of the first block when transforming Paragraph or Heading blocks into a List, or Paragraph blocks into a Pullquote ([#87842](https://github.com/WordPress/gutenberg/pull/87842)).
-   Tabs: Apply the block's italic font style to the tab labels, not only to the panel content ([#87804](https://github.com/WordPress/gutenberg/pull/87804)).
-   Tabs: Give each copy of an anchored Tabs block rendered more than once on a page, such as a synced pattern used twice, its own tab and panel IDs, so the second copy shows its panels ([#86376](https://github.com/WordPress/gutenberg/pull/86376)).
-   Image: In right-to-left languages with classic themes, keep the editor margin of left- and right-aligned images on the side facing the text, matching the front end ([#87965](https://github.com/WordPress/gutenberg/pull/87965)).
-   Cover: Apply the duotone filter to a background image wrapped in a `picture` element, as image optimization plugins do ([#86067](https://github.com/WordPress/gutenberg/pull/86067)).
-   Button: Leave focus where the user clicked when the link editor closes because focus moved elsewhere, instead of moving it back to the button text ([#87851](https://github.com/WordPress/gutenberg/pull/87851)).
-   Term Template: Fall back to the values the editor requests when the markup leaves out `termQuery` keys such as `order`, `orderBy` or `hideEmpty`, instead of logging "Undefined array key" warnings and ordering the terms newest first ([#83161](https://github.com/WordPress/gutenberg/pull/83161)).
-   Gallery: When the theme no longer offers the saved Aspect ratio, such as after a theme switch, show it as a disabled "(unavailable)" option instead of "Original", and keep the control shown when no other ratios are left ([#87992](https://github.com/WordPress/gutenberg/pull/87992)).
-   Image: Keep a one-line caption in the lightbox from showing a scrollbar, by leaving room for it below the image ([#88046](https://github.com/WordPress/gutenberg/pull/88046)).
-   Cover: Make the resize handle read and update the minimum height of the selected viewport when responsive editing is on ([#87951](https://github.com/WordPress/gutenberg/pull/87951)).
-   Table: Apply Global Styles link and caption colours to the caption by moving the block's root selector to the figure. `wp_get_block_css_selector( 'core/table' )` now returns `.wp-block-table` ([#87227](https://github.com/WordPress/gutenberg/pull/87227)).
-   Image, Audio, Video, File, Playlist Track: Upload a pasted or dropped file once, instead of once more for every block preview, such as each post in a Query Loop ([#88494](https://github.com/WordPress/gutenberg/pull/88494)).
-   Image: Open the overridden image in the lightbox when a synced pattern overrides the image ([#88519](https://github.com/WordPress/gutenberg/pull/88519)).
-   RSS: Fix PHP deprecation notices for feed items without a title or link ([#86836](https://github.com/WordPress/gutenberg/pull/86836)).

## 12.3.0 (2026-12-02)

### Enhancements

-   Add TypeScript type declarations (`build-types`) to package exports ([#87802](https://github.com/WordPress/gutenberg/pull/87802)).
-   Social Icon: Update the Dribbble icon to the current logo ([#87518](https://github.com/WordPress/gutenberg/pull/87518)).
-   Post Title: Add text shadow support ([#87377](https://github.com/WordPress/gutenberg/pull/87377)).
-   Image: Show the image caption inside the lightbox ("Enlarge on click"), for both single images and gallery images ([#81500](https://github.com/WordPress/gutenberg/pull/81500)).

### Bug Fixes

-   Details: Open or close the block in the editor when "Open by default" changes, including on undo ([#87648](https://github.com/WordPress/gutenberg/pull/87648)).
-   Query Loop: When the saved sort order isn't one of the Order by options, such as `rand`, show it as a disabled "(unavailable)" option instead of "Newest to oldest" ([#87738](https://github.com/WordPress/gutenberg/pull/87738)).
-   Navigation: Show a selected overlay template part that no longer exists as a disabled "(unavailable)" option, like the other block settings, instead of an enabled "(missing)" option ([#87797](https://github.com/WordPress/gutenberg/pull/87797)).
-   File: Don't save a download button with no text, which rendered as a link without an accessible name. Existing blocks are updated when edited ([#87664](https://github.com/WordPress/gutenberg/pull/87664)).
-   Login/out: Apply the "Redirect to current URL" setting to the login form, so turning it off sends users to the Dashboard after logging in, as the "Log in" link does ([#87808](https://github.com/WordPress/gutenberg/pull/87808)).
-   Playlist Track: Remove the option to hide a track ([#87790](https://github.com/WordPress/gutenberg/pull/87790)).
-   Breadcrumbs: Build the parent item the same way as the ancestor items ([#87756](https://github.com/WordPress/gutenberg/pull/87756)).
-   Breadcrumbs: Leave out ancestor pages the visitor can't view, such as private or draft pages, so their titles aren't shown to logged-out visitors ([#87731](https://github.com/WordPress/gutenberg/pull/87731)).
-   Terms Query: When the saved taxonomy isn't available in the editor, show it as a disabled "(unavailable)" option instead of showing nothing ([#87724](https://github.com/WordPress/gutenberg/pull/87724)).
-   Tag Cloud, Terms List, Post Navigation Link, Query Loop: When the saved taxonomy or post type isn't available in the editor, show it as a disabled "(unavailable)" option instead of selecting the first option ([#87380](https://github.com/WordPress/gutenberg/pull/87380)).
-   Terms List: Don't crash in the editor when the saved taxonomy has no terms and isn't public ([#87380](https://github.com/WordPress/gutenberg/pull/87380)).
-   Query Loop: Don't crash when resetting the post type while post types load or when there are none to choose from, and keep only the filters that apply to the new post type ([#87380](https://github.com/WordPress/gutenberg/pull/87380)).
-   Query Loop: Remove taxonomy filters when switching to a post type without taxonomies, and show the Format filter whenever the post type supports formats ([#87380](https://github.com/WordPress/gutenberg/pull/87380)).
-   Navigation: Match Add before and Add after availability to the destination's configured default block ([#87730](https://github.com/WordPress/gutenberg/pull/87730)).
-   File: Keep the file name when converting an Image, Audio or Video block without a caption, and link the download button to it ([#87671](https://github.com/WordPress/gutenberg/pull/87671)).
-   Post Featured Image: Give the upload button a white border, so it stays visible on an overlay in the admin theme color ([#87608](https://github.com/WordPress/gutenberg/pull/87608)).
-   Social Icons: Revert a Logos Only style change with a single Undo, including the icon background it removed or restored ([#87528](https://github.com/WordPress/gutenberg/pull/87528)).
-   Read More: Strip HTML from the post title in the link's screen-reader text, so a title with a link no longer nests a link inside the Read More link ([#87560](https://github.com/WordPress/gutenberg/pull/87560)).
-   Social Icon: Show the current Last.fm, SoundCloud and TikTok icons on the front end, matching the editor ([#87509](https://github.com/WordPress/gutenberg/pull/87509)).
-   Icon: Mark the icon the block uses as the current one in the Icon library, so screen readers can tell which icon is selected ([#87461](https://github.com/WordPress/gutenberg/pull/87461)).
-   Comments Title: Handle a comment count returned as an integer by the `get_comments_number` filter, so the title stays hidden when there are no comments and uses the singular wording for one comment ([#66357](https://github.com/WordPress/gutenberg/pull/66357)).
-   Classic: Keep the Classic Editor modal open when Escape is pressed in the TinyMCE toolbar, so focus returns to the editor and unsaved changes aren't lost ([#87449](https://github.com/WordPress/gutenberg/pull/87449)).
-   Paragraph: Keep the drop cap while the paragraph has focus, so the caret lands where you click ([#87422](https://github.com/WordPress/gutenberg/pull/87422)).
-   Avatar: Output nothing when there's no avatar to show, such as when avatars are turned off or for pingbacks, instead of an empty link or wrapper ([#87128](https://github.com/WordPress/gutenberg/pull/87128)).
-   Accordion: Don't throw an error when an Accordion Heading is clicked before its item is initialized on page load ([#87325](https://github.com/WordPress/gutenberg/pull/87325)).
-   Avatar: Show the selected user in the User field even when they aren't among the loaded authors ([#87137](https://github.com/WordPress/gutenberg/pull/87137)).
-   Breadcrumbs: Render HTML in the posts page title, as for other post titles, instead of showing the tags as text ([#87125](https://github.com/WordPress/gutenberg/pull/87125)).
-   Breadcrumbs: Show the post or page an attachment is attached to in the trail on attachment pages ([#87087](https://github.com/WordPress/gutenberg/pull/87087)).
-   Playlist Track: Use the same media control as the Image block for the Track image in the block settings sidebar ([#86258](https://github.com/WordPress/gutenberg/pull/86258)).
-   Shortcode: Only offer a transform in the block switcher when the shortcode meets the target block's conditions, so Gallery is no longer offered for `[gallery]` without `ids` ([#87063](https://github.com/WordPress/gutenberg/pull/87063)).
-   Breadcrumbs, auto-registered PHP-only blocks: Don't pass `post_id` to the block-renderer endpoint when the current user can't edit the post referenced by the `postId` block context, which made the request fail with a 403 error; render without post context instead ([#80604](https://github.com/WordPress/gutenberg/pull/80604)).
-   Footnotes: Skip items in the `footnotes` post meta that aren't footnotes, such as `null` or a string, instead of showing a fatal error or PHP warnings on the front end and crashing the block in the editor ([#86715](https://github.com/WordPress/gutenberg/pull/86715)).
-   Table: Keep the selected cell state intact on column insertion to prevent an unhandled `TypeError` when subsequent row operations are performed ([#87068](https://github.com/WordPress/gutenberg/pull/87068)).
-   Table of Contents: Count a locked or renamed Page Break as one page on the front end, so heading links open the right page and "Only include current page" lists that page's headings ([#86231](https://github.com/WordPress/gutenberg/pull/86231)).
-   Gallery: In a multiselection, hide the settings that only apply to the first gallery, such as Link, Detach, Source, Order by, Resolution, Open images in new tab, and Aspect ratio ([#87374](https://github.com/WordPress/gutenberg/pull/87374)).
-   Search: Don't close the expandable search field when Escape is pressed to cancel an IME composition ([#87357](https://github.com/WordPress/gutenberg/pull/87357)).
-   Navigation: Don't close the overlay menu when Escape is pressed to cancel an IME composition ([#87363](https://github.com/WordPress/gutenberg/pull/87363)).
-   Table: Account for merged cells (`colspan` and `rowspan`) when inserting or deleting a row, or adding a header or footer, so the table keeps the right number of cells per row ([#77952](https://github.com/WordPress/gutenberg/pull/77952)).
-   Cover: Preserve em, rem, vw, and vh units when dragging the height resize handle ([#85537](https://github.com/WordPress/gutenberg/pull/85537)).
-   Post Excerpt: Add the post title to the "Read more" link for screen readers, as the Read More block does ([#80454](https://github.com/WordPress/gutenberg/pull/80454)).
-   Table: Account for merged cells (`colspan` and `rowspan`) when inserting, deleting or aligning a column, so the action applies to the right cells and the table stays aligned ([#86811](https://github.com/WordPress/gutenberg/pull/86811)).
-   Audio: Let the player shrink to fit a content area narrower than 300px, so the page does not scroll horizontally on small screens or at high zoom. Players that size to their content (left or right aligned, or in a Row or Stack) keep their 300px width when there is room ([#86264](https://github.com/WordPress/gutenberg/pull/86264)).
-   Post Excerpt: Generate the excerpt in the editor with the REST API's `excerpt_length` parameter, the same way the block is rendered on the front end, instead of filtering `excerpt_length` for every admin request ([#69090](https://github.com/WordPress/gutenberg/pull/69090)).
-   Image: Keep the lightbox image on whole pixels, so the enlarged image is no longer blurry ([#85271](https://github.com/WordPress/gutenberg/pull/85271)).
-   Gallery: When none of the images has the saved Resolution, show it as a disabled "(unavailable)" option instead of the first available size ([#87751](https://github.com/WordPress/gutenberg/pull/87751)).

### Internal

-   Replace the `"fse"` value of the `__experimental` field of `block.json` with `"pluginOnly"`, for blocks that are always available in the Gutenberg plugin but not shipped with WordPress core. Blocks with `true` are now only registered when the "Experimental blocks" setting is enabled ([#87737](https://github.com/WordPress/gutenberg/pull/87737)).
-   Update `colord` dependency to 2.14.0 ([#87252](https://github.com/WordPress/gutenberg/pull/87252)).
-   Update `uuid` dependency to 14.0.3 ([#87242](https://github.com/WordPress/gutenberg/pull/87242)).

## 12.2.0 (2026-11-18)

### Enhancements

-   Search: Use the UI SelectControl for the Button position and HTML element settings ([#86617](https://github.com/WordPress/gutenberg/pull/86617)).
-   Gallery: Use the UI SelectControl for the Order by settings ([#86620](https://github.com/WordPress/gutenberg/pull/86620)).
-   Gallery: Use the UI SelectControl for the Resolution and Aspect ratio settings ([#86618](https://github.com/WordPress/gutenberg/pull/86618)).
-   Post Navigation Link: Use the UI SelectControl for the Filter by taxonomy setting ([#86557](https://github.com/WordPress/gutenberg/pull/86557)).
-   Navigation: Use the UI SelectControl for the Overlay template setting ([#86619](https://github.com/WordPress/gutenberg/pull/86619)).
-   Terms Query: Use the UI SelectControl for the Taxonomy and Order by settings ([#86558](https://github.com/WordPress/gutenberg/pull/86558)).
-   Query Loop: Use the UI SelectControl for the Post type, Order by, and Sticky posts settings ([#86560](https://github.com/WordPress/gutenberg/pull/86560)).
-   Categories List: Use the UI SelectControl for the Taxonomy setting ([#86197](https://github.com/WordPress/gutenberg/pull/86197)).
-   Template Part: Use the UI SelectControl for the Area and Import widget area settings ([#86565](https://github.com/WordPress/gutenberg/pull/86565)).
-   Cover: Move the minimum height to the `dimensions` block support ([#83447](https://github.com/WordPress/gutenberg/pull/83447)).
-   Cover: Remove the `data-object-fit` and `data-object-position` attributes from the saved markup; they were only read by the `object-fit-polyfill` removed in [#34536](https://github.com/WordPress/gutenberg/pull/34536) ([#86895](https://github.com/WordPress/gutenberg/pull/86895)).

### Bug Fixes

-   Embed: Keep the Amazon Kindle title and icon after a URL is embedded, and stop the provider slug changing on each save ([#87016](https://github.com/WordPress/gutenberg/pull/87016)).
-   Embed: Match `legacy.reverbnation.com` in the ReverbNation variation, so URLs copied after ReverbNation's redirect resolve as ReverbNation embeds instead of generic ones ([#82757](https://github.com/WordPress/gutenberg/pull/82757)).
-   Tag Cloud: Keep the taxonomy and the post counts setting when transforming to or from the Terms List block ([#86962](https://github.com/WordPress/gutenberg/pull/86962)).
-   Image: Fix the lightbox showing a blank overlay when it's reopened right after closing ([#86656](https://github.com/WordPress/gutenberg/pull/86656)).
-   Comment Template: Fix ordered list numbering inside comment content ([#86404](https://github.com/WordPress/gutenberg/pull/86404)).
-   Accordion: Open the panel when a link points to its Accordion Heading's HTML anchor, as a link to content inside the panel already does ([#86564](https://github.com/WordPress/gutenberg/pull/86564)).
-   Query Loop: Show the taxonomy filter loading message in the same layout as the suggestions, with a smaller spinner ([#86501](https://github.com/WordPress/gutenberg/pull/86501)).
-   Template Part: Show each template part's own description in the inserter, instead of discarding it ([#86102](https://github.com/WordPress/gutenberg/pull/86102)).
-   Social Link: Stop automatically adding `noopener` to links ([#86494](https://github.com/WordPress/gutenberg/pull/86494)).
-   Template Part: Allow a template part to be inserted inside a Post Template, keeping the restriction for Post Content ([#86377](https://github.com/WordPress/gutenberg/pull/86377)).
-   Gallery: Stop automatically adding `noopener` to links ([#86489](https://github.com/WordPress/gutenberg/pull/86489)).
-   Image, Audio, Video: Keep the block's media and its details when a Replace upload fails, instead of returning to the placeholder ([#86290](https://github.com/WordPress/gutenberg/pull/86290)).
-   Tabs: Keep the arrow keys moving between tabs when the Tabs block has an HTML anchor, and stop the Arrow, Home and End keys from moving focus out of fields inside a tab panel ([#86373](https://github.com/WordPress/gutenberg/pull/86373)).
-   Post Author: Lowercase the "(no author)" option of the author selector, matching the "(no title)" convention ([#86391](https://github.com/WordPress/gutenberg/pull/86391)).
-   Tabs: Open the tab panels when an HTML anchor on the Tabs block or a Tab Panel contains a character such as `&` or `'`, instead of leaving them hidden ([#86415](https://github.com/WordPress/gutenberg/pull/86415)).
-   Tabs: Keep the default tab on the same tab when tabs are added, removed or reordered, and show the first tab when the saved default tab no longer exists, instead of hiding every panel ([#86362](https://github.com/WordPress/gutenberg/pull/86362)).
-   Tabs: Swap the Left and Right arrow keys on RTL sites, so each key moves focus to the tab it points to ([#86429](https://github.com/WordPress/gutenberg/pull/86429)).
-   Post Date: Show today's date instead of "Invalid date" in the editor when the block is bound to the post's publish or modified date and there is no post to read it from, such as when editing a template ([#86465](https://github.com/WordPress/gutenberg/pull/86465)).
-   Paragraph: Float the drop cap to the start of the paragraph's own text direction, so it drops again on RTL sites and drops on the correct side when a paragraph's direction differs from the site's ([#86464](https://github.com/WordPress/gutenberg/pull/86464)).
-   Latest Posts: Stop automatically adding `noopener` to links ([#86491](https://github.com/WordPress/gutenberg/pull/86491)).
-   Table of Contents, Heading: Leave the LaTeX source of inline math out of Table of Contents entries and auto-generated heading anchors, so a heading such as "Solving x²" no longer lists as "Solving x2x^2" ([#86043](https://github.com/WordPress/gutenberg/pull/86043)).
-   Button: Fix 100% width buttons saved before the width block support shrinking to fit their text in vertical Buttons blocks ([#86536](https://github.com/WordPress/gutenberg/pull/86536)).
-   Accordion: Rename the Icon Position options from Left and Right to Start and End, so the labels are correct on RTL sites, where the heading mirrors ([#86586](https://github.com/WordPress/gutenberg/pull/86586)).
-   RSS: Show the correct date and time for feed items published in the other daylight saving period, instead of an hour off, which could also show the wrong day ([#86639](https://github.com/WordPress/gutenberg/pull/86639)).
-   RSS: Save the feed URL only when Apply is clicked, instead of on every keystroke, so a partly typed URL is no longer rendered or saved with the post ([#86659](https://github.com/WordPress/gutenberg/pull/86659)).
-   Button: Stop automatically adding `noopener` to links that open in a new tab ([#86550](https://github.com/WordPress/gutenberg/pull/86550)).
-   Table of Contents, Heading: Leave footnote numbers out of Table of Contents entries and auto-generated heading anchors ([#86667](https://github.com/WordPress/gutenberg/pull/86667)).
-   Social Icons: Keep the focus outline at full opacity when an unlinked icon has keyboard focus ([#86784](https://github.com/WordPress/gutenberg/pull/86784)).
-   Categories: Set the `identifier` of the label `RichText`, so selected label text can be mapped to the `label` attribute ([#84522](https://github.com/WordPress/gutenberg/pull/84522)).
-   Footnotes: Hide the Footnote button when the post has no Footnotes block and one can't be inserted, such as in a post type with a locked template, instead of adding a footnote number with nowhere to write the note ([#86728](https://github.com/WordPress/gutenberg/pull/86728)).
-   Separator: Show the Default and Wide styles inside Row and Stack blocks, where they collapsed to a width of zero, by filling the free space of the Row or the width of the Stack ([#80308](https://github.com/WordPress/gutenberg/pull/80308)).
-   Comment Date: Escape the formatted date output.
-   Embed: Remove support for Imgur oEmbeds.
-   File: Preserve the filename text in media transforms.

## 12.1.0 (2026-11-04)

### Enhancements

-   Tag Cloud: Use the UI SelectControl for the Taxonomy setting ([#86198](https://github.com/WordPress/gutenberg/pull/86198)).
-   Social Icons: Use the UI SelectControl for the Icon size setting ([#86196](https://github.com/WordPress/gutenberg/pull/86196)).
-   File: Use the UI SelectControl for the Link to setting ([#86199](https://github.com/WordPress/gutenberg/pull/86199)).
-   Audio: Use the UI SelectControl for the Preload setting ([#86194](https://github.com/WordPress/gutenberg/pull/86194)).
-   List: Use the UI SelectControl for the List style setting ([#86141](https://github.com/WordPress/gutenberg/pull/86141)).
-   Latest Comments: Use the UI SelectControl for the Display content setting ([#86138](https://github.com/WordPress/gutenberg/pull/86138)).
-   Post Author: Use the UI SelectControl for the Avatar size setting ([#86160](https://github.com/WordPress/gutenberg/pull/86160)).
-   Archives: Use the UI SelectControl for the Group by setting ([#86137](https://github.com/WordPress/gutenberg/pull/86137)).
-   Separator, Table of Contents: Migrate SelectControl consumers to @wordpress/ui ([#86047](https://github.com/WordPress/gutenberg/pull/86047)).
-   Playlist: Use the UI SelectControl for the Order and Shape settings ([#86161](https://github.com/WordPress/gutenberg/pull/86161)).
-   Button: Add content controls (Text, Link to, Open in new tab, View) in the sidebar when the block is inside a Navigation block, and in the List View popover in a content-only section, so a Button in a menu edits like a Navigation Link ([#84854](https://github.com/WordPress/gutenberg/pull/84854)).
-   Social Icon: Add Link to and View controls to inspector Content tab ([#84860](https://github.com/WordPress/gutenberg/pull/84860)).

### Bug Fixes

-   Table of Contents: Show the Unordered and Ordered buttons in a template, so the list style can be changed there ([#86251](https://github.com/WordPress/gutenberg/pull/86251)).
-   Social Icon: Keep focus on a field in the block inspector when clicking it closes the link popover, instead of moving focus back to the icon ([#86215](https://github.com/WordPress/gutenberg/pull/86215)).
-   Table of Contents: List the previewed headings when previewing unsaved changes to a published post, instead of the saved ones ([#86155](https://github.com/WordPress/gutenberg/pull/86155)).
-   Paragraph: Allow removal of saved drop caps when the active theme disables the feature ([#84839](https://github.com/WordPress/gutenberg/pull/84839)).
-   Playlist, Playlist Track: Allow tracks without an attachment ID to render on the front end if they have a source URL ([#83880](https://github.com/WordPress/gutenberg/pull/83880)).
-   Playlist Track: Keep the track's title, artist, album, image and length when a Replace upload fails ([#86018](https://github.com/WordPress/gutenberg/pull/86018)).
-   Math: Let keyboard users move focus out of the LaTeX field when the formula has an error, instead of sending focus back to the field ([#86027](https://github.com/WordPress/gutenberg/pull/86027)).
-   Navigation Link, Navigation Submenu: Keep the bold, italic, and other formatting of the text when editing it in the sidebar's Text field ([#85223](https://github.com/WordPress/gutenberg/pull/85223)).
-   Playlist: Keep `&` intact in track audio and image URLs on the front end, so URLs with several query parameters, such as signed CDN or S3 links, load instead of being cut off at the first `&` ([#85931](https://github.com/WordPress/gutenberg/pull/85931)).
-   Paragraph: Don't show an empty group in the block toolbar when the theme offers neither text alignment nor wide alignment ([#85796](https://github.com/WordPress/gutenberg/pull/85796)).
-   Image: Position the lightbox trigger button against the `.wp-lightbox-container` figure instead of the image's parent element, so the button stays over the image when a plugin wraps the `img` in a `picture` element ([#82312](https://github.com/WordPress/gutenberg/pull/82312)).
-   Page List: Keep page items visible in the Navigation sidebar during content-only editing ([#85357](https://github.com/WordPress/gutenberg/pull/85357)).
-   Template Part: Show the "Default based on area" HTML element as selected instead of the `Select` placeholder ([#85172](https://github.com/WordPress/gutenberg/pull/85172)).
-   Comments Next Page: Remove the link attributes filter after rendering, so it no longer stays attached to `next_comments_link_attributes` for the rest of the page load ([#85244](https://github.com/WordPress/gutenberg/pull/85244)).
-   Navigation: Apply a block's Additional CSS only to its outer wrapper, so borders and padding do not appear twice on its inner list ([#84881](https://github.com/WordPress/gutenberg/pull/84881)).
-   Navigation: Apply Additional CSS set in Global Styles only to the block's outer wrapper, so borders and padding do not appear twice on its inner list ([#85366](https://github.com/WordPress/gutenberg/pull/85366)).
-   Heading: Generate anchors with `cleanForSlug`, so headings in scripts like Devanagari, Tamil and Bengali keep their vowel signs, and anchors follow the same rules as post slugs ([#85096](https://github.com/WordPress/gutenberg/pull/85096)).
-   Media & Text: Restore the content area's default padding in classic themes whose CSS reset sets `padding: 0` on `div`, which overrode it on the front end since the padding's specificity was lowered. Theme overrides keep working ([#85200](https://github.com/WordPress/gutenberg/pull/85200)).
-   Image: Only use own properties when looking up view script state by an ID from the context. ([#85930](https://github.com/WordPress/gutenberg/pull/85930))
-   Post Navigation Link, Comments Pagination: Escape the link labels before rendering. ([#85930](https://github.com/WordPress/gutenberg/pull/85930))
-   Image, Playlist: Use the HTML API to insert the lightbox button and the waveform player. ([#85930](https://github.com/WordPress/gutenberg/pull/85930))
-   Categories: Don't run the dropdown label through `sprintf()`. ([#85930](https://github.com/WordPress/gutenberg/pull/85930))
-   Social Icons: Restore the larger icon size for the Logos Only style ([#85506](https://github.com/WordPress/gutenberg/pull/85506)).
-   Post Title: Render the title of the post supplied through block context when it differs from the global post ([#85495](https://github.com/WordPress/gutenberg/pull/85495)).

## 12.0.0 (2026-10-20)

### Breaking Changes

-   Raise the minimum required Node.js version to `>=22.13.0`, for stable `require(esm)` support ([#84313](https://github.com/WordPress/gutenberg/pull/84313)).

### Enhancements

-   Term Count: Reuse filtered terms from Term Template so changes made through the `get_terms` filter appear on the front end without a separate query for each count ([#84119](https://github.com/WordPress/gutenberg/pull/84119)).
-   Query: List the existing terms in the taxonomy filters, so categories and tags can be browsed and selected instead of recalled and typed. The controls now use `SearchableChipSelectControl` from `@wordpress/ui` ([#82583](https://github.com/WordPress/gutenberg/pull/82583)).
-   Icon: Speed up loading icons in the icon library ([#84327](https://github.com/WordPress/gutenberg/pull/84327)).
-   Video: Don't autoplay on the front end when the visitor prefers reduced motion ([#84308](https://github.com/WordPress/gutenberg/pull/84308)).
-   Cover: Stop an uploaded background video on the front end when the visitor prefers reduced motion ([#83853](https://github.com/WordPress/gutenberg/pull/83853)).
-   Image: Animate touch-swipe navigation in the gallery lightbox so the image follows the finger and slides off on commit, with a quick fade-in for the next image ([#79114](https://github.com/WordPress/gutenberg/pull/79114)).
-   Post Navigation Link: Add background image, size, and gradient support, withheld from the empty wrapper the same way as border, shadow and spacing ([#83940](https://github.com/WordPress/gutenberg/pull/83940)).
-   Post Title: Add Fit text support, so the title can resize to fill its container ([#83036](https://github.com/WordPress/gutenberg/pull/83036)).

### Bug Fixes

-   Media & Text: Replace deprecated `word-break: break-word` and prevent long content from widening the text column. Nested blocks that only override `word-break` can now wrap long unbroken text mid-word ([#82580](https://github.com/WordPress/gutenberg/pull/82580)).
-   Accordion Heading: Anchor notes to the selected title text instead of the whole block ([#84497](https://github.com/WordPress/gutenberg/pull/84497)).
-   Navigation: Keep the flex layout on a Navigation block inserted into a navigation overlay, so block spacing applies to it ([#82232](https://github.com/WordPress/gutenberg/pull/82232)).
-   Cover: Decode the oEmbed iframe source before parsing it, so an embedded background video keeps the parameters the provider sent ([#83770](https://github.com/WordPress/gutenberg/pull/83770)).
-   Search: Show the button's full focus outline when the search field is collapsed ([#84685](https://github.com/WordPress/gutenberg/pull/84685)).
-   Login/out: Mark the block as content with the `contentRole` support, so it stays listed, movable, and insertable in content-only editing, including a locked navigation menu ([#84849](https://github.com/WordPress/gutenberg/pull/84849)).
-   Navigation Link: Apply the "Open in new tab" setting from the link popover. Clicking Apply dropped the change, so the setting could only be changed from the block settings sidebar. The Submenu block had the same problem ([#83506](https://github.com/WordPress/gutenberg/pull/83506)).

## 11.2.0 (2026-10-07)

### Enhancements

-   Icon: Group the "All" tab of the icon library by collection, under a heading that stays at the top while scrolling, when more than one collection is registered.
-   Navigation Link: Search every entity type from the link UI instead of only the link's own type; so a category, tag or post can be added without needing to add that specific type's navigation link block ([#83408](https://github.com/WordPress/gutenberg/pull/83408)).
-   Navigation Link: List the blocks a Navigation allows in the link UI search results, so typing "Home" finds the Home Link block ([#83652](https://github.com/WordPress/gutenberg/pull/83652)).
-   Cover: Don't autoplay an embedded background video on the front end when the visitor prefers reduced motion. A new view module swaps the iframe source for one without the autoplay parameters ([#83452](https://github.com/WordPress/gutenberg/pull/83452)).
-   Columns: Remove the column count slider from the block settings ([#83262](https://github.com/WordPress/gutenberg/pull/83262)).
-   Avatar: Explain in the block settings that avatars use the Gravatar service, and link users who can manage settings to the Discussion settings where the default avatar is chosen ([#83567](https://github.com/WordPress/gutenberg/pull/83567)).
-   Media & Text: Lower the specificity of the content area's default padding so themes can override it, including through the block's custom CSS in `theme.json` ([#83563](https://github.com/WordPress/gutenberg/pull/83563)).
-   Gallery: Add an "Order by" sorting control to the static gallery mode, and consolidate sorting control for static and dynamic modes in the Settings panel ([#83438](https://github.com/WordPress/gutenberg/pull/83438)).
-   Icon: Match an icon's keywords as well as its name and label when searching the icon library ([#82367](https://github.com/WordPress/gutenberg/pull/82367)).
-   Button: Only open the link popover from the toolbar button or keyboard shortcut instead of whenever a linked button is selected. The toolbar button now shows a pressed state when a link is set ([#30166](https://github.com/WordPress/gutenberg/pull/30166)).
-   Use the `inertValue` helper to set `inert` attributes, for better React 18/19 compatibility ([#83871](https://github.com/WordPress/gutenberg/pull/83871)).
-   Image, Cover: Restore the previous attachment with snackbar Undo, including attachment-derived Image attributes while preserving Cover settings ([#81805](https://github.com/WordPress/gutenberg/pull/81805)).

### Bug Fixes

-   Accordion: Persist the parent heading level on headings inserted with Add before/after, render the same `level` attribute in the editor and on save, and declare the default heading level in `block.json` ([#83772](https://github.com/WordPress/gutenberg/issues/83772)).
-   Custom HTML: Keep a block whose markup renders nothing in the editor, such as a script or an empty container a third-party script fills in, selectable. The block takes no space, as on the front end, and a marker floats next to it that selects the block when clicked ([#84150](https://github.com/WordPress/gutenberg/pull/84150)).
-   Tag Cloud: Space the tags of the Outline style evenly. The base link margin outranked the style's own reset, so each tag carried that margin on top of the container's gap and the horizontal spacing did not match the spacing between rows ([#70224](https://github.com/WordPress/gutenberg/pull/70224)).
-   Image: Stop a click on the enlarged image from closing the lightbox, so tapping the image to inspect it, or mis-tapping while reaching for Previous or Next, no longer dismisses it. The Close button, Escape and the area around the image still close the lightbox ([#78898](https://github.com/WordPress/gutenberg/pull/78898)).
-   Math: Align the cells of `aligned` and `cases`, and draw `\overline` and `\underline`, in Chromium, in the Math block and in inline math. The rules key on the MathML attributes and only apply where the engine does not render them natively ([#83164](https://github.com/WordPress/gutenberg/pull/83164)).
-   Image: Fix the lightbox being impossible to close when its overlay is not a direct child of `<body>` ([#83480](https://github.com/WordPress/gutenberg/pull/83480)).
-   Image: Stop the lightbox from removing `inert` that a theme set on elements outside the overlay ([#83480](https://github.com/WordPress/gutenberg/pull/83480)).
-   Image: Show the original image proportions in the lightbox and animate the thumbnail crop during zooming ([#79058](https://github.com/WordPress/gutenberg/pull/79058)).
-   Template Part: Fall back to the theme's template part file and report the error with `wp_trigger_error()` when the customized template part can't be loaded, instead of rendering nothing and logging an `Undefined property: WP_Error::$content` warning ([#83809](https://github.com/WordPress/gutenberg/pull/83809)).
-   Post Featured Image: Do not wrap the media placeholder in a post link when `isLink` comes from the template, so adding a featured image no longer crashes the editor ([#81584](https://github.com/WordPress/gutenberg/pull/81584)).
-   Image: Percent-encode the inline SVG in the circle-mask style's `mask-image`, and drop the malformed `;utf8` media type parameter, so audit tools no longer report the data URI as an invalid `url()` value ([#82333](https://github.com/WordPress/gutenberg/pull/82333)).

### Internal

-   Playlist: Update `@arraypress/waveform-player` to `^1.27.0` and import its `no-autoinit` entry, replacing the dependency patch ([#83132](https://github.com/WordPress/gutenberg/pull/83132)).

## 11.1.0 (2026-09-23)

### Enhancements

-   Site Tagline: Add Fit text support ([#83034](https://github.com/WordPress/gutenberg/pull/83034)).
-   Post Navigation Link: Add border and spacing support. The block renders an empty wrapper when there is no adjacent post, so both supports skip serialization and the styles are applied only when a link renders ([#83122](https://github.com/WordPress/gutenberg/pull/83122)).
-   Post Navigation Link: Add shadow support, withheld from the empty wrapper the same way ([#83058](https://github.com/WordPress/gutenberg/pull/83058)).
-   Icon: Don't render icons from non-public icon collections on the front end, since they aren't available in the editor anyway ([#82774](https://github.com/WordPress/gutenberg/pull/82774)).

### Bug Fixes

-   Image: The resize box no longer takes the pointer from the image while the block is selected, so the image has its context menu and is the source of a drag by it; the resize handles are unaffected ([#72983](https://github.com/WordPress/gutenberg/pull/72983)).
-   Navigation: Stop the flyout `min-width` from applying to always-open submenus. Hovering, focusing or selecting an item in a vertical menu with submenus set to always show forced its inline submenu to at least 200px and made the menu re-wrap ([#83142](https://github.com/WordPress/gutenberg/pull/83142)).
-   Math: Read the LaTeX source from the `<annotation>` inside the saved `<math>` instead of the block comment, so `&` and `<` survive `wp_kses` for users without `unfiltered_html`. Input that cannot be rendered is saved as an annotation-only `<semantics>`, which browsers display as the source text ([#82987](https://github.com/WordPress/gutenberg/pull/82987)).
-   Image: Inject the lightbox trigger with a literal string replacement instead of `preg_replace`, so `$` and `\` sequences in author-controlled image attributes (such as a price in the alt text) are no longer interpreted as regex backreferences and silently removed ([#79369](https://github.com/WordPress/gutenberg/pull/79369)).
-   Cover: Grow the block with its content in Safari when an aspect ratio is set, instead of clipping the overflow. WebKit locks the box to the ratio where other engines let content expand it ([#70152](https://github.com/WordPress/gutenberg/pull/70152)).
-   Query Pagination: Remove the editor-only `margin: 0` override on the block wrapper so the parent layout's block gap applies in the canvas as it does on the front end ([#82399](https://github.com/WordPress/gutenberg/pull/82399)).
-   Navigation: Reset the submenu detection for each rendered block. Once a Navigation with a submenu rendered, every Navigation rendered afterwards in the same request was treated as having one and loaded the navigation view module it does not need ([#82366](https://github.com/WordPress/gutenberg/pull/82366)).
-   Gallery: Skip the generated gap styles, and the unique classname that scopes them, for themes opting out of layout styles via `add_theme_support( 'disable-layout-styles' )` ([#81633](https://github.com/WordPress/gutenberg/pull/81633)).
-   Term Name: Apply the term name display filters when rendering, so adjustments plugins make to term names take effect and the name is escaped in the heading and link markup ([#82365](https://github.com/WordPress/gutenberg/pull/82365)).

### Internal

-   Button: Replace deprecated `word-break: break-word` with `word-break: normal` and `overflow-wrap: anywhere` to clear the Stylelint suppression ([#82854](https://github.com/WordPress/gutenberg/pull/82854)).

## 11.0.0 (2026-09-10)

### Breaking Changes

-   Remove the experimental Form, Input Field, Form Submit Button, and Form Submission Notification blocks, along with the "Form and input blocks" experiment that gated them.

### Enhancements

-   Navigation Link: emit `@wordpress/ui` `Badge` intents for the link preview badges, replacing the private `@wordpress/components` `Badge` vocabulary. Draft, Scheduled and Pending previously shared one `warning` intent; Draft and Pending now read as `low` and Scheduled as `informational` ([#82684](https://github.com/WordPress/gutenberg/pull/82684)).
-   Math: Declare `interactivity.clientNavigation` support. The block's front end output is static markup, and without the declaration a Math block inside a Query block forced full page reloads on pagination ([#82248](https://github.com/WordPress/gutenberg/pull/82248)).
-   Paragraph, List, Heading, Preformatted, Columns, Group, Template Part: Read the default padding these blocks add when they have a background color from the `--wp--style--block-background-padding` custom property, so themes can change or remove it ([#82024](https://github.com/WordPress/gutenberg/pull/82024)).
-   Query: Show a snackbar notice instead of a blocking modal when "Reload full page" is turned on automatically because a block inside the Query block doesn't support client-side navigation ([#82246](https://github.com/WordPress/gutenberg/pull/82246)).
-   Gallery: Support viewport-specific aspect ratios, in every Gallery layout and in dynamic galleries. ([#82233](https://github.com/WordPress/gutenberg/pull/82233))

### Bug Fixes

-   Navigation: Give the block appender an explicit width so it renders square, matching the appender in other container blocks ([#82718](https://github.com/WordPress/gutenberg/pull/82718)).
-   Footnotes: Prefix newly created footnote IDs with `fn-` so they always start with a letter. A bare UUID often starts with a digit, and an ID that does is not a valid CSS identifier, so `querySelector( '#' + id )` threw and `#id` style rules never matched. Existing footnotes keep their IDs ([#82398](https://github.com/WordPress/gutenberg/pull/82398)).
-   Navigation: Restore `flex-grow` on the menu container in the editor, where the visually hidden menu description breaks the `:only-child` selector the front end relies on, so the "Space between" and other justification settings apply in the canvas as they do on the front end ([#78447](https://github.com/WordPress/gutenberg/pull/78447)).
-   Image: Fix cropped galleries rendering images at their natural height in the editor canvas. The baseline inline `height: auto` is no longer emitted for images inside a cropped gallery, so the gallery's own cropping CSS applies ([#82318](https://github.com/WordPress/gutenberg/pull/82318)).
-   Tabs: Activate the tab that a URL hash points into, so an anchor set on a block inside a tab panel can be reached. Anchor links followed after the page has loaded are handled too, matching the Accordion block ([#81744](https://github.com/WordPress/gutenberg/pull/81744)).
-   Accordion Panel: Reset padding-block when panel is hidden ([#81782](https://github.com/WordPress/gutenberg/pull/81782)).
-   Query: Stop writing `excludeCurrent: null` into the `query` attribute of blocks that never had the key. The mount effect that clears a stale exclusion treated the absent key as stale, changing the serialized markup of every pre-existing Query block as soon as the editor opened it ([#82147](https://github.com/WordPress/gutenberg/pull/82147)).
-   Icon: Preserve intrinsic SVG styles when applying block styles or rotation, and keep stroke widths scaling with the block's size for compatibility ([#78808](https://github.com/WordPress/gutenberg/pull/78808)).
-   Image: Keep the selected image size, and re-point a media file or attachment page link, when an edit in the media editor saves to a new attachment. Cropping, rotating or flipping left the block rendering the full-size file while the size control still reported the size the user had chosen, and left the link pointing at the pre-edit image ([#82316](https://github.com/WordPress/gutenberg/pull/82316)).
-   Query, Post Template: Treat a `query` attribute that omits `postType` as querying posts, matching `build_query_vars_from_query_block()` ([#82465](https://github.com/WordPress/gutenberg/pull/82465)).

### Internal

-   Search: Keep the editor's button icon fill-based and separate from `@wordpress/icons` so it matches the PHP renderer and existing theme `fill` styles. ([#82338](https://github.com/WordPress/gutenberg/pull/82338))
-   Remove unused dependencies `@wordpress/keyboard-shortcuts`, `@wordpress/reusable-blocks` and `@wordpress/viewport` ([#82103](https://github.com/WordPress/gutenberg/pull/82103)).
-   Use the `.jsx` extension for JavaScript source files that contain JSX ([#80990](https://github.com/WordPress/gutenberg/pull/80990)).
-   Remove tsconfig project references to packages that are not dependencies ([#82106](https://github.com/WordPress/gutenberg/pull/82106)).

## 10.5.0 (2026-08-26)

### Enhancements

-   Gallery: Support viewport-specific column counts and image cropping in the Flex layout.
-   `List`: Add wide and full alignment support ([#68002](https://github.com/WordPress/gutenberg/pull/68002)).
-   Site Title: Add Fit text support, so the title can resize to fill its container as it already can in the Heading and Paragraph blocks ([#82074](https://github.com/WordPress/gutenberg/pull/82074)).

### Internal

-   Heading: Declare the heading level and paragraph keyboard shortcuts on the block's variations and transforms, rather than in a `BlockKeyboardShortcuts` component that every editor had to render. The `BlockKeyboardShortcuts` private export has been removed ([#81588](https://github.com/WordPress/gutenberg/pull/81588)).
-   Math: Use `ValidatedTextareaControl` from `@wordpress/ui` in the LaTeX popover instead of unlocking `ValidatedTextareaControl` from the `@wordpress/components` private APIs ([#81984](https://github.com/WordPress/gutenberg/pull/81984)).

### Enhancements

-   Columns: Add transforms between Columns and the Row variation that preserve column widths through flex child sizing controls.
-   Gallery: Add an opt-in Grid layout while preserving the existing Flex layout for current galleries.([#81909](https://github.com/WordPress/gutenberg/pull/81909)).

### Bug Fixes

-   Audio: Explain in the Autoplay help text that browsers block audio until a visitor interacts with the page ([#69978](https://github.com/WordPress/gutenberg/pull/69978)).
-   Cover: Use the new toggle-button presentation for the placeholder overlay color palette ([#82023](https://github.com/WordPress/gutenberg/pull/82023)).
-   Columns: Preserve individual Column attributes supported by Group, including styles and layouts, when transforming to Row or Grid.
-   Gallery: Don't offer the Image and Grid transforms while the block is in dynamic mode, where it has no inner blocks to convert ([#82009](https://github.com/WordPress/gutenberg/pull/82009)).
-   Icon: Apply only padding to the inner SVG in the editor, so margin is no longer applied twice compared to the front end ([#81292](https://github.com/WordPress/gutenberg/pull/81292)).
-   Playlist: Prevent track selector fallback values from triggering `useSelect` stability warnings.
-   Playlist: Attach the inner block drop zone to the track list, so Playlist Track blocks show insertion markers while being reordered.
-   Playlist Track: Hide the Title and Replace audio controls when multiple tracks are selected.
-   Playlist Track: Mark track media fields as content so toolbar inserters add an empty track instead of duplicating the selected track.
-   Tabs: Number the generated tab IDs from 1 and keep them sequential, so IDs generated by other blocks on the page no longer shift the numbering ([#81781](https://github.com/WordPress/gutenberg/pull/81781)).
-   Playlist: Stop sharing the parent "Add track" toolbar control with selected Playlist Track child blocks ([#81432](https://github.com/WordPress/gutenberg/pull/81432)).
-   Tabs: Hide inactive tab panels with `until-found` so the browser's find-in-page can reach their content, and activate the matching tab when the browser reveals a panel. Panels are also taken out of the tab sequence while hidden, since a panel hidden with `until-found` keeps a layout box ([#81712](https://github.com/WordPress/gutenberg/issues/81712)).
-   Term Description: Apply the term description display filters when rendering with term context inside a Terms Query loop, so multi-paragraph descriptions keep their paragraphs and match the taxonomy archive rendering ([#81290](https://github.com/WordPress/gutenberg/pull/81290)).
-   Accordion: Resolve the URL fragment with the `:target` pseudo-class instead of decoding `window.location.hash`, so a hash containing malformed percent-encoding no longer throws a `URIError` when a panel is opened ([#81780](https://github.com/WordPress/gutenberg/pull/81780)).
-   Post Template: Pass an explicit default layout to the inner blocks of the Post Template and Term Template blocks, so the movers, inserters, and child controls of the template's blocks no longer follow the grid used to arrange the post/term items ([#81120](https://github.com/WordPress/gutenberg/pull/81120)).
-   Accordion Heading: Declare the spacing selector in the block's `selectors` map, so padding set in `theme.json` or Global Styles applies to the toggle button the block writes its own padding to, rather than to the heading wrapper where it could not lower the default ([#81976](https://github.com/WordPress/gutenberg/pull/81976)).

## 10.4.0 (2026-08-12)

### Internal

-   Embed: Use the new `@wordpress/kebab-case` package instead of unlocking the `kebabCase` utility from the `@wordpress/components` private APIs ([#81294](https://github.com/WordPress/gutenberg/pull/81294)).

### Enhancements

-   Group: Support separate horizontal and vertical block spacing values ([#81476](https://github.com/WordPress/gutenberg/pull/81476)).
-   Playlist Track: Use a dedicated icon for the block toolbar. ([#80959](https://github.com/WordPress/gutenberg/pull/80959))
-   Playlist: Expose the parent "Add track" toolbar control to selected Playlist Track child blocks via block toolbar sharing ([#80368](https://github.com/WordPress/gutenberg/pull/80368)).
-   Playlist: Allow selecting audio tracks individually in the Media Library without holding Shift or Command, transform multiple Audio blocks into a Playlist, and transform a one-track Playlist into Audio. ([#80926](https://github.com/WordPress/gutenberg/pull/80926))
-   Page List: Rename the "Edit" action to "Detach", and confirm it in a dialog explaining that the list will keep its current pages but stop adding new ones automatically, matching the Gallery block ([#80847](https://github.com/WordPress/gutenberg/pull/80847)).
-   Tabs: Start new tabs with an empty label showing a "Tab title" placeholder instead of a generic "Tab" ([#81009](https://github.com/WordPress/gutenberg/pull/81009)).
-   Tab Panel: Show the tab's title in the Document Overview instead of the generic block title, so tabs can be told apart ([#81427](https://github.com/WordPress/gutenberg/pull/81427)).

### Bug Fixes

-   Footnotes: Treat unreadable `footnotes` post meta as no footnotes instead of throwing, so the block shows its placeholder rather than the block crash warning ([#81201](https://github.com/WordPress/gutenberg/pull/81201)).
-   Playlist Track: Show the upload loading indicator inline with the track row.
-   Playlist: Improve handling of declarative waveform player configuration ([#81342](https://github.com/WordPress/gutenberg/pull/81342)).
-   Playlist: Update `@arraypress/waveform-player` to `^1.26.0`, disable automatic initialization, and prevent custom SVG icons from being configured through HTML data attributes.
-   Cover: Pass `'full'` instead of `null` as the featured image size for parallax and repeated backgrounds, so a null array offset is no longer reached on PHP 8.5 ([#81444](https://github.com/WordPress/gutenberg/pull/81444)).

### Internal

-   Details: Import `withIgnoreIMEEvents` from `@wordpress/keycodes` instead of unlocking it from `@wordpress/components` ([#81343](https://github.com/WordPress/gutenberg/pull/81343)).

## 10.3.0 (2026-07-29)

### Enhancements

-   Playlist: Shorten the track toolbar button label from "Add track" to "Add".
-   Gallery: Rename the dynamic variation's "Convert to images" action to "Detach", and confirm it in a dialog explaining that the gallery will keep its current images but stop updating automatically ([#80727](https://github.com/WordPress/gutenberg/pull/80727)).

### Bug Fixes

-   Table of Contents: Continue rendering saved legacy content until the post is edited and resaved.
-   Navigation Overlay Close: Inherit typography and color from the overlay, so the button follows the theme font instead of the browser default button styles ([#80751](https://github.com/WordPress/gutenberg/pull/80751)).
-   Playlist: Update `@arraypress/waveform-player` to `^1.23.0`, which no longer sets `crossorigin="anonymous"` on its audio element, fixing playback of tracks served without CORS headers such as media offloaded to a CDN ([#80533](https://github.com/WordPress/gutenberg/pull/80533)).
-   Post Content: Restrict the wrapper tag to the supported values offered in the editor.
-   Post Date: Escape date values and link URLs before rendering the block.

### Internal

-   Update `memize` to 2.1.1 ([#80764](https://github.com/WordPress/gutenberg/pull/80764)).
-   Image: Check only `window.__clientSideMediaProcessing` for sideloading status, following the removal of the redundant `window.__heicUploadSupport` flag ([#80452](https://github.com/WordPress/gutenberg/pull/80452)).

## 10.2.0 (2026-07-14)

### Enhancements

-   Make the Playlist and Playlist Track blocks stable ([#80203](https://github.com/WordPress/gutenberg/pull/80203)).
-   Use the emphasis font-weight token for UI emphasis ([#80093](https://github.com/WordPress/gutenberg/pull/80093)).
-   Widen React peer dependency ranges to `^18 || ^19` to support both React 18 and React 19 environments ([#80024](https://github.com/WordPress/gutenberg/pull/80024)).
-   Make the Tabs, Tab List, Tab Panels, and Tab Panel blocks stable ([#80163](https://github.com/WordPress/gutenberg/pull/80163)).

## 10.1.0 (2026-07-01)

## 10.0.0 (2026-06-24)

### Breaking Changes

-   Removed the `@wordpress/block-library/babel-plugin` export. It was an internal transform for stripping experimental blocks from WordPress core builds and is no longer used by Gutenberg's build process ([#79162](https://github.com/WordPress/gutenberg/pull/79162)).

### New Features

-   Gallery: add a dynamic mode that displays images resolved from a source (initially the images attached to the current post) instead of manually-added image blocks, with an editor preview, mode toggles, and server-side rendering. [#78796](https://github.com/WordPress/gutenberg/pull/78796).

### Enhancements

-   Image and Site Logo blocks: the Crop toolbar button now opens the Media Editor modal instead of an inline cropper. The previous inline experience is removed ([#78654](https://github.com/WordPress/gutenberg/pull/78654)).
-   Search: Expose an HTML element selector in the Advanced inspector panel that can render the block in the semantic HTML `<search>` landmark element instead of `<form role="search">`. Defers to `add_theme_support( 'html5', array( 'search-element' ) )` when the per-block value is left at "Default".
-   Icon Block: Insert with a default icon instead of an empty placeholder ([#79111](https://github.com/WordPress/gutenberg/pull/79111)).

### Bug Fixes

-   Image: external images inserted by URL are now sideloaded on the server when uploaded to the media library, so the upload works when the editor is cross-origin isolated ([#79409](https://github.com/WordPress/gutenberg/pull/79409)).

## 9.48.1 (2026-06-16)

## 9.48.0 (2026-06-10)

### Code Quality

-   Add missing `@types/react` dependency. [#78882](https://github.com/WordPress/gutenberg/pull/78882).
-   Page List: derive `isNested` from a new `core/isInsideSubmenu` block context provided by Navigation Submenu, replacing the self-setting attribute pattern that was dirtying related entities ([#79015](https://github.com/WordPress/gutenberg/issues/79015)).

## 9.47.0 (2026-05-27)

### Internal

-   Gallery editor: remove `Notice` positioning overrides that conflicted with the updated `Notice` layout ([#78231](https://github.com/WordPress/gutenberg/pull/78231)).

## 9.46.0 (2026-05-14)

## 9.45.0 (2026-04-29)

## 9.44.0 (2026-04-15)

## 9.43.0 (2026-04-01)

## 9.42.0 (2026-03-18)

## 9.41.0 (2026-03-04)

## 9.40.0 (2026-02-18)

## 9.39.0 (2026-01-29)

## 9.38.0 (2026-01-16)

-   Post Date Block: Improve semantic HTML to add `<time>` inside link element.

## 9.37.0 (2025-12-23)

## 9.36.0 (2025-11-26)

## 9.35.0 (2025-11-12)

## 9.34.0 (2025-10-29)

## 9.33.13 (2026-11-18)

### Bug Fixes

-   Comment Date: Escape the formatted date output.
-   Embed: Remove support for Imgur oEmbeds.
-   File: Preserve the filename text in media transforms.

## 9.33.12 (2026-10-28)

### Bug Fixes

-   Post Navigation Link, Comments Pagination: Escape the link labels before rendering.
-   Image: Use the HTML API to insert the lightbox button.
-   Image: Only use own properties when looking up view script state by an ID from the context.
-   Categories: Don't run the dropdown label through `sprintf()`.

## 9.33.11 (2026-08-06)

### Bug Fixes

-   Post Content: Restrict the wrapper tag to the supported values offered in the editor.
-   Post Date: Escape date values and link URLs before rendering the block.

## 9.33.0 (2025-10-17)

### Enhancements

-   Enable the Query Loop "Force Page Reload" setting to be false when the Post Content block is used. ([#72160](https://github.com/WordPress/gutenberg/pull/72160))

## 9.32.0 (2025-10-01)

## 9.31.0 (2025-09-17)

## 9.30.0 (2025-09-03)

## 9.29.0 (2025-08-20)

## 9.28.0 (2025-08-07)

## 9.27.0 (2025-07-23)

## 9.26.0 (2025-06-25)

## 9.25.0 (2025-06-04)

## 9.24.0 (2025-05-22)

## 9.23.0 (2025-05-07)

## 9.22.0 (2025-04-11)

## 9.21.0 (2025-03-27)

## 9.20.0 (2025-03-13)

### Enhancements

-   Query Loop Block: Enable custom order or `menu_order` ordering option for post types that support it. ([#68781](https://github.com/WordPress/gutenberg/pull/68781))

## 9.19.9 (2026-11-18)

### Bug Fixes

-   Comment Date: Escape the formatted date output.
-   Embed: Remove support for Imgur oEmbeds.
-   File: Preserve the filename text in media transforms.

## 9.19.8 (2026-10-28)

### Bug Fixes

-   Post Navigation Link, Comments Pagination: Escape the link labels before rendering.
-   Image: Use the HTML API to insert the lightbox button.
-   Image: Only use own properties when looking up view script state by an ID from the context.
-   Categories: Don't run the dropdown label through `sprintf()`.

## 9.19.7 (2026-08-06)

### Bug Fixes

-   Post Date: Escape date values and link URLs before rendering the block.

## 9.19.0 (2025-02-28)

## 9.18.0 (2025-02-12)

## 9.17.0 (2025-01-29)

## 9.16.0 (2025-01-15)

## 9.15.0 (2025-01-02)

## 9.14.0 (2024-12-11)

## 9.13.0 (2024-11-27)

## 9.12.0 (2024-11-16)

## 9.11.0 (2024-10-30)

## 9.10.0 (2024-10-16)

## 9.9.0 (2024-10-03)

## 9.8.20 (2026-11-18)

### Bug Fixes

-   Comment Date: Escape the formatted date output.
-   Embed: Remove support for Imgur oEmbeds.
-   File: Preserve the filename text in media transforms.

## 9.8.19 (2026-10-28)

### Bug Fixes

-   Post Navigation Link, Comments Pagination: Escape the link labels before rendering.
-   Image: Use the HTML API to insert the lightbox button.
-   Image: Only use own properties when looking up view script state by an ID from the context.
-   Categories: Don't run the dropdown label through `sprintf()`.

## 9.8.18 (2026-08-06)

### Bug Fixes

-   Post Date: Escape date values and link URLs before rendering the block.

## 9.8.0 (2024-09-19)

## 9.7.0 (2024-09-05)

## 9.6.0 (2024-08-21)

## 9.5.0 (2024-08-07)

### New Feature

-   Query Loop Block: Moves per page, offset, and pages controls into Inspector Controls. ([#58207](https://github.com/WordPress/gutenberg/pull/58207))

## 9.4.0 (2024-07-24)

## 9.3.0 (2024-07-10)

## 9.2.0 (2024-06-26)

## 9.1.0 (2024-06-15)

## 9.0.11 (2026-11-18)

### Bug Fixes

-   Comment Date: Escape the formatted date output.
-   Embed: Remove support for Imgur oEmbeds.
-   File: Preserve the filename text in media transforms.

## 9.0.10 (2026-10-28)

### Bug Fixes

-   Post Navigation Link, Comments Pagination: Escape the link labels before rendering.
-   Image: Use the HTML API to insert the lightbox button.

## 9.0.9 (2026-08-06)

### Bug Fixes

-   Post Date: Escape date values and link URLs before rendering the block.

## 9.0.0 (2024-05-31)

### Breaking Changes

-   Variables like `process.env.IS_GUTENBERG_PLUGIN` have been replaced by `globalThis.IS_GUTENBERG_PLUGIN`. Build systems using `process.env` should be updated ([#61486](https://github.com/WordPress/gutenberg/pull/61486)).
-   Increase the minimum required Node.js version to v18.12.0 matching long-term support releases ([#31270](https://github.com/WordPress/gutenberg/pull/61930)). Learn more about [Node.js releases](https://nodejs.org/en/about/previous-releases).

## 8.35.0 (2024-05-16)

### Internal

-   Replaced `classnames` package with the faster and smaller `clsx` package ([#61138](https://github.com/WordPress/gutenberg/pull/61138)).

## 8.34.0 (2024-05-02)

## 8.33.0 (2024-04-19)

## 8.32.0 (2024-04-03)

## 8.31.0 (2024-03-21)

## 8.30.0 (2024-03-06)

## 8.29.0 (2024-02-21)

## 8.28.15 (2026-11-18)

### Bug Fixes

-   Comment Date: Escape the formatted date output.
-   Embed: Remove support for Imgur oEmbeds.
-   File: Preserve the filename text in media transforms.

## 8.28.14 (2026-10-28)

### Bug Fixes

-   Post Navigation Link, Comments Pagination: Escape the link labels before rendering.
-   Image: Use the HTML API to insert the lightbox button.

## 8.28.13 (2026-08-06)

### Bug Fixes

-   Post Date: Escape date values and link URLs before rendering the block.

## 8.28.0 (2024-02-09)

## 8.27.0 (2024-01-24)

## 8.26.0 (2024-01-10)

## 8.25.0 (2023-12-13)

## 8.24.0 (2023-11-29)

## 8.23.0 (2023-11-16)

## 8.22.0 (2023-11-02)

## 8.21.0 (2023-10-18)

### Bug Fixes

-   Fix Image block lightbox missing alt attribute and improve accessibility. ([#54608](https://github.com/WordPress/gutenberg/pull/55010))

## 8.20.0 (2023-10-05)

## 8.19.21 (2026-11-18)

### Bug Fixes

-   Comment Date: Escape the formatted date output.
-   Embed: Remove support for Imgur oEmbeds.
-   File: Preserve the filename text in media transforms.

## 8.19.20 (2026-10-28)

### Bug Fixes

-   Post Navigation Link, Comments Pagination: Escape the link labels before rendering.
-   Image: Use the HTML API to insert the lightbox button.

## 8.19.19 (2026-08-06)

### Bug Fixes

-   Post Date: Escape date values and link URLs before rendering the block.

## 8.19.0 (2023-09-20)

## 8.18.0 (2023-08-31)

## 8.17.0 (2023-08-16)

## 8.16.0 (2023-08-10)

## 8.15.0 (2023-07-20)

## 8.14.0 (2023-07-05)

## 8.13.0 (2023-06-23)

## 8.12.23 (2026-11-18)

### Bug Fixes

-   Comment Date: Escape the formatted date output.
-   Embed: Remove support for Imgur oEmbeds.
-   File: Preserve the filename text in media transforms.

## 8.12.22 (2026-10-28)

### Bug Fixes

-   Post Navigation Link, Comments Pagination: Escape the link labels before rendering.

## 8.12.21 (2026-08-06)

### Bug Fixes

-   Post Date: Escape date values and link URLs before rendering the block.

## 8.12.0 (2023-06-07)

## 8.11.0 (2023-05-24)

## 8.10.0 (2023-05-10)

## 8.9.0 (2023-04-26)

## 8.8.0 (2023-04-12)

## 8.7.0 (2023-03-29)

## 8.6.0 (2023-03-15)

## 8.5.0 (2023-03-01)

## 8.4.0 (2023-02-15)

## 8.3.19 (2026-11-18)

### Bug Fixes

-   Comment Date: Escape the formatted date output.
-   Embed: Remove support for Imgur oEmbeds.
-   File: Preserve the filename text in media transforms.

## 8.3.18 (2026-10-28)

### Bug Fixes

-   Post Navigation Link, Comments Pagination: Escape the link labels before rendering.

## 8.3.17 (2026-08-06)

### Bug Fixes

-   Post Date: Escape date values and link URLs before rendering the block.

## 8.3.0 (2023-02-01)

## 8.2.0 (2023-01-11)

## 8.1.0 (2023-01-02)

## 8.0.0 (2022-12-14)

### Breaking Changes

-   Updated dependencies to require React 18 ([#45235](https://github.com/WordPress/gutenberg/pull/45235))

## 7.19.0 (2022-11-16)

## 7.18.0 (2022-11-02)

## 7.17.0 (2022-10-19)

## 7.16.0 (2022-10-05)

## 7.15.0 (2022-09-21)

## 7.14.18 (2026-11-18)

### Bug Fixes

-   Comment Date: Escape the formatted date output.
-   Embed: Remove support for Imgur oEmbeds.
-   File: Preserve the filename text in media transforms.

## 7.14.17 (2026-10-28)

### Bug Fixes

-   Post Navigation Link, Comments Pagination: Escape the link labels before rendering.

## 7.14.16 (2026-08-06)

### Bug Fixes

-   Post Date: Escape date values and link URLs before rendering the block.

## 7.14.0 (2022-09-13)

### New Features

-   Made it possible to import individual blocks ([#42258](https://github.com/WordPress/gutenberg/pull/42258)). Check [README](./README.md#loading-individual-blocks) for more information.

## 7.13.0 (2022-08-24)

### Bug Fixes

-   Ensure all dependencies allow version ranges ([#43355](https://github.com/WordPress/gutenberg/pull/43355)).

## 7.12.0 (2022-08-10)

## 7.11.0 (2022-07-27)

## 7.10.0 (2022-07-13)

## 7.9.0 (2022-06-29)

## 7.8.0 (2022-06-15)

## 7.7.0 (2022-06-01)

## 7.6.0 (2022-05-18)

### Enhancements

-   Declare blocks as \_\_experimental in block.json to automate syncing Gutenberg packages to WordPress ([#40655](https://github.com/WordPress/gutenberg/pull/40655)).

## 7.5.0 (2022-05-04)

## 7.4.0 (2022-04-21)

## 7.3.22 (2026-11-18)

### Bug Fixes

-   Comment Date: Escape the formatted date output.
-   Embed: Remove support for Imgur oEmbeds.
-   File: Preserve the filename text in media transforms.

## 7.3.21 (2026-10-28)

### Bug Fixes

-   Post Navigation Link, Comments Pagination: Escape the link labels before rendering.

## 7.3.20 (2026-08-06)

### Bug Fixes

-   Post Date: Escape date values and link URLs before rendering the block.

## 7.3.0 (2022-04-08)

## 7.2.0 (2022-03-23)

### Bug Fixes

-   Table block: Fix deprecation eligibility to prevent loss of named (color palette) background color ([#39445](https://github.com/WordPress/gutenberg/pull/39445)).

### Enhancements

-   Social Icons: Avoid loss of previously selected background color when switching back from "Logos Only" style ([#39276](https://github.com/WordPress/gutenberg/pull/39276)).

## 7.1.0 (2022-03-11)

## 7.0.0 (2022-02-10)

### Breaking Changes

-   The `GUTENBERG_PHASE` environment variable has been renamed to `IS_GUTENBERG_PLUGIN` and is now a boolean ([#38202](https://github.com/WordPress/gutenberg/pull/38202)).

### Bug Fixes

-   Gallery block: disable edit as html support ([#39318](https://github.com/WordPress/gutenberg/pull/39318)).
-   Removed unused `@wordpress/escape-html` and `@wordpress/is-shallow-equal` dependencies ([#38388](https://github.com/WordPress/gutenberg/pull/38388)).

## 6.1.0 (2022-01-27)

-   Code quality: Add block schema to each core block ([#35900](https://github.com/WordPress/gutenberg/pull/35900)).

## 6.0.34 (2026-11-18)

### Bug Fixes

-   Embed: Remove support for Imgur oEmbeds.
-   File: Preserve the filename text in media transforms.

## 6.0.33 (2026-10-28)

### Bug Fixes

-   Post Navigation Link: Escape the link label before rendering.

## 6.0.32 (2026-08-06)

### Bug Fixes

-   Post Date: Escape date values and link URLs before rendering the block.

## 6.0.0 (2021-09-09)

### Breaking Changes

-   Remove the background-colors, foreground-colors, and gradient-colors mixins.

## 5.0.0 (2021-07-29)

### Breaking Changes

-   Upgraded React components to work with v17.0 ([#29118](https://github.com/WordPress/gutenberg/pull/29118)). There are no new features in React v17.0 as explained in the [blog post](https://reactjs.org/blog/2020/10/20/react-v17.html).

## 4.0.0 (2021-07-21)

### Breaking Changes

-   Removes the `core/legacy-widget` block. This is now in `@wordpress/widgets` via `registerLegacyWidgetBlock()`.

### Bug Fixes

-   Include missing attributes when upgrading embed block ([#33235](https://github.com/WordPress/gutenberg/pull/33235))

## 3.2.23 (2026-11-18)

### Bug Fixes

-   Embed: Remove support for Imgur oEmbeds.

## 3.2.22 (2026-08-06)

### Bug Fixes

-   Post Date: Escape date values and link URLs before rendering the block.

## 3.2.0 (2021-05-24)

### New Features

-   Marks the `core/legacy-widget` block as stable.

## 3.1.0 (2021-05-20)

## 3.0.0 (2021-05-14)

### Breaking Changes

-   Drop support for Internet Explorer 11 ([#31110](https://github.com/WordPress/gutenberg/pull/31110)). Learn more at <https://make.wordpress.org/core/2021/04/22/ie-11-support-phase-out-plan/>.
-   Increase the minimum Node.js version to v12 matching Long Term Support releases ([#31270](https://github.com/WordPress/gutenberg/pull/31270)). Learn more at <https://nodejs.org/en/about/releases/>.

## 2.29.0 (2021-03-17)

### Bug Fixes

-   Fix a regression where the Cover block migration would not work with a non-default contentPosition ([#29542](https://github.com/WordPress/gutenberg/pull/29542))

## 2.28.14 (2026-11-18)

### Bug Fixes

-   Embed: Remove support for Imgur oEmbeds.

## 2.28.0 (2021-02-01)

### New Features

-   Allow setting the `crossOrigin` attribute so the `useTransformImage` hook can use cross-origin sources ([#28255](https://github.com/WordPress/gutenberg/pull/28255/)).

### Bug Fixes

-   Fix a regression where the Cover block migration would not work with custom units for `minHeight` ([#28627](https://github.com/WordPress/gutenberg/pull/28627))

## 2.27.0 (2020-12-17)

### Enhancements

-   File Block: Copy url button is moved to Block toolbar.
-   Code and Preformatted Blocks: delete on backspace from an empty block.

### Bug Fixes

-   Fix a regression where the Cover would not show opacity controls for the default overlay color ([#26625](https://github.com/WordPress/gutenberg/pull/26625)).
-   Fix a regression ([#26545](https://github.com/WordPress/gutenberg/pull/26545)) where the Cover block lost its default background overlay color
    ([#26569](https://github.com/WordPress/gutenberg/pull/26569)).
-   Fix Image Block, reset image dimensions when replace URL. bug mentioned in ([#26333](https://github.com/WordPress/gutenberg/issues/26333)).

### Enhancements

-   File Block: Copy url button is moved to Block toolbar.

## 2.26.12 (2026-11-18)

### Bug Fixes

-   Embed: Remove support for Imgur oEmbeds.

## 2.23.0 (2020-09-03)

### Enhancements

-   Site title is now a link.

### New Features

-   Add heading level controls to Site Title block.

## 2.22.13 (2026-11-18)

### Bug Fixes

-   Embed: Remove support for Imgur oEmbeds.

## 2.14.12 (2026-11-18)

### Bug Fixes

-   Embed: Remove support for Imgur oEmbeds.

## 2.12.0 (2020-01-13)

### Bug Fixes

-   Fixes a regression published in version 2.9.2 that would prevent some build tools from including
    styles provided in the packages build-styles directory.

## 2.9.14 (2026-11-18)

### Bug Fixes

-   Embed: Remove support for Imgur oEmbeds.

## 2.7.0 (2019-08-05)

### Enhancements

-   Heading block uses `has-text-align-*` class names rather than inline style for text alignment.
-   Verse block uses `has-text-align-*` class names rather than inline style for text alignment.

### Bug Fixes

-   Fixed insertion of columns in the table block, which now inserts columns for all table sections ([#16410](https://github.com/WordPress/gutenberg/pull/16410))

## 2.6.0 (2019-06-12)

-   Fixed an issue with creating upgraded embed blocks that are not registered ([#15883](https://github.com/WordPress/gutenberg/issues/15883)).

## 2.5.0 (2019-05-21)

-   Add vertical alignment controls to Columns Block ([#13899](https://github.com/WordPress/gutenberg/pull/13899/)).
-   Add vertical alignment controls to Media & Text Block ([#13989](https://github.com/WordPress/gutenberg/pull/13989)).
-   Add `wide` and `full` alignments to Archives block ([#14533](https://github.com/WordPress/gutenberg/pull/14533)).
-   Add `wide` and `full` alignments to Categories block ([#14533](https://github.com/WordPress/gutenberg/pull/14533)).
-   Add all alignment options to RSS block ([#14533](https://github.com/WordPress/gutenberg/pull/14533)).
-   Add all alignment options to Search block ([#14533](https://github.com/WordPress/gutenberg/pull/14533)).
-   Add image fill option and focal point picker to Media & Text block ([#14445](https://github.com/WordPress/gutenberg/pull/14445)).
-   Updated the edit flow of the `image` block, updated the edit icon and unified the image editing in only one UI based on `MediaPlaceholder`

### Bug Fixes

-   fix uncaught error in `columns` block due to accessing a property on an object that might be undefined [#14605](https://github.com/WordPress/gutenberg/pull/14605)

## 2.4.14 (2026-11-18)

### Bug Fixes

-   Embed: Remove support for Imgur oEmbeds.

## 2.3.0 (2019-03-06)

### New Features

-   Add background color controls for the table block.
-   Add new `RSS` block ([#7966](https://github.com/WordPress/gutenberg/pull/7966)).
-   Add new `Search` block ([#13583](https://github.com/WordPress/gutenberg/pull/13583)).

## 2.2.21 (2026-11-18)

### Bug Fixes

-   Embed: Remove support for Imgur oEmbeds.

## 2.2.12 (2019-01-03)

## 2.2.11 (2018-12-18)

## 2.2.10 (2018-12-12)

## 2.2.9 (2018-11-30)

## 2.2.8 (2018-11-30)

## 2.2.7 (2018-11-22)

## 2.2.6 (2018-11-21)

## 2.2.5 (2018-11-20)

## 2.2.4 (2018-11-15)

## 2.2.3 (2018-11-12)

### Bug Fixes

-   Add a minimum width for the audio block to fixed floated audio blocks.

## 2.2.2 (2018-11-12)

### Internal

-   Columns Block: Improve usability while editing columns.

## 2.2.1 (2018-11-09)

## 2.2.0 (2018-11-09)

### New Features

-   Gallery Block: Add screen reader support for order of images in gallery.

## 2.1.8 (2018-11-03)

### Internal

-   File Block: Create file blocks when dropping multiple files at once.

## 2.1.7 (2018-10-30)

## 2.1.6 (2018-10-30)

### Bug Fixes

-   Classic Block: Prevent theme styles from italicising the italicise button.
-   Gallery Block: Fix the "Remove Image" button appearing blank when an image is focussed.

## 2.1.5 (2018-10-29)

## 2.1.4 (2018-10-22)

### Bug Fixes

-   Video Block: Set correct media types for the poster image.

## 2.1.3 (2018-10-19)

## 2.1.2 (2018-10-18)

## 2.1.0 (2018-10-10)

### New Features

-   Include the classic block if `wp.oldEditor` is defined.
-   Include the HTML block.

## 2.0.0 (2018-09-05)

### Breaking Changes

-   Change how required built-ins are polyfilled with Babel 7 ([#9171](https://github.com/WordPress/gutenberg/pull/9171)). If you're using an environment that has limited or no support for ES2015+ such as lower versions of IE then using [core-js](https://github.com/zloirock/core-js) or [@babel/polyfill](https://babeljs.io/docs/en/next/babel-polyfill) will add support for these methods.

### Deprecations

-   Attribute type coercion has been deprecated. Omit the source to preserve type via serialized comment demarcation.
