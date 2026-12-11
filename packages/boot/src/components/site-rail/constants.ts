/**
 * The id of the rail, for the controls that say they show and hide it.
 */
export const RAIL_ID = 'boot-site-rail';

/**
 * The id of the button that opens the site editor's menu: the admin bar's, or
 * the editor header's on a page without an admin bar.
 */
export const MENU_TRIGGER_ID = 'boot-site-rail-menu';

/**
 * Returns the id of a view's item in the rail, so focus can return to it.
 *
 * @param viewId The view's id.
 * @return The item's id.
 */
export function getViewItemId( viewId: string ) {
	return `boot-site-rail-view-${ viewId }`;
}

/**
 * Whether the page was opened to edit one document, as wp-admin's editor
 * is, and not to edit the site. The address says so, and keeps saying so as
 * documents are opened, so the answer lasts for the visit.
 *
 * @return Whether it was.
 */
export function isDocumentEditor() {
	return (
		new URLSearchParams( window.location.search ).get( 'editor' ) === 'post'
	);
}
