/**
 * The id of the rail, which its toggle controls.
 */
export const RAIL_ID = 'boot-site-rail';

/**
 * The id of the rail item that opens a view, so focus can return to it when
 * the view's panel closes.
 *
 * @param viewId The view's id.
 * @return The id of its rail item.
 */
export function getViewItemId( viewId: string ) {
	return `${ RAIL_ID }-view-${ viewId }`;
}
