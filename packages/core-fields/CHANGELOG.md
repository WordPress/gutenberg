<!-- Learn how to maintain this file at https://github.com/WordPress/gutenberg/tree/HEAD/packages#maintaining-changelogs. -->

## Unreleased

### New Features

- New package holding the fields WordPress core registers on the server for the Entity fields API: the default fields of every post type, derived from its supports, and the `page`, `wp_template`, `wp_template_part`, `wp_block`, `attachment`, and `root_site` field collections, with the script modules of their JavaScript parts ([#84696](https://github.com/WordPress/gutenberg/pull/84696)).

### Enhancements

- Slug field: Reuse one browser tab per post when opening its permalink, instead of opening another tab on every click. A permalink that points to another site still opens a tab of its own ([#87394](https://github.com/WordPress/gutenberg/pull/87394)).
- Status field: Leave the trash out of the status options, so forms no longer have to filter it out ([#87552](https://github.com/WordPress/gutenberg/pull/87552)).
- Template field: Disable the field for the front page and the posts page, whose template comes from the reading settings ([#87541](https://github.com/WordPress/gutenberg/pull/87541)).
- Featured image field: Use the post type's `featured_image` and `set_featured_image` labels as the field's label and placeholder on the server ([#88610](https://github.com/WordPress/gutenberg/pull/88610)).
- Author fields: Show initials when the author's profile image is unavailable ([#85208](https://github.com/WordPress/gutenberg/pull/85208)).
- Status field: Show the status of patterns as read-only ([#84938](https://github.com/WordPress/gutenberg/pull/84938)).

### Bug Fixes

- Template field: Keep the field enabled for the front page when the active theme has no `front-page` block template, such as a classic theme ([#88375](https://github.com/WordPress/gutenberg/pull/88375)).
- Slug field: Apply the control's edits through the field's `setValue`, so a form that wraps `setValue` sees the slug change ([#88567](https://github.com/WordPress/gutenberg/pull/88567)).
- Only register the parent field for hierarchical post types supporting page attributes ([#85679](https://github.com/WordPress/gutenberg/pull/85679)).
- Password field: Apply the control's edits through the field's `setValue`, so a form that wraps `setValue` sees the password change ([#88568](https://github.com/WordPress/gutenberg/pull/88568)).
- Show the parent field's control for hierarchical post types that are not publicly viewable, instead of an empty popover ([#85679](https://github.com/WordPress/gutenberg/pull/85679)).
- Template field: Apply the control's edits through the field's `setValue`, so a form that wraps `setValue` sees the template change ([#88569](https://github.com/WordPress/gutenberg/pull/88569)).
- Allow attachment titles to be cleared in the media editor ([#86219](https://github.com/WordPress/gutenberg/pull/86219)).
- Parent field: Apply the control's edits through the field's `setValue`, so a form that wraps `setValue` sees the parent change ([#88570](https://github.com/WordPress/gutenberg/pull/88570)).
- Slug field: Link the permalink to the post URL, so the link no longer 404s for drafts ([#88472](https://github.com/WordPress/gutenberg/pull/88472)).
- Discussion field: Save "Closed" as `closed`, so the setting stays closed on WordPress versions that register `open` as its default ([#88759](https://github.com/WordPress/gutenberg/pull/88759)).
- Publish date label: Show the full date instead of "Today" or "Tomorrow" when the user's and site's UTC offsets differ on the scheduled date, and show the site's timezone abbreviation for that date ([#88780](https://github.com/WordPress/gutenberg/pull/88780)).
- Featured image field: Give the thumbnail the alternative text of the image, or "Featured image for" and the title of the post when it has none, so screen readers can tell what the image is ([#89169](https://github.com/WordPress/gutenberg/pull/89169)).
