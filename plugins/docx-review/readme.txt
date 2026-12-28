=== Docx Review ===
Tags: word, docx, google docs, tracked changes, comments
Requires at least: 7.0
Requires PHP: 7.4
Stable tag: 0.1.0
License: GPLv2 or later
License URI: https://www.gnu.org/licenses/gpl-2.0.html

Import Word and Google Docs files with their tracked changes and comments, review them in the editor, and export them back to Word.

== Description ==

Tracked changes become suggestions and comments become notes, with the names and dates from the file. The names are what the file says. Notes from people in the file have the label "Imported from Word" under the name, because nobody has checked who they are.

Requires the Gutenberg plugin with Suggestion mode turned on.

= Where you find it =

Import and export are in the post editor, for posts and pages: Options > Panels, or the command palette (Ctrl+K or Cmd+K).

They are left out of the site editor on purpose, both the current one and the extensible one, so the two are equal. A Word file is a post or a page, not a template or a part of the site.

Accept all and Reject all, in the All notes sidebar, are in the post editor and in both site editors. So are the notes and suggestions of an imported page.

= The original file =

The plugin keeps the original of each imported file on your server, so an export can restore what WordPress does not show. It can hold text that is not in your post, such as deleted text, comments and hidden data. Only people who can edit the post can get it, through an export.

* To delete it, open Options > Panels > Word import results in the post, and select Remove original file.
* It is deleted with the post, and when you delete the plugin.
* It is only kept for users who are allowed to upload files.

The files are in wp-content/uploads/docx-review-private. Apache and IIS read the rules in that folder that deny access. nginx does not. Add this to the server block of your site:

`location ~ /docx-review-private/ { deny all; }`

Tools > Site Health tells you if visitors can open the files. To keep them outside the web folder, use the `docx_review_storage_dir` filter.

= If an import is cut off =

An import that fails or is cut off is undone. What someone else saved in the meantime always stays as it is, and the import says so. The rest of an import that was cut off is cleaned up when someone next opens a post, or an hour later.

To see if an import still runs, the plugin uses a lock in the database (GET_LOCK). That needs one database server. If your site uses copies of the database, a cluster or a proxy that shares connections, only time counts: with a database plugin such as HyperDB that is so by itself, otherwise return false from the `docx_review_use_database_locks` filter. Until the hour is over, you cannot import into the same post again.

= Limits =

* Word files up to 50 MB, or the upload limit of your site if it is lower. An import sends about a third more than the size of the file at once, so the PHP setting post_max_size has to allow that. The import tells you which limit a file is over, and who can raise it.
* Images of one file up to three times its size plus 20 MB in total, and never over 200 MB. Images over the limit are not shown, and are kept for export. Change this with the `docx_review_max_media_size` filter.
